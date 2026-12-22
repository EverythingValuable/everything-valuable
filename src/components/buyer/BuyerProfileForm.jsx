import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, Save, AlertTriangle, CreditCard } from "lucide-react";

export default function BuyerProfileForm({ user: userProp }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me(),
    staleTime: 60000,
  });

  const resolvedEmail = user?.email || userProp?.email;

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["buyer-profile", resolvedEmail],
    queryFn: () => base44.entities.BuyerProfile.filter({ user_email: resolvedEmail }),
    select: d => d[0],
    enabled: !!resolvedEmail,
  });

  useEffect(() => {
    if (!profileLoading) {
      setForm(profile ? {
        full_name: profile.full_name || "",
        phone: profile.phone || "",
        address_line1: profile.address_line1 || "",
        address_line2: profile.address_line2 || "",
        city: profile.city || "",
        state: profile.state || "",
        zip: profile.zip || "",
        country: profile.country || "United States",
        payment_method_label: profile.payment_method_label || "",
        payment_method_type: profile.payment_method_type || "card",
      } : {
        full_name: user?.full_name || userProp?.full_name || "",
        phone: "",
        address_line1: "",
        address_line2: "",
        city: "",
        state: "",
        zip: "",
        country: "United States",
        payment_method_label: "",
        payment_method_type: "card",
      });
    }
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const isComplete = !!(form.full_name && form.phone && form.address_line1 && form.city && form.state && form.zip);
      const payload = { ...form, user_email: user.email, profile_complete: isComplete };
      if (profile?.id) {
        return base44.entities.BuyerProfile.update(profile.id, payload);
      }
      return base44.entities.BuyerProfile.create({ ...payload, user_email: resolvedEmail });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["buyer-profile", user?.email] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  if (!form) return <div className="text-sm text-muted-foreground py-4">Loading…</div>;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const isComplete = !!(form.full_name && form.phone && form.address_line1 && form.city && form.state && form.zip);

  return (
    <div className="space-y-6">
      {!isComplete && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-amber-800">Profile incomplete</p>
            <p className="text-xs text-amber-700 mt-0.5">Full name, phone and shipping address are needed before you can confirm a purchase.</p>
          </div>
        </div>
      )}

      <Card>
        <CardContent className="p-6 space-y-5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Personal Information</h4>
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Full Name *">
              <Input value={form.full_name} onChange={e => set("full_name", e.target.value)} placeholder="Jane Smith" />
            </Field>
            <Field label="Phone Number *">
              <Input value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="+1 (555) 000-0000" />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6 space-y-5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Shipping Address</h4>
          <Field label="Address Line 1 *">
            <Input value={form.address_line1} onChange={e => set("address_line1", e.target.value)} placeholder="123 Main Street" />
          </Field>
          <Field label="Address Line 2">
            <Input value={form.address_line2} onChange={e => set("address_line2", e.target.value)} placeholder="Apt, Suite, Floor…" />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-1">
              <Field label="City *">
                <Input value={form.city} onChange={e => set("city", e.target.value)} placeholder="New York" />
              </Field>
            </div>
            <Field label="State *">
              <Input value={form.state} onChange={e => set("state", e.target.value)} placeholder="NY" />
            </Field>
            <Field label="ZIP *">
              <Input value={form.zip} onChange={e => set("zip", e.target.value)} placeholder="10001" />
            </Field>
          </div>
          <Field label="Country">
            <Input value={form.country} onChange={e => set("country", e.target.value)} placeholder="United States" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6 space-y-5">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-muted-foreground" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Card on file</h4>
          </div>
          {user?.is_test ? (
            <>
              <Field label="Pretend card, last four digits" hint="0002 is always declined; any other four digits work">
                <Input inputMode="numeric" maxLength={4} className="max-w-[10rem]"
                  value={(String(form.payment_method_label || "").match(/(\d{4})\s*$/) || [])[1] || ""}
                  onChange={e => { const d = e.target.value.replace(/\D/g, "").slice(0, 4); setForm(f => ({ ...f, payment_method_type: "card", payment_method_label: d.length === 4 ? `Card ending ${d}` : d })); }}
                  placeholder="4242" />
              </Field>
              <p className="text-xs text-muted-foreground">Test account: nothing real is charged.</p>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-neutral-700">Card payments aren’t connected yet, so there is no card to add and nothing is charged. When they are switched on, you’ll add a card through our payment processor. Please don’t type card details anywhere on this site until then.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="gap-2">
          {saved ? <><CheckCircle2 className="w-4 h-4" /> Saved!</> : <><Save className="w-4 h-4" /> {saveMutation.isPending ? "Saving…" : "Save Profile"}</>}
        </Button>
      </div>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium flex gap-1">
        {label}
        {hint && <span className="text-xs text-muted-foreground font-normal">· {hint}</span>}
      </label>
      {children}
    </div>
  );
}