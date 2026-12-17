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
  expect(priceLockError(lot({ bid_count: 1, opening_bid: 20, reserve_price: 50 }), { reserve_price: 60 })).toBeNull();
  expect(priceLockError(lot({ status: "buy_now", reserve_price: 100 }), { reserve_price: "100" })).toBeNull();
});

test("only the seller edits an invoice", async () => {
  const { canWrite } = await import("../../server/permissions.js");
  const inv = { seller_email: seller.email, buyer_email: "buyer@example.com", status: "sent" };
  expect(canWrite("Invoice", seller, inv, { status: "paid" })).toBe(true);
  expect(canWrite("Invoice", { email: "buyer@example.com", role: "buyer" }, inv, { status: "paid" })).toBe(false);
});
