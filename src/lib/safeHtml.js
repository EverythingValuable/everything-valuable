// Sellers can format payment instructions with simple HTML. Buyers see them on invoices and in
// emails, so only a short list of harmless tags survives: no scripts, styles, images, forms or
// event handlers, and links only to https, http, mailto and tel. Plain text keeps its line breaks.

const ALLOWED = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'a', 'h3', 'h4', 'hr',
  'small', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'blockquote']);
const VOID = new Set(['br', 'hr']);

const esc = (t) => t.replace(/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (t) => t.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function hasHtml(input) {
  return /<\/?[a-zA-Z][^<>]*>/.test(String(input || ''));
}

export function safeHtml(input) {
  let s = String(input || '');
  s = s.replace(/<(script|style|iframe|object|embed|template|noscript|textarea|select|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  const tagged = hasHtml(s);
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index));
    last = re.lastIndex;
    const tag = m[2].toLowerCase();
    if (!ALLOWED.has(tag)) continue;
    if (m[1]) { if (!VOID.has(tag)) out += `</${tag}>`; continue; }
    if (tag === 'a') {
      const h = m[3].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const href = h ? (h[1] ?? h[2] ?? h[3] ?? '').trim() : '';
      out += /^(https?:\/\/|mailto:|tel:)/i.test(href)
        ? `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer nofollow">`
        : '<a>';
      continue;
    }
    out += `<${tag}>`;
  }
  out += esc(s.slice(last));
  return tagged ? out : out.replace(/\r?\n/g, '<br>');
}

// Plain text of the same content, for places that can't show HTML
export function htmlToText(input) {
  return String(input || '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h3|h4|tr|blockquote)>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n').trim();
}
