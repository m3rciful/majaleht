"use client";

import {
  Button,
  Description,
  FieldError,
  Input,
  Label,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  parseMeterValue,
  periodDate,
  type Period,
  type ReadingIssue,
} from "@/lib/readings";
import {
  saveReadingsAction,
  type SaveReadingsResult,
} from "@/server/actions/readings";
import type { MeterWithReadings } from "@/server/readings";
import { useMeterName } from "./meter-name";

type Notice = Exclude<SaveReadingsResult["status"], "invalid" | "confirm">;

/**
 * Readings of one apartment for one month. Residents submit as "app" with
 * today's date; the board (`board`) types in a paper form with its date.
 */
export function ReadingsForm({
  apartmentId,
  period,
  meters,
  board,
  submitted,
}: {
  apartmentId: string;
  period: Period;
  meters: MeterWithReadings[];
  /** The board's form: the date on the paper form (default today). */
  board?: { readingDate: string };
  /** There is a submission already: the button says "Save changes". */
  submitted: boolean;
}) {
  const t = useTranslations("Readings");
  const meterName = useMeterName();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      meters.map((m) => [m.id, m.current === null ? "" : String(m.current)]),
    ),
  );
  const [readingDate, setReadingDate] = useState(board?.readingDate ?? "");
  const [errors, setErrors] = useState<ReadingIssue[]>([]);
  const [warnings, setWarnings] = useState<ReadingIssue[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, startTransition] = useTransition();

  const issueText = (issue: ReadingIssue) => {
    switch (issue.code) {
      case "lessThanPrevious":
        return t("lessThanPrevious", { previous: issue.previous });
      case "highUsage":
        return t("highUsage", { usage: issue.usage, usual: issue.usual });
      default:
        return t("invalid");
    }
  };

  function save(confirm: boolean) {
    setNotice(null);
    startTransition(async () => {
      const result = await saveReadingsAction(apartmentId, period, {
        values,
        confirm,
        ...(board ? { readingDate, channel: "paper" } : { channel: "app" }),
      });
      setErrors(result.status === "invalid" ? result.issues : []);
      setWarnings(result.status === "confirm" ? result.warnings : []);
      if (result.status !== "invalid" && result.status !== "confirm")
        setNotice(result.status);
    });
  }

  const changed = (meterId: string, value: string) => {
    setValues((v) => ({ ...v, [meterId]: value }));
    setWarnings([]);
    setNotice(null);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      {meters.map((m) => {
        const error = errors.find((i) => i.meterId === m.id);
        const warning = warnings.find((i) => i.meterId === m.id);
        const typed = parseMeterValue(values[m.id] ?? "");
        const usage =
          m.previous && typed !== null && !Number.isNaN(typed)
            ? Math.round((typed - m.previous.value) * 1000) / 1000
            : null;
        return (
          <div key={m.id} className="flex flex-col gap-1">
            <TextField
              value={values[m.id] ?? ""}
              onChange={(v) => changed(m.id, v)}
              isInvalid={!!error}
            >
              <Label>{meterName(m)}</Label>
              <Input inputMode="decimal" autoComplete="off" />
              <Description>
                {m.previous
                  ? t("previous", {
                      value: m.previous.value,
                      month: periodDate(m.previous.period),
                    })
                  : t("noPrevious")}
                {usage !== null &&
                  usage >= 0 &&
                  ` ${t("usage", { value: usage })}`}
              </Description>
              <FieldError>{error && issueText(error)}</FieldError>
            </TextField>
            {warning && (
              <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                {issueText(warning)}
              </p>
            )}
          </div>
        );
      })}

      {board && (
        <TextField
          type="date"
          value={readingDate}
          onChange={(v) => {
            setReadingDate(v);
            setNotice(null);
          }}
          isInvalid={notice === "badDate"}
        >
          <Label>{t("readingDate")}</Label>
          <Input />
          <Description>{t("readingDateHint")}</Description>
          <FieldError>{t("badDate")}</FieldError>
        </TextField>
      )}

      {warnings.length > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-border p-4"
        >
          <p>{t("confirmTitle")}</p>
          <div>
            <Button
              variant="secondary"
              isDisabled={pending}
              onPress={() => save(true)}
            >
              {t("saveAnyway")}
            </Button>
          </div>
        </div>
      )}

      {notice === "saved" && (
        <p
          role="status"
          className="rounded-lg bg-success-soft px-3 py-2 text-foreground"
        >
          {t("saved")}
        </p>
      )}
      {(notice === "empty" || notice === "closed") && (
        <p role="alert" className="text-sm text-danger">
          {notice === "empty" ? t("empty") : t("closedError")}
        </p>
      )}

      <div>
        <Button type="submit" isPending={pending}>
          {submitted ? t("saveChanges") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
