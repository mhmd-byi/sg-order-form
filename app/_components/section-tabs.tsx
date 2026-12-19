import Link from "next/link";

const TABS = [
  { key: "orders", href: "/orders", label: "Orders" },
  { key: "repairs", href: "/repairs", label: "Repairs" },
] as const;

// The page title, as two tabs: the open one reads as the heading.
// Handlers only work with repairs, so they get the Repairs tab alone.
export function SectionTabs({
  active,
  hideOrders = false,
}: {
  active: (typeof TABS)[number]["key"];
  hideOrders?: boolean;
}) {
  return (
    <nav className="mb-6 flex items-center gap-6">
      {TABS.filter((tab) => !(hideOrders && tab.key === "orders")).map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? "page" : undefined}
          className={`border-b-2 pb-1 text-xl font-semibold ${
            tab.key === active
              ? "border-brand"
              : "border-transparent text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
