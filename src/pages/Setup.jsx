import React, { useEffect, useState } from "react";
import { ev } from "@/api/evClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// First run only: creates the Everything Valuable admin account and the Collective Hudson gallery account.
export default function Setup() {
  const [state, setState] = useState("loading");
  const [form, setForm] = useState({ ev_password: "", gallery_password: "" });
  const [error, setError] = useState("");

  useEffect(() => {
    ev.request("GET", "/setup").then((d) => setState(d.needs_setup ? "form" : "done")).catch((e) => { setError(e.message); setState("error"); });
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await ev.request("POST", "/setup", form);
      setState("created");
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-md space-y-6">
        <h1 className="font-serif text-2xl font-semibold">Set up Everything Valuable</h1>
        {state === "loading" && <p className="text-sm text-muted-foreground">Checking…</p>}
        {state === "error" && <p className="text-sm text-destructive">{error}</p>}
        {state === "done" && <p className="text-sm text-muted-foreground">Setup is already done. <a className="underline" href="/login">Sign in</a>.</p>}
        {state === "created" && (
          <div className="space-y-3 text-sm">
            <p>Both accounts are ready.</p>
            <p><b>info@everythingvaluable.com</b> runs the site (admin).<br /><b>info@collectivehudson.com</b> is the gallery account for bringing catalogs over.</p>
            <a href="/login?next=/seller/import" className="inline-block underline">Sign in as Collective Hudson</a>
          </div>
        )}
        {state === "form" && (
          <form onSubmit={submit} className="space-y-5">
            <p className="text-sm text-muted-foreground">Choose a password for each account. At least 10 characters. They’re stored only as secure hashes.</p>
            <div className="space-y-1.5">
              <Label htmlFor="evp">Password for info@everythingvaluable.com (admin)</Label>
              <Input id="evp" type="password" autoComplete="new-password" minLength={10} required value={form.ev_password} onChange={(e) => setForm({ ...form, ev_password: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="chp">Password for info@collectivehudson.com (gallery)</Label>
              <Input id="chp" type="password" autoComplete="new-password" minLength={10} required value={form.gallery_password} onChange={(e) => setForm({ ...form, gallery_password: e.target.value })} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full h-11">Create both accounts</Button>
          </form>
        )}
      </div>
    </div>
  );
}
