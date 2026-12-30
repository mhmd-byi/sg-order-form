"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartColumn, ClipboardList, CirclePlus, Users, Wrench } from "lucide-react";

const ORDERS_NAV_ITEM = { href: "/orders", label: "Orders", icon: ClipboardList };
const REPAIRS_NAV_ITEM = { href: "/repairs", label: "Repairs", icon: Wrench };
const NEW_ORDER_NAV_ITEM = { href: "/orders/new", label: "New Order", icon: CirclePlus };
// Shorter than the header's "New Repair Order" so the label fits on a phone.
const NEW_REPAIR_NAV_ITEM = { href: "/repairs/new", label: "New Repair", icon: CirclePlus };
const REPORTS_NAV_ITEM = { href: "/reports", label: "Reports", icon: ChartColumn };
const ADMIN_NAV_ITEM = { href: "/users", label: "Users", icon: Users };

export function BottomNav({
  isAdmin,
  repairsOnly,
  canCreateOrders,
}: {
  isAdmin: boolean;
  repairsOnly: boolean;
  canCreateOrders: boolean;
}) {
  const pathname = usePathname();
  // The "new" item follows whichever tab is active.
  const inRepairs = pathname === "/repairs" || pathname.startsWith("/repairs/");
  const items = [
    // Someone who is only a handler works with repairs alone.
    repairsOnly ? REPAIRS_NAV_ITEM : ORDERS_NAV_ITEM,
    ...(canCreateOrders ? [inRepairs ? NEW_REPAIR_NAV_ITEM : NEW_ORDER_NAV_ITEM] : []),
    ...(isAdmin ? [REPORTS_NAV_ITEM, ADMIN_NAV_ITEM] : []),
  ];

  // Match the item whose href is the longest matching path segment prefix,
  // so e.g. /orders/778 highlights "Orders" rather than nothing, and
  // /orders/new highlights "New Order" rather than also matching "Orders".
  const activeHref = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] print:hidden sm:hidden dark:border-zinc-800 dark:bg-zinc-950">
      {items.map(({ href, label, icon: Icon }) => {
        const isActive = href === activeHref;
        return (
          <Link
            key={href}
            href={href}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${
              isActive ? "text-brand" : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
