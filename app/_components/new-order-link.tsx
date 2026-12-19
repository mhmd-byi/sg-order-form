"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// The header's "new" button follows whichever tab (Orders or Repairs) is open.
export function NewOrderLink() {
  const pathname = usePathname();
  const inRepairs = pathname === "/repairs" || pathname.startsWith("/repairs/");

  return (
    <Link
      href={inRepairs ? "/repairs/new" : "/orders/new"}
      className="hover:underline"
    >
      {inRepairs ? "New Repair" : "New Order"}
    </Link>
  );
}
