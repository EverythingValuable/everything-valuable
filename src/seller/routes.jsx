import React from "react";
import { Navigate, Route, useLocation, useParams } from "react-router-dom";
import SellerShell from "./Shell";
import Today from "./pages/Today";
import Inventory from "./pages/Inventory";
import Results from "./pages/Results";
import AddItems from "./pages/AddItems";
import ItemEditor from "./pages/ItemEditor";
import SaleImport from "./pages/SaleImport";
import Consignment from "./pages/Consignment";
import Messages from "./pages/Messages";
import Analytics from "./pages/Analytics";
import Account from "./pages/Account";
import InvoiceEditor from "./pages/InvoiceEditor";

// Old dashboard links (/seller?view=…) land on the matching new screen
const VIEWS = {
  listings: "/seller/inventory", draft: "/seller/inventory?status=draft", first_bids: "/seller/inventory?status=first_bids",
  prisometer: "/seller/inventory?status=prisometer", buy_now: "/seller/inventory?status=buy_now", sold: "/seller/results",
  unsold: "/seller/results", pending_review: "/seller/results", invoices: "/seller/results", messages: "/seller/messages",
  analytics: "/seller/analytics", settings: "/seller/account", profile: "/seller/account", consignors: "/seller/consignment",
};
function Home() {
  const view = new URLSearchParams(useLocation().search).get("view");
  return VIEWS[view] ? <Navigate to={VIEWS[view]} replace /> : <Today />;
}
function StudioRedirect() {
  const edit = new URLSearchParams(useLocation().search).get("edit");
  return <Navigate to={edit ? `/seller/item/${edit}` : "/seller/item/new"} replace />;
}
function KeyedEditor() {
  const { id } = useParams();
  return <ItemEditor key={id || "new"} />;
}

export const sellerRoutes = (
  <>
    <Route path="/seller" element={<SellerShell />}>
      <Route index element={<Home />} />
      <Route path="inventory" element={<Inventory />} />
      <Route path="results" element={<Results />} />
      <Route path="add" element={<AddItems />} />
      <Route path="item/new" element={<KeyedEditor />} />
      <Route path="item/:id" element={<KeyedEditor />} />
      <Route path="import" element={<SaleImport />} />
      <Route path="consignment" element={<Consignment />} />
      <Route path="messages" element={<Messages />} />
      <Route path="analytics" element={<Analytics />} />
      <Route path="account" element={<Account />} />
      <Route path="invoice/:id" element={<InvoiceEditor />} />
    </Route>
    <Route path="/seller/studio" element={<StudioRedirect />} />
    <Route path="/seller/settings" element={<Navigate to="/seller/account" replace />} />
    <Route path="/seller/bulk-upload" element={<Navigate to="/seller/import?from=sheet" replace />} />
    <Route path="/seller/consignor/:id" element={<Navigate to="/seller/consignment" replace />} />
  </>
);
