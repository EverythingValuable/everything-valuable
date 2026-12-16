import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import HeroSection from "../components/home/HeroSection";
import DiscoverGrid from "../components/home/DiscoverGrid";
import OurApproach from "../components/home/OurApproach";
import HowItWorksPreview from "../components/home/HowItWorksPreview";
import RecentlyViewed from "../components/home/RecentlyViewed";
import PrisometerExplainer from "../components/home/PrisometerExplainer";
import SellersSection from "../components/home/SellersSection";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";

export default function Home() {
  const navigate = useNavigate();


  return (
    <div>
      {/* Banner and lots share one soft gray canvas so the white cards stand out */}
      <div className="bg-[#f5f5f4]">
        <HeroSection />
        <DiscoverGrid />
      </div>

      <RecentlyViewed />

      {/* Our Approach */}
      <OurApproach />

      {/* Prisometer Explainer */}
      <PrisometerExplainer />

      {/* Sellers Section */}
      <SellersSection />
    </div>
  );
}
