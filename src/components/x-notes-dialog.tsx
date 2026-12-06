"use client";

import { X, Plus } from "lucide-react";
import type { Person, PersonNp, XNote } from "@/types/db";
import type { PersonDraft } from "@/components/people-picker";
import { NP_OPTIONS } from "@/components/people-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function XNotesDialog({
  open, onOpenChange, notes, tagged, people, onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notes: XNote[];
  tagged: PersonDraft[];
  people: Person[] | undefined;
  onChange: (notes: XNote[], people: PersonDraft[]) => void;
}) {
  const chosen = new Set(notes.map((n) => n.personId));
  const taggedIds = new Set(tagged.map((p) => p.person_id));
  const candidates = (people ?? [])
    .filter((p) => (!p.hidden || taggedIds.has(p.id)) && !chosen.has(p.id))
    .sort((a, b) => Number(taggedIds.has(b.id)) - Number(taggedIds.has(a.id)) || a.name.localeCompare(b.name));

  function add(id: number) {
    const person = people?.find((p) => p.id === id);
    if (!person || chosen.has(id)) return;
    onChange(
      [...notes, { personId: id, name: person.name, text: "" }],
      taggedIds.has(id) ? tagged : [...tagged, { person_id: id, np: null }],
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <X className="size-5" /> X · Toxic behavior
          </DialogTitle>
          <DialogDescription>
            Record the specific behavior you observed. Each note belongs to one person and is saved with this log.
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-3">
          {notes.map((n, i) => {
            const person = people?.find((p) => p.id === n.personId);
            const tag = tagged.find((p) => p.person_id === n.personId);
            return (
              <section key={n.personId ?? "archived-" + i} className="space-y-2 rounded-xl border border-destructive/25 bg-destructive/[0.03] p-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={"x-note-" + i} className="min-w-0 break-words text-sm font-semibold">
                    {person?.name ?? n.name}{!person && people ? " (archived)" : ""}
                  </label>
                  <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={"Remove X note for " + n.name}
                    onClick={() => onChange(notes.filter((_, j) => j !== i), tagged)}>
                    <X className="size-4" />
                  </Button>
                </div>
                {tag && (
                  <div className="flex items-center gap-1.5" role="group" aria-label={"NP for " + n.name}>
                    <span className="mr-1 text-xs text-muted-foreground">NP</span>
                    {([1, 2, 3] as PersonNp[]).map((np) => (
                      <button key={np} type="button" aria-pressed={tag.np === np}
                        className={cn("rounded-md border px-2 py-1 text-xs font-medium", tag.np === np ? NP_OPTIONS[np].badge : "border-border bg-card text-muted-foreground")}
                        onClick={() => onChange(notes, tagged.map((p) => p.person_id === n.personId ? { ...p, np } : p))}>
                        {NP_OPTIONS[np].label}
                      </button>
                    ))}
                  </div>
                )}
                <Textarea id={"x-note-" + i} value={n.text} rows={4} maxLength={10000}
                  placeholder="What exactly happened? What did they say or do?"
                  onChange={(e) => onChange(notes.map((v, j) => j === i ? { ...v, text: e.target.value } : v), tagged)}
                  className="min-h-24 bg-card" />
              </section>
            );
          })}
          {candidates.length > 0 ? (
            <label className="flex flex-col gap-1.5 text-xs font-medium">
              <span className="flex items-center gap-1"><Plus className="size-3.5" /> {notes.length ? "Add another person" : "Who was involved?"}</span>
              <select value="" onChange={(e) => { if (e.target.value) add(Number(e.target.value)); }}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground">
                <option value="" disabled>Select person…</option>
                {candidates.map((p) => <option key={p.id} value={p.id}>{p.name}{taggedIds.has(p.id) ? " (on this log)" : ""}</option>)}
              </select>
            </label>
          ) : !notes.length && (
            <p className="text-sm text-muted-foreground">{people ? "Add a person on the People page first." : "Loading people…"}</p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
