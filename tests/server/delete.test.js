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
