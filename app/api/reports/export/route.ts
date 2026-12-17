import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import {
  buildReportsWorkbookBuffer,
  buildRosterDetailWorkbookBuffer,
  type ReportExportType,
} from "@/lib/excel";
import {
  brandProcessReportToCsv,
  buildBrandProcessReport,
  buildConflictReport,
  buildEmployeeWorkloadReport,
  buildMonthlyCoverageReport,
  conflictReportToCsv,
  coverageReportToCsv,
  workloadReportToCsv,
} from "@/lib/reports";
import { getMonthlyOperationalSnapshot } from "@/services/roster-analytics.service";
import { getRosterDetail } from "@/services/roster.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";
    const typeParam = searchParams.get("type") ?? "all";

    if (typeParam === "roster") {
      const rosterId = searchParams.get("rosterId")?.trim();
      if (!rosterId) {
        return NextResponse.json({ error: "rosterId is required." }, { status: 400 });
      }
      const detail = await getRosterDetail(rosterId);
      const buffer = await buildRosterDetailWorkbookBuffer(detail);
      const slug = `${detail.year}-${String(detail.month).padStart(2, "0")}-v${detail.version}`;
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="rosteriq-roster-${slug}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const yearParam = searchParams.get("year");
    const monthParam = searchParams.get("month");
    const { snapshot } = await getMonthlyOperationalSnapshot({
      year: yearParam ? Number(yearParam) : null,
      month: monthParam ? Number(monthParam) : null,
    });

    const filters = {
      brandId: searchParams.get("brandId") ?? "all",
      processId: searchParams.get("processId") ?? "all",
      podId: searchParams.get("podId") ?? "all",
      employeeId: searchParams.get("employeeId") ?? "all",
      rosterStatus: searchParams.get("rosterStatus") ?? "all",
    };
    const periodSlug = `${snapshot.year}-${String(snapshot.month).padStart(2, "0")}`;

    if (format === "csv") {
      let csv = "";
      let filename = `rosteriq-coverage-${periodSlug}.csv`;
      if (typeParam === "workload") {
        csv = workloadReportToCsv(buildEmployeeWorkloadReport(snapshot, filters));
        filename = `rosteriq-workload-${periodSlug}.csv`;
      } else if (typeParam === "conflicts") {
        csv = conflictReportToCsv(buildConflictReport(snapshot, filters).rows);
        filename = `rosteriq-conflicts-${periodSlug}.csv`;
      } else if (typeParam === "brand-process") {
        csv = brandProcessReportToCsv(buildBrandProcessReport(snapshot, filters));
        filename = `rosteriq-brand-process-${periodSlug}.csv`;
      } else {
        csv = coverageReportToCsv(buildMonthlyCoverageReport(snapshot, filters).rows);
      }
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const validTypes: ReportExportType[] = [
      "all",
      "coverage",
      "workload",
      "conflicts",
      "brand-process",
    ];
    const reportType: ReportExportType = validTypes.includes(typeParam as ReportExportType)
      ? (typeParam as ReportExportType)
      : "all";
    const buffer = await buildReportsWorkbookBuffer(snapshot, filters, reportType);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="rosteriq-${reportType}-${periodSlug}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
