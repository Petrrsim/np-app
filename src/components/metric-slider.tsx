"use client";

import { Smile, Waves, Zap } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

const metrics = {
  Mood: { Icon: Smile, accent: "[--metric-color:var(--chart-mood)]" },
  Energy: { Icon: Zap, accent: "[--metric-color:var(--chart-energy)]" },
  Flow: { Icon: Waves, accent: "[--metric-color:var(--chart-flow)]" },
};

export function MetricSlider({
  label,
  value,
  onChange,
  showIcon,
}: {
  label: keyof typeof metrics;
  value: number;
  onChange: (value: number) => void;
  showIcon?: boolean;
}) {
  const { Icon, accent } = metrics[label];
  return (
    <div className={cn("entry-metric flex flex-col gap-2.5 max-sm:gap-2", accent)}>
      <div className="entry-metric-label flex items-center justify-between max-sm:h-5">
        <span className="entry-label flex items-center gap-2 text-sm font-medium">
          {showIcon && <Icon className="entry-metric-icon" aria-hidden />}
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
        max={12}
        step={1}
        value={[value]}
        onValueChange={(v) => onChange(v[0])}
      />
    </div>
  );
}
