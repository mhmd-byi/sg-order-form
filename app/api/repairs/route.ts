import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { RepairModel, REPAIR_LIST_PROJECTION } from "@/lib/models/repair";
import { getSession } from "@/lib/auth";
import { getNextRepairNumber } from "@/lib/order-number";
import { repairCreateSchema } from "@/lib/validation/repair";
import { toRepairView } from "@/lib/serialize";
import { jsonWithEtag } from "@/lib/etag";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin" && session.role !== "staff") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const docs = await RepairModel.find().select(REPAIR_LIST_PROJECTION).sort({ createdAt: -1 }).lean();

  // The board polls this every minute — see jsonWithEtag.
  return jsonWithEtag(request, { repairs: docs.map(toRepairView) });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin" && session.role !== "staff") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = repairCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid repair" }, { status: 400 });
  }

  await connectDB();

  const repairNumber = await getNextRepairNumber();
  const repair = await RepairModel.create({
    repairNumber,
    ...parsed.data,
    city: session.city,
    status: "Pending",
    createdBy: session.staffId,
  });

  return NextResponse.json({ repair }, { status: 201 });
}
