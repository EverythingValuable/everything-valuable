// Shared by the site and the server. Change the version whenever the buying rules change:
// every buyer is then asked to agree again before their next bid or Make It Mine.
export const EV_TERMS_VERSION = "2026-12-29";

// Everything Valuable's buying rules, in plain words. A lawyer should review these before launch.
export const BUYING_RULES = [
  "A bid is a promise to buy the item at that price if you win.",
  "You can't take a bid back once it is placed, with one exception: if the seller changes the item's description after you bid, you can withdraw that bid for 48 hours after the change (or until the current stage ends, if that's sooner). If a change comes near the end of a stage, the stage is extended so at least 24 hours remain.",
  "If a bid at or above the asking price comes in during the last 10 minutes of the preview, the preview runs 10 minutes longer. This can happen more than once.",
  "Make It Mine buys the item at the price shown when you confirm.",
  "Bids and purchases are taken in the order our system receives them. If two arrive at the same moment, the first one received stands, and our record of the time is final.",
  "There are no hidden or maximum bids. The highest bid on an item is always shown.",
  "When you win, your card on file is charged the Everything Valuable service fee right away: 10% of the price plus $30. Half of it is credited against the price you owe the seller.",
  "If the fee can't be charged, you have 48 hours to update your card. After that the sale is cancelled.",
  "You pay the seller for the item directly, using the invoice they send you. Everything Valuable does not take payment for items.",
  "Shipping, pickup, returns and sales tax are between you and the seller, under the seller's terms of sale.",
  "The seller is responsible for describing the item accurately. Ask the seller any questions before you bid.",
];
