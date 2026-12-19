import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { callFunction } from "@/lib/callFunction";

const when = (iso) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const clip = (s) => (s ? (s.length > 400 ? s.slice(0, 400) + "…" : s) : "(empty)");

// Bids placed before the latest change that's still open (the server checks the same rule)
function retractableBids(updates, bids, email) {
  const now = Date.now();
  const open = updates.filter((u) => new Date(u.retract_until).getTime() > now);
  if (!open.length || !email) return { bids: [], until: null };
  const latest = open.reduce((a, b) => (new Date(a.changed_at) > new Date(b.changed_at) ? a : b));
  const cutoff = new Date(latest.changed_at).getTime();
  const mine = bids.filter((b) => b.bidder_email === email && !["retracted", "lost"].includes(b.status) && new Date(b.created_date).getTime() < cutoff);
  return { bids: mine, until: latest.retract_until };
}

// Shown on a lot whose description changed after bidding started: what changed, and for those who
// bid before the change, a way to withdraw their bid.
export default function LotChanges({ item, user }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const { data: updates = [] } = useQuery({
    queryKey: ["lot-updates", item.id],
    queryFn: () => base44.entities.LotUpdate.filter({ item_id: item.id }, "-changed_at"),
    enabled: !!item.description_changed_at,
  });
  const { data: myBids = [] } = useQuery({
    queryKey: ["userBids", item.id, user?.email],
    queryFn: () => base44.entities.Bid.filter({ item_id: item.id, bidder_email: user.email }),
    enabled: !!user?.email && updates.length > 0,
  });

  const shown = updates.filter((u) => u.changes?.length);
  if (!shown.length) return null;
  const live = ["first_bids", "buy_now", "prisometer"].includes(item.status);
  const { bids: canWithdraw, until } = live ? retractableBids(shown, myBids, user?.email) : { bids: [] };

  const withdraw = async () => {
    if (!window.confirm("Withdraw your bid on this item? This can’t be undone, but you can bid again.")) return;
    setBusy(true); setMsg(null);
    try {
      await callFunction("retractBid", { itemId: item.id });
      setMsg("Your bid was withdrawn.");
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      queryClient.invalidateQueries({ queryKey: ["userBids", item.id] });
    } catch (e) {
      setMsg(e.message);
    }
    setBusy(false);
  };

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-neutral-800">
      <p className="font-semibold text-neutral-900">The seller changed this item’s description after bidding started</p>
      <p className="mt-1 text-neutral-700">Last changed {when(shown[0].changed_at)}. Read what changed before you bid.</p>
      <details className="mt-2">
        <summary className="cursor-pointer font-medium text-neutral-900">See what changed</summary>
        <div className="mt-2 space-y-3">
          {shown.map((u) => (
            <div key={u.id}>
              <p className="text-xs text-neutral-500">{when(u.changed_at)}</p>
              {u.changes.map((c) => (
                <div key={c.field} className="mt-1">
                  <p className="font-medium">{c.label}</p>
                  <p className="text-neutral-500"><span className="font-medium">Was:</span> <span className="line-through decoration-neutral-400">{clip(c.before)}</span></p>
                  <p><span className="font-medium">Now:</span> {clip(c.after)}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </details>
      {canWithdraw.length > 0 && (
        <div className="mt-3 border-t border-amber-200 pt-3">
          <p>You bid before this change, so you can withdraw your bid until {when(until)}.</p>
          <button type="button" onClick={withdraw} disabled={busy}
            className="mt-2 inline-flex h-9 items-center rounded-lg border border-neutral-900 bg-white px-3 font-medium text-neutral-900 hover:bg-neutral-100 disabled:opacity-50">
            {busy ? "Withdrawing…" : "Withdraw my bid"}
          </button>
        </div>
      )}
      {msg && <p className="mt-2 font-medium">{msg}</p>}
    </div>
  );
}
