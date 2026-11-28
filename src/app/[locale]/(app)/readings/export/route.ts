import type { NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { buildingToday } from "@/lib/dates";
import { chosenPeriod, periodOf } from "@/lib/readings";
import { readingsToCsv } from "@/lib/readings-file";
import { getUserWithPermission } from "@/server/access";
import { getCurrentContext } from "@/server/current-building";
import { getReadingsExport } from "@/server/readings-file";

// The readings of the current building for a month (`?period=`) as CSV,
// for the board and the accountant (`readings.export`). Temporary format
// until the accountant says theirs (docs/roadmap.md Р6). 404 for others.
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/[locale]/readings/export">,
) {
  const { locale } = await ctx.params;
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "readings.export")))
    return new Response("Not found", { status: 404 });

  const period = chosenPeriod(
    request.nextUrl.searchParams.get("period"),
    periodOf(buildingToday()),
  );
  const { types, rows } = await getReadingsExport(getDb(), current.id, period);
  const csv = readingsToCsv(rows, types, locale !== "en");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="readings-${period}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
