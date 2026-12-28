"use client";

import { useEffect } from "react";

type Copies = "both" | "customer" | "showroom";

const OPTIONS: Array<{ copies: Copies; label: string }> = [
  { copies: "both", label: "Print both copies" },
  { copies: "customer", label: "Print customer copy" },
  { copies: "showroom", label: "Print showroom copy" },
];

// Prints both halves of the sheet, or just one. The choice is put on <html> as
// data-print-copies, which the print styles in PrintSheet read. It is left in
// place after printing (phones finish printing after window.print() returns),
// and each button sets it again.
export function PrintCopyButtons() {
  useEffect(() => () => void delete document.documentElement.dataset.printCopies, []);

  return (
    <>
      {OPTIONS.map(({ copies, label }) => (
        <button
          key={copies}
          type="button"
          onClick={() => {
            document.documentElement.dataset.printCopies = copies;
            window.print();
          }}
          className={
            copies === "both"
              ? "rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90"
              : "rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-900"
          }
        >
          {label}
        </button>
      ))}
    </>
  );
}
