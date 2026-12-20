"use client";

import { useEffect, useRef, useState } from "react";
import { format, isToday } from "date-fns";
import { toast } from "sonner";
import { CalendarDays, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EntryFields, ENTRY_DEFAULTS, type EntryFieldsValue } from "@/components/entry-fields";
import { firstUnrated, toEntryActivities } from "@/components/activity-picker";
import { useActivityLookup } from "@/hooks/use-lists";
import { encodeEntryNote, hasXMarker, savedXNotes, validateXNotes } from "@/lib/x-notes";
import { clearEntryDraft, isDraftWorthKeeping, loadEntryDraft, saveEntryDraft } from "@/lib/entry-draft";
import { firstUnratedPerson, toEntryPeople } from "@/components/people-picker";
import {
  useCreateEntry,
  useMarkers,
  useLatestMetrics,
  usePeople,
  useSleepLoggedOn,
  type LatestMetrics,
} from "@/hooks/use-entries";

/** Fresh form: sliders carry over from the previous log; success, sleep, activities, people, markers and note start empty. */
function freshFields(sliders: LatestMetrics | null | undefined): EntryFieldsValue {
  return sliders ? { ...ENTRY_DEFAULTS, ...sliders } : ENTRY_DEFAULTS;
}

export function EntryForm() {
  const today = new Date();
  const latest = useLatestMetrics();

  return (
    <Card className="entry-form-card flex min-h-0 w-full flex-col">
      <CardHeader className="entry-form-header shrink-0 flex-row items-center justify-between">
        <h1 className="font-semibold leading-tight tracking-tight">New Entry</h1>
        <time dateTime={format(today, "yyyy-MM-dd")} className="entry-form-date flex items-center gap-2 text-muted-foreground">
          <CalendarDays className="size-4" aria-hidden />
          {format(today, "EEE, d MMM yyyy")}
        </time>
      </CardHeader>
      <CardContent className="entry-form-content flex min-h-0 flex-1 flex-col">
        {latest.isPending ? (
          // Wait for the previous log's values so the sliders don't visibly jump from the defaults.
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          // On error, fall back to the defaults rather than blocking a new entry.
          <EntryFormBody initial={freshFields(latest.data)} todayKey={format(today, "yyyy-MM-dd")} />
        )}
      </CardContent>
    </Card>
  );
}

function EntryFormBody({ initial, todayKey }: { initial: EntryFieldsValue; todayKey: string }) {
  // An unsaved draft (e.g. the tab was reloaded mid-note) wins over the fresh form.
  const [restored] = useState(loadEntryDraft);
  const [fields, setFields] = useState<EntryFieldsValue>(() => restored?.fields ?? initial);
  // What "untouched" means for the draft: the carried-over sliders, updated after each save.
  const baseline = useRef(initial);
  // Bumped after each save so the optional sections (Activities, People, Markers) fold back up.
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (isDraftWorthKeeping(fields, baseline.current)) saveEntryDraft(fields);
    else clearEntryDraft();
  }, [fields]);

  useEffect(() => {
    if (!restored) return;
    const at = new Date(restored.savedAt);
    const when = isToday(at) ? format(at, "HH:mm") : format(at, "EEE d MMM, HH:mm");
    const id = toast("Unsaved draft restored", {
      description: `From ${when}`,
      duration: 8000,
      action: {
        label: "Discard",
        onClick: () => {
          clearEntryDraft();
          setFields(baseline.current);
          setFormKey((k) => k + 1);
        },
      },
    });
    return () => void toast.dismiss(id);
  }, [restored]);
  const create = useCreateEntry();
  const { data: sleepLoggedToday } = useSleepLoggedOn(todayKey);
  const { data: people } = usePeople();
  const { data: markers } = useMarkers();
  const activityInfo = useActivityLookup();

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
    const xError = validateXNotes(xNotes, fields.people, hasXMarker(fields.markers, markers));
    if (xError) { toast.error(xError); return; }
    try {
      await create.mutateAsync({
        ...rest,
        note: encodeEntryNote(fields.note, savedXNotes(xNotes)),
        activities: toEntryActivities(fields.activities),
        people: toEntryPeople(fields.people),
        entry_date: todayKey,
      });
      toast.success("Entry saved");
      // The log just saved is now the "previous log", so keep its slider values.
      const { mood, energy, flow } = fields;
      baseline.current = freshFields({ mood, energy, flow });
      clearEntryDraft();
      setFields(baseline.current);
      setFormKey((k) => k + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save entry");
    }
  }

  return (
    <>
      <EntryFields
        key={formKey}
        value={fields}
        onChange={(patch) => setFields((f) => ({ ...f, ...patch }))}
        sleepLoggedToday={sleepLoggedToday}
        fill
      />
      <Button onClick={handleSave} disabled={create.isPending} className="entry-save w-full" size="lg">
        {create.isPending && <Loader2 className="size-4 animate-spin" />}
        Save Entry
      </Button>
    </>
  );
}
