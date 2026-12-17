import { expect, test } from 'bun:test';
import { safeHtml, htmlToText } from '../../src/lib/safeHtml.js';
import { applyCollectiveHudsonSetup, CH_BID_STEPS, CH_PROFILE } from '../../server/setup/collectiveHudson.js';
import { placeOf } from '../../server/permissions.js';

test('payment instructions: simple HTML stays, anything risky goes', () => {
  expect(safeHtml('<p><strong>Wire</strong> only</p><ul><li>a</li></ul>')).toBe('<p><strong>Wire</strong> only</p><ul><li>a</li></ul>');
  expect(safeHtml('<script>alert(1)</script><b onclick="x()">hi</b>')).toBe('<b>hi</b>');
  expect(safeHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
  expect(safeHtml('<a href="https://pay.me/x?a=1&b=2" style="color:red">pay</a>')).toBe('<a href="https://pay.me/x?a=1&b=2" target="_blank" rel="noopener noreferrer nofollow">pay</a>');
  expect(safeHtml('<img src=x onerror=alert(1)><iframe src="//evil"></iframe>ok')).toBe('ok');
  expect(safeHtml('<a href="https://x" onmouseover="y">z</a>')).not.toContain('onmouseover');
  expect(safeHtml('Line one\nLine two & 5 < 6')).toBe('Line one<br>Line two &amp; 5 &lt; 6');
  expect(safeHtml('<a href="x>y">z</a>')).not.toMatch(/href="x/);
  expect(htmlToText('<p>Pay <b>now</b></p><ul><li>Wire</li></ul>')).toBe('Pay now\n• Wire');
});

test('lots show city, state and ZIP, never the street', () => {
  expect(placeOf({ city: 'Kingston', state: 'NY', zip: '12401', address_line1: '34 Post Street' })).toBe('Kingston, NY 12401');
  expect(placeOf({ city: 'Kingston', state: 'NY' })).toBe('Kingston, NY');
});

test('Collective Hudson setup applies once and keeps the name and logo', async () => {
  const meta = {};
  let profile = { id: 'p1', user_email: 'info@collectivehudson.com', display_name: 'Collective Hudson', logo_url: 'L', website: 'https://collectivehudson.com' };
  const s = {
    getMeta: async (k) => meta[k], setMeta: async (k, v) => { meta[k] = v; },
    filter: async () => [profile], update: async (_e, _id, patch) => { profile = { ...profile, ...patch }; return profile; },
  };
  expect(await applyCollectiveHudsonSetup(s)).toBe(true);
  expect(profile.logo_url).toBe('L'); expect(profile.website).toBe('https://collectivehudson.com');
  expect(profile.zip).toBe('12401'); expect(profile.seller_ships).toBe(false); expect(profile.shippers.length).toBe(6);
  expect(profile.bid_increment_tiers).toEqual(CH_BID_STEPS);
  expect(profile.terms_and_conditions).not.toMatch(/BUYER'S PREMIUM|LiveAuctioneers|fall of the auctioneer/i);
  profile.terms_and_conditions = 'edited later';
  expect(await applyCollectiveHudsonSetup(s)).toBe(false);
  expect(profile.terms_and_conditions).toBe('edited later');
  // every step's start is on its own grid, so bids land on round numbers
  for (const t of CH_BID_STEPS) expect(t.min % t.increment).toBe(0);
  expect(safeHtml(CH_PROFILE.payment_instructions)).toContain('<a href="mailto:info@collectivehudson.com"');
});
