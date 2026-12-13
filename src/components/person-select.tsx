"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Plus, Search, User, X } from "lucide-react";
import type { Person } from "@/types/db";
import { searchPeople } from "@/lib/search";
import { cn } from "@/lib/utils";

const MAX_RESULTS = 5;

/** Search-first person chooser, shared by entries, X observations and History filters. */
export function PersonSelect({
  candidates,
  label,
  onSelect,
  taggedIds,
  counts,
}: {
  candidates: Pick<Person, "id" | "name">[];
  label: string;
  onSelect: (id: number) => void;
  taggedIds?: ReadonlySet<number>;
  /** Optional log counts for the History filter. */
  counts?: ReadonlyMap<number, number>;
}) {
  const inputId = useId();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => searchPeople(candidates, query), [candidates, query]);
  const results = matches.slice(0, MAX_RESULTS);
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));
  const activePerson = results[activeIndex];

  function close() {
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  function choose(id: number, dismissKeyboard = false) {
    close();
    onSelect(id);
    if (dismissKeyboard) inputRef.current?.blur();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      if (results.length) {
        setActive(open ? (activeIndex + direction + results.length) % results.length : direction === 1 ? 0 : results.length - 1);
      }
    } else if (event.key === "Enter") {
      // Never submit the entry while using the search field.
      event.preventDefault();
      if (open && activePerson) choose(activePerson.id);
      else setOpen(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  if (!candidates.length) return null;

  return (
    <div className="flex min-w-0 flex-col gap-1.5" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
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
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activePerson ? listId + "-" + activePerson.id : undefined}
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
      {open && (
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
          <div id={listId} role="listbox" aria-label="Matching people" className="divide-y divide-border/60">
            {results.map((person, index) => (
              <button
                key={person.id}
                id={listId + "-" + person.id}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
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
          </div>
          <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
            {matches.length === 0
              ? "No matching people."
              : matches.length > MAX_RESULTS
                ? (query.trim() ? "Showing " + MAX_RESULTS + " of " + matches.length + " matches. Refine your search." : "Suggested people · Type to search all " + matches.length + ".")
                : results.length + (results.length === 1 ? " person" : " people")}
          </p>
        </div>
      )}
    </div>
  );
}
