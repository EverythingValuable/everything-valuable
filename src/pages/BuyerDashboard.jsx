import React, { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { thumb } from "@/lib/utils";
import { linesOf } from "@/lib/invoiceMath";
import ItemCard from "@/components/shared/ItemCard";
import BuyerProfileForm from "@/components/buyer/BuyerProfileForm";
import PriceAlertsTab from "@/components/buyer/PriceAlertsTab";
import ChangePassword from "@/components/shared/ChangePassword";
import RecommendedItems from "@/components/buyer/RecommendedItems";
import BuyerMessages, { useMyMessages } from "@/components/buyer/BuyerMessages";
import ContactSupportModal from "@/components/shared/ContactSupportModal";

// My account, laid out like an order history: a plain menu on the left, and on the right one block per
// order that says where it stands and what to do next.

const SECTIONS = [
  ["won", "Won"],
  ["bids", "My bids"],
  ["saved", "Saved"],
  ["messages", "Messages"],
  ["alerts", "Price alerts"],
  ["account", "Account"],
];
// Older links (emails, bookmarks) used other names
const ALIASES = { inbox: "messages", saves: "saved", purchases: "won", watchlist: "saved", settings: "account", profile: "account" };
const LIVE = ["first_bids", "buy_now", "prisometer"];
const ENDED = ["sold", "unsold", "declined", "pending_review"];

const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const dayTime = (iso) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const feeFor = (price) => { const fee = Math.round((price * 0.1 + 30) * 100) / 100; return { fee, credit: Math.round(fee * 50) / 100 }; };
const STAGE = { first_bids: "1stBid$ Preview", buy_now: "Make It Mine", prisometer: "PRI$OMETER" };

function Thumb({ src }) {
  return src
    ? <img src={thumb(src, 200)} alt="" className="h-20 w-20 shrink-0 border border-neutral-200 bg-neutral-50 object-contain" />
    : <div className="h-20 w-20 shrink-0 border border-neutral-200 bg-neutral-50" />;
}

function ItemLine({ id, title, evId, price, image }) {
  return (
    <div className="flex items-start gap-4 py-3">
      <Link to={`/item/${id}`} tabIndex={-1} aria-hidden="true"><Thumb src={image} /></Link>
      <div className="min-w-0 pt-1">
        <Link to={`/item/${id}`} className="block font-medium text-neutral-900 hover:underline">{title}</Link>
        {evId && <p className="text-sm text-neutral-500">{evId}</p>}
        <p className="text-sm text-neutral-700">{money(price)}</p>
      </div>
    </div>
  );
}

function SideLinks({ children }) {
  return <div className="flex shrink-0 flex-col items-end gap-2 text-sm">{children}</div>;
}
const sideLink = "text-neutral-700 underline underline-offset-2 hover:text-neutral-950";
const button = "inline-flex h-10 items-center px-4 text-sm font-semibold tracking-wide text-white bg-neutral-900 hover:bg-black";

// One order: header line, where it stands, the next step, the items
function Order({ header, total, status, note, tone = "plain", action, links, lines, fee }) {
  const toneClass = tone === "alert" ? "text-red-700" : tone === "done" ? "text-green-800" : "text-neutral-900";
  return (
    <section className="border border-neutral-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-neutral-200 bg-neutral-50 px-5 py-3 text-sm text-neutral-600">
        <div className="flex flex-wrap gap-x-6 gap-y-1">{header.filter(Boolean).map((h) => <span key={h}>{h}</span>)}</div>
        {total != null && <span className="font-medium text-neutral-900">Total: {money(total)}</span>}
      </header>
      <div className="px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-xl">
            <p className={`font-semibold ${toneClass}`}>{status}</p>
            {note && <p className="mt-1 text-sm text-neutral-600">{note}</p>}
            {fee && <p className="mt-1 text-sm text-neutral-600">{fee}</p>}
            {action && <div className="mt-3">{action}</div>}
          </div>
          {links && <SideLinks>{links}</SideLinks>}
        </div>
        <div className="mt-2 divide-y divide-neutral-100">{lines}</div>
      </div>
    </section>
  );
}

function Empty({ title, children }) {
  return (
    <div className="border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
      <p className="font-medium text-neutral-900">{title}</p>
      <p className="mt-1 text-sm text-neutral-500">{children}</p>
    </div>
  );
}

const fetchItems = (ids) => Promise.all(ids.map((id) => base44.entities.Item.filter({ id }).then((r) => r[0]))).then((r) => r.filter(Boolean));

export default function BuyerDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const raw = params.get("view") || params.get("tab") || "won";
  const section = SECTIONS.some(([k]) => k === (ALIASES[raw] || raw)) ? (ALIASES[raw] || raw) : "won";
  const go = (k) => navigate(`/buyer?view=${k}`);
  const [supportOpen, setSupportOpen] = React.useState(false);

  const { data: user, isLoading: loadingUser } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me(), retry: false });
  const email = user?.email;

  const { data: invoices = [] } = useQuery({
    queryKey: ["buyer-purchases", email],
    queryFn: () => base44.entities.Invoice.filter({ buyer_email: email }, "-created_date", 100).then((r) => r.filter((v) => v.status !== "cancelled")),
    enabled: !!email,
  });
  const { data: wins = [] } = useQuery({
    queryKey: ["buyer-wins", email],
    queryFn: () => base44.entities.Item.filter({ sold_to_email: email, status: "sold" }, "-updated_date", 100),
    enabled: !!email,
  });
  const { data: offers = [] } = useQuery({
    queryKey: ["buyer-offers", email],
    queryFn: () => base44.entities.Item.filter({ pending_offer_email: email, status: "pending_review" }),
    enabled: !!email,
  });
  const { data: rawBids = [] } = useQuery({
    queryKey: ["buyer-bids", email],
    queryFn: () => base44.entities.Bid.filter({ bidder_email: email }, "-created_date", 300).then((r) => r.filter((b) => b.status !== "retracted")),
    enabled: !!email,
  });
  const { data: watchlist = [] } = useQuery({
    queryKey: ["buyer-watchlist", email],
    queryFn: () => base44.entities.WatchlistItem.filter({ user_email: email }, "-created_date", 100),
    enabled: !!email,
  });

  // My highest bid on each lot
  const myBids = useMemo(() => Object.values(rawBids.reduce((acc, b) => {
    if (!acc[b.item_id] || b.amount > acc[b.item_id].amount) acc[b.item_id] = b;
    return acc;
  }, {})), [rawBids]);
  const bidIds = myBids.map((b) => b.item_id);
  const { data: bidItems = [] } = useQuery({ queryKey: ["bid-items", bidIds.join(",")], queryFn: () => fetchItems(bidIds), enabled: bidIds.length > 0 });
  const savedIds = watchlist.map((w) => w.item_id);
  const { data: savedItems = [] } = useQuery({ queryKey: ["watchlist-items", savedIds.join(",")], queryFn: () => fetchItems(savedIds), enabled: savedIds.length > 0 });

  const winById = Object.fromEntries(wins.map((w) => [w.id, w]));
  const invoicedIds = new Set(invoices.flatMap((v) => linesOf(v).map((l) => l.item_id)));
  const awaiting = wins.filter((w) => !invoicedIds.has(w.id));
  const declined = wins.filter((w) => w.fee_status === "failed");
  const liveBids = myBids.map((b) => ({ bid: b, item: bidItems.find((i) => i.id === b.item_id) })).filter((x) => x.item && LIVE.includes(x.item.status));
  const outbid = liveBids.filter((x) => x.item.highest_bidder_email !== email);
  const liveSaved = savedItems.filter((i) => !["draft", "unsold", "declined"].includes(i.status) && !(i.status === "sold" && i.sold_to_email !== email));
  const toPay = invoices.filter((v) => v.status === "sent");

  const { data: myMessages = [] } = useMyMessages(email);
  const unreadMessages = myMessages.filter((m) => m.recipient_email === email && !m.read).length;
  const counts = {
    won: wins.length,
    bids: liveBids.length + offers.length,
    saved: liveSaved.length,
  };
  const flags = { won: toPay.length + declined.length, bids: outbid.length, messages: unreadMessages };

  // Lots you follow whose description changed in the last 48 hours
  const recentChange = (i) => i?.description_changed_at && Date.now() - new Date(i.description_changed_at).getTime() < 48 * 3600000;
  const changedLots = [...new Map([...bidItems, ...savedItems].filter((i) => recentChange(i) && LIVE.includes(i.status)).map((i) => [i.id, i])).values()];

  const help = <button type="button" onClick={() => setSupportOpen(true)} className={sideLink}>Get help</button>;

  // ── Won ─────────────────────────────────────────────────────────
  const wonSection = (
    <div className="space-y-5">
      {declined.map((w) => (
        <Order key={`d-${w.id}`} header={[day(w.updated_date), w.seller_name]} total={w.sold_price}
          tone="alert" status="Your card was declined for the service fee"
          note={`Update your card${w.fee_due_by ? ` by ${dayTime(w.fee_due_by)}` : ""} to keep this win. After that, the sale is cancelled.`}
          action={<button type="button" onClick={() => go("account")} className={button}>UPDATE CARD</button>}
          links={<>{help}</>}
          lines={<ItemLine id={w.id} title={w.title} evId={w.ev_id} price={w.sold_price} image={w.images?.[0]} />} />
      ))}
      {invoices.map((inv) => {
        const lines = linesOf(inv);
        const seller = inv.seller?.name || lines[0]?.seller_name || "the seller";
        const fee = lines.reduce((a, l) => a + (Number(l.service_fee) || feeFor(l.price).fee), 0);
        const credit = lines.reduce((a, l) => a + (Number(l.fee_credit) || feeFor(l.price).credit), 0);
        const state = inv.status === "sent"
          ? { status: `Invoice ready: pay ${seller} ${money(inv.total_amount)}`, note: inv.due_date ? `Due ${Number(inv.due_days) === 0 ? "on receipt" : day(inv.due_date)}. Pay the seller directly, using the instructions on the invoice.` : "Pay the seller directly, using the instructions on the invoice.", action: <Link to={`/invoice/${inv.id}`} className={button}>VIEW INVOICE & PAY</Link> }
          : inv.status === "payment_reported"
            ? { status: `You told ${seller} you paid`, note: "Waiting for them to confirm it arrived." }
            : { status: "Paid", tone: "done", note: `${seller} confirmed your payment${inv.paid_at ? ` on ${day(inv.paid_at)}` : ""}. Pickup or shipping is set out on your invoice.` };
        return (
          <Order key={inv.id} header={[`Invoice ${inv.number}`, day(inv.sent_at || inv.created_date), seller]} total={inv.total_amount}
            {...state}
            fee={`Service fee ${money(fee)} charged · ${money(credit)} credited on this invoice`}
            links={<><Link to={`/invoice/${inv.id}`} className={sideLink}>View invoice</Link>{help}</>}
            lines={lines.map((l) => {
              const w = winById[l.item_id];
              return <ItemLine key={l.item_id} id={l.item_id} title={l.title || w?.title} evId={l.ev_id || w?.ev_id} price={l.price} image={l.image || w?.images?.[0]} />;
            })} />
        );
      })}
      {awaiting.filter((w) => w.fee_status !== "failed").map((w) => {
        const { fee, credit } = feeFor(w.sold_price || 0);
        return (
          <Order key={`a-${w.id}`} header={[day(w.updated_date), w.seller_name]} total={w.sold_price}
            status="Waiting for the seller’s invoice"
            note="The seller sends it with their payment instructions. We’ll email you when it arrives."
            fee={`Service fee ${money(fee)} ${w.fee_status === "charged" ? "charged" : "recorded"} · ${money(credit)} will be credited on the invoice`}
            links={<>{help}</>}
            lines={<ItemLine id={w.id} title={w.title} evId={w.ev_id} price={w.sold_price} image={w.images?.[0]} />} />
        );
      })}
      {!wins.length && !invoices.length && <Empty title="Nothing won yet">Items you win or buy with Make It Mine show up here, with their invoices. <Link to="/browse" className="underline">Browse items</Link></Empty>}
    </div>
  );

  // ── My bids ─────────────────────────────────────────────────────
  const bidsSection = (
    <div className="space-y-5">
      {offers.map((i) => (
        <Order key={`o-${i.id}`} header={[STAGE.prisometer, i.seller_name]} status={`Your offer of ${money(i.pending_offer_amount)} is with the seller`}
          note={`It came in under the reserve, so the seller decides${i.pending_offer_due_by ? ` by ${dayTime(i.pending_offer_due_by)}. If they don’t answer by then, the offer ends` : ""}. Nothing is charged unless they accept.`}
          links={<Link to={`/item/${i.id}`} className={sideLink}>View item</Link>}
          lines={<ItemLine id={i.id} title={i.title} evId={i.ev_id} price={i.pending_offer_amount} image={i.images?.[0]} />} />
      ))}
      {liveBids.map(({ bid, item }) => {
        const leading = item.highest_bidder_email === email;
        return (
          <Order key={item.id} header={[STAGE[item.status], item.seller_name, item.first_bids_end && item.status === "first_bids" ? `Preview ends ${dayTime(item.first_bids_end)}` : null]}
            tone={leading ? "done" : "alert"}
            status={leading ? "You’re the high bidder" : `Outbid: the high bid is ${money(item.highest_bid)}`}
            note={`Your bid: ${money(bid.amount)}`}
            action={leading ? null : <Link to={`/item/${item.id}`} className={button}>BID AGAIN</Link>}
            links={<Link to={`/item/${item.id}`} className={sideLink}>View item</Link>}
            lines={<ItemLine id={item.id} title={item.title} evId={item.ev_id} price={item.highest_bid} image={item.images?.[0]} />} />
        );
      })}
      {!liveBids.length && !offers.length && <Empty title="No bids on open items">Items you bid on show up here while they’re open. <Link to="/browse" className="underline">Browse items</Link></Empty>}
      {myBids.some((b) => bidItems.find((i) => i.id === b.item_id && ENDED.includes(i.status) && i.sold_to_email !== email && i.pending_offer_email !== email)) && (
        <p className="text-sm text-neutral-500">Items you bid on that have ended without you winning aren’t listed.</p>
      )}
    </div>
  );

  const savedSection = liveSaved.length ? (
    <>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">{liveSaved.map((i) => <ItemCard key={i.id} item={i} />)}</div>
    </>
  ) : <Empty title="Nothing saved yet">Tap the heart on any item to keep it here. <Link to="/browse" className="underline">Browse items</Link></Empty>;

  const body = { won: wonSection, bids: bidsSection, saved: savedSection, messages: <BuyerMessages user={user} />, alerts: <PriceAlertsTab userEmail={email} />, account: (
    <>
      <BuyerProfileForm user={user} />
      <section className="mt-12 border-t border-neutral-200 pt-8" aria-labelledby="pw">
        <h2 id="pw" className="mb-4 text-xl text-neutral-950">Password</h2>
        <ChangePassword />
      </section>
    </>
  ) }[section];
  const title = SECTIONS.find(([k]) => k === section)[1];

  if (!loadingUser && !user) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-2xl text-neutral-950">My account</h1>
        <p className="mt-2 text-sm text-neutral-600">Sign in to see your bids, wins and invoices.</p>
        <Link to="/login?next=%2Fbuyer" className={`${button} mt-5`}>SIGN IN</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:flex-row md:gap-10 md:px-6">
        {/* Menu: a column on desktop, a scrolling row on phones */}
        <nav aria-label="My account" className="md:w-52 md:shrink-0">
          <p className="mb-3 hidden text-xs font-semibold uppercase tracking-wider text-neutral-500 md:block">My account</p>
          <ul className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
            {SECTIONS.map(([k, label]) => (
              <li key={k}>
                <button type="button" onClick={() => go(k)} aria-current={section === k ? "page" : undefined}
                  className={`flex w-full items-center justify-between gap-3 whitespace-nowrap border-l-2 px-3 py-2 text-left text-sm ${section === k ? "border-neutral-900 bg-neutral-50 font-semibold text-neutral-950" : "border-transparent text-neutral-700 hover:bg-neutral-50"}`}>
                  <span>{label}{counts[k] ? ` (${counts[k]})` : ""}</span>
                  {flags[k] > 0 && <span className="h-2 w-2 rounded-full bg-red-600" aria-label="needs attention" />}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="min-w-0 flex-1">
          <h1 className="text-2xl font-normal text-neutral-950">{title}</h1>
          {section === "won" && <p className="mt-1 text-sm text-neutral-500">{wins.length} {wins.length === 1 ? "item" : "items"}</p>}

          {changedLots.length > 0 && (
            <div className="mt-5 border border-amber-300 bg-amber-50 p-4 text-sm text-neutral-800">
              <p className="font-semibold text-neutral-900">A seller changed the description of {changedLots.length === 1 ? "an item" : `${changedLots.length} items`} you follow</p>
              <p className="mt-1">If you bid before the change, you can withdraw your bid from the item page for 48 hours.</p>
              <ul className="mt-2 space-y-1">{changedLots.map((i) => <li key={i.id}><Link to={`/item/${i.id}`} className="font-medium underline underline-offset-2">{i.title}</Link></li>)}</ul>
            </div>
          )}

          <div className="mt-6">{body}</div>
          {section !== "account" && <RecommendedItems followed={[...bidItems, ...savedItems, ...wins]} userEmail={email} />}
        </main>
      </div>
      <ContactSupportModal open={supportOpen} onClose={() => setSupportOpen(false)} user={user} />
    </div>
  );
}
