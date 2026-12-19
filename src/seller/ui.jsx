import React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { STATUS, imageOf } from "./lib";

// Building blocks for the seller workspace, in the approved design's look:
// warm gray page, white cards with a hairline border, near-black primary buttons, red for Add and Publish.

export const INPUT = "h-10 w-full rounded-[10px] border border-[#e4e1d8] bg-white px-3 text-sm text-[#171717] placeholder:text-[#a3a3a3] focus:outline-none focus:ring-2 focus:ring-[#171717] focus:ring-offset-0 disabled:bg-[#faf9f6] disabled:text-[#6b6b6b]";
export const TEXTAREA = "w-full rounded-[10px] border border-[#e4e1d8] bg-white px-3 py-2.5 text-sm text-[#171717] placeholder:text-[#a3a3a3] focus:outline-none focus:ring-2 focus:ring-[#171717]";

export function Card({ className, children, ...rest }) {
  return <section className={cn("rounded-[14px] border border-[#e4e1d8] bg-white", className)} {...rest}>{children}</section>;
}

export function CardHead({ title, aside, id, className }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-[#eeebe3] px-5 py-4", className)}>
      <h2 id={id} className="m-0 text-base font-semibold">{title}</h2>
      {aside && <div className="text-xs text-[#6b6b6b]">{aside}</div>}
    </div>
  );
}

const BTN = {
  dark: "bg-[#171717] text-white hover:bg-black",
  red: "bg-[#D60A1B] text-white hover:bg-[#b4091a]",
  outline: "border border-[#e4e1d8] bg-white text-[#171717] hover:bg-[#faf9f6]",
  ghost: "text-[#525252] hover:text-[#171717] hover:bg-[#f5f5f4]",
  darkOutline: "border border-[#404040] text-white hover:bg-white/10",
};

export function Btn({ to, href, variant = "outline", size = "md", className, children, disabled, ...rest }) {
  const cls = cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    size === "sm" ? "h-9 rounded-[9px] px-3.5 text-[13px]" : size === "xs" ? "h-[30px] rounded-[7px] px-2.5 text-[13px] font-medium" : "h-10 rounded-[10px] px-4 text-sm",
    BTN[variant],
    className
  );
  if (to && !disabled) return <Link to={to} className={cls} {...rest}>{children}</Link>;
  if (href && !disabled) return <a href={href} className={cls} {...rest}>{children}</a>;
  return <button type="button" className={cls} disabled={disabled} {...rest}>{children}</button>;
}

export function PageHeader({ title, sub, eyebrow, actions }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="m-0 text-[13px] text-[#6b6b6b]">{eyebrow}</p>}
        <h1 className="m-0 mt-1 font-serif text-[30px] font-medium leading-tight tracking-[-0.01em]">{title}</h1>
        {sub && <p className="m-0 mt-1.5 text-sm text-[#525252]">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="rounded-[14px] border border-[#e4e1d8] bg-white px-5 py-[18px]">
      <p className="m-0 text-[13px] text-[#6b6b6b]">{label}</p>
      <p className={cn("m-0 mt-1.5 text-[28px] font-semibold tabular-nums", tone === "amber" && "text-[#b45309]")}>{value}</p>
      {sub && <p className="m-0 mt-1 text-xs text-[#6b6b6b]">{sub}</p>}
    </div>
  );
}

export function StatusChip({ status }) {
  const s = STATUS[status] || { label: status, tone: "plain" };
  if (s.tone === "draft") return <span className="inline-flex items-center rounded-md border border-dashed border-[#d4d4d4] px-2 py-[2px] text-xs font-medium text-[#525252]">{s.label}</span>;
  const tone = {
    plain: "bg-[#f5f5f4] text-[#171717]",
    live: "bg-[#f5f5f4] text-[#171717]",
    amber: "bg-[#fff1e0] text-[#8a4207]",
    green: "bg-[#e9f6ee] text-[#1d6b3d]",
  }[s.tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-medium", tone)}>
      {s.tone === "live" && <span className="h-1.5 w-1.5 rounded-full bg-[#D60A1B]" />}
      {s.label}
    </span>
  );
}

export function Thumb({ item, size = 44 }) {
  const src = imageOf(item);
  const style = { width: size, height: size, flex: `0 0 ${size}px` };
  if (!src) return <span style={style} className="box-border inline-block rounded-lg border border-dashed border-[#d4d4d4]" aria-hidden="true" />;
  return (
    <span style={style} className="inline-block overflow-hidden rounded-lg bg-[#eeebe3]">
      <img src={src} alt="" loading="lazy" className="h-full w-full object-contain" />
    </span>
  );
}

export const PriceInput = React.forwardRef(function PriceInput({ value, onChange, label, warn, className, ...rest }, ref) {
  return (
    <input
      ref={ref}
      inputMode="numeric"
      aria-label={label}
      placeholder="$"
      value={value === 0 || value === "0" ? "" : value ?? ""}
      onChange={(e) => onChange(e.target.value.replace(/[^0-9.,$]/g, ""))}
      className={cn(
        "h-[34px] w-[96px] rounded-lg border bg-white px-2.5 text-right text-sm tabular-nums focus:outline focus:outline-2 focus:-outline-offset-1 focus:outline-[#171717]",
        warn ? "border-[#e8b77a] bg-[#fffdf5]" : "border-[#e4e1d8]",
        className
      )}
      {...rest}
    />
  );
});

export function Field({ label, hint, optional, children, className }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-[#404040]", className)}>
      <span>{label}{optional && <span className="ml-1 font-normal text-[#6b6b6b]">optional</span>}</span>
      {children}
      {hint && <span className="text-xs font-normal text-[#6b6b6b]">{hint}</span>}
    </label>
  );
}

export function Pills({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([key, text, count]) => {
        const on = value === key;
        return (
          <button key={key} type="button" aria-pressed={on} onClick={() => onChange(key)}
            className={cn("h-[34px] rounded-[17px] border px-3.5 text-[13px] font-medium transition-colors",
              on ? "border-[#171717] bg-[#171717] text-white" : "border-[#e4e1d8] bg-white text-[#404040] hover:border-[#d4d4d4]")}>
            {text}{count != null && <span className="ml-1 opacity-60">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Empty({ title, text, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="m-0 text-[15px] font-semibold">{title}</p>
      {text && <p className="m-0 max-w-md text-sm text-[#6b6b6b]">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Spinner() {
  return <div className="flex justify-center py-16"><div className="h-7 w-7 animate-spin rounded-full border-2 border-[#e4e1d8] border-t-[#171717]" /></div>;
}

export function Notice({ tone = "amber", children, className }) {
  const t = { amber: "border-[#f3d9b5] bg-[#fff8ef] text-[#8a4207]", green: "border-[#cfe9d8] bg-[#f1faf4] text-[#1d6b3d]", red: "border-[#f5c2c7] bg-[#fdecee] text-[#b4091a]", plain: "border-[#e4e1d8] bg-[#faf9f6] text-[#404040]" }[tone];
  return <div role={tone === "red" ? "alert" : "status"} className={cn("rounded-[10px] border px-3.5 py-2.5 text-[13px]", t, className)}>{children}</div>;
}
