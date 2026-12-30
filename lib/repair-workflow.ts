import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { RepairModel } from "@/lib/models/repair";
import { StaffModel } from "@/lib/models/staff";
import type { SessionPayload } from "@/lib/auth";
import { canManage, hasRole, staffWithRole } from "@/lib/roles";
import { orderAssignSchema, orderStatusUpdateSchema } from "@/lib/validation/order";
import {
  repairAssignHandlerSchema,
  repairArtisanStageSchema,
  repairHandlerStageSchema,
} from "@/lib/validation/repair";
import {
  NEXT_HANDLER_STAGE,
  NEXT_REPAIR_ARTISAN_STAGE,
  type ArtisanStage,
  type HandlerStage,
  type OrderStatus,
} from "@/lib/constants";

type Assignments = {
  assignedHandler?: string | null;
  handlerStage?: HandlerStage | null;
  assignedArtisan?: string | null;
  artisanStage?: ArtisanStage | null;
};

// What a repair looks like with nobody on it.
const UNASSIGNED: Assignments = { assignedHandler: null, handlerStage: null, assignedArtisan: null, artisanStage: null };

/**
 * Who can move a repair from `from` to `to` at the top level. Handlers and
 * artisans never do this — they move their own stages instead. Staff do the
 * final Ready -> Delivered handoff, or release a repair back to Pending; admin
 * can force any transition as a supervisory fallback. Going back to Pending
 * clears the handler and artisan.
 */
function resolveTransition(
  session: SessionPayload,
  from: OrderStatus,
  to: OrderStatus,
): { allowed: boolean; clear?: Assignments } {
  if (hasRole(session, "admin")) {
    return { allowed: true, clear: to === "Pending" ? UNASSIGNED : undefined };
  }
  if (hasRole(session, "staff")) {
    if (from === "Ready" && to === "Delivered") return { allowed: true };
    if (from === "InProgress" && to === "Pending") return { allowed: true, clear: UNASSIGNED };
  }
  return { allowed: false };
}

/**
 * PATCH for a repair. A repair goes: Pending -> (admin/staff assign a handler)
 * InProgress -> the handler takes it out, collects it back and delivers it to
 * the showroom (-> Ready) -> staff hand it to the customer (Delivered). Along the
 * way the handler, or admin, may give it to an artisan, who ticks off their own
 * Started/Completed stages. Handing it to an artisan is optional.
 * The caller has already checked that someone is signed in.
 */
export async function patchRepair({
  number,
  session,
  body,
}: {
  number: string;
  session: SessionPayload;
  body: Record<string, unknown>;
}) {
  const current = await RepairModel.findOne({ repairNumber: Number(number) });
  if (!current) {
    return NextResponse.json({ error: "Repair not found" }, { status: 404 });
  }

  const repairNumber = Number(number);
  const fromStatus = (current.status ?? "Pending") as OrderStatus;
  const currentHandler = current.assignedHandler ? current.assignedHandler.toString() : null;
  const currentArtisan = current.assignedArtisan ? current.assignedArtisan.toString() : null;

  // Path 0: admin or staff giving a Pending repair to a handler, or changing the
  // handler of an InProgress one. The new handler starts at "Accepted".
  if (body.assignedHandler !== undefined) {
    if (!canManage(session)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = repairAssignHandlerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid handler" }, { status: 400 });
    }
    if (fromStatus !== "Pending" && fromStatus !== "InProgress") {
      return NextResponse.json({ error: "Only pending or in-progress repairs can be assigned" }, { status: 409 });
    }
    if (!mongoose.isValidObjectId(parsed.data.assignedHandler)) {
      return NextResponse.json({ error: "Invalid handler" }, { status: 400 });
    }
    const handler = await StaffModel.findOne({ _id: parsed.data.assignedHandler, ...staffWithRole("handler") });
    if (!handler) {
      return NextResponse.json({ error: "Selected handler not found" }, { status: 400 });
    }

    const update: { assignedHandler: string; handlerStage: HandlerStage; status?: OrderStatus } = {
      assignedHandler: parsed.data.assignedHandler,
      handlerStage: "Accepted",
    };
    if (fromStatus === "Pending") {
      update.status = "InProgress";
    }

    const updated = await RepairModel.findOneAndUpdate(
      { repairNumber, status: fromStatus, assignedHandler: currentHandler },
      update,
      { returnDocument: "after" },
    );
    if (!updated) {
      return NextResponse.json({ error: "Someone else already updated this repair" }, { status: 409 });
    }
    return NextResponse.json({ repair: updated });
  }

  // Path 1: giving the repair to an artisan, or changing the artisan — by the
  // handler who has it, or admin. Optional; the new artisan starts at "Accepted".
  if (body.assignedArtisan !== undefined) {
    const isItsHandler = hasRole(session, "handler") && currentHandler === session.staffId;
    if (!hasRole(session, "admin") && !isItsHandler) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = orderAssignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid artisan" }, { status: 400 });
    }
    if (fromStatus !== "InProgress") {
      return NextResponse.json({ error: "Assign a handler first, before choosing an artisan" }, { status: 409 });
    }
    if (!mongoose.isValidObjectId(parsed.data.assignedArtisan)) {
      return NextResponse.json({ error: "Invalid artisan" }, { status: 400 });
    }
    const artisan = await StaffModel.findOne({ _id: parsed.data.assignedArtisan, ...staffWithRole("artisan") });
    if (!artisan) {
      return NextResponse.json({ error: "Selected artisan not found" }, { status: 400 });
    }

    const updated = await RepairModel.findOneAndUpdate(
      { repairNumber, status: "InProgress", assignedArtisan: currentArtisan },
      { assignedArtisan: parsed.data.assignedArtisan, artisanStage: "Accepted" },
      { returnDocument: "after" },
    );
    if (!updated) {
      return NextResponse.json({ error: "Someone else already updated this repair" }, { status: 409 });
    }
    return NextResponse.json({ repair: updated });
  }

  // Path 2: the handler's own stages (Accepted -> Out for repair -> Collected
  // back -> Delivered to showroom). Only the assigned handler, one step at a
  // time. Reaching the showroom also flips the repair's status to Ready.
  if (body.handlerStage !== undefined) {
    const parsed = repairHandlerStageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }
    if (!hasRole(session, "handler") || fromStatus !== "InProgress" || currentHandler !== session.staffId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const currentStage = (current.handlerStage ?? "Accepted") as HandlerStage;
    const nextStage = NEXT_HANDLER_STAGE[currentStage];
    if (!nextStage || parsed.data.handlerStage !== nextStage) {
      return NextResponse.json({ error: "Stages must be completed in order" }, { status: 400 });
    }

    const update: { handlerStage: HandlerStage; status?: OrderStatus } = { handlerStage: nextStage };
    if (nextStage === "AtShowroom") {
      update.status = "Ready";
    }

    const updated = await RepairModel.findOneAndUpdate(
      {
        repairNumber,
        status: "InProgress",
        assignedHandler: session.staffId,
        handlerStage: current.handlerStage ?? null,
      },
      update,
      { returnDocument: "after" },
    );
    if (!updated) {
      return NextResponse.json({ error: "Someone else already updated this repair" }, { status: 409 });
    }
    return NextResponse.json({ repair: updated });
  }

  // Path 3: the artisan's own stages (Accepted -> Started -> Completed). Only the
  // assigned artisan, one step at a time. The status doesn't change: the handler
  // collects it and brings it back.
  if (body.artisanStage !== undefined) {
    const parsed = repairArtisanStageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }
    if (!hasRole(session, "artisan") || fromStatus !== "InProgress" || currentArtisan !== session.staffId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const currentStage = (current.artisanStage ?? "Accepted") as ArtisanStage;
    const nextStage = NEXT_REPAIR_ARTISAN_STAGE[currentStage];
    if (!nextStage || parsed.data.artisanStage !== nextStage) {
      return NextResponse.json({ error: "Stages must be completed in order" }, { status: 400 });
    }

    const updated = await RepairModel.findOneAndUpdate(
      {
        repairNumber,
        status: "InProgress",
        assignedArtisan: session.staffId,
        artisanStage: current.artisanStage ?? null,
      },
      { artisanStage: nextStage },
      { returnDocument: "after" },
    );
    if (!updated) {
      return NextResponse.json({ error: "Someone else already updated this repair" }, { status: 409 });
    }
    return NextResponse.json({ repair: updated });
  }

  // Path 4: top-level status changes by staff or admin.
  const parsed = orderStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  const toStatus = parsed.data.status;

  if (fromStatus === toStatus) {
    return NextResponse.json({ error: "Repair already has that status" }, { status: 409 });
  }

  const transition = resolveTransition(session, fromStatus, toStatus);
  if (!transition.allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Atomic: condition on the status so two people racing the same change can't both succeed.
  const updated = await RepairModel.findOneAndUpdate(
    { repairNumber, status: fromStatus },
    { status: toStatus, deliveredAt: toStatus === "Delivered" ? new Date() : null, ...transition.clear },
    { returnDocument: "after" },
  );
  if (!updated) {
    return NextResponse.json({ error: "Someone else already updated this repair" }, { status: 409 });
  }

  return NextResponse.json({ repair: updated });
}
