"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { JOB_KINDS, type JobKind } from "@/lib/job-kind";

export function DeleteOrderButton({
  orderNumber,
  variant = "button",
  kind = "order",
}: {
  // The order's number, or the repair's when kind is "repair".
  orderNumber: number;
  variant?: "button" | "link";
  kind?: JobKind;
}) {
  const { apiPath, listPath, prefix, label, queryKey } = JOB_KINDS[kind];
  const router = useRouter();
  const queryClient = useQueryClient();

  const deleteOrder = useMutation({
    mutationFn: async () => {
      const response = await fetch(`${apiPath}/${orderNumber}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? `Failed to delete ${label.toLowerCase()}`);
      }
    },
    onSuccess: () => {
      toast.success(`${label} ${prefix}${orderNumber} deleted`);
      // Drops the board's saved list and kept pages, so the order disappears right away.
      queryClient.removeQueries({ queryKey: [queryKey] });
      router.replace(listPath);
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function handleClick() {
    if (window.confirm(`Delete ${label.toLowerCase()} ${prefix}${orderNumber}? It will be removed from all lists.`)) {
      deleteOrder.mutate();
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={deleteOrder.isPending}
      className={
        variant === "link"
          ? "text-red-600 hover:underline disabled:opacity-60"
          : "rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:hover:bg-red-950"
      }
    >
      {deleteOrder.isPending ? "Deleting…" : "Delete"}
    </button>
  );
}
