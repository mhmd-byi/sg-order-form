import { connectDB } from "@/lib/db";
import { RepairModel, REPAIR_LIST_PROJECTION } from "@/lib/models/repair";
import { StaffModel } from "@/lib/models/staff";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { SectionTabs } from "@/app/_components/section-tabs";
import { RepairsView } from "./_components/repairs-view";
import { ArtisanRepairsView } from "./_components/artisan-repairs-view";

export default async function RepairsPage() {
  const session = await getSession();

  await connectDB();

  if (session?.role === "artisan") {
    // Artisans only see repairs currently or previously assigned to them —
    // not the general Pending pool or other artisans' work.
    const docs = await RepairModel.find({ assignedArtisan: session.staffId })
      .select(REPAIR_LIST_PROJECTION)
      .sort({ createdAt: -1 })
      .lean();
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
        <SectionTabs active="repairs" />
        <ArtisanRepairsView repairs={docs.map(toRepairView)} />
      </main>
    );
  }

  const [docs, artisanDocs] = await Promise.all([
    RepairModel.find().select(REPAIR_LIST_PROJECTION).sort({ createdAt: -1 }).lean(),
    StaffModel.find({ role: "artisan" }).select("name username").sort({ name: 1 }).lean(),
  ]);
  const artisans = artisanDocs.map((a) => ({ id: String(a._id), name: a.name }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <SectionTabs active="repairs" />
      <RepairsView repairs={docs.map(toRepairView)} artisans={artisans} isAdmin={session?.role === "admin"} />
    </main>
  );
}
