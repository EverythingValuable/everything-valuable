import React from "react";
import { Field, INPUT } from "../ui";
import { END_TIMES, PHASE_DAYS, PREVIEW_DAYS, daysLabel, previewEndFrom, previewWindow, timeLabel } from "@/lib/timing";

// The timing controls, the same on the item page, the import and "Change timing" in bulk.
// value: { startMode, startAt, previewMode, previewDays, previewEndTime, previewEndAt, p2Days, p3Days }
// (startAt and previewEndAt are datetime-local strings in the seller's own time)

export const myTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York"; } catch { return "America/New_York"; } };
const pad = (n) => String(n).padStart(2, "0");
export const toLocalInput = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (s) => (s ? new Date(s).toISOString() : null);
const days = (h, fallback = 3) => Math.max(1, Math.round((Number(h) || fallback * 24) / 24));

export function timingFromItem(item = {}, profile = {}) {
  return {
    startMode: item.planned_start_at ? "date" : "now",
    startAt: toLocalInput(item.planned_start_at),
    previewMode: item.preview_end_at ? "date" : "length",
    previewDays: days(item.first_bids_duration_hours ?? profile?.default_first_bids_hours),
    previewEndTime: item.preview_end_time ?? profile?.default_preview_end_time ?? "",
    previewEndAt: toLocalInput(item.preview_end_at),
    p2Days: days(item.phase_2_duration_hours ?? profile?.default_phase_2_hours),
    p3Days: days(item.prisometer_duration_hours ?? profile?.default_prisometer_hours),
  };
}

// The fields saved on a lot (its plan)
export function timingToPlan(v) {
  return {
    planned_start_at: v.startMode === "date" && v.startAt ? fromLocalInput(v.startAt) : null,
    first_bids_duration_hours: v.previewDays * 24,
    preview_end_at: v.previewMode === "date" && v.previewEndAt ? fromLocalInput(v.previewEndAt) : null,
    preview_end_time: v.previewMode === "length" && v.previewEndTime ? v.previewEndTime : null,
    seller_tz: myTimeZone(),
    phase_2_duration_hours: v.p2Days * 24,
    prisometer_duration_hours: v.p3Days * 24,
  };
}

const fmt = (ms) => new Date(ms).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// "Preview Thu, Dec 17, 10:45 AM → Thu, Jan 7, 7:00 PM" or the problem with the plan
export function describeTiming(v) {
  const plan = timingToPlan(v);
  const w = previewWindow(plan);
  if (w.error) return { error: w.error };
  return { text: `${w.live ? "Starts when you publish" : `Starts ${fmt(w.start)}`} · preview ends ${fmt(w.end)}`, start: w.start, end: w.end };
}

function DaysSelect({ value, onChange, options, label, disabled }) {
  const opts = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return (
    <Field label={label}>
      <select className={INPUT} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
        {opts.map((d) => <option key={d} value={d}>{daysLabel(d)}</option>)}
      </select>
    </Field>
  );
}

// mode: "plan" for drafts and imports; "live" for a lot in its preview (only its end and the later phases move)
export default function TimingFields({ value, onChange, mode = "plan", liveEnd, onLiveEnd, hasBids, disabled }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const desc = mode === "plan" ? describeTiming(value) : null;

  return (
    <div className="flex flex-col gap-4">
      {mode === "plan" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts">
            <select className={INPUT} value={value.startMode} disabled={disabled} onChange={(e) => set("startMode", e.target.value)}>
              <option value="now">When I publish</option>
              <option value="date">On a date and time</option>
            </select>
          </Field>
          {value.startMode === "date" && (
            <Field label="Start date and time"><input type="datetime-local" className={INPUT} value={value.startAt} disabled={disabled} onChange={(e) => set("startAt", e.target.value)} /></Field>
          )}
        </div>
      )}

      {mode === "plan" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="1stBid$ Preview">
            <select className={INPUT} value={value.previewMode === "date" ? "date" : String(value.previewDays)} disabled={disabled}
              onChange={(e) => (e.target.value === "date" ? onChange({ ...value, previewMode: "date" }) : onChange({ ...value, previewMode: "length", previewDays: Number(e.target.value) }))}>
              {(PREVIEW_DAYS.includes(value.previewDays) ? PREVIEW_DAYS : [...PREVIEW_DAYS, value.previewDays].sort((a, b) => a - b)).map((d) => <option key={d} value={d}>{daysLabel(d)}</option>)}
              <option value="date">Until a date and time…</option>
            </select>
          </Field>
          {value.previewMode === "date" ? (
            <Field label="Preview ends" className="sm:col-span-2"><input type="datetime-local" className={INPUT} value={value.previewEndAt} disabled={disabled} onChange={(e) => set("previewEndAt", e.target.value)} /></Field>
          ) : (
            <Field label="Ends at" className="sm:col-span-2">
              <select className={INPUT} value={value.previewEndTime} disabled={disabled} onChange={(e) => set("previewEndTime", e.target.value)}>
                <option value="">The same time of day it started</option>
                {END_TIMES.map((t) => <option key={t} value={t}>{timeLabel(t)} on the last day</option>)}
              </select>
            </Field>
          )}
        </div>
      ) : (
        <Field label="Preview ends" hint={hasBids ? "This item has bids, so the preview can only be made longer." : "At least an hour from now."} className="max-w-sm">
          <input type="datetime-local" className={INPUT} value={liveEnd} disabled={disabled} onChange={(e) => onLiveEnd(e.target.value)} />
        </Field>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <DaysSelect label="Then Make It Mine" value={value.p2Days} options={PHASE_DAYS} disabled={disabled} onChange={(v) => set("p2Days", v)} />
        <DaysSelect label="Then the PRI$OMETER" value={value.p3Days} options={PHASE_DAYS} disabled={disabled} onChange={(v) => set("p3Days", v)} />
      </div>

      {desc && (
        <p className={desc.error ? "m-0 text-[13px] font-medium text-[#8a4207]" : "m-0 text-[13px] text-[#404040]"} role="status">
          {desc.error || `${desc.text}. Then Make It Mine for ${daysLabel(value.p2Days)}, then the PRI$OMETER for about ${daysLabel(value.p3Days)}.`}
        </p>
      )}
      <p className="m-0 text-xs text-[#6b6b6b]">The PRI$OMETER’s end is never shown to buyers. Each item runs a little shorter or longer than you pick, by up to half a day, so buyers can’t work out your reserve from how fast the price moves.</p>
    </div>
  );
}

export { previewEndFrom };
