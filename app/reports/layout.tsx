import type { ReactNode } from "react";
import { AppHeader } from "@/app/_components/app-header";

// As in orders: the header stays on screen while loading.tsx shows.
export default function ReportsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <AppHeader />
      {children}
    </div>
  );
}
