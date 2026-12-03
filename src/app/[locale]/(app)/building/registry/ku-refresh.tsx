"use client";

import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  KU_STATUSES,
  type KuRegistryCompany,
  type StoredKu,
} from "@/lib/building/ku-registry";
import {
  applyKuAction,
  compareKuAction,
  type ApplyKuResult,
  type CompareKuResult,
} from "@/server/actions/ku-registry";

const isKnownStatus = (s: string): s is (typeof KU_STATUSES)[number] =>
  (KU_STATUSES as readonly string[]).includes(s);

/** Compare the building's KÜ with Äriregister and take over its data. */
export function KuRefresh({
  buildingId,
  ku,
}: {
  buildingId: string;
  ku: StoredKu;
}) {
  const t = useTranslations("KuRegistry");
  const [result, setResult] = useState<CompareKuResult | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const failure = (r: Exclude<ApplyKuResult, { status: "saved" }>) =>
    r.status === "refused" ? t("refused", { message: r.message }) : t(r.status);

  function compare() {
    setNotice(null);
    startTransition(async () => {
      setResult(await compareKuAction(buildingId));
    });
  }

  function apply(regCode: string) {
    setNotice(null);
    startTransition(async () => {
      const r = await applyKuAction(buildingId, regCode);
      setResult(null);
      setNotice(
        r.status === "saved"
          ? { tone: "success", text: t("saved") }
          : { tone: "danger", text: failure(r) },
      );
    });
  }

  const status = (company: KuRegistryCompany) =>
    company.status === null
      ? t("statusUnknown")
      : isKnownStatus(company.status)
        ? t(`statuses.${company.status}`)
        : company.status;

  const addresses = (company: KuRegistryCompany) =>
    company.propertyAddresses.length > 0 && (
      <ul className="list-inside list-disc">
        {company.propertyAddresses.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    );

  return (
    <section aria-labelledby="ku-registry" className="flex flex-col gap-4">
      <h2 id="ku-registry" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <p className="text-muted">{t("intro")}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">{t("name")}</dt>
        <dd className="min-w-0 break-words">{ku.kuName}</dd>
        <dt className="text-muted">{t("regCode")}</dt>
        <dd>{ku.kuRegCode ?? t("noRegCode")}</dd>
      </dl>

      <p
        role="status"
        className={
          notice
            ? `rounded-lg px-3 py-2 ${
                notice.tone === "success"
                  ? "bg-success-soft text-foreground"
                  : "bg-danger-soft text-danger-soft-foreground"
              }`
            : "sr-only"
        }
      >
        {notice?.text}
      </p>

      <div>
        <Button variant="secondary" isDisabled={pending} onPress={compare}>
          {t("compare")}
        </Button>
      </div>

      {result?.status === "found" && (
        <div
          role="region"
          aria-labelledby="ku-found"
          className="flex flex-col gap-3 rounded-xl border border-border p-4"
        >
          <h3 id="ku-found" className="font-semibold">
            {t("inRegistry")}
          </h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">{t("name")}</dt>
            <dd className="min-w-0 break-words">
              {result.company.name}
              {result.changed.name && ` (${t("differs")})`}
            </dd>
            <dt className="text-muted">{t("regCode")}</dt>
            <dd>
              {result.company.regCode}
              {result.changed.regCode && ` (${t("differs")})`}
            </dd>
            <dt className="text-muted">{t("status")}</dt>
            <dd>{status(result.company)}</dd>
          </dl>
          {result.company.status !== null && result.company.status !== "R" && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
              {t("notRegistered")}
            </p>
          )}
          {result.company.propertyAddresses.length > 0 && (
            <div>
              <p className="text-muted">{t("properties")}</p>
              {addresses(result.company)}
            </div>
          )}
          {result.changed.name || result.changed.regCode ? (
            <div>
              <Button
                isDisabled={pending}
                onPress={() => apply(result.company.regCode)}
              >
                {t("apply")}
              </Button>
            </div>
          ) : (
            <p>{t("matches")}</p>
          )}
        </div>
      )}

      {result?.status === "choose" && (
        <div
          role="region"
          aria-labelledby="ku-choose"
          className="flex flex-col gap-3"
        >
          <h3 id="ku-choose" className="font-semibold">
            {t("chooseTitle")}
          </h3>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {result.candidates.map((c) => (
              <li key={c.regCode} className="flex flex-col gap-2 px-4 py-3">
                <p className="font-medium">{c.name}</p>
                <p className="text-sm text-muted">
                  {t("candidate", { regCode: c.regCode, status: status(c) })}
                </p>
                {addresses(c)}
                <div>
                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={pending}
                    aria-label={t("chooseLabel", { name: c.name })}
                    onPress={() => apply(c.regCode)}
                  >
                    {t("choose")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result && result.status !== "found" && result.status !== "choose" && (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning-soft-foreground">
          {failure(result)}
        </p>
      )}
    </section>
  );
}
