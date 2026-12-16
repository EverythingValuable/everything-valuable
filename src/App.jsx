import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';

import AppLayout from './components/layout/AppLayout';
import Home from './pages/Home';
import Browse from './pages/Browse';
import ProductDetail from './pages/ProductDetail';
import SellerDashboard from './pages/SellerDashboard';
import BuyerDashboard from './pages/BuyerDashboard';
import HowItWorks from './pages/HowItWorks';
import Pricing from './pages/Pricing';
import About from './pages/About';
import SellerOnboarding from './pages/SellerOnboarding';
import ListingStudio from './pages/ListingStudio';
import SellWithUs from './pages/SellWithUs';
import SellerSettings from './pages/SellerSettings';
import SellerPublicProfile from './pages/SellerPublicProfile';
import BulkUpload from './pages/BulkUpload';
import AdminDashboardNew from './pages/AdminDashboardNew';
import AdminHealth from './pages/AdminPages/AdminHealth';
import AdminSellers from './pages/AdminPages/AdminSellers';
import AdminUsers from './pages/AdminPages/AdminUsers';
import AdminListings from './pages/AdminPages/AdminListings';
import AdminTransactions from './pages/AdminPages/AdminTransactions';
import AdminInvoices from './pages/AdminPages/AdminInvoices';
import AdminFees from './pages/AdminPages/AdminFees';
import AdminRevenue from './pages/AdminPages/AdminRevenue';
import AdminPayouts from './pages/AdminPages/AdminPayouts';
import AdminDisputes from './pages/AdminPages/AdminDisputes';
import AdminSupport from './pages/AdminPages/AdminSupport';
import AdminRisk from './pages/AdminPages/AdminRisk';
import AdminActivity from './pages/AdminPages/AdminActivity';
import AdminSettings from './pages/AdminPages/AdminSettings';
import AdminRoles from './pages/AdminPages/AdminRoles';
import ConsignorDetail from './pages/ConsignorDetail';
import SellerAccess from './pages/SellerAccess';
import Dealers from './pages/Dealers';
import ItemsNearMe from './pages/ItemsNearMe';
import Login from './pages/Login';
import Setup from './pages/Setup';
import ImportCatalog from './pages/ImportCatalog';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <img src="https://media.base44.com/images/public/69beac1c3231aaeb891946d5/3a2676053_LOGOEV.png" alt="Everything Valuable Logo" className="h-12 w-auto mx-auto" />
          <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin mx-auto"></div>
        </div>
      </div>
    );
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    }
    // auth_required and other errors: allow browsing — bidding will gate itself
  }

  return (
    <Routes>
      {/* Seller workspace — no shared Navbar/Footer */}
      <Route path="/seller" element={<SellerDashboard />} />
      <Route path="/seller/onboarding" element={<SellerOnboarding />} />
      <Route path="/seller/studio" element={<ListingStudio />} />
      <Route path="/seller/settings" element={<SellerSettings />} />
      <Route path="/seller/profile" element={<SellerPublicProfile />} />
      <Route path="/seller/bulk-upload" element={<BulkUpload />} />
      <Route path="/seller/import" element={<ImportCatalog />} />
      <Route path="/login" element={<Login />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/seller/consignor/:id" element={<ConsignorDetail />} />

      {/* Admin workspace */}
      <Route path="/admin" element={<AdminDashboardNew />} />
      <Route path="/admin/health" element={<AdminHealth />} />
      <Route path="/admin/sellers" element={<AdminSellers />} />
      <Route path="/admin/users" element={<AdminUsers />} />
      <Route path="/admin/listings" element={<AdminListings />} />
      <Route path="/admin/transactions" element={<AdminTransactions />} />
      <Route path="/admin/invoices" element={<AdminInvoices />} />
      <Route path="/admin/fees" element={<AdminFees />} />
      <Route path="/admin/revenue" element={<AdminRevenue />} />
      <Route path="/admin/payouts" element={<AdminPayouts />} />
      <Route path="/admin/disputes" element={<AdminDisputes />} />
      <Route path="/admin/support" element={<AdminSupport />} />
      <Route path="/admin/risk" element={<AdminRisk />} />
      <Route path="/admin/activity" element={<AdminActivity />} />
      <Route path="/admin/settings" element={<AdminSettings />} />
      <Route path="/admin/roles" element={<AdminRoles />} />

      {/* Public site — with shared Navbar/Footer */}
      <Route element={<AppLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/personal-property" element={<Navigate to="/" replace />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/item/:id" element={<ProductDetail />} />
        <Route path="/buyer" element={<BuyerDashboard />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/about" element={<About />} />
        <Route path="/sell" element={<SellWithUs />} />
        {/* Real estate is parked for now: its pages are kept in the code but not reachable.
            To bring it back, restore these routes and the nav links in Navbar.jsx.
        <Route path="/real-property" element={<RealEstateHome />} />
        <Route path="/real-property/browse" element={<RealEstateBrowse />} />
        <Route path="/real-property/agents" element={<RealEstateAgents />} />
        <Route path="/real-property/listing/:id" element={<RealEstateDetail />} />
        <Route path="/hotspot-manager" element={<HotspotManager />} />
        <Route path="/prisometer-licensing" element={<PrisometerLicensing />} />
        */}
        <Route path="/real-property/*" element={<Navigate to="/" replace />} />
        <Route path="/hotspot-manager" element={<Navigate to="/" replace />} />
        <Route path="/prisometer-licensing" element={<Navigate to="/" replace />} />
        <Route path="/seller-access" element={<SellerAccess />} />
        <Route path="/dealers" element={<Dealers />} />
        <Route path="/items-near-me" element={<ItemsNearMe />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster position="bottom-center" />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App