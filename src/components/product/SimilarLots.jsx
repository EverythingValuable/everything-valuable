import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import ItemCard from "@/components/shared/ItemCard";

export default function SimilarLots({ item }) {
  const { data: similarItems } = useQuery({
    queryKey: ["similar-lots", item?.category, item?.id],
    queryFn: () =>
      base44.entities.Item.filter({ category: item.category, status: ["first_bids", "buy_now", "prisometer"] }, "-created_date", 9).then(
        (items) => items.filter((i) => i.id !== item.id).slice(0, 8)
      ),
    enabled: !!item?.category && !!item?.id,
  });

  if (!similarItems || similarItems.length === 0) return null;

  return (
    <div className="w-full border-t border-border pt-10 mt-10">
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Discover Also</p>
          <h2 className="font-serif text-2xl font-semibold text-foreground">Similar Lots</h2>
        </div>
        <Link
          to={`/browse?category=${item.category}`}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          View all <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
        {similarItems.map((similar) => (
          <div key={similar.id} className="shrink-0 w-60 sm:w-64">
            <ItemCard item={similar} />
          </div>
        ))}
      </div>
    </div>
  );
}