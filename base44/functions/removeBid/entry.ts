import { createClientFromRequest } from 'npm:@base44/sdk@0.8.21';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!['admin', 'super_admin'].includes(user?.role)) {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { bidId, itemId } = await req.json();

    if (!bidId || !itemId) {
      return Response.json({ error: 'bidId and itemId required' }, { status: 400 });
    }

    // Delete the bid
    await base44.asServiceRole.entities.Bid.delete(bidId);

    // Recalculate the high bid from the bids that remain (instead of wiping them all)
    const remaining = (await base44.asServiceRole.entities.Bid.filter({ item_id: itemId }))
      .filter((b: any) => b.id !== bidId && b.status !== 'lost');
    const top = remaining.reduce((best: any, b: any) => (!best || b.amount > best.amount ? b : best), null);

    await base44.asServiceRole.entities.Item.update(itemId, {
      highest_bid: top ? top.amount : 0,
      highest_bidder_email: top ? top.bidder_email : null,
      bid_count: remaining.length,
    });
    if (top && top.status === 'outbid') {
      await base44.asServiceRole.entities.Bid.update(top.id, { status: 'active' });
    }

    return Response.json({ success: true, highest_bid: top ? top.amount : 0, bid_count: remaining.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});