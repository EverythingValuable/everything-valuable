// A small stand-in for the Base44 server SDK, so the existing backend functions run unchanged on Cloudflare.
// createClientFromRequest(req) gives the same shape the functions expect:
//   base44.auth.me(), base44.entities.X.*, base44.asServiceRole.entities.X.*, base44.integrations.Core.*

import { store } from './store.js';
import { deliver } from './mailer.js';
import { canRead, canCreate, canWrite, canDelete, sanitize, stampOwnership } from './permissions.js';

function entityProxy(db, user, asService) {
  const s = store(db);
  return new Proxy({}, {
    get(_, entity) {
      if (typeof entity !== 'string') return undefined;
      const view = (doc) => (asService ? doc : sanitize(entity, user, doc));
      const readable = (doc) => asService || canRead(entity, user, doc);
      return {
        async filter(query = {}, sort, limit) {
          const docs = await s.filter(entity, query, sort, undefined);
          const out = docs.filter(readable).map(view);
          return limit ? out.slice(0, Number(limit)) : out;
        },
        async list(sort, limit) { return this.filter({}, sort, limit); },
        async get(id) {
          const d = await s.get(entity, id);
          if (!d || !readable(d)) return null;
          return view(d);
        },
        async create(data) {
          if (!asService && !canCreate(entity, user, data)) throw Object.assign(new Error('Not allowed'), { status: 403 });
          const d = asService ? data : stampOwnership(entity, user, data);
          return view(await s.create(entity, d, user?.email || null));
        },
        async bulkCreate(rows) { const out = []; for (const r of rows) out.push(await this.create(r)); return out; },
        async update(id, patch) {
          const cur = await s.get(entity, id);
          if (!cur) throw Object.assign(new Error('Not found'), { status: 404 });
          if (!asService && !canWrite(entity, user, cur, patch)) throw Object.assign(new Error('Not allowed'), { status: 403 });
          // null clears a field, as it did on Base44
          return view(await s.update(entity, id, patch));
        },
        // Server functions only: change the record in one step, and only if the condition still holds
        async updateIf(id, patch, cond) {
          if (!asService) throw Object.assign(new Error('Not allowed'), { status: 403 });
          const d = await s.updateIf(entity, id, patch, cond);
          return d ? view(d) : null;
        },
        async delete(id) {
          const cur = await s.get(entity, id);
          if (!cur) return { success: true };
          if (!asService && !canDelete(entity, user, cur)) throw Object.assign(new Error('Not allowed'), { status: 403 });
          return s.remove(entity, id);
        },
      };
    },
  });
}

function integrations(db, user) {
  return {
    Core: {
      // Sent through Cloudflare Email Service (server/mailer.js) and logged in EmailLog
      async SendEmail({ to, subject, body, from_name, reply_to, kind, pref }) {
        const r = await deliver(db, { to, subject, body, from_name, reply_to, kind, pref }, user?.email || 'system');
        return { success: true, ...r };
      },
      async UploadFile() { throw new Error('Server-side uploads are not available in the demo.'); },
      async InvokeLLM() { throw new Error('AI features are not available in the demo.'); },
      async GenerateImage() { throw new Error('AI features are not available in the demo.'); },
    },
  };
}

// The router attaches { db, user } to the request before calling a function
export function createClientFromRequest(req) {
  const { db, user } = req.__ev;
  return {
    auth: { me: async () => user || null },
    entities: entityProxy(db, user, false),
    asServiceRole: { entities: entityProxy(db, user, true), integrations: integrations(db, user) },
    integrations: integrations(db, user),
  };
}
