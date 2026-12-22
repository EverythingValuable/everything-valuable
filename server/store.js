// Document store on Cloudflare D1. Every record of every entity lives in one table as JSON,
// which mirrors how the app used Base44: records with an id, created_date, updated_date and created_by.

import { DEFAULTS } from './schemas.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS docs (entity TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
     created_date TEXT, updated_date TEXT, created_by TEXT, PRIMARY KEY (entity, id))`,
  `CREATE INDEX IF NOT EXISTS docs_entity_created ON docs (entity, created_date)`,
  `CREATE TABLE IF NOT EXISTS credentials (email TEXT PRIMARY KEY, hash TEXT NOT NULL, salt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL, expires TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, type TEXT, name TEXT, data BLOB, created TEXT)`,
];

let schemaReady = false;
export async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  schemaReady = true;
}

export function newId() {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const nowISO = () => new Date().toISOString();

function rowToDoc(r) {
  const d = JSON.parse(r.data);
  return { ...d, id: r.id, created_date: r.created_date, updated_date: r.updated_date, created_by: r.created_by };
}

// ── query matching (supports equality, arrays as "any of", and $in/$nin/$ne/$gt/$gte/$lt/$lte/$exists)
function cmp(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function matchValue(actual, expected) {
  if (Array.isArray(expected)) {
    if (Array.isArray(actual)) return actual.some((a) => expected.includes(a));
    return expected.includes(actual);
  }
  if (expected && typeof expected === 'object') {
    for (const [op, v] of Object.entries(expected)) {
      if (op === '$in' && !matchValue(actual, v)) return false;
      if (op === '$nin' && matchValue(actual, v)) return false;
      if (op === '$ne' && actual === v) return false;
      if (op === '$gt' && !(cmp(actual, v) > 0)) return false;
      if (op === '$gte' && !(cmp(actual, v) >= 0)) return false;
      if (op === '$lt' && !(cmp(actual, v) < 0)) return false;
      if (op === '$lte' && !(cmp(actual, v) <= 0)) return false;
      if (op === '$exists' && (actual !== undefined && actual !== null) !== !!v) return false;
    }
    return true;
  }
  if (Array.isArray(actual)) return actual.includes(expected);
  // ids and numbers sometimes arrive as strings from the URL
  return actual === expected || (actual != null && expected != null && String(actual) === String(expected));
}

export function matches(doc, query = {}) {
  for (const [k, v] of Object.entries(query || {})) {
    if (v === undefined) continue;
    if (!matchValue(doc[k], v)) return false;
  }
  return true;
}

export function sortDocs(docs, sort) {
  if (!sort) return docs;
  const desc = sort.startsWith('-');
  const key = desc ? sort.slice(1) : sort;
  return [...docs].sort((a, b) => (desc ? -1 : 1) * cmp(a[key], b[key]));
}

// ── store
export function store(db) {
  const changed = (r) => ((r?.meta?.changes ?? r?.changes ?? 0) > 0);
  return {
    async all(entity) {
      const { results } = await db.prepare('SELECT * FROM docs WHERE entity = ?').bind(entity).all();
      return results.map(rowToDoc);
    },
    async get(entity, id) {
      const r = await db.prepare('SELECT * FROM docs WHERE entity = ? AND id = ?').bind(entity, String(id)).first();
      return r ? rowToDoc(r) : null;
    },
    async filter(entity, query = {}, sort = '-created_date', limit) {
      if (query && typeof query.id === 'string' && Object.keys(query).length === 1) {
        const one = await this.get(entity, query.id);
        return one ? [one] : [];
      }
      let docs = (await this.all(entity)).filter((d) => matches(d, query));
      docs = sortDocs(docs, sort || '-created_date');
      return limit ? docs.slice(0, Number(limit)) : docs;
    },
    async create(entity, data, createdBy = null) {
      const id = data.id ? String(data.id) : newId();
      // Every item gets its own Everything Valuable ID (EV-100001, EV-100002, …): the number buyers and invoices see
      if (entity === 'Item' && !data.ev_id) data = { ...data, ev_id: await this.nextItemId() };
      const t = nowISO();
      const clean = { ...(DEFAULTS[entity] || {}), ...data };
      delete clean.id; delete clean.created_date; delete clean.updated_date; delete clean.created_by;
      await db.prepare('INSERT INTO docs (entity, id, data, created_date, updated_date, created_by) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(entity, id, JSON.stringify(clean), t, t, createdBy).run();
      return { ...clean, id, created_date: t, updated_date: t, created_by: createdBy };
    },
    // The write only lands if nobody changed the record since it was read. If someone did, read again and
    // apply the same change to the newer copy. One case is refused: a change of status when the status has
    // already moved on (a timer must never undo a sale that landed a moment earlier).
    async update(entity, id, patch) {
      let from;
      for (let attempt = 0; attempt < 5; attempt++) {
        const cur = await this.get(entity, id);
        if (!cur) throw Object.assign(new Error(`${entity} ${id} not found`), { status: 404 });
        if (attempt === 0) from = cur.status;
        else if (patch && 'status' in patch && cur.status !== from) {
          throw Object.assign(new Error(`${entity} ${id} changed while it was being updated`), { status: 409 });
        }
        const next = { ...cur };
        for (const [k, v] of Object.entries(patch || {})) {
          if (['id', 'created_date', 'updated_date', 'created_by'].includes(k)) continue;
          if (v === undefined) continue;
          next[k] = v;
        }
        let t = nowISO();
        if (t <= cur.updated_date) t = new Date(new Date(cur.updated_date).getTime() + 1).toISOString();
        const { id: _i, created_date, updated_date, created_by, ...data } = next;
        const r = await db.prepare('UPDATE docs SET data = ?, updated_date = ? WHERE entity = ? AND id = ? AND updated_date = ?')
          .bind(JSON.stringify(data), t, entity, String(id), cur.updated_date).run();
        if (changed(r)) return { ...data, id: String(id), created_date, updated_date: t, created_by };
      }
      throw Object.assign(new Error(`${entity} ${id} is busy, try again`), { status: 409 });
    },
    // One step in the database: change the record only if `where` is true of it right now.
    // Returns the new record, or null when the condition no longer holds (someone else got there first).
    // where: SQL over the row's JSON (use json_extract(data,'$.field')), params: its values, inc: counters to add to.
    async updateIf(entity, id, patch, { where, params = [], inc = {} }) {
      const clean = {};
      for (const [k, v] of Object.entries(patch || {})) if (v !== undefined) clean[k] = v;
      let expr = 'json_patch(data, ?)';
      const incArgs = [];
      for (const [k, n] of Object.entries(inc)) {
        if (!/^[a-z_]+$/.test(k)) throw new Error('bad counter name');
        expr = `json_set(${expr}, '$.${k}', COALESCE(json_extract(data, '$.${k}'), 0) + ?)`;
        incArgs.push(Number(n));
      }
      // Every write gets a later timestamp than the one before, so update() above can tell that something changed
      const r = await db.prepare(`UPDATE docs SET data = ${expr}, updated_date = MAX(?, strftime('%Y-%m-%dT%H:%M:%fZ', julianday(updated_date) + 0.00000002)) WHERE entity = ? AND id = ? AND (${where})`)
        .bind(JSON.stringify(clean), ...incArgs, nowISO(), entity, String(id), ...params).run();
      return changed(r) ? this.get(entity, id) : null;
    },
    async nextItemId() {
      const r = await db.prepare("INSERT INTO meta (key, value) VALUES ('item_seq', '100001') ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1 RETURNING value").first();
      return `EV-${r.value}`;
    },
    async remove(entity, id) {
      await db.prepare('DELETE FROM docs WHERE entity = ? AND id = ?').bind(entity, String(id)).run();
      return { success: true };
    },
    async getMeta(key) {
      const r = await db.prepare('SELECT value FROM meta WHERE key = ?').bind(key).first();
      return r ? r.value : null;
    },
    async setMeta(key, value) {
      await db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        .bind(key, String(value)).run();
    },
  };
}
