"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Image as ImageIcon } from "lucide-react";
import { JOB_KINDS, type JobKind } from "@/lib/job-kind";

// `orderNumber` is the order's number, or the repair's when kind is "repair".
export function OrderPhotosButton({
  orderNumber,
  urls,
  kind = "order",
}: {
  orderNumber: number;
  urls: string[];
  kind?: JobKind;
}) {
  const { prefix, label } = JOB_KINDS[kind];
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (urls.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View photos of ${label.toLowerCase()} ${prefix}${orderNumber}`}
        className="flex shrink-0 items-center gap-0.5 rounded-md p-1.5 text-brand hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        <ImageIcon className="h-5 w-5" />
        {urls.length > 1 && <span className="text-xs font-medium">{urls.length}</span>}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 overflow-y-auto bg-black/90"
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="fixed right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-zinc-900 hover:bg-white"
          >
            Close
          </button>
          <div className="flex min-h-full flex-col items-center justify-center gap-4 px-4 py-16">
            {urls.map((url, index) => (
              // Screen-sized, optimized copy rather than the full original upload.
              <Image
                key={index}
                src={url}
                alt={`${label} ${prefix}${orderNumber} photo ${index + 1}`}
                width={1200}
                height={1200}
                sizes="100vw"
                className="h-auto max-h-[80vh] w-auto max-w-full rounded-md object-contain"
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
