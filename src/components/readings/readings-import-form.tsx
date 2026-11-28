"use client";

import { Button } from "@heroui/react";
import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { periodDate } from "@/lib/readings";
import type { ReadingsFileError } from "@/lib/readings-file";
import {
  applyReadingsImportAction,
  previewReadingsImportAction,
  type ReadingsImportResult,
} from "@/server/actions/readings-import";

/** Months listed in the preview; the rest are counted. */
const SHOWN = 100;

/** Upload → preview of the months, errors and warnings → save. */
export function ReadingsImportForm({ buildingId }: { buildingId: string }) {
  const t = useTranslations("ReadingsImport");
  const meter = useTranslations("Readings.meterTypes");
  const format = useFormatter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ReadingsImportResult>();
  const [noFile, setNoFile] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(action: typeof previewReadingsImportAction) {
    const file = fileRef.current?.files?.[0];
    setNoFile(!file);
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    startTransition(async () => {
      const next = await action(buildingId, form);
      setResult(next);
      if (next.status === "applied" && fileRef.current) {
        fileRef.current.value = "";
      }
    });
  }

  const value = (n: number | null) =>
    n === null ? t("empty") : format.number(n);

  function errorText(e: ReadingsFileError): string {
    const field = e.field ? meter(e.field) : "";
    const message = t(`errors.${e.code}`, { field });
    return e.line ? t("line", { line: e.line, message }) : message;
  }

  const preview = result?.status === "preview" ? result.preview : undefined;
  const canApply =
    preview && preview.errors.length === 0 && preview.changes.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="readings-file" className="text-sm font-medium">
          {t("file")}
        </label>
        <input
          ref={fileRef}
          id="readings-file"
          type="file"
          accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-invalid={noFile || undefined}
          aria-describedby={noFile ? "readings-file-error" : undefined}
          onChange={() => {
            setResult(undefined);
            setNoFile(false);
          }}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-secondary file:px-4 file:py-2 file:font-medium"
        />
        {noFile && (
          <p id="readings-file-error" className="text-sm text-danger">
            {t("noFile")}
          </p>
        )}
        <div>
          <Button
            variant="secondary"
            isPending={pending}
            onPress={() => run(previewReadingsImportAction)}
          >
            {t("check")}
          </Button>
        </div>
      </div>

      {result?.status === "fileError" && (
        <p
          role="alert"
          className="rounded-lg bg-warning-soft px-3 py-2 text-warning-soft-foreground"
        >
          {t(`errors.${result.code}`)}
        </p>
      )}

      {result?.status === "applied" && (
        <p
          role="status"
          className="rounded-lg bg-success-soft px-3 py-2 text-foreground"
        >
          {t("applied", { count: result.count })}
        </p>
      )}

      {preview && (
        <section
          aria-labelledby="readings-preview"
          className="flex flex-col gap-4"
        >
          <h2 id="readings-preview" className="text-lg font-semibold">
            {t("preview")}
          </h2>
          <p role="status">
            {t("summary", {
              changes: preview.changes.length,
              unchanged: preview.unchanged,
            })}
          </p>

          {preview.errors.length > 0 && (
            <div
              role="alert"
              className="rounded-lg bg-warning-soft px-3 py-2 text-warning-soft-foreground"
            >
              <p className="font-medium">{t("hasErrors")}</p>
              <ul className="mt-1 list-disc ps-5 text-sm">
                {preview.errors.map((e, i) => (
                  <li key={i}>{errorText(e)}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.warnings.length > 0 && (
            <div className="rounded-lg border border-border px-3 py-2">
              <p className="font-medium">{t("warnings")}</p>
              <ul className="mt-1 list-disc ps-5 text-sm">
                {preview.warnings.map((w, i) => (
                  <li key={i}>
                    {t("line", {
                      line: w.line,
                      message: t("lessThanPrevious", {
                        field: meter(w.field),
                        previous: w.previous,
                      }),
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.changes.length > 0 && (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {preview.changes.slice(0, SHOWN).map((c) => (
                <li key={`${c.apartmentId}-${c.period}`} className="px-4 py-3">
                  <p className="font-medium">
                    {t("apartmentMonth", {
                      number: c.number,
                      month: periodDate(c.period),
                    })}
                    {c.isNew && (
                      <span className="ms-2 text-sm font-normal text-muted">
                        {t("new")}
                      </span>
                    )}
                  </p>
                  {c.changed.map((v) => (
                    <p key={v.meterId} className="text-sm">
                      {t("change", {
                        field: meter(v.type),
                        before: value(v.before),
                        after: value(v.after),
                      })}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {preview.changes.length > SHOWN && (
            <p className="text-sm text-muted">
              {t("more", { count: preview.changes.length - SHOWN })}
            </p>
          )}

          {canApply && (
            <div>
              {/* Not isPending: the button goes away after saving */}
              <Button
                isDisabled={pending}
                onPress={() => run(applyReadingsImportAction)}
              >
                {t("apply", { count: preview.changes.length })}
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
