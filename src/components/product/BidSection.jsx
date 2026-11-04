import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Gavel, ShoppingBag, CheckCircle2, Clock, ChevronDown, ChevronUp, Crown, Store, CreditCard } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import FeeBreakdownDisplay from "./FeeBreakdownDisplay";
import BidConfirmModal from "./BidConfirmModal";
import { Link } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import AddCardModal from "@/components/buyer/AddCardModal";

const CONFIRM_SECONDS = 120;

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

      await base44.entities.Bid.create({ item_id: item.id, amount, phase: item.status, bidder_email: currentUser?.email, bidder_name: currentUser?.full_name });
      await base44.entities.Item.update(item.id, {
        highest_bid: amount,
        highest_bidder_email: currentUser?.email,
        bid_count: (item.bid_count || 0) + 1,
      });
    },
    onSuccess: () => {
      setBidAmount("");
      if (demo) return;
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      queryClient.invalidateQueries({ queryKey: ["bids", item.id] });
      setBidSuccess(true);
    },
    onError: (err) => {
      toast({ title: "Bid failed", description: err.message, variant: "destructive" });
    },
  });

  const getLivePrice = () => {
    if (demo) return item.current_price || item.prisometer_start_price;
    if (item.prisometer_activated_at && item.prisometer_duration_hours && item.prisometer_start_price) {
      const startTime = new Date(item.prisometer_activated_at).getTime();
      const startPrice = item.prisometer_start_price;
      const reservePrice = item.reserve_price || startPrice * 0.5;
      const belowPercent = item.below_reserve_percent || 10;
      const floorPrice = reservePrice * (1 - belowPercent / 100);
      const durationMs = item.prisometer_duration_hours * 3600000;
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const calculated = startPrice - (startPrice - floorPrice) * progress;
      const effectiveFloor = Math.max(floorPrice, item.highest_bid || 0);
      return Math.max(calculated, effectiveFloor);
    }
    return item.current_price || item.prisometer_start_price;
  };

  const handleOpenConfirm = async () => {
    if (demo) {
      demo.actions.converge();
      return;
    }
    const price = getLivePrice();
    setLockedPrice(price);
    setIsPaused(true);
    if (onMakeItMine) onMakeItMine();
    // Pause the prisometer and save the locked price
    const expires = new Date(Date.now() + CONFIRM_SECONDS * 1000).toISOString();
    try {
      await base44.entities.Item.update(item.id, {
        make_it_mine_active: true,
        make_it_mine_expires: expires,
        current_price: price,
      });
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
    } catch (error) {
      console.warn("Could not update item state (may be demo data):", error.message);
    }
    setShowConfirm(true);
  };

  const handleCancel = async () => {
    clearInterval(timerRef.current);
    setShowConfirm(false);
    setLockedPrice(null);
    setConfirmResult(null);
    setIsPaused(false);
    if (onCancel) onCancel();
    try {
      await base44.entities.Item.update(item.id, {
        make_it_mine_active: false,
        make_it_mine_expires: null,
      });
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
    } catch (error) {
      console.warn("Could not update item state (may be demo data):", error.message);
    }
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const price = lockedPrice;
      const serviceFee = price * 0.10 + 30; // 10% + $30
      const feeCredit = serviceFee * 0.50;
      const aboveReserve = price >= (item.reserve_price || 0);

      const buyerEmail = currentUser?.email || "";
      try {
        await base44.entities.Item.update(item.id, {
          status: aboveReserve ? "sold" : "pending_review",
          sold_price: aboveReserve ? price : undefined,
          sold_to_email: aboveReserve ? buyerEmail : undefined,
          sold_via: aboveReserve ? "make_it_mine" : undefined,
          make_it_mine_active: false,
          make_it_mine_expires: null,
          make_it_mine_buyer: buyerEmail,
        });
        await base44.entities.Invoice.create({
          item_id: item.id,
          item_title: item.title,
          buyer_email: buyerEmail,
          buyer_name: currentUser?.full_name || "",
          seller_email: item.seller_email,
          item_price: price,
          service_fee: serviceFee,
          fee_credit: feeCredit,
          purchase_method: "make_it_mine",
          total_amount: price + serviceFee - feeCredit,
          status: "draft",
        });
        } catch (error) {
        console.warn("Could not create database records (may be demo data):", error.message);
        }
        return { aboveReserve, price, serviceFee, feeCredit };
    },
    onSuccess: ({ aboveReserve }) => {
      clearInterval(timerRef.current);
      queryClient.invalidateQueries({ queryKey: ["item", item.id] });
      setConfirmResult(aboveReserve ? "above" : "below");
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
      : Math.max(item.estimated_low ? item.estimated_low : 0, 100);
    let start = snapToValidBid(rawStart);

    // For prisometer phase, cap options at (or below) the live current price
    const livePrice = item.status === "prisometer" ? Math.floor(getLivePrice()) : Infinity;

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
  const startingBid = item.estimated_low ? item.estimated_low : 0;
  const minBid = currentHighestBid > 0 ? currentHighestBid + increment : startingBid;

  const price = lockedPrice || currentPrice;
  const serviceFee = price * 0.10 + 30; // 10% + $30
  const feeCredit = serviceFee * 0.50;
  const aboveReserve = price >= (item.reserve_price || 0);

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
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-6 py-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
            <Gavel className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-semibold text-foreground">Sign in to place a bid</h3>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-xs mx-auto leading-relaxed">
              Create a free account or sign in. A payment method on file is required to bid.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
              className="flex-1 h-11 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-semibold text-sm transition-colors"
            >
              Sign In
            </button>
            <button
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
              className="flex-1 h-11 bg-transparent border border-border text-foreground hover:bg-secondary rounded-xl font-semibold text-sm transition-colors"
            >
              Create Account
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Free to join · Card required to bid</p>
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
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="px-6 py-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
              <CreditCard className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-foreground">Add a card to bid</h3>
              <p className="text-sm text-muted-foreground mt-1.5 max-w-xs mx-auto leading-relaxed">
                A payment method on file is required before you can place bids. Your card won't be charged unless you win.
              </p>
            </div>
            <button
              onClick={() => setShowAddCard(true)}
              className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-semibold text-sm transition-colors"
            >
              Add Payment Method
            </button>
            <p className="text-xs text-muted-foreground">Your card is not charged until a sale is confirmed</p>
          </div>
        </div>
      </>
    );
  }

  if (isOwnListing) {
    return (
      <div className="rounded-xl border border-border bg-secondary/30 p-5 flex items-start gap-3">
        <Store className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold text-sm text-foreground">This is your listing</p>
          <p className="text-xs text-muted-foreground mt-0.5">Sellers cannot bid on or purchase their own items. Manage this listing from your <Link to="/seller" className="text-primary underline">Seller Dashboard</Link>.</p>
        </div>
      </div>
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



      {/* Make It Mine button — active only in Phase 2 (Buy Now) */}
      {canMakeItMine && !showConfirm && !bidSuccess && (
        <Button
          onClick={handleOpenConfirm}
          className="w-full h-14 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl text-base font-semibold gap-2"
        >
          <ShoppingBag className="w-5 h-5" />
          Make It Mine — Buy Now
        </Button>
      )}

      {/* Phase 1: Buy Now visibly disabled */}
      {buyNowDisabledPhase1 && !showConfirm && !bidSuccess && (
        <Button
          disabled
          className="w-full h-14 bg-muted text-muted-foreground rounded-xl text-base font-semibold gap-2 cursor-not-allowed"
        >
          <ShoppingBag className="w-5 h-5" />
          Make It Mine — Available Phase 2
        </Button>
      )}

      {/* Place a Bid */}
      {canBid && !showConfirm && !bidSuccess && (() => {
        const allOptions = generateBidOptions();
        const quickPicks = allOptions.slice(0, 3);
        const dropdownOptions = allOptions.slice(3);
        return (
          <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4 w-full min-w-0 overflow-hidden">
            <div className="flex items-center gap-2">
              <Gavel className="w-4 h-4 text-primary" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Place a Bid</span>
            </div>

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
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:border-primary/50 hover:bg-muted/30"}`}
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
              className="w-full h-12 bg-foreground text-background hover:bg-foreground/90 font-semibold text-sm rounded-xl tracking-wide"
            >
              {placeBidMutation.isPending ? "Placing..." : "Place Bid"}
            </Button>

            {bidAmount && (
              <BidConfirmModal
                amount={parseInt(bidAmount)}
                onConfirm={() => placeBidMutation.mutate()}
                onCancel={() => setBidAmount("")}
                isPending={placeBidMutation.isPending}
              />
            )}
          </div>
        );
      })()}

          {/* Bid Increments */}
      {canBid && !showConfirm && !bidSuccess && sellerProfile?.bid_increment_tiers?.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            onClick={() => setShowTiers(t => !t)}
            className="w-full flex items-center justify-between px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors"
          >
            <span>Bid Increment Schedule</span>
            {showTiers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showTiers && (
            <div className="border-t border-border px-5 py-3">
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
            <p>{item.status === "buy_now" ? "Your Buy Now price is locked at" : "The PRI$OMETER is currently paused at"} <strong>${price.toLocaleString("en-US")}</strong></p>
            <p className="text-red-600 font-medium mt-2">Please review the bid amount and ensure you are ready to proceed.</p>
          </div>

          <FeeBreakdownDisplay amount={price} showConfirmButton={false} />

          <p className="text-xs text-muted-foreground text-center">Press "Confirm" to place your offer</p>

          <div className="flex gap-3">
            <Button
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending}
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