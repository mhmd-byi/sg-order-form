import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { getSession } from "@/lib/auth";
import { canManage, hasRole } from "@/lib/roles";
import { repairCreateSchema } from "@/lib/validation/repair";
import { patchRepair } from "@/lib/repair-workflow";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ repairNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Handlers and artisans work from the docket, which hides the customer.
  if (!canManage(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { repairNumber } = await params;
  await connectDB();
  const repair = await RepairModel.findOne({ repairNumber: Number(repairNumber) }).lean();
  if (!repair) {
    return NextResponse.json({ error: "Repair not found" }, { status: 404 });
  }

  return NextResponse.json({ repair });
}

// Admin edit of the repair's details. Status, artisan, comments and city are left
// as they are — status and artisan have their own actions (PATCH below).
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ repairNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(session, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = repairCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid repair" }, { status: 400 });
  }

  const { repairNumber } = await params;
  await connectDB();
  const repair = await RepairModel.findOne({ repairNumber: Number(repairNumber) });
  if (!repair) {
    return NextResponse.json({ error: "Repair not found" }, { status: 404 });
  }

  // Setting a field to undefined removes it, e.g. an advance that was cleared.
  // advancePayment is listed out because it's missing from parsed.data when
  // empty, and a missing key would leave the old value in place. The items are
  // replaced as a whole, so a weight or voice note taken off one is just absent.
  repair.set({
    ...parsed.data,
    advancePayment: parsed.data.advancePayment,
  });
  // The signature pad starts empty, so keep the original unless a new one was drawn.
  if (parsed.data.signatureUrl) {
    repair.signatureUrl = parsed.data.signatureUrl;
  }
  await repair.save();

  return NextResponse.json({ repair });
}

// Soft delete: the repair is only marked, and the model hides it from then on.
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ repairNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(session, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { repairNumber } = await params;
  await connectDB();
  const repair = await RepairModel.findOneAndUpdate(
    { repairNumber: Number(repairNumber) },
    { deletedAt: new Date(), deletedBy: session.staffId },
  );
  if (!repair) {
    return NextResponse.json({ error: "Repair not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

// Assigning a handler or artisan, their stages and status changes — see lib/repair-workflow.ts.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ repairNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { repairNumber } = await params;
  await connectDB();

  return patchRepair({ number: repairNumber, session, body });
}
