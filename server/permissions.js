import { hourMs } from '../src/lib/timing.js';
import { runHours } from './pricing.js';
// Who can read and write what. Base44 had no rules set, so anyone could change anything from the browser.

import { isAdmin, isSeller } from './auth.js';

// Readable by anyone (private fields are still removed below)
const PUBLIC = new Set(['Item', 'Bid', 'LotUpdate', 'SellerProfile', 'Artist', 'RealEstateListing', 'RealEstateAgent', 'ItemHotspot']);

// A private record belongs to whoever's email appears in one of these fields
const OWNER_FIELDS = ['created_by', 'user_email', 'seller_email', 'buyer_email', 'bidder_email', 'sender_email',
  'recipient_email', 'email', 'agent_email', 'owner_email'];

// Records only admins may touch directly (the server functions still can)
const ADMIN_ONLY_WRITE = new Set(['AdminLog', 'User', 'Bid', 'LotUpdate', 'Setting', 'PasswordReset', 'FeeCharge', 'TermsAgreement']);

// Anyone may send these without an account
const ANON_CREATE = new Set(['SellerInquiry']);

// Item fields a buyer's browser may still change on someone else's listing
const PUBLIC_ITEM_FIELDS = new Set(['view_count', 'watcher_count']);

// Item fields never sent to anyone but the seller and admins
const ITEM_PRIVATE = ['reserve_price', 'below_reserve_percent', 'internal_notes', 'location', 'consignor_name',
  'consignor_email', 'consignor_phone', 'consignor_address', 'consignor_commission_percent', 'consignor_payout_amount',
  'consignor_notes', 'pending_offer_amount', 'pending_offer_email', 'pending_offer_via', 'pending_offer_due_by', 'offer_expired_at',
  'fee_status', 'fee_due_by', 'sale_cancelled_at', 'sale_cancelled_reason', 'consignor_id', 'consignor_paid_at',
  'lot_number', 'inventory_number', 'source_ref', 'sale_ref', 'sale_title'];
const ITEM_EMAILS = ['highest_bidder_email', 'sold_to_email', 'make_it_mine_buyer'];

// Seller profile fields only the seller sees. Buyers get payment details on their invoice instead.
const PROFILE_PRIVATE = ['payment_instructions', 'payment_link', 'invoice_prefix', 'invoice_seq', 'default_due_days',
  'default_tax_rate', 'address_line1', 'address_line2', 'phone', 'contact_email', 'stripe_account_id'];
const PROFILE_PRIVATE_PREFIX = ['default_', 'notify_'];

export function ownsRecord(user, doc) {
  if (!user || !doc) return false;
  const me = String(user.email || '').toLowerCase();
  return OWNER_FIELDS.some((f) => doc[f] && String(doc[f]).toLowerCase() === me);
}

export function canRead(entity, user, doc) {
  if (isAdmin(user)) return true;
  if (entity === 'User') return !!user && doc.email === user.email;
  if (entity === 'AdminLog' || entity === 'EmailLog') return false;
  if (PUBLIC.has(entity)) return true;
  if (entity === 'BuyerProfile' && isSeller(user)) return true; // sellers address their invoices
  // A buyer sees an invoice once the seller sends it, never a draft
  if (entity === 'Invoice' && doc.status === 'draft') return !!user && doc.seller_email === user.email;
  return ownsRecord(user, doc);
}

// The public floor of the falling price, so browsers can draw the PRI$OMETER without seeing the reserve
export function floorPrice(item) {
  const start = item.prisometer_start_price || 0;
  const reserve = item.reserve_price || start * 0.5;
  const below = item.below_reserve_percent || 10;
  return Math.round(reserve * (1 - below / 100) * 100) / 100;
}

// "Kingston, NY 12401" from a seller profile: city, state and ZIP, never the street
export function placeOf(profile) {
  if (!profile) return null;
  const city = String(profile.city || '').trim();
  const state = String(profile.state || '').trim();
  const zip = String(profile.zip || '').trim().slice(0, 10);
  if (city && state) return `${city}, ${state}${zip ? ` ${zip}` : ''}`;
  const loc = String(profile.location || '').trim();
  if (loc && !/\d/.test(loc)) return loc; // a "City, State" line, not a street address
  return city || state || null;
}

// How fast the PRI$OMETER price moves, in dollars per hour. Buyers get this instead of the
// floor and the length, either of which would give away the reserve or the end time.
export function dropPerHour(item) {
  const start = item.prisometer_start_price || 0;
  const hours = runHours(item);
  if (!start || !hours) return null;
  // per real hour, so a test lot on the fast clock drops at its sped-up rate
  return Math.round(((start - floorPrice(item)) / (hours * hourMs(item) / 3600000)) * 10000) / 10000;
}

// Round down to a tidy number: $5 steps under $100, $25 under $1,000, $50 under $5,000, then $100 and $250
export function tidyDown(n) {
  const step = n < 100 ? 5 : n < 1000 ? 25 : n < 5000 ? 50 : n < 25000 ? 100 : 250;
  return Math.max(step, Math.floor(n / step) * step);
}

// Lowest first bid: what the seller set (older Listing Studio listings kept it in estimated_low);
// never above the PRI$OMETER price
export function openingBid(item) {
  const price = item.prisometer_start_price || 0;
  let open = item.opening_bid > 0 ? item.opening_bid : (item.estimated_low > 0 ? item.estimated_low : 0);
  if (price > 0 && (!open || open > price)) open = price;
  return open || 0;
}

function itemView(doc, ctx) {
  const place = ctx.sellerPlaces?.[String(doc.seller_email || '').toLowerCase()] || null;
  return { ...doc, prisometer_floor_price: floorPrice(doc), prisometer_drop_per_hour: dropPerHour(doc), opening_bid: openingBid(doc), display_location: place };
}

// Kept from buyers: the floor and the PRI$OMETER length would reveal the reserve and the end time
const ITEM_SELLER_ONLY = ['prisometer_floor_price', 'prisometer_duration_hours', 'prisometer_run_hours'];

export function sanitize(entity, user, doc, ctx = {}) {
  if (isAdmin(user)) return entity === 'Item' ? itemView(doc, ctx) : doc;
  if (entity === 'Item') {
    const out = itemView(doc, ctx);
    // The seller sees the opening bid they actually set, never a stand-in from the estimate
    if (user && doc.seller_email === user.email) return { ...out, opening_bid: doc.opening_bid ?? null };
    for (const f of ITEM_PRIVATE) delete out[f];
    // A buyer sees where their own offer and their own win stand
    const mine = (email) => !!user && !!email && email === user.email;
    if (mine(doc.pending_offer_email)) for (const f of ['pending_offer_amount', 'pending_offer_email', 'pending_offer_due_by']) out[f] = doc[f];
    if (mine(doc.sold_to_email)) for (const f of ['fee_status', 'fee_due_by']) out[f] = doc[f];
    for (const f of ITEM_SELLER_ONLY) delete out[f];
    for (const f of ITEM_EMAILS) {
      if (out[f] && (!user || out[f] !== user.email)) out[f] = 'another-buyer';
    }
    return out;
  }
  if (entity === 'Bid') {
    const mine = user && doc.bidder_email === user.email;
    const sellerOfItem = user && ctx.itemSellers && ctx.itemSellers[doc.item_id] === user.email;
    if (mine || sellerOfItem) return doc;
    const { bidder_email, ...rest } = doc;
    return { ...rest, bidder_email: 'another-buyer', bidder_name: doc.bidder_name ? doc.bidder_name.split(' ')[0] : 'Bidder' };
  }
  if (entity === 'SellerProfile' && !(user && doc.user_email === user.email)) {
    const out = { ...doc };
    for (const f of PROFILE_PRIVATE) delete out[f];
    for (const k of Object.keys(out)) if (PROFILE_PRIVATE_PREFIX.some((p) => k.startsWith(p))) delete out[k];
    return out;
  }
  return doc;
}

export function canCreate(entity, user, data) {
  if (ANON_CREATE.has(entity)) return true;
  if (!user) return false;
  if (isAdmin(user)) return true;
  if (ADMIN_ONLY_WRITE.has(entity)) return false;
  if (entity === 'Item') return isSeller(user);
  if (entity === 'Invoice') return false; // every sale puts itself on an invoice (server/invoices.js)
  return true;
}

// A Make It Mine checkout holds a lot only while its lock hasn't run out
export function checkoutHeld(doc, now = Date.now()) {
  if (!doc?.make_it_mine_active) return false;
  const exp = doc.make_it_mine_expires ? new Date(doc.make_it_mine_expires).getTime() : 0;
  return !!exp && !Number.isNaN(exp) && exp > now;
}

// Only the server starts a checkout. The browser may clear the fields, never set them.
export function cleanItemWrite(user, data) {
  if (!data || isAdmin(user)) return data;
  const d = { ...data };
  delete d.ev_id; // the Everything Valuable ID is assigned by the server and never changes
  if (d.make_it_mine_active) delete d.make_it_mine_active;
  for (const k of ['make_it_mine_buyer', 'make_it_mine_expires']) if (d[k]) delete d[k];
  // The fee and the offer deadline are the server's to set
  for (const k of ['fee_status', 'fee_due_by', 'pending_offer_due_by', 'offer_expired_at']) delete d[k];
  return d;
}

// Fills in ownership on create so nobody can create records in someone else's name
export function stampOwnership(entity, user, data) {
  if (!user || isAdmin(user)) return data;
  const d = { ...data };
  if (entity === 'Item' || entity === 'InvoiceTemplate' || entity === 'Consignor') d.seller_email = user.email;
  if (entity === 'Item') return { ...cleanItemWrite(user, d), make_it_mine_active: false };
  if (['WatchlistItem', 'PriceAlert', 'CategoryFollow', 'BuyerProfile', 'SupportTicket', 'TermsAgreement', 'SellerApplication'].includes(entity)) d.user_email = user.email;
  if (entity === 'SellerProfile') d.user_email = user.email;
  if (entity === 'Message') d.sender_email = user.email;
  return d;
}

export function canWrite(entity, user, doc, patch) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  if (ADMIN_ONLY_WRITE.has(entity)) return false;
  if (entity === 'Item') {
    if (doc.seller_email === user.email) return true;
    return patch && Object.keys(patch).every((k) => PUBLIC_ITEM_FIELDS.has(k));
  }
  // Only the seller edits an invoice, and only its extras (server/invoices.js checks which fields)
  if (entity === 'Invoice') return doc.seller_email === user.email;
  if (entity === 'Message' && patch && Object.keys(patch).every((k) => k === 'read')) {
    return doc.recipient_email === user.email || doc.sender_email === user.email;
  }
  return ownsRecord(user, doc);
}

export function canDelete(entity, user, doc) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  if (ADMIN_ONLY_WRITE.has(entity)) return false;
  if (entity === 'Item') {
    if (doc.seller_email !== user.email) return false;
    if (['draft', 'scheduled', 'unsold'].includes(doc.status)) return true;
    const untouched = !(doc.highest_bid > 0) && !(doc.bid_count > 0) && !checkoutHeld(doc);
    return ['first_bids', 'buy_now', 'prisometer'].includes(doc.status) && untouched;
  }
  return ownsRecord(user, doc);
}
