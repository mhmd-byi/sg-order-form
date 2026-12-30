import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { StaffModel } from "@/lib/models/staff";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { canManage, hasRole, staffWithRole } from "@/lib/roles";
import {
  NEXT_STATUS,
  ORDER_STATUS_LABELS,
  ARTISAN_STAGE_LABELS,
  HANDLER_STAGE_LABELS,
  type OrderStatus,
} from "@/lib/constants";
import { StatusBadge } from "@/app/orders/_components/status-badge";
import { StatusActionButton } from "@/app/orders/_components/status-action-button";
import { AssignStaffButton } from "@/app/orders/_components/assign-staff-button";
import { DeleteOrderButton } from "@/app/orders/_components/delete-order-button";
import { CommentSection } from "@/app/orders/_components/comment-section";
import { PhotoThumbnail } from "@/app/orders/_components/photo-thumbnail";
import { AudioPlayer } from "@/app/orders/_components/audio-player";

export default async function RepairDetailPage({
  params,
}: {
  params: Promise<{ repairNumber: string }>;
}) {
  const { repairNumber } = await params;

  const session = await getSession();
  // Handlers and artisans work from the docket, which doesn't show the customer.
  if (!canManage(session)) {
    redirect(`/repairs/${repairNumber}/docket`);
  }

  await connectDB();
  // The handler and artisan lists are fetched alongside the repair rather than
  // after it, saving a database round trip.
  const [doc, handlerDocs, artisanDocs] = await Promise.all([
    RepairModel.findOne({ repairNumber: Number(repairNumber) }).select("+items.estimateUrls").lean(),
    StaffModel.find(staffWithRole("handler")).select("name").sort({ name: 1 }).lean(),
    StaffModel.find(staffWithRole("artisan")).select("name").sort({ name: 1 }).lean(),
  ]);
  if (!doc) {
    notFound();
  }
  const repair = toRepairView(doc);

  const canAssign = repair.status === "Pending" || repair.status === "InProgress";
  const handlers = canAssign ? handlerDocs.map((h) => ({ id: String(h._id), name: h.name })) : [];
  const artisans =
    hasRole(session, "admin") && repair.status === "InProgress"
      ? artisanDocs.map((a) => ({ id: String(a._id), name: a.name }))
      : [];
  const handlerName = handlerDocs.find((h) => String(h._id) === repair.assignedHandler)?.name;
  const artisanName = artisanDocs.find((a) => String(a._id) === repair.assignedArtisan)?.name;

  const actions: Array<{ targetStatus: OrderStatus; label: string; variant?: "primary" | "secondary" }> = [];
  if (hasRole(session, "admin")) {
    // A Pending repair moves on by being assigned to a handler, not by a bare status change.
    const next = repair.status === "Pending" ? null : NEXT_STATUS[repair.status];
    if (next) {
      actions.push({ targetStatus: next, label: `Mark as ${ORDER_STATUS_LABELS[next]}` });
    }
    if (repair.status === "InProgress") {
      actions.push({ targetStatus: "Pending", label: "Release to Pending", variant: "secondary" });
    }
  } else if (hasRole(session, "staff")) {
    if (repair.status === "Ready") {
      actions.push({ targetStatus: "Delivered", label: "Mark as Delivered" });
    }
    if (repair.status === "InProgress") {
      actions.push({ targetStatus: "Pending", label: "Release to Pending", variant: "secondary" });
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">Repair RP-{repair.repairNumber}</h1>
          <p className="text-sm text-zinc-500">
            {new Date(repair.createdAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}{" "}
            · {repair.city}
          </p>
        </div>
        <div className="text-right">
          <StatusBadge status={repair.status} />
          {repair.status === "InProgress" && repair.handlerStage && (
            <p className="mt-1 text-xs text-zinc-500">Handler: {HANDLER_STAGE_LABELS[repair.handlerStage]}</p>
          )}
          {repair.status === "InProgress" && repair.assignedArtisan && (
            <p className="text-xs text-zinc-500">
              Artisan: {ARTISAN_STAGE_LABELS[repair.artisanStage ?? "Accepted"]}
            </p>
          )}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        {actions.map((action) => (
          <StatusActionButton key={action.targetStatus} orderNumber={repair.repairNumber} kind="repair" {...action} />
        ))}
        {handlers.length > 0 && (
          <AssignStaffButton
            orderNumber={repair.repairNumber}
            kind="repair"
            role="handler"
            people={handlers}
            currentId={repair.assignedHandler}
          />
        )}
        {artisans.length > 0 && (
          <AssignStaffButton
            orderNumber={repair.repairNumber}
            kind="repair"
            role="artisan"
            people={artisans}
            currentId={repair.assignedArtisan}
          />
        )}
        <Link
          href={`/repairs/${repair.repairNumber}/docket`}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          View docket
        </Link>
        <Link
          href={`/repairs/${repair.repairNumber}/print`}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Print / share repair form
        </Link>
        {hasRole(session, "admin") && (
          <>
            <Link
              href={`/repairs/${repair.repairNumber}/edit`}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Edit
            </Link>
            <DeleteOrderButton orderNumber={repair.repairNumber} kind="repair" />
          </>
        )}
      </div>

      <section className="mb-8 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="mb-3 text-sm font-semibold text-zinc-500">Customer</h2>
        <p className="font-medium">{repair.customer.name}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{repair.customer.phone}</p>
        {repair.customer.address && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{repair.customer.address}</p>
        )}
      </section>

      <section className="mb-8 grid grid-cols-2 gap-4 rounded-lg border border-zinc-200 p-5 text-sm dark:border-zinc-800">
        <div>
          <h2 className="mb-1 text-xs font-semibold uppercase text-zinc-500">Delivery date</h2>
          <p>
            {new Date(repair.deliveryDate).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        {repair.labDetails && (
          <div>
            <h2 className="mb-1 text-xs font-semibold uppercase text-zinc-500">Lab</h2>
            <p>{repair.labDetails}</p>
          </div>
        )}
        {handlerName && (
          <div>
            <h2 className="mb-1 text-xs font-semibold uppercase text-zinc-500">Handler</h2>
            <p>
              {handlerName}
              {repair.handlerStage ? ` — ${HANDLER_STAGE_LABELS[repair.handlerStage]}` : ""}
            </p>
          </div>
        )}
        {artisanName && (
          <div>
            <h2 className="mb-1 text-xs font-semibold uppercase text-zinc-500">Artisan</h2>
            <p>
              {artisanName}
              {repair.artisanStage ? ` — ${ARTISAN_STAGE_LABELS[repair.artisanStage]}` : ""}
            </p>
          </div>
        )}
        {repair.advancePayment && (
          <div>
            <h2 className="mb-1 text-xs font-semibold uppercase text-zinc-500">Advance received</h2>
            <p>
              ₹{repair.advancePayment.amount} on{" "}
              {new Date(repair.advancePayment.date).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-500">Items</h2>
        <div className="space-y-4">
          {repair.items.map((item, index) => (
            <div key={index} className="flex gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              {item.photoUrls.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {item.photoUrls.map((url, photoIndex) => (
                    <PhotoThumbnail
                      key={photoIndex}
                      src={url}
                      alt={item.itemType}
                      size={80}
                      className="h-20 w-20 rounded-md object-cover"
                    />
                  ))}
                </div>
              )}
              <div className="flex-1 text-sm">
                <p className="font-medium">
                  {item.itemType} — {item.metal}
                </p>
                {item.weightGrams != null && (
                  <p className="text-zinc-600 dark:text-zinc-400">{item.weightGrams} g</p>
                )}
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">{item.repairDetails}</p>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  {item.voiceNoteUrl && <AudioPlayer src={item.voiceNoteUrl} />}
                </div>
                {item.estimateUrls.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs font-medium text-zinc-500">Estimate</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {item.estimateUrls.map((url, estimateIndex) => (
                        <PhotoThumbnail
                          key={estimateIndex}
                          src={url}
                          alt={`${item.itemType} estimate`}
                          size={80}
                          className="h-20 w-20 rounded-md object-cover"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <CommentSection orderNumber={repair.repairNumber} kind="repair" comments={repair.comments} />
      </section>
    </main>
  );
}
