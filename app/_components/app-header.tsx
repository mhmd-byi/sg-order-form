import Image from "next/image";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { LogoutButton } from "./logout-button";
import { BottomNav } from "./bottom-nav";
import { NewOrderLink } from "./new-order-link";

export async function AppHeader() {
  const session = await getSession();
  const isAdmin = session?.role === "admin";
  const isHandler = session?.role === "handler";
  // Only admin and staff create orders and repairs.
  const canCreateOrders = session?.role === "admin" || session?.role === "staff";
  // A handler's home is the repairs list: they never see orders.
  const homeHref = isHandler ? "/repairs" : "/orders";

  return (
    <>
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4 print:hidden dark:border-zinc-800 dark:bg-zinc-950">
        <Link href={homeHref}>
          {/* width/height match the 36px display size so phones fetch a small copy, not the 935px original. */}
          <Image src="/logo.png" alt="Saifee Gold" width={126} height={36} className="h-9 w-auto" />
        </Link>
        <nav className="hidden items-center gap-4 text-sm sm:flex">
          <Link href={homeHref} className="hover:underline">
            {isHandler ? "Repairs" : "Orders"}
          </Link>
          {canCreateOrders && <NewOrderLink />}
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
      <BottomNav isAdmin={isAdmin} isHandler={isHandler} canCreateOrders={canCreateOrders} />
    </>
  );
}
