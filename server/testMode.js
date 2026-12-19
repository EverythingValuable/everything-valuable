// Test accounts, for trying every journey end to end without touching real lots or buyers.
//
// An admin sets a test inbox in Admin › Settings (stored in the Setting table, never in this public
// code). Every account at a "+" variation of it is a test account: for an inbox of name@icloud.com,
// name+dealer@icloud.com and name+buyer1@icloud.com are test accounts, and all their email lands in
// that one inbox. Test accounts and their lots are only visible to other test accounts and admins,
// test lots run on a fast clock (an hour passes in a minute), and test buyers use pretend cards.

export const TEST_HOUR_MS = 60000;      // on a test lot, one "hour" lasts a minute
export const DECLINE_LAST4 = '0002';    // a test buyer's card ending 0002 is always declined

let cache = { at: 0, inbox: null };

// The test inbox (lowercase), or null. Read through any store-like `s` with filter().
export async function testInbox(s) {
  if (Date.now() - cache.at < 15000) return cache.inbox;
  const [row] = await s.filter('Setting', { key: 'test_inbox' });
  const v = String(row?.value || '').trim().toLowerCase();
  cache = { at: Date.now(), inbox: /^[^@\s+]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null };
  return cache.inbox;
}
export function forgetTestInbox() { cache = { at: 0, inbox: null }; }

// name+anything@domain, for a test inbox of name@domain
export function isTestEmail(email, inbox) {
  if (!inbox || !email) return false;
  const [local, domain] = String(inbox).toLowerCase().split('@');
  const e = String(email).trim().toLowerCase();
  return e.endsWith('@' + domain) && e.startsWith(local + '+') && e.length > local.length + domain.length + 2;
}

// The fields that put a lot on the fast clock (or take it off)
export const clockFields = (isTest) => (isTest ? { is_test: true, hour_ms: TEST_HOUR_MS } : { is_test: false, hour_ms: null });

// A pretend card charge for a test buyer: their card on file decides
export function pretendCharge(profile) {
  const label = String(profile?.card_label || profile?.payment_method_label || '');
  const last4 = (label.match(/(\d{4})\s*$/) || [])[1];
  if (!profile?.has_payment_method && !last4) return { ok: false, error: 'No card on file (test)' };
  if (last4 === DECLINE_LAST4) return { ok: false, error: 'Card declined (test card ending 0002)' };
  return { ok: true, id: `test_${Date.now().toString(36)}` };
}

// testInbox() for code that only has a Base44-style client
export const settingsVia = (base44) => ({ filter: (entity, q) => base44.asServiceRole.entities[entity].filter(q) });

// Test accounts only deal with test lots, and real accounts only with real ones
export function crossesTestLine(userEmail, item, inbox) {
  return isTestEmail(userEmail, inbox) !== !!item?.is_test;
}
