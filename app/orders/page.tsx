import { connectDB } from "@/lib/db";
import { OrderModel, ORDER_LIST_PROJECTION } from "@/lib/models/order";
import { StaffModel } from "@/lib/models/staff";
import { toOrderView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { canManage, hasRole, staffWithRole } from "@/lib/roles";
import { SectionTabs } from "@/app/_components/section-tabs";
import { OrdersView } from "./_components/orders-view";
import { ArtisanOrdersView } from "./_components/artisan-orders-view";

export default async function OrdersPage() {
  const session = await getSession();

  await connectDB();

  if (session && !canManage(session)) {
    // Artisans only see orders currently or previously assigned to them —
    // not the general Pending pool or other artisans' work.
    const docs = await OrderModel.find({ assignedArtisan: session.staffId })
      .select(ORDER_LIST_PROJECTION)
      .sort({ createdAt: -1 })
      .lean();
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
        <SectionTabs active="orders" />
        <ArtisanOrdersView orders={docs.map(toOrderView)} />
      </main>
    );
  }

  const [docs, artisanDocs] = await Promise.all([
    OrderModel.find().select(ORDER_LIST_PROJECTION).sort({ createdAt: -1 }).lean(),
    StaffModel.find(staffWithRole("artisan")).select("name username").sort({ name: 1 }).lean(),
  ]);
  const artisans = artisanDocs.map((a) => ({ id: String(a._id), name: a.name }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <SectionTabs active="orders" />
      <OrdersView orders={docs.map(toOrderView)} artisans={artisans} isAdmin={hasRole(session, "admin")} />
    </main>
  );
}
