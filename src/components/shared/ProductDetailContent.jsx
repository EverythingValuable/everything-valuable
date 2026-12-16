import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { callFunction } from "@/lib/callFunction";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { Heart, Share2, ChevronDown, Bell, MapPin } from "lucide-react";
import { StatusChip } from "@/components/shared/ItemCard";
import { CATEGORY_LABELS } from "@/lib/categoryConfig";
import { useToast } from "@/components/ui/use-toast";
import ProductGallery from "@/components/product/ProductGallery";
import PriceConvergenceModule from "@/components/product/PriceConvergenceModule";
import BidSection from "@/components/product/BidSection";
import ItemMessaging from "@/components/product/ItemMessaging";
import DeliveryOptions from "@/components/product/DeliveryOptions";
import TermsAndConditions from "@/components/product/TermsAndConditions";
import SimilarLots from "@/components/product/SimilarLots";
import SetPriceAlertModal from "@/components/product/SetPriceAlertModal";
import ContactSupportModal from "@/components/shared/ContactSupportModal";
import { useIsMobile } from "@/hooks/use-mobile";
import WinCelebration from "@/components/product/WinCelebration";
import { formatDimensions } from "@/lib/dimensionsParser";
import { useDemoMode } from "@/hooks/useDemoMode";
import useDemoTickingPrice from "@/hooks/useDemoTickingPrice";
import useDemoListing from "@/components/demo/useDemoListing";
import DemoControls from "@/components/demo/DemoControls";
import DemoConvergenceMoment from "@/components/demo/DemoConvergenceMoment";

// Small live price display for the sticky mobile bar
function MobileStickyPrice({ item, demoPrice }) {
  const demoClock = useDemoTickingPrice(demoPrice, item.status === "prisometer" && !item.make_it_mine_active && !item.demo_frozen);
  const [displayPrice, setDisplayPrice] = useState(demoPrice ?? (item.current_price || item.prisometer_start_price));
  const [cents, setCents] = useState(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (demoPrice !== undefined) return; // demo price comes from the demo clock
    if (item.status !== "prisometer" || !item.prisometer_activated_at || item.make_it_mine_active) {
      setDisplayPrice(item.current_price || item.prisometer_start_price);
      return;
    }
    const startTime = new Date(item.prisometer_activated_at).getTime();
    const startPrice = item.prisometer_start_price;
    const reservePrice = item.reserve_price || startPrice * 0.5;
    const belowPercent = item.below_reserve_percent || 10;
    const floorPrice = item.prisometer_floor_price ?? reservePrice * (1 - belowPercent / 100); // the server sends the floor; the reserve stays private
    const durationMs = item.prisometer_duration_hours * 3600000;

    const update = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const price = Math.max(startPrice - (startPrice - floorPrice) * progress, floorPrice);
      setDisplayPrice(price);
      setCents(Math.floor((price % 1) * 10000));
    };
    update();
    intervalRef.current = setInterval(update, 60);
    return () => clearInterval(intervalRef.current);
  }, [item, demoPrice]);

  const shownPrice = demoClock ? demoClock.price : displayPrice;
  const shownCents = demoClock ? demoClock.cents : cents;

  return (
    <span className="font-price text-xl font-bold text-foreground tabular-nums">
      ${Math.floor(shownPrice).toLocaleString("en-US")}
      <span className="text-sm">
        .{shownCents.toString().padStart(4, "0").slice(0, 2)}
        <span className="text-red-500">{shownCents.toString().padStart(4, "0").slice(2)}</span>
      </span>
    </span>
  );
}

const conditionLabels = {
  excellent: "Excellent", very_good: "Very Good", good: "Good", fair: "Fair", as_is: "As Is",
};

function CollapsibleSection({ title, defaultOpen = true, first = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={first ? "" : "border-t border-neutral-100"}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between py-4 text-left group"
      >
        <span className="text-[15px] font-semibold text-neutral-900">{title}</span>
        <ChevronDown className={`w-4 h-4 text-neutral-400 group-hover:text-neutral-700 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="pb-5">{children}</div>}
    </div>
  );
}

function PriceConvergenceModuleWrapper({ item, demoPrice, demoMode }) {
  const [displayPrice, setDisplayPrice] = useState(demoPrice ?? (item.current_price || item.prisometer_start_price));
  const [cents, setCents] = useState(0);
  const [pauseTimeLeft, setPauseTimeLeft] = useState(0);
  const intervalRef = useRef(null);
  const resumedRef = useRef(false);
  const queryClient = useQueryClient();

  const isActive = item.status === "prisometer" && !item.make_it_mine_active;
  const isPaused = (item.status === "prisometer" || item.status === "buy_now") && item.make_it_mine_active;
  const demoClock = useDemoTickingPrice(demoPrice, demoMode && isActive && !isPaused);

  useEffect(() => {
    if (!isPaused || !item.make_it_mine_expires) return;
    resumedRef.current = false;
    const update = async () => {
      const secs = Math.max(0, Math.round((new Date(item.make_it_mine_expires) - Date.now()) / 1000));
      setPauseTimeLeft(secs);
      if (secs === 0 && !resumedRef.current) {
        resumedRef.current = true;
        await callFunction("makeItMine", { itemId: item.id, action: "release" }).catch(() => {});
        queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      }
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [isPaused, item.make_it_mine_expires, item.id, queryClient]);

  const convergenceTriggeredRef = useRef(false);

  useEffect(() => {
    convergenceTriggeredRef.current = false;
  }, [item.id]);

  useEffect(() => {
    if (demoPrice !== undefined) return; // demo price comes from the demo clock
    if (isActive && item.prisometer_activated_at && item.prisometer_duration_hours) {
      const startTime = new Date(item.prisometer_activated_at).getTime();
      const startPrice = item.prisometer_start_price;
      const reservePrice = item.reserve_price || startPrice * 0.5;
      const belowPercent = item.below_reserve_percent || 10;
      const floorPrice = item.prisometer_floor_price ?? reservePrice * (1 - belowPercent / 100); // the server sends the floor; the reserve stays private
      const durationMs = item.prisometer_duration_hours * 3600000;
      const highestBid = item.highest_bid || 0;

      const updatePrice = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / durationMs, 1);
        const calculatedPrice = startPrice - (startPrice - floorPrice) * progress;
        // Never drop below the highest bid
        const effectiveFloor = Math.max(floorPrice, highestBid);
        const currentPrice = Math.max(calculatedPrice, effectiveFloor);
        setDisplayPrice(currentPrice);
        // 4 decimal places: value in 1/10000ths of a dollar
        setCents(Math.floor((currentPrice % 1) * 10000));

        // Trigger convergence when calculated price meets or drops below highest bid
        if (highestBid > 0 && calculatedPrice <= highestBid && !convergenceTriggeredRef.current) {
          convergenceTriggeredRef.current = true;
          base44.functions.invoke("checkPrisometerConvergence", {})
            .then(() => queryClient.invalidateQueries({ queryKey: ["item", item.id] }))
            .catch(() => {});
        }
      };
      updatePrice();
      intervalRef.current = setInterval(updatePrice, 60);
      return () => clearInterval(intervalRef.current);
    } else {
      setDisplayPrice(item.current_price || item.prisometer_start_price);
    }
  }, [item, isActive, demoPrice]);

  const formatPrice = (price) => Math.floor(price).toLocaleString("en-US");

  return (
    <PriceConvergenceModule
      item={item}
      isActive={isActive}
      isPaused={isPaused}
      pauseTimeLeft={pauseTimeLeft}
      displayPrice={demoClock ? demoClock.price : displayPrice}
      cents={demoClock ? demoClock.cents : cents}
      formatPrice={formatPrice}
      demoMode={demoMode}
    />
  );
}

export default function ProductDetailContent({ itemId }) {
  const [user, setUser] = useState(null);
  const [priceAlertOpen, setPriceAlertOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [showWinCelebration, setShowWinCelebration] = useState(false);
  const prevStatusRef = useRef(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [demoOn] = useDemoMode();

  // All hooks must be called unconditionally before any early returns
  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const { data: loadedItem, isLoading } = useQuery({
    queryKey: ["item", itemId],
    queryFn: () => base44.entities.Item.filter({ id: itemId }).then(items => items[0]),
    enabled: !!itemId,
  });

  const demo = useDemoListing(loadedItem);
  const item = demoOn && demo.item ? demo.item : loadedItem;
  const demoOutcome = demoOn ? demo.state.outcome : null;

  // Watch for convergence → trigger celebration for the winner
  useEffect(() => {
    if (!item || !user) return;
    const wasActive = prevStatusRef.current === "prisometer" || prevStatusRef.current === "first_bids" || prevStatusRef.current === "buy_now";
    const justSold = item.status === "sold" && wasActive;
    if (justSold && item.sold_to_email === user.email) {
      setShowWinCelebration(true);
    }
    prevStatusRef.current = item.status;
  }, [item?.status, item?.sold_to_email, user?.email]);

  const { data: existingAgreement } = useQuery({
    queryKey: ["terms-agreement", itemId, user?.email],
    queryFn: () => base44.entities.TermsAgreement.filter({ item_id: itemId, user_email: user?.email }).then(r => r[0] || null),
    enabled: !!itemId && !!user?.email,
  });

  const { data: sellerProfile } = useQuery({
    queryKey: ["seller-profile", item?.seller_email],
    queryFn: () => base44.entities.SellerProfile.filter({ user_email: item.seller_email }).then(r => r[0]),
    enabled: !!item?.seller_email,
  });

  const { data: watchlistEntry } = useQuery({
    queryKey: ["watchlist", itemId, user?.email],
    queryFn: () => base44.entities.WatchlistItem.filter({ item_id: itemId, user_email: user.email }).then(r => r[0] || null),
    enabled: !!itemId && !!user?.email,
  });



  const isSaved = !!watchlistEntry;

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (isSaved) {
        await base44.entities.WatchlistItem.delete(watchlistEntry.id);
      } else {
        await base44.entities.WatchlistItem.create({ item_id: itemId, user_email: user.email });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["watchlist", itemId, user?.email] });
      toast({ title: isSaved ? "Removed from saved items" : "Saved to your watchlist" });
    },
  });

  const shareLot = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) { await navigator.share({ title: item?.title, url }); return; }
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied" });
    } catch { /* closed the share sheet */ }
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-6 pb-12 animate-pulse">
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 lg:p-8 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 aspect-square bg-neutral-100 rounded-xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-20 bg-neutral-100 rounded" />
            <div className="h-8 w-3/4 bg-neutral-100 rounded" />
            <div className="h-24 w-full bg-neutral-100 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-20 text-center">
        <p className="font-serif text-2xl text-muted-foreground">Item not found</p>
      </div>
    );
  }

  const mdComponents = {
    a: ({ node, ...props }) => <a {...props} className="text-primary hover:underline" target="_blank" rel="noopener noreferrer" />,
    p: ({ node, ...props }) => <p {...props} className="mb-3" />,
  };

  const isOpen = ["first_bids", "buy_now", "prisometer"].includes(item.status);
  const sellerName = sellerProfile?.display_name || item.seller_name;
  const iconBtn = "flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white text-sm font-medium text-neutral-800 hover:border-neutral-400 transition-colors";

  const details = [
    item.description && { key: "about", title: "About this lot", open: true, body: (
      <div className="text-sm text-neutral-700 leading-relaxed prose prose-sm max-w-none break-words [overflow-wrap:anywhere]">
        <ReactMarkdown skipHtml={false} components={mdComponents}>{item.description}</ReactMarkdown>
      </div>
    ) },
    item.dimensions && { key: "dims", title: "Dimensions", open: true, body: (
      <div className="text-sm text-neutral-700">{formatDimensions(item.dimensions)}</div>
    ) },
    (item.period || item.materials || item.origin || item.maker || item.style) && { key: "details", title: "Details", open: true, body: (
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
        {[["Maker", item.maker], ["Period", item.period], ["Style", item.style], ["Materials", item.materials], ["Origin", item.origin]]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}><dt className="text-xs text-neutral-500 mb-0.5">{k}</dt><dd className="text-neutral-900">{v}</dd></div>
          ))}
      </dl>
    ) },
    item.condition && { key: "cond", title: "Condition", open: false, body: (
      <div className="text-sm text-neutral-700">{conditionLabels[item.condition] || item.condition}</div>
    ) },
    item.condition_notes && { key: "report", title: "Condition report", open: false, body: (
      <div className="text-sm text-neutral-700 leading-relaxed prose prose-sm max-w-none break-words [overflow-wrap:anywhere]">
        <ReactMarkdown components={mdComponents}>{item.condition_notes}</ReactMarkdown>
      </div>
    ) },
    item.provenance && { key: "prov", title: "Provenance", open: false, body: (
      <div className="text-sm text-neutral-700 leading-relaxed prose prose-sm max-w-none break-words [overflow-wrap:anywhere]">
        <ReactMarkdown components={mdComponents}>{item.provenance}</ReactMarkdown>
      </div>
    ) },
  ].filter(Boolean);

  return (
    <div className="w-full overflow-x-hidden">
      {/* Sticky compact price bar for phones during open phases */}
      {isMobile && isOpen && (
        <div className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-neutral-200 px-4 py-2.5 flex items-center justify-between gap-3">
          <StatusChip status={item.status} />
          {item.status === "first_bids" && (
            <span className="text-base font-semibold tabular-nums text-neutral-900">
              {item.highest_bid > 0 ? `High bid $${item.highest_bid.toLocaleString("en-US")}` : "No bids yet"}
            </span>
          )}
          {item.status === "buy_now" && (
            <span className="text-lg font-semibold tabular-nums text-neutral-900">${item.prisometer_start_price?.toLocaleString("en-US")}</span>
          )}
          {item.status === "prisometer" && <MobileStickyPrice item={item} demoPrice={demoOn ? demo.state.price : undefined} />}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 md:px-6 pb-14 space-y-5 md:space-y-6">

        {/* ── The lot: photos, price and bidding in one card ───────────── */}
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-4 md:p-6 lg:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
            <div className="lg:col-span-7 min-w-0">
              <ProductGallery images={item.images || []} />
            </div>

            <div className="lg:col-span-5 min-w-0">
              <div className="lg:sticky lg:top-24 space-y-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/browse?category=${item.category}`} className="inline-flex rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-700 hover:border-neutral-400">
                      {CATEGORY_LABELS[item.category] || "Other"}
                    </Link>
                    <StatusChip status={item.status} />
                  </div>
                  <h1 className="mt-3 text-2xl md:text-[28px] font-semibold leading-tight tracking-tight text-neutral-900 [overflow-wrap:anywhere]">
                    {item.title}
                  </h1>
                  {item.display_location && (
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-neutral-500">
                      <MapPin className="w-4 h-4" /> {item.display_location}
                    </p>
                  )}
                </div>

                {isOpen && !demoOutcome && (
                  <div className="border-t border-neutral-100 pt-5">
                    <PriceConvergenceModuleWrapper item={item} demoPrice={demoOn ? demo.state.price : undefined} demoMode={demoOn} />
                  </div>
                )}
                {isOpen && !demoOutcome && <BidSection item={item} demo={demoOn ? demo : null} />}
                {demoOutcome && <DemoConvergenceMoment outcome={demoOutcome} price={demo.state.price} highest={demo.state.highest} />}

                <div className="flex gap-2">
                  <button type="button" className={`${iconBtn} ${isSaved ? "border-primary/40 text-primary" : ""}`} onClick={() => user ? saveMutation.mutate() : base44.auth.redirectToLogin()} disabled={saveMutation.isPending}>
                    <Heart className={`w-4 h-4 ${isSaved ? "fill-primary" : ""}`} /> {isSaved ? "Saved" : "Save"}
                  </button>
                  <button type="button" className={iconBtn} onClick={shareLot}>
                    <Share2 className="w-4 h-4" /> Share
                  </button>
                  <button type="button" className={iconBtn} onClick={() => user ? setPriceAlertOpen(true) : base44.auth.redirectToLogin()}>
                    <Bell className="w-4 h-4" /> Alert
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Everything else about the lot ────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 md:gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-neutral-200/80 bg-white px-5 md:px-8 py-2">
            {details.length ? details.map((d, i) => (
              <CollapsibleSection key={d.key} title={d.title} defaultOpen={d.open} first={i === 0}>{d.body}</CollapsibleSection>
            )) : (
              <p className="py-6 text-sm text-neutral-500">The seller hasn't added a description yet.</p>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5 md:space-y-6">
            {sellerName && (
              <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 md:p-6 flex items-center gap-4">
                {sellerProfile?.logo_url ? (
                  <img src={sellerProfile.logo_url} alt="" className="w-12 h-12 rounded-full object-cover border border-neutral-200" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center text-sm font-semibold text-neutral-600">
                    {sellerName.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-neutral-500">Sold by</p>
                  <p className="font-semibold text-neutral-900 truncate">{sellerName}</p>
                  {item.display_location && <p className="text-xs text-neutral-500">{item.display_location}</p>}
                </div>
                <Link to={`/seller/profile?seller=${item.seller_email}`} className="shrink-0 text-sm font-medium text-neutral-900 underline underline-offset-4 decoration-neutral-300 hover:decoration-neutral-900">
                  Storefront
                </Link>
              </div>
            )}

            <DeliveryOptions item={item} />

            <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 md:p-6 space-y-4">
              <ItemMessaging item={item} user={user} />
              {sellerProfile?.terms_and_conditions && (
                <TermsAndConditions terms={sellerProfile.terms_and_conditions} defaultOpen={false} />
              )}
              <button onClick={() => setSupportOpen(true)} className="text-xs text-neutral-500 hover:text-neutral-900 underline underline-offset-2">
                Contact support about this lot
              </button>
            </div>
          </div>
        </div>

        <SimilarLots item={item} />
      </div>

      {showWinCelebration && (
        <WinCelebration item={item} onDismiss={() => setShowWinCelebration(false)} />
      )}
      {demoOn && loadedItem && <DemoControls listing={loadedItem} demo={demo} />}
      <ContactSupportModal open={supportOpen} onClose={() => setSupportOpen(false)} user={user} item={item} />
      <SetPriceAlertModal
        isOpen={priceAlertOpen}
        onClose={() => setPriceAlertOpen(false)}
        item={item}
        user={user}
      />
    </div>
  );
}
