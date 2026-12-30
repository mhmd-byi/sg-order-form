import { Fragment } from "react";
import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { canManage } from "@/lib/roles";
import type { RepairView } from "@/lib/types";
import {
  Field,
  PrintCopy,
  PrintEstimateRow,
  PrintFooter,
  PrintHeader,
  PrintPhotos,
  PrintSheet,
  REPAIR_TERMS,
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
            ₹{advance.amount} on {formatDate(advance.date)}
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
            <th className={cell}>Repair details</th>
            <th className={`${cell} w-[64mm]`}>Photos</th>
          </tr>
        </thead>
        <tbody>
          {repair.items.map((item, index) => (
            <Fragment key={index}>
              <tr className="align-top">
                <td className={cell}>{index + 1}</td>
                <td className={`${cell} font-medium`}>{item.itemType}</td>
                <td className={cell}>{item.metal}</td>
                <td className={cell}>{item.weightGrams ?? "—"}</td>
                <td className={cell}>{item.repairDetails}</td>
                <td className={cell}>
                  <PrintPhotos urls={item.photoUrls} alt={item.itemType} />
                </td>
              </tr>
              <PrintEstimateRow urls={item.estimateUrls} alt={`${item.itemType} estimate`} colSpan={5} />
            </Fragment>
          ))}
        </tbody>
      </table>

      <PrintFooter signatureUrl={repair.signatureUrl} terms={REPAIR_TERMS} />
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
  if (!canManage(session)) {
    redirect(`/repairs/${repairNumber}/docket`);
  }

  await connectDB();
  const doc = await RepairModel.findOne({ repairNumber: Number(repairNumber) }).select("+items.estimateUrls").lean();
  if (!doc) {
    notFound();
  }
  const repair = toRepairView(doc);

  return (
    <PrintSheet
      renderCopy={(copyLabel) => <RepairFormSheet repair={repair} copyLabel={copyLabel} />}
      share={{
        fileName: `RP-${repair.repairNumber}-customer-copy.png`,
        title: `Saifee Gold · Repair RP-${repair.repairNumber} · Customer copy`,
        phone: repair.customer.phone,
      }}
    />
  );
}
