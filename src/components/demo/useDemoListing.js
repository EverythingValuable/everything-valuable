import { useEffect, useMemo, useState } from "react";

export const DEMO_PHASES = [
  { key: "phase1", label: "Phase 1", status: "first_bids" },
  { key: "phase2", label: "Phase 2", status: "buy_now" },
  { key: "phase3", label: "Phase 3", status: "prisometer" },
];

const BID_INCREMENT = 5000;
const GLIDE_MS = 100;
const DESCENT_SECONDS = 40;

function buildInitial(listing) {
  const startPrice = listing?.prisometer_start_price || 0;
  return {
    phase: "phase1",
    price: startPrice,
    highest: listing?.highest_bid || Math.round(startPrice * 0.8),
    bidCount: listing?.bid_count || 0,
    reserve: listing?.reserve_price || Math.round(startPrice * 0.85),
    minutes: 60,
    outcome: null, // null | "above" | "below"
    salePrice: null, // what the lot sold (or was offered) for
    via: null, // "bid" | "make_it_mine"
    mine: false, // whether the high bid (or the purchase) is the person watching the demo
  };
}

function outcomeFor(meetingPrice, reserve) {
  return meetingPrice >= reserve ? "above" : "below";
}

export default function useDemoListing(listing) {
  const listingId = listing?.id;
  const startPrice = listing?.prisometer_start_price || 0;
  const [state, setState] = useState(() => buildInitial(listing));
  const [stateFor, setStateFor] = useState(() => listingId);

  // Reset during render when a different listing loads, so no frame shows a $0 price.
  if (listingId !== stateFor) {
    setStateFor(listingId);
    setState(buildInitial(listing));
  }

  const declineStep = useMemo(() => {
    const gap = Math.max(0, state.price - state.highest);
    return Math.max(1000, Math.round(gap / 6 / 1000) * 1000);
  }, [state.price, state.highest]);

  const tickDown = () =>
    setState((s) => {
      if (s.phase !== "phase3" || s.outcome) return s;
      const gap = Math.max(0, s.price - s.highest);
      const amount = Math.max(1000, Math.round(gap / 6 / 1000) * 1000);
      const next = Math.max(s.highest, s.price - amount);
      if (next <= s.highest) {
        return { ...s, price: s.highest, outcome: outcomeFor(s.highest, s.reserve), salePrice: s.highest, via: "bid" };
      }
      return { ...s, price: next };
    });

  // Phase 3 glides down on its own, like a real PRI$OMETER sped up: from the start price to the
  // highest offer in about DESCENT_SECONDS, then it converges. "Tick $1,000" in the panel still jumps.
  useEffect(() => {
    if (state.phase !== "phase3" || state.outcome) return;
    const timer = setInterval(() => {
      setState((s) => {
        if (s.phase !== "phase3" || s.outcome) return s;
        const step = Math.max(0.5, (startPrice - s.highest) / (DESCENT_SECONDS * 1000 / GLIDE_MS));
        const next = Math.round((s.price - step) * 100) / 100;
        if (next <= s.highest) return { ...s, price: s.highest, outcome: outcomeFor(s.highest, s.reserve), salePrice: s.highest, via: "bid" };
        return { ...s, price: next };
      });
    }, GLIDE_MS);
    return () => clearInterval(timer);
  }, [state.phase, state.outcome, startPrice]);

  const actions = {
    setPhase: (phase) => setState((s) => ({ ...s, phase, price: startPrice, outcome: null, salePrice: null, via: null })),
    setPrice: (price) => setState((s) => ({ ...s, price: Math.max(price, s.highest), outcome: null })),
    setHighest: (highest) =>
      setState((s) => ({ ...s, highest: Math.max(0, Math.min(highest, s.price)), outcome: null })),
    setReserve: (reserve) =>
      setState((s) => {
        const next = Math.max(0, Number(reserve) || 0);
        return { ...s, reserve: next, outcome: s.outcome ? outcomeFor(s.price, next) : null };
      }),
    setMinutes: (minutes) => setState((s) => ({ ...s, minutes })),
    // mine: true when the bid comes from the bid box (the person watching), false from the demo panel
    simulateBid: (amount, mine = false) =>
      setState((s) => {
        const next = Math.min(s.price, amount ?? s.highest + BID_INCREMENT);
        const bidCount = s.bidCount + 1;
        if (next >= s.price) {
          return { ...s, highest: next, bidCount, mine, outcome: outcomeFor(s.price, s.reserve), salePrice: s.price, via: "bid" };
        }
        return { ...s, highest: next, bidCount, mine };
      }),
    // Make It Mine buys at the price shown now, whatever the high bid is
    makeItMine: () =>
      setState((s) => ({ ...s, outcome: "above", salePrice: s.price, via: "make_it_mine", mine: true })),
    tickDown,
    // Convergence happens at the highest offer — that offer is the sale price.
    converge: () =>
      setState((s) => {
        const salePrice = s.highest > 0 ? Math.min(s.price, s.highest) : s.price;
        return { ...s, price: salePrice, outcome: outcomeFor(salePrice, s.reserve), salePrice, via: "bid" };
      }),
    reset: () => setState(buildInitial(listing)),
  };

  const endIso = useMemo(
    () => new Date(Date.now() + state.minutes * 60000).toISOString(),
    [state.minutes, state.phase, listingId]
  );

  const item = useMemo(() => {
    if (!listing) return null;
    const phase = DEMO_PHASES.find((p) => p.key === state.phase) || DEMO_PHASES[0];
    return {
      ...listing,
      status: phase.status,
      current_price: state.price,
      highest_bid: state.highest,
      bid_count: state.bidCount,
      reserve_price: state.reserve,
      first_bids_start: new Date(Date.now() - 3600000).toISOString(),
      first_bids_end: endIso,
      phase_2_start: new Date(Date.now() - 3600000).toISOString(),
      phase_2_end: endIso,
      prisometer_activated_at: new Date(Date.now() - 3600000).toISOString(),
      prisometer_duration_hours: listing.prisometer_duration_hours || 720,
      make_it_mine_active: false,
      demo_frozen: !!state.outcome,
    };
  }, [listing, state, endIso]);

  return { item, state, actions, declineStep, startPrice };
}