// Studio shadow for a cut-out photo, ported from LotStudio (StudioShadow.swift, Floor.swift, Render.swift).
// The shadow is its own layer on the floor: nothing here changes the item's pixels or its outline.
// Everything in this file is plain arithmetic on pixel arrays, so it runs in a browser or in tests.
// Coordinates are in pixels with y pointing down.

// LotStudio's default studio light (Finish.studioLight with no detected light)
export const STUDIO = { direction: -155, reach: 0.25, softness: 0.6, strength: 0.52, contact: 0.65, pad: 0.09 };

const clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
const int = Math.trunc;

// Box of the pixels that are not transparent: { x0, y0, x1, y1 } with x1 and y1 one past the end
export function bounds(alpha, w, h, min = 12) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (alpha[row + x] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

// Shrink (or stretch) an alpha mask by averaging the source pixels each new pixel covers
export function resampleAlpha(src, sw, sh, dw, dh) {
  const out = new Uint8Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const ya = int((y * sh) / dh), yb = Math.max(ya + 1, int(((y + 1) * sh) / dh));
    for (let x = 0; x < dw; x++) {
      const xa = int((x * sw) / dw), xb = Math.max(xa + 1, int(((x + 1) * sw) / dw));
      let sum = 0, n = 0;
      for (let yy = ya; yy < yb && yy < sh; yy++) for (let xx = xa; xx < xb && xx < sw; xx++) { sum += src[yy * sw + xx]; n++; }
      out[y * dw + x] = n ? Math.round(sum / n) : 0;
    }
  }
  return out;
}

// The item: its mask cropped to its box, and for each column how far its lowest solid pixel sits above the bottom
// (as a share of the item's height). Zero means nothing near the floor in that column.
export function subjectOf(alpha, W, H) {
  const b = bounds(alpha, W, H);
  if (!b) return null;
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  const cut = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) cut.set(alpha.subarray((b.y0 + y) * W + b.x0, (b.y0 + y) * W + b.x1), y * w);
  const count = Math.min(w, 640);
  const contact = new Float64Array(count);
  const limit = int((Math.min(w, h) * 23) / 100);
  for (let col = 0; col < count; col++) {
    const x = b.x0 + int((col * w) / count);
    for (let d = 0; d <= limit; d++) {
      const row = b.y1 - 1 - d;
      if (row < 0) break;
      if (alpha[row * W + x] > 160) { contact[col] = (d + 1) / h; break; }
    }
  }
  const filled = Float64Array.from(contact);
  for (let i = 0; i < count; i++) {
    if (!(filled[i] > 0)) continue;
    const sub = Array.from(filled.subarray(Math.max(0, i - 3), Math.min(count - 1, i + 3) + 1)).sort((p, q) => p - q);
    if (Math.abs(sub[sub.length >> 1] - filled[i]) > 0.012) contact[i] = 0;
    if (i > 1 && i < count - 2 && Math.abs(filled[i - 2] - filled[i + 2]) > 0.026) contact[i] = 0;
  }
  return { alpha: cut, w, h, foot: contact, box: b };
}

// Which columns actually bear weight. A wire and a foot can come equally close to the floor,
// so this measures how thick the item is just above its lower edge.
export function supports(s, rw, rh) {
  const count = s.foot.length;
  if (!count) return [[], false];
  const unit = Math.min(rw, rh), step = rw / count;
  const ty = Math.max(0, Math.floor(s.h - Math.min(s.h, s.w) * 0.3)), th = s.h - ty;
  const h = 175;
  const mask = resampleAlpha(s.alpha.subarray(ty * s.w), s.w, th, count, h);
  const px = (h * s.h) / th;
  let feet = new Array(count).fill(false);
  for (let x = 0; x < count; x++) {
    const v = s.foot[x];
    if (!(v > 0 && v * rh < 0.17 * unit)) continue;
    const last = Math.min(h - 1, Math.max(0, h - int(v * px)));
    const top = Math.max(0, last - int(((0.046 * unit) / rh) * px));
    let mass = 0;
    for (let y = top; y <= last; y++) if (mask[y * count + x] > 125) mass++;
    feet[x] = mass * 4 >= 3 * (last - top + 1);
  }
  const runs = feet.slice();
  const radius = Math.max(1, int((0.007 * unit) / step));
  for (let i = 0; i < count; i++) {
    let on = 0, n = 0;
    for (let k = Math.max(0, i - radius); k <= Math.min(count - 1, i + radius); k++) { n++; if (runs[k]) on++; }
    feet[i] = s.foot[i] > 0 && on * 2 >= n;
  }
  const minPos = (from, to) => { let m = Infinity; for (let i = from; i < to; i++) if (s.foot[i] > 0 && s.foot[i] < m) m = s.foot[i]; return m === Infinity ? 1 : m; };
  const third = Math.max(1, int(count / 3));
  const outer = Math.max(minPos(0, third), minPos(count - third, count)) * rh;
  const middle = Array.from(s.foot.subarray(int(count / 3), int((count * 2) / 3) + 1)).filter((v) => v > 0).sort((p, q) => p - q);
  const elevated = !middle.length || middle[middle.length >> 1] * rh > outer + 0.036 * unit;
  const separated = outer < 0.15 * unit && elevated;
  if (separated) for (let i = 0; i < count; i++) if (s.foot[i] * rh > outer + 0.029 * unit) feet[i] = false;
  const multipleFeet = separated || feet.filter(Boolean).length < int(count / 3);
  // Remove short raised stretches, such as the free end of a power cord
  let cursor = 0;
  while (cursor < count) {
    if (!feet[cursor]) { cursor++; continue; }
    const first = cursor;
    while (cursor < count && feet[cursor]) cursor++;
    let bottom = Infinity;
    for (let k = first; k < cursor; k++) if (s.foot[k] < bottom) bottom = s.foot[k];
    bottom = (bottom === Infinity ? 0 : bottom) * rh;
    if (!multipleFeet && (cursor - first) * step < Math.min(0.18 * unit, 1.9 * bottom) && bottom > 0.035 * unit) for (let k = first; k < cursor; k++) feet[k] = false;
  }
  if (feet.filter(Boolean).length < Math.max(3, int(count / 55))) feet = Array.from(s.foot, (v) => v > 0 && v * rh < 0.065 * unit);
  return [feet, multipleFeet];
}

// Three box-blur passes each way: close to a Gaussian, and cheap
export function smooth(values, w, h, radius) {
  if (!radius) return;
  const scratch = new Float32Array(values.length);
  const div = 1 / (2 * radius + 1);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let x = -radius; x < w; x++) {
        if (x + radius < w) sum += values[row + x + radius];
        if (x > radius) sum -= values[row + x - radius - 1];
        if (x >= 0) scratch[row + x] = sum * div;
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -radius; y < h; y++) {
        if (y + radius < h) sum += scratch[(y + radius) * w + x];
        if (y > radius) sum -= scratch[(y - radius - 1) * w + x];
        if (y >= 0) values[y * w + x] = sum * div;
      }
    }
  }
}

// The shadow for an item drawn into `rect` ({ x, y, w, h } on the final picture).
// Returns null for no shadow, or { x, y, width, height, w, h, shade }: a w×h grid of darkness (0 to 0.96)
// to be stretched over the box at x, y, width, height. Its colour is SHADOW_RGB.
export const SHADOW_RGB = [25, 22, 20];
export function studioShadow(subject, rect, f = STUDIO) {
  const minX = rect.x, maxY = rect.y + rect.h;
  const u = Math.min(rect.w, rect.h);
  if (!(u > 0) || !(f.contact > 0 || (f.reach > 0 && f.strength > 0))) return null;
  // eslint-disable-next-line prefer-const
  let [sup, split] = supports(subject, rect.w, rect.h);
  const count = sup.length;
  if (!count) return null;
  // A receding plinth has a continuous outline, while a rear foot can sit higher in the picture than the front pair
  const vScale = rect.h / u;
  const run = Math.max(2, int((count * 0.045 * u) / rect.w));
  const firstOn = sup.indexOf(true), lastOn = sup.lastIndexOf(true);
  const first = firstOn < 0 ? 0 : firstOn, last = lastOn < 0 ? count - 1 : lastOn;
  const solid = sup.filter(Boolean).length / count > 0.68;
  const profile = Array.from(subject.foot, (v) => v * vScale);
  const pos = (from, to) => { const a = []; for (let k = from; k <= to; k++) if (profile[k] > 0) a.push(profile[k]); return a; };
  for (let i = 0; i < count; i++) {
    if (sup[i] || !(profile[i] > 0) || !(profile[i] < 0.222)) continue;
    const a = pos(Math.max(0, i - run), Math.min(count - 1, i + run));
    if (!(a.length > int(run / 2))) continue;
    if (solid && !split && Math.max(...a) - Math.min(...a) < 0.064) sup[i] = true;
    if (split && (i < first - run || i > last + run) && profile[i] < 0.155) {
      const left = pos(Math.max(0, i - 2 * run), i), right = pos(i, Math.min(count - 1, i + 2 * run));
      const lmin = left.length ? Math.min(...left) : 1, rmin = right.length ? Math.min(...right) : 1;
      const lmax = left.length ? Math.max(...left) : 0, rmax = right.length ? Math.max(...right) : 0;
      if (profile[i] <= Math.min(lmin, rmin) + 0.018 && lmax > profile[i] + 0.014 && rmax > profile[i] + 0.012) sup[i] = true;
    }
  }
  const columns = []; for (let i = 0; i < count; i++) if (sup[i]) columns.push(i);
  const angle = (f.direction * Math.PI) / 180, soft = clamp(f.softness, 0, 1);
  const reach = Math.min(rect.h, 2.1 * u) * clamp(f.reach, 0, 0.85);
  const dx = Math.cos(angle) * reach, dy = Math.sin(angle) * reach;
  const pad = u * (0.16 + 0.19 * soft);
  const box = { x: minX + Math.min(0, dx) - pad, y: maxY + Math.min(0, dy) - pad - 0.27 * u, w: rect.w + Math.abs(dx) + 2 * pad, h: Math.abs(dy) + 2 * pad + 0.27 * u };
  // Keep the working grid small on very large pictures
  const density = Math.min(1.4, Math.max(0.0001, Math.min(760 / u, 1640 / Math.max(box.w, box.h))));
  const w = Math.max(3, Math.ceil(box.w * density)), h = Math.max(3, Math.ceil(box.h * density));
  const k = w / box.w;
  const n = w * h, unit = u * k;
  const origin = (minX - box.x) * k, floorY = (maxY - box.y) * k;
  const distances = Array.from(subject.foot, (v) => v * rect.h * k);
  const values = columns.map((c) => distances[c]).sort((p, q) => p - q);
  const baseline = values.length ? values[values.length >> 1] : 0;
  const width = rect.w * k;
  const shade = new Float32Array(n);
  const add = (buffer, blur, amount) => {
    const radius = Math.min(int(Math.max(w, h) / 2), Math.max(0, Math.round(blur)));
    smooth(buffer, w, h, radius);
    for (let i = 0; i < n; i++) if (buffer[i] > 0) { const value = Math.min(0.96, buffer[i] * amount); shade[i] += value * (1 - shade[i]); }
  };

  // The cast shadow: press the whole outline onto the floor one height band at a time.
  // Each band is spread and softened by how far it is above the base.
  if (f.strength > 0 && reach > 0) {
    const aw = Math.max(8, Math.min(1060, Math.ceil(width)));
    const ah = Math.max(36, Math.min(840, Math.ceil(k * rect.h)));
    const mask = resampleAlpha(subject.alpha, subject.w, subject.h, aw, ah);
    const vx = dx * k, vy = dy * k;
    const halfStep = Math.max(0.55, (width / aw) * 0.55);
    const sweep = Math.min(1, reach / (u * 0.16));
    const depth = unit * (split ? 0.028 : 0.034);
    const grounded = baseline + depth;
    const ground = new Float64Array(aw).fill(grounded);
    const weight = new Float32Array(aw).fill(1);
    // Thin material at the edges, such as a lamp lead, can leave a light trace but can't define a second base
    for (let x = 0; x < aw; x++) {
      const i = Math.min(count - 1, int((x * count) / aw));
      const radius = Math.max(1, int(run / 3));
      let sum = 0, m = 0;
      for (let c = Math.max(0, i - radius); c <= Math.min(count - 1, i + radius); c++) if (sup[c]) { sum += distances[c]; m++; }
      if (m) ground[x] = sum / m + depth;
      else {
        ground[x] = Math.max(grounded, unit * (split ? 0.116 : 0.055));
        if (!split && (i < first || i > last)) weight[x] = 0.12;
        else if (split) weight[x] = 0.61;
      }
      if (profile[i] > 0 && !sup[i] && (i < first || i > last)) weight[x] = 0.14;
    }
    const bands = 6;
    const cast = new Float32Array(n);
    for (let band = 0; band < bands; band++) {
      const field = new Float32Array(n);
      const t = (band + 0.5) / bands;
      const blur = unit * (0.014 + soft * 0.014 + (0.032 + soft * 0.11) * t);
      const halfDepth = Math.max(1.15, depth * (1.03 - 0.25 * t));
      const near = int((ah * band) / bands), far = int((ah * (band + 1)) / bands);
      for (let j = near; j < far; j++) {
        const z = (j + 0.5) / ah;
        const row = (ah - j - 1) * aw;
        const blend = Math.min(1, z * 2.25);
        const shift = origin + z * vx;
        for (let x = 0; x < aw; x++) {
          const m = mask[row + x];
          if (m < 8) continue;
          const base = ground[x] * (1 - blend) + grounded * blend;
          const center = floorY - base + z * vy;
          const y0 = Math.max(0, Math.floor(center - halfDepth)), y1 = Math.min(h - 1, Math.ceil(center + halfDepth));
          if (y1 < y0) continue;
          const xx = shift + ((x + 0.5) * width) / aw;
          const left = Math.max(0, Math.floor(xx - halfStep)), right = Math.min(w - 1, Math.floor(xx + halfStep));
          if (left > right) continue;
          const a = (m / 255) * (weight[x] + (1 - weight[x]) * Math.max(0, Math.min(1, (z - 0.24) * 3)));
          for (let col = left; col <= right; col++) {
            let index = y0 * w + col;
            for (let y = y0; y <= y1; y++) { if (a > field[index]) field[index] = a; index += w; }
          }
        }
      }
      smooth(field, w, h, Math.min(int(Math.min(w, h) / 2), Math.max(1, Math.round(blur))));
      const power = (1.0 - 0.42 * t) * (1 + soft * t * 0.6);
      for (let i = 0; i < n; i++) {
        if (!(field[i] > 0)) continue;
        const v = field[i] * power, a = cast[i];
        // Overlapping bands blend without a hard seam and without counting the same darkness twice
        const hi = Math.max(a, v), lo = Math.min(a, v);
        cast[i] = hi + 0.26 * lo * (1 - hi);
      }
    }
    const gain = f.strength * (0.385 - 0.085 * soft) * sweep;
    for (let i = 0; i < n; i++) shade[i] = cast[i] * gain;
  }

  // The contact shadow: dark right where the item meets the floor, clear between its feet
  if (f.contact > 0) {
    const step = width / count;
    const rim = Math.max(0.8, unit * 0.0016);
    const ring = new Float32Array(n);
    for (let column = 0; column < count; column++) {
      const supported = sup[column];
      const y = distances[column];
      if (!(supported || (y > 0 && y < unit * 0.095))) continue;
      const x0 = Math.max(0, Math.floor(origin + column * step));
      const x1 = Math.min(w, Math.ceil(origin + (column + 1) * step));
      const y0 = Math.max(0, Math.floor(floorY - y - (supported ? 0.055 : 0.009) * unit));
      const y1 = Math.min(h, Math.ceil(floorY - y + rim));
      if (x1 <= x0 || y1 <= y0) continue;
      const power = supported ? 1 : 0.16;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const a = yy * w + xx; if (power > ring[a]) ring[a] = power; }
    }
    const tight = Float32Array.from(ring), near = Float32Array.from(ring);
    add(tight, Math.max(0.8, unit * 0.0042), f.contact * 0.85);
    add(near, unit * 0.017, f.contact * 0.71);
    add(ring, unit * (0.046 + 0.023 * soft), f.contact * 0.46);
  }
  for (let i = 0; i < n; i++) shade[i] = clamp(shade[i], 0, 0.96);
  return { x: box.x, y: box.y, width: w / k, height: h / k, w, h, shade };
}

// Where the item sits on a picture of the given size: centred, with LotStudio's margin
export function placement(subject, width, height, pad = STUDIO.pad) {
  const scale = Math.min(width / subject.w, height / subject.h) * (1 - 2 * pad);
  const w = scale * subject.w, h = scale * subject.h;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

// In a browser: a cut-out image (transparent background) becomes a finished square picture with the studio shadow.
// Returns a canvas. `background` is a CSS colour, or null for a transparent picture.
export function finishCutout(image, { side = 1200, background = "#ffffff", finish = STUDIO } = {}) {
  const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  const shrink = Math.min(1, 1600 / Math.max(iw, ih));
  const sw = Math.max(1, Math.round(iw * shrink)), sh = Math.max(1, Math.round(ih * shrink));
  const src = document.createElement("canvas"); src.width = sw; src.height = sh;
  const sctx = src.getContext("2d", { willReadFrequently: true });
  sctx.drawImage(image, 0, 0, sw, sh);
  const rgba = sctx.getImageData(0, 0, sw, sh).data;
  const alpha = new Uint8Array(sw * sh);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[4 * i + 3];
  const subject = subjectOf(alpha, sw, sh);
  if (!subject) throw new Error("This picture has no cut-out item in it.");
  const out = document.createElement("canvas"); out.width = side; out.height = side;
  const ctx = out.getContext("2d");
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, side, side); }
  // finish: null leaves the shadow out and just centres the item on the background
  const frame = placement(subject, side, side, (finish || STUDIO).pad);
  const layer = finish ? studioShadow(subject, frame, finish) : null;
  if (layer) {
    const tile = document.createElement("canvas"); tile.width = layer.w; tile.height = layer.h;
    const tctx = tile.getContext("2d");
    const px = tctx.createImageData(layer.w, layer.h);
    for (let i = 0; i < layer.shade.length; i++) { px.data[4 * i] = SHADOW_RGB[0]; px.data[4 * i + 1] = SHADOW_RGB[1]; px.data[4 * i + 2] = SHADOW_RGB[2]; px.data[4 * i + 3] = Math.round(255 * layer.shade[i]); }
    tctx.putImageData(px, 0, 0);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tile, layer.x, layer.y, layer.width, layer.height);
  }
  const b = subject.box;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, b.x0, b.y0, subject.w, subject.h, frame.x, frame.y, frame.w, frame.h);
  return out;
}
