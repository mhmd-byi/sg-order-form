"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ORDER_STATUS_LABELS, ARTISAN_STAGE_LABELS, HANDLER_STAGE_LABELS } from "@/lib/constants";
import { getOrderPriority } from "@/lib/priority";
import type { RepairView } from "@/lib/types";
import { PriorityBadge } from "@/app/orders/_components/priority-badge";

async function fetchRepairs(): Promise<RepairView[]> {
  const response = await fetch("/api/repairs");
  if (!response.ok) throw new Error("Failed to load repairs");
  const data = await response.json();
  return data.repairs;
}

// "InProgress" is split into one column per handler stage (Accepted / Out for
// repair / Collected back). "Delivered to showroom" isn't one of them — reaching
// it flips the status straight to Ready. If the repair is with an artisan, their
// stage shows on its card.
const BOARD_COLUMNS: Array<{ key: string; label: string; match: (repair: RepairView) => boolean }> = [
  { key: "Pending", label: ORDER_STATUS_LABELS.Pending, match: (repair) => repair.status === "Pending" },
  {
    key: "Accepted",
    label: HANDLER_STAGE_LABELS.Accepted,
    match: (repair) => repair.status === "InProgress" && (repair.handlerStage ?? "Accepted") === "Accepted",
  },
  {
    key: "OutForRepair",
    label: HANDLER_STAGE_LABELS.OutForRepair,
    match: (repair) => repair.status === "InProgress" && repair.handlerStage === "OutForRepair",
  },
  {
    key: "CollectedBack",
    label: HANDLER_STAGE_LABELS.CollectedBack,
    match: (repair) => repair.status === "InProgress" && repair.handlerStage === "CollectedBack",
  },
  { key: "Ready", label: ORDER_STATUS_LABELS.Ready, match: (repair) => repair.status === "Ready" },
  { key: "Delivered", label: ORDER_STATUS_LABELS.Delivered, match: (repair) => repair.status === "Delivered" },
];

// Delivered repairs only pile up, so the board shows just the latest ones.
// The Table view (Status: Delivered) still lists them all.
const DELIVERED_LIMIT = 15;

function latestDelivered(repairs: RepairView[]): RepairView[] {
  return [...repairs]
    .sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? ""))
    .slice(0, DELIVERED_LIMIT);
}

export function RepairsBoard({ initialRepairs }: { initialRepairs: RepairView[] }) {
  const { data: repairs } = useQuery({
    queryKey: ["repairs"],
    queryFn: fetchRepairs,
    initialData: initialRepairs,
    // Every refresh re-downloads the whole list, so keep it to once a minute —
    // staleTime also stops switching back to the app from refetching sooner.
    refetchInterval: 60_000,
    staleTime: 60_000,
  });

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {BOARD_COLUMNS.map((column) => {
        const matching = repairs.filter(column.match);
        const columnRepairs = column.key === "Delivered" ? latestDelivered(matching) : matching;
        return (
          <div key={column.key} className="w-72 shrink-0 rounded-lg bg-zinc-50 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">{column.label}</h3>
              <span className="text-xs text-zinc-500">{matching.length}</span>
            </div>
            <div className="flex flex-col gap-2 p-2">
              {columnRepairs.map((repair) => (
                <Link
                  key={repair.repairNumber}
                  href={`/repairs/${repair.repairNumber}`}
                  className="block rounded-md border border-zinc-200 bg-white p-3 text-sm shadow-sm hover:border-brand dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="font-medium">RP-{repair.repairNumber}</p>
                    {repair.status !== "Delivered" && (
                      <PriorityBadge priority={getOrderPriority(repair.createdAt, repair.deliveryDate)} />
                    )}
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">{repair.customer.name}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {repair.items.map((item) => item.itemType).join(", ")} · Due{" "}
                    {new Date(repair.deliveryDate).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                    })}{" "}
                    · {repair.city}
                  </p>
                  {repair.status === "InProgress" && repair.assignedArtisan && (
                    <p className="mt-1 text-xs text-zinc-500">
                      Artisan: {ARTISAN_STAGE_LABELS[repair.artisanStage ?? "Accepted"]}
                    </p>
                  )}
                </Link>
              ))}
              {columnRepairs.length === 0 && <p className="px-1 py-4 text-center text-xs text-zinc-400">No repairs</p>}
              {matching.length > columnRepairs.length && (
                <p className="px-1 py-2 text-center text-xs text-zinc-500">
                  Latest {columnRepairs.length} of {matching.length} shown. See all in the Table view.
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
