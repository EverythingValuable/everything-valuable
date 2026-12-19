// Admin actions on lots that a seller can't take back: taking a live lot down.

import { deliver, lotLink } from './mailer.js';

const LIVE = ['scheduled', 'first_bids', 'buy_now', 'prisometer', 'pending_review'];

export async function takeDown(db, s, admin, { id, reason }) {
  const item = await s.get('Item', id);
  if (!item) return { error: 'Lot not found.' };
  if (!LIVE.includes(item.status) && item.status !== 'draft') return { error: 'Only a lot that is not sold or ended can be taken down.' };
  const why = String(reason || '').trim().slice(0, 1000);
  if (!why) return { error: 'Give a reason. The seller sees it.' };
  const now = new Date().toISOString();
  const bids = (await s.filter('Bid', { item_id: id })).filter((b) => !['void', 'retracted'].includes(b.status));
  for (const b of bids) await s.update('Bid', b.id, { status: 'void' });
  const updated = await s.update('Item', id, {
    status: 'withdrawn', withdrawn_at: now, withdrawn_by: admin.email, withdrawn_reason: why,
    previous_status: item.status, highest_bid: 0, highest_bidder_email: null, bid_count: 0, make_it_mine_active: false,
  });
  await s.create('AdminLog', {
    admin_email: admin.email, action_type: 'listing_removed', affected_user_email: item.seller_email,
    target_item_id: id, previous_value: item.status, new_value: 'withdrawn', reason: why,
  }, admin.email);
  if (item.seller_email) {
    await deliver(db, {
      to: item.seller_email, kind: 'lot_taken_down',
      subject: `Your lot was taken down: ${item.title}`,
      body: `Everything Valuable took down your lot "${item.title}" (${item.ev_id || id}).\n\nReason: ${why}\n\n${bids.length ? `The ${bids.length} bid${bids.length === 1 ? '' : 's'} on it were cancelled and the bidders were told. ` : ''}If you have questions, reply to this email.`,
    }, admin.email);
  }
  for (const email of [...new Set(bids.map((b) => b.bidder_email).filter(Boolean))]) {
    await deliver(db, {
      to: email, kind: 'lot_taken_down_bidder',
      subject: `A lot you bid on was withdrawn: ${item.title}`,
      body: `The lot "${item.title}" was withdrawn from Everything Valuable, so your bid on it is cancelled. You won't be charged anything.\n\n${lotLink(id)}`,
    }, admin.email);
  }
  return { item: updated, bids_cancelled: bids.length };
}
