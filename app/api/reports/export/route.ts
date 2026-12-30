import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasRole } from "@/lib/roles";
import { buildReport, parseReportFilters } from "@/lib/reports";
import { reportWorkbook } from "@/lib/report-excel";

// The Reports page's "Download Excel": the same report, for the same filters, as .xlsx.
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(session, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const filters = parseReportFilters(Object.fromEntries(new URL(request.url).searchParams));
  const file = await reportWorkbook(await buildReport(filters));
  const fileName = `Saifee-Gold-report_${filters.from}_to_${filters.to}${filters.city ? `_${filters.city}` : ""}.xlsx`;

  return new Response(file, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
