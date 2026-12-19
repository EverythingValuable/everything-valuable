// Cover photo studio: gives the first photo the same look on every item, a clean cut-out on white with a soft
// studio shadow (the shadow is LotStudio's, see src/lib/studioShadow.js). The seller sees before and after and
// chooses; the original photo is kept so it can be put back.
import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { finishCutout, STUDIO } from "@/lib/studioShadow";

const SOON = true;
const onSite = (url) => typeof url === "string" && url.startsWith("/api/files/");

function load(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("Couldn't open that photo."));
    im.src = src;
  });
}

// Does the picture have a see-through background already (a cut-out PNG)?
function hasTransparency(im) {
  const w = 64, h = Math.max(1, Math.round((64 * im.naturalHeight) / im.naturalWidth));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(im, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  let clear = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 16) clear++;
  return clear > (w * h) / 20;
}

export default function CoverStudio({ cover, original, onUse, onRestore }) {
  const [kind, setKind] = useState(null); // "cutout" | "photo" | null (not on the site, or not checked yet)
  const [preview, setPreview] = useState(null); // { url, canvas }
  const [shadow, setShadow] = useState(false); // off unless the seller asks for it
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setKind(null); setPreview(null); setError("");
    if (!onSite(cover)) return;
    load(cover).then((im) => { if (live) setKind(hasTransparency(im) ? "cutout" : "photo"); }).catch(() => {});
    return () => { live = false; };
  }, [cover]);

  if (!cover) return null;

  // Not switched on yet: the panel tells sellers it's coming. Set SOON to false to turn the studio on.
  if (SOON) {
    return (
      <div className="mt-4 rounded-[10px] border border-[#e5e5e5] bg-[#fafaf9] p-4">
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-semibold">Cover photo cutout <span className="rounded-full bg-[#e7e5e4] px-2 py-0.5 text-[11px] font-medium text-[#404040]">Coming soon</span></p>
        <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">The background of your cover photo will be removed automatically and the item centred on a clean, plain background, so every item on the site matches.</p>
      </div>
    );
  }

  const make = async (withShadow = shadow) => {
    setBusy("make"); setError("");
    try {
      let src = cover;
      if (kind === "photo") {
        // Ask the site to remove the background, then draw the shadow here
        const res = await fetch(`/api/cutout/${cover.split("/").pop()}`, { credentials: "include" });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The automatic cutout didn't work for this photo.");
        src = URL.createObjectURL(await res.blob());
      }
      const canvas = finishCutout(await load(src), { side: 1400, finish: withShadow ? STUDIO : null });
      setPreview({ url: canvas.toDataURL("image/jpeg", 0.9), canvas });
    } catch (e) { setError(e.message); }
    setBusy("");
  };

  const use = async () => {
    setBusy("use"); setError("");
    try {
      const blob = await new Promise((r) => preview.canvas.toBlob(r, "image/jpeg", 0.9));
      const file = new File([blob], "cover-studio.jpg", { type: "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onUse(file_url);
      setPreview(null);
    } catch (e) { setError(e.message); }
    setBusy("");
  };

  const btn = "inline-flex h-9 items-center rounded-lg px-3 text-[13px] font-medium disabled:opacity-50";
  return (
    <div className="mt-4 rounded-[10px] border border-[#e5e5e5] bg-[#fafaf9] p-4">
      <p className="m-0 text-sm font-semibold">Cover photo studio</p>
      <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">
        Put the cover photo on a clean, plain background, centred, so your items match every other item on the site. Only the cover changes.
      </p>

      {!onSite(cover) && <p className="m-0 mt-3 text-[13px] text-[#6b6b6b]">This cover photo is linked from another site, so it can't be edited here. Upload the photo to use the studio.</p>}
      {original && !preview && (
        <p className="m-0 mt-3 text-[13px]">The studio version is in use. <button type="button" className="underline underline-offset-2" onClick={onRestore}>Put the original photo back</button></p>
      )}

      {onSite(cover) && !original && !preview && kind && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className={`${btn} bg-[#171717] text-white hover:bg-black`} disabled={!!busy} onClick={() => make()}>
            {busy === "make" ? "Working…" : kind === "cutout" ? "Make the studio version" : "Cut out the background"}
          </button>
          <span className="text-[13px] text-[#6b6b6b]">{kind === "cutout" ? "This photo already has a clear background." : "The background is removed automatically."}</span>
        </div>
      )}

      {preview && (
        <div className="mt-4">
          <div className="grid max-w-xl grid-cols-2 gap-3">
            <figure className="m-0"><div className="aspect-square bg-[#f0efed]"><img src={cover} alt="" className="h-full w-full object-contain" /></div><figcaption className="mt-1 text-xs text-[#6b6b6b]">Now</figcaption></figure>
            <figure className="m-0"><div className="aspect-square bg-[#f4f3f1]"><img src={preview.url} alt="" className="h-full w-full object-contain mix-blend-multiply" /></div><figcaption className="mt-1 text-xs text-[#6b6b6b]">Studio version, as it will look on the site</figcaption></figure>
          </div>
          <label className="mt-3 flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={shadow} disabled={!!busy} onChange={(e) => { setShadow(e.target.checked); make(e.target.checked); }} />
            Add a soft shadow under the item
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={`${btn} bg-[#171717] text-white hover:bg-black`} disabled={!!busy} onClick={use}>{busy === "use" ? "Saving…" : "Use the studio version"}</button>
            <button type="button" className={`${btn} border border-[#d4d4d4] bg-white`} disabled={!!busy} onClick={() => setPreview(null)}>Keep the original</button>
          </div>
        </div>
      )}
      {error && <p className="m-0 mt-3 text-[13px] text-red-700">{error}{kind === "photo" ? " You can also upload a cut-out with a clear background (a PNG) and use that." : ""}</p>}
    </div>
  );
}
