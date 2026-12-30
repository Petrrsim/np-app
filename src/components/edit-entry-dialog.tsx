"use client";

import { useState } from "react";
import { Pencil, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { DecryptedEntry, SuccessStep } from "@/types/db";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EntryFields, type EntryFieldsValue } from "@/components/entry-fields";
import { firstUnrated, toEntryActivities } from "@/components/activity-picker";
import { useActivityLookup } from "@/hooks/use-lists";
import { encodeEntryNote, hasXMarker, savedXNotes, validateXNotes } from "@/lib/x-notes";
import { firstUnratedPerson, toEntryPeople } from "@/components/people-picker";
import { useMarkers, usePeople, useUpdateEntry } from "@/hooks/use-entries";

function toFields(e: DecryptedEntry): EntryFieldsValue {
  return {
    mood: e.mood ?? 6,
    energy: e.energy ?? 6,
    flow: e.flow ?? 6,
    success: (e.success_step ?? 0) as SuccessStep,
    sleep: e.sleep_quality ?? null,
    nightmares: e.has_nightmares === true && e.sleep_quality === 1,
    important: e.is_important ?? false,
    activities: (e.activities ?? []).map((a) => ({ ...a })),
    people: (e.people ?? []).map((p) => ({ ...p })),
    markers: [...(e.markers ?? [])],
    note: e.comment ?? "",
    xNotes: (e.xNotes ?? []).map((n) => ({ ...n })),
  };
}

export function EditEntryDialog({ entry }: { entry: DecryptedEntry }) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<EntryFieldsValue>(() => toFields(entry));
  const update = useUpdateEntry();
  const { data: people } = usePeople();
  const { data: markers } = useMarkers();
  const activityInfo = useActivityLookup();

  function handleOpenChange(next: boolean) {
    if (next) setFields(toFields(entry));
    setOpen(next);
  }

  async function handleSave() {
    const unrated = firstUnrated(fields.activities, activityInfo);
    if (unrated) {
      toast.error(`Rate how ${unrated} felt`);
      return;
    }
    const unratedPerson = firstUnratedPerson(fields.people, people);
    if (unratedPerson) {
      toast.error(`Rate ${unratedPerson}'s NP`);
      return;
    }
    const { xNotes = [], ...rest } = fields;
    // Legacy marker-only logs remain editable. Newly added X requires a person-specific note.
    const required = hasXMarker(fields.markers, markers) && (!hasXMarker(entry.markers ?? [], markers) || !!entry.xNotes?.some((n) => n.personId !== null && fields.people.some((p) => p.person_id === n.personId)));
    const xError = validateXNotes(xNotes, fields.people, required);
    if (xError) { toast.error(xError); return; }
    try {
      await update.mutateAsync({
        id: entry.id,
        ...rest,
        note: encodeEntryNote(fields.note, savedXNotes(xNotes)),
        activities: toEntryActivities(fields.activities),
        people: toEntryPeople(fields.people),
      });
      toast.success("Entry updated");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update entry");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Edit entry">
          <Pencil className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit entry</DialogTitle>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto pr-1">
          <EntryFields value={fields} onChange={(patch) => setFields((f) => ({ ...f, ...patch }))} />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleSave} disabled={update.isPending}>
            {update.isPending && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
