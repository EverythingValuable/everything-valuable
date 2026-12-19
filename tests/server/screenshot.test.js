import { test, expect } from 'bun:test';
import { readScreenshot } from '../../server/screenshot.js';

const IMG = 'data:image/jpeg;base64,' + 'A'.repeat(100);
const envWith = (answer) => ({ AI: { run: async (model, input) => { envWith.last = { model, input }; return { response: answer }; } } });

test('reads fields and keeps prices only when sensible', async () => {
  const env = envWith('Here you go: {"title":"Lalaounis 18K Gold Chimera Bracelet","description":"<p>Lalaounis 18K yellow gold</p> bracelet.","maker":"Ilias Lalaounis","dimensions":"2 3/4 x 2.8 in.","inventory_number":"MASTER-6132","reserve":"8,000","starting_bid":"7000","condition_notes":""}');
  const r = await readScreenshot(env, IMG);
  expect(r.fields.title).toBe('Lalaounis 18K Gold Chimera Bracelet');
  expect(r.fields.description).toBe('Lalaounis 18K yellow gold bracelet.');
  expect(r.fields.reserve).toBe(8000);
  expect(r.fields.opening_bid).toBe(7000);
  expect(r.fields.inventory_number).toBe('MASTER-6132');
  const content = envWith.last.input.messages[1].content;
  expect(content[1].image_url.url).toBe(IMG);
});

test('drops a starting bid above the reserve, and unlabeled prices stay empty', async () => {
  const r = await readScreenshot(envWith('{"title":"Clock","reserve":"750","starting_bid":"900"}'), IMG);
  expect(r.fields.reserve).toBe(750);
  expect(r.fields.opening_bid).toBe(null);
  const r2 = await readScreenshot(envWith('{"title":"Clock","reserve":null,"starting_bid":""}'), IMG);
  expect(r2.fields.reserve).toBe(null);
  expect(r2.fields.opening_bid).toBe(null);
});

test('refuses non-images and works without AI', async () => {
  expect((await readScreenshot(envWith('{}'), 'hello')).error).toBeTruthy();
  expect((await readScreenshot({}, IMG)).error).toMatch(/AI/);
  expect((await readScreenshot(envWith('no json here'), IMG)).error).toBeTruthy();
});
