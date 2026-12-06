"use client";

import { Plus } from "lucide-react";
import type { Person } from "@/types/db";

/** Compact native person chooser, shared by ordinary entries and X observations. */
export function PersonSelect({
  candidates,
  label,
  onSelect,
  taggedIds,
}: {
  candidates: Pick<Person, "id" | "name">[];
  label: string;
  onSelect: (id: number) => void;
  taggedIds?: ReadonlySet<number>;
}) {
  if (!candidates.length) return null;

  return (
    <label className="flex flex-col gap-1.5 text-xs font-medium">
      <span className="flex items-center gap-1"><Plus className="size-3.5" /> {label}</span>
      <select value="" onChange={(e) => { if (e.target.value) onSelect(Number(e.target.value)); }}
        className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground">
        <option value="" disabled>Select person…</option>
        {candidates.map((p) => (
          <option key={p.id} value={p.id}>{p.name}{taggedIds?.has(p.id) ? " (on this log)" : ""}</option>
        ))}
      </select>
    </label>
  );
}
