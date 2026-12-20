"use client";

import { Check, Minus, X, type LucideIcon } from "lucide-react";
import type { SuccessStep } from "@/types/db";
import { cn } from "@/lib/utils";

export const SUCCESS_OPTIONS: Record<
  SuccessStep,
  { label: string; badgeLabel: string; Icon: LucideIcon; text: string; bar: string; active: string; badge: string }
> = {
  [-1]: {
    label: "No",
    badgeLabel: "Not success",
    Icon: X,
    text: "text-destructive",
    bar: "bg-destructive",
    active:
      "border-destructive/60 bg-linear-to-b from-destructive/20 to-destructive/5 shadow-[0_8px_20px_-12px_var(--destructive)]",
    badge: "border-destructive/30 bg-destructive/10 text-destructive",
  },
  0: {
    label: "Neutral",
    badgeLabel: "Neutral",
    Icon: Minus,
    text: "text-foreground",
    bar: "bg-foreground",
    active:
      "border-foreground/40 bg-linear-to-b from-foreground/10 to-foreground/[0.03] shadow-[0_8px_20px_-12px_var(--foreground)]",
    badge: "border-border bg-muted text-muted-foreground",
  },
  1: {
    label: "Yes",
    badgeLabel: "Success",
    Icon: Check,
    text: "text-success",
    bar: "bg-success",
    active:
      "border-success/60 bg-linear-to-b from-success/20 to-success/5 shadow-[0_8px_20px_-12px_var(--success)]",
    badge: "border-success/30 bg-success/10 text-success",
  },
};

const STEPS: SuccessStep[] = [-1, 0, 1];

/** Three-segment marker: the segment at this step's position (left / centre / right) is lit. */
function StepMarker({ step, bar, lit }: { step: SuccessStep; bar: string; lit: boolean }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {STEPS.map((n) => (
        <span
          key={n}
          className={cn(
            "h-1 w-3.5 rounded-full transition-colors",
            n === step ? (lit ? bar : "bg-muted-foreground/45") : "bg-muted-foreground/15",
          )}
        />
      ))}
    </span>
  );
}

export function SuccessButtons({
  value,
  onChange,
  segmented = false,
}: {
  value: SuccessStep;
  onChange: (value: SuccessStep) => void;
  segmented?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="entry-label flex min-h-6 items-center text-sm font-medium">Success</span>
      <div
        role="radiogroup"
        aria-label="Success"
        className={cn("grid grid-cols-3", segmented ? "entry-segments gap-1 rounded-xl bg-muted p-1" : "gap-2")}
      >
        {STEPS.map((step) => {
          const o = SUCCESS_OPTIONS[step];
          const selected = value === step;
          return (
            <button
              key={step}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(step)}
              className={cn(
                "group flex items-center justify-center gap-1.5 font-medium text-muted-foreground transition-all duration-200 active:scale-[0.97]",
                segmented
                  ? cn("rounded-lg text-sm hover:text-foreground", selected && cn("bg-card shadow-sm", o.text))
                  : cn("h-20 max-sm:h-16 max-sm:gap-1 flex-col rounded-xl border border-border bg-card text-xs hover:bg-accent", selected && cn(o.active, o.text, "hover:bg-transparent")),
              )}
            >
              <o.Icon
                className={cn(
                  "transition-transform duration-200 group-hover:-translate-y-0.5",
                  segmented ? "size-4" : "size-6 max-sm:size-5",
                  selected && "scale-110",
                )}
                strokeWidth={selected ? 2.5 : 1.75}
              />
              {o.label}
              {!segmented && <StepMarker step={step} bar={o.bar} lit={selected} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SuccessBadge({ value }: { value: SuccessStep | null }) {
  // Neutral and unrecorded success are the default, not noteworthy log badges.
  if (value !== 1 && value !== -1) return null;
  const o = SUCCESS_OPTIONS[value];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold",
        value === 1 ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground",
      )}
    >
      <o.Icon className="size-3.5" strokeWidth={2.5} />
      {o.badgeLabel}
    </span>
  );
}
