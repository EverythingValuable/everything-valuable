// "You may be interested": a quiet row of open items at the foot of My Account. It leans toward the categories
// this person has bid on or saved, leaves out anything they already follow or sell, and hides itself when empty.
import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { liveItemsQuery } from "@/lib/liveItems";
import ItemCard from "@/components/shared/ItemCard";

export default function RecommendedItems({ followed = [], userEmail, limit = 4 }) {
  const { data: live = [] } = useQuery(liveItemsQuery);
  const picks = useMemo(() => {
    const mine = new Set(followed.map((i) => i.id));
    const liked = {};
    for (const i of followed) if (i.category) liked[i.category] = (liked[i.category] || 0) + 1;
    const end = (i) => new Date(i.first_bids_end || i.phase_2_end || 8.64e15).getTime();
    return live
      .filter((i) => !mine.has(i.id) && i.seller_email !== userEmail && i.images?.[0])
      .sort((a, b) => (liked[b.category] || 0) - (liked[a.category] || 0) || end(a) - end(b))
      .slice(0, limit);
  }, [live, followed, userEmail, limit]);

  if (!picks.length) return null;
  return (
    <section className="mt-16 border-t border-neutral-200 pt-8" aria-labelledby="interested">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id="interested" className="text-xl text-neutral-950">You may be interested</h2>
        <Link to="/browse" className="text-sm underline underline-offset-4">All items</Link>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {picks.map((item, i) => <ItemCard key={item.id} item={item} index={i} />)}
      </div>
    </section>
  );
}
