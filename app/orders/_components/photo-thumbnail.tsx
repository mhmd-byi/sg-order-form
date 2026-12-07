"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

export function PhotoThumbnail({
  src,
  alt,
  size,
  className,
}: {
  src: string;
  alt: string;
  size: number;
  className: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="shrink-0 cursor-zoom-in">
        <Image src={src} alt={alt} width={size} height={size} className={className} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/80 p-4"
        >
          {/* Screen-sized, optimized copy rather than the full original upload. */}
          <Image
            src={src}
            alt={alt}
            width={1200}
            height={1200}
            sizes="100vw"
            className="h-auto max-h-full w-auto max-w-full rounded-md object-contain"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-zinc-900 hover:bg-white"
          >
            Close
          </button>
        </div>
      )}
    </>
  );
}
