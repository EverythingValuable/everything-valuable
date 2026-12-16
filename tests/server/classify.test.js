import { classifyLots, ruleClassify } from '../../server/classify.js';
import { expect, test } from 'bun:test';

test('AI answer is checked against the site lists', async () => {
  const env = { AI: { run: async () => ({ response: { lots: [
    { id: 'a', category: 'fine_art', subcategory: 'Paintings', period: '1800–1870', style: 'Realism', maker: 'Charles Leickert' },
    { id: 'b', category: 'decorative_art', subcategory: 'Spaceships', period: '1999', style: 'Cubism', maker: 'Gallé' },
  ] } }) } };
  const r = await classifyLots(env, [{ id: 'a', title: 'Charles Leickert Oil Painting' }, { id: 'b', title: 'Galle Cameo Glass Table Lamp, circa 1920' }]);
  expect(r.a).toEqual({ category: 'fine_art', subcategory: 'Paintings', period: '1800–1870', style: 'Realism', maker: 'Charles Leickert', source: 'ai' }); // no date in the title, so the AI's period stands
  expect(r.b.subcategory).toBe('Lighting');   // invalid subcategory falls back to the rule
  expect(r.b.period).toBe('1900–1950');       // invalid period falls back to the rule
  expect(r.b.maker).toBe('Gallé');
});

test('no AI connected uses rules', async () => {
  const r = await classifyLots({}, [{ id: 'x', title: 'Rousseau Signed Art Deco Bronze Tiger' }]);
  expect(r.x.category).toBe('fine_art'); expect(r.x.subcategory).toBe('Sculptures'); expect(r.x.source).toBe('rules');
  expect(ruleClassify({ title: 'Victorian 14K Gold Hinged Bracelet' }).subcategory).toBe('Bracelets');
});
