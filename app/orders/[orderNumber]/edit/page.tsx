import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { OrderModel } from "@/lib/models/order";
import { toOrderView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { hasRole } from "@/lib/roles";
import { OrderForm } from "../../new/new-order-form";

export default async function EditOrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  const session = await getSession();
  if (!hasRole(session, "admin")) {
    redirect(`/orders/${orderNumber}`);
  }

  await connectDB();
  const doc = await OrderModel.findOne({ orderNumber: Number(orderNumber) }).select("+items.estimateUrls").lean();
  if (!doc) {
    notFound();
  }
  const order = toOrderView(doc);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <h1 className="mb-6 text-xl font-semibold">Edit Order SG-{order.orderNumber}</h1>
      <OrderForm order={order} />
    </main>
  );
}
