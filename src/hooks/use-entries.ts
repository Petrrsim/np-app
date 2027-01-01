import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { local, transaction } from "@/lib/vault-db";
import {fetchAllEntries,save} from "@/lib/vault-entries";
import { changeSleepQuality, type SleepSelection } from "@/lib/sleep-state";
import type {
  DecryptedEntry,
  Marker,
  Person,
  SaveEntryPayload,
  SleepQuality,
  UpdateEntryPayload,
} from "@/types/db";

export const ENTRIES_KEY = ["entries"] as const;
export const MARKERS_KEY = ["markers"] as const;
export const PEOPLE_KEY = ["people"] as const;
export const ACTIVITIES_KEY = ["activities"] as const;
export const GROUPS_KEY = ["person-groups"] as const;
export const LINKS_KEY = ["person-links"] as const;

/** Columns of `np_people` the app reads (the list, pickers and the People page share them). */
export const PERSON_COLUMNS = "id, name, hidden, position, note, note_updated_at, vibe, romantic";

const entriesQuery = {
  queryKey: ENTRIES_KEY,
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const entries = await fetchAllEntries();
    return entries.sort((a, b) => {
      if (a.entry_date === b.entry_date) {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return a.entry_date < b.entry_date ? 1 : -1;
    }) as DecryptedEntry[];
  },
};

export function useEntries() {
  return useQuery(entriesQuery);
}

/** Warms the history cache in the background so History opens without a loading state. */
export function usePrefetchEntries(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (enabled) void qc.prefetchQuery(entriesQuery);
  }, [enabled, qc]);
}

export interface LatestMetrics {
  mood: number;
  energy: number;
  flow: number;
}

/**
 * Slider values from the most recent log (any day), used to seed New Entry.  `null` = no logs yet.
 */
export function useLatestMetrics() {
  return useQuery({
    queryKey: [...ENTRIES_KEY, "latest-metrics"],
    queryFn: async (): Promise<LatestMetrics | null> => {
      const { data, error } = await local
        .from("np_entries")
        .select("mood, energy, flow")
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        mood: Math.round(Number(data.mood ?? 6)),
        energy: Math.round(Number(data.energy ?? 6)),
        flow: Math.round(Number(data.flow ?? 6)),
      };
    },
  });
}

/** Sleep quality already logged on an entry for `entryDate` (newest wins), or null. */
export function useSleepLoggedOn(entryDate: string) {
  return useQuery({
    // Prefixed with ENTRIES_KEY so every entry mutation's invalidation refreshes it too.
    queryKey: [...ENTRIES_KEY, "sleep-on", entryDate],
    queryFn: async (): Promise<SleepSelection | null> => {
      const { data, error } = await local
        .from("np_entries")
        .select("sleep_quality, has_nightmares")
        .eq("entry_date", entryDate)
        .not("sleep_quality", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data ? changeSleepQuality(data.sleep_quality as SleepQuality, data.has_nightmares) : null;
    },
  });
}

export function useCreateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveEntryPayload) => save(payload),
    // Not awaited (the save button shouldn't wait for it); "all" also refreshes the cached
    // history while still on New Entry, so History already has the new log when opened.
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ENTRIES_KEY, refetchType: "all" });
    },
  });
}

export function useUpdateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateEntryPayload) => save(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ENTRIES_KEY }),
  });
}

export function useDeleteEntry() {
  const qc = useQueryClient();
  return useMutation({
    // np_entry_activities / np_entry_people / np_entry_markers rows go with it (on delete cascade).
    mutationFn: async (id: number) => transaction(async (local) => {
      const { error } = await local.from("np_entries").delete().eq("id", id).run();
      if (error) throw error;
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ENTRIES_KEY }),
  });
}

/** The user's marker list, in their manual order (then creation order). */
export function useMarkers() {
  return useQuery({
    queryKey: MARKERS_KEY,
    queryFn: async (): Promise<Marker[]> => {
      const { data, error } = await local
        .from("np_markers")
        .select("id, name, hidden, position")
        .order("position", { nullsFirst: false })
        .order("id").run();
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateMarker() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<Marker> => transaction(async (local) => {
      const { data, error } = await local
        .from("np_markers")
        .insert({ name: name.trim() })
        .select("id, name, hidden, position")
        .single();
      if (error) {
        // Unique (user_id, lower(name)) violation.
        if (error.code === "23505") throw new Error(`Marker "${name.trim()}" already exists`);
        throw error;
      }
      return data;
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: MARKERS_KEY }),
  });
}

/** The user's people list, in their manual order (then creation order). */
export function usePeople() {
  return useQuery({
    queryKey: PEOPLE_KEY,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await local
        .from("np_people")
        .select(PERSON_COLUMNS)
        .order("position", { nullsFirst: false })
        .order("id").run();
      if (error) throw error;
      return data ?? [];
    },
  });
}
