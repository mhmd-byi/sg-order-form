import Image from "next/image";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { canManage, hasRole, staffWithRole } from "@/lib/roles";
import { StaffModel } from "@/lib/models/staff";
import {
  ARTISAN_STAGE_LABELS,
  HANDLER_STAGE_LABELS,
  NEXT_HANDLER_STAGE,
  NEXT_REPAIR_ARTISAN_STAGE,
  type ArtisanStage,
  type HandlerStage,
} from "@/lib/constants";
import { PrintButton } from "@/app/orders/_components/print-button";
import { StageActionButton } from "@/app/orders/_components/stage-action-button";
import { AssignStaffButton } from "@/app/orders/_components/assign-staff-button";
import { CommentSection } from "@/app/orders/_components/comment-section";
import { PhotoThumbnail } from "@/app/orders/_components/photo-thumbnail";
import { AudioPlayer } from "@/app/orders/_components/audio-player";

const ARTISAN_ACTION_LABELS: Record<ArtisanStage, string> = {
  WaitingToAccept: "",
  Accepted: "",
  Started: "Start work",
  Completed: "Mark completed",
  Dispatched: "",
};

const HANDLER_ACTION_LABELS: Record<HandlerStage, string> = {
  Accepted: "",
  OutForRepair: "Take out for repair",
  CollectedBack: "Mark collected back",
  AtShowroom: "Mark delivered to showroom",
};

export default async function RepairDocketPage({
  params,
}: {
  params: Promise<{ repairNumber: string }>;
}) {
  const { repairNumber } = await params;

  const session = await getSession();

  await connectDB();
  const doc = await RepairModel.findOne({ repairNumber: Number(repairNumber) }).lean();
  if (!doc) {
    notFound();
  }
  const repair = toRepairView(doc);

  // Is this person the repair's handler, or its artisan? Handlers and artisans
  // who aren't also admin or staff only see the repairs assigned to them.
  const isHandler = !!session && hasRole(session, "handler") && repair.assignedHandler === session.staffId;
  const isArtisan = !!session && hasRole(session, "artisan") && repair.assignedArtisan === session.staffId;
  if (!canManage(session) && !isHandler && !isArtisan) {
    notFound();
  }

  const inProgress = repair.status === "InProgress";
  const handlerStage: HandlerStage | null = inProgress && repair.assignedHandler ? (repair.handlerStage ?? "Accepted") : null;
  const artisanStage: ArtisanStage | null = inProgress && repair.assignedArtisan ? (repair.artisanStage ?? "Accepted") : null;
  const nextHandlerStage = isHandler && handlerStage ? NEXT_HANDLER_STAGE[handlerStage] : null;
  const nextArtisanStage = isArtisan && artisanStage ? NEXT_REPAIR_ARTISAN_STAGE[artisanStage] : null;

  // The handler may hand the repair to an artisan while they have it. Optional.
  const artisans =
    isHandler && inProgress
      ? (await StaffModel.find(staffWithRole("artisan")).select("name").sort({ name: 1 }).lean()).map((a) => ({
          id: String(a._id),
          name: a.name,
        }))
      : [];

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <PrintButton />
        {nextHandlerStage && (
          <StageActionButton
            orderNumber={repair.repairNumber}
            kind="repair"
            stageKey="handlerStage"
            targetStage={nextHandlerStage}
            label={HANDLER_ACTION_LABELS[nextHandlerStage]}
          />
        )}
        {nextArtisanStage && (
          <StageActionButton
            orderNumber={repair.repairNumber}
            kind="repair"
            targetStage={nextArtisanStage}
            label={ARTISAN_ACTION_LABELS[nextArtisanStage]}
          />
        )}
      </div>

      {isHandler && artisans.length > 0 && (
        <div className="mb-6 print:hidden">
          <AssignStaffButton
            orderNumber={repair.repairNumber}
            kind="repair"
            role="artisan"
            people={artisans}
            currentId={repair.assignedArtisan}
          />
        </div>
      )}

      <div className="mb-6 flex items-start justify-between border-b border-zinc-300 pb-4">
        <div>
          <h1>
            <Image src="/logo.png" alt="Saifee Gold" width={168} height={48} className="h-12 w-auto" />
          </h1>
          <p className="text-sm text-zinc-500">Job worker slip · Repair</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">Repair No. {repair.repairNumber}</p>
          <p className="text-sm text-zinc-500">
            Date:{" "}
            {new Date(repair.createdAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </p>
          <p className="text-sm text-zinc-500">
            Delivery Date:{" "}
            {new Date(repair.deliveryDate).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </p>
          {handlerStage && <p className="text-sm text-zinc-500">Handler: {HANDLER_STAGE_LABELS[handlerStage]}</p>}
          {artisanStage && <p className="text-sm text-zinc-500">Artisan: {ARTISAN_STAGE_LABELS[artisanStage]}</p>}
        </div>
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-zinc-300">
            <th className="w-1/2 py-2 text-left font-semibold text-zinc-500">Particulars</th>
            <th className="py-2 text-left font-semibold text-zinc-500">Remarks</th>
          </tr>
        </thead>
        <tbody>
          {repair.items.map((item, index) => (
            <tr key={index} className="border-b border-zinc-300 align-top">
              <td className="py-3 pr-4">
                {index + 1}. {item.itemType} — {item.metal}
                {item.weightGrams != null && (
                  <>
                    <br />
                    {item.weightGrams} g
                  </>
                )}
              </td>
              <td className="py-3">
                {item.photoUrls.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {item.photoUrls.map((url, photoIndex) => (
                      <PhotoThumbnail
                        key={photoIndex}
                        src={url}
                        alt={item.itemType}
                        size={64}
                        className="h-16 w-16 object-cover"
                      />
                    ))}
                  </div>
                )}
                {item.repairDetails}
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs print:hidden">
                  {item.voiceNoteUrl && <AudioPlayer src={item.voiceNoteUrl} />}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8">
        <CommentSection orderNumber={repair.repairNumber} kind="repair" comments={repair.comments} />
      </div>
    </main>
  );
}
