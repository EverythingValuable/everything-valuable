import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const LOGO = "https://media.base44.com/images/public/69beac1c3231aaeb891946d5/3a2676053_LOGOEV.png";

// Sign in or create a buyer account. Galleries and admins sign in here too.
export default function Login() {
  const [params] = useSearchParams();
  const next = params.get("next") || "/";
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState({ email: "", password: "", full_name: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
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
          <h1 className="font-serif text-2xl font-semibold">{mode === "signin" ? "Sign in" : "Create your account"}</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "signin" ? "Galleries, dealers and buyers all sign in here." : "Bid, save lots and set price alerts."}
          </p>
        </div>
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
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={mode === "signin" ? 1 : 8} value={form.password} onChange={set("password")} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full h-11" disabled={busy}>
            {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          {mode === "signin" ? "New to Everything Valuable? " : "Already have an account? "}
          <button type="button" className="text-foreground underline underline-offset-4" onClick={() => { setMode(mode === "signin" ? "register" : "signin"); setError(""); }}>
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
