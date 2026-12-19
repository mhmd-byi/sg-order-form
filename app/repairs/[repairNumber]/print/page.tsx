import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import type { RepairView } from "@/lib/types";
import {
  Field,
  PrintCopy,
  PrintFooter,
  PrintHeader,
  PrintPhotos,
  PrintSheet,
  cell,
  formatDate,
} from "@/app/orders/_components/print-form-parts";

function RepairFormSheet({ repair, copyLabel }: { repair: RepairView; copyLabel: string }) {
  const advance = repair.advancePayment;

  return (
    <PrintCopy>
      <PrintHeader copyLabel={copyLabel} title={`Repair Form · ${repair.city}`} number={`RP-${repair.repairNumber}`} />

      <section className="grid grid-cols-4 gap-x-[4mm] gap-y-[1.5mm] border-b border-zinc-300 py-[2mm]">
        <Field label="Customer" className="col-span-2">
          {repair.customer.name}
        </Field>
        <Field label="Phone">{repair.customer.phone}</Field>
        <Field label="Repair date">{formatDate(repair.createdAt)}</Field>
        <Field label="Address" className="col-span-3">
          {repair.customer.address || "—"}
        </Field>
        <Field label="Delivery date">
          <span className="font-bold">{formatDate(repair.deliveryDate)}</span>
        </Field>
        {repair.labDetails && <Field label="Lab">{repair.labDetails}</Field>}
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
            <th className={cell}>Item</th>
            <th className={cell}>Metal</th>
            <th className={cell}>Wt (g)</th>
            <th className={cell}>Repair details</th>
            <th className={`${cell} w-[64mm]`}>Photos</th>
          </tr>
        </thead>
        <tbody>
          <tr className="align-top">
            <td className={`${cell} font-medium`}>{repair.itemType}</td>
            <td className={cell}>{repair.metal}</td>
            <td className={cell}>{repair.weightGrams ?? "—"}</td>
            <td className={cell}>{repair.repairDetails}</td>
            <td className={cell}>
              <PrintPhotos urls={repair.photoUrls} alt={repair.itemType} />
            </td>
          </tr>
        </tbody>
      </table>

      <PrintFooter signatureUrl={repair.signatureUrl} />
    </PrintCopy>
  );
}

export default async function RepairPrintPage({
  params,
}: {
  params: Promise<{ repairNumber: string }>;
}) {
  const { repairNumber } = await params;

  const session = await getSession();
  if (session?.role === "artisan" || session?.role === "handler") {
    redirect(`/repairs/${repairNumber}/docket`);
  }

  await connectDB();
  const doc = await RepairModel.findOne({ repairNumber: Number(repairNumber) }).lean();
  if (!doc) {
    notFound();
  }
  const repair = toRepairView(doc);

  return <PrintSheet renderCopy={(copyLabel) => <RepairFormSheet repair={repair} copyLabel={copyLabel} />} />;
}
