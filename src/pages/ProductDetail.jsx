import React, { useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ChevronRight, ArrowLeft } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import ProductDetailContent from "@/components/shared/ProductDetailContent";
import { CATEGORY_LABELS } from "@/lib/categoryConfig";

export default function ProductDetail() {
  const navigate = useNavigate();
  const { id: itemId } = useParams();

  const { data: item } = useQuery({
    queryKey: ["item", itemId],
    queryFn: () => base44.entities.Item.filter({ id: itemId }).then(items => items[0]),
    enabled: !!itemId,
  });

  // Track recently viewed + increment view count
  useEffect(() => { if (item?.title) document.title = `${item.title} · Everything Valuable`; }, [item?.title]);
  useEffect(() => {
    if (itemId) {
      const stored = localStorage.getItem("recentlyViewed");
      const arr = stored ? JSON.parse(stored) : [];
      const filtered = arr.filter(id => id !== itemId);
      const updated = [itemId, ...filtered].slice(0, 50);
      localStorage.setItem("recentlyViewed", JSON.stringify(updated));

      // Increment view_count (fire-and-forget, once per session per item)
      const sessionKey = `viewed_${itemId}`;
      if (!sessionStorage.getItem(sessionKey)) {
        sessionStorage.setItem(sessionKey, "1");
        base44.entities.Item.filter({ id: itemId }).then(items => {
          if (items[0]) {
            base44.entities.Item.update(itemId, { view_count: (items[0].view_count || 0) + 1 });
          }
        });
      }
    }
  }, [itemId]);

  return (
    <div className="w-full bg-white min-h-screen">
      <div className="mx-auto flex min-w-0 max-w-[1440px] items-center gap-4 px-4 py-4 md:px-10">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <span className="h-4 w-px bg-neutral-300 shrink-0" aria-hidden />
        <nav className="flex items-center gap-1.5 text-xs text-neutral-500 min-w-0">
          <Link to="/" className="hover:text-neutral-900 shrink-0">Home</Link>
          <ChevronRight className="w-3 h-3 shrink-0" />
          <Link to="/browse" className="hover:text-neutral-900 shrink-0">All items</Link>
          {item && (
            <>
              <ChevronRight className="w-3 h-3 shrink-0" />
              <Link to={`/browse?category=${item.category}`} className="hover:text-neutral-900 shrink-0">
                {CATEGORY_LABELS[item.category] || "Other"}
              </Link>
              <ChevronRight className="w-3 h-3 shrink-0 hidden sm:block" />
              <span className="text-neutral-800 truncate hidden sm:block">{item.title}</span>
            </>
          )}
        </nav>
      </div>

      <ProductDetailContent itemId={itemId} />
    </div>
  );
}
