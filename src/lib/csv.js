// Reading spreadsheets saved as CSV (Excel, Google Sheets, RFC and other auction software exports)

export function parseCSV(text) {
  const rows = []; let row = []; let field = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

// Index of the first header matching any of the patterns, or -1
export function findColumn(head, patterns) {
  return head.findIndex((h) => patterns.some((p) => p.test(String(h).trim())));
}

export const toNumber = (v) => Number(String(v ?? "").replace(/[^0-9.]/g, "")) || 0;

// Column names auction software uses for the numbers we need
export const RESERVE_COLUMNS = {
  lot: [/^lot ?(number|no\.?|#)?$/i],
  reserve: [/^reserve( price)?$/i],
  start: [/^start ?bid$/i, /^start(ing)? (bid|price)$/i, /^opening bid$/i, /^opening$/i],
  sale: [/^sale ?(name|title)$/i, /^sale ?(no\.?|number|#)?$/i, /^auction( name)?$/i],
};

// Reads lot number, reserve and starting bid from a seller's export. Nothing else in the
// file (buyers, consignors, notes) is kept or sent anywhere.
export function readReserves(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { error: "That file has no rows under the header." };
  const head = rows[0];
  const col = Object.fromEntries(Object.entries(RESERVE_COLUMNS).map(([k, p]) => [k, findColumn(head, p)]));
  if (col.lot < 0) return { error: "The file needs a column named Lot (or Lot Number)." };
  if (col.reserve < 0 && col.start < 0) return { error: "The file needs a Reserve column (or a starting bid column)." };
  const get = (r, k) => (col[k] >= 0 ? String(r[col[k]] ?? "").trim() : "");
  const lines = rows.slice(1).map((r) => ({
    lot: get(r, "lot"),
    reserve: toNumber(get(r, "reserve")),
    start: toNumber(get(r, "start")),
    sale: get(r, "sale"),
  })).filter((l) => l.lot);
  const sales = [...new Set(lines.map((l) => l.sale).filter(Boolean))];
  return { lines, sales, hasStart: col.start >= 0, hasReserve: col.reserve >= 0 };
}
