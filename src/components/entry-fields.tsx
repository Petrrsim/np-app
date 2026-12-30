"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Activity, ChevronRight, Moon, Tag, User, X, type LucideIcon } from "lucide-react";
import type { SleepQuality, SuccessStep, XNote } from "@/types/db";
import { cn } from "@/lib/utils";
import { changeSleepQuality, type SleepSelection } from "@/lib/sleep-state";
import { MetricSlider } from "@/components/metric-slider";
import { SuccessButtons } from "@/components/success-buttons";
import { SLEEP_OPTIONS, SleepPicker } from "@/components/sleep-picker";
import { ActivityPicker, type ActivityDraft } from "@/components/activity-picker";
import { PeoplePicker, type PersonDraft } from "@/components/people-picker";
import { MarkerPicker } from "@/components/marker-picker";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
  nightmares: boolean;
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
  nightmares: false,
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
 * One row of toggles for the optional parts of a log. New Entry opens a dialog; History Edit
 * opens its existing inline picker. Corner badges show what's set: a count (amber while
 * a pick still needs a rating) or, for sleep, a dot in the logged level's colour.
 */
function ExtrasBar({
  buttons,
  open,
  onToggle,
  panelId,
  modal,
}: {
  buttons: ExtraButton[];
  open: Extra | null;
  onToggle: (key: Extra, trigger: HTMLButtonElement) => void;
  panelId: string;
  modal: boolean;
}) {
  return (
    <div className="entry-options grid grid-cols-4 gap-2">
      {buttons.map(({ key, label, Icon, filled, iconClass, badge }) => {
        const on = open === key;
        return (
          <button
            key={key}
            type="button"
            aria-expanded={on}
            aria-haspopup={modal ? "dialog" : undefined}
            aria-controls={on ? panelId : undefined}
            onClick={(event) => onToggle(key, event.currentTarget)}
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
            {modal && <ChevronRight className="entry-chevron hidden size-4 text-muted-foreground" aria-hidden />}
          </button>
        );
      })}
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
  sleepLoggedToday?: SleepSelection | null;
  /** New Entry: fixed-screen layout with separate optional-field dialogs. */
  fill?: boolean;
}) {
  const [open, setOpen] = useState<Extra | null>(null);
  const [xOpen, setXOpen] = useState(false);
  const extraTrigger = useRef<HTMLButtonElement | null>(null);
  const extraDialog = useRef<HTMLDivElement>(null);
  const extraTitle = useRef<HTMLHeadingElement>(null);
  const openingX = useRef(false);
  const { data: markers } = useMarkers();
  const { data: people } = usePeople();
  const xNotes = value.xNotes ?? [];
  const hasX = hasXMarker(value.markers, markers);
  const xCount = savedXNotes(xNotes).length;

  // Use the visual viewport on phones so the search dialog remains usable above the keyboard.
  useEffect(() => {
    if (!fill || !open) return;
    const viewport = window.visualViewport;
    const dialog = extraDialog.current;
    if (!viewport || !dialog) return;
    function sync() {
      if (!viewport || !dialog) return;
      if (window.matchMedia("(max-width: 639px)").matches) {
        dialog.style.setProperty("--np-dialog-top", `${viewport.offsetTop + 12}px`);
        dialog.style.setProperty("--np-dialog-height", `${Math.max(120, viewport.height - 24)}px`);
      } else {
        dialog.style.removeProperty("--np-dialog-top");
        dialog.style.removeProperty("--np-dialog-height");
      }
    }
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, [fill, open]);

  function openXNotes() {
    openingX.current = true;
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
      badge: sleep ? { kind: "dot", className: value.nightmares ? "bg-nightmares" : sleep.bar } : null,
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

  const activeExtra = buttons.find((button) => button.key === open);
  const xAvailable = hasX || xNotes.length > 0;
  const picker = open === "sleep" ? (
    <SleepPicker
      value={value.sleep}
      nightmares={value.nightmares}
      onChange={(v) => {
        onChange(changeSleepQuality(v, value.nightmares));
        // Poor sleep reveals the optional nightmares pill. Other choices still close immediately.
        if (fill && v !== 1) setOpen(null);
      }}
      onNightmaresChange={(nightmares) => onChange({ nightmares })}
      loggedToday={sleepLoggedToday}
    />
  ) : open === "activities" ? (
    <ActivityPicker value={value.activities} onChange={(v) => onChange({ activities: v })} focused={fill} />
  ) : open === "people" ? (
    <PeoplePicker value={value.people} onChange={changePeople} focused={fill} />
  ) : open === "markers" ? (
    <MarkerPicker value={value.markers} onChange={changeMarkers} />
  ) : null;

  return (
    <div className={cn("entry-fields flex flex-col gap-5 max-sm:gap-4", fill && "min-h-0 flex-1")}>
      <div className="entry-ratings contents">
        <div className="entry-metrics flex flex-col gap-5 max-sm:gap-4">
          <MetricSlider label="Mood" value={value.mood} onChange={(v) => onChange({ mood: v })} showIcon={fill} />
          <MetricSlider label="Energy" value={value.energy} onChange={(v) => onChange({ energy: v })} showIcon={fill} />
          <MetricSlider label="Flow" value={value.flow} onChange={(v) => onChange({ flow: v })} showIcon={fill} />
        </div>
        <div className="entry-success">
          <SuccessButtons value={value.success} onChange={(v) => onChange({ success: v })} segmented={fill} />
        </div>
      </div>
      <div className="entry-extras flex flex-col gap-3">
        {fill && <span className="entry-details-label hidden font-medium">Details</span>}
        <ExtrasBar
          buttons={buttons}
          open={open}
          onToggle={(key, trigger) => {
            extraTrigger.current = trigger;
            if (fill && key === "people" && open !== key) {
              // Mount and focus while still in the initiating tap (important for iOS keyboards).
              flushSync(() => setOpen(key));
              extraDialog.current?.querySelector<HTMLInputElement>("[data-person-search]")?.focus({ preventScroll: true });
            } else {
              setOpen((o) => (o === key ? null : key));
            }
          }}
          panelId={panelId}
          modal={fill}
        />
        {!fill && open && <div id={panelId}>{picker}</div>}
      </div>
      {fill && (
        <Dialog open={open !== null} onOpenChange={(next) => { if (!next) setOpen(null); }}>
          {open && activeExtra && (
            <DialogContent
              id={panelId}
              ref={extraDialog}
              className="flex max-h-[var(--np-dialog-height,calc(100dvh-24px))] flex-col gap-3 overflow-hidden max-sm:top-[var(--np-dialog-top,12px)] max-sm:translate-y-0 max-sm:p-4"
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                const search = open === "people" ? extraDialog.current?.querySelector<HTMLInputElement>("[data-person-search]") : null;
                (search ?? extraTitle.current)?.focus({ preventScroll: true });
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                if (!openingX.current) extraTrigger.current?.focus({ preventScroll: true });
              }}
            >
              <DialogHeader className="shrink-0 pr-6">
                <DialogTitle ref={extraTitle} tabIndex={-1} className="flex items-center gap-2 outline-none">
                  <activeExtra.Icon className="size-5" aria-hidden="true" />
                  {activeExtra.label}
                </DialogTitle>
                <DialogDescription>
                  {open === "sleep" ? "How did you sleep?"
                    : open === "people" ? "Search for a person and rate their NP."
                      : open === "activities" ? "Choose an activity and rate how it felt."
                        : "Choose the markers for this entry."}
                </DialogDescription>
              </DialogHeader>
              <div className="min-h-0 overflow-y-auto overscroll-contain py-1">{picker}</div>
              <DialogFooter className="shrink-0">
                <Button type="button" className="w-full" onClick={() => setOpen(null)}>Done</Button>
              </DialogFooter>
            </DialogContent>
          )}
        </Dialog>
      )}
      {!fill && xAvailable && (
        <button type="button" onClick={openXNotes} className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm font-medium text-destructive">
          <span className="flex items-center gap-1.5"><X className="size-4" /> X notes</span>
          <span className="text-xs">{xCount ? `${xCount} ${xCount === 1 ? "person" : "people"} · Edit` : "Add observation"}</span>
        </button>
      )}
      <XNotesDialog open={xOpen} onOpenChange={(next) => { setXOpen(next); if (!next) openingX.current = false; }} notes={xNotes} tagged={value.people} people={people}
        onChange={(notes, tagged) => onChange({ xNotes: notes, people: tagged })} />
      <div className="entry-note flex min-w-0 flex-col gap-1">
        <div className="flex shrink-0 items-center justify-between">
          <span className="entry-label text-sm font-medium">Note</span>
          {fill && xAvailable && (
            <button type="button" onClick={openXNotes} aria-label="Edit X notes" className="ml-auto mr-2 flex h-6 items-center gap-1 rounded-md border border-destructive/30 bg-destructive/5 px-2 text-xs font-medium text-destructive">
              <X className="size-3" aria-hidden="true" /> X notes{xCount ? ` · ${xCount}` : ""}
            </button>
          )}
          <button
            type="button"
            aria-label="Mark entry as important"
            aria-pressed={value.important}
            title="Important entry"
            onClick={() => onChange({ important: !value.important })}
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card text-base font-extrabold leading-none text-black transition-colors hover:bg-accent active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black",
              value.important && "border-black bg-black/10 ring-1 ring-inset ring-black",
            )}
          >
            <span aria-hidden="true">!</span>
          </button>
        </div>
        <Textarea
          aria-label="Note"
          className={cn(fill && "resize-none")}
          value={value.note}
          onChange={(e) => onChange({ note: e.target.value })}
          placeholder="What's up bro?"
          rows={5}
        />
      </div>
    </div>
  );
}
