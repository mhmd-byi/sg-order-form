import Link from "next/link";
import Form from "next/form";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasRole } from "@/lib/roles";
import { CITIES } from "@/lib/constants";
import {
  buildReport,
  monthPresets,
  parseReportFilters,
  type PeriodSummary,
  type ReportFilters,
  type StaffReportRow,
} from "@/lib/reports";

const th = "px-3 py-2 text-left font-medium whitespace-nowrap text-zinc-600 dark:text-zinc-400";
const td = "px-3 py-2 align-top";
const inputClass =
  "rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";
const tableWrap = "overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800";

function formatDay(day?: string) {
  return day
    ? new Date(day).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
    : "—";
}

function rupees(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function reportQuery(filters: ReportFilters) {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.city) params.set("city", filters.city);
  return params.toString();
}

function SummaryCard({ title, summary, advances }: { title: string; summary: PeriodSummary; advances: string }) {
  const stats: Array<[string, number]> = [
    ["New in this period", summary.created],
    ["Delivered in this period", summary.delivered],
    ["Delivered late", summary.deliveredLate],
    ["Open right now", summary.openNow],
    ["Overdue right now", summary.overdueNow],
  ];
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
        {stats.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
        <dt className="text-zinc-600 dark:text-zinc-400">Advances received</dt>
        <dd className="text-right font-medium">{advances}</dd>
      </dl>
    </div>
  );
}

function StaffTable({ title, rows, withOrders }: { title: string; rows: StaffReportRow[]; withOrders: boolean }) {
  return (
    <div>
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className={tableWrap}>
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 dark:bg-zinc-900">
            <tr>
              <th className={th}>Name</th>
              {withOrders && <th className={th}>Orders</th>}
              <th className={th}>Repairs</th>
              <th className={th}>Avg days</th>
              <th className={th}>Late</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className="border-t border-zinc-100 dark:border-zinc-800">
                <td className={td}>{row.name}</td>
                {withOrders && <td className={td}>{row.orders}</td>}
                <td className={td}>{row.repairs}</td>
                <td className={td}>{row.averageDays}</td>
                <td className={td}>{row.late}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={withOrders ? 5 : 4} className="px-3 py-6 text-center text-zinc-500">
                  Nothing delivered in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Delivered({ day, late }: { day?: string; late?: boolean }) {
  return (
    <>
      {formatDay(day)}
      {late && <span className="ml-1 font-medium text-red-600 dark:text-red-400">· Late</span>}
    </>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!hasRole(session, "admin")) {
    redirect("/orders");
  }

  const filters = parseReportFilters(await searchParams);
  const report = await buildReport(filters);
  const presets = monthPresets();
  const query = reportQuery(filters);
  const { orders, repairs } = report;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Reports</h1>
        <a
          href={`/api/reports/export?${query}`}
          download
          className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90"
        >
          Download Excel
        </a>
      </div>

      {/* Keyed by the filters so the inputs show the new dates after a quick link. */}
      <Form key={query} action="/reports" className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium">From</span>
          <input type="date" name="from" defaultValue={filters.from} required className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">To</span>
          <input type="date" name="to" defaultValue={filters.to} required className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">City</span>
          <select name="city" defaultValue={filters.city ?? ""} className={inputClass}>
            <option value="">All cities</option>
            {CITIES.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Show
        </button>
      </Form>
      <p className="mt-2 mb-6 text-sm text-zinc-500">
        <Link href={`/reports?${reportQuery({ ...presets.thisMonth, city: filters.city })}`} className="text-brand hover:underline">
          This month
        </Link>
        {" · "}
        <Link href={`/reports?${reportQuery({ ...presets.lastMonth, city: filters.city })}`} className="text-brand hover:underline">
          Last month
        </Link>
      </p>

      <section className="mb-8 grid gap-4 sm:grid-cols-2">
        <SummaryCard
          title="Orders"
          summary={orders}
          advances={`${rupees(orders.advanceCash)} cash · ${rupees(orders.advanceUpi)} UPI · ${orders.advanceGoldGrams} g gold`}
        />
        <SummaryCard title="Repairs" summary={repairs} advances={rupees(repairs.advanceAmount)} />
      </section>

      <section className="mb-8 grid gap-6 lg:grid-cols-2">
        <StaffTable title="Artisans" rows={report.artisans} withOrders />
        <StaffTable title="Handlers" rows={report.handlers} withOrders={false} />
      </section>

      <section className="mb-8">
        <h2 className="mb-2 font-semibold">Orders created in this period ({report.orderRows.length})</h2>
        <div className={tableWrap}>
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-900">
              <tr>
                <th className={th}>Order</th>
                <th className={th}>Date</th>
                <th className={th}>Customer</th>
                <th className={th}>City</th>
                <th className={th}>Items</th>
                <th className={th}>Status</th>
                <th className={th}>Artisan</th>
                <th className={th}>Due</th>
                <th className={th}>Delivered</th>
              </tr>
            </thead>
            <tbody>
              {report.orderRows.map((row) => (
                <tr key={row.orderNumber} className="border-t border-zinc-100 dark:border-zinc-800">
                  <td className={`${td} whitespace-nowrap`}>
                    <Link href={`/orders/${row.orderNumber}`} className="font-medium text-brand hover:underline">
                      SG-{row.orderNumber}
                    </Link>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{formatDay(row.createdOn)}</td>
                  <td className={td}>{row.customer}</td>
                  <td className={td}>{row.city}</td>
                  <td className={`${td} min-w-48`}>{row.items}</td>
                  <td className={`${td} whitespace-nowrap`}>{row.status}</td>
                  <td className={td}>{row.artisan || "—"}</td>
                  <td className={`${td} whitespace-nowrap`}>{formatDay(row.dueOn)}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    <Delivered day={row.deliveredOn} late={row.late} />
                  </td>
                </tr>
              ))}
              {report.orderRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-zinc-500">
                    No orders created in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Repairs created in this period ({report.repairRows.length})</h2>
        <div className={tableWrap}>
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-900">
              <tr>
                <th className={th}>Repair</th>
                <th className={th}>Date</th>
                <th className={th}>Customer</th>
                <th className={th}>City</th>
                <th className={th}>Items</th>
                <th className={th}>Status</th>
                <th className={th}>Handler</th>
                <th className={th}>Due</th>
                <th className={th}>Delivered</th>
              </tr>
            </thead>
            <tbody>
              {report.repairRows.map((row) => (
                <tr key={row.repairNumber} className="border-t border-zinc-100 dark:border-zinc-800">
                  <td className={`${td} whitespace-nowrap`}>
                    <Link href={`/repairs/${row.repairNumber}`} className="font-medium text-brand hover:underline">
                      RP-{row.repairNumber}
                    </Link>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{formatDay(row.createdOn)}</td>
                  <td className={td}>{row.customer}</td>
                  <td className={td}>{row.city}</td>
                  <td className={`${td} min-w-48`}>{row.items}</td>
                  <td className={`${td} whitespace-nowrap`}>{row.status}</td>
                  <td className={td}>{row.handler || "—"}</td>
                  <td className={`${td} whitespace-nowrap`}>{formatDay(row.dueOn)}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    <Delivered day={row.deliveredOn} late={row.late} />
                  </td>
                </tr>
              ))}
              {report.repairRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-zinc-500">
                    No repairs created in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-zinc-500">
        &quot;Delivered&quot; counts work handed over in this period, even if it was created earlier. &quot;Overdue&quot;
        is work still Pending or In progress after its delivery date. Artisan and handler numbers cover work delivered
        in this period.
      </p>
    </main>
  );
}
