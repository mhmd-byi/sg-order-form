import writeXlsxFile, { type Cell, type Row } from "write-excel-file/node";
import type { Report, StaffReportRow } from "@/lib/reports";

// The report as an Excel workbook: a Summary sheet, then one sheet per list.
// Days are written as real Excel dates (midnight UTC of the day, which is how
// the library counts), so they sort and filter as dates.

const DATE_FORMAT = "dd mmm yyyy";

function header(...titles: string[]): Row {
  return titles.map((value) => ({ value, fontWeight: "bold" as const }));
}

function day(value?: string): Cell {
  return value ? { value: new Date(value), type: Date, format: DATE_FORMAT } : null;
}

function yesNo(value?: boolean): Cell {
  return value === undefined ? null : value ? "Yes" : "No";
}

function formatDay(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

function widths(...characters: number[]) {
  return characters.map((width) => ({ width }));
}

// Filter buttons over the header row, covering every data row below it.
function filterRange(data: Row[]) {
  return { from: { row: 1, column: 1 }, to: { row: data.length, column: data[0].length } };
}

function staffSheet(title: string, rows: StaffReportRow[], withOrders: boolean): Row[] {
  return [
    header(title, ...(withOrders ? ["Orders delivered"] : []), "Repairs delivered", "Average days", "Delivered late"),
    ...rows.map((row) => [
      row.name,
      ...(withOrders ? [row.orders] : []),
      row.repairs,
      row.averageDays,
      row.late,
    ]),
  ];
}

export async function reportWorkbook(report: Report): Promise<ArrayBuffer> {
  const { filters, orders, repairs } = report;

  const summary: Row[] = [
    [{ value: "Saifee Gold report", fontWeight: "bold" }],
    ["Period", `${formatDay(filters.from)} to ${formatDay(filters.to)}`],
    ["City", filters.city ?? "All cities"],
    [null],
    header("", "Orders", "Repairs"),
    ["New in this period", orders.created, repairs.created],
    ["Delivered in this period", orders.delivered, repairs.delivered],
    ["Delivered late", orders.deliveredLate, repairs.deliveredLate],
    ["Open right now", orders.openNow, repairs.openNow],
    ["Overdue right now", orders.overdueNow, repairs.overdueNow],
    [null],
    header("Advances received in this period"),
    ["Orders: cash (₹)", orders.advanceCash],
    ["Orders: UPI (₹)", orders.advanceUpi],
    ["Orders: gold (g)", orders.advanceGoldGrams],
    ["Repairs (₹)", repairs.advanceAmount],
  ];

  const orderSheet: Row[] = [
    header(
      "Order no",
      "Order date",
      "City",
      "Customer",
      "Phone",
      "Items",
      "Status",
      "Artisan",
      "Delivery date",
      "Delivered on",
      "Days taken",
      "Late",
      "Advance cash (₹)",
      "Advance UPI (₹)",
      "Advance gold (g)",
    ),
    ...report.orderRows.map((row): Row => [
      `SG-${row.orderNumber}`,
      day(row.createdOn),
      row.city,
      row.customer,
      row.phone,
      row.items,
      row.status,
      row.artisan,
      day(row.dueOn),
      day(row.deliveredOn),
      row.daysTaken ?? null,
      yesNo(row.late),
      row.advanceCash ?? null,
      row.advanceUpi ?? null,
      row.advanceGoldGrams ?? null,
    ]),
  ];

  const repairSheet: Row[] = [
    header(
      "Repair no",
      "Date",
      "City",
      "Customer",
      "Phone",
      "Items",
      "Status",
      "Handler",
      "Artisan",
      "Delivery date",
      "Delivered on",
      "Days taken",
      "Late",
      "Advance (₹)",
    ),
    ...report.repairRows.map((row): Row => [
      `RP-${row.repairNumber}`,
      day(row.createdOn),
      row.city,
      row.customer,
      row.phone,
      row.items,
      row.status,
      row.handler,
      row.artisan,
      day(row.dueOn),
      day(row.deliveredOn),
      row.daysTaken ?? null,
      yesNo(row.late),
      row.advance ?? null,
    ]),
  ];

  const list = { stickyRowsCount: 1 };
  return writeXlsxFile([
    { sheet: "Summary", data: summary, columns: widths(32, 14, 14) },
    {
      sheet: "Orders",
      data: orderSheet,
      columns: widths(10, 13, 9, 22, 14, 44, 12, 18, 13, 13, 10, 6, 15, 15, 15),
      autoFilter: filterRange(orderSheet),
      ...list,
    },
    {
      sheet: "Repairs",
      data: repairSheet,
      columns: widths(10, 13, 9, 22, 14, 50, 12, 18, 18, 13, 13, 10, 6, 12),
      autoFilter: filterRange(repairSheet),
      ...list,
    },
    { sheet: "Artisans", data: staffSheet("Artisan", report.artisans, true), columns: widths(22, 16, 17, 13, 14), ...list },
    { sheet: "Handlers", data: staffSheet("Handler", report.handlers, false), columns: widths(22, 17, 13, 14), ...list },
  ]).toArrayBuffer();
}
