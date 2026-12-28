"use client";

import { useState } from "react";
import Link from "next/link";
import { ARTISAN_STAGE_LABELS, HANDLER_STAGE_LABELS } from "@/lib/constants";
import type { RepairView } from "@/lib/types";
import { StatusBadge } from "@/app/orders/_components/status-badge";
import { OrderPhotosButton } from "@/app/orders/_components/order-photos-button";

// The repairs assigned to a handler or an artisan (staffId), with their own
// stage on each: the handler's if they're its handler, else the artisan's.
export function AssignedRepairsView({ repairs, staffId }: { repairs: RepairView[]; staffId: string }) {
  const [tab, setTab] = useState<"current" | "past">("current");

  const currentRepairs = repairs.filter((r) => r.status === "InProgress");
  const pastRepairs = repairs.filter((r) => r.status === "Ready" || r.status === "Delivered");
  const visibleRepairs = tab === "current" ? currentRepairs : pastRepairs;

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {(
          [
            ["current", `Current (${currentRepairs.length})`],
            ["past", `Past (${pastRepairs.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              tab === value
                ? "bg-brand text-brand-foreground"
                : "border border-zinc-300 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-zinc-600 dark:text-zinc-400">Repair #</th>
              <th className="px-4 py-3 text-left font-medium text-zinc-600 dark:text-zinc-400">Date</th>
              <th className="px-4 py-3 text-left font-medium text-zinc-600 dark:text-zinc-400">Delivery Date</th>
              <th className="px-4 py-3 text-left font-medium text-zinc-600 dark:text-zinc-400">Status</th>
              <th className="px-4 py-3 text-left font-medium text-zinc-600 dark:text-zinc-400">Stage</th>
              <th className="px-4 py-3 text-left font-medium text-zinc-600 dark:text-zinc-400"></th>
            </tr>
          </thead>
          <tbody>
            {visibleRepairs.map((repair) => (
              <tr key={repair.repairNumber} className="border-t border-zinc-100 dark:border-zinc-800">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <span className="whitespace-nowrap font-medium">RP-{repair.repairNumber}</span>
                    <OrderPhotosButton orderNumber={repair.repairNumber} urls={repair.items.flatMap((item) => item.photoUrls)} kind="repair" />
                  </div>
                </td>
                <td className="px-4 py-3">
                  {new Date(repair.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td className="px-4 py-3">
                  {new Date(repair.deliveryDate).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={repair.status} />
                </td>
                <td className="px-4 py-3">
                  {repair.status !== "InProgress" ? (
                    <span className="text-zinc-400">—</span>
                  ) : repair.assignedHandler === staffId ? (
                    HANDLER_STAGE_LABELS[repair.handlerStage ?? "Accepted"]
                  ) : (
                    ARTISAN_STAGE_LABELS[repair.artisanStage ?? "Accepted"]
                  )}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/repairs/${repair.repairNumber}/docket`} className="text-brand hover:underline">
                    View docket
                  </Link>
                </td>
              </tr>
            ))}
            {visibleRepairs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  {tab === "current" ? "No current repairs." : "No past repairs."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
