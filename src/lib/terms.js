// Shared by the site and the server. Change the version whenever the buying rules change:
// every buyer is then asked to agree again before their next bid or Make It Mine.
export const EV_TERMS_VERSION = "2026-12-17";

// Everything Valuable's buying rules, in plain words. A lawyer should review these before launch.
export const BUYING_RULES = [
  "A bid is a promise to buy the item at that price if you win.",
  "You can't take a bid back once it is placed.",
  "Make It Mine buys the item at the price shown when you confirm.",
  "When you win, your card on file is charged the Everything Valuable service fee right away: 10% of the price plus $30. Half of it is credited against the price you owe the seller.",
  "If the fee can't be charged, you have 48 hours to update your card. After that the sale is cancelled.",
  "You pay the seller for the item directly, using the invoice they send you. Everything Valuable does not take payment for items.",
  "Shipping, pickup, returns and sales tax are between you and the seller, under the seller's terms of sale.",
  "The seller is responsible for describing the item accurately. Ask the seller any questions before you bid.",
];
