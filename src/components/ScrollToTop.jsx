import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const TITLES = [
  ["/", ""], ["/browse", "Browse"], ["/dealers", "Dealers"], ["/how-it-works", "How it works"], ["/pricing", "Pricing and fees"],
  ["/about", "About"], ["/terms", "Buying rules"], ["/privacy", "Privacy"], ["/buyer", "My account"],
  ["/seller/profile", "Storefront"], ["/seller", "Seller workspace"], ["/sell", "Sell with us"], ["/admin", "Admin"], ["/login", "Sign in"], ["/invoice", "Invoice"],
];

export default function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    // The tab title follows the page. Lot pages set their own once the lot loads.
    const hit = TITLES.find(([start]) => (start === "/" ? pathname === "/" : pathname.startsWith(start)));
    if (!pathname.startsWith("/item/")) document.title = hit && hit[1] ? `${hit[1]} · Everything Valuable` : "Everything Valuable";
  }, [pathname]);
  return null;
}