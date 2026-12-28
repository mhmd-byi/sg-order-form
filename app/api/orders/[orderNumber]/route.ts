import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { OrderModel } from "@/lib/models/order";
import { getSession } from "@/lib/auth";
import { canSeeOrders, hasRole } from "@/lib/roles";
import { orderCreateSchema } from "@/lib/validation/order";
import { patchWorkflow } from "@/lib/workflow";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ orderNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canSeeOrders(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orderNumber } = await params;
  await connectDB();
  const order = await OrderModel.findOne({ orderNumber: Number(orderNumber) }).lean();
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({ order });
}

// Admin edit of the order's details. Status, artisan, comments and city are left
// as they are — status and artisan have their own actions (PATCH below).
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ orderNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(session, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = orderCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid order" }, { status: 400 });
  }

  const { orderNumber } = await params;
  await connectDB();
  const order = await OrderModel.findOne({ orderNumber: Number(orderNumber) });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Setting a field to undefined removes it, e.g. the gold rate once no item is gold.
  order.set({
    customer: parsed.data.customer,
    items: parsed.data.items,
    deliveryDate: parsed.data.deliveryDate,
    labDetails: parsed.data.labDetails,
    rateStatus: parsed.data.rateStatus,
    rateValue: parsed.data.rateValue,
    ratePurity: parsed.data.ratePurity,
    advancePayment: parsed.data.advancePayment,
  });
  // The signature pad starts empty, so keep the original unless a new one was drawn.
  if (parsed.data.signatureUrl) {
    order.signatureUrl = parsed.data.signatureUrl;
  }
  await order.save();

  return NextResponse.json({ order });
}

// Soft delete: the order is only marked, and the model hides it from then on.
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ orderNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(session, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orderNumber } = await params;
  await connectDB();
  const order = await OrderModel.findOneAndUpdate(
    { orderNumber: Number(orderNumber) },
    { deletedAt: new Date(), deletedBy: session.staffId },
  );
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

// Assigning an artisan, the artisan's stages and status changes — see lib/workflow.ts.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ orderNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canSeeOrders(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const { orderNumber } = await params;
  await connectDB();

  return patchWorkflow({ number: orderNumber, session, body });
}
