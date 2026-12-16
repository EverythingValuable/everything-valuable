import React, { useState } from "react";
import { thumb } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function ProductGallery({ images = [] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  if (!images.length) {
    return (
      <div className="aspect-square bg-[#f3f3f1] rounded-xl flex items-center justify-center">
        <span className="font-serif text-6xl text-muted-foreground/20">EV</span>
      </div>
    );
  }

  const navigate = (dir) => {
    setActiveIndex((prev) => (prev + dir + images.length) % images.length);
  };

  return (
    <>
      <div className="space-y-3">
        {/* Main image */}
        <div className="relative aspect-square max-h-[70vh] w-full overflow-hidden rounded-xl bg-[#f3f3f1] group">
          <AnimatePresence mode="wait">
            <motion.img
              key={activeIndex}
              src={images[activeIndex]}
              alt="Product"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="w-full h-full object-contain p-4 md:p-8 mix-blend-multiply cursor-zoom-in"
              draggable="false"
              onContextMenu={e => e.preventDefault()}
            />
          </AnimatePresence>
          {/* Transparent overlay to block right-click / drag saving */}
          <div
            className="absolute inset-0 z-10"
            onContextMenu={e => e.preventDefault()}
            draggable="false"
            onClick={() => setFullscreen(true)}
            style={{ cursor: "zoom-in" }}
          />

          {images.length > 1 && (
            <>
              <button
                onClick={() => navigate(-1)}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => navigate(1)}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <button
            onClick={() => setFullscreen(true)}
            className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Thumbnails */}
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {images.map((img, i) => (
              <button
                key={i}
                onClick={() => setActiveIndex(i)}
                aria-label={`Photo ${i + 1}`}
                className={`flex-shrink-0 w-16 h-16 md:w-20 md:h-20 rounded-lg overflow-hidden bg-[#f3f3f1] border-2 transition-colors ${
                  i === activeIndex ? "border-neutral-900" : "border-transparent hover:border-neutral-300"
                }`}
              >
                <img src={thumb(img, 200)} alt="" loading="lazy" className="w-full h-full object-contain p-1 mix-blend-multiply" draggable="false" onContextMenu={e => e.preventDefault()} />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Fullscreen overlay */}
      <AnimatePresence>
        {fullscreen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-foreground/95 flex items-center justify-center"
            onClick={() => setFullscreen(false)}
          >
            <button className="absolute top-6 right-6 w-10 h-10 rounded-full bg-background/10 flex items-center justify-center text-background hover:bg-background/20">
              <X className="w-5 h-5" />
            </button>
            <div className="relative" onClick={e => e.stopPropagation()}>
              <img
                src={images[activeIndex]}
                alt="Full size"
                className="max-w-[90vw] max-h-[90vh] object-contain"
                draggable="false"
                onContextMenu={e => e.preventDefault()}
              />
              <div className="absolute inset-0" onContextMenu={e => e.preventDefault()} draggable="false" />
            </div>
            {images.length > 1 && (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); navigate(-1); }}
                  className="absolute left-6 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-background/10 flex items-center justify-center text-background hover:bg-background/20"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); navigate(1); }}
                  className="absolute right-6 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-background/10 flex items-center justify-center text-background hover:bg-background/20"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}