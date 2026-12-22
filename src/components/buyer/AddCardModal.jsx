import React, { useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CreditCard, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AddCardModal({ onClose, onSuccess }) {
  const queryClient = useQueryClient();

  // No card number, expiry or security code is ever asked for here: card payments are not connected yet.
  // A test account types only the last four digits of a pretend card, so declines can be tried out.
  const [last4, setLast4] = useState("");

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me(),
    staleTime: 60000,
  });

  const { data: profile } = useQuery({
    queryKey: ["buyer-profile", user?.email],
    queryFn: () => base44.entities.BuyerProfile.filter({ user_email: user?.email }),
    select: d => d[0],
    enabled: !!user?.email,
  });

  const isTest = !!user?.is_test;

  const saveMutation = useMutation({
    mutationFn: async () => {
      // Test accounts: a pretend card. Everyone else: a marker that says no card has been taken yet,
      // so the bid form opens. When card processing is connected, profiles of type "pending" are asked for a real card.
      const label = isTest ? `Card ending ${last4}` : "No card yet";
      const payload = {
        user_email: user.email,
        payment_method_label: label,
        payment_method_type: isTest ? "card" : "pending",
        full_name: profile?.full_name || user?.full_name || "",
        phone: profile?.phone || "",
        address_line1: profile?.address_line1 || "",
        address_line2: profile?.address_line2 || "",
        city: profile?.city || "",
        state: profile?.state || "",
        zip: profile?.zip || "",
        country: profile?.country || "United States",
        profile_complete: !!(profile?.full_name && profile?.phone && profile?.address_line1),
      };
      if (profile?.id) {
        return base44.entities.BuyerProfile.update(profile.id, payload);
      }
      return base44.entities.BuyerProfile.create(payload);
    },
    onSuccess: () => {
      // A new card: any service fee that was declined is tried again
      base44.functions.invoke("retryMyFees", {}).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["buyer-profile", user?.email] });
      queryClient.invalidateQueries({ queryKey: ["buyer-profile-bid", user?.email] });
      if (onSuccess) onSuccess();
    },
  });

  const isValid = !isTest || last4.length === 4;

  // Rendered into <body> so the pinned bid panel can't trap it under the photo
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-neutral-700" />
            <h3 className="text-base font-semibold">{isTest ? "Add a test card" : "Card payments are coming"}</h3>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded-full hover:bg-muted transition-colors">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {isTest ? (
            <>
              <div className="space-y-1.5">
                <label htmlFor="test-last4" className="text-sm font-medium text-neutral-800">Last four digits of a pretend card</label>
                <Input id="test-last4" inputMode="numeric" autoComplete="off" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="4242" maxLength={4} />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">Test account: nothing real is charged. A card ending 0002 is always declined; any other four digits work.</p>
            </>
          ) : (
            <div className="space-y-3 text-sm leading-relaxed text-neutral-700">
              <p>Card payments aren’t connected yet, so there is no card to add and nothing is charged.</p>
              <p>When they are switched on, you’ll be asked to add a card through our payment processor before you bid. Please don’t type card details anywhere on this site until then.</p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-6 pb-6 flex gap-3">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={!isValid || saveMutation.isPending}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saveMutation.isPending ? "Saving…" : isTest ? "Add test card" : "Continue to bid"}
          </Button>
        </div>
      </div>
    </div>
  , document.body);
}