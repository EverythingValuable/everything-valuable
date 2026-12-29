// The bid steps a new seller starts with, until they set their own on their Account page.
export const DEFAULT_BID_STEPS = [
  { min: 0, max: 999.99, increment: 50 },
  { min: 1000, max: 4999.99, increment: 100 },
  { min: 5000, max: 999999999, increment: 250 },
];

// The first default started at $1,001 and $5,001, which led to bids like $7,001
export const isOldDefault = (tiers) => JSON.stringify((tiers || []).map((t) => [Number(t.min), Number(t.increment)])) === '[[0,50],[1001,100],[5001,250]]';
