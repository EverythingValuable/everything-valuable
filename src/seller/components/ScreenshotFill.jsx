import React, { useEffect, useRef, useState } from "react";
import { ScanText, X } from "lucide-react";
import { ev } from "@/api/evClient";
import { cn } from "@/lib/utils";
import { Card } from "../ui";

// Screenshots get shrunk in the browser before upload: plenty for the AI to read, much smaller to send.
const MAX_SIDE = 1800;
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file isn't an image.")); };
    img.src = url;
  });
}

// "Fill from a screenshot" on the single-item form. onFill gets { fields, sort } from the server.
export default function ScreenshotFill({ onFill }) {
  const [preview, setPreview] = useState(null);
  const [state, setState] = useState("idle"); // idle | reading | done | error
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const busy = useRef(false);

  const read = async (file) => {
    if (!file || busy.current) return;
    if (!file.type.startsWith("image/")) { setState("error"); setError("Drop a screenshot image (PNG or JPEG)."); return; }
    busy.current = true; setState("reading"); setError("");
    try {
      const image = await shrink(file);
      setPreview(image);
      const r = await ev.request("POST", "/import/screenshot", { image });
      onFill(r);
      setState("done");
    } catch (e) {
      setState("error");
      setError(e?.response?.data?.error || e?.data?.error || e?.message || "Couldn't read that screenshot.");
    }
    busy.current = false;
  };

  // Cmd+V / Ctrl+V anywhere on the page pastes a screenshot here, unless you're typing in a field
  useEffect(() => {
    if (!open) return undefined;
    const onPaste = (e) => {
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
      if (file) { e.preventDefault(); read(file); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  if (!open) return null;

  return (
    <Card className="p-5">
      <div className="flex items-start gap-4">
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files?.[0]); }}
          className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-[10px] border border-dashed px-4 py-4 focus-within:ring-2 focus-within:ring-[#171717]",
            state === "reading" ? "border-[#171717] bg-[#fafaf9]" : "border-[#d4d4d4] hover:border-[#a3a3a3]")}>
          {preview
            ? <img src={preview} alt="Your screenshot" className="h-16 w-24 shrink-0 rounded-md border border-[#e7e5e4] object-cover object-top" />
            : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f5f5f4]"><ScanText className="h-5 w-5 text-[#525252]" aria-hidden="true" /></span>}
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-[#171717]">
              {state === "reading" ? "Reading your screenshot…" : state === "done" ? "Filled from your screenshot" : "Fill from a screenshot"}
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-[#6b6b6b]">
              {state === "done"
                ? "Fields it filled are outlined in amber. Check them before you publish. Drop another to try again."
                : state === "error"
                  ? <span className="text-[#8a4207]">{error}</span>
                  : "Drop, paste (⌘V) or choose a screenshot of this item from your inventory system. It fills the title, description, measurements, inventory number and, if they're labeled, the reserve and starting bid. The screenshot isn't saved."}
            </span>
          </span>
          <input type="file" accept="image/*" className="sr-only" disabled={state === "reading"} onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <button type="button" onClick={() => setOpen(false)} aria-label="Hide screenshot fill" className="mt-1 rounded-md p-1 text-[#a3a3a3] hover:bg-[#f5f5f4] hover:text-[#171717]"><X className="h-4 w-4" /></button>
      </div>
    </Card>
  );
}
