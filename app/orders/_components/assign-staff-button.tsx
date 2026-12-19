"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { JOB_KINDS, type JobKind } from "@/lib/job-kind";

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";

// Picks who a job is assigned to: an artisan (orders and repairs) or a handler (repairs).
export function AssignStaffButton({
  orderNumber,
  people,
  currentId,
  role = "artisan",
  kind = "order",
}: {
  // The order's number, or the repair's when kind is "repair".
  orderNumber: number;
  people: { id: string; name: string }[];
  currentId?: string;
  role?: "artisan" | "handler";
  kind?: JobKind;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [personId, setPersonId] = useState(currentId ?? "");
  const isReassign = !!currentId;
  const article = role === "handler" ? "a" : "an";

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`${JOB_KINDS[kind].apiPath}/${orderNumber}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [role === "handler" ? "assignedHandler" : "assignedArtisan"]: personId }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? `Failed to assign ${role}`);
      }
    },
    onSuccess: () => {
      toast.success(isReassign ? `${role === "handler" ? "Handler" : "Artisan"} changed` : `${JOB_KINDS[kind].label} assigned`);
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90"
      >
        {isReassign ? `Change ${role}` : `Assign to ${role}`}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
      <select value={personId} onChange={(e) => setPersonId(e.target.value)} className={inputClass}>
        <option value="">Select {article} {role}</option>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </select>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending || !personId || personId === currentId}
          className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {mutation.isPending ? "Saving…" : isReassign ? "Confirm change" : "Confirm assign"}
        </button>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
