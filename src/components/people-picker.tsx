"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BatteryFull, BatteryLow, BatteryMedium, Loader2, User, X } from "lucide-react";
import type { EntryPerson, Person, PersonNp } from "@/types/db";
import { cn, errorMessage } from "@/lib/utils";
import { LevelTiles, type LevelOption } from "@/components/level-tiles";
import { useEntries, usePeople } from "@/hooks/use-entries";
import { useCreatePerson } from "@/hooks/use-people";
import { toast } from "sonner";
import { rankByUse } from "@/lib/people";
import { newPersonName } from "@/lib/search";
import { todayDay } from "@/lib/stats";
import { EmptyHint } from "@/components/marker-picker";
import { PersonSelect } from "@/components/person-select";

/** A person's NP (life energy). Reuses the feeling scale colours: rose → amber → teal. */
export const NP_OPTIONS: Record<PersonNp, LevelOption> = {
  1: {
    label: "Low",
    Icon: BatteryLow,
    text: "text-feel-rough",
    bar: "bg-feel-rough",
    active:
      "border-feel-rough/60 bg-linear-to-b from-feel-rough/20 to-feel-rough/5 shadow-[0_8px_20px_-12px_var(--feel-rough)]",
    badge: "border-feel-rough/30 bg-feel-rough/10 text-feel-rough",
  },
  2: {
    label: "OK",
    Icon: BatteryMedium,
    text: "text-feel-ok",
    bar: "bg-feel-ok",
    active:
      "border-feel-ok/60 bg-linear-to-b from-feel-ok/20 to-feel-ok/5 shadow-[0_8px_20px_-12px_var(--feel-ok)]",
    badge: "border-feel-ok/30 bg-feel-ok/10 text-feel-ok",
  },
  3: {
    label: "Great",
    Icon: BatteryFull,
    text: "text-feel-great",
    bar: "bg-feel-great",
    active:
      "border-feel-great/60 bg-linear-to-b from-feel-great/20 to-feel-great/5 shadow-[0_8px_20px_-12px_var(--feel-great)]",
    badge: "border-feel-great/30 bg-feel-great/10 text-feel-great",
  },
};

/** Tint for a rated person's card (border + faint wash), matching their NP. */
const NP_CARD: Record<PersonNp, string> = {
  1: "border-feel-rough/30 bg-feel-rough/[0.04]",
  2: "border-feel-ok/30 bg-feel-ok/[0.04]",
  3: "border-feel-great/30 bg-feel-great/[0.04]",
};

const CHIP =
  "flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all duration-200 hover:bg-accent active:scale-[0.97]";

/** Form-side person: picked but possibly not rated yet (`np: null`). */
export interface PersonDraft {
  person_id: number;
  np: PersonNp | null;
}

/** Name of the first picked-but-unrated person, or null when all are rated. */
export function firstUnratedPerson(drafts: PersonDraft[], people: Person[] | undefined): string | null {
  const d = drafts.find((p) => p.np === null);
  if (!d) return null;
  return people?.find((p) => p.id === d.person_id)?.name ?? "everyone";
}

/** Drops unrated drafts — callers validate with `firstUnratedPerson` first. */
export function toEntryPeople(drafts: PersonDraft[]): EntryPerson[] {
  return drafts.flatMap((d) => (d.np === null ? [] : [{ person_id: d.person_id, np: d.np }]));
}

/**
 * Optional people: toggle any number of the user's people (profiles are managed on the People page; New Entry supports quick-add),
 * then rate each picked person's NP (life energy, 1–3). Picked people keep their pick order.
 * A search-first chooser (shared with the X dialog) offers only unselected, visible people.
 * Suggestions keep their usage-based order. Selected people have separate rating cards.
 */
export function PeoplePicker({
  value,
  onChange,
  focused = false,
}: {
  value: PersonDraft[];
  onChange: (value: PersonDraft[]) => void;
  /** In New Entry, rate one person at a time instead of stacking rating cards. */
  focused?: boolean;
}) {
  const { data: people, isPending } = usePeople();
  const { data: entries } = useEntries();
  const create = useCreatePerson();
  const creating = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [activeId, setActiveId] = useState<number | null>(() => focused ? value.find((person) => person.np === null)?.person_id ?? null : null);
  const ratingTitle = useRef<HTMLSpanElement>(null);
  const activeDraft = focused ? value.find((person) => person.person_id === activeId) : undefined;
  useEffect(() => {
    if (focused && activeId !== null) ratingTitle.current?.focus({ preventScroll: true });
  }, [focused, activeId]);
  const npOf = new Map(value.map((p) => [p.person_id, p.np]));
  const today = todayDay();
  const ranked = useMemo(() => rankByUse(people ?? [], entries, today), [people, entries, today]);
  const candidates = ranked.filter((p) => !p.hidden && !npOf.has(p.id));
  const nameOf = (id: number) => people?.find((p) => p.id === id)?.name ?? "…";

  function select(id: number) {
    onChange([...value, { person_id: id, np: null }]);
    if (focused) setActiveId(id);
  }

  function add(id: number) {
    if (!creating.current && candidates.some((p) => p.id === id)) select(id);
  }

  async function createAndSelect(query: string) {
    const name = people && newPersonName(query, people);
    if (!name || creating.current) return;
    creating.current = true;
    try {
      const person = await create.mutateAsync({ name });
      // The profile is saved independently. Don't update a discarded/closed entry picker.
      if (mounted.current) select(person.id);
      toast.success(`${person.name} added`);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't add them"));
    } finally {
      creating.current = false;
    }
  }

  function remove(id: number) {
    onChange(value.filter((p) => p.person_id !== id));
    if (focused) setActiveId(null);
  }

  function rate(id: number, np: PersonNp | null) {
    onChange(value.map((p) => (p.person_id === id ? { ...p, np } : p)));
    if (focused && np !== null) setActiveId(null);
  }

  return (
    <div className="flex flex-col gap-2">
      {isPending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      {!focused && people && !people.some((p) => !p.hidden) && value.length === 0 && (
        <EmptyHint noun="people" href="/people" page="People" />
      )}
      {!activeDraft && (
        <PersonSelect
          candidates={candidates}
          label={value.length ? "Add another person" : "Add person"}
          onSelect={add}
          alwaysOpen={focused}
          allPeople={focused ? people : undefined}
          onCreate={focused && people ? (name) => void createAndSelect(name) : undefined}
          creating={create.isPending}
        />
      )}
      {focused && !activeDraft && value.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Selected · {value.length}</span>
          <div className="flex flex-wrap gap-2">
            {value.map(({ person_id, np }) => (
              <button
                key={person_id}
                type="button"
                aria-label={"Edit NP for " + nameOf(person_id)}
                disabled={create.isPending}
                onClick={() => setActiveId(person_id)}
                className={cn(CHIP, "min-h-9 min-w-0 max-w-full text-foreground", np !== null ? NP_OPTIONS[np].badge : "border-feel-ok/40 text-feel-ok")}
              >
                <User className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{nameOf(person_id)}</span>
                <span className="shrink-0">{np === null ? "Rate" : NP_OPTIONS[np].label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {focused && activeDraft && (
        <button type="button" onClick={() => setActiveId(null)} className="flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to people
        </button>
      )}

      {(focused ? (activeDraft ? [activeDraft] : []) : value).map(({ person_id, np }) => {
        const label = nameOf(person_id);
        return (
          <div
            key={person_id}
            className={cn(
              "flex flex-col gap-2 rounded-xl border border-border bg-background/40 p-3 transition-colors duration-200",
              np && NP_CARD[np],
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                ref={focused ? ratingTitle : undefined}
                tabIndex={focused ? -1 : undefined}
                className={cn(
                  "flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium transition-colors outline-none",
                  np && NP_OPTIONS[np].text,
                )}
              >
                <User className="size-4" />
                {label}
                {np === null && <span className="text-xs font-normal text-muted-foreground">Their NP?</span>}
              </span>
              <button
                type="button"
                onClick={() => remove(person_id)}
                aria-label={`Remove ${label}`}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <LevelTiles
              options={NP_OPTIONS}
              value={np}
              onChange={(v) => rate(person_id, v)}
              ariaLabel={`${label}'s NP`}
              className="h-16"
            />
          </div>
        );
      })}
    </div>
  );
}

export function PersonBadge({ name, np }: { name: string; np: PersonNp }) {
  const o = NP_OPTIONS[np];
  return (
    <span
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-card py-0.5 pl-1 pr-1 text-xs font-medium text-foreground"
    >
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <User className="size-3" aria-hidden="true" />
      </span>
      <span className="min-w-0 break-words">{name}</span>
      <span className={cn("inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px]", o.badge)}>
        <o.Icon className="size-3" aria-hidden="true" />
        {o.label}
      </span>
    </span>
  );
}

const CHIP_ON = "border-foreground bg-foreground text-background hover:bg-foreground/90";

/** Search-first History filter: selected people remain visible as removable chips. */
export function PeopleFilter({
  people,
  counts,
  value,
  onChange,
}: {
  people: Person[];
  counts: Map<number, number>;
  value: number[];
  onChange: (value: number[]) => void;
}) {
  const candidates = useMemo(() => {
    const picked = new Set(value);
    // Prioritize people with the most logs in the current date / note / marker / ! scope.
    // Keep hidden people and zero-count matches available for historical searches.
    return people
      .filter((p) => !picked.has(p.id))
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  }, [people, counts, value]);

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <PersonSelect
        candidates={candidates}
        label={value.length ? "Add another person" : "Filter by person"}
        counts={counts}
        onSelect={(id) => {
          if (!value.includes(id)) onChange([...value, id]);
        }}
      />
      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {value.map((id) => {
            const name = people.find((p) => p.id === id)?.name ?? "Unknown person";
            const count = counts.get(id) ?? 0;
            return (
              <button
                key={id}
                type="button"
                aria-label={"Remove " + name + " filter"}
                onClick={() => onChange(value.filter((v) => v !== id))}
                className={cn(CHIP, CHIP_ON, "min-w-0 max-w-full")}
              >
                <User className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                <span className="min-w-0 break-words">{name}</span>
                <span className="shrink-0 tabular-nums text-background/70">{count}</span>
                <X className="size-3 shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
