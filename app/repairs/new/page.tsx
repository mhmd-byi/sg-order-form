import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { canManage } from "@/lib/roles";
import { RepairForm } from "../_components/repair-form";

export default async function NewRepairOrderPage() {
  const session = await getSession();
  if (!canManage(session)) {
    redirect("/repairs");
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <h1 className="mb-6 text-xl font-semibold">New Repair</h1>
      <RepairForm />
    </main>
  );
}
