// Everything Valuable's own client. It keeps the same shape as the Base44 SDK the pages were written for
// (base44.entities.X.filter / create / update ..., base44.auth.me, base44.functions.invoke, base44.integrations.Core),
// but talks to this site's /api on Cloudflare instead.

const API = "/api";

async function request(method, path, body, { raw = false } = {}) {
  const opts = { method, credentials: "same-origin", headers: {} };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers["Content-Type"] = "application/json"; }
  const res = await fetch(API + path, opts);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    err.response = { status: res.status, data };
    throw err;
  }
  return raw ? { data, status: res.status } : data;
}

function entity(name) {
  const base = `/entities/${encodeURIComponent(name)}`;
  return {
    filter(query = {}, sort, limit) {
      const qs = new URLSearchParams({ q: JSON.stringify(query || {}) });
      if (sort) qs.set("sort", sort);
      if (limit) qs.set("limit", String(limit));
      return request("GET", `${base}?${qs}`);
    },
    list(sort, limit) { return this.filter({}, sort, limit); },
    get(id) { return request("GET", `${base}/${encodeURIComponent(id)}`); },
    create(data) { return request("POST", base, data); },
    async bulkCreate(rows) { const out = []; for (const r of rows) out.push(await this.create(r)); return out; },
    update(id, data) { return request("PATCH", `${base}/${encodeURIComponent(id)}`, data); },
    delete(id) { return request("DELETE", `${base}/${encodeURIComponent(id)}`); },
    // Live updates by polling every 5 seconds: calls back with { type: "create" | "update", data } for new changes
    subscribe(callback) {
      let since = new Date().toISOString();
      let stopped = false;
      const tick = async () => {
        if (stopped) return;
        try {
          const rows = await this.filter({ updated_date: { $gt: since } }, "-updated_date", 50);
          if (rows.length) since = rows[0].updated_date;
          for (const r of rows.reverse()) callback({ type: r.created_date === r.updated_date ? "create" : "update", id: r.id, data: r });
        } catch { /* try again next tick */ }
      };
      const t = setInterval(tick, 5000);
      return () => { stopped = true; clearInterval(t); };
    },
  };
}

const entities = new Proxy({}, { get: (_, name) => (typeof name === "string" ? entity(name) : undefined) });

const loginUrl = (next) => `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;

const auth = {
  me: () => request("GET", "/auth/me"),
  async isAuthenticated() { try { await request("GET", "/auth/me"); return true; } catch { return false; } },
  updateMe: (data) => request("PATCH", "/auth/me", data),
  login: (email, password) => request("POST", "/auth/login", { email, password }),
  register: (data) => request("POST", "/auth/register", data),
  async logout(redirectUrl) {
    try { await request("POST", "/auth/logout"); } catch { /* already signed out */ }
    window.location.href = redirectUrl && !String(redirectUrl).includes("/login") ? "/" : "/";
  },
  redirectToLogin(next) {
    const here = next || window.location.pathname + window.location.search;
    window.location.href = loginUrl(here.replace(window.location.origin, ""));
  },
};

const functions = {
  // Same return shape as Base44 (an object with .data); throws on errors with err.response.data.error
  invoke: (name, args = {}) => request("POST", `/functions/${encodeURIComponent(name)}`, args, { raw: true }),
};

// Big photos are shrunk in the browser before upload: at most 2400 px on the long side, saved as JPEG
// (WebP for PNGs, to keep transparency), stepping quality down until the file is under ~850 KB.
const UPLOAD_LIMIT = 850_000;
async function shrinkImage(file) {
  if (!file.type?.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") return file;
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { return file; }
  const tooBig = Math.max(bmp.width, bmp.height) > 2400;
  if (file.size <= UPLOAD_LIMIT && !tooBig) { bmp.close?.(); return file; }
  const type = file.type === "image/png" ? "image/webp" : "image/jpeg";
  const ext = type === "image/webp" ? "webp" : "jpg";
  let side = Math.min(2400, Math.max(bmp.width, bmp.height));
  for (let attempt = 0; attempt < 6; attempt++) {
    const k = side / Math.max(bmp.width, bmp.height);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d");
    if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.88, 0.8, 0.72]) {
      const blob = await new Promise((r) => c.toBlob(r, type, q));
      if (blob && blob.size <= UPLOAD_LIMIT) {
        bmp.close?.();
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + ext, { type });
      }
    }
    side = Math.round(side * 0.8);
  }
  bmp.close?.();
  return file; // the server will say it's too large
}

const integrations = {
  Core: {
    async UploadFile({ file }) {
      const fd = new FormData();
      fd.append("file", await shrinkImage(file));
      return request("POST", "/files", fd);
    },
    SendEmail: (args) => request("POST", "/integrations/SendEmail", args),
    async InvokeLLM() { throw new Error("AI features are not available in the demo."); },
    async GenerateImage() { throw new Error("AI features are not available in the demo."); },
  },
};

export const base44 = { entities, auth, functions, integrations };
export const ev = { request };
