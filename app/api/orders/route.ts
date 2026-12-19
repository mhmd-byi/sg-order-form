import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { OrderModel, ORDER_LIST_PROJECTION } from "@/lib/models/order";
import { getSession } from "@/lib/auth";
import { getNextOrderNumber } from "@/lib/order-number";
import { orderCreateSchema } from "@/lib/validation/order";
import { toOrderView } from "@/lib/serialize";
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
  const docs = await OrderModel.find().select(ORDER_LIST_PROJECTION).sort({ createdAt: -1 }).lean();

  // The board polls this every minute — see jsonWithEtag.
  return jsonWithEtag(request, { orders: docs.map(toOrderView) });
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
  const parsed = orderCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid order" }, { status: 400 });
  }

  await connectDB();

  const orderNumber = await getNextOrderNumber();
  const order = await OrderModel.create({
    orderNumber,
    customer: parsed.data.customer,
    items: parsed.data.items,
    deliveryDate: parsed.data.deliveryDate,
    labDetails: parsed.data.labDetails,
    rateStatus: parsed.data.rateStatus,
    rateValue: parsed.data.rateValue,
    ratePurity: parsed.data.ratePurity,
    city: session.city,
    advancePayment: parsed.data.advancePayment,
    signatureUrl: parsed.data.signatureUrl,
    status: "Pending",
    createdBy: session.staffId,
  });

  return NextResponse.json({ order }, { status: 201 });
}
