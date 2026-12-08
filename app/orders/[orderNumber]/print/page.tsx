import type { ReactNode } from "react";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { OrderModel } from "@/lib/models/order";
import { toOrderView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import type { OrderView } from "@/lib/types";
import { PrintButton } from "../../_components/print-button";
import { FitToHeight } from "../../_components/fit-to-height";

// Two identical copies (customer + showroom) on one A4 portrait sheet. Each copy
// fills exactly one A5 half (210 × 148 mm) whatever the amount of content, so
// cutting along the line gives two A5 forms. The sheet is sized in mm on screen
// as well, so the preview matches the printout.
const PAGE_STYLE = `
@page { size: A4 portrait; margin: 0; }
@media print { html, body { height: auto !important; min-height: 0 !important; } }
`;

const SHOWROOM_ADDRESS = "183, Saifee Nagar Main Rd, Saifee Nagar, Indore, Madhya Pradesh 452014";
const GSTIN = "23ATEPR3243D1Z2";
const CONTACT_LANDLINE = "0731-4218352";
const CONTACT_MOBILE = "+91 96445 15253";
const MAX_PRINT_PHOTOS = 2;

const cell = "border border-zinc-300 px-[1.5mm] py-[1mm]";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[7.5pt] font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="font-medium">{children}</p>
    </div>
  );
}

function OrderFormSheet({ order, copyLabel }: { order: OrderView; copyLabel: string }) {
  const advance = order.advancePayment;

  return (
    <FitToHeight className="min-h-0 flex-1 rounded-[1mm] border border-zinc-800">
      <div className="flex flex-1 flex-col px-[4mm] py-[3mm] text-[10pt] leading-snug">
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
            <p className="mt-[1mm] text-[9pt] text-zinc-600">Order Form · {order.city}</p>
            <p className="text-[15pt] font-bold leading-none">SG-{order.orderNumber}</p>
          </div>
        </header>

        <section className="grid grid-cols-4 gap-x-[4mm] gap-y-[1.5mm] border-b border-zinc-300 py-[2mm]">
          <Field label="Customer" className="col-span-2">
            {order.customer.name}
          </Field>
          <Field label="Phone">{order.customer.phone}</Field>
          <Field label="Order date">{formatDate(order.createdAt)}</Field>
          <Field label="Address" className="col-span-3">
            {order.customer.address}
          </Field>
          <Field label="Delivery date">
            <span className="font-bold">{formatDate(order.deliveryDate)}</span>
          </Field>
          {order.rateStatus && (
            <Field label="Gold rate (with GST)">
              {order.rateStatus}
              {order.rateValue ? ` · ₹${order.rateValue}/g (${order.ratePurity})` : ""}
            </Field>
          )}
          {order.labDetails && <Field label="Lab">{order.labDetails}</Field>}
          {advance && (
            <Field label="Advance received" className="col-span-2">
              {[
                advance.cashAmount != null ? `₹${advance.cashAmount} cash` : null,
                advance.upiAmount != null ? `₹${advance.upiAmount} UPI` : null,
                advance.goldGrams != null ? `${advance.goldGrams} g gold` : null,
              ]
                .filter(Boolean)
                .join(" + ")}{" "}
              on {formatDate(advance.date)}
            </Field>
          )}
        </section>

        <table className="mt-[2mm] w-full border-collapse text-left text-[9.5pt]">
          <thead>
            <tr className="bg-zinc-100 text-[7.5pt] uppercase tracking-wide text-zinc-600">
              <th className={`${cell} w-[6mm]`}>#</th>
              <th className={cell}>Item</th>
              <th className={cell}>Metal</th>
              <th className={cell}>Wt (g)</th>
              <th className={cell}>Size</th>
              <th className={cell}>Labour</th>
              <th className={cell}>Design details</th>
              <th className={`${cell} w-[64mm]`}>Photos</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={index} className="align-top">
                <td className={cell}>{index + 1}</td>
                <td className={`${cell} font-medium`}>{item.itemType}</td>
                <td className={cell}>
                  {item.metal} {item.purity}
                </td>
                <td className={cell}>{item.weightGrams}</td>
                <td className={cell}>{item.size ? `${item.size}${item.sizeUnit ? ` ${item.sizeUnit}` : ""}` : "—"}</td>
                <td className={cell}>
                  {item.labourType
                    ? item.labourType === "Percentage"
                      ? `${item.labourValue}%`
                      : `₹${item.labourValue}`
                    : "—"}
                </td>
                <td className={cell}>{item.designDetails || "—"}</td>
                <td className={cell}>
                  {item.photoUrls.length > 0 ? (
                    // At most 2 photos, side by side, so each item stays one photo-row tall.
                    <div className="flex gap-[1mm]">
                      {item.photoUrls.slice(0, MAX_PRINT_PHOTOS).map((url, photoIndex) => (
                        <Image
                          key={photoIndex}
                          src={url}
                          alt={item.itemType}
                          width={320}
                          height={320}
                          loading="eager"
                          className="h-[30mm] w-[30mm] shrink-0 rounded-[0.5mm] object-cover"
                        />
                      ))}
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="mt-auto flex items-end justify-between gap-[10mm] pt-[3mm]">
          <div className="w-[55mm] text-center">
            <div className="flex h-[11mm] items-end justify-center border-b border-zinc-800">
              {order.signatureUrl && (
                // Inline data: URL from the signature pad — nothing for next/image to optimize.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={order.signatureUrl} alt="Customer signature" className="max-h-full w-auto object-contain" />
              )}
            </div>
            <p className="mt-[0.5mm] text-[8pt] text-zinc-600">Customer signature</p>
          </div>
          <div className="w-[55mm] text-center">
            <div className="h-[11mm] border-b border-zinc-800" />
            <p className="mt-[0.5mm] text-[8pt] text-zinc-600">For Saifee Gold</p>
          </div>
        </footer>
      </div>
    </FitToHeight>
  );
}

export default async function OrderPrintPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  const session = await getSession();
  if (session?.role === "artisan") {
    redirect(`/orders/${orderNumber}/docket`);
  }

  await connectDB();
  const doc = await OrderModel.findOne({ orderNumber: Number(orderNumber) }).lean();
  if (!doc) {
    notFound();
  }
  const order = toOrderView(doc);

  return (
    <>
      <style>{PAGE_STYLE}</style>
      <main className="flex-1 bg-zinc-100 px-4 pt-6 pb-24 sm:pb-8 print:bg-white print:p-0 dark:bg-zinc-900">
        <div className="mx-auto mb-4 w-[210mm] max-w-full print:hidden">
          <PrintButton />
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <div className="mx-auto w-[210mm] overflow-hidden bg-white text-black shadow-md [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:shadow-none">
            {/* Each half is exactly A5. The 6 mm inset keeps the border clear of the printer's unprintable edge. */}
            <div className="flex h-[148mm] flex-col p-[6mm]">
              <OrderFormSheet order={order} copyLabel="Customer Copy" />
            </div>
            <div className="relative flex h-[148mm] flex-col border-t border-dashed border-zinc-400 p-[6mm]">
              <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-[2mm] text-[7pt] leading-none text-zinc-400">
                ✂ Cut here
              </span>
              <OrderFormSheet order={order} copyLabel="Showroom Copy" />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
