import React, { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search, Heart, User, Menu, X, ChevronDown, ChevronRight, Bookmark, Trophy, MessageCircle, LayoutDashboard, LogOut, ShieldCheck, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { MAIN_CATEGORIES, SUBCATEGORIES } from "@/lib/categoryConfig";

export default function Navbar() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const isPersonalProperty =
    location.pathname === "/" ||
    location.pathname.startsWith("/browse") ||
    location.pathname.startsWith("/item");

  const homeLink = "/";

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me(),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const { data: sellerProfile } = useQuery({
    queryKey: ["seller-profile-nav", user?.email],
    queryFn: () => base44.entities.SellerProfile.filter({ user_email: user?.email }),
    select: (d) => d[0],
    enabled: !!user?.email,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/browse?search=${encodeURIComponent(searchQuery)}`);
      setSearchQuery("");
    }
  };

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("ev-dark-mode") === "true" || document.documentElement.classList.contains("dark");
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("ev-dark-mode", "true");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("ev-dark-mode", "false");
    }
  }, [darkMode]);

  const isSeller = user?.role === "seller" || user?.role === "admin" || user?.role === "super_admin";
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  // The old portal landing page (dark, transparent header) is gone; the home page is the marketplace.
  const isLanding = false;

  const headerClass = isLanding
    ? "absolute top-0 left-0 right-0 z-50 bg-transparent"
    : "sticky top-0 z-50 border-b border-neutral-200 bg-white";

  const navLinkClass = (active = false) =>
    `whitespace-nowrap text-[15px] transition-colors ${active ? "text-neutral-900 underline underline-offset-[6px] decoration-1" : "text-neutral-700 hover:text-neutral-900"}`;

  const iconLinkClass = isLanding
    ? "p-2 rounded-full hover:bg-white/10 transition-colors hidden md:flex items-center text-white/80 hover:text-white"
    : "p-2 rounded-full hover:bg-muted transition-colors hidden md:flex items-center text-muted-foreground hover:text-foreground";

  return (
    <header className={headerClass}>
      {/* A test account (Admin › Settings › Test accounts) sees test lots, on a fast clock, with pretend cards */}
      {user?.is_test && (
        <div className="bg-amber-100 px-4 py-1 text-center text-xs font-medium text-amber-900">
          Test account: you see test items, an hour passes in a minute, and cards are pretend (ending 0002 declines).
        </div>
      )}
      {/* Main nav bar */}
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-4 md:h-[72px] md:px-10">
        <div className="flex items-center gap-8">
          {/* Mobile hamburger */}
          <button
            className="md:hidden p-1"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            {mobileOpen
              ? <X className={`w-5 h-5 ${isLanding ? "text-white" : ""}`} />
              : <Menu className={`w-5 h-5 ${isLanding ? "text-white" : ""}`} />
            }
          </button>

          {/* Logo */}
          <Link to={homeLink} className="flex items-center gap-2 shrink-0">
            <img
              src={isLanding ? "/media/site/0c824150a_LOGOEV.png" : "/media/site/3a2676053_LOGOEV.png"}
              alt="Everything Valuable Logo"
              className="h-8 md:h-10 w-auto"
            />
          </Link>

        </div>

        {/* Search: the biggest thing in the header, as on the sites auction people already use */}
        <form onSubmit={handleSearch} role="search" className="mx-6 hidden h-11 max-w-3xl flex-1 items-center gap-3 border border-neutral-300 px-4 focus-within:border-neutral-900 md:flex">
          <input
            type="search"
            placeholder="Search items, makers and artists"
            aria-label="Search items"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-full flex-1 bg-transparent text-[15px] text-foreground placeholder:text-neutral-500 outline-none"
          />
          <button type="submit" aria-label="Search" className="text-neutral-500 hover:text-neutral-900"><Search className="h-4 w-4" /></button>
        </form>

        {/* Right side actions */}
        <div className="flex items-center gap-2 md:gap-3">

          <Link to="/buyer" className={iconLinkClass} aria-label="Watchlist">
            <Heart className="w-4 h-4" />
          </Link>

          {/* Sell With Us */}
          <Link to={isSeller ? "/seller" : "/sell"} className="hidden md:inline-flex">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-full border-neutral-900 px-4 text-[13px] font-medium text-neutral-900 hover:bg-neutral-900 hover:text-white"
            >
              {isSeller ? "Seller Dashboard" : "Sell with us"}
            </Button>
          </Link>

          {/* Sign In button — unauthenticated only */}
          {!user && (
            <button
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
              className="hidden h-9 items-center justify-center rounded-full bg-neutral-900 px-5 text-[13px] font-medium text-white hover:bg-black md:inline-flex"
            >
              Sign in
            </button>
          )}

          {/* Profile dropdown */}
          <div className="relative" ref={profileRef}>
            {user && (
              <button
                onClick={() => setProfileOpen((p) => !p)}
                className={`p-2 rounded-full transition-colors flex items-center gap-1 ${
                  isLanding ? "hover:bg-white/10 text-white/80 hover:text-white" : "hover:bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                <User className="w-4 h-4" />
              </button>
            )}
            {!user && (
              <button
                onClick={() => setProfileOpen((p) => !p)}
                className="p-2 rounded-full hover:bg-muted transition-colors md:hidden"
              >
                <User className={`w-4 h-4 ${isLanding ? "text-white" : "text-muted-foreground"}`} />
              </button>
            )}

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.15 }}
                  className="absolute top-full right-0 mt-2 w-52 bg-card border border-border rounded-xl shadow-xl py-2 z-50"
                >
                  {user ? (
                    <>
                      <div className="px-4 py-3 border-b border-border">
                        <p className="text-sm font-medium truncate">{user.full_name || "My Account"}</p>
                        <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                      </div>
                      <div className="py-1">
                        <DropLink to="/buyer?view=won" icon={Trophy} label="Won" onClick={() => setProfileOpen(false)} />
                        <DropLink to="/buyer?view=bids" icon={LayoutDashboard} label="My bids" onClick={() => setProfileOpen(false)} />
                        <DropLink to="/buyer?view=saved" icon={Bookmark} label="Saved" onClick={() => setProfileOpen(false)} />
                        <DropLink to="/buyer?view=messages" icon={MessageCircle} label="Messages" onClick={() => setProfileOpen(false)} />
                        <DropLink to="/buyer?view=account" icon={User} label="Account" onClick={() => setProfileOpen(false)} />
                      </div>
                      {isSeller && (
                        <>
                          <div className="border-t border-border my-1" />
                          <div className="py-1">
                            <DropLink to="/seller" icon={LayoutDashboard} label="Seller Dashboard" onClick={() => setProfileOpen(false)} highlight />
                          </div>
                        </>
                      )}
                      {isAdmin && (
                        <>
                          <div className="border-t border-border my-1" />
                          <div className="py-1">
                            <DropLink to="/admin" icon={ShieldCheck} label="Admin Dashboard" onClick={() => setProfileOpen(false)} highlight />
                          </div>
                        </>
                      )}
                      <div className="border-t border-border my-1" />
                      <button
                        onClick={() => setDarkMode((d) => !d)}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        {darkMode ? "Light Mode" : "Dark Mode"}
                      </button>
                      <div className="border-t border-border my-1" />
                      <button
                        onClick={() => { base44.auth.logout(); setProfileOpen(false); }}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <div className="p-3 space-y-2">
                      <button
                        onClick={() => { base44.auth.redirectToLogin(window.location.href); setProfileOpen(false); }}
                        className="w-full h-9 bg-foreground text-background rounded-lg text-sm font-semibold hover:bg-foreground/80 transition-colors"
                      >
                        Sign In
                      </button>
                      <button
                        onClick={() => { base44.auth.redirectToLogin(window.location.href); setProfileOpen(false); }}
                        className="w-full h-9 border border-border text-foreground rounded-lg text-sm font-semibold hover:bg-muted transition-colors"
                      >
                        Create Account
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Menu row */}
      <nav className="mx-auto hidden max-w-[1600px] items-center gap-7 px-10 pb-3 md:flex" aria-label="Main">
        <Link to="/browse" className={navLinkClass(location.pathname.startsWith("/browse") && !location.search.includes("status="))}>All items</Link>
        <Link to="/browse?status=first_bids" className={navLinkClass(location.search.includes("status=first_bids"))}>1stBid$ Preview</Link>
        <Link to="/browse?status=buy_now" className={navLinkClass(location.search.includes("status=buy_now"))}>Make It Mine</Link>
        <Link to="/browse?status=prisometer" className={navLinkClass(location.search.includes("status=prisometer"))}>PRI$OMETER</Link>
        <Link to="/dealers" className={navLinkClass(location.pathname === "/dealers")}>Dealers</Link>
        <Link to="/how-it-works" className={navLinkClass(location.pathname === "/how-it-works")}>How it works</Link>
        <Link to="/pricing" className={navLinkClass(location.pathname === "/pricing")}>Pricing and fees</Link>
      </nav>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className={`md:hidden overflow-hidden border-t ${isLanding ? "border-white/20 bg-black/80 backdrop-blur-md" : "border-border bg-background"}`}
          >
            <nav className="px-6 py-4 space-y-1">
              {/* Mobile search */}
              <form onSubmit={(e) => { handleSearch(e); setMobileOpen(false); }} className="flex items-center gap-2 bg-muted border border-border rounded-lg px-3 h-10 mb-3 focus-within:ring-1 focus-within:ring-primary">
                <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Search Everything Valuable…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                />
              </form>
              <Link to="/browse" className={`block py-3 text-sm font-semibold border-b ${isLanding ? "border-white/15 text-white" : "border-border/50"}`} onClick={() => setMobileOpen(false)}>Browse</Link>
              <Link to="/browse?status=prisometer" className={`block py-3 text-sm font-semibold border-b ${isLanding ? "border-white/15 text-white" : "border-border/50 text-primary"}`} onClick={() => setMobileOpen(false)}>Live Now</Link>
              <Link to="/dealers" className={`block py-3 text-sm font-semibold border-b ${isLanding ? "border-white/15 text-white" : "border-border/50"}`} onClick={() => setMobileOpen(false)}>Dealers</Link>
              <div className={`pt-3 border-t space-y-2 ${isLanding ? "border-white/15" : "border-border/50"}`}>
                <Link to="/how-it-works" className={`block py-2 text-sm ${isLanding ? "text-white/70" : "text-muted-foreground"}`} onClick={() => setMobileOpen(false)}>How it works</Link>
                <Link to="/pricing" className={`block py-2 text-sm ${isLanding ? "text-white/70" : "text-muted-foreground"}`} onClick={() => setMobileOpen(false)}>Pricing and fees</Link>
                <Link to={isSeller ? "/seller" : "/sell"} className={`block py-2 text-sm font-semibold ${isLanding ? "text-primary" : "text-primary"}`} onClick={() => setMobileOpen(false)}>
                  {isSeller ? "Seller Dashboard" : "Sell with us"}
                </Link>
                <Link to="/buyer?view=saved" className={`block py-2 text-sm ${isLanding ? "text-white/70" : "text-muted-foreground"}`} onClick={() => setMobileOpen(false)}>Saved</Link>
                <Link to="/buyer?view=won" className={`block py-2 text-sm ${isLanding ? "text-white/70" : "text-muted-foreground"}`} onClick={() => setMobileOpen(false)}>Won</Link>
                {isSeller && <Link to="/seller" className="block py-2 text-sm font-semibold text-primary" onClick={() => setMobileOpen(false)}>Seller Dashboard</Link>}
                {isAdmin && <Link to="/admin" className="block py-2 text-sm font-semibold text-purple-700" onClick={() => setMobileOpen(false)}>Admin Dashboard</Link>}
                {!user && (
                  <button
                    onClick={() => { base44.auth.redirectToLogin(window.location.href); setMobileOpen(false); }}
                    className="w-full mt-2 h-10 bg-primary text-white text-sm font-bold"
                  >
                    Sign in
                  </button>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function DropLink({ to, icon: Icon, label, onClick, highlight }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted ${
        highlight ? "text-primary font-medium" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <Icon className="w-4 h-4" />
      {label}
    </Link>
  );
}