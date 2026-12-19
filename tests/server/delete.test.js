import { test, expect } from "bun:test";
import { canDelete } from "../../server/permissions.js";

const seller = { email: "gallery@example.com", role: "seller" };
const lot = (o) => ({ seller_email: seller.email, status: "first_bids", highest_bid: 0, bid_count: 0, ...o });

test("a seller can pull their own live lot only while nobody has bid", () => {
  expect(canDelete("Item", seller, lot({}))).toBe(true);
  expect(canDelete("Item", seller, lot({ status: "prisometer" }))).toBe(true);
  expect(canDelete("Item", seller, lot({ highest_bid: 120, bid_count: 1 }))).toBe(false);
  const soon = new Date(Date.now() + 600000).toISOString();
  expect(canDelete("Item", seller, lot({ status: "buy_now", make_it_mine_active: true, make_it_mine_expires: soon }))).toBe(false);
  // A leftover flag with no checkout running (old Listing Studio listings) doesn't block it
  expect(canDelete("Item", seller, lot({ make_it_mine_active: true }))).toBe(true);
  expect(canDelete("Item", seller, lot({ status: "sold" }))).toBe(false);
  expect(canDelete("Item", seller, lot({ status: "pending_review" }))).toBe(false);
  expect(canDelete("Item", seller, lot({ status: "draft" }))).toBe(true);
  expect(canDelete("Item", { email: "someone@else.com", role: "seller" }, lot({}))).toBe(false);
  expect(canDelete("Item", null, lot({}))).toBe(false);
});

test("the browser can't start a checkout on a lot", async () => {
  const { stampOwnership, cleanItemWrite } = await import("../../server/permissions.js");
  expect(stampOwnership("Item", seller, { title: "x", make_it_mine_active: true }).make_it_mine_active).toBe(false);
  expect(cleanItemWrite(seller, { make_it_mine_active: true, title: "y" })).toEqual({ title: "y" });
  expect(cleanItemWrite(seller, { make_it_mine_active: false })).toEqual({ make_it_mine_active: false });
});

test("sellers only move a lot back to a draft by hand, and prices lock when Make It Mine opens", async () => {
  const { statusChangeError, priceLockError } = await import("../../server/pricing.js");
  expect(statusChangeError(lot({}), { status: "sold" })).toBeTruthy();
  expect(statusChangeError(lot({}), { status: "draft" })).toBeNull();
  expect(statusChangeError(lot({ bid_count: 2, highest_bid: 50 }), { status: "draft" })).toBeTruthy();
  expect(statusChangeError(lot({ status: "unsold" }), { status: "draft" })).toBeNull();
  expect(priceLockError(lot({ status: "buy_now", reserve_price: 100 }), { reserve_price: 90 })).toBeTruthy();
  expect(priceLockError(lot({ bid_count: 1, opening_bid: 20 }), { opening_bid: 30 })).toBeTruthy();
  expect(priceLockError(lot({ bid_count: 1, opening_bid: 20, reserve_price: 50 }), { reserve_price: 60 })).toBeTruthy();
  expect(priceLockError(lot({ status: "first_bids", reserve_price: 50 }), { reserve_price: 60 })).toBeTruthy();
  expect(priceLockError(lot({ status: "scheduled", reserve_price: 50 }), { reserve_price: 60 })).toBeNull();
  expect(priceLockError(lot({ status: "buy_now", reserve_price: 100 }), { reserve_price: "100" })).toBeNull();
});

test("only the seller edits an invoice", async () => {
  const { canWrite } = await import("../../server/permissions.js");
  const inv = { seller_email: seller.email, buyer_email: "buyer@example.com", status: "sent" };
  expect(canWrite("Invoice", seller, inv, { status: "paid" })).toBe(true);
  expect(canWrite("Invoice", { email: "buyer@example.com", role: "buyer" }, inv, { status: "paid" })).toBe(false);
});

test("each lot's PRI$OMETER runs its own hidden length near the seller's choice", async () => {
  const { pickRunHours, runHours } = await import("../../server/pricing.js");
  const { sanitize, dropPerHour } = await import("../../server/permissions.js");
  expect(pickRunHours(72, () => 0)).toBe(60);
  expect(pickRunHours(72, () => 0.999999)).toBe(84);
  expect(pickRunHours(24, () => 0)).toBe(18); // a quarter of a short PRI$OMETER at most
  const seen = new Set(Array.from({ length: 50 }, () => pickRunHours(72)));
  expect(seen.size).toBeGreaterThan(5);
  for (const h of seen) { expect(h).toBeGreaterThanOrEqual(60); expect(h).toBeLessThanOrEqual(84); }
  // the speed follows the lot's own length, and buyers never get the length
  const item = lot({ status: "prisometer", prisometer_start_price: 600, reserve_price: 500, below_reserve_percent: 10, prisometer_duration_hours: 72, prisometer_run_hours: 61 });
  expect(runHours(item)).toBe(61);
  expect(dropPerHour(item)).toBeCloseTo(150 / 61, 3);
  const buyerView = sanitize("Item", { email: "b@x.com", role: "buyer" }, item);
  expect(buyerView.prisometer_run_hours).toBeUndefined();
  expect(buyerView.prisometer_duration_hours).toBeUndefined();
  expect(buyerView.prisometer_floor_price).toBeUndefined();
  expect(buyerView.prisometer_drop_per_hour).toBeCloseTo(150 / 61, 3);
});

test("a preview's end can move, but only later once there are bids, and never past the preview", async () => {
  const { timingChangeError } = await import("../../server/pricing.js");
  const now = Date.parse("2026-12-17T15:00:00Z");
  const live = lot({ first_bids_start: "2026-12-16T15:00:00Z", first_bids_end: "2026-12-20T15:00:00Z" });
  expect(timingChangeError(live, { first_bids_end: "2027-01-07T00:00:00Z" }, now)).toBeNull();
  expect(timingChangeError(live, { first_bids_end: "2026-12-18T15:00:00Z" }, now)).toBeNull();
  expect(timingChangeError(live, { first_bids_end: "2026-12-17T15:30:00Z" }, now)).toBeTruthy();
  expect(timingChangeError({ ...live, bid_count: 2, highest_bid: 80 }, { first_bids_end: "2026-12-18T15:00:00Z" }, now)).toBeTruthy();
  expect(timingChangeError({ ...live, bid_count: 2, highest_bid: 80 }, { first_bids_end: "2026-12-28T15:00:00Z" }, now)).toBeNull();
  expect(timingChangeError({ ...live, status: "buy_now", phase_2_end: "2026-12-20T15:00:00Z" }, { phase_2_end: "2026-12-30T15:00:00Z" }, now)).toBeTruthy();
  expect(timingChangeError(live, { first_bids_start: "2026-12-18T15:00:00Z" }, now)).toBeTruthy();
  expect(timingChangeError(live, { status: "draft", first_bids_start: null, first_bids_end: null }, now)).toBeNull();
});
