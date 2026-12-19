// Dimensions the way auction catalogs write them: "42 x 33 3/4 in. (106.7 x 85.7 cm.)".
// Inches are shown as fractions to the nearest eighth; centimetres to one decimal.

const IN_TO_CM = 2.54;

export function inchFraction(n) {
  const eighths = Math.round(Number(n) * 8);
  const whole = Math.floor(eighths / 8);
  let num = eighths % 8, den = 8;
  while (num && num % 2 === 0) { num /= 2; den /= 2; }
  if (!num) return String(whole);
  return whole ? `${whole} ${num}/${den}` : `${num}/${den}`;
}

const cm1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };

// One set of measurements: { label, h, w, l } in the given unit ("in" or "cm"). Empty boxes are left out.
export function formatSet({ label, h, w, l }, unit = "in") {
  const given = [h, w, l].map(num).filter((n) => n !== null);
  if (!given.length) return "";
  const inches = given.map((n) => (unit === "cm" ? n / IN_TO_CM : n));
  const cms = given.map((n) => (unit === "cm" ? n : n * IN_TO_CM));
  const text = `${inches.map(inchFraction).join(" x ")} in. (${cms.map(cm1).join(" x ")} cm.)`;
  const name = String(label || "").trim().replace(/:+$/, "");
  return name ? `${name}: ${text}` : text;
}

// Several sets joined the catalog way, with "approx" at the end if asked
export function formatDimensions(sets, { unit = "in", approx = false } = {}) {
  const parts = sets.map((s) => formatSet(s, unit)).filter(Boolean);
  if (!parts.length) return "";
  return parts.join("; ") + (approx ? " approx" : "");
}

// The other unit's value for one box, to show beside what was typed
export function convert(v, unit = "in") {
  const n = num(v);
  if (n === null) return "";
  return unit === "cm" ? inchFraction(n / IN_TO_CM) : cm1(n * IN_TO_CM);
}
