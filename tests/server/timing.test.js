import { test, expect } from "bun:test";
import { atTimeOfDay, previewEndFrom, previewWindow } from "../../src/lib/timing.js";

test("preview ends at the chosen time of day, in the seller's time zone", () => {
  const start = Date.parse("2026-12-17T15:45:00Z"); // 10:45 AM in New York
  const end = previewEndFrom(start, { first_bids_duration_hours: 21 * 24, preview_end_time: "19:00", seller_tz: "America/New_York" });
  expect(new Date(end).toISOString()).toBe("2027-01-08T00:00:00.000Z"); // Jan 7, 7:00 PM New York
  // across the spring clock change
  const t = atTimeOfDay(Date.parse("2027-03-20T12:00:00Z"), "19:00", "America/New_York");
  expect(new Date(t).toISOString()).toBe("2027-03-20T23:00:00.000Z");
  expect(new Date(atTimeOfDay(Date.parse("2027-01-05T03:00:00Z"), "09:00", "America/Los_Angeles")).toISOString()).toBe("2027-01-04T17:00:00.000Z");
});

test("a set end date wins over the length, and silly windows are refused", () => {
  const now = Date.parse("2026-12-17T15:00:00Z");
  expect(previewWindow({ preview_end_at: "2027-01-07T00:00:00Z", first_bids_duration_hours: 72 }, now)).toEqual({ start: now, end: Date.parse("2027-01-07T00:00:00Z"), live: true });
  expect(previewWindow({ preview_end_at: "2026-12-17T15:20:00Z" }, now).error).toBeTruthy();
  const sched = previewWindow({ planned_start_at: "2026-12-20T14:00:00Z", first_bids_duration_hours: 48 }, now);
  expect(sched.live).toBe(false); expect(sched.end - sched.start).toBe(48 * 3600000);
  expect(previewWindow({ first_bids_duration_hours: 24 * 200 }, now).error).toBeTruthy();
});
