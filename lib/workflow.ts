import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { OrderModel } from "@/lib/models/order";
import { StaffModel } from "@/lib/models/staff";
import type { SessionPayload } from "@/lib/auth";
import { hasRole, staffWithRole } from "@/lib/roles";
import { orderStatusUpdateSchema, orderStageUpdateSchema, orderAssignSchema } from "@/lib/validation/order";
import { NEXT_ARTISAN_STAGE, type OrderStatus, type ArtisanStage, type DispatchMethod } from "@/lib/constants";

/**
 * Who can move an order from `from` to `to`, and what side effect (if any)
 * that transition has on `assignedArtisan`/`artisanStage`. Matches the
 * pipeline: an artisan self-assigns by picking a Pending order, then
 * progresses through their own accept/start/complete/dispatch sub-stages
 * (handled separately below) before Ready; staff release a stuck pick back
 * to Pending or do the final Ready->Delivered handoff; admin can force any
 * transition as a supervisory fallback. Someone with several roles can do
 * whatever any of them allows.
 *
 * `pick` is sent by the artisan's "Pick this order" button. It matters for an
 * admin who is also an artisan: with it, Pending -> InProgress takes the order
 * for them; without it, it's the admin override, which assigns nobody.
 */
function resolveTransition(
  session: SessionPayload,
  from: OrderStatus,
  to: OrderStatus,
  pick: boolean,
): { allowed: boolean; assignedArtisan?: string | null; artisanStage?: ArtisanStage | null } {
  const isArtisanPick = hasRole(session, "artisan") && from === "Pending" && to === "InProgress";
  const picked = { allowed: true, assignedArtisan: session.staffId, artisanStage: "Accepted" as const };
  if (isArtisanPick && pick) return picked;

  if (hasRole(session, "admin")) {
    return {
      allowed: true,
      assignedArtisan: to === "Pending" ? null : undefined,
      artisanStage: to === "Pending" ? null : undefined,
    };
  }

  if (hasRole(session, "staff")) {
    if (from === "Ready" && to === "Delivered") return { allowed: true };
    if (from === "InProgress" && to === "Pending") {
      return { allowed: true, assignedArtisan: null, artisanStage: null };
    }
  }

  if (isArtisanPick) return picked;
  return { allowed: false };
}

/**
 * The PATCH handler for an order: assigning an artisan, the artisan's own
 * stages, and top-level status changes. The caller has already checked that
 * someone is signed in. (Repairs have their own — see lib/repair-workflow.ts.)
 */
export async function patchWorkflow({
  number,
  session,
  body,
}: {
  number: string;
  session: SessionPayload;
  body: Record<string, unknown>;
}) {
  const current = await OrderModel.findOne({ orderNumber: Number(number) });
  if (!current) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const fromStatus = (current.status ?? "Pending") as OrderStatus;
  const currentAssignee = current.assignedArtisan ? current.assignedArtisan.toString() : null;

  // Path 0: admin assigning an unassigned Pending order to a specific
  // artisan, or reassigning an already-InProgress order to a different
  // artisan. Order creation no longer takes an artisan, and artisans
  // otherwise get orders by self-picking (Path 2 below), so this is the only
  // way an order's assignee is set or changed by anyone but the artisan
  // themselves. The artisan starts at WaitingToAccept and has to accept it
  // (Path 1) before work begins. A reassignment resets the stage the same way,
  // since the newly-assigned artisan hasn't done any of the prior work.
  if (body.assignedArtisan !== undefined) {
    if (!hasRole(session, "admin")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsedAssign = orderAssignSchema.safeParse(body);
    if (!parsedAssign.success) {
      return NextResponse.json({ error: parsedAssign.error.issues[0]?.message ?? "Invalid artisan" }, { status: 400 });
    }
    if (fromStatus !== "Pending" && fromStatus !== "InProgress") {
      return NextResponse.json({ error: "Only pending or in-progress orders can be assigned" }, { status: 409 });
    }
    if (!mongoose.isValidObjectId(parsedAssign.data.assignedArtisan)) {
      return NextResponse.json({ error: "Invalid artisan" }, { status: 400 });
    }
    const artisan = await StaffModel.findOne({ _id: parsedAssign.data.assignedArtisan, ...staffWithRole("artisan") });
    if (!artisan) {
      return NextResponse.json({ error: "Selected artisan not found" }, { status: 400 });
    }

    const update: { assignedArtisan: string; artisanStage: ArtisanStage; status?: OrderStatus } = {
      assignedArtisan: parsedAssign.data.assignedArtisan,
      artisanStage: "WaitingToAccept",
    };
    if (fromStatus === "Pending") {
      update.status = "InProgress";
    }

    const updated = await OrderModel.findOneAndUpdate(
      { orderNumber: Number(number), status: fromStatus, assignedArtisan: currentAssignee },
      update,
      { returnDocument: "after" },
    );
    if (!updated) {
      return NextResponse.json({ error: "Someone else already updated this order" }, { status: 409 });
    }
    return NextResponse.json({ order: updated });
  }

  // Path 1: advancing the artisan's own sub-stage (WaitingToAccept -> Accepted
  // -> Started -> Completed -> Dispatched). Only the assigned artisan, only one step at a
  // time. Reaching Dispatched also flips the order's top-level status to
  // Ready, same as the old single "mark delivered to showroom" action did.
  if (body.artisanStage !== undefined) {
    const parsedStage = orderStageUpdateSchema.safeParse(body);
    if (!parsedStage.success) {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }
    if (!hasRole(session, "artisan") || fromStatus !== "InProgress" || currentAssignee !== session.staffId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const currentStage = (current.artisanStage ?? "Accepted") as ArtisanStage;
    const nextStage = NEXT_ARTISAN_STAGE[currentStage];
    if (!nextStage || parsedStage.data.artisanStage !== nextStage) {
      return NextResponse.json({ error: "Stages must be completed in order" }, { status: 400 });
    }

    const update: {
      artisanStage: ArtisanStage;
      status?: OrderStatus;
      dispatchMethod?: DispatchMethod;
      dispatchedByName?: string;
    } = { artisanStage: nextStage };
    if (nextStage === "Dispatched") {
      update.status = "Ready";
      update.dispatchMethod = parsedStage.data.dispatchMethod;
      update.dispatchedByName =
        parsedStage.data.dispatchMethod === "Pickup" ? parsedStage.data.dispatchedByName : undefined;
    }

    const updated = await OrderModel.findOneAndUpdate(
      {
        orderNumber: Number(number),
        status: "InProgress",
        assignedArtisan: session.staffId,
        artisanStage: current.artisanStage ?? null,
      },
      update,
      { returnDocument: "after" },
    );
    if (!updated) {
      return NextResponse.json({ error: "Someone else already updated this order" }, { status: 409 });
    }
    return NextResponse.json({ order: updated });
  }

  // Path 2: the existing top-level status transitions (pick, release,
  // staff/admin actions).
  const parsed = orderStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  const toStatus = parsed.data.status;

  // An admin's override can push an order straight to InProgress without
  // assigning an artisan (there's no per-artisan picker on that button). That
  // leaves it stuck — no "Pick" button (it's not Pending) and no way for any
  // artisan to take ownership. Let any artisan claim an unassigned
  // in-progress order, without changing its status.
  if (hasRole(session, "artisan") && fromStatus === "InProgress" && toStatus === "InProgress" && !currentAssignee) {
    const claimed = await OrderModel.findOneAndUpdate(
      { orderNumber: Number(number), status: "InProgress", assignedArtisan: null },
      { assignedArtisan: session.staffId, artisanStage: "Accepted" },
      { returnDocument: "after" },
    );
    if (!claimed) {
      return NextResponse.json({ error: "Someone else already claimed this order" }, { status: 409 });
    }
    return NextResponse.json({ order: claimed });
  }

  if (fromStatus === toStatus) {
    return NextResponse.json({ error: "Order already has that status" }, { status: 409 });
  }

  const transition = resolveTransition(session, fromStatus, toStatus, body.pick === true);
  if (!transition.allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const update: {
    status: OrderStatus;
    deliveredAt: Date | null;
    assignedArtisan?: string | null;
    artisanStage?: ArtisanStage | null;
  } = {
    status: toStatus,
    deliveredAt: toStatus === "Delivered" ? new Date() : null,
  };
  if (transition.assignedArtisan !== undefined) {
    update.assignedArtisan = transition.assignedArtisan;
  }
  if (transition.artisanStage !== undefined) {
    update.artisanStage = transition.artisanStage;
  }

  // Atomic: condition on the status (and, for a pick, on nobody already having
  // grabbed it) so two people racing the same transition can't both succeed.
  const filter: Record<string, unknown> = { orderNumber: Number(number), status: fromStatus };
  if (fromStatus === "Pending" && toStatus === "InProgress") {
    filter.assignedArtisan = null;
  }

  const updated = await OrderModel.findOneAndUpdate(filter, update, { returnDocument: "after" });
  if (!updated) {
    return NextResponse.json({ error: "Someone else already updated this order" }, { status: 409 });
  }

  return NextResponse.json({ order: updated });
}
