"use client";

import { Smile, Waves, Zap } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

const metrics = {
  Mood: { Icon: Smile, accent: "[--metric-color:var(--chart-mood)]" },
  Energy: { Icon: Zap, accent: "[--metric-color:var(--chart-energy)]" },
  Flow: { Icon: Waves, accent: "[--metric-color:var(--chart-flow)]" },
};
const steps = Array.from({ length: 12 }, (_, i) => i + 1);

export function MetricSlider({
  label,
  value,
  onChange,
  showScale,
}: {
  label: keyof typeof metrics;
  value: number;
  onChange: (value: number) => void;
  showScale?: boolean;
}) {
  const { Icon, accent } = metrics[label];
  return (
    <div className={cn("entry-metric flex flex-col gap-2.5 max-sm:gap-2", accent)}>
      <div className="entry-metric-label flex items-center justify-between max-sm:h-5">
        <span className="entry-label flex items-center gap-2 text-sm font-medium">
          {showScale && <Icon className="entry-metric-icon" aria-hidden />}
          {label}
        </span>
        <span className="text-sm tabular-nums text-muted-foreground">
          <span className="entry-score text-base font-semibold text-foreground">{value}</span>
          <span className="opacity-60">/12</span>
        </span>
      </div>
      <Slider
        className="entry-slider"
        aria-label={label}
        min={1}
        max={steps.length}
        step={1}
        value={[value]}
        onValueChange={(v) => onChange(v[0])}
      >
        {showScale && (
          <span className="entry-scale pointer-events-none absolute inset-x-0 bottom-0 hidden justify-between text-xs tabular-nums text-muted-foreground" aria-hidden>
            {steps.map((n) => (
              <span key={n} className={cn("w-6 text-center", n === value && "font-bold text-foreground")}>{n}</span>
            ))}
          </span>
        )}
      </Slider>
    </div>
  );
}
