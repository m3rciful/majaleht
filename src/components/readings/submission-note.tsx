import { useTranslations } from "next-intl";
import { calendarDate } from "@/lib/readings";
import type { Submission } from "@/server/readings";

/** How and when this month's readings came in, or that they have not. */
export function SubmissionNote({
  submission,
}: {
  submission: Submission | null;
}) {
  const t = useTranslations("Readings");
  if (!submission) return t("notSubmitted");
  const date = calendarDate(submission.readingDate);
  switch (submission.channel) {
    case "paper":
      return t("submittedPaper", { date });
    case "import":
      return t("submittedImport", { date });
    default:
      return t("submittedApp", { date: submission.submittedAt });
  }
}
