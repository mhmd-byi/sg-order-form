import { connectDB } from "@/lib/db";
import { RepairModel, REPAIR_LIST_PROJECTION } from "@/lib/models/repair";
import { StaffModel } from "@/lib/models/staff";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { canManage, canSeeOrders, hasRole, staffWithRole } from "@/lib/roles";
import { SectionTabs } from "@/app/_components/section-tabs";
import { RepairsView } from "./_components/repairs-view";
import { AssignedRepairsView } from "./_components/assigned-repairs-view";

export default async function RepairsPage() {
  const session = await getSession();

  await connectDB();

  if (session && !canManage(session)) {
    // Handlers and artisans only see repairs currently or previously assigned
    // to them — not the general Pending pool or anyone else's work.
    const docs = await RepairModel.find({
      $or: [
        ...(hasRole(session, "handler") ? [{ assignedHandler: session.staffId }] : []),
        ...(hasRole(session, "artisan") ? [{ assignedArtisan: session.staffId }] : []),
      ],
    })
      .select(REPAIR_LIST_PROJECTION)
      .sort({ createdAt: -1 })
      .lean();
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
        <SectionTabs active="repairs" hideOrders={!canSeeOrders(session)} />
        <AssignedRepairsView repairs={docs.map(toRepairView)} staffId={session.staffId} />
      </main>
    );
  }

  const [docs, handlerDocs, artisanDocs] = await Promise.all([
    RepairModel.find().select(REPAIR_LIST_PROJECTION).sort({ createdAt: -1 }).lean(),
    StaffModel.find(staffWithRole("handler")).select("name").sort({ name: 1 }).lean(),
    StaffModel.find(staffWithRole("artisan")).select("name").sort({ name: 1 }).lean(),
  ]);
  const handlers = handlerDocs.map((h) => ({ id: String(h._id), name: h.name }));
  const artisans = artisanDocs.map((a) => ({ id: String(a._id), name: a.name }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <SectionTabs active="repairs" />
      <RepairsView
        repairs={docs.map(toRepairView)}
        handlers={handlers}
        artisans={artisans}
        isAdmin={hasRole(session, "admin")}
      />
    </main>
  );
}
