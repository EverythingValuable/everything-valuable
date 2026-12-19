// Reads a screenshot of an item record from a seller's own inventory system (RFC and the like)
// and pulls out what the single-item form needs. The image is only read, never stored.
// Uses Cloudflare Workers AI (a model that reads images), so it needs the AI binding.

import { parseJson } from './classify.js';

const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const MAX_IMAGE_CHARS = 6_000_000; // ~4.5 MB of image as a data URL; the browser shrinks screenshots first

const PROMPT = `This is a screenshot of one item's record in an auction house's inventory system.
Read it and answer with JSON only, no other words, using exactly these keys (use "" or null when the screenshot doesn't show it):

{
  "title": "A short catalog title, at most 90 characters, written from the description: maker or artist, material, object. Example: \\"Lalaounis 18K Gold Chimera Bracelet\\"",
  "description": "The item description as written, including any biography of the maker. Copy the wording. Leave out: keyword lists, payment or wire-transfer notes, shipping notes, terms, disclaimers, HTML or code, internal notes.",
  "maker": "Maker, artist or house, if named",
  "date": "Date or period as written, e.g. circa 1920, 19th century",
  "dimensions": "Measurements as written",
  "condition_notes": "A condition report about this item only. Leave out generic disclaimers that apply to every item.",
  "provenance": "Provenance, if stated",
  "inventory_number": "The record's ID or item number, e.g. MASTER-6132",
  "reserve": "Number from the field labeled Reserve, digits only, or null",
  "starting_bid": "Number from the field labeled Starting Bid or Opening Bid, digits only, or null"
}

Never guess a price. Only fill reserve or starting_bid from a field that is clearly labeled that way. Ignore the seller or consignor name, location, auction, lot number, status, tax, advice and notes fields.`;

const clean = (v, max = 4000) => (typeof v === 'string' ? v.replace(/<[^>]*>/g, '').trim().slice(0, max) : '');
const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

export async function readScreenshot(env, image) {
  if (!env.AI) return { error: 'AI is not connected on this site yet.' };
  if (typeof image !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(image)) return { error: 'Send a PNG, JPEG or WebP screenshot.' };
  if (image.length > MAX_IMAGE_CHARS) return { error: 'That screenshot is too large. Try a smaller one.' };

  let res;
  try {
    res = await env.AI.run(MODEL, {
      messages: [
        { role: 'system', content: 'You read inventory records accurately and answer only with JSON.' },
        { role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: image } }] },
      ],
      max_tokens: 1500,
      temperature: 0,
    });
  } catch (e) {
    return { error: `The AI couldn't read it: ${String(e?.message || e).slice(0, 200)}` };
  }
  const raw = parseJson(res?.response ?? res);
  if (!raw || typeof raw !== 'object') return { error: 'The AI answer wasn’t readable. Try again, or a tighter screenshot.' };

  const out = {
    title: clean(raw.title, 140),
    description: clean(raw.description),
    maker: clean(raw.maker, 120),
    date: clean(raw.date, 80),
    dimensions: clean(raw.dimensions, 200),
    condition_notes: clean(raw.condition_notes, 1500),
    provenance: clean(raw.provenance, 500),
    inventory_number: clean(raw.inventory_number, 60),
    reserve: num(raw.reserve),
    opening_bid: num(raw.starting_bid),
  };
  // EV's rule: the opening bid can't be above the reserve. If the screenshot disagrees, keep the reserve only.
  if (out.reserve && out.opening_bid && out.opening_bid > out.reserve) out.opening_bid = null;
  return { fields: out };
}
