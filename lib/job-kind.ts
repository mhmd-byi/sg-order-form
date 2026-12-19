export type JobKind = "order" | "repair";

// Orders and repairs share one workflow (status, artisan stages, comments) and
// the same action buttons. This is what differs between them: where they live,
// how their numbers read, and what they're called on screen.
export const JOB_KINDS: Record<
  JobKind,
  { apiPath: string; listPath: string; prefix: string; label: string; queryKey: string }
> = {
  order: { apiPath: "/api/orders", listPath: "/orders", prefix: "SG-", label: "Order", queryKey: "orders" },
  repair: { apiPath: "/api/repairs", listPath: "/repairs", prefix: "RP-", label: "Repair", queryKey: "repairs" },
};
