"use client";

import { Button } from "@heroui/react";
import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import type { ImportError } from "@/lib/building/import";
import type { ImportChange } from "@/server/apartment-import";
import {
  applyImportAction,
  previewImportAction,
  type ImportResult,
} from "@/server/actions/apartment-import";

/** Upload → preview of the changes and errors → apply. */
export function ImportForm({ buildingId }: { buildingId: string }) {
  const t = useTranslations("Import");
  const format = useFormatter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult>();
  const [noFile, setNoFile] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(action: typeof previewImportAction) {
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

  const area = (n: number | null) =>
    n === null
      ? t("empty")
      : t("area", { area: format.number(n, { maximumFractionDigits: 2 }) });
  const share = (num: number | null, den: number | null) =>
    num === null || den === null ? t("empty") : `${num}/${den}`;

  function changeLines(c: ImportChange): string[] {
    const lines: string[] = [];
    const { before, after } = c;
    if (after.rooms !== undefined) {
      lines.push(
        t("change", {
          field: t("fields.rooms"),
          before: before.rooms ?? t("empty"),
          after: after.rooms,
        }),
      );
    }
    if (after.areaM2 !== undefined) {
      lines.push(
        t("change", {
          field: t("fields.areaM2"),
          before: area(before.areaM2),
          after: area(after.areaM2),
        }),
      );
    }
    if (
      after.shareNumerator !== undefined ||
      after.shareDenominator !== undefined
    ) {
      lines.push(
        t("change", {
          field: t("fields.share"),
          before: share(before.shareNumerator, before.shareDenominator),
          after: share(
            after.shareNumerator ?? before.shareNumerator,
            after.shareDenominator ?? before.shareDenominator,
          ),
        }),
      );
    }
    return lines;
  }

  function errorText(e: ImportError): string {
    const field = e.field ? t(`fields.${e.field}`) : "";
    const message = t(`errors.${e.code}`, { field });
    return e.line ? t("line", { line: e.line, message }) : message;
  }

  const preview = result?.status === "preview" ? result.preview : undefined;
  const canApply =
    preview && preview.errors.length === 0 && preview.changes.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="import-file" className="text-sm font-medium">
          {t("file")}
        </label>
        <input
          ref={fileRef}
          id="import-file"
          type="file"
          accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-invalid={noFile || undefined}
          aria-describedby={noFile ? "import-file-error" : undefined}
          onChange={() => {
            setResult(undefined);
            setNoFile(false);
          }}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-secondary file:px-4 file:py-2 file:font-medium"
        />
        {noFile && (
          <p id="import-file-error" className="text-sm text-danger">
            {t("noFile")}
          </p>
        )}
        <div>
          <Button
            variant="secondary"
            isPending={pending}
            onPress={() => run(previewImportAction)}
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
        <section aria-labelledby="preview" className="flex flex-col gap-4">
          <h2 id="preview" className="text-lg font-semibold">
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

          {preview.changes.length > 0 && (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {preview.changes.map((c) => (
                <li key={c.apartmentId} className="px-4 py-3">
                  <p className="font-medium">
                    {t("apartment", { number: c.number })}
                  </p>
                  {changeLines(c).map((line) => (
                    <p key={line} className="text-sm">
                      {line}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}

          {canApply && (
            <div>
              {/* Not isPending: the button goes away after applying */}
              <Button
                isDisabled={pending}
                onPress={() => run(applyImportAction)}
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
