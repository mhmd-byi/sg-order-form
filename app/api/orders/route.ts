import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { OrderModel, ORDER_LIST_PROJECTION } from "@/lib/models/order";
import { getSession } from "@/lib/auth";
import { getNextOrderNumber } from "@/lib/order-number";
import { orderCreateSchema } from "@/lib/validation/order";
import { toOrderView } from "@/lib/serialize";

function stripWeakPrefix(tag: string) {
  return tag.trim().replace(/^W\//, "");
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role === "artisan") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const docs = await OrderModel.find().select(ORDER_LIST_PROJECTION).sort({ createdAt: -1 }).lean();
  const body = JSON.stringify({ orders: docs.map(toOrderView) });

  // The board polls this every minute. With a fingerprint (ETag) of the list,
  // the browser asks "has it changed?" on each poll and gets a near-empty 304
  // when it hasn't, instead of downloading the whole list again. "no-cache"
  // makes the browser keep its copy but check with us every time.
  const etag = `W/"${createHash("sha1").update(body).digest("base64url")}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch?.split(",").some((tag) => stripWeakPrefix(tag) === stripWeakPrefix(etag))) {
    return new NextResponse(null, { status: 304, headers });
  }
  return new NextResponse(body, { headers: { ...headers, "Content-Type": "application/json" } });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role === "artisan") {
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
