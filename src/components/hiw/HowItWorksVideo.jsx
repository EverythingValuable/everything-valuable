import React from "react";

// The one-minute buyer walkthrough, served from the site itself (public/media).
export const VIDEO_SRC = "/media/how-it-works-v4.mp4";
export const VIDEO_POSTER = "/media/how-it-works-v4-poster.jpg";

export default function HowItWorksVideo({ autoPlay = false, className = "" }) {
  return (
    <video
      className={`w-full aspect-video rounded-2xl bg-neutral-100 ${className}`}
      src={VIDEO_SRC}
      poster={VIDEO_POSTER}
      controls
      playsInline
      preload="metadata"
      autoPlay={autoPlay}
    >
      Your browser can't play this video. <a href={VIDEO_SRC}>Download it</a>.
    </video>
  );
}
