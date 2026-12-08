"use client";

import { useOffline } from "next/offline";

// Shown while the phone has no connection. Page loads started meanwhile are
// held and retried automatically once it returns (experimental.useOffline).
export function OfflineBanner() {
  const isOffline = useOffline();

  if (!isOffline) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-1.5 text-center text-sm font-medium text-white print:hidden"
    >
      No internet — waiting for connection…
    </div>
  );
}
