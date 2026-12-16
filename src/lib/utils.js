import { clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs))
} 


export const isIframe = window.self !== window.top;

// Smaller copy of a photo for cards and thumbnails. LiveAuctioneers photos are resized by their server;
// other photos are returned unchanged.
export function thumb(url, width = 600) {
  if (!url || typeof url !== "string") return url;
  if (url.includes("p1.liveauctioneers.com")) {
    return /[?&]width=\d+/.test(url) ? url.replace(/([?&]width=)\d+/, `$1${width}`) : `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }
  return url;
}
