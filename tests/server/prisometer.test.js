import { test, expect } from "bun:test";
import { livePriceAt, isTicking } from "../../src/lib/prisometer.js";
import { openingBid, dropPerHour, sanitize } from "../../server/permissions.js";

const hour = 3600000;
const at = new Date("2026-12-17T12:00:00Z").getTime();
const lot = { status: "prisometer", prisometer_start_price: 11000, reserve_price: 7000, below_reserve_percent: 10,
  prisometer_duration_hours: 10, prisometer_activated_at: new Date(at).toISOString(), seller_email: "s@x.com" };

test("a buyer's copy moves at the same speed as the seller's, without the floor or length", () => {
  const buyerCopy = sanitize("Item", { email: "b@x.com", role: "user" }, lot);
  expect(buyerCopy.prisometer_floor_price).toBeUndefined();
  expect(buyerCopy.prisometer_duration_hours).toBeUndefined();
  expect(isTicking(buyerCopy)).toBe(true);
  expect(livePriceAt(buyerCopy, at + hour)).toBeCloseTo(10530, 2);
  expect(livePriceAt(lot, at + hour)).toBeCloseTo(10530, 2);
  // the seller's copy stops at the floor
  expect(livePriceAt(lot, at + 20 * hour)).toBeCloseTo(6300, 2);
  expect(dropPerHour(lot)).toBe(470);
});

test("opening bid: the seller's own number, never above the PRI$OMETER price", () => {
  expect(openingBid({ prisometer_start_price: 1000, estimated_low: 600 })).toBe(600);   // older Listing Studio listings
  expect(openingBid({ prisometer_start_price: 1000, opening_bid: 400 })).toBe(400);
  expect(openingBid({ prisometer_start_price: 1000, opening_bid: 1500 })).toBe(1000);
  expect(openingBid({ prisometer_start_price: 1000 })).toBe(1000);
});
