import React, { useState, useEffect, useRef } from "react";
import { isTicking, livePriceAt } from "@/lib/prisometer";
import { Button } from "@/components/ui/button";
import { Gavel, ShoppingBag, CheckCircle2, Clock, ChevronDown, ChevronUp, Crown, Store, CreditCard } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import FeeBreakdownDisplay from "./FeeBreakdownDisplay";
import BidConfirmModal from "./BidConfirmModal";
import { TermsCheck, useTermsAgreed } from "./SellerTerms";
import { Link } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import AddCardModal from "@/components/buyer/AddCardModal";
import { callFunction } from "@/lib/callFunction";

const CONFIRM_SECONDS = 120;

// The lowest first bid. The server works it out (the seller's choice, else about half the
// low estimate) and never lets it go above the PRI$OMETER price.
function openingBid(item) {
  if (item.opening_bid > 0) return item.opening_bid;
  const vals = [item.estimated_low, item.prisometer_start_price].filter(v => v > 0);
  return vals.length ? Math.min(...vals) : 0;
}

export default function BidSection({ item, onMakeItMine, onCancel, demo }) {
  const [bidAmount, setBidAmount] = useState("");

  const [showConfirm, setShowConfirm] = useState(false);
  const [bidSuccess, setBidSuccess] = useState(false);
  const [lockedPrice, setLockedPrice] = useState(null);
  const [confirmResult, setConfirmResult] = useState(null); // null | 'above' | 'below'
  const [timeLeft, setTimeLeft] = useState(CONFIRM_SECONDS);
  const [showTiers, setShowTiers] = useState(false);
  const [showAddCard, setShowAddCard] = useState(false);
  const [livePriceTick, setLivePriceTick] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [agreeBid, setAgreeBid] = useState(false);   // terms ticked for this lot's first bid
  const [agreeMim, setAgreeMim] = useState(false);   // terms ticked for this Make It Mine
  const [askTermsAgain, setAskTermsAgain] = useState(false); // the server asked (the seller changed their terms)
  const timerRef = useRef(null);
  const priceTickRef = useRef(null);
  const queryClient = useQueryClient();

  // Re-evaluate live price every 5 seconds so bid options stay current (unless paused)
  useEffect(() => {
    if (item.status !== "prisometer" || isPaused) return;
    priceTickRef.current = setInterval(() => setLivePriceTick(t => t + 1), 5000);
    return () => clearInterval(priceTickRef.current);
  }, [item.status, isPaused]);
  const { toast } = useToast();

  const { data: currentUser } = useQuery({
    queryKey: ["currentUser"],
    queryFn: () => base44.auth.me(),
  });

  const { data: userBids } = useQuery({
    queryKey: ["userBids", item?.id, currentUser?.email],
    queryFn: () => base44.entities.Bid.filter({ item_id: item?.id, bidder_email: currentUser?.email }),
    enabled: !!item?.id && !!currentUser?.email,
  });

  const { data: sellerProfile } = useQuery({
    queryKey: ["sellerProfile", item?.seller_email],
    queryFn: () => base44.entities.SellerProfile.filter({ user_email: item?.seller_email }).then(p => p[0]),
    enabled: !!item?.seller_email,
  });

  const { data: buyerProfile } = useQuery({
    queryKey: ["buyer-profile-bid", currentUser?.email],
    queryFn: () => base44.entities.BuyerProfile.filter({ user_email: currentUser?.email }).then(r => r[0]),
    enabled: !!currentUser?.email,
  });

  const termsAgreed = useTermsAgreed(item, currentUser, sellerProfile);
  const needsBidTerms = !demo && (!termsAgreed || askTermsAgain);

  // Start countdown when confirm panel opens
  // Subscribe to live bid updates
  useEffect(() => {
    if (!item?.id || !currentUser?.email) return;

    const unsubscribe = base44.entities.Bid.subscribe((event) => {
      if (event.data.item_id !== item.id) return;

      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      queryClient.invalidateQueries({ queryKey: ["bids", item.id] });

      // Notify if current user just got outbid
      if (event.type === "create" && event.data.bidder_email !== currentUser.email) {
        const newBidAmount = event.data.amount;
        const userHighestBid = userBids?.length > 0 ? Math.max(...userBids.map(b => b.amount)) : 0;

        if (userHighestBid > 0 && newBidAmount > userHighestBid) {
          toast({
            title: "You've Been Outbid",
            description: `New high bid: $${newBidAmount.toLocaleString("en-US")}. Place a new bid to stay in the game.`,
            variant: "destructive",
          });
        }
      }
    });

    return unsubscribe;
  }, [item?.id, currentUser?.email, userBids, queryClient, toast]);

  useEffect(() => {
    if (!showConfirm) return;
    setTimeLeft(CONFIRM_SECONDS);
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timerRef.current);
          handleCancel();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [showConfirm]);

  const placeBidMutation = useMutation({
    mutationFn: async () => {
      const amount = parseFloat(bidAmount);

      if (!amount) {
        throw new Error("Enter a valid bid amount");
      }

      // Validate against bid increment tiers (remainder from tier.min must be 0)
      const sellerTiersVal = sellerProfile?.bid_increment_tiers || [];
      if (sellerTiersVal.length > 0) {
        const applicableTier = sellerTiersVal.find(t => amount >= t.min && amount <= t.max);
        if (applicableTier) {
          const remainder = (amount - applicableTier.min) % applicableTier.increment;
          if (remainder !== 0) {
            const nextValid = amount + (applicableTier.increment - remainder);
            throw new Error(`Bid must be a valid increment of $${applicableTier.increment}. Try $${nextValid.toLocaleString()}.`);
          }
        }
      }

      const currentHighest = item.highest_bid || 0;
      if (amount <= currentHighest) {
        throw new Error(`Bid must be higher than current high bid of $${currentHighest.toLocaleString()}`);
      }

      if (demo) {
        demo.actions.simulateBid(amount);
        return;
      }

      if (needsBidTerms && !agreeBid) throw new Error("Tick the box to agree to the terms first.");
      // Checked and saved on the server (terms, high bid, increments, price cap, simultaneous bids)
      await callFunction("placeBid", { itemId: item.id, amount, ...(needsBidTerms ? { agreeTerms: true } : {}) });
    },
    onSuccess: () => {
      setBidAmount("");
      if (demo) return;
      setAgreeBid(false);
      setAskTermsAgain(false);
      queryClient.invalidateQueries({ queryKey: ["terms-agreement", item.id] });
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      queryClient.invalidateQueries({ queryKey: ["bids", item.id] });
      setBidSuccess(true);
    },
    onError: (err) => {
      if (err.data?.needsTerms) { setAskTermsAgain(true); setAgreeBid(false); }
      toast({ title: "Bid not placed", description: err.message, variant: "destructive" });
    },
  });

  const getLivePrice = () => {
    if (demo) return item.current_price || item.prisometer_start_price;
    if (isTicking(item)) return Math.max(livePriceAt(item), item.highest_bid || 0);
    return item.current_price || item.prisometer_start_price;
  };

  const handleOpenConfirm = async () => {
    if (demo) {
      demo.actions.converge();
      return;
    }
    // The server freezes the price for this buyer only, so two people can't buy the same item
    try {
      const res = await callFunction("makeItMine", { itemId: item.id, action: "lock" });
      setLockedPrice(res.price);
      setIsPaused(true);
      if (onMakeItMine) onMakeItMine();
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      setShowConfirm(true);
    } catch (err) {
      toast({ title: "Make It Mine unavailable", description: err.message, variant: "destructive" });
    }
  };

  const handleCancel = async () => {
    clearInterval(timerRef.current);
    setShowConfirm(false);
    setLockedPrice(null);
    setConfirmResult(null);
    setIsPaused(false);
    setAgreeMim(false);
    if (onCancel) onCancel();
    if (demo) return;
    try {
      await callFunction("makeItMine", { itemId: item.id, action: "cancel" });
    } catch (err) {
      console.warn("Could not release the price hold:", err.message);
    }
    queryClient.invalidateQueries({ queryKey: ["item", item.id] });
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (!agreeMim) throw new Error("Tick the box to agree to the terms first.");
      return callFunction("makeItMine", { itemId: item.id, action: "confirm", agreeTerms: true });
    },
    onSuccess: ({ aboveReserve }) => {
      clearInterval(timerRef.current);
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      setConfirmResult(aboveReserve ? "above" : "below");
    },
    onError: (err) => {
      toast({ title: "Purchase not completed", description: err.message, variant: "destructive" });
      if (!err.data?.needsTerms) handleCancel();
    },
  });

  const getMinBidIncrement = (currentBid, sellerTiers) => {
    if (!sellerTiers || !Array.isArray(sellerTiers)) return 1;
    const tier = sellerTiers.find(t => currentBid >= t.min && currentBid <= t.max);
    return tier ? tier.increment : 1;
  };

  const getTierInfo = () => {
    const currentHighestBid = item.highest_bid || 0;
    const tiers = sellerProfile?.bid_increment_tiers || [];
    return tiers.length > 0 ? tiers : [{ min: 0, max: 999999999, increment: 1 }];
  };

  const generateBidOptions = () => {
    const options = [];
    const currentHighest = item.highest_bid || 0;
    const sellerTiers = sellerProfile?.bid_increment_tiers || [];

    const getTierIncrement = (price) => {
      const tier = sellerTiers.find(t => price >= t.min && price <= t.max);
      return tier ? tier.increment : 50;
    };

    // Snap a value up to the nearest valid multiple of the increment within its tier
    const snapToValidBid = (rawVal) => {
      const tier = sellerTiers.find(t => rawVal >= t.min && rawVal <= t.max);
      if (!tier) return rawVal;
      const offsetFromMin = rawVal - tier.min;
      const remainder = offsetFromMin % tier.increment;
      return remainder === 0 ? rawVal : rawVal + (tier.increment - remainder);
    };

    const increment = getTierIncrement(currentHighest);
    const rawStart = currentHighest > 0
      ? currentHighest + increment
      : (openingBid(item) || increment);
    let start = snapToValidBid(rawStart);

    // For prisometer phase, cap options at (or below) the live current price
    // In Phases 2 and 3 bids stay at or below the displayed price
    const livePrice = item.status === "first_bids" ? Infinity : Math.floor(getLivePrice());

    let val = start;
    while (val <= livePrice && options.length < 200) {
      options.push(val);
      const nextIncrement = getTierIncrement(val);
      val += nextIncrement;
    }
    return options;
  };

  const isOwnListing = !demo && currentUser && item.seller_email && currentUser.email === item.seller_email;
  const canBid = !isOwnListing && (item.status === "first_bids" || item.status === "buy_now" || item.status === "prisometer");
  const canMakeItMine = !isOwnListing && item.status === "buy_now" && !item.make_it_mine_active;
  const buyNowDisabledPhase1 = !isOwnListing && item.status === "first_bids";
  const currentPrice = item.current_price || item.prisometer_start_price;
  const currentHighestBid = item.highest_bid || 0;
  const sellerTiers = sellerProfile?.bid_increment_tiers || item.seller_bid_increment_tiers;
  const increment = getMinBidIncrement(currentHighestBid, sellerTiers);
  const startingBid = openingBid(item);
  const minBid = currentHighestBid > 0 ? currentHighestBid + increment : startingBid;

  const price = lockedPrice || currentPrice;
  const serviceFee = price * 0.10 + 30; // 10% + $30
  const feeCredit = serviceFee * 0.50;

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const timerColor = timeLeft <= 30 ? "text-red-500" : "text-primary";
  
  const isHighestBidder = currentUser && (
    item.highest_bidder_email === currentUser.email || 
    (userBids && userBids.length > 0 && userBids.some(b => b.amount === item.highest_bid))
  );

  // Not signed in — show branded sign-in gate instead of bidding UI
  if (!demo && !currentUser && (item.status === "first_bids" || item.status === "buy_now" || item.status === "prisometer")) {
    return (
      <div className="space-y-2.5">
        <button
          onClick={() => base44.auth.redirectToLogin(window.location.href)}
          className="w-full h-12 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-[15px] transition-colors"
        >
          Sign in to bid
        </button>
        <p className="text-xs text-neutral-500 text-center">
          New here?{" "}
          <button onClick={() => base44.auth.redirectToLogin(window.location.href)} className="text-neutral-900 underline underline-offset-2">Create a free account</button>
          . A card on file is needed to bid.
        </p>
      </div>
    );
  }

  if (isOwnListing) {
    return (
      <div className="rounded-xl bg-neutral-50 p-4 flex items-start gap-3">
        <Store className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold text-sm text-foreground">This is your listing</p>
          <p className="text-xs text-muted-foreground mt-0.5">Sellers cannot bid on or purchase their own items. Manage this listing from your <Link to="/seller" className="text-primary underline">Seller Dashboard</Link>.</p>
        </div>
      </div>
    );
  }

  // Signed in but no card on file — require payment method before bidding
  const hasPaymentMethod = !!buyerProfile?.payment_method_label;
  if (!demo && currentUser && !hasPaymentMethod && (item.status === "first_bids" || item.status === "buy_now" || item.status === "prisometer")) {
    return (
      <>
        {showAddCard && (
          <AddCardModal
            onClose={() => setShowAddCard(false)}
            onSuccess={() => {
              setShowAddCard(false);
              queryClient.invalidateQueries({ queryKey: ["buyer-profile-bid", currentUser?.email] });
            }}
          />
        )}
        <div className="space-y-2.5">
          <button
            onClick={() => setShowAddCard(true)}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-[15px] transition-colors inline-flex items-center justify-center gap-2"
          >
            <CreditCard className="w-4 h-4" /> Add a card to bid
          </button>
          <p className="text-xs text-neutral-500 text-center">Your card isn't charged unless you win.</p>
        </div>
      </>
    );
  }


  if (item.status === "sold") {
    return (
      <div className="rounded-xl border border-border bg-card p-5 text-center space-y-2">
        <CheckCircle2 className="w-8 h-8 text-primary mx-auto" />
        <p className="font-serif text-xl font-semibold">Sold</p>
        <p className="text-sm text-muted-foreground">
          Final price: ${item.sold_price?.toLocaleString("en-US", { minimumFractionDigits: 2 })}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* You're the highest bidder banner — restrained neutral success state */}
      {isHighestBidder && currentHighestBid > 0 && (
        <div className="rounded-xl border border-border bg-white/60 p-4 flex items-center gap-3 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-emerald-600" />
          <CheckCircle2 className="w-5 h-5 text-foreground shrink-0" />
          <div>
            <p className="text-sm font-semibold text-foreground">You're the Highest Bidder</p>
            <p className="text-xs text-muted-foreground">Your current bid: ${currentHighestBid.toLocaleString("en-US")}</p>
          </div>
        </div>
      )}



      {/* Make It Mine button — active only in Phase 2 (Make It Mine) */}
      {canMakeItMine && !showConfirm && !bidSuccess && (
        <Button
          onClick={handleOpenConfirm}
          className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl text-[15px] font-semibold gap-2"
        >
          <ShoppingBag className="w-5 h-5" />
          Make It Mine · ${Math.floor(item.current_price || item.prisometer_start_price || 0).toLocaleString("en-US")}
        </Button>
      )}

      {/* Phase 1: Make It Mine not open yet (the phase tracker says when it opens) */}
      {buyNowDisabledPhase1 && !showConfirm && !bidSuccess && (() => {
        const opens = item.first_bids_end ? new Date(item.first_bids_end) : null;
        const when = opens
          ? `${opens.toLocaleDateString("en-US", { weekday: "short" })} ${opens.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
          : null;
        return (
          <div
            aria-disabled="true"
            className="w-full h-12 rounded-xl border border-dashed border-neutral-300 flex items-center justify-center gap-2 px-3 text-sm text-neutral-500"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Make It Mine{item.prisometer_start_price ? ` at $${Math.floor(item.prisometer_start_price).toLocaleString("en-US")}` : ""}
              {when ? ` · opens ${when}` : " · opens after the preview"}
            </span>
          </div>
        );
      })()}

      {/* Place a Bid */}
      {canBid && !showConfirm && !bidSuccess && (() => {
        const allOptions = generateBidOptions();
        const quickPicks = allOptions.slice(0, 3);
        const dropdownOptions = allOptions.slice(3);
        return (
          <div className="space-y-3 w-full min-w-0">
            <p className="text-sm font-semibold text-neutral-900">Place a bid</p>

            {/* Quick-pick buttons */}
            <div className="grid grid-cols-3 gap-2">
              {quickPicks.map((option, i) => {
                const labels = ["Bid", "Bid", "Bid"];
                return (
                  <button
                    key={option}
                    onClick={() => setBidAmount(option.toString())}
                    className={`flex flex-col items-center justify-center border rounded-xl py-3 px-2 transition-colors text-center
                      ${bidAmount === option.toString()
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-400"}`}
                  >
                    <span className="font-semibold text-sm">${option.toLocaleString("en-US")}</span>
                  </button>
                );
              })}
            </div>

            {/* Dropdown for higher amounts */}
            {dropdownOptions.length > 0 && (
              <Select
                value={dropdownOptions.includes(parseInt(bidAmount)) ? bidAmount : ""}
                onValueChange={(val) => setBidAmount(val)}
              >
                <SelectTrigger className="w-full h-11">
                  <SelectValue placeholder="Or select a higher bid amount" />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {dropdownOptions.map((option) => (
                    <SelectItem key={option} value={option.toString()}>
                      ${option.toLocaleString("en-US")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* Place Bid button */}
            <Button
              onClick={() => placeBidMutation.mutate()}
              disabled={!bidAmount || placeBidMutation.isPending}
              className={`w-full h-12 font-semibold text-[15px] rounded-xl ${canMakeItMine ? "bg-neutral-900 text-white hover:bg-neutral-800" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}
            >
              {placeBidMutation.isPending ? "Placing..." : "Place Bid"}
            </Button>

            {bidAmount && (
              <BidConfirmModal
                amount={parseInt(bidAmount)}
                onConfirm={() => placeBidMutation.mutate()}
                onCancel={() => setBidAmount("")}
                isPending={placeBidMutation.isPending}
                canConfirm={!needsBidTerms || agreeBid}
                terms={needsBidTerms ? <TermsCheck checked={agreeBid} onChange={setAgreeBid} profile={sellerProfile} sellerName={item.seller_name} /> : null}
              />
            )}
          </div>
        );
      })()}

          {/* Bid Increments */}
      {canBid && !showConfirm && !bidSuccess && sellerProfile?.bid_increment_tiers?.length > 0 && (
        <div>
          <button
            onClick={() => setShowTiers(t => !t)}
            className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 transition-colors"
          >
            <span>Bid steps</span>
            {showTiers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showTiers && (
            <div className="mt-2 rounded-lg bg-neutral-50 px-4 py-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="text-left py-1.5 font-medium">Price Range</th>
                    <th className="text-right py-1.5 font-medium">Increment</th>
                  </tr>
                </thead>
                <tbody>
                  {sellerProfile.bid_increment_tiers.map((tier, i) => (
                    <tr key={i} className="border-t border-border/50">
                      <td className="py-1.5 text-foreground">
                        ${tier.min.toLocaleString()} – {tier.max >= 999999999 ? "+" : `$${tier.max.toLocaleString()}`}
                      </td>
                      <td className="py-1.5 text-right font-medium text-foreground">
                        ${tier.increment.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Bid Success Screen */}
      {bidSuccess && (
        <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-8 space-y-5 text-center">
          <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
          <div className="space-y-2">
            <h3 className="font-serif text-2xl font-semibold">You're the Highest Bidder!</h3>
            <p className="text-sm text-muted-foreground">Your bid of <strong>${parseFloat(bidAmount || item.highest_bid).toLocaleString("en-US")}</strong> has been placed</p>
          </div>
          <div className="bg-card/50 border border-border rounded-lg p-4 text-sm space-y-2 text-left">
            <p className="font-semibold text-foreground text-xs uppercase tracking-wider">What happens next</p>
            <ul className="text-muted-foreground space-y-1 text-xs list-disc list-inside">
              <li>If you remain the highest bidder when the auction ends, you win the item.</li>
              <li>The seller will send you an invoice via My Account &gt; Purchases.</li>
              <li>You'll be notified if you're outbid.</li>
            </ul>
          </div>
          <div className="flex gap-3">
            <Link to="/buyer?tab=bids" className="flex-1">
              <Button className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90">
                View My Bids
              </Button>
            </Link>
            <Button variant="outline" onClick={() => setBidSuccess(false)} className="h-11 px-5">
              Continue
            </Button>
          </div>
        </div>
      )}

      {/* Make It Mine result screen */}
      {confirmResult && (
        <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-8 space-y-5 text-center">
          <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
          <div className="space-y-2">
            <h3 className="font-serif text-2xl font-semibold">
              {confirmResult === "above" ? "Purchase Confirmed!" : "Offer Submitted for Review"}
            </h3>
            <p className="text-sm text-muted-foreground">
              {confirmResult === "above"
                ? `Purchase price: $${(lockedPrice || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`
                : "The seller will review your offer and respond shortly."}
            </p>
          </div>
          <div className="bg-card/50 border border-border rounded-lg p-4 text-sm space-y-2 text-left">
            <p className="font-semibold text-foreground text-xs uppercase tracking-wider">Next steps</p>
            <ul className="text-muted-foreground space-y-1 text-xs list-disc list-inside">
              {confirmResult === "above" ? (
                <>
                  <li>An invoice has been created and is pending from the seller.</li>
                  <li>View it in My Account &gt; Purchases.</li>
                  <li>Payment instructions will be on the invoice.</li>
                </>
              ) : (
                <>
                  <li>Your offer is below the reserve — the seller will decide.</li>
                  <li>Check My Account &gt; Purchases for updates.</li>
                </>
              )}
            </ul>
          </div>
          <Link to="/buyer?tab=purchases">
            <Button className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90">
              View My Purchases
            </Button>
          </Link>
        </div>
      )}

      {/* Make It Mine confirmation panel */}
      {showConfirm && !confirmResult && (
        <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-green-600 font-semibold">Registration Status: Confirmed</p>
              <h3 className="font-serif text-lg font-semibold mt-2">Confirm Your Offer Now</h3>
            </div>
            <div className={`flex items-center gap-1.5 font-mono font-semibold text-lg ${timerColor}`}>
              <Clock className="w-4 h-4" />
              {mins}:{secs.toString().padStart(2, "0")}
            </div>
          </div>

          <div className="bg-background/50 rounded-lg p-4 space-y-1 text-sm">
            <p>{item.status === "buy_now" ? "Your Make It Mine price is locked at" : "The PRI$OMETER is currently paused at"} <strong>${price.toLocaleString("en-US")}</strong></p>
            <p className="text-red-600 font-medium mt-2">Please review the bid amount and ensure you are ready to proceed.</p>
          </div>

          <FeeBreakdownDisplay amount={price} showConfirmButton={false} />

          {!demo && <TermsCheck checked={agreeMim} onChange={setAgreeMim} profile={sellerProfile} sellerName={item.seller_name} />}

          <p className="text-xs text-muted-foreground text-center">Press "Confirm" to place your offer</p>

          <div className="flex gap-3">
            <Button
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending || (!demo && !agreeMim)}
              className="flex-1 h-11 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold rounded-lg"
            >
              {confirmMutation.isPending ? "Processing..." : "Confirm"}
            </Button>
            <Button variant="outline" onClick={handleCancel} className="h-11 px-6 rounded-lg">
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}