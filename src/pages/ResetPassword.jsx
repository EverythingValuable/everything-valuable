import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ev } from "@/api/evClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const LOGO = "/media/site/3a2676053_LOGOEV.png";

// Opened from the "Reset your password" email: choose a new password, then you're signed in
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (pw !== again) { setError("The two passwords don’t match."); return; }
    setError(""); setBusy(true);
    try {
      await ev.request("POST", "/auth/reset", { token, password: pw });
      window.location.href = "/";
    } catch (err) {
      setError(err.message); setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm space-y-8">
        <Link to="/" className="block"><img src={LOGO} alt="Everything Valuable" className="h-10 w-auto mx-auto" /></Link>
        <div className="text-center space-y-1">
          <h1 className="font-serif text-2xl font-semibold">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">At least 8 characters. You’ll be signed in afterwards.</p>
        </div>
        {!token ? (
          <p className="text-center text-sm">This link is missing its code. <Link to="/login" className="underline underline-offset-4">Ask for a new reset link</Link>.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pw">New password</Label>
              <Input id="pw" type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="again">Type it again</Label>
              <Input id="again" type="password" autoComplete="new-password" required minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error} {/expired|valid/.test(error) && <Link to="/login" className="underline underline-offset-4">Ask for a new one</Link>}</p>}
            <Button type="submit" className="w-full h-11" disabled={busy}>{busy ? "One moment…" : "Save my new password"}</Button>
          </form>
        )}
      </div>
    </div>
  );
}
