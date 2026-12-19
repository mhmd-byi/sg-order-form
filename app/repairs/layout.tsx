import type { ReactNode } from "react";
import { AppHeader } from "@/app/_components/app-header";

// Same as the orders layout: the header stays on screen while a page loads.
export default function RepairsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <AppHeader />
      {children}
    </div>
  );
}
