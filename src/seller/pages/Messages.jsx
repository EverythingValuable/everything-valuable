import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { cn } from "@/lib/utils";
import { Btn, Card, Empty, Notice, PageHeader, Spinner, StatusChip, Thumb, TEXTAREA } from "../ui";
import { firstName, threadsOf, useItems, useMe, useMessages, useProfile, useRefresh } from "../data";
import { money, itemNo } from "../lib";

const when = (d) => {
  const t = new Date(d), now = new Date();
  if (t.toDateString() === now.toDateString()) return t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (now - t < 6 * 864e5) return t.toLocaleDateString("en-US", { weekday: "short" });
  return t.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function Messages() {
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const { data: messages = [], isLoading } = useMessages();
  const { data: items = [] } = useItems();
  const refresh = useRefresh();
  const [filter, setFilter] = useState("needs");
  const [openKey, setOpenKey] = useState(null);
  const [reply, setReply] = useState("");
  const [addToLot, setAddToLot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const threads = threadsOf(messages, me?.email);
  const needs = threads.filter((t) => t.needsReply);
  const shown = filter === "needs" ? needs : threads;
  const thread = threads.find((t) => t.key === openKey) || shown[0] || threads[0];
  const item = items.find((i) => i.id === thread?.item_id);
  const name = (t) => firstName(t.otherName, t.other);

  useEffect(() => {
    if (!thread || !me) return;
    const unread = thread.messages.filter((m) => m.recipient_email === me.email && !m.read);
    if (!unread.length) return;
    Promise.all(unread.map((m) => base44.entities.Message.update(m.id, { read: true }))).then(() => refresh("seller-messages")).catch(() => {});
  }, [thread?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setReply(""); setAddToLot(false); setMsg(null); }, [thread?.key]);

  const send = async () => {
    if (!reply.trim() || !thread) return;
    setBusy(true); setMsg(null);
    try {
      await base44.entities.Message.create({ item_id: thread.item_id || null, recipient_email: thread.other, body: reply.trim(), sender_name: profile?.display_name || me.full_name || "" });
      if (addToLot && item) {
        const q = [...thread.messages].reverse().find((m) => m.sender_email !== me.email)?.body || "";
        const add = `\n\nQ: ${q.trim()}\nA: ${reply.trim()}`;
        await base44.entities.Item.update(item.id, { description: `${item.description || ""}${add}`.trim() });
      }
      setReply(""); setAddToLot(false);
      await refresh("seller-messages", "seller-items");
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };

  if (isLoading) return <Spinner />;

  return (
    <>
      <PageHeader title="Messages" />
      {threads.length === 0 ? (
        <Card><Empty title="No messages yet" text="When a buyer asks about an item, the question shows up here and on Today." /></Card>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <Card className="flex min-w-0 flex-[1_1_320px] flex-col overflow-hidden" aria-label="Conversations">
            <div className="flex gap-2 border-b border-[#efefef] p-3">
              {[["needs", "Needs a reply", needs.length], ["all", "All", threads.length]].map(([k, l, c]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
                  className={cn("h-8 rounded-2xl border px-3 text-[13px] font-medium", filter === k ? "border-[#171717] bg-[#171717] text-white" : "border-[#e5e5e5] text-[#404040]")}>{l} <span className="opacity-60">{c}</span></button>
              ))}
            </div>
            {shown.length === 0 && <p className="m-0 px-4 py-6 text-sm text-[#6b6b6b]">You’re all caught up.</p>}
            <ul className="m-0 list-none p-0">
              {shown.map((t) => {
                const lot = items.find((i) => i.id === t.item_id);
                return (
                  <li key={t.key}>
                    <button type="button" onClick={() => setOpenKey(t.key)} aria-current={thread?.key === t.key ? "true" : undefined}
                      className={cn("flex w-full items-start gap-3 border-b border-[#efefef] px-4 py-3 text-left", thread?.key === t.key ? "bg-[#f5f5f4]" : "hover:bg-[#fafafa]")}>
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", t.needsReply ? "bg-[#D60A1B]" : "bg-transparent")} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2"><span className="text-sm font-semibold">{name(t)}</span><span className="text-xs text-[#6b6b6b]">{when(t.last.created_date)}</span></span>
                        <span className="block truncate text-xs text-[#525252]">{lot?.title || "General question"}</span>
                        <span className="mt-0.5 block truncate text-[13px] text-[#6b6b6b]">{t.last.sender_email === me.email ? "You: " : ""}{t.last.body}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          {thread && (
            <Card className="flex min-w-0 flex-[999_1_520px] flex-col" aria-label={`Conversation with ${name(thread)}`}>
              <div className="flex items-center gap-3 border-b border-[#efefef] px-5 py-4">
                {item && <Thumb item={item} size={44} />}
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-semibold">{item?.title || "General question"}</p>
                  {item && <p className="m-0 mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6b6b6b]">{itemNo(item)} <StatusChip status={item.status} /> {item.highest_bid > 0 ? `high bid ${money(item.highest_bid)}` : ""}</p>}
                </div>
                {item && <Btn size="sm" to={`/seller/item/${item.id}`}>Open item</Btn>}
              </div>
              <div className="flex max-h-[460px] flex-col gap-3 overflow-y-auto px-5 py-5">
                {thread.messages.map((m) => {
                  const mine = m.sender_email === me.email;
                  return (
                    <div key={m.id} className={cn("flex max-w-[80%] flex-col gap-1", mine ? "self-end items-end" : "self-start")}>
                      <div className={cn("whitespace-pre-wrap rounded-[14px] px-4 py-2.5 text-sm", mine ? "bg-[#171717] text-white" : "bg-[#f5f5f4]")}>{m.body}</div>
                      <p className="m-0 text-[11px] text-[#6b6b6b]">{mine ? "You" : name(thread)} · {when(m.created_date)}</p>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-col gap-3 border-t border-[#efefef] px-5 py-4">
                <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#404040]">Your reply
                  <textarea className={TEXTAREA} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} />
                </label>
                {msg && <Notice tone="red">{msg}</Notice>}
                <div className="flex flex-wrap items-center gap-3">
                  {item && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={addToLot} onChange={(e) => setAddToLot(e.target.checked)} /> Add this answer to the item’s description for everyone</label>}
                  <Btn variant="dark" size="sm" className="ml-auto" onClick={send} disabled={busy || !reply.trim()}>{busy ? "Sending…" : "Send"}</Btn>
                </div>
                <p className="m-0 text-xs text-[#6b6b6b]">Buyers see your gallery name. You see their first name.</p>
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
