"use client";

import { useId, useState } from "react";
import { Activity, Moon, Tag, User, X, type LucideIcon } from "lucide-react";
import type { SleepQuality, SuccessStep, XNote } from "@/types/db";
import { cn } from "@/lib/utils";
import { MetricSlider } from "@/components/metric-slider";
import { SuccessButtons } from "@/components/success-buttons";
import { SLEEP_OPTIONS, SleepPicker } from "@/components/sleep-picker";
import { ActivityPicker, type ActivityDraft } from "@/components/activity-picker";
import { PeoplePicker, type PersonDraft } from "@/components/people-picker";
import { MarkerPicker } from "@/components/marker-picker";
import { Textarea } from "@/components/ui/textarea";
import { XNotesDialog } from "@/components/x-notes-dialog";
import { useMarkers, usePeople } from "@/hooks/use-entries";
import { hasXMarker, savedXNotes } from "@/lib/x-notes";
import { toast } from "sonner";

export interface EntryFieldsValue {
  mood: number;
  energy: number;
  flow: number;
  success: SuccessStep;
  /** Whether this log is marked important. */
  important: boolean;
  /** null = no sleep logged on this entry */
  sleep: SleepQuality | null;
  /** Picked activities; each must be rated before saving (see `firstUnrated`). */
  activities: ActivityDraft[];
  /** Picked people; each must get an NP rating before saving (see `firstUnratedPerson`). */
  people: PersonDraft[];
  /** Picked marker ids. */
  markers: number[];
  note: string;
  /** Person-specific observations stored within the encrypted diary note. */
  xNotes?: XNote[];
}

export const ENTRY_DEFAULTS: EntryFieldsValue = {
  mood: 6,
  energy: 6,
  flow: 6,
  success: 0,
  important: false,
  sleep: null,
  activities: [],
  people: [],
  markers: [],
  note: "",
  xNotes: [],
};

type Extra = "sleep" | "activities" | "people" | "markers";

/** What one button in the extras row shows. */
interface ExtraButton {
  key: Extra;
  label: string;
  Icon: LucideIcon;
  /** Has a value on this log (icon goes bold / tinted). */
  filled: boolean;
  /** Extra classes for the icon (e.g. the sleep level colour) when not open. */
  iconClass?: string;
  /** Corner badge: a count, or a colour dot (sleep). */
  badge: { kind: "count"; n: number; warn: boolean } | { kind: "dot"; className: string } | null;
}

/**
 * One row of toggles for the optional parts of a log. Tapping one opens its picker below the
 * row (one at a time; tap again to close). Corner badges show what's set: a count (amber while
 * a pick still needs a rating) or, for sleep, a dot in the logged level's colour.
 */
function ExtrasBar({
  buttons,
  open,
  onToggle,
  panelId,
  important,
  onImportantToggle,
}: {
  buttons: ExtraButton[];
  open: Extra | null;
  onToggle: (key: Extra) => void;
  panelId: string;
  important: boolean;
  onImportantToggle: () => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {buttons.map(({ key, label, Icon, filled, iconClass, badge }) => {
        const on = open === key;
        return (
          <button
            key={key}
            type="button"
            aria-expanded={on}
            aria-controls={on ? panelId : undefined}
            onClick={() => onToggle(key)}
            className={cn(
              "relative flex h-14 max-sm:h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-card px-1 text-[11px] font-medium text-muted-foreground transition-all duration-200 hover:bg-accent active:scale-[0.97] sm:text-xs",
              filled && "text-foreground",
              on && "border-foreground bg-foreground text-background hover:bg-foreground/90",
            )}
          >
            <Icon className={cn("size-4.5 shrink-0", !on && iconClass)} strokeWidth={on || filled ? 2.25 : 1.75} />
            <span className="max-w-full truncate">{label}</span>
            {badge?.kind === "count" && (
              <span
                className={cn(
                  "absolute right-1 top-1 min-w-4 rounded-full px-1 text-center text-[10px] font-semibold leading-4 tabular-nums",
                  badge.warn ? "bg-feel-ok text-white" : on ? "bg-background text-foreground" : "bg-foreground text-background",
                )}
                title={badge.warn ? "Needs a rating" : undefined}
              >
                {badge.n}
              </span>
            )}
            {badge?.kind === "dot" && (
              <span className={cn("absolute right-1.5 top-1.5 size-2 rounded-full", badge.className)} aria-hidden />
            )}
          </button>
        );
      })}
      <button
        type="button"
        aria-label="Mark entry as important"
        aria-pressed={important}
        onClick={onImportantToggle}
        className={cn(
          "relative flex h-14 max-sm:h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-card px-1 text-[11px] font-medium text-muted-foreground transition-all duration-200 hover:bg-accent active:scale-[0.97] sm:text-xs",
          important && "border-black bg-black/10 text-black ring-1 ring-black",
        )}
      >
        <span aria-hidden="true" className="flex size-4.5 items-center justify-center text-lg font-extrabold leading-none text-black">!</span>
        <span className="max-w-full truncate">Important</span>
      </button>
    </div>
  );
}

function countBadge(n: number, warn = false): ExtraButton["badge"] {
  return n > 0 ? { kind: "count", n, warn } : null;
}

export function EntryFields({
  value,
  onChange,
  sleepLoggedToday,
  fill = false,
}: {
  value: EntryFieldsValue;
  onChange: (patch: Partial<EntryFieldsValue>) => void;
  sleepLoggedToday?: SleepQuality | null;
  /** Phones: stretch to the parent's height, growing the Note box (New Entry fits one screen). */
  fill?: boolean;
}) {
  const [open, setOpen] = useState<Extra | null>(null);
  const [xOpen, setXOpen] = useState(false);
  const { data: markers } = useMarkers();
  const { data: people } = usePeople();
  const xNotes = value.xNotes ?? [];
  const hasX = hasXMarker(value.markers, markers);
  const xCount = savedXNotes(xNotes).length;

  function openXNotes() {
    // With just one tagged person the editor can be ready immediately; multiple people require an explicit choice.
    if (!xNotes.length && value.people.length === 1) {
      const p = people?.find((p) => p.id === value.people[0].person_id);
      if (p) onChange({ xNotes: [{ personId: p.id, name: p.name, text: "" }] });
    }
    setXOpen(true);
  }

  function changeMarkers(ids: number[]) {
    const nextX = hasXMarker(ids, markers);
    if (hasX && !nextX) {
      if (xCount) { toast.error("Remove the X notes before removing marker X."); return; }
      onChange({ markers: ids, xNotes: [] });
    } else {
      onChange({ markers: ids });
      if (!hasX && nextX) { setOpen(null); openXNotes(); }
    }
  }

  function changePeople(next: PersonDraft[]) {
    const dropped = (id: number | null) => value.people.some((p) => p.person_id === id) && !next.some((p) => p.person_id === id);
    if (xNotes.some((n) => dropped(n.personId) && n.text.trim())) {
      toast.error("Remove this person’s X note before untagging them.");
      return;
    }
    onChange({ people: next, xNotes: xNotes.filter((n) => !dropped(n.personId)) });
  }
  const panelId = useId();
  const sleep = value.sleep ? SLEEP_OPTIONS[value.sleep] : null;
  const buttons: ExtraButton[] = [
    {
      key: "sleep",
      label: "Sleep",
      Icon: sleep?.Icon ?? Moon,
      filled: !!sleep,
      iconClass: sleep?.text,
      badge: sleep ? { kind: "dot", className: sleep.bar } : null,
    },
    {
      key: "activities",
      label: "Activities",
      Icon: Activity,
      filled: value.activities.length > 0,
      badge: countBadge(value.activities.length, value.activities.some((a) => a.feeling === null)),
    },
    {
      key: "people",
      label: "People",
      Icon: User,
      filled: value.people.length > 0,
      badge: countBadge(value.people.length, value.people.some((p) => p.np === null)),
    },
    {
      key: "markers",
      label: "Markers",
      Icon: Tag,
      filled: value.markers.length > 0,
      badge: countBadge(value.markers.length),
    },
  ];

  return (
    <div className={cn("flex flex-col gap-5 max-sm:gap-4", fill && "max-sm:flex-1 max-sm:justify-between")}>
      <MetricSlider label="Mood" value={value.mood} onChange={(v) => onChange({ mood: v })} />
      <MetricSlider label="Energy" value={value.energy} onChange={(v) => onChange({ energy: v })} />
      <MetricSlider label="Flow" value={value.flow} onChange={(v) => onChange({ flow: v })} />
      <SuccessButtons value={value.success} onChange={(v) => onChange({ success: v })} />
      <div className="flex flex-col gap-3">
        <ExtrasBar
          buttons={buttons}
          open={open}
          onToggle={(key) => setOpen((o) => (o === key ? null : key))}
          panelId={panelId}
          important={value.important}
          onImportantToggle={() => onChange({ important: !value.important })}
        />
        {open && (
          <div id={panelId}>
            {open === "sleep" && (
              <SleepPicker
                value={value.sleep}
                onChange={(v) => onChange({ sleep: v })}
                loggedToday={sleepLoggedToday}
              />
            )}
            {open === "activities" && (
              <ActivityPicker value={value.activities} onChange={(v) => onChange({ activities: v })} />
            )}
            {open === "people" && <PeoplePicker value={value.people} onChange={changePeople} />}
            {open === "markers" && (
              <MarkerPicker value={value.markers} onChange={changeMarkers} />
            )}
          </div>
        )}
      </div>
      {(hasX || xNotes.length > 0) && (
        <button type="button" onClick={openXNotes} className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm font-medium text-destructive">
          <span className="flex items-center gap-1.5"><X className="size-4" /> X notes</span>
          <span className="text-xs">{xCount ? `${xCount} ${xCount === 1 ? "person" : "people"} · Edit` : "Add observation"}</span>
        </button>
      )}
      <XNotesDialog open={xOpen} onOpenChange={setXOpen} notes={xNotes} tagged={value.people} people={people}
        onChange={(notes, tagged) => onChange({ xNotes: notes, people: tagged })} />
      <div className={cn("flex flex-col gap-2", fill && "max-sm:max-h-32 max-sm:flex-1")}>
        {/* Phones: the placeholder stands in for the label to save a row. */}
        <span className="text-sm font-medium max-sm:sr-only">Note</span>
        <Textarea
          aria-label="Note"
          className={cn(fill && "max-sm:min-h-18 max-sm:flex-1")}
          value={value.note}
          onChange={(e) => onChange({ note: e.target.value })}
          placeholder="What's up bro?"
          rows={5}
        />
      </div>
    </div>
  );
}
