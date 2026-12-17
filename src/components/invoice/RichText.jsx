import React from "react";
import { safeHtml } from "@/lib/safeHtml";

// Seller text that may hold simple HTML (payment instructions)
export default function RichText({ text, className = "" }) {
  if (!text) return null;
  return <div className={`ev-rich ${className}`} dangerouslySetInnerHTML={{ __html: safeHtml(text) }} />;
}
