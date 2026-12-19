import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ev } from "@/api/evClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const LOGO = "/media/site/3a2676053_LOGOEV.png";

// Sign in or create a buyer account. Galleries and admins sign in here too.
export default function Login() {
  const [params] = useSearchParams();
  const next = params.get("next") || "/";
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState({ email: "", password: "", full_name: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        await ev.request("POST", "/auth/forgot", { email: form.email });
        setSent(true); setBusy(false);
        return;
      }
      if (mode === "signin") await base44.auth.login(form.email, form.password);
      else await base44.auth.register(form);
      // Full reload so every part of the app picks up the new session
      window.location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm space-y-8">
        <Link to="/" className="block"><img src={LOGO} alt="Everything Valuable" className="h-10 w-auto mx-auto" /></Link>
        <div className="text-center space-y-1">
          <h1 className="font-serif text-2xl font-semibold">{mode === "signin" ? "Sign in" : mode === "forgot" ? "Reset your password" : "Create your account"}</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "signin" ? "Galleries, dealers and buyers all sign in here." : mode === "forgot" ? "We’ll email you a link to choose a new password." : "Bid, save items and set price alerts."}
          </p>
        </div>
        {mode === "forgot" && sent ? (
          <div className="space-y-4 text-center">
            <p className="text-sm">If there’s an account for <strong>{form.email}</strong>, a reset link is on its way. It works once, for one hour. Check your spam folder if it doesn’t arrive in a few minutes.</p>
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => { setMode("signin"); setSent(false); }}>Back to sign in</button>
          </div>
        ) : (
        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Full name</Label>
              <Input id="full_name" autoComplete="name" value={form.full_name} onChange={set("full_name")} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} />
          </div>
          {mode !== "forgot" && (
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="password">Password</Label>
              {mode === "signin" && <button type="button" className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => { setMode("forgot"); setError(""); }}>Forgot password?</button>}
            </div>
            <Input id="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={mode === "signin" ? 1 : 8} value={form.password} onChange={set("password")} />
          </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full h-11" disabled={busy}>
            {busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "forgot" ? "Email me a reset link" : "Create account"}
          </Button>
        </form>
        )}
        <p className="text-center text-sm text-muted-foreground">
          {mode === "signin" ? "New to Everything Valuable? " : mode === "forgot" ? "Remembered it? " : "Already have an account? "}
          <button type="button" className="text-foreground underline underline-offset-4" onClick={() => { setMode(mode === "signin" ? "register" : "signin"); setError(""); setSent(false); }}>
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
