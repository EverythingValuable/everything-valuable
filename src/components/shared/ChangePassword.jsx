// Change password while signed in. Used in the buyer's Account and the seller's Account.
import React, { useState } from "react";
import { ev } from "@/api/evClient";

export default function ChangePassword({ inputClass = "h-10 w-full border border-neutral-300 px-3 text-sm focus:border-neutral-900 focus:outline-none", buttonClass = "inline-flex h-10 items-center rounded-full bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-black disabled:opacity-40" }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const mismatch = again && password !== again;
  const submit = async (e) => {
    e.preventDefault();
    if (password !== again) return;
    setBusy(true); setMsg(null);
    try {
      await ev.request("POST", "/auth/password", { current, password });
      setCurrent(""); setPassword(""); setAgain("");
      setMsg({ ok: true, text: "Password changed. Other devices were signed out." });
    } catch (err) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="max-w-sm space-y-3">
      <label className="block text-sm font-medium">Current password
        <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={`${inputClass} mt-1 font-normal`} />
      </label>
      <label className="block text-sm font-medium">New password
        <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputClass} mt-1 font-normal`} />
        <span className="mt-1 block text-xs font-normal text-neutral-500">At least 8 characters.</span>
      </label>
      <label className="block text-sm font-medium">New password again
        <input type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} aria-invalid={mismatch || undefined} className={`${inputClass} mt-1 font-normal`} />
        {mismatch && <span className="mt-1 block text-xs font-normal text-red-700">The two new passwords don't match.</span>}
      </label>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
      <button type="submit" disabled={busy || !current || !password || password !== again} className={buttonClass}>{busy ? "Changing…" : "Change password"}</button>
    </form>
  );
}
