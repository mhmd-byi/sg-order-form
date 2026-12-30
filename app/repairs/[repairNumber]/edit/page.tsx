import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { hasRole } from "@/lib/roles";
import { RepairForm } from "../../_components/repair-form";

export default async function EditRepairPage({
  params,
}: {
  params: Promise<{ repairNumber: string }>;
}) {
  const { repairNumber } = await params;

  const session = await getSession();
  if (!hasRole(session, "admin")) {
    redirect(`/repairs/${repairNumber}`);
  }

  await connectDB();
  const doc = await RepairModel.findOne({ repairNumber: Number(repairNumber) }).select("+items.estimateUrls").lean();
  if (!doc) {
    notFound();
  }
  const repair = toRepairView(doc);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <h1 className="mb-6 text-xl font-semibold">Edit Repair RP-{repair.repairNumber}</h1>
      <RepairForm repair={repair} />
    </main>
  );
}
