"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { local, transaction } from "@/lib/vault-db";
import type { Challenge, ChallengeDay, NewChallenge } from "@/lib/challenges";

interface ChallengeData {
  challenges: Challenge[];
  days: ChallengeDay[];
}

const PAGE = 500;

async function loadChallenges(userId: string): Promise<Challenge[]> {
  const all: Challenge[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await local.from("np_challenges")
      .select("id, title, minutes_per_day, start_date, duration_days, cheat_days_per_week, reward, created_at, cancelled_at")
      .eq("user_id", userId).order("id").range(from, from + PAGE - 1).run();
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

async function loadDays(userId: string): Promise<ChallengeDay[]> {
  const all: ChallengeDay[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await local.from("np_challenge_days")
      .select("challenge_id, day, completed_at").eq("user_id", userId)
      .order("challenge_id").order("day").range(from, from + PAGE - 1).run();
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

export function useChallenges() {
  const { user } = useAuth();
  const id = user?.id;
  return useQuery({
    queryKey: ["challenges", id],
    enabled: !!id,
    staleTime: 10_000,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    queryFn: async (): Promise<ChallengeData> => {
      if (!id) throw new Error("Sign in first.");
      const [challenges, days] = await Promise.all([loadChallenges(id), loadDays(id)]);
      return { challenges, days };
    },
  });
}

type Action =
  | { kind: "create"; input: NewChallenge }
  | { kind: "edit"; id: string; input: NewChallenge }
  | { kind: "toggle"; id: string; day: string; done: boolean }
  | { kind: "cancel"; id: string };

export function useChallengeAction() {
  const { user } = useAuth();
  const id = user?.id;
  const qc = useQueryClient();
  const key = ["challenges", id] as const;
  return useMutation({
    mutationFn: async (action: Action) => transaction(async (local) => {
      if (!id) throw new Error("Sign in first.");
      if (action.kind === "create") {
        const { data, error } = await local.from("np_challenges")
          .insert({ ...action.input, user_id: id })
          .select("id, title, minutes_per_day, start_date, duration_days, cheat_days_per_week, reward, created_at, cancelled_at").single();
        if (error) throw error;
        qc.setQueryData<ChallengeData>(key, (old) => old ? {
          ...old, challenges: [...old.challenges.filter((c) => c.id !== data.id), data],
        } : old);
      } else if (action.kind === "edit") {
        const { data, error } = await local.from("np_challenges").update(action.input)
          .eq("user_id", id).eq("id", action.id).is("cancelled_at", null)
          .select("id, title, minutes_per_day, start_date, duration_days, cheat_days_per_week, reward, created_at, cancelled_at").single();
        if (error) throw error;
        qc.setQueryData<ChallengeData>(key, (old) => old ? {
          ...old, challenges: old.challenges.map((c) => c.id === data.id ? data : c),
        } : old);
      } else if (action.kind === "toggle") {
        if (action.done) {
          const { error } = await local.from("np_challenge_days").upsert(
            { challenge_id: action.id, user_id: id, day: action.day },
            { onConflict: "challenge_id,day", ignoreDuplicates: true },
          ).run();
          if (error) throw error;
        } else {
          const { error } = await local.from("np_challenge_days").delete()
            .eq("user_id", id).eq("challenge_id", action.id).eq("day", action.day).run();
          if (error) throw error;
        }
        qc.setQueryData<ChallengeData>(key, (old) => {
          if (!old) return old;
          const previous = old.days.find((d) => d.challenge_id === action.id && d.day === action.day);
          const days = old.days.filter((d) => d.challenge_id !== action.id || d.day !== action.day);
          if (action.done) days.push(previous ?? { challenge_id: action.id, day: action.day, completed_at: new Date().toISOString() });
          return { ...old, days };
        });
      } else {
        const { data, error } = await local.from("np_challenges").update({ cancelled_at: new Date().toISOString() })
          .eq("user_id", id).eq("id", action.id).is("cancelled_at", null).select("id, cancelled_at").single();
        if (error) throw error;
        qc.setQueryData<ChallengeData>(key, (old) => old ? {
          ...old, challenges: old.challenges.map((c) => c.id === data.id ? { ...c, cancelled_at: data.cancelled_at } : c),
        } : old);
      }
    }),
    onSettled: async () => { await qc.invalidateQueries({ queryKey: key }); },
  });
}
