"use client";

import { useTranslations } from "next-intl";
import type { GeneratedStaircase } from "@/lib/building/layout";

/**
 * Facade: staircases side by side, floors from the top, apartment numbers in
 * the cells. The grid is decorative; the list above it carries the same
 * information for screen readers. Scrolls sideways on phones.
 */
export function FacadePreview({
  staircases,
}: {
  staircases: GeneratedStaircase[];
}) {
  const t = useTranslations("Wizard");
  const maxFloors = Math.max(...staircases.map((s) => s.floors));

  return (
    <div className="flex flex-col gap-4">
      <ul className="text-sm">
        {staircases.map((s) => (
          <li key={s.number}>
            {s.apartments.length > 0
              ? t("staircaseRange", {
                  number: s.number,
                  first: s.apartments[0]!.number,
                  last: s.apartments.at(-1)!.number,
                })
              : t("staircaseEmpty", { number: s.number })}
          </li>
        ))}
      </ul>

      <div
        aria-hidden
        className="flex items-end gap-2 overflow-x-auto rounded-xl border border-border bg-surface p-3"
      >
        {staircases.map((s) => (
          <div key={s.number} className="flex shrink-0 flex-col gap-1">
            {Array.from({ length: maxFloors }, (_, i) => maxFloors - i).map(
              (floor) => {
                const cells = s.apartments.filter((a) => a.floor === floor);
                if (floor > s.floors)
                  return <div key={floor} className="h-7" />;
                return (
                  <div key={floor} className="flex h-7 gap-1">
                    {cells.length === 0 ? (
                      <div className="flex h-7 min-w-9 items-center justify-center rounded border border-dashed border-border px-1 text-xs text-muted">
                        —
                      </div>
                    ) : (
                      cells.map((a) => (
                        <div
                          key={a.number}
                          className="flex h-7 min-w-9 items-center justify-center rounded bg-accent-soft px-1 text-xs font-medium text-accent-soft-foreground"
                        >
                          {a.number}
                        </div>
                      ))
                    )}
                  </div>
                );
              },
            )}
            <div className="text-center text-xs font-semibold">{s.number}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
