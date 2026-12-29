// Generated from base44/entities/*.jsonc: default values per entity
export const DEFAULTS = {
 "AdminLog": {},
 "Artist": {
  "active": true
 },
 "Bid": {
  "status": "active"
 },
 "BuyerProfile": {
  "country": "United States",
  "profile_complete": false
 },
 "CategoryFollow": {},
 "Consignor": {
  "status": "active",
  "contract_mailed": false
 },
 "Dispute": {
  "status": "open",
  "priority": "medium"
 },
 "Invoice": {
  "status": "draft"
 },
 "InvoiceTemplate": {},
 "Item": {
  "ownership_type": "owned",
  "status": "draft",
  "anti_snipe_window_minutes": 10,
  "phase_2_duration_hours": 72,
  "phase_1_color": "gray",
  "phase_2_color": "red",
  "phase_3_color": "green",
  "highest_bid": 0,
  "bid_count": 0,
  "watcher_count": 0,
  "view_count": 0,
  "make_it_mine_active": false
 },
 "ItemHotspot": {},
 "Message": {
  "read": false
 },
 "PriceAlert": {
  "status": "active"
 },
 "RealEstateAgent": {
  "active_listings_count": 0,
  "closed_transactions": 0,
  "review_count": 0,
  "featured": false,
  "active": true
 },
 "RealEstateListing": {
  "status": "draft",
  "country": "United States",
  "highest_bid": 0,
  "bid_count": 0,
  "make_it_mine_active": false,
  "view_count": 0,
  "watcher_count": 0
 },
 "SellerApplication": {
  "payout_information_status": "not_provided",
  "identity_verification_status": "not_submitted",
  "application_status": "pending"
 },
 "SellerInquiry": {
  "status": "new"
 },
 "SellerProfile": {
  "verified": false,
  "onboarding_complete": false,
  "shipping_preferences": "worldwide",
  "return_policy": "no_returns",
  "default_first_bids_hours": 72,
  "default_prisometer_hours": 48,
  "default_below_reserve_percent": 10,
  "bid_increment_tiers": [
   {
    "min": 0,
    "max": 999.99,
    "increment": 50
   },
   {
    "min": 1000,
    "max": 4999.99,
    "increment": 100
   },
   {
    "min": 5000,
    "max": 999999999,
    "increment": 250
   }
  ],
  "listing_studio_theme": "minimal",
  "listing_studio_dark_mode": false
 },
 "SupportTicket": {
  "status": "open",
  "priority": "medium"
 },
 "TermsAgreement": {},
 "LotUpdate": {},
 "User": {
  "role": "buyer",
  "seller_status": "not_applied",
  "account_status": "active"
 },
 "WatchlistItem": {}
};
export const ENTITY_NAMES = Object.keys(DEFAULTS);
