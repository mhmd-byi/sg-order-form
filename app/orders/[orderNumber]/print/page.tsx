import { Fragment } from "react";
import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { OrderModel } from "@/lib/models/order";
import { toOrderView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { canManage } from "@/lib/roles";
import type { OrderView } from "@/lib/types";
import {
  Field,
  PrintCopy,
  PrintEstimateRow,
  PrintFooter,
  PrintHeader,
  PrintPhotos,
  PrintSheet,
  ORDER_TERMS,
  cell,
  formatDate,
} from "../../_components/print-form-parts";

function OrderFormSheet({ order, copyLabel }: { order: OrderView; copyLabel: string }) {
  const advance = order.advancePayment;

  return (
    <PrintCopy>
      <PrintHeader copyLabel={copyLabel} title={`Order Form · ${order.city}`} number={`SG-${order.orderNumber}`} />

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
            <Fragment key={index}>
              <tr className="align-top">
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
                  <PrintPhotos urls={item.photoUrls} alt={item.itemType} />
                </td>
              </tr>
              <PrintEstimateRow urls={item.estimateUrls} alt={`${item.itemType} estimate`} colSpan={7} />
            </Fragment>
          ))}
        </tbody>
      </table>

      <PrintFooter signatureUrl={order.signatureUrl} terms={ORDER_TERMS} />
    </PrintCopy>
  );
}

export default async function OrderPrintPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  const session = await getSession();
  if (!canManage(session)) {
    redirect(`/orders/${orderNumber}/docket`);
  }

  await connectDB();
  const doc = await OrderModel.findOne({ orderNumber: Number(orderNumber) }).select("+items.estimateUrls").lean();
  if (!doc) {
    notFound();
  }
  const order = toOrderView(doc);

  return (
    <PrintSheet
      renderCopy={(copyLabel) => <OrderFormSheet order={order} copyLabel={copyLabel} />}
      share={{
        fileName: `SG-${order.orderNumber}-customer-copy.png`,
        title: `Saifee Gold · Order SG-${order.orderNumber} · Customer copy`,
        phone: order.customer.phone,
      }}
    />
  );
}
