// Sends the site's emails through Cloudflare Email Service.
// Pages can't hold an email binding, so the site calls a small private Worker ("ev-mailer") over a
// Service binding named MAILER; that Worker holds the EMAIL binding and only sends from
// @mail.everythingvaluable.com. Every email is also written to EmailLog with what happened.
// With no MAILER binding (tests, local runs) emails are only logged.

import { store } from './store.js';

export const FROM = { email: 'notifications@mail.everythingvaluable.com', name: 'Everything Valuable' };
export const REPLY_TO = 'info@everythingvaluable.com';
export const SITE = 'https://everythingvaluable.com';

// The logo in emails. It must load for anyone, so while the site is behind Cloudflare Access it comes from
// the public GitHub repo; once the site is public, switch this to `${SITE}/email/logo.png`.
export const LOGO_URL = 'https://raw.githubusercontent.com/EverythingValuable/everything-valuable/cloudflare/public/email/logo.png';

let transport = null;
export function setMailTransport(t) { transport = t || null; }

// The full test spaces its emails out, so a burst doesn't teach inbox filters to junk us
let paceMs = 0, lastSend = 0;
export function setMailPace(ms) { paceMs = ms || 0; }

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isHtml = (s) => /<(html|body|p|div|table|br|h[1-6]|a)\b/i.test(String(s || ''));
const strip = (html) => String(html || '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|div|h[1-6]|tr|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();

// Plain text to a simple branded HTML email: paragraphs, and links made clickable
function linkify(line) {
  return esc(line).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" style="color:#d7381b">$1</a>');
}
export function wrap(text, { html = false } = {}) {
  const paras = html ? String(text || '').replace(/<p>/gi, '<p style="margin:0 0 16px;line-height:1.5">')
    .replace(/(^|[^"'=>])(https?:\/\/[^\s<"]+[^\s<".,;:!?)])/g, '$1<a href="$2" style="color:#d7381b">$2</a>')
    : String(text || '').trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;line-height:1.5">${p.split('\n').map(linkify).join('<br>')}</p>`).join('');
  return `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#171717">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px">
<tr><td style="padding:24px 28px 8px"><img src="${LOGO_URL}" width="200" alt="Everything Valuable" style="display:block;width:200px;height:auto;border:0;font-weight:600;font-size:16px;color:#171717"></td></tr>
<tr><td style="padding:16px 28px 8px;font-size:15px">${paras}</td></tr>
<tr><td style="padding:8px 28px 24px;font-size:12px;color:#737373;border-top:1px solid #f0efed">Everything Valuable · Questions? Reply to this email or write to ${REPLY_TO}.</td></tr>
</table></td></tr></table></body></html>`;
}

// One email. `body` may be plain text or HTML. Never throws: a failed send is logged, not fatal.
export async function deliver(db, { to, subject, body, kind = null, from_name, reply_to, pref = null }, by = 'system') {
  const s = store(db);
  const recipients = [].concat(to || []).map((x) => String(x).trim()).filter(Boolean);
  if (!recipients.length || !subject) return { sent: false, error: 'missing to or subject' };
  // A seller can switch some emails off in Account. `pref` names the switch (notify_sold, notify_offer, notify_question).
  if (pref) {
    const [profile] = await s.filter('SellerProfile', { user_email: recipients[0] });
    if (profile && profile[pref] === false) return { sent: false, skipped: pref };
  }
  // A whole HTML page is sent as it is; a fragment (<p>…</p>) or plain text goes in the EV layout
  const html = /<html\b/i.test(String(body || '')) ? String(body) : isHtml(body) ? wrap(body, { html: true }) : wrap(body);
  const text = isHtml(body) ? strip(body) : String(body || '');
  let result = { sent: false, logged: true };
  if (transport) {
    const wait = lastSend + paceMs - Date.now();
    if (paceMs && wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastSend = Date.now();
    try {
      const res = await transport.fetch('https://ev-mailer/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: { ...FROM, name: from_name || FROM.name }, to: recipients, subject, html, text, replyTo: reply_to || REPLY_TO }),
      });
      const data = await res.json().catch(() => ({}));
      result = data.ok ? { sent: true, message_id: data.messageId || null } : { sent: false, error: data.code || data.error || `HTTP ${res.status}` };
    } catch (e) {
      result = { sent: false, error: e.message };
    }
  }
  try {
    await s.create('EmailLog', { to: recipients.join(', '), subject, body: text.slice(0, 20000), kind, from_name: from_name || FROM.name, reply_to: reply_to || null, sent: result.sent, message_id: result.message_id || null, error: result.error || null }, by);
  } catch { /* logging never blocks a sale */ }
  return result;
}

export const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const lotLink = (id) => `${SITE}/item/${id}`;
