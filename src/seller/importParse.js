// Reading a past sale from a spreadsheet: finds the columns, keeps only lots that didn't sell.
import { num } from "./lib";

export const CATEGORIES = [
  ["fine_art", "Fine Art"], ["decorative_art", "Decorative Art"], ["jewelry", "Jewelry"],
  ["watches_clocks", "Watches & Clocks"], ["furniture", "Furniture"], ["asian_antiques", "Asian Art"],
  ["fashion_accessories", "Fashion"], ["collectibles", "Collectibles"], ["other", "Other"],
];

const RULES = [
  ["fine_art", /\b(painting|oil on|watercolou?r|gouache|pastel|etching|lithograph|engraving|aquatint|drawing|print|canvas|sculpture|bronze|bust|portrait|still life)\b/i],
  ["jewelry", /\b(ring|brooch|bracelet|necklace|earrings?|pendant|cufflinks?|diamond|sapphire|emerald|ruby|pearl|14k|18k|carat)\b/i],
  ["watches_clocks", /\b(clock|watch|chronograph|timepiece)\b/i],
  ["asian_antiques", /\b(chinese|japanese|meiji|ming|qing|cloisonn[eé]|korean|satsuma|imari|jade)\b/i],
  ["decorative_art", /\b(lamp|chandelier|sconce|vase|bowl|centerpiece|tray|tea set|coffee set|service|flatware|candelabra|mirror)\b/i],
  ["furniture", /\b(desk|table|chair|cabinet|settee|sofa|chest|dresser|bench|commode|bookcase|armoire|stool|whatnot|nightstand|plant stand)\b/i],
  ["fashion_accessories", /\b(handbag|purse|scarf|compact|hermes|chanel|louis vuitton)\b/i],
];
export function guessCategory(text) {
  for (const [cat, re] of RULES) if (re.test(text || "")) return cat;
  return "decorative_art";
}



// ── spreadsheet reading (CSV saved from Excel, Google Sheets, RFC exports) ───────────
const COLS = {
  title: [/^(lot )?title$/i, /^abstract$/i, /^name$/i, /^item( name)?$/i, /^description short$/i],
  description: [/^description$/i, /^desc$/i, /^lot description$/i, /^details$/i],
  lot_number: [/^lot ?(number|no\.?|#)?$/i],
  estimated_low: [/^(low|est\.? ?low|low ?est(imate)?|estimate low)$/i],
  estimated_high: [/^(high|est\.? ?high|high ?est(imate)?|estimate high)$/i],
  images: [/image/i, /photo/i, /picture/i],
  category: [/^category$/i],
  dimensions: [/dimension|measurement|size/i],
  sold: [/^(sold|status|result)$/i],
  hammer: [/hammer|price realized|sale price|sold price/i],
  opening: [/^opening( bid)?$/i],
  asking: [/pri\$?ometer/i, /^asking( price)?$/i],
  sale: [/^sale ?(name|title)$/i],
  reserve: [/^reserve( price)?$/i],
  maker: [/^(maker|artist|designer)$/i],
};

export function rowsToLots(rows, fileName) {
  const head = rows[0].map((h) => h.trim());
  const idx = {};
  for (const [key, patterns] of Object.entries(COLS)) {
    if (key === "images") { idx.images = head.map((h, i) => (patterns.some((p) => p.test(h)) ? i : -1)).filter((i) => i >= 0); continue; }
    idx[key] = head.findIndex((h) => patterns.some((p) => p.test(h)));
  }
  const get = (r, k) => (idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "");
  return rows.slice(1).map((r, n) => {
    const title = get(r, "title") || get(r, "description").slice(0, 120);
    const status = get(r, "sold").toLowerCase();
    const hammer = num(get(r, "hammer"));
    const sold = hammer > 0 || (status.includes("sold") && !status.includes("unsold") && !status.includes("not")) || status === "yes";
    const images = (idx.images || []).flatMap((i) => String(r[i] || "").split(/[\s,;|]+/)).filter((u) => /^https?:\/\//.test(u));
    return {
      source: "sheet", source_id: `${fileName}:${get(r, "lot_number") || n + 1}`,
      lot_number: get(r, "lot_number"), title, description: get(r, "description"),
      estimated_low: num(get(r, "estimated_low")) || null, estimated_high: num(get(r, "estimated_high")) || null,
      images, dimensions: get(r, "dimensions"), maker: get(r, "maker"),
      category_hint: get(r, "category"), sold,
      asking_hint: num(get(r, "asking")), reserve_hint: num(get(r, "reserve")),
      opening_hint: num(get(r, "opening")), sale_name: get(r, "sale"),
    };
  }).filter((l) => l.title);
}

