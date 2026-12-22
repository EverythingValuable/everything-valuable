import { Database } from 'bun:sqlite';
export function makeD1() {
  const db = new Database(':memory:');
  const wrap = (sql) => {
    let args = [];
    const conv = (a) => a.map((v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v === undefined ? null : v));
    const st = {
      bind(...a) { args = conv(a); return st; },
      async run() { const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: r.changes } }; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
    };
    return st;
  };
  return { prepare: wrap, async batch(list) { for (const s of list) await s.run(); return []; } };
}
