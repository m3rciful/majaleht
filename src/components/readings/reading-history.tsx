import { useFormatter, useTranslations } from "next-intl";
import type { ReadingChannel } from "@/db/schema/enums";
import { periodDate } from "@/lib/readings";
import type { getReadingHistory } from "@/server/readings";
import { MeterName } from "./meter-name";

type History = Awaited<ReturnType<typeof getReadingHistory>>;

const CHANNEL = {
  app: "channelApp",
  paper: "channelPaper",
  import: "channelImport",
} as const satisfies Record<ReadingChannel, string>;

/** Months as rows, meters as columns: the value and the usage under it. */
export function ReadingHistory({ history }: { history: History }) {
  const t = useTranslations("Readings");
  const format = useFormatter();
  if (history.months.length === 0) {
    return <p className="text-muted">{t("historyEmpty")}</p>;
  }
  return (
    // Focusable: a table wider than the phone scrolls by keyboard too
    <div
      role="region"
      aria-label={t("historyTable")}
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-border"
    >
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-left">
            <th scope="col" className="px-3 py-2 font-semibold">
              {t("historyMonth")}
            </th>
            {history.meters.map((m) => (
              <th
                key={m.id}
                scope="col"
                className="px-3 py-2 text-right font-semibold"
              >
                <MeterName meter={m} />
              </th>
            ))}
            <th scope="col" className="px-3 py-2 font-semibold">
              {t("historySource")}
            </th>
          </tr>
        </thead>
        <tbody>
          {history.months.map((month) => (
            <tr
              key={month.period}
              className="border-b border-border last:border-0"
            >
              <th scope="row" className="px-3 py-2 text-left font-medium">
                {format.dateTime(periodDate(month.period), {
                  month: "long",
                  year: "numeric",
                })}
              </th>
              {history.meters.map((m) => {
                const cell = month.values[m.id];
                return (
                  <td key={m.id} className="px-3 py-2 text-right">
                    {cell ? (
                      <>
                        <span className="block">
                          {format.number(cell.value)}
                        </span>
                        {cell.usage !== null && (
                          <span className="block text-muted">
                            {t("historyUsage", { value: cell.usage })}
                          </span>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                );
              })}
              <td className="px-3 py-2">{t(CHANNEL[month.channel])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
