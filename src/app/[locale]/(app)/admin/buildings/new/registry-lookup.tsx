"use client";

// "Find in the registries" on the first wizard step (docs/roadmap.md Р4):
// address → building (In-ADS) → data (Ehitisregister) and KÜ (Äriregister).
import {
  Button,
  Description,
  Input,
  Label,
  Radio,
  RadioGroup,
  TextField,
} from "@heroui/react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import type { RegistryDraft } from "@/lib/building/registry-draft";
import type { BuildingCandidate } from "@/lib/registry/inads";
import { MIN_ADDRESS_QUERY_LENGTH } from "@/lib/registry/inads";
import {
  lookupRegistryBuilding,
  searchRegistryBuildings,
  type LookupBuildingResult,
} from "@/server/actions/registry";

/** In-ADS terms: wait 500 ms after the last key. */
const SEARCH_DELAY_MS = 500;
const NO_KU = "none";

type Search =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "done"; buildings: BuildingCandidate[] }
  | { status: "error" };

type Ku = { name: string; regCode: string };

export function RegistryLookup({
  onApply,
}: {
  onApply: (draft: RegistryDraft, ku: Ku | null) => void;
}) {
  const t = useTranslations("Wizard.registry");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [ehrCode, setEhrCode] = useState<string | null>(null);
  const [lookup, setLookup] = useState<LookupBuildingResult | null>(null);
  const [kuCode, setKuCode] = useState(NO_KU);
  const [applied, setApplied] = useState(false);
  const [loading, startLoading] = useTransition();
  // Answers to older queries are dropped
  const latest = useRef(0);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const changeQuery = (value: string) => {
    setQuery(value);
    clearTimeout(timer.current);
    const id = ++latest.current;
    const address = value.trim();
    if (address.length < MIN_ADDRESS_QUERY_LENGTH) {
      setSearch({ status: "idle" });
      return;
    }
    timer.current = setTimeout(async () => {
      setSearch({ status: "searching" });
      const result = await searchRegistryBuildings(address);
      if (id !== latest.current) return;
      setSearch(
        result.ok
          ? { status: "done", buildings: result.buildings }
          : { status: "error" },
      );
    }, SEARCH_DELAY_MS);
  };

  const choose = (code: string) => {
    setEhrCode(code);
    setLookup(null);
    setApplied(false);
    startLoading(async () => {
      const result = await lookupRegistryBuilding(code);
      setLookup(result);
      setKuCode((result.ok && result.ku.ok && result.ku.suggested) || NO_KU);
    });
  };

  const apply = () => {
    if (!lookup?.ok) return;
    const ku = lookup.ku.ok
      ? lookup.ku.candidates.find((c) => c.regCode === kuCode)
      : undefined;
    onApply(lookup.draft, ku ?? null);
    setApplied(true);
  };

  return (
    <section
      aria-labelledby="registry-lookup"
      className="flex flex-col gap-4 rounded-xl border border-border p-4"
    >
      <div>
        <h3 id="registry-lookup" className="font-semibold">
          {t("title")}
        </h3>
        <p className="text-sm text-muted">{t("intro")}</p>
      </div>

      <TextField value={query} onChange={changeQuery} type="search">
        <Label>{t("searchLabel")}</Label>
        <Input autoComplete="off" />
        <Description>{t("searchHint")}</Description>
      </TextField>

      <p role="status" className="text-sm text-muted empty:hidden">
        {search.status === "searching" && t("searching")}
        {search.status === "done" &&
          search.buildings.length === 0 &&
          t("noBuildings")}
        {search.status === "error" && t("unavailable")}
      </p>

      {search.status === "done" && search.buildings.length > 0 && (
        <RadioGroup value={ehrCode} onChange={choose}>
          <Label>{t("buildings")}</Label>
          {search.buildings.map((b) => (
            <Radio key={b.ehrCode} value={b.ehrCode}>
              <Radio.Content>
                <Radio.Control>
                  <Radio.Indicator />
                </Radio.Control>
                <Label>
                  {t("building", { address: b.address, code: b.ehrCode })}
                </Label>
              </Radio.Content>
            </Radio>
          ))}
        </RadioGroup>
      )}

      <div aria-live="polite" className="flex flex-col gap-4">
        {loading && <p className="text-sm text-muted">{t("loading")}</p>}
        {!loading && lookup && !lookup.ok && (
          <p className="text-sm text-muted">
            {lookup.error === "notFound" ? t("notFound") : t("unavailable")}
          </p>
        )}
        {!loading && lookup?.ok && (
          <LookupSummary
            lookup={lookup}
            kuCode={kuCode}
            onKuChange={setKuCode}
          />
        )}
      </div>

      {!loading && lookup?.ok && (
        <>
          <Button variant="secondary" onPress={apply}>
            {t("apply")}
          </Button>
          <p role="status" className="text-sm empty:hidden">
            {applied && t("applied")}
          </p>
          <p className="text-xs text-muted">{t("source")}</p>
        </>
      )}
    </section>
  );
}

function LookupSummary({
  lookup,
  kuCode,
  onKuChange,
}: {
  lookup: Extract<LookupBuildingResult, { ok: true }>;
  kuCode: string;
  onKuChange: (code: string) => void;
}) {
  const t = useTranslations("Wizard.registry");
  const format = useFormatter();
  const { draft, ku } = lookup;
  const staircases = draft.structure?.staircases.length;
  // Floors per staircase type; without a structure the top apartment floor
  const floorCounts =
    draft.structure?.sections.map((s) => s.floors) ??
    (draft.apartments.length > 0
      ? [Math.max(...draft.apartments.map((a) => a.floor))]
      : []);
  const minFloors = Math.min(...floorCounts);
  const maxFloors = Math.max(...floorCounts);

  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {lookup.name && (
          <>
            <dt className="text-muted">{t("name")}</dt>
            <dd>{lookup.name}</dd>
          </>
        )}
        <dt className="text-muted">{t("apartmentsLabel")}</dt>
        <dd>
          {staircases
            ? t("apartments", {
                count: draft.apartments.length,
                staircases,
              })
            : t("apartmentsOnly", { count: draft.apartments.length })}
        </dd>
        {floorCounts.length > 0 && (
          <>
            <dt className="text-muted">{t("floorsLabel")}</dt>
            <dd>
              {minFloors === maxFloors
                ? maxFloors
                : t("floorsRange", { min: minFloors, max: maxFloors })}
            </dd>
          </>
        )}
        {draft.building.builtYear !== null && (
          <>
            <dt className="text-muted">{t("builtYear")}</dt>
            <dd>{draft.building.builtYear}</dd>
          </>
        )}
        {draft.energyClass && (
          <>
            <dt className="text-muted">{t("energyClass")}</dt>
            <dd>{draft.energyClass}</dd>
          </>
        )}
      </dl>

      {draft.warnings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {draft.warnings.map((w, i) => (
            <li
              key={i}
              className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground"
            >
              {w.code === "noApartments" && t("warnings.noApartments")}
              {w.code === "tooManySections" &&
                t("warnings.tooManySections", { sections: w.sections })}
              {w.code === "unevenFloor" &&
                t("warnings.unevenFloor", {
                  staircase: w.staircase,
                  floor: w.floor,
                  apartments: w.apartments,
                  typical: w.typical,
                })}
              {w.code === "numberingMismatch" &&
                t("warnings.numberingMismatch", {
                  numbers:
                    w.numbers.slice(0, 10).join(", ") +
                    (w.numbers.length > 10 ? "…" : ""),
                })}
              {w.code === "energyLabelExpired" &&
                t("warnings.energyLabelExpired", {
                  date: format.dateTime(new Date(w.issuedOn), {
                    dateStyle: "medium",
                  }),
                })}
            </li>
          ))}
        </ul>
      )}

      {!ku.ok && <p className="text-sm text-muted">{t("kuUnavailable")}</p>}
      {ku.ok && ku.accountFailed && (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          {t("kuAccountFailed")}
        </p>
      )}
      {ku.ok && ku.candidates.length === 0 && (
        <p className="text-sm text-muted">{t("kuNotFound")}</p>
      )}
      {ku.ok && ku.candidates.length > 0 && (
        <RadioGroup value={kuCode} onChange={onKuChange}>
          <Label>{t("ku")}</Label>
          {ku.certain && <Description>{t("kuCertain")}</Description>}
          {[...ku.candidates, { name: t("kuNone"), regCode: NO_KU }].map(
            (c) => (
              <Radio key={c.regCode} value={c.regCode}>
                <Radio.Content>
                  <Radio.Control>
                    <Radio.Indicator />
                  </Radio.Control>
                  <Label>
                    {c.regCode === NO_KU
                      ? c.name
                      : t("kuOption", { name: c.name, code: c.regCode })}
                  </Label>
                </Radio.Content>
              </Radio>
            ),
          )}
        </RadioGroup>
      )}
    </>
  );
}
