import type { ReactNode } from "react";
import Image from "next/image";
import { PrintCopyButtons } from "./print-copy-buttons";
import { ShareCopyButton } from "./share-copy-button";
import { FitToHeight } from "./fit-to-height";

// The printed order form and repair form share one letterhead and one sheet
// layout: two identical copies (customer + showroom) on one A4 portrait sheet.
// Each copy fills exactly one A5 half (210 × 148 mm) whatever the amount of
// content, so cutting along the line gives two A5 forms. The sheet is sized in
// mm on screen as well, so the preview matches the printout.
// Printing one copy (see PrintCopyButtons) hides the other half; that copy then
// prints on the top half of the A4 sheet.
const PAGE_STYLE = `
@page { size: A4 portrait; margin: 0; }
@media print {
  html, body { height: auto !important; min-height: 0 !important; }
  html[data-print-copies="customer"] [data-copy="showroom"],
  html[data-print-copies="showroom"] [data-copy="customer"],
  html[data-print-copies="showroom"] [data-cut-label] { display: none !important; }
  html[data-print-copies="showroom"] [data-copy="showroom"] { border-top-color: transparent !important; }
}
`;

const SHOWROOM_ADDRESS = "183, Saifee Nagar Main Rd, Saifee Nagar, Indore, Madhya Pradesh 452014";
const GSTIN = "23ATEPR3243D1Z2";
const CONTACT_LANDLINE = "0731-4218352";
const CONTACT_MOBILE = "+91 96445 15253";
const MAX_PRINT_PHOTOS = 2;
// The terms printed at the foot of the shop's paper order sheet. Repairs have
// no gold rate, so they leave out the first one.
const PICKUP_TERMS = [
  "This store is not responsible for articles leftover 15 days.",
  "No articles can be picked-up without this receipt.",
];
export const ORDER_TERMS = ["85% Payment advance to fix the Gold Rate.", ...PICKUP_TERMS];
export const REPAIR_TERMS = PICKUP_TERMS;

export const cell = "border border-zinc-300 px-[1.5mm] py-[1mm]";

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[7.5pt] font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="font-medium">{children}</p>
    </div>
  );
}

// One copy of the form, bordered. Shrinks its content only if it's too tall for its half.
export function PrintCopy({ children }: { children: ReactNode }) {
  return (
    <FitToHeight className="min-h-0 flex-1 rounded-[1mm] border border-zinc-800">
      <div className="flex flex-1 flex-col px-[4mm] py-[3mm] text-[10pt] leading-snug">{children}</div>
    </FitToHeight>
  );
}

export function PrintHeader({ copyLabel, title, number }: { copyLabel: string; title: string; number: string }) {
  return (
    <header className="flex items-start justify-between gap-[4mm] border-b border-zinc-800 pb-[2mm]">
      <div>
        <Image
          src="/logo.png"
          alt="Saifee Gold — Jewellery Destination"
          width={935}
          height={267}
          loading="eager"
          className="h-[13mm] w-auto"
        />
        <p className="mt-[1mm] text-[8pt] text-zinc-600">{SHOWROOM_ADDRESS}</p>
        <p className="text-[8pt] text-zinc-600">
          Contact us: Landline {CONTACT_LANDLINE} · Mobile {CONTACT_MOBILE}
        </p>
        <p className="text-[8pt] font-semibold">GSTIN: {GSTIN}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="inline-block rounded-full border border-zinc-800 px-[2.5mm] py-[0.5mm] text-[8pt] font-bold uppercase tracking-wider">
          {copyLabel}
        </p>
        <p className="mt-[1mm] text-[9pt] text-zinc-600">{title}</p>
        <p className="text-[15pt] font-bold leading-none">{number}</p>
      </div>
    </header>
  );
}

// At most 2 photos, side by side, so each item stays one photo-row tall.
// `uncropped` (estimates) shows each whole picture at that height, so no figures are cut off.
export function PrintPhotos({ urls, alt, uncropped = false }: { urls: string[]; alt: string; uncropped?: boolean }) {
  if (urls.length === 0) return <>—</>;

  return (
    <div className="flex gap-[1mm]">
      {urls.slice(0, MAX_PRINT_PHOTOS).map((url, photoIndex) => (
        <Image
          key={photoIndex}
          src={url}
          alt={alt}
          width={uncropped ? 640 : 320}
          height={uncropped ? 640 : 320}
          loading="eager"
          className={
            uncropped
              ? "h-[30mm] w-auto max-w-[80mm] shrink-0 rounded-[0.5mm] object-contain"
              : "h-[30mm] w-[30mm] shrink-0 rounded-[0.5mm] object-cover"
          }
        />
      ))}
    </div>
  );
}

// An item's estimate, on its own row under the item's row (nothing if it has none).
// colSpan is the number of table columns after "#".
export function PrintEstimateRow({ urls, alt, colSpan }: { urls: string[]; alt: string; colSpan: number }) {
  if (urls.length === 0) return null;

  return (
    <tr className="align-top">
      <td className={cell} />
      <td className={cell} colSpan={colSpan}>
        <div className="flex items-start gap-[2mm]">
          <span className="text-[7.5pt] font-semibold uppercase tracking-wide text-zinc-500">Estimate</span>
          <PrintPhotos urls={urls} alt={alt} uncropped />
        </div>
      </td>
    </tr>
  );
}

// signatureUrl is the customer's drawn signature, when the form has one.
// terms is ORDER_TERMS or REPAIR_TERMS.
export function PrintFooter({ signatureUrl, terms }: { signatureUrl?: string; terms: string[] }) {
  return (
    <footer className="mt-auto pt-[3mm]">
      <div className="flex items-end justify-between gap-[10mm]">
        <div className="w-[55mm] text-center">
          <div className="flex h-[11mm] items-end justify-center border-b border-zinc-800">
            {signatureUrl && (
              // Inline data: URL from the signature pad — nothing for next/image to optimize.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signatureUrl} alt="Customer signature" className="max-h-full w-auto object-contain" />
            )}
          </div>
          <p className="mt-[0.5mm] text-[8pt] text-zinc-600">Customer signature</p>
        </div>
        <div className="w-[55mm] text-center">
          <div className="h-[11mm] border-b border-zinc-800" />
          <p className="mt-[0.5mm] text-[8pt] text-zinc-600">For Saifee Gold</p>
        </div>
      </div>
      <div className="mt-[2mm] flex gap-[1.5mm] text-[7.5pt] leading-tight text-zinc-700">
        <span className="font-semibold">Note:</span>
        <ol>
          {terms.map((term, index) => (
            <li key={index}>
              {index + 1}) {term}
            </li>
          ))}
        </ol>
      </div>
    </footer>
  );
}

const CUSTOMER_COPY_ID = "customer-copy";

// The A4 sheet: the Customer copy on top, the Showroom copy below the cut line.
// `share` is what goes with the customer copy when it's shared as an image.
export function PrintSheet({
  renderCopy,
  share,
}: {
  renderCopy: (copyLabel: string) => ReactNode;
  share: { fileName: string; title: string; phone: string };
}) {
  return (
    <>
      <style>{PAGE_STYLE}</style>
      <main className="flex-1 bg-zinc-100 px-4 pt-6 pb-24 sm:pb-8 print:bg-white print:p-0 dark:bg-zinc-900">
        <div className="mx-auto mb-4 flex w-[210mm] max-w-full flex-wrap gap-3 print:hidden">
          <PrintCopyButtons />
          <ShareCopyButton targetId={CUSTOMER_COPY_ID} {...share} />
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <div className="mx-auto w-[210mm] overflow-hidden bg-white text-black shadow-md [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:shadow-none">
            {/* Each half is exactly A5. The 6 mm inset keeps the border clear of the printer's unprintable edge. */}
            <div id={CUSTOMER_COPY_ID} data-copy="customer" className="flex h-[148mm] flex-col p-[6mm]">
              {renderCopy("Customer Copy")}
            </div>
            <div
              data-copy="showroom"
              className="relative flex h-[148mm] flex-col border-t border-dashed border-zinc-400 p-[6mm]"
            >
              <span
                data-cut-label
                className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-[2mm] text-[7pt] leading-none text-zinc-400"
              >
                ✂ Cut here
              </span>
              {renderCopy("Showroom Copy")}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
