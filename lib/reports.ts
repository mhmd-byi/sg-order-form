import { connectDB } from "@/lib/db";
import { OrderModel, ORDER_LIST_PROJECTION } from "@/lib/models/order";
import { RepairModel, REPAIR_LIST_PROJECTION } from "@/lib/models/repair";
import { StaffModel } from "@/lib/models/staff";
import { toOrderView, toRepairView } from "@/lib/serialize";
import { CITIES, ORDER_STATUS_LABELS, type City } from "@/lib/constants";

// The admin Reports page and its Excel download both come from buildReport().
//
// Days are counted in Indian time: a day starts at midnight IST, not UTC.
// Delivery and advance dates are saved as the picked day at 00:00 UTC, so
// their first 10 characters already are that day.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REMOVED_USER = "(removed user)";

/** The day (YYYY-MM-DD) a moment falls on in India. */
export function istDay(value: string | Date): string {
  return new Date(new Date(value).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// A real YYYY-MM-DD day: JavaScript would quietly turn "2026-02-31" into 3 March.
function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(toDay) - Date.parse(fromDay)) / DAY_MS);
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export interface ReportFilters {
  from: string; // first day, YYYY-MM-DD
  to: string; // last day, included
  city?: City; // every city when absent
}

/** This month so far and the whole of last month, for the quick links. */
export function monthPresets(now = new Date()): { thisMonth: ReportFilters; lastMonth: ReportFilters } {
  const today = istDay(now);
  const [year, month] = today.split("-").map(Number);
  // Day 0 of this month is the last day of last month.
  const lastMonthEnd = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
  return {
    thisMonth: { from: `${today.slice(0, 8)}01`, to: today },
    lastMonth: { from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
  };
}

/** Filters from the URL. A missing or invalid date falls back to this month so far. */
export function parseReportFilters(
  params: Record<string, string | string[] | undefined>,
  now = new Date(),
): ReportFilters {
  const { thisMonth } = monthPresets(now);
  const from = isDay(params.from) ? params.from : thisMonth.from;
  const to = isDay(params.to) ? params.to : thisMonth.to;
  const city = CITIES.find((c) => c === params.city);
  return from <= to ? { from, to, city } : { from: to, to: from, city };
}

export interface PeriodSummary {
  created: number; // new in the period
  delivered: number; // handed to the customer in the period
  deliveredLate: number; // of those, after their delivery date
  openNow: number; // not delivered yet, as of today
  overdueNow: number; // Pending or In progress past their delivery date, as of today
}

interface Delivery {
  deliveredOn?: string;
  daysTaken?: number; // order day to delivery day
  late?: boolean;
}

export interface OrderReportRow extends Delivery {
  orderNumber: number;
  createdOn: string;
  city: City;
  customer: string;
  phone: string;
  items: string;
  status: string;
  artisan: string;
  dueOn: string;
  advanceCash?: number;
  advanceUpi?: number;
  advanceGoldGrams?: number;
}

export interface RepairReportRow extends Delivery {
  repairNumber: number;
  createdOn: string;
  city: City;
  customer: string;
  phone: string;
  items: string;
  status: string;
  handler: string;
  artisan: string;
  dueOn: string;
  advance?: number;
}

// One artisan or handler: the work delivered in the period that was theirs.
export interface StaffReportRow {
  name: string;
  orders: number;
  repairs: number;
  averageDays: number;
  late: number;
}

export interface Report {
  filters: ReportFilters;
  orders: PeriodSummary & { advanceCash: number; advanceUpi: number; advanceGoldGrams: number };
  repairs: PeriodSummary & { advanceAmount: number };
  // Everything created in the period, oldest first.
  orderRows: OrderReportRow[];
  repairRows: RepairReportRow[];
  artisans: StaffReportRow[];
  handlers: StaffReportRow[];
}

function deliveryOf(view: { createdAt: string; deliveryDate: string; deliveredAt?: string }): Delivery {
  if (!view.deliveredAt) return {};
  const deliveredOn = istDay(view.deliveredAt);
  return {
    deliveredOn,
    daysTaken: daysBetween(istDay(view.createdAt), deliveredOn),
    late: deliveredOn > view.deliveryDate.slice(0, 10),
  };
}

function summarize(created: number, delivered: Delivery[], openNow: number, overdueNow: number): PeriodSummary {
  return {
    created,
    delivered: delivered.length,
    deliveredLate: delivered.filter((delivery) => delivery.late).length,
    openNow,
    overdueNow,
  };
}

type Job = { staffId?: string; kind: "orders" | "repairs"; delivery: Delivery };

function staffRows(jobs: Job[], nameOf: (id: string) => string): StaffReportRow[] {
  const rows = new Map<string, StaffReportRow & { totalDays: number }>();
  for (const { staffId, kind, delivery } of jobs) {
    if (!staffId) continue;
    const row = rows.get(staffId) ?? { name: nameOf(staffId), orders: 0, repairs: 0, averageDays: 0, late: 0, totalDays: 0 };
    row[kind] += 1;
    row.totalDays += delivery.daysTaken ?? 0;
    if (delivery.late) row.late += 1;
    rows.set(staffId, row);
  }
  return [...rows.values()]
    .map(({ totalDays, ...row }) => ({ ...row, averageDays: round(totalDays / (row.orders + row.repairs), 1) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function sum(values: Array<number | null | undefined>, places: number): number {
  return round(values.reduce<number>((total, value) => total + (value ?? 0), 0), places);
}

export async function buildReport(filters: ReportFilters, now = new Date()): Promise<Report> {
  const inPeriod = {
    $gte: new Date(`${filters.from}T00:00:00+05:30`),
    $lt: new Date(new Date(`${filters.to}T00:00:00+05:30`).getTime() + DAY_MS),
  };
  const where = filters.city ? { city: filters.city } : {};
  // Delivered before deliveredAt was recorded? Its last update stands in, as on the board.
  const deliveredInPeriod = {
    ...where,
    status: "Delivered",
    $or: [{ deliveredAt: inPeriod }, { deliveredAt: null, updatedAt: inPeriod }],
  };
  const open = { ...where, status: { $ne: "Delivered" } };
  // Ready work is only waiting for the customer to collect it, so it isn't overdue.
  const overdue = { ...where, status: { $in: ["Pending", "InProgress"] }, deliveryDate: { $lt: new Date(istDay(now)) } };
  const advanceInPeriod = { ...where, "advancePayment.date": inPeriod };

  await connectDB();
  const [
    ordersCreated,
    ordersDelivered,
    ordersOpen,
    ordersOverdue,
    orderAdvances,
    repairsCreated,
    repairsDelivered,
    repairsOpen,
    repairsOverdue,
    repairAdvances,
    staff,
  ] = await Promise.all([
    OrderModel.find({ ...where, createdAt: inPeriod }).select(ORDER_LIST_PROJECTION).sort({ createdAt: 1 }).lean(),
    OrderModel.find(deliveredInPeriod).select(ORDER_LIST_PROJECTION).lean(),
    OrderModel.find(open).select("_id").lean(),
    OrderModel.find(overdue).select("_id").lean(),
    OrderModel.find(advanceInPeriod).select("advancePayment").lean(),
    RepairModel.find({ ...where, createdAt: inPeriod }).select(REPAIR_LIST_PROJECTION).sort({ createdAt: 1 }).lean(),
    RepairModel.find(deliveredInPeriod).select(REPAIR_LIST_PROJECTION).lean(),
    RepairModel.find(open).select("_id").lean(),
    RepairModel.find(overdue).select("_id").lean(),
    RepairModel.find(advanceInPeriod).select("advancePayment").lean(),
    StaffModel.find().select("name").lean(),
  ]);

  const names = new Map<string, string>(staff.map((person) => [String(person._id), person.name]));
  const nameOf = (id: string) => names.get(id) ?? REMOVED_USER;

  const deliveredOrders = ordersDelivered.map(toOrderView).map((view) => ({ view, delivery: deliveryOf(view) }));
  const deliveredRepairs = repairsDelivered.map(toRepairView).map((view) => ({ view, delivery: deliveryOf(view) }));

  const orderRows = ordersCreated.map(toOrderView).map(
    (order): OrderReportRow => ({
      orderNumber: order.orderNumber,
      createdOn: istDay(order.createdAt),
      city: order.city,
      customer: order.customer.name,
      phone: order.customer.phone,
      items: order.items
        .map((item) => `${item.itemType} (${item.metal} ${item.purity}, ${item.weightGrams} g)`)
        .join(", "),
      status: ORDER_STATUS_LABELS[order.status],
      artisan: order.assignedArtisan ? nameOf(order.assignedArtisan) : "",
      dueOn: order.deliveryDate.slice(0, 10),
      ...deliveryOf(order),
      advanceCash: order.advancePayment?.cashAmount,
      advanceUpi: order.advancePayment?.upiAmount,
      advanceGoldGrams: order.advancePayment?.goldGrams,
    }),
  );

  const repairRows = repairsCreated.map(toRepairView).map(
    (repair): RepairReportRow => ({
      repairNumber: repair.repairNumber,
      createdOn: istDay(repair.createdAt),
      city: repair.city,
      customer: repair.customer.name,
      phone: repair.customer.phone,
      items: repair.items.map((item) => `${item.itemType} (${item.metal}): ${item.repairDetails}`).join("; "),
      status: ORDER_STATUS_LABELS[repair.status],
      handler: repair.assignedHandler ? nameOf(repair.assignedHandler) : "",
      artisan: repair.assignedArtisan ? nameOf(repair.assignedArtisan) : "",
      dueOn: repair.deliveryDate.slice(0, 10),
      ...deliveryOf(repair),
      advance: repair.advancePayment?.amount,
    }),
  );

  return {
    filters,
    orders: {
      ...summarize(
        ordersCreated.length,
        deliveredOrders.map((order) => order.delivery),
        ordersOpen.length,
        ordersOverdue.length,
      ),
      advanceCash: sum(orderAdvances.map((order) => order.advancePayment?.cashAmount), 2),
      advanceUpi: sum(orderAdvances.map((order) => order.advancePayment?.upiAmount), 2),
      advanceGoldGrams: sum(orderAdvances.map((order) => order.advancePayment?.goldGrams), 3),
    },
    repairs: {
      ...summarize(
        repairsCreated.length,
        deliveredRepairs.map((repair) => repair.delivery),
        repairsOpen.length,
        repairsOverdue.length,
      ),
      advanceAmount: sum(repairAdvances.map((repair) => repair.advancePayment?.amount), 2),
    },
    orderRows,
    repairRows,
    artisans: staffRows(
      [
        ...deliveredOrders.map(({ view, delivery }): Job => ({ staffId: view.assignedArtisan, kind: "orders", delivery })),
        ...deliveredRepairs.map(({ view, delivery }): Job => ({ staffId: view.assignedArtisan, kind: "repairs", delivery })),
      ],
      nameOf,
    ),
    handlers: staffRows(
      deliveredRepairs.map(({ view, delivery }): Job => ({ staffId: view.assignedHandler, kind: "repairs", delivery })),
      nameOf,
    ),
  };
}
