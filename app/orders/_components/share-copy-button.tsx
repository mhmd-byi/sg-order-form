"use client";

import { useState } from "react";
import { toast } from "sonner";

// Turns a 10-digit Indian mobile (with or without +91 / leading 0) into the
// digits-only form wa.me wants. Anything else is passed through as typed.
function toWhatsAppNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Shares the customer copy of a printed form as an image, e.g. to the
 * customer on WhatsApp. On phones (and Chrome/Edge on Windows) this opens the
 * system share sheet; where files can't be shared, the image is downloaded and
 * the customer's WhatsApp chat opened to attach it.
 */
export function ShareCopyButton({
  targetId,
  fileName,
  title,
  phone,
}: {
  // id of the element holding the customer copy.
  targetId: string;
  fileName: string;
  // Sent with the image as its caption.
  title: string;
  phone: string;
}) {
  // Kept after the first tap, so a second tap shares straight away.
  const [file, setFile] = useState<File | null>(null);
  const [preparing, setPreparing] = useState(false);

  async function handleClick() {
    let shareFile = file;
    if (!shareFile) {
      const node = document.getElementById(targetId);
      if (!node) return;
      setPreparing(true);
      try {
        // Loaded only when someone shares.
        const { domToBlob } = await import("modern-screenshot");
        const blob = await domToBlob(node, { scale: 2, backgroundColor: "#ffffff", type: "image/png" });
        shareFile = new File([blob], fileName, { type: "image/png" });
        setFile(shareFile);
      } catch {
        toast.error("Couldn't prepare the customer copy");
        return;
      } finally {
        setPreparing(false);
      }
    }

    if (navigator.canShare?.({ files: [shareFile] })) {
      try {
        await navigator.share({ files: [shareFile], title, text: title });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return; // share sheet closed
        // The browser only allows sharing right after a tap; preparing the image
        // can take longer than that on a slow phone. The image is kept, so the
        // next tap shares immediately.
        if (error instanceof DOMException && error.name === "NotAllowedError") {
          toast("Customer copy is ready, tap Share again");
          return;
        }
        toast.error("Couldn't share the customer copy");
      }
      return;
    }

    downloadFile(shareFile);
    window.open(
      `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(title)}`,
      "_blank",
      "noopener,noreferrer",
    );
    toast.success("Image downloaded, attach it in the WhatsApp chat");
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={preparing}
      className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-60 print:hidden dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-900"
    >
      {preparing ? "Preparing…" : "Share customer copy"}
    </button>
  );
}
