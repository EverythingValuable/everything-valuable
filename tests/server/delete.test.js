import { test, expect } from "bun:test";
import { canDelete } from "../../server/permissions.js";

const seller = { email: "gallery@example.com", role: "seller" };
const lot = (o) => ({ seller_email: seller.email, status: "first_bids", highest_bid: 0, bid_count: 0, ...o });

test("a seller can pull their own live lot only while nobody has bid", () => {
  expect(canDelete("Item", seller, lot({}))).toBe(true);
  expect(canDelete("Item", seller, lot({ status: "prisometer" }))).toBe(true);
  expect(canDelete("Item", seller, lot({ highest_bid: 120, bid_count: 1 }))).toBe(false);
  expect(canDelete("Item", seller, lot({ status: "buy_now", make_it_mine_active: true }))).toBe(false);
  expect(canDelete("Item", seller, lot({ status: "sold" }))).toBe(false);
  expect(canDelete("Item", seller, lot({ status: "pending_review" }))).toBe(false);
  expect(canDelete("Item", seller, lot({ status: "draft" }))).toBe(true);
  expect(canDelete("Item", { email: "someone@else.com", role: "seller" }, lot({}))).toBe(false);
  expect(canDelete("Item", null, lot({}))).toBe(false);
});
