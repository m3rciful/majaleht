"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { GeneratedStaircase } from "@/lib/building/layout";

type Apartment = GeneratedStaircase["apartments"][number];

/** Room groups of the facade colors; 4 stands for 4 and more. */
const ROOM_GROUPS = [1, 2, 3, 4] as const;
type RoomGroup = (typeof ROOM_GROUPS)[number] | "unknown";

// Light tints with dark text: well above 4.5:1. Colour is never the only
// cue: every cell also shows its room count.
const GROUP_CLASSES: Record<RoomGroup, string> = {
  1: "bg-amber-100 text-amber-950",
  2: "bg-sky-100 text-sky-950",
  3: "bg-emerald-100 text-emerald-950",
  4: "bg-violet-100 text-violet-950",
  unknown: "border border-dashed border-muted text-foreground",
};

function roomGroup(rooms: number | null): RoomGroup {
  if (rooms === null || rooms < 1) return "unknown";
  return rooms >= 4 ? 4 : (rooms as RoomGroup);
}

/**
 * Facade: staircases side by side, floors from the top, apartment numbers in
 * the cells. The grid is decorative; the list above it (and the room legend
 * below it) carry the same information for screen readers. Scrolls sideways
 * on phones. `showRooms`: colour the cells by rooms (data from the registry).
 */
export function FacadePreview({
  staircases,
  showRooms = false,
}: {
  staircases: GeneratedStaircase[];
  showRooms?: boolean;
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
                      cells.map((a) =>
                        showRooms ? (
                          <RoomCell key={a.number} apartment={a} />
                        ) : (
                          <div
                            key={a.number}
                            className="flex h-7 min-w-9 items-center justify-center rounded bg-accent-soft px-1 text-xs font-medium text-accent-soft-foreground"
                          >
                            {a.number}
                          </div>
                        ),
                      )
                    )}
                  </div>
                );
              },
            )}
            <div className="text-center text-xs font-semibold">{s.number}</div>
          </div>
        ))}
      </div>
      {showRooms && <RoomLegend staircases={staircases} />}
    </div>
  );
}

function RoomCell({ apartment: a }: { apartment: Apartment }) {
  const t = useTranslations("Wizard");
  const format = useFormatter();
  const group = roomGroup(a.rooms);
  const details = [
    a.rooms !== null && t("roomsShort", { rooms: a.rooms }),
    a.areaM2 !== null && t("areaShort", { area: format.number(a.areaM2) }),
  ].filter(Boolean);
  return (
    <div
      title={details.join(", ") || undefined}
      className={`relative flex h-7 min-w-10 items-center justify-center rounded px-2 text-xs font-medium ${GROUP_CLASSES[group]}`}
    >
      {a.number}
      {a.rooms !== null && (
        <span className="absolute top-0 right-0.5 text-[10px] leading-none">
          {a.rooms}
        </span>
      )}
    </div>
  );
}

/** Counts per room group, with the colour of each group. */
function RoomLegend({ staircases }: { staircases: GeneratedStaircase[] }) {
  const t = useTranslations("Wizard");
  const counts = new Map<RoomGroup, number>();
  for (const a of staircases.flatMap((s) => s.apartments)) {
    const group = roomGroup(a.rooms);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const groups = [...ROOM_GROUPS, "unknown" as const].filter(
    (g) => (counts.get(g) ?? 0) > 0,
  );
  const label = (g: RoomGroup, count: number) =>
    g === "unknown"
      ? t("roomsUnknown", { count })
      : g === 4
        ? t("roomsMany", { rooms: g, count })
        : t("roomsCount", { rooms: g, count });

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="font-medium">{t("roomsTitle")}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {groups.map((g) => (
          <li key={g} className="flex items-center gap-2">
            <span
              aria-hidden
              className={`inline-block h-4 w-5 rounded ${GROUP_CLASSES[g]}`}
            />
            {label(g, counts.get(g) ?? 0)}
          </li>
        ))}
      </ul>
    </div>
  );
}
