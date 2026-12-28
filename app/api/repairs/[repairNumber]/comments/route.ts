import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { getSession } from "@/lib/auth";
import { canManage, hasRole, primaryRole } from "@/lib/roles";
import { orderCommentCreateSchema } from "@/lib/validation/order";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ repairNumber: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = orderCommentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid comment" }, { status: 400 });
  }

  const { repairNumber } = await params;
  await connectDB();

  // Handlers and artisans can only comment on repairs assigned to them.
  const filter: Record<string, unknown> = { repairNumber: Number(repairNumber) };
  if (!canManage(session)) {
    filter.$or = [
      ...(hasRole(session, "handler") ? [{ assignedHandler: session.staffId }] : []),
      ...(hasRole(session, "artisan") ? [{ assignedArtisan: session.staffId }] : []),
    ];
  }

  const repair = await RepairModel.findOneAndUpdate(
    filter,
    {
      $push: {
        comments: {
          authorId: session.staffId,
          authorName: session.name,
          authorRole: primaryRole(session.roles),
          text: parsed.data.text,
          voiceNoteUrl: parsed.data.voiceNoteUrl,
          createdAt: new Date(),
        },
      },
    },
    { returnDocument: "after" },
  );
  if (!repair) {
    return NextResponse.json({ error: "Repair not found" }, { status: 404 });
  }

  return NextResponse.json({ repair });
}
