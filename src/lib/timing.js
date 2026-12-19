// When a lot's preview starts and ends. Used by the website and the server, so both always agree.
//
// A lot's plan (saved on drafts, so it survives until publish):
//   planned_start_at           ISO time, or null for "when I publish"
//   first_bids_duration_hours  preview length, when it isn't set to end on a date
//   preview_end_at             ISO time the preview ends, or null to use the length
//   preview_end_time           "19:00": with a length, the preview ends at this time of day on its last day
//   seller_tz                  the seller's time zone (e.g. America/New_York), for preview_end_time
//   phase_2_duration_hours, prisometer_duration_hours  lengths of Make It Mine and the PRI$OMETER

export const PREVIEW_DAYS = [1, 2, 3, 5, 7, 10, 14, 21, 28];
export const PHASE_DAYS = [1, 2, 3, 5, 7, 10, 14];
export const END_TIMES = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00"];
export const MIN_PREVIEW_MS = 3600000;          // an hour

// How long an "hour" lasts on this lot: a real hour, or a minute on a test lot's fast clock (server/testMode.js)
export const hourMs = (item) => (Number(item?.hour_ms) > 0 ? Number(item.hour_ms) : 3600000);
export const MAX_PREVIEW_MS = 120 * 86400000;   // about four months

export const timeLabel = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
export const daysLabel = (d) => (d === 1 ? "1 day" : d % 7 === 0 && d >= 14 ? `${d / 7} weeks` : `${d} days`);

// The clock reading in a time zone, as UTC parts
function partsIn(ms, timeZone) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).filter((x) => x.type !== "literal").map((x) => [x.type, Number(x.value)]));
  return p;
}
const offsetAt = (ms, timeZone) => {
  const p = partsIn(ms, timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};

// The moment it's hh:mm in timeZone, on the calendar day that `ms` falls on there
export function atTimeOfDay(ms, hhmm, timeZone) {
  let tz = timeZone;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); } catch { tz = "America/New_York"; }
  const [h, m] = String(hhmm).split(":").map(Number);
  const p = partsIn(ms, tz);
  const guess = Date.UTC(p.year, p.month - 1, p.day, h, m);
  let t = guess - offsetAt(guess, tz);
  t = guess - offsetAt(t, tz); // once more, in case a clock change falls in between
  return t;
}

// When a preview that starts at startMs ends under this plan
export function previewEndFrom(startMs, plan) {
  if (plan.preview_end_at) return new Date(plan.preview_end_at).getTime();
  const hours = Number(plan.first_bids_duration_hours) || 72;
  const end = startMs + hours * hourMs(plan);
  // A test lot's fast clock ignores the time of day, or a 1-day preview would last until tomorrow evening
  return plan.preview_end_time && !plan.hour_ms ? atTimeOfDay(end, plan.preview_end_time, plan.seller_tz) : end;
}

// { start, end, live } for publishing now (or at the plan's start), or { error }
export function previewWindow(plan, now = Date.now()) {
  const planned = plan.planned_start_at ? new Date(plan.planned_start_at).getTime() : 0;
  if (planned && Number.isNaN(planned)) return { error: "The start date isn’t a date." };
  const live = !planned || planned <= now + 60000;
  const start = live ? now : planned;
  const end = previewEndFrom(start, plan);
  if (Number.isNaN(end)) return { error: "The preview end isn’t a date." };
  if (end - start < MIN_PREVIEW_MS * hourMs(plan) / 3600000) return { error: plan.preview_end_at ? "The preview has to end at least an hour after it starts." : "The preview has to run at least an hour." };
  if (end - start > MAX_PREVIEW_MS) return { error: "Keep the preview under four months." };
  return { start, end, live };
}
