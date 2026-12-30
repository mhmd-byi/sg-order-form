import Image from "next/image";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { canManage, canSeeOrders, hasRole } from "@/lib/roles";
import { LogoutButton } from "./logout-button";
import { BottomNav } from "./bottom-nav";
import { NewOrderLink } from "./new-order-link";

export async function AppHeader() {
  const session = await getSession();
  const isAdmin = hasRole(session, "admin");
  // Only admin and staff create orders and repairs.
  const canCreateOrders = canManage(session);
  // Someone who is only a handler works with repairs alone: that's their home.
  const repairsOnly = !!session && !canSeeOrders(session);
  const homeHref = repairsOnly ? "/repairs" : "/orders";

  return (
    <>
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4 print:hidden dark:border-zinc-800 dark:bg-zinc-950">
        <Link href={homeHref}>
          {/* width/height match the 36px display size so phones fetch a small copy, not the 935px original. */}
          <Image src="/logo.png" alt="Saifee Gold" width={126} height={36} className="h-9 w-auto" />
        </Link>
        <nav className="hidden items-center gap-4 text-sm sm:flex">
          <Link href={homeHref} className="hover:underline">
            {repairsOnly ? "Repairs" : "Orders"}
          </Link>
          {canCreateOrders && <NewOrderLink />}
          {isAdmin && (
            <Link href="/reports" className="hover:underline">
              Reports
            </Link>
          )}
          {isAdmin && (
            <Link href="/users" className="hover:underline">
              Users
            </Link>
          )}
          <LogoutButton />
        </nav>
        <div className="sm:hidden">
          <LogoutButton />
        </div>
      </header>
      <BottomNav isAdmin={isAdmin} repairsOnly={repairsOnly} canCreateOrders={canCreateOrders} />
    </>
  );
}
