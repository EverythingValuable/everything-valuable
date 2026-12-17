import { priceProblem } from './pricing.js';
import { previewWindow } from '../src/lib/timing.js';
// Bringing a past sale over: read a LiveAuctioneers catalog, fetch full descriptions,
// and create listings from the lots a gallery approves.

import { store } from './store.js';

const LA = 'https://www.liveauctioneers.com';
const UA = { 'User-Agent': 'Mozilla/5.0 (Everything Valuable catalog import)', Accept: 'application/json, text/html' };

export function catalogIdFrom(url) {
  const m = String(url || '').match(/catalog\/(\d+)/) || String(url || '').match(/^(\d{4,})$/);
  return m ? m[1] : null;
}

const photoUrl = (it, n) =>
  `https://p1.liveauctioneers.com/${it.sellerId}/${it.catalogId}/${it.itemId}_${n}_x.jpg?quality=85&width=1600&version=${it.imageVersion || ''}`;

export function mapCatalog(payload) {
  const items = (payload?.items || []).filter((i) => !i.isDeleted);
  const first = items[0] || {};
  const soldCount = items.filter((it) => it.isSold).length;
  const lots = items.filter((it) => !it.isSold).map((it) => ({
    source: 'liveauctioneers',
    source_id: String(it.itemId),
    lot_number: String(parseInt(it.lotNumber, 10) || it.lotNumber || ''),
    title: it.title || '',
    estimated_low: it.lowBidEstimate || null,
    estimated_high: it.highBidEstimate || null,
    images: (it.photos || []).map((n) => photoUrl(it, n)),
    short_description: it.shortDescription || '',
    sold: false,
    location: [it.lotLocationCity, it.lotLocationRegion].filter(Boolean).map((s) => String(s).trim()).join(', '),
    link: `${LA}/item/${it.itemId}`,
  }));
  return {
    catalog: {
      id: String(first.catalogId || ''),
      title: first.catalogTitle || '',
      house: first.sellerName || '',
      house_id: String(first.sellerId || ''),
      sale_date: first.saleStartTs ? new Date(first.saleStartTs * 1000).toISOString() : null,
      status: first.catalogStatus || '',
      total: items.length,
      sold: soldCount,
      unsold: lots.length,
    },
    lots,
  };
}

export async function fetchCatalog(url) {
  const id = catalogIdFrom(url);
  if (!id) throw Object.assign(new Error('That doesn’t look like a LiveAuctioneers catalog link. It should contain /catalog/ and a number.'), { status: 400 });
  const res = await fetch(`${LA}/content/catalog/${id}?page=1&pageSize=1000&sort=lotNumber`, { headers: UA });
  if (!res.ok) throw Object.assign(new Error(`LiveAuctioneers answered ${res.status}. Try again in a minute.`), { status: 502 });
  const data = await res.json();
  const out = mapCatalog(data.payload);
  if (!out.lots.length) {
    throw Object.assign(new Error(out.catalog.total ? 'Every lot in this sale sold, so there is nothing to bring over.' : 'No lots found. The sale may not be published yet.'), { status: 404 });
  }
  return out;
}

// The LiveAuctioneers item ids in a catalog that sold, so approve can refuse them
export async function soldIdsIn(catalogId) {
  const res = await fetch(`${LA}/content/catalog/${catalogId}?page=1&pageSize=1000&sort=lotNumber`, { headers: UA });
  if (!res.ok) throw Object.assign(new Error(`LiveAuctioneers answered ${res.status}. Try again in a minute.`), { status: 502 });
  const data = await res.json();
  return new Set((data.payload?.items || []).filter((i) => i.isSold).map((i) => String(i.itemId)));
}

// Pulls one JSON object out of the page's embedded state, starting at `key`
export function extractObject(html, key) {
  const start = html.indexOf(key);
  if (start < 0) return null;
  let i = start + key.length, depth = 0, inStr = false, esc = false;
  const begin = i;
  for (; i < html.length; i++) {
    const c = html[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  try { return JSON.parse(html.slice(begin, i)); } catch { return null; }
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

// The house's description, split into its usual parts (Keywords, Summary, Measurement, Weight, Category)
export function parseDescription(htmlDesc) {
  const text = decode(String(htmlDesc || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\r/g, '');
  const parts = {};
  const re = /(Keywords|Summary|Bio|Reference Literature|Measurements?|Weight|Category|Provenance|Condition)\s*:/gi;
  const marks = [...text.matchAll(re)].map((m) => ({ key: m[1].toLowerCase(), at: m.index, after: m.index + m[0].length }));
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].at : text.length;
    parts[m.key.startsWith('measurement') ? 'measurement' : m.key] = text.slice(m.after, end).trim().replace(/\s*\n\s*/g, ' ');
  });
  if (!marks.length) parts.summary = text.trim();
  return parts;
}

function detailsFrom(d) {
  const p = parseDescription(d.description);
  return {
    summary: [p.summary, p.bio ? `About the artist: ${p.bio}` : ''].filter(Boolean).join('\n\n'),
    keywords: p.keywords || '',
    dimensions: p.measurement || d.dimensions || d.shippingDimensions || '',
    weight: p.weight || d.weight || '',
    reference: p['reference literature'] || '',
    provenance: p.provenance || '',
    condition_notes: d.conditionReport || '',
  };
}

// Full descriptions, measurements and condition reports. LiveAuctioneers' own item API answers
// many lots in one request; the lot page is the fallback if that ever stops working.
export async function fetchDetails(ids) {
  const out = {};
  try {
    const res = await fetch(`https://item-api-prod.liveauctioneers.com/spa/small/item-detail?c=20170802&itemIds=${ids.map(encodeURIComponent).join(',')}`, { headers: UA });
    if (res.ok) {
      const data = await res.json();
      for (const d of data?.data?.itemDetails || []) out[String(d.itemId)] = detailsFrom(d);
    }
  } catch { /* fall back to the lot pages below */ }
  const missing = ids.filter((id) => !out[id]).slice(0, 20);
  await Promise.all(missing.map(async (id) => {
    try {
      const res = await fetch(`${LA}/item/${encodeURIComponent(id)}`, { headers: UA });
      if (!res.ok) return;
      const d = extractObject(await res.text(), `"itemDetail":{"byId":{"${id}":`);
      if (d) out[id] = detailsFrom(d);
    } catch { /* leave this lot with its short description */ }
  }));
  return out;
}

// Fills in descriptions on listings imported before the full text could be read
export async function refreshImported(db, user) {
  const s = store(db);
  const mine = (await s.filter('Item', { seller_email: user.email })).filter((i) => String(i.source_ref || '').startsWith('liveauctioneers:'));
  let updated = 0;
  for (let k = 0; k < mine.length; k += 40) {
    const batch = mine.slice(k, k + 40);
    const details = await fetchDetails(batch.map((i) => i.source_ref.split(':')[1]));
    for (const item of batch) {
      const d = details[item.source_ref.split(':')[1]];
      if (!d || !d.summary) continue;
      await s.update('Item', item.id, {
        description: [d.summary, d.reference ? `Reference: ${d.reference}` : ''].filter(Boolean).join('\n\n'),
        keywords: d.keywords || item.keywords || '',
        dimensions: d.dimensions || item.dimensions || '',
        condition_notes: d.condition_notes || item.condition_notes || '',
        provenance: d.provenance || item.provenance || '',
      });
      updated++;
    }
  }
  return { checked: mine.length, updated };
}

const CATEGORIES = ['fine_art', 'decorative_art', 'jewelry', 'asian_antiques', 'fashion_accessories', 'watches_clocks', 'furniture', 'collectibles', 'other'];
const STATUS_NOW = 'first_bids';

function num(v) {
  const n = Number(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Creates one listing per approved lot. Returns what was created, scheduled or skipped and why.
export async function approveLots(db, user, sellerProfile, body) {
  const s = store(db);
  const lots = Array.isArray(body.lots) ? body.lots : [];
  const asDraft = !!body.as_draft;
  const result = { live: 0, scheduled: 0, drafts: 0, skipped: [], items: [] };
  const existing = await s.filter('Item', { seller_email: user.email });
  const bySource = new Map(existing.filter((i) => i.source_ref).map((i) => [i.source_ref, i]));

  // Lots that sold on LiveAuctioneers are never stored, whatever the browser sends
  const soldByCatalog = new Map();
  for (const ref of new Set(lots.map((l) => String(l.sale_ref || '')).filter((r) => r.startsWith('liveauctioneers:')))) {
    soldByCatalog.set(ref, await soldIdsIn(ref.split(':')[1]));
  }

  for (const lot of lots) {
    const title = String(lot.title || '').trim();
    if (lot.source === 'liveauctioneers') {
      const sold = soldByCatalog.get(String(lot.sale_ref || ''));
      if (!sold || sold.has(String(lot.source_id))) {
        result.skipped.push({ title: title || '(no title)', reason: sold ? 'Sold on LiveAuctioneers' : 'Missing its sale' });
        continue;
      }
    }
    const start = num(lot.prisometer_start_price);
    const reserve = num(lot.reserve_price);
    const p1 = num(lot.first_bids_duration_hours) || 72;
    const p2 = num(lot.phase_2_duration_hours) || 72;
    const p3 = num(lot.prisometer_duration_hours) || 72;
    const below = [10, 15, 20].includes(Number(lot.below_reserve_percent)) ? Number(lot.below_reserve_percent) : 10;
    const ref = lot.source && lot.source_id ? `${lot.source}:${lot.source_id}` : null;

    if (!title) { result.skipped.push({ title: '(no title)', reason: 'Missing title' }); continue; }
    const prior = ref && bySource.get(ref);
    if (prior && !['sold', 'unsold', 'declined'].includes(prior.status)) {
      result.skipped.push({ title, reason: 'Already listed' });
      continue;
    }
    if (!asDraft) {
      const problem = priceProblem(lot);
      if (problem) { result.skipped.push({ title, reason: problem }); continue; }
    }

    // The seller's plan: start now or on a date; preview for a length (ending at a time of day) or until a date
    const plan = {
      planned_start_at: lot.start_at || null, first_bids_duration_hours: p1,
      preview_end_at: lot.preview_end_at || null, preview_end_time: /^\d\d:\d\d$/.test(lot.preview_end_time || '') ? lot.preview_end_time : null,
      seller_tz: lot.seller_tz ? String(lot.seller_tz).slice(0, 64) : null,
    };
    const win = asDraft ? null : previewWindow(plan);
    if (win?.error) { result.skipped.push({ title, reason: win.error }); continue; }
    const goesLive = !asDraft && win.live;
    const status = asDraft ? 'draft' : goesLive ? STATUS_NOW : 'scheduled';

    const item = await s.create('Item', {
      title: title.slice(0, 200),
      category: CATEGORIES.includes(lot.category) ? lot.category : 'other',
      description: lot.description || '',
      keywords: lot.keywords || '',
      dimensions: lot.dimensions || '',
      condition_notes: lot.condition_notes || '',
      provenance: lot.provenance || '',
      maker: lot.maker || '',
      subcategory: lot.subcategory || null,
      period: lot.period || null,
      style: lot.style || null,
      images: Array.isArray(lot.images) ? lot.images.slice(0, 24) : [],
      estimated_low: num(lot.estimated_low) || null,
      estimated_high: num(lot.estimated_high) || null,
      lot_number: lot.lot_number ? String(lot.lot_number) : '',
      inventory_number: lot.inventory_number || (lot.source_id ? `${lot.source === 'liveauctioneers' ? 'LA' : 'SS'}-${lot.source_id}` : ''),
      source_ref: ref,
      // which sale the lot came from, so a seller can switch between sales
      sale_ref: lot.sale_ref ? String(lot.sale_ref).slice(0, 120) : null,
      sale_title: lot.sale_title ? String(lot.sale_title).slice(0, 200) : null,
      seller_email: user.email,
      seller_name: sellerProfile?.display_name || user.full_name || '',
      ownership_type: 'owned',
      prisometer_start_price: start || null,
      current_price: start || null,
      reserve_price: reserve || null,
      // never above the reserve or the PRI$OMETER price
      opening_bid: num(lot.opening_bid) ? Math.min(num(lot.opening_bid), reserve || Infinity, start || Infinity) : null,
      below_reserve_percent: below,
      first_bids_duration_hours: p1,
      phase_2_duration_hours: p2,
      prisometer_duration_hours: p3,
      anti_snipe_window_minutes: num(lot.anti_snipe_window_minutes) || 10,
      ...plan,
      first_bids_start: asDraft ? null : new Date(win.start).toISOString(),
      first_bids_end: asDraft ? null : new Date(win.end).toISOString(),
      status,
      highest_bid: 0,
      bid_count: 0,
    }, user.email);
    result.items.push({ id: item.id, title: item.title, status });
    if (status === 'draft') result.drafts++; else if (status === 'scheduled') result.scheduled++; else result.live++;
  }
  return result;
}


// ── Reserves from the seller's own records ──────────────────────────
// rows: [{ lot, reserve, start }] read from the seller's spreadsheet in the browser
// (only those three numbers are sent). Matched by lot number within one sale.
export function normLot(v) {
  return String(v ?? '').trim().replace(/^0+(?=\d)/, '').toLowerCase();
}

export async function applyReserves(db, user, body) {
  const s = store(db);
  const saleRef = String(body.sale_ref || '');
  const useStart = !!body.use_start_when_missing;
  const apply = !!body.apply;
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];
  if (!saleRef) throw Object.assign(new Error('Pick the sale these reserves belong to.'), { status: 400 });

  const mine = (await s.filter('Item', { seller_email: user.email })).filter((i) => i.sale_ref === saleRef);
  const byLot = new Map(mine.map((i) => [normLot(i.lot_number), i]));
  const out = { lots_in_sale: mine.length, matched: 0, updated: 0, unmatched_rows: 0, no_reserve: [], above_price: [], opening_at_price: [], locked: [], not_in_file: 0 };
  const seen = new Set();

  for (const r of rows) {
    const it = byLot.get(normLot(r.lot));
    if (!it) { out.unmatched_rows++; continue; }
    seen.add(it.id);
    out.matched++;
    const start = num(r.start);
    let reserve = num(r.reserve);
    if (!reserve && useStart && start) reserve = start;
    const line = { id: it.id, lot: it.lot_number, title: it.title, price: it.prisometer_start_price || 0 };
    if (!reserve) { out.no_reserve.push(line); continue; }
    if (['sold', 'pending_review'].includes(it.status)) { out.locked.push(line); continue; }
    // Reserves only: the seller types the opening bid and PRI$OMETER price themselves
    const opening = it.opening_bid || 0;
    if (line.price && reserve > line.price) out.above_price.push({ ...line, reserve });
    else if (line.price && opening && opening >= line.price) out.opening_at_price.push({ ...line, opening });
    if (apply) {
      await s.update('Item', it.id, { reserve_price: reserve });
      out.updated++;
    }
  }
  out.not_in_file = mine.filter((i) => !seen.has(i.id)).length;
  return out;
}

// The sales a seller has brought over, with lot counts
export async function listSales(db, user) {
  const s = store(db);
  const sales = new Map();
  let single = 0;
  for (const i of await s.filter('Item', { seller_email: user.email })) {
    if (!i.sale_ref) { single++; continue; }
    const cur = sales.get(i.sale_ref) || { sale_ref: i.sale_ref, sale_title: i.sale_title || i.sale_ref, lots: 0 };
    cur.lots++;
    sales.set(i.sale_ref, cur);
  }
  return { sales: [...sales.values()], single };
}
