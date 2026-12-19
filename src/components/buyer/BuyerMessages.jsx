// The buyer's message center: every conversation with a seller, by item, with replies in one place.
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { thumb } from "@/lib/utils";

const when = (d) => {
  const t = new Date(d), now = new Date();
  if (t.toDateString() === now.toDateString()) return t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (now - t < 6 * 864e5) return t.toLocaleDateString("en-US", { weekday: "short" });
  return t.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// Everything sent to or by this person, oldest first
export function useMyMessages(email) {
  return useQuery({
    queryKey: ["buyer-messages", email],
    queryFn: async () => {
      const [inbox, sent] = await Promise.all([
        base44.entities.Message.filter({ recipient_email: email }, "created_date"),
        base44.entities.Message.filter({ sender_email: email }, "created_date"),
      ]);
      const seen = new Set();
      return [...inbox, ...sent].filter((m) => !seen.has(m.id) && seen.add(m.id)).sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)));
    },
    enabled: !!email,
    refetchInterval: 30000,
  });
}

export function threads(messages, me) {
  const map = new Map();
  for (const m of messages) {
    const other = m.sender_email === me ? m.recipient_email : m.sender_email;
    const key = `${m.item_id || "general"}|${other}`;
    if (!map.has(key)) map.set(key, { key, item_id: m.item_id, other, messages: [] });
    map.get(key).messages.push(m);
  }
  return [...map.values()].map((t) => {
    const last = t.messages[t.messages.length - 1];
    return { ...t, last, unread: t.messages.filter((m) => m.recipient_email === me && !m.read).length };
  }).sort((a, b) => String(b.last.created_date).localeCompare(String(a.last.created_date)));
}

export default function BuyerMessages({ user }) {
  const me = user?.email;
  const queryClient = useQueryClient();
  const { data: messages = [], isLoading } = useMyMessages(me);
  const list = useMemo(() => threads(messages, me), [messages, me]);
  const [openKey, setOpenKey] = useState(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const thread = list.find((t) => t.key === openKey) || list[0];

  const ids = [...new Set(list.map((t) => t.item_id).filter(Boolean))];
  const { data: items = [] } = useQuery({
    queryKey: ["message-items", ids.join(",")],
    queryFn: () => Promise.all(ids.map((id) => base44.entities.Item.filter({ id }).then((r) => r[0]).catch(() => null))).then((r) => r.filter(Boolean)),
    enabled: ids.length > 0,
  });
  const { data: sellers = [] } = useQuery({ queryKey: ["seller-names"], queryFn: () => base44.entities.SellerProfile.list(), staleTime: 300000 });
  const itemOf = (t) => items.find((i) => i.id === t?.item_id);
  const sellerName = (t) => sellers.find((p) => p.user_email === t?.other)?.display_name || "The seller";

  // Opening a conversation marks what's in it as read
  useEffect(() => {
    if (!thread || !me) return;
    const unread = thread.messages.filter((m) => m.recipient_email === me && !m.read);
    if (!unread.length) return;
    Promise.all(unread.map((m) => base44.entities.Message.update(m.id, { read: true }))).then(() => queryClient.invalidateQueries({ queryKey: ["buyer-messages"] })).catch(() => {});
  }, [thread?.key, thread?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setReply(""); setError(""); }, [thread?.key]);

  const send = async () => {
    if (!reply.trim() || !thread) return;
    setBusy(true); setError("");
    try {
      await base44.entities.Message.create({ item_id: thread.item_id || null, recipient_email: thread.other, body: reply.trim(), sender_name: user.full_name || "", read: false });
      setReply("");
      await queryClient.invalidateQueries({ queryKey: ["buyer-messages"] });
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  if (isLoading) return <p className="text-sm text-neutral-500">Loading…</p>;
  if (!list.length) {
    return (
      <div className="border border-dashed border-neutral-300 p-10 text-center">
        <p className="font-medium text-neutral-900">No messages yet</p>
        <p className="mt-1 text-sm text-neutral-600">Ask a seller a question from any item page, and the conversation shows up here. <Link to="/browse" className="underline">Browse items</Link></p>
      </div>
    );
  }

  const item = itemOf(thread);
  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <ul className="divide-y divide-neutral-200 border border-neutral-200">
        {list.map((t) => {
          const it = itemOf(t);
          return (
            <li key={t.key}>
              <button type="button" onClick={() => setOpenKey(t.key)} aria-current={thread?.key === t.key ? "true" : undefined}
                className={`flex w-full items-start gap-3 px-3 py-3 text-left ${thread?.key === t.key ? "bg-neutral-50" : "hover:bg-neutral-50"}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.unread ? "bg-red-600" : "bg-transparent"}`} aria-label={t.unread ? "unread" : undefined} />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2"><span className="truncate text-sm font-semibold">{sellerName(t)}</span><span className="shrink-0 text-xs text-neutral-500">{when(t.last.created_date)}</span></span>
                  <span className="block truncate text-xs text-neutral-600">{it?.title || "General question"}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-neutral-500">{t.last.sender_email === me ? "You: " : ""}{t.last.body}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {thread && (
        <section aria-label={`Conversation with ${sellerName(thread)}`} className="border border-neutral-200">
          <header className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3">
            {item?.images?.[0] && <img src={thumb(item.images[0], 200)} alt="" className="h-12 w-12 shrink-0 bg-[#f4f3f1] object-contain mix-blend-multiply" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-serif text-[17px] text-neutral-950">{item?.title || "General question"}</p>
              <p className="text-xs text-neutral-500">With {sellerName(thread)}</p>
            </div>
            {item && <Link to={`/item/${item.id}`} className="shrink-0 text-sm underline underline-offset-2">View item</Link>}
          </header>
          <div className="flex max-h-[420px] flex-col gap-3 overflow-y-auto px-4 py-4">
            {thread.messages.map((m) => {
              const mine = m.sender_email === me;
              return (
                <div key={m.id} className={`flex max-w-[80%] flex-col gap-1 ${mine ? "items-end self-end" : "self-start"}`}>
                  <div className={`whitespace-pre-wrap px-4 py-2.5 text-sm ${mine ? "bg-neutral-900 text-white" : "bg-neutral-100"}`}>{m.body}</div>
                  <p className="text-[11px] text-neutral-500">{mine ? "You" : sellerName(thread)} · {when(m.created_date)}</p>
                </div>
              );
            })}
          </div>
          <div className="space-y-2 border-t border-neutral-200 px-4 py-3">
            <label htmlFor="buyer-reply" className="text-sm font-medium">Your message</label>
            <textarea id="buyer-reply" rows={3} value={reply} onChange={(e) => setReply(e.target.value)} className="w-full border border-neutral-300 p-2 text-sm focus:border-neutral-900 focus:outline-none" />
            {error && <p className="text-sm text-red-700">{error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-neutral-500">The seller sees your first name. They get an email when you write.</p>
              <button type="button" onClick={send} disabled={busy || !reply.trim()} className="inline-flex h-10 items-center rounded-full bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-black disabled:opacity-40">{busy ? "Sending…" : "Send"}</button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
