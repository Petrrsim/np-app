"use client";

import { Check, CloudMoon, Moon, MoonStar, X } from "lucide-react";
import type { SleepQuality } from "@/types/db";
import { cn } from "@/lib/utils";
import type { SleepSelection } from "@/lib/sleep-state";
import { LevelTiles, type LevelOption } from "@/components/level-tiles";

export const SLEEP_OPTIONS: Record<SleepQuality, LevelOption> = {
  1: {
    label: "Poor",
    Icon: CloudMoon,
    text: "text-sleep-poor",
    bar: "bg-sleep-poor",
    active:
      "border-sleep-poor/60 bg-linear-to-b from-sleep-poor/20 to-sleep-poor/5 shadow-[0_8px_20px_-12px_var(--sleep-poor)]",
    badge: "border-sleep-poor/30 bg-sleep-poor/10 text-sleep-poor",
  },
  2: {
    label: "Fine",
    Icon: Moon,
    text: "text-sleep-fine",
    bar: "bg-sleep-fine",
    active:
      "border-sleep-fine/60 bg-linear-to-b from-sleep-fine/20 to-sleep-fine/5 shadow-[0_8px_20px_-12px_var(--sleep-fine)]",
    badge: "border-sleep-fine/30 bg-sleep-fine/10 text-sleep-fine",
  },
  3: {
    label: "Good",
    Icon: MoonStar,
    text: "text-sleep-good",
    bar: "bg-sleep-good",
    active:
      "border-sleep-good/60 bg-linear-to-b from-sleep-good/20 to-sleep-good/5 shadow-[0_8px_20px_-12px_var(--sleep-good)]",
    badge: "border-sleep-good/30 bg-sleep-good/10 text-sleep-good",
  },
};

/**
 * Optional sleep-quality selector. `null` means "not logged on this entry" — tapping the
 * selected option again (or "Clear") returns to that state.
 */
export function SleepPicker({
  value,
  nightmares,
  onChange,
  onNightmaresChange,
  loggedToday,
}: {
  value: SleepQuality | null;
  nightmares: boolean;
  onChange: (value: SleepQuality | null) => void;
  onNightmaresChange: (value: boolean) => void;
  /** Sleep already recorded on an earlier entry today — shown as a hint when this one is empty. */
  loggedToday?: SleepSelection | null;
}) {
  const logged = loggedToday?.sleep ? SLEEP_OPTIONS[loggedToday.sleep] : null;

  return (
    <div className="flex flex-col gap-2">
      {(value !== null || logged) && (
        <div className="flex min-h-6 items-center justify-end gap-2">
          {value !== null ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="size-3" />
              Clear
            </button>
          ) : (
            logged && (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Logged today
                <span className={cn("inline-flex items-center gap-1 font-medium", logged.text)}>
                  <logged.Icon className="size-3.5" />
                  {logged.label}
                </span>
                {loggedToday?.nightmares && <span className="text-nightmares">· Nightmares</span>}
              </span>
            )
          )}
        </div>
      )}

      <LevelTiles
        options={SLEEP_OPTIONS}
        value={value}
        onChange={onChange}
        ariaLabel="Sleep quality"
        className="h-14 gap-1 [&_svg]:size-5"
      />
      {value === 1 && (
        <div className="flex justify-center">
          <button
            type="button"
            aria-pressed={nightmares}
            onClick={() => onNightmaresChange(!nightmares)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nightmares",
              nightmares && "border-nightmares/40 bg-nightmares/10 text-nightmares hover:bg-nightmares/15",
            )}
          >
            <MoonStar className="size-3.5" aria-hidden="true" />
            Nightmares
            {nightmares && <Check className="size-3" aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  );
}

export function SleepBadge({ value }: { value: SleepQuality }) {
  const o = SLEEP_OPTIONS[value];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-none border border-l-[3px] px-2 py-0.5 text-xs font-medium",
        o.badge,
      )}
    >
      <o.Icon className="size-3.5" />
      {o.label} sleep
    </span>
  );
}

/** Separate from the quality badge so nightmares are immediately recognisable in History. */
export function NightmareBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-none border border-nightmares/30 border-l-[3px] bg-nightmares/10 px-2 py-0.5 text-xs font-medium text-nightmares">
      <MoonStar className="size-3.5" aria-hidden="true" />
      Nightmares
    </span>
  );
}
