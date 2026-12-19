// Puts each lot in the right place in Everything Valuable's catalog: category, subcategory,
// time period, style and maker. It reads the house's own LiveAuctioneers category (when there is one)
// and asks Cloudflare Workers AI to choose from EV's lists. Without AI it falls back to rules.

import { SUBCATEGORIES, PERIODS, FINE_ART_STYLES, CATEGORY_VALUES } from './taxonomy.js';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

// ── LiveAuctioneers' own categories for a batch of lots ───────────────────────
export async function fetchFacets(ids) {
  const out = {};
  if (!ids.length) return out;
  try {
    const res = await fetch(`https://item-api-prod.liveauctioneers.com/spa/small/item-facets?c=20170802&ids=${ids.map(encodeURIComponent).join(',')}`,
      { headers: { 'User-Agent': 'Mozilla/5.0 (Everything Valuable catalog import)', Accept: 'application/json' } });
    if (!res.ok) return out;
    const data = await res.json();
    for (const f of data?.data || []) {
      const c = f.categories?.[0] || {};
      out[String(f.itemId)] = {
        path: [c.l1CategoryName, c.l2CategoryName, c.l3CategoryName, c.l4CategoryName].filter(Boolean).join(' > '),
        styles: (f.stylePeriods || []).map((s) => s.l1CategoryName).filter(Boolean),
        creators: (f.creators || []).map((s) => s.name || s.l1CategoryName).filter(Boolean),
        materials: (f.materialsTechniques || []).map((s) => s.l1CategoryName).filter(Boolean),
        origins: (f.origins || []).map((s) => s.l1CategoryName).filter(Boolean),
      };
    }
  } catch { /* classify from the title alone */ }
  return out;
}

// ── rules: used when AI is not connected, and to check the AI's answer ───────
const has = (re, s) => re.test(s || '');

export function periodFromText(text) {
  const t = String(text || '');
  const lower = t.toLowerCase();
  const yearM = t.match(/\b(1[0-9]{3}|20[0-2][0-9])(?:'?s)?\b/);
  if (yearM) return periodForYear(Number(yearM[1]));
  const c = lower.match(/\b(early|mid|late)?[\s-]*(1[5-9]|20|21)(?:st|nd|rd|th)[\s-]+c(?:entury|\.)/);
  if (c) {
    const century = Number(c[2]);
    const part = c[1] || '';
    const start = (century - 1) * 100;
    const year = part === 'early' ? start + 15 : part === 'late' ? start + 85 : part === 'mid' ? start + 50 : start + 30;
    return periodForYear(year);
  }
  if (has(/art deco/i, t)) return '1900–1950';
  if (has(/art nouveau|belle [eé]poque|jugendstil|secession/i, t)) return '1870–1900';
  if (has(/victorian/i, t)) return '1870–1900';
  if (has(/mid[- ]century/i, t)) return '1950–2000';
  return null;
}

function periodForYear(y) {
  if (y < 1600) return 'Pre 1600';
  if (y < 1700) return '1600–1700';
  if (y < 1800) return '1700–1800';
  if (y < 1870) return '1800–1870';
  if (y < 1900) return '1870–1900';
  if (y < 1950) return '1900–1950';
  if (y < 2000) return '1950–2000';
  return 'Post 2000';
}

export function ruleClassify(lot) {
  const t = `${lot.title} ${lot.path || ''}`;
  const pick = (category, subcategory) => ({ category, subcategory });
  let r;
  if (has(/\b(chinese|japanese|meiji|ming|qing|cloisonn[eé]|korean|satsuma|imari|jade)\b|asian/i, t)) r = pick('asian_antiques', has(/furniture|cabinet|table|chair/i, t) ? 'Furniture' : has(/painting|scroll|print/i, t) ? 'Artworks' : 'Decorative Arts');
  else if (has(/\b(wrist ?watch|pocket watch)\b/i, t)) r = pick('watches_clocks', has(/pocket/i, t) ? 'Pocket Watches' : 'Wrist Watches');
  else if (has(/\bclocks?\b/i, t)) r = pick('watches_clocks', has(/mantel|mantle|dresser|table clock|carriage/i, t) ? 'Mantle Clocks' : has(/wall/i, t) ? 'Wall Clocks' : has(/tall case|grandfather|floor/i, t) ? 'Standing Clocks' : has(/travel/i, t) ? 'Travel Clocks' : 'Specialty Clocks');
  else if (has(/jewelry|\b(ring|brooch|bracelet|necklace|earrings?|pendant|cufflinks?)\b/i, t)) {
    r = pick('jewelry', has(/cufflink/i, t) ? 'Cufflinks' : has(/brooch|pin\b/i, t) ? 'Brooches' : has(/bracelet|bangle/i, t) ? 'Bracelets' : has(/necklace/i, t) ? 'Necklaces' : has(/earring/i, t) ? 'Earrings' : has(/pendant/i, t) ? 'Pendants' : has(/\bring\b/i, t) ? 'Rings' : 'Other');
  } else if (has(/lamp|chandelier|sconce|torch[eè]re|lighting|pendant light/i, t)) r = pick('decorative_art', 'Lighting');
  else if (has(/sculpture|bronze|bust|statue|figur/i, t) && !has(/vase|urn|lamp|clock/i, t)) r = pick('fine_art', 'Sculptures');
  else if (has(/etching|lithograph|engraving|aquatint|woodcut|print\b|prints/i, t)) r = pick('fine_art', 'Prints & Multiples');
  else if (has(/photograph/i, t)) r = pick('fine_art', 'Photography');
  else if (has(/drawing|pencil|charcoal|pastel|gouache|watercolou?r/i, t)) r = pick('fine_art', has(/watercolou?r|gouache/i, t) ? 'Paintings' : 'Drawings');
  else if (has(/painting|oil on|canvas|panel|paintings/i, t)) r = pick('fine_art', 'Paintings');
  else if (has(/glass|cameo|crystal|pate de verre|murano|daum|gall[eé]|lalique|steuben|legras/i, t)) r = pick('decorative_art', 'Glass');
  else if (has(/silver|sterling|silverplate|flatware|tea set|coffee|tray|christofle|gorham|pewter/i, t)) r = pick('decorative_art', 'Silver & Tableware');
  else if (has(/porcelain|ceramic|pottery|faience|majolica|stoneware|charger|bisque|parian/i, t)) r = pick('decorative_art', 'Ceramics');
  else if (has(/rug|carpet/i, t)) r = pick('decorative_art', 'Rugs & Carpets');
  else if (has(/desk|table|chair|cabinet|settee|sofa|chest|dresser|bench|commode|bookcase|armoire|stool|whatnot|mirror|screen/i, t)) {
    r = pick('furniture', has(/table|desk/i, t) ? 'Tables' : has(/chair|settee|sofa|bench|stool/i, t) ? 'Seating' : has(/mirror/i, t) ? 'Mirrors' : has(/screen/i, t) ? 'Screens' : 'Storage');
  } else r = pick('decorative_art', 'Other');
  return { ...r, period: periodFromText(`${lot.title} ${lot.text || ''}`), style: null, maker: '' };
}

// ── AI ───────────────────────────────────────────────────────────────────────
function prompt(lots) {
  const lists = Object.entries(SUBCATEGORIES).map(([c, subs]) => `${c}: ${subs.join(' | ')}`).join('\n');
  return [
    {
      role: 'system',
      content: `You catalog antiques and fine art for an online marketplace. For each lot, choose:
- category: one of ${CATEGORY_VALUES.join(', ')}
- subcategory: exactly one value from that category's list below
- period: exactly one of ${PERIODS.join(' | ')}, or null if the text gives no clue. "19th century" alone means 1800–1870 unless "late" or a later year is given; "circa 1900" is 1870–1900 if before 1900, else 1900–1950.
- style: for fine_art and decorative_art only, one of ${FINE_ART_STYLES.join(' | ')}, or null
- maker: the artist, designer or maker named in the title (e.g. "Camillo Innocenti", "Daum Nancy", "Gorham"), or "" if none. Never invent one.
Lamps and chandeliers are decorative_art / Lighting even when made of glass. Bronze figures and busts are fine_art / Sculptures. Clocks are watches_clocks. Chinese, Japanese and other Asian works are asian_antiques.
The marketplace's category lists:
${lists}
Answer with JSON only: {"lots":[{"id":"...","category":"...","subcategory":"...","period":...,"style":...,"maker":"..."}]} in the same order as given.`,
    },
    {
      role: 'user',
      content: `Catalog these ${lots.length} items. Return one entry per item, using each item's id.\n\n` + lots.map((l, i) => [
        `Item ${i + 1}`,
        `id: ${l.id}`,
        `title: ${l.title}`,
        l.path ? `house category: ${l.path}` : '',
        l.styles?.length ? `house style: ${l.styles.join(', ')}` : '',
        l.text ? `description: ${String(l.text).replace(/\s+/g, ' ').slice(0, 350)}` : '',
      ].filter(Boolean).join('\n')).join('\n\n'),
    },
  ];
}

export function parseJson(s) {
  if (s && typeof s === 'object') return s;
  const m = String(s || '').match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
}

function validate(ai, fallback) {
  const out = { ...fallback };
  if (!ai) return { ...out, source: 'rules' };
  if (CATEGORY_VALUES.includes(ai.category)) {
    out.category = ai.category;
    const subs = SUBCATEGORIES[ai.category] || [];
    out.subcategory = subs.includes(ai.subcategory) ? ai.subcategory : (out.category === fallback.category ? fallback.subcategory : subs.includes('Other') ? 'Other' : null);
  }
  // A date written in the title or description ("circa 1920", "late 19th century") beats the AI's reading
  if (!fallback.period && PERIODS.includes(ai.period)) out.period = ai.period;
  out.style = FINE_ART_STYLES.includes(ai.style) && ['fine_art', 'decorative_art'].includes(out.category) ? ai.style : null;
  out.maker = typeof ai.maker === 'string' ? ai.maker.slice(0, 120) : '';
  return { ...out, source: 'ai' };
}

// lots: [{ id, title, text, path, styles }] → { [id]: { category, subcategory, period, style, maker, source } }
export let lastError = null;
export async function classifyLots(env, lots) {
  lastError = null;
  const results = {};
  const fallback = Object.fromEntries(lots.map((l) => [l.id, ruleClassify(l)]));
  if (!env.AI) {
    for (const l of lots) results[l.id] = { ...fallback[l.id], source: 'rules' };
    return results;
  }
  for (let k = 0; k < lots.length; k += 10) {
    const batch = lots.slice(k, k + 10);
    let parsed = null;
    try {
      const res = await env.AI.run(MODEL, { messages: prompt(batch), max_tokens: 2000, temperature: 0 });
      parsed = parseJson(res?.response ?? res);
      if (!parsed) lastError = `Unreadable AI answer: ${JSON.stringify(res).slice(0, 300)}`;
    } catch (e) {
      console.error('classify', e?.message);
      lastError = String(e?.message || e);
    }
    if (!parsed && !lastError) lastError = 'AI answer was not readable JSON';
    // Models word their JSON differently: accept {lots:[...]}, a bare array, or any array inside
    const list = Array.isArray(parsed) ? parsed
      : Array.isArray(parsed?.lots) ? parsed.lots
      : (Object.values(parsed || {}).find(Array.isArray) || []);
    if (parsed && !list.length) lastError = `Unexpected AI answer: ${JSON.stringify(parsed).slice(0, 300)}`;
    batch.forEach((l, i) => {
      const byId = list.find((x) => x && String(x.id) === String(l.id));
      const ai = byId || (list.length === batch.length ? list[i] : null);
      results[l.id] = validate(ai, fallback[l.id]);
    });
  }
  return results;
}
