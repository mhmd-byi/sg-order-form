"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ORDER_STATUS_LABELS, ARTISAN_STAGE_LABELS } from "@/lib/constants";
import { getOrderPriority } from "@/lib/priority";
import type { OrderView } from "@/lib/types";
import { PriorityBadge } from "./priority-badge";

async function fetchOrders(): Promise<OrderView[]> {
  const response = await fetch("/api/orders");
  if (!response.ok) throw new Error("Failed to load orders");
  const data = await response.json();
  return data.orders;
}

// The board splits "InProgress" into one column per artisan stage
// (Waiting to be accepted/Accepted/Started/Completed) so admin can see exactly where each order sits
// in the workshop, not just that it's "in progress" somewhere. "Dispatched"
// isn't one of these sub-columns: reaching it flips the order's top-level
// status straight to Ready, so it never appears as an InProgress order.
const BOARD_COLUMNS: Array<{ key: string; label: string; match: (order: OrderView) => boolean }> = [
  { key: "Pending", label: ORDER_STATUS_LABELS.Pending, match: (order) => order.status === "Pending" },
  {
    key: "WaitingToAccept",
    label: ARTISAN_STAGE_LABELS.WaitingToAccept,
    match: (order) => order.status === "InProgress" && order.artisanStage === "WaitingToAccept",
  },
  {
    key: "Accepted",
    label: ARTISAN_STAGE_LABELS.Accepted,
    match: (order) => order.status === "InProgress" && (order.artisanStage ?? "Accepted") === "Accepted",
  },
  {
    key: "Started",
    label: ARTISAN_STAGE_LABELS.Started,
    match: (order) => order.status === "InProgress" && order.artisanStage === "Started",
  },
  {
    key: "Completed",
    label: ARTISAN_STAGE_LABELS.Completed,
    match: (order) => order.status === "InProgress" && order.artisanStage === "Completed",
  },
  { key: "Ready", label: ORDER_STATUS_LABELS.Ready, match: (order) => order.status === "Ready" },
  { key: "Delivered", label: ORDER_STATUS_LABELS.Delivered, match: (order) => order.status === "Delivered" },
];

// Delivered orders only pile up, so the board shows just the latest ones.
// The Table view (Status: Delivered) still lists them all.
const DELIVERED_LIMIT = 15;

function latestDelivered(orders: OrderView[]): OrderView[] {
  return [...orders]
    .sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? ""))
    .slice(0, DELIVERED_LIMIT);
}

export function KanbanBoard({ initialOrders }: { initialOrders: OrderView[] }) {
  const { data: orders } = useQuery({
    queryKey: ["orders"],
    queryFn: fetchOrders,
    initialData: initialOrders,
    // Every refresh re-downloads the whole list, so keep it to once a minute —
    // staleTime also stops switching back to the app from refetching sooner.
    refetchInterval: 60_000,
    staleTime: 60_000,
  });

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {BOARD_COLUMNS.map((column) => {
        const matching = orders.filter(column.match);
        const columnOrders = column.key === "Delivered" ? latestDelivered(matching) : matching;
        return (
          <div key={column.key} className="w-72 shrink-0 rounded-lg bg-zinc-50 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">{column.label}</h3>
              <span className="text-xs text-zinc-500">{matching.length}</span>
            </div>
            <div className="flex flex-col gap-2 p-2">
              {columnOrders.map((order) => (
                <Link
                  key={order.orderNumber}
                  href={`/orders/${order.orderNumber}`}
                  className="block rounded-md border border-zinc-200 bg-white p-3 text-sm shadow-sm hover:border-brand dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="font-medium">SG-{order.orderNumber}</p>
                    {order.status !== "Delivered" && (
                      <PriorityBadge priority={getOrderPriority(order.createdAt, order.deliveryDate)} />
                    )}
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">{order.customer.name}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Due{" "}
                    {new Date(order.deliveryDate).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                    })}{" "}
                    · {order.city}
                  </p>
                </Link>
              ))}
              {columnOrders.length === 0 && <p className="px-1 py-4 text-center text-xs text-zinc-400">No orders</p>}
              {matching.length > columnOrders.length && (
                <p className="px-1 py-2 text-center text-xs text-zinc-500">
                  Latest {columnOrders.length} of {matching.length} shown. See all in the Table view.
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
