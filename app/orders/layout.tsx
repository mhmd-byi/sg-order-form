import type { ReactNode } from "react";
import { AppHeader } from "@/app/_components/app-header";

// The header lives here rather than in each page so it stays on screen while a
// page's loading.tsx skeleton shows — and isn't re-sent on every navigation.
export default function OrdersLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <AppHeader />
      {children}
    </div>
  );
}
