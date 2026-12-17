import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// One place for the seller workspace's data. Every screen reads the same queries,
// so a change saved on one screen shows everywhere after invalidate().

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me(), retry: false, staleTime: 30000 });
}

export function useProfile() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["seller-profile", me?.email],
    queryFn: () => base44.entities.SellerProfile.filter({ user_email: me.email }).then((r) => r[0] || null),
    enabled: !!me?.email,
    staleTime: 60000,
  });
}

export function useItems() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["seller-items"],
    queryFn: () => base44.entities.Item.filter({ seller_email: me.email }, "-updated_date"),
    enabled: !!me?.email,
    refetchInterval: 30000,
  });
}

export function useInvoices() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["seller-invoices"],
    queryFn: () => base44.entities.Invoice.filter({ seller_email: me.email }, "-created_date"),
    enabled: !!me?.email,
  });
}

export function useConsignors() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["seller-consignors"],
    queryFn: () => base44.entities.Consignor.filter({ seller_email: me.email }, "name"),
    enabled: !!me?.email,
  });
}

export function useMessages() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["seller-messages"],
    queryFn: async () => {
      const [inbox, sent] = await Promise.all([
        base44.entities.Message.filter({ recipient_email: me.email }, "created_date"),
        base44.entities.Message.filter({ sender_email: me.email }, "created_date"),
      ]);
      const seen = new Set();
      return [...inbox, ...sent].filter((m) => (seen.has(m.id) ? false : seen.add(m.id))).sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)));
    },
    enabled: !!me?.email,
    refetchInterval: 30000,
  });
}

// Conversations: one per lot and buyer. "Needs a reply" when the last word was the buyer's.
export function threadsOf(messages, myEmail) {
  const map = new Map();
  for (const m of messages) {
    const other = m.sender_email === myEmail ? m.recipient_email : m.sender_email;
    const key = `${m.item_id || "general"}|${other}`;
    if (!map.has(key)) map.set(key, { key, item_id: m.item_id, other, otherName: "", messages: [] });
    const t = map.get(key);
    t.messages.push(m);
    if (m.sender_email !== myEmail && m.sender_name) t.otherName = m.sender_name;
  }
  return [...map.values()].map((t) => {
    const last = t.messages[t.messages.length - 1];
    return { ...t, last, needsReply: last.sender_email !== myEmail, unread: t.messages.some((m) => m.recipient_email === myEmail && !m.read) };
  }).sort((a, b) => String(b.last.created_date).localeCompare(String(a.last.created_date)));
}

export function useRefresh() {
  const qc = useQueryClient();
  return (...keys) => Promise.all((keys.length ? keys : ["seller-items", "seller-invoices", "seller-consignors", "seller-messages"]).map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

export const firstName = (name, email) => (String(name || "").trim().split(/\s+/)[0] || String(email || "").split("@")[0] || "Buyer");
