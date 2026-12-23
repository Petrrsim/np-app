"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Loader2, Plus, Search, User, UserPlus, X } from "lucide-react";
import type { Person } from "@/types/db";
import { newPersonName, searchPeople } from "@/lib/search";
import { cn } from "@/lib/utils";

const MAX_RESULTS = 5;

/** Search-first person chooser, shared by entries, X observations and History filters. */
export function PersonSelect({
  candidates,
  label,
  onSelect,
  taggedIds,
  counts,
  alwaysOpen = false,
  allPeople,
  onCreate,
  creating = false,
}: {
  candidates: Pick<Person, "id" | "name">[];
  label: string;
  onSelect: (id: number) => void;
  taggedIds?: ReadonlySet<number>;
  /** Optional log counts for the History filter. */
  counts?: ReadonlyMap<number, number>;
  /** New Entry keeps suggestions visible without requiring input focus. */
  alwaysOpen?: boolean;
  /** Full list, including hidden/selected people, for duplicate prevention. */
  allPeople?: readonly Pick<Person, "name">[];
  onCreate?: (name: string) => void;
  creating?: boolean;
}) {
  const inputId = useId();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => searchPeople(candidates, query), [candidates, query]);
  const results = matches.slice(0, MAX_RESULTS);
  const expanded = alwaysOpen || open;
  const createName = onCreate && allPeople ? newPersonName(query, allPeople) : null;
  const optionCount = results.length + (createName ? 1 : 0);
  const activeIndex = Math.min(active, Math.max(0, optionCount - 1));
  const activePerson = results[activeIndex];
  const createActive = !!createName && activeIndex === results.length;
  const createId = listId + "-create";

  function close() {
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  function choose(id: number, dismissKeyboard = false) {
    if (creating) return;
    close();
    onSelect(id);
    if (dismissKeyboard) inputRef.current?.blur();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || creating) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      if (optionCount) {
        setActive(expanded ? (activeIndex + direction + optionCount) % optionCount : direction === 1 ? 0 : optionCount - 1);
      }
    } else if (event.key === "Enter") {
      // Never submit the entry while using the search field.
      event.preventDefault();
      if (expanded && activePerson) choose(activePerson.id);
      else if (expanded && createActive && createName) onCreate?.(createName);
      else setOpen(true);
    } else if (event.key === "Escape" && (alwaysOpen ? !!query : open)) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  if (!alwaysOpen && !candidates.length) return null;

  return (
    <div className="flex min-w-0 flex-col gap-1.5" onBlur={(event) => {
      if (!alwaysOpen && !event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <label htmlFor={inputId} className="flex items-center gap-1 text-xs font-medium">
        <Plus className="size-3.5" aria-hidden="true" /> {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          data-person-search={alwaysOpen ? "" : undefined}
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded ? (activePerson ? listId + "-" + activePerson.id : createActive ? createId : undefined) : undefined}
          disabled={creating}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Search by name…"
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-9 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/10 sm:text-sm"
        />
        {query && (
          <button
            type="button"
            tabIndex={-1}
            disabled={creating}
            aria-label="Clear person search"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery("");
              setActive(0);
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {expanded && (
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
          <div id={listId} role="listbox" aria-label="Matching people" className="divide-y divide-border/60">
            {results.map((person, index) => (
              <button
                key={person.id}
                id={listId + "-" + person.id}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                disabled={creating}
                tabIndex={-1}
                onPointerDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={(event) => choose(person.id, event.detail > 0)}
                className={cn(
                  "flex min-h-10 w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left text-sm text-foreground hover:bg-accent",
                  index === activeIndex && "bg-accent",
                )}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <User className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 break-words">{person.name}</span>
                {taggedIds?.has(person.id) && <span className="shrink-0 text-[11px] text-muted-foreground">On this log</span>}
                {counts && (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {counts.get(person.id) ?? 0} {(counts.get(person.id) ?? 0) === 1 ? "log" : "logs"}
                  </span>
                )}
                <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}
            {createName && (
              <button
                id={createId}
                type="button"
                role="option"
                aria-selected={createActive}
                tabIndex={-1}
                disabled={creating}
                onPointerDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(results.length)}
                onClick={() => onCreate?.(createName)}
                className={cn(
                  "flex min-h-11 w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm font-medium text-foreground hover:bg-accent disabled:opacity-60",
                  createActive && "bg-accent",
                )}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                  {creating ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <UserPlus className="size-3.5" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1 break-words">{creating ? "Adding…" : <>Add “{createName}” as a new person</>}</span>
              </button>
            )}
          </div>
          <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
            {alwaysOpen && !query.trim() && onCreate
              ? "Type a name to search or add someone new."
              : alwaysOpen && query.trim().length > 40 && matches.length === 0
                ? "New names must be 40 characters or fewer."
                : matches.length === 0
              ? (alwaysOpen && allPeople && query.trim() && !createName ? "This name is already in your people." : "No matching people.")
              : matches.length > MAX_RESULTS
                ? (query.trim() ? "Showing " + MAX_RESULTS + " of " + matches.length + " matches. Refine your search." : "Suggested people · Type to search all " + matches.length + ".")
                : results.length + (results.length === 1 ? " person" : " people")}
          </p>
        </div>
      )}
    </div>
  );
}
