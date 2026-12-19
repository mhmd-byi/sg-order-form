"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { JOB_KINDS, type JobKind } from "@/lib/job-kind";

export function StageActionButton({
  orderNumber,
  targetStage,
  label,
  kind = "order",
  stageKey = "artisanStage",
}: {
  // The order's number, or the repair's when kind is "repair".
  orderNumber: number;
  // The stage to move to, sent under stageKey (an artisan's stage, or a handler's on a repair).
  targetStage: string;
  label: string;
  kind?: JobKind;
  stageKey?: "artisanStage" | "handlerStage";
}) {
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`${JOB_KINDS[kind].apiPath}/${orderNumber}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [stageKey]: targetStage }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to update stage");
      }
    },
    onSuccess: () => {
      toast.success(label);
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {mutation.isPending ? "Updating…" : label}
    </button>
  );
}
