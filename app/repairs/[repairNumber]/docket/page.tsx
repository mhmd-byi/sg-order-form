import Image from "next/image";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { RepairModel } from "@/lib/models/repair";
import { toRepairView } from "@/lib/serialize";
import { getSession } from "@/lib/auth";
import { ARTISAN_STAGE_LABELS, NEXT_ARTISAN_STAGE, type ArtisanStage } from "@/lib/constants";
import { PrintButton } from "@/app/orders/_components/print-button";
import { StatusActionButton } from "@/app/orders/_components/status-action-button";
import { StageActionButton } from "@/app/orders/_components/stage-action-button";
import { DispatchButton } from "@/app/orders/_components/dispatch-button";
import { CommentSection } from "@/app/orders/_components/comment-section";
import { PhotoThumbnail } from "@/app/orders/_components/photo-thumbnail";
import { AudioPlayer } from "@/app/orders/_components/audio-player";

const STAGE_ACTION_LABELS: Record<ArtisanStage, string> = {
  Accepted: "",
  Started: "Start work",
  Completed: "Mark completed",
  Dispatched: "Dispatch to showroom",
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

  const canPick =
    session?.role === "artisan" &&
    (repair.status === "Pending" || (repair.status === "InProgress" && !repair.assignedArtisan));
  const isOwner =
    session?.role === "artisan" && repair.status === "InProgress" && repair.assignedArtisan === session.staffId;
  const currentStage: ArtisanStage | null =
    repair.status === "InProgress" ? (repair.artisanStage ?? "Accepted") : null;
  const nextStage = currentStage ? NEXT_ARTISAN_STAGE[currentStage] : null;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <PrintButton />
        {canPick && (
          <StatusActionButton
            orderNumber={repair.repairNumber}
            kind="repair"
            targetStatus="InProgress"
            label="Pick this repair"
          />
        )}
        {isOwner &&
          nextStage &&
          (nextStage === "Dispatched" ? (
            <DispatchButton orderNumber={repair.repairNumber} kind="repair" />
          ) : (
            <StageActionButton
              orderNumber={repair.repairNumber}
              kind="repair"
              targetStage={nextStage}
              label={STAGE_ACTION_LABELS[nextStage]}
            />
          ))}
      </div>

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
          {currentStage && <p className="text-sm text-zinc-500">Stage: {ARTISAN_STAGE_LABELS[currentStage]}</p>}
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
          <tr className="border-b border-zinc-300 align-top">
            <td className="py-3 pr-4">
              {repair.itemType} — {repair.metal}
              {repair.weightGrams != null && (
                <>
                  <br />
                  {repair.weightGrams} g
                </>
              )}
            </td>
            <td className="py-3">
              {repair.photoUrls.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {repair.photoUrls.map((url, photoIndex) => (
                    <PhotoThumbnail
                      key={photoIndex}
                      src={url}
                      alt={repair.itemType}
                      size={64}
                      className="h-16 w-16 object-cover"
                    />
                  ))}
                </div>
              )}
              {repair.repairDetails}
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs print:hidden">
                {repair.videoUrl && (
                  <a
                    href={repair.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand hover:underline"
                  >
                    View video
                  </a>
                )}
                {repair.voiceNoteUrl && <AudioPlayer src={repair.voiceNoteUrl} />}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div className="mt-8">
        <CommentSection orderNumber={repair.repairNumber} kind="repair" comments={repair.comments} />
      </div>
    </main>
  );
}
