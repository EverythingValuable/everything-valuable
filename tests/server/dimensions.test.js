import { expect, test } from 'bun:test';
import { inchFraction, formatSet, formatDimensions, convert } from '../../src/lib/dimensions.js';

test('inches become catalog fractions', () => {
  expect(inchFraction(42)).toBe('42');
  expect(inchFraction(33.75)).toBe('33 3/4');
  expect(inchFraction(15.5)).toBe('15 1/2');
  expect(inchFraction(0.375)).toBe('3/8');
  expect(inchFraction(7.99)).toBe('8');
});

test('one set, both units, either way round', () => {
  expect(formatSet({ h: '42', w: '33.75' })).toBe('42 x 33 3/4 in. (106.7 x 85.7 cm.)');
  expect(formatSet({ label: 'Clock', h: 18, w: 15.5, l: 8 })).toBe('Clock: 18 x 15 1/2 x 8 in. (45.7 x 39.4 x 20.3 cm.)');
  expect(formatSet({ h: '106.7', w: '85.7' }, 'cm')).toBe('42 x 33 3/4 in. (106.7 x 85.7 cm.)');
  expect(formatSet({ label: 'Frame:', h: '', w: 'abc', l: '-3' })).toBe('');
  expect(convert('33.75')).toBe('85.7');
  expect(convert('85.7', 'cm')).toBe('33 3/4');
});

test('several sets and approx', () => {
  expect(formatDimensions([{ h: 42, w: 33.75 }, { label: 'Frame', h: 50, w: 41 }], { approx: true }))
    .toBe('42 x 33 3/4 in. (106.7 x 85.7 cm.); Frame: 50 x 41 in. (127.0 x 104.1 cm.) approx');
  expect(formatDimensions([{ h: '' }])).toBe('');
});
