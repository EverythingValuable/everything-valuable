// One-time setup of Collective Hudson's seller profile, taken from its LiveAuctioneers catalog
// (The Fall Exceptionelle Sale, Oct 2026): address, pickup, shippers, payment rules, bid increments
// and conditions of sale. Applied once to the live profile; after that the gallery edits it in Account.
//
// The conditions of sale are the gallery's own, with the parts that only apply to a live auction on
// LiveAuctioneers left out: the 30% buyer's premium, third-party bidding platforms, the auctioneer
// bidding up to a reserve, the fall of the hammer, and LiveAuctioneers' card autopay.

export const CH_EMAIL = 'info@collectivehudson.com';
export const CH_SETUP_KEY = 'setup_collective_hudson_v1';

// Same steps as on LiveAuctioneers: the step that applies depends on the current bid
export const CH_BID_STEPS = [
  { min: 0, max: 49.99, increment: 5 },
  { min: 50, max: 99.99, increment: 10 },
  { min: 100, max: 499.99, increment: 25 },
  { min: 500, max: 999.99, increment: 50 },
  { min: 1000, max: 1999.99, increment: 100 },
  { min: 2000, max: 4999.99, increment: 250 },
  { min: 5000, max: 9999.99, increment: 500 },
  { min: 10000, max: 49999.99, increment: 1000 },
  { min: 50000, max: 99999.99, increment: 2500 },
  { min: 100000, max: 999999999, increment: 5000 },
];

const PAYMENT = `<p><strong>Payment is due within three (3) days of the sale.</strong></p>
<ul>
<li>Personal and business checks from New York residents.</li>
<li>Official bank checks from approved buyers, up to $5,000.</li>
<li>Cash in US currency, up to $10,000 in one or related payments.</li>
<li><strong>Wire transfer</strong> is required for jewelry, watches, silver, artworks, rugs and carpets, and for purchases totaling over $5,000.</li>
<li>PayPal and credit card payments carry a 3.1% surcharge.</li>
</ul>
<p>For wire instructions, contact us at <a href="mailto:info@collectivehudson.com">info@collectivehudson.com</a> or <a href="tel:+18455142218">(845) 514-2218</a>.</p>`;

const TERMS = `Terms and Conditions of Sale

Our sales are filled with wonderful things, and we offer unique opportunities to explore, learn, and acquire treasured assets. We want your experience to be everything you hope for, and understanding the rules of the salesroom is important. By bidding in our sale, you are deemed to have understood, agreed to, and be bound by these terms of use.

The following Conditions of Sale constitute the entire agreement with the purchaser and any bidders for the property being offered. This agreement may be amended from time to time or by posted notices or announcements made during the sale.

Key points:
- Descriptions are made only to the best of our understanding and are not a warranty.
- All items are sold as is/where is.
- Payment is due within three (3) days of the sale.
- Items must be removed from our facility within ten (10) days of the sale, or storage fees may be incurred.
- We have the right, at our discretion, to withdraw any lot at any time and for any reason.
- We do not guarantee the condition, age, authorship, or the signatures on paintings or other works of art. Any and all descriptions provided are based upon our limited observations; they are simply our opinions, and nothing more should be implied. Evaluate the objects, consult, and resolve any concerns prior to bidding. By bidding, you agree to be bound by these terms and conditions.

SHIPPING: We do not have our own packing and shipping facility. We cannot quote or estimate the cost of packing and shipping. However, we can assist and provide you with names of independent shippers upon request. If you choose to ship a Purchased Lot from our facility, you are solely responsible for the shipment. We will, at your written direction, release your Purchased Lot to a third-party shipper to pack and ship it to you at your listed address. We will work with any shipper of your choosing. Hopefully, you or your shipper carries appropriate insurance. We are not responsible for any damage or loss that occurs while your objects are in another's custody or care. A list of experienced shippers is shown under Pickup and shipping.

PICKUP: Pickups from our facility can be arranged after payment has been received and finally cleared. We are generally available for pickup appointments Wednesday through Sunday from 11 AM to 4 PM. You must schedule your pickup in advance and provide authorization if someone is picking up your purchases on your behalf. A government-issued picture ID is required for security.

AS IS: All property is sold "AS IS" without any representations or warranties, express or implied, as to attribution, authenticity, merchantability, or fitness for a particular purpose, or the correctness of the catalogue or other description of the physical condition. The description of any item that we offer for sale only represents our opinion and is not a warranty.
Prospective bidders should inspect the property before bidding to determine its condition. Additional photographs can be requested. Regarding condition reports, we advise prospective bidders to examine the items and the photographic images, and we encourage bidders to contact us for more information if required. Condition reports shall not be considered as comprehensive. Please examine the photographs carefully to evaluate conditions. The absence of a condition statement does not imply that the lot is in perfect condition or completely free from wear and tear, imperfections, or the effects of aging. Condition statements, whether appearing in the catalogue, online, or at a person's request, are based on a visual inspection and are for guidance only. Such condition statements should not be relied upon as statements of fact and do not constitute a warranty.

JEWELRY:
(a) Colored gemstones (such as rubies, sapphires, and emeralds) may have been treated to improve their appearance through methods such as heating and/or various clarity enhancements. These methods are considered common by the international jewelry trade but may make a gemstone more fragile and/or require special care over time.
(b) All types of gemstones may have been improved by some method. You may request a gemological report for any item that does not have a report if the request is made to us at least three (3) weeks before the end of the sale, and you pay the fee for the report.
(c) We do not obtain a gemological report for every gemstone sold. When we do get gemological reports from internationally accepted gemological laboratories, such reports are described in the listing. Reports from American gemological laboratories describe any improvement or treatment to the gemstone. Reports from European gemological laboratories describe any improvement or treatment only if we request that they do so, but they do confirm when no improvement or treatment has been made. Because of differences in approach and technology, laboratories may not agree on whether a gemstone has been treated, the amount of treatment, or whether that treatment is permanent. The gemological laboratories only report on the improvements or treatments known to them at the date they make the report.
(d) For jewelry, estimates are based on the information in any gemological report. If no report is available, assume that the gemstones may have been treated or enhanced.

WATCHES AND CLOCKS:
(a) Almost all clocks and watches are repaired in their lifetime and may include parts that are not original. We do not give a warranty that any individual component part of any watch is authentic. Watchbands described as "associated" are not part of the original watch and may not be authentic. Clocks may be sold without pendulums, weights, or keys.
(b) As collectors' watches often have very fine and complex mechanisms, you are responsible for any general service, change of battery, or further repair work that may be necessary. We do not give a warranty that any watch is in good working order. Certificates are not available unless described in the listing.

WITHDRAWAL: The gallery reserves the right, in its sole discretion, at any time before bidding commences to withdraw any item.

IDENTIFICATION: All bidders may be required to provide a government-issued identification confirming the bidder's name and principal address of residence or business. In addition, bidders may also be required to provide an additional residential or business address and telephone number, and other credit-related information.

COMPLETION OF SALE: Subject to fulfillment of all the conditions set forth in these Conditions of Sale, when a lot sells, the contract between the consignor and the purchaser is concluded, and the purchaser will immediately pay the total purchase price, including any taxes due. Title in a purchased lot will not pass until we have received payment in full of the total purchase price in cleared funds. Unless exempted by law, the purchaser will be required to pay applicable New York or any applicable local sales tax and any applicable compensating use tax of another state.

PAYMENT: Collective Hudson, LLC accepts personal and business checks from New York residents, official bank checks from our approved bidders up to a maximum sum of $5,000.00, and cash (US currency not to exceed $10,000 in a single or multiple related payments). All purchases of Jewelry, Watches, Silver, Artworks, Rugs and Carpets, and for purchases cumulatively totaling over $5,000.00, must be made by wire transfer. The purchaser's obligation to pay immediately the full purchase price is absolute and unconditional and is not subject to any defenses, setoffs, or counterclaims of any kind whatsoever. The gallery is not obligated to release a lot to the purchaser until payment has been processed and irrevocably cleared. The purchaser agrees to pay a handling charge of $100.00 for any check dishonored by the drawee and for any legal fees incurred by the gallery to collect for failure to pay or dishonored checks. NOTE: A 3.1% surcharge will be added for payments made by PayPal or credit card.

REMOVAL: Property purchased from our gallery will not be released to the purchaser until the full payment of the total purchase price (including all applicable sales taxes) has been made. In addition to other remedies available to us by law, we reserve the right to impose from the date of sale a late charge of 1.5% per month of the total purchase price if payment is not made in accordance with these conditions. Please note that we reserve the right to refuse to accept payment from a source other than the buyer of record.
The purchaser must remove all property from our premises at their expense promptly. If the property is not picked up within 10 days of the sale, a charge for storage and handling of $20 per lot per day will be imposed. The gallery also reserves the right to send the property to a public warehouse for the account and at the risk and expense of the purchaser, to be released only after payment in full of all removal, storage, handling, insurance, and any other costs incurred, together with payment of all other amounts due to us. It is the purchaser's sole responsibility to arrange to collect or ship the property and to identify and obtain any necessary export or import permit for the lot. Collective Hudson, LLC, and the consignor make no representations or warranties as to whether any lot is or is not subject to export or import restrictions or embargoes.

ABANDONMENT OF LOTS: Any property purchased from our gallery that is not removed within 60 days of the sale will be considered abandoned. The purchaser forfeits all rights to the property, and the gallery may, at its sole discretion, resell the items, donate them to charity, or dispose of them in any manner it sees fit. No refunds or credits will be issued for abandoned lots. The purchaser remains liable for any unpaid balances and for any storage, handling, and other fees incurred up to the point of abandonment.

FRAMES: The frames provided with artwork are offered as a courtesy and are not considered part of the sale. Any damages or imperfections in the frames do not constitute a reason for complaint, refund, or return. The gallery is not responsible for the condition of the frames, and buyers should evaluate the frames independently if they are of concern.

KEYWORDS: Keywords included in listings, item titles, metadata, or descriptions are provided solely for search optimization and indexing purposes. They are not intended to be part of the formal or legal description of any item. These keywords are used to improve discoverability in online search results and may reference related styles, artists, movements, makers, materials, or eras. The presence of a keyword does not constitute a guarantee, attribution, or authentication and should not be relied upon in place of the detailed description or accompanying photographs. Bidders are responsible for conducting their own research and due diligence. Any questions or requests for clarification regarding terminology or references in keywords should be made prior to bidding.

PHOTOGRAPHS: All images are provided as visual references to assist in evaluating the item. Any sense of scale shown (including silhouette comparisons or room views) is approximate and intended as a courtesy only. These visuals should not be relied upon as definitive indicators of size. Bidders must always refer to the listed measurements for accurate dimensions.
From time to time, AI-generated or digitally enhanced images may be used for promotional purposes, particularly as main listing images. In all such cases, we ensure detailed and accurate photographs of the actual item are included.
Please note that color representation may vary between screens due to differences in device settings such as brightness, contrast, and calibration. These variations, or differences between perceived and actual scale, do not constitute valid grounds for return or dispute.

REMEDIES: If the purchaser fails to fulfill or comply with any of the conditions herein, the purchaser shall be in default and, in addition to all legal remedies available to the gallery and the consignor by law, including, without limitation, the right to hold the purchaser liable for the total purchase price, including all fees, charges, and expenses more fully set forth herein, Collective Hudson, LLC, at its option, may: a) cancel the sale of that or any other lot or lots sold to the defaulting purchaser and retain all payments made by the purchaser as liquidated damages; b) resell the purchased property, whether at public auction or by private sale, for the account of the purchaser, in which case the purchaser shall be liable to Collective Hudson, LLC for all its costs and damages, including the commissions for both sales; c) remove the property to a public warehouse for the account and at the risk and expense of the purchaser; d) charge interest at such a rate as we shall reasonably select, or e) effect any combination thereof. In any case, the purchaser will be liable for any deficiency and any and all costs, handling charges, late charges, expenses of both sales, our commissions on both sales at our regular rates, legal fees and expenses, collection fees, and incidental damages. Payment will not be deemed to have been made in full until we have collected good funds. In the event that the purchaser fails to pay any or all of the total purchase price for any lot and we nonetheless elect to pay the consignor any portion of the sale proceeds, the purchaser acknowledges that Collective Hudson, LLC shall have all the rights of the consignor to pursue the purchaser for any amounts paid to the consignor, whether at law, in equity, or under these conditions of sale. In addition, the defaulting purchaser will be deemed to have granted and assigned to Collective Hudson, LLC a continuing security interest of first priority in any property or money of or owing to such purchaser in our possession, custody, or control, in each case whether at the time of the sale, the default, or if acquired at any time thereafter, and we may retain and apply such property or money as collateral security for the obligations due to us. We shall have all the rights accorded a secured party under the New York Uniform Commercial Code. The purchaser hereby agrees that we may file financing statements under the New York Uniform Commercial Code without his/her signature.

LIMITATION OF LIABILITY: In no event will our liability to a purchaser with respect to an item of property exceed the purchase price actually paid by such purchaser for such item.

NEW YORK LAW; JURISDICTION: These Conditions of Sale, as well as bidders', purchasers', and our respective rights and obligations hereunder, shall be governed by and construed and enforced in accordance with the laws of the State of New York. By bidding, whether in person or by agent, order bid, telephone, online, or other means, all bidders, including the purchaser, shall be deemed to have consented to the exclusive jurisdiction of the state courts located in Ulster County or federal courts sitting in Albany, State of New York.`;

export const CH_PROFILE = {
  address_line1: '34 Post Street',
  city: 'Kingston',
  state: 'NY',
  zip: '12401',
  location: 'Kingston, NY',
  phone: '(845) 514-2218',
  contact_email: CH_EMAIL,
  pickup_available: true,
  pickup_details: 'By appointment, Wednesday to Sunday, 11 AM to 4 PM, once payment has cleared. Photo ID required',
  seller_ships: false,
  shippers: [
    { name: 'The Packengers (worldwide)', phone: '', email: 'hellonyc@thepackengers.com' },
    { name: 'The Country Postman (UPS Store 7744)', phone: '845-677-1076', email: 'info@countrypostman.com' },
    { name: 'UPS Store, Kingston NY', phone: '845-336-4877', email: 'store4541@theupsstore.com' },
    { name: 'Gravity Boxes', phone: '', email: 'auctions@gravityboxes.com' },
    { name: 'Meticulous Movers', phone: '845-256-7047', email: 'meticulousmovers@live.com' },
    { name: 'White Glove, Andrew Prial', phone: '518-424-2174', email: '' },
  ],
  shipping_info: 'We release your items, at your written direction, to the shipper of your choice. Items must be collected within 10 days of the sale; after that, storage is $20 per lot per day.',
  terms_and_conditions: TERMS,
  payment_instructions: PAYMENT,
  invoice_prefix: 'CH',
  default_due_days: 3,
  bid_increment_tiers: CH_BID_STEPS,
};

// Fills in the profile once. Name, logo and anything else the gallery already set stay as they are,
// except the fields above, which come from LiveAuctioneers as asked.
export async function applyCollectiveHudsonSetup(s) {
  if (await s.getMeta(CH_SETUP_KEY)) return false;
  const [p] = await s.filter('SellerProfile', { user_email: CH_EMAIL });
  if (!p) return false;
  const patch = { ...CH_PROFILE };
  if (!p.website) patch.website = 'https://www.collectivehudson.com';
  if (!p.display_name) patch.display_name = 'Collective Hudson';
  await s.update('SellerProfile', p.id, patch);
  await s.setMeta(CH_SETUP_KEY, new Date().toISOString());
  return true;
}
