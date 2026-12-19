import { expect, test } from 'bun:test';
import { subjectOf, studioShadow, placement, supports, STUDIO } from '../../src/lib/studioShadow.js';

// A figure on a plinth: a tall body standing on a wide, low base, with clear space all round
function figure(W = 400, H = 400) {
  const a = new Uint8Array(W * H);
  const fill = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * W + x] = 255; };
  fill(170, 60, 230, 320); // body
  fill(130, 320, 270, 350); // plinth
  return { a, W, H };
}
const side = 700;
function layer(f) {
  const { a, W, H } = figure();
  const s = subjectOf(a, W, H);
  const frame = placement(s, side, side, STUDIO.pad);
  return { s, frame, L: studioShadow(s, frame, { ...STUDIO, ...f }) };
}
// Where the darkness sits left to right on the finished picture
function centre(L) {
  let sum = 0, mass = 0;
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const v = L.shade[y * L.w + x]; sum += v * (L.x + ((x + 0.5) * L.width) / L.w); mass += v; }
  return sum / Math.max(1e-9, mass);
}
const total = (L) => L.shade.reduce((t, v) => t + v, 0);

test('the item is found, and its whole base bears weight', () => {
  const { a, W, H } = figure();
  const s = subjectOf(a, W, H);
  expect(s.box).toEqual({ x0: 130, y0: 60, x1: 270, y1: 350 });
  expect(s.foot.every((v) => v > 0 && v < 0.01)).toBe(true);
  const [feet, split] = supports(s, 300, 600);
  expect(feet.filter(Boolean).length).toBeGreaterThan(feet.length * 0.9);
  expect(split).toBe(false);
  expect(subjectOf(new Uint8Array(100), 10, 10)).toBe(null);
});

test('cast and contact shadows are separate, and the light direction moves the cast', () => {
  const f = { strength: 0.9, direction: -168, reach: 0.52, softness: 0.25, contact: 0.7 };
  const both = layer(f).L, contact = layer({ ...f, strength: 0 }).L, cast = layer({ ...f, contact: 0 }).L;
  expect(layer({ ...f, strength: 0, contact: 0 }).L).toBe(null);
  expect(total(contact)).toBeGreaterThan(0);
  expect(total(cast)).toBeGreaterThan(total(contact));
  expect(total(both)).toBeGreaterThan(total(cast));
  // Light from the other side throws the shadow the other way (LotStudio's own test asks for 95px at this size)
  const other = layer({ ...f, contact: 0, direction: -12 }).L;
  expect(centre(cast) + 95).toBeLessThan(centre(other));
});

test('the shadow stays on the floor: dark at the base, none at head height, never fully black', () => {
  const { frame, L } = layer({});
  const at = (px, py) => { const x = Math.floor(((px - L.x) / L.width) * L.w), y = Math.floor(((py - L.y) / L.height) * L.h); return x < 0 || y < 0 || x >= L.w || y >= L.h ? 0 : L.shade[y * L.w + x]; };
  const baseY = frame.y + frame.h;
  expect(at(frame.x + frame.w / 2, baseY - 2)).toBeGreaterThan(0.3); // under the plinth
  expect(at(frame.x - 0.5 * frame.w, frame.y + frame.h * 0.1)).toBe(0); // beside the head
  expect(Math.max(...L.shade)).toBeLessThanOrEqual(0.96);
  expect(at(frame.x - 0.15 * frame.w, baseY - 0.03 * frame.h)).toBeGreaterThan(0.005); // soft cast to the back-left
});
