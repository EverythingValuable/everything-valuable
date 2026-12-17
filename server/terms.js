// Buyers agree to the seller's terms of sale and to Everything Valuable's buying rules before
// they bid on a lot or use Make It Mine. The agreement is recorded on the server with a copy of
// the terms as they read at that moment, so a later change by the seller asks the buyer again.

import { EV_TERMS_VERSION } from '../src/lib/terms.js';

export { EV_TERMS_VERSION };

const sellerTerms = (profile) => String(profile?.terms_and_conditions || '').trim();

export async function sellerProfileFor(base44, item) {
  if (!item?.seller_email) return null;
  const [p] = await base44.asServiceRole.entities.SellerProfile.filter({ user_email: item.seller_email });
  return p || null;
}

// The buyer's current agreement for this lot, if the terms haven't changed since
export async function currentAgreement(base44, item, email, profile) {
  const rows = await base44.asServiceRole.entities.TermsAgreement.filter({ item_id: item.id, user_email: email });
  const terms = sellerTerms(profile);
  return rows.find((r) => r.ev_terms_version === EV_TERMS_VERSION && String(r.seller_terms || '') === terms) || null;
}

export async function recordAgreement(base44, item, user, profile, via) {
  return base44.asServiceRole.entities.TermsAgreement.create({
    item_id: item.id,
    item_ev_id: item.ev_id || '',
    user_email: user.email,
    seller_email: item.seller_email || '',
    seller_terms: sellerTerms(profile),
    ev_terms_version: EV_TERMS_VERSION,
    via,
    agreed_at: new Date().toISOString(),
  });
}

// Checks or records the agreement. Returns an error message, or null when the buyer may go on.
// "always" asks for a fresh tick every time (Make It Mine is a purchase).
export async function requireTerms(base44, item, user, { agreed, via, always = false }) {
  const profile = await sellerProfileFor(base44, item);
  if (agreed === true) {
    await recordAgreement(base44, item, user, profile, via);
    return null;
  }
  if (!always && await currentAgreement(base44, item, user.email, profile)) return null;
  return 'Please agree to the terms of sale first.';
}
