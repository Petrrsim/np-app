"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { CheckCircle, Download, Loader2, Target, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChallengeCard } from "@/components/challenges/challenge-card";
import { NewChallengeDialog } from "@/components/challenges/new-challenge-dialog";
import { useChallengeAction, useChallenges } from "@/hooks/use-challenges";
import { challengeProgress, dateKey, validateChallengeEdit, type Challenge, type NewChallenge } from "@/lib/challenges";
import { dayToDate, todayDay, toDay } from "@/lib/stats";
import { downloadFile } from "@/lib/export";
import { errorMessage } from "@/lib/utils";

function useToday() {
  const [today, setToday] = useState(todayDay);
  useEffect(() => {
    const refresh = () => setToday(todayDay());
    const interval = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return today;
}

export default function ChallengesPage() {
  const today = useToday();
  const query = useChallenges();
  const action = useChallengeAction();
  const [showArchive, setShowArchive] = useState(false);
  const items = useMemo(() => {
    if (!query.data) return [];
    const byId = new Map<string, string[]>();
    for (const day of query.data.days) {
      const existing = byId.get(day.challenge_id) ?? [];
      existing.push(day.day);
      byId.set(day.challenge_id, existing);
    }
    return [...query.data.challenges].sort((a, b) => b.start_date.localeCompare(a.start_date) || b.created_at.localeCompare(a.created_at))
      .map((challenge) => {
        const days = byId.get(challenge.id) ?? [];
        return { challenge, days, progress: challengeProgress(challenge, days, today) };
      });
  }, [query.data, today]);

  const active = items.filter((i) => i.progress.status === "active");
  const upcoming = items.filter((i) => i.progress.status === "upcoming").reverse();
  const earned = items.filter((i) => i.progress.status === "achieved").sort((a, b) => b.progress.end - a.progress.end);
  const archive = items.filter((i) => i.progress.status === "missed" || i.progress.status === "cancelled");
  const due = items.filter((i) => i.progress.editable);
  const doneToday = due.filter((i) => i.progress.doneToday).length;
  const pending = action.isPending;
  const blocked = pending || query.isError || !query.data;

  async function create(input: NewChallenge) {
    try {
      await action.mutateAsync({ kind: "create", input });
      toast.success("Challenge created. You’ve got this!");
      return true;
    } catch (e) {
      toast.error(errorMessage(e, "Could not create challenge."));
      return false;
    }
  }

  async function edit(challenge: Challenge, days: string[], input: NewChallenge) {
    if (blocked) return false;
    const now = todayDay();
    const issue = validateChallengeEdit(input, challenge, days, now);
    if (issue) { toast.error(issue); return false; }
    try {
      await action.mutateAsync({ kind: "edit", id: challenge.id, input });
      const before = challengeProgress(challenge, days, now);
      const after = challengeProgress({ ...challenge, ...input }, days, now);
      if (before.status !== "achieved" && after.status === "achieved") {
        toast.success("Achievement unlocked!", { description: input.reward ? "Reward earned: " + input.reward : input.title });
      } else {
        toast.success("Challenge updated.");
      }
      return true;
    } catch (e) {
      toast.error(errorMessage(e, "Could not update challenge."));
      return false;
    }
  }

  async function toggle(challenge: Challenge, days: string[], day: string, done: boolean) {
    const now = todayDay();
    const before = challengeProgress(challenge, days, now);
    if (blocked || !before.editable || toDay(day) < before.start || toDay(day) > Math.min(now, before.end)) return;
    try {
      await action.mutateAsync({ kind: "toggle", id: challenge.id, day, done });
      const next = done ? [...days, day] : days.filter((d) => d !== day);
      if (before.status !== "achieved" && challengeProgress(challenge, next, now).status === "achieved") {
        toast.success("Achievement unlocked!", { description: challenge.reward ? "Reward earned: " + challenge.reward : challenge.title });
      }
    } catch (e) {
      toast.error(errorMessage(e, "Could not save your check-in."));
    }
  }

  async function cancel(challenge: Challenge, days: string[]) {
    const status = challengeProgress(challenge, days, todayDay()).status;
    if (blocked || (status !== "active" && status !== "upcoming")) return;
    try {
      await action.mutateAsync({ kind: "cancel", id: challenge.id });
      toast.success("Challenge moved to archive.");
    } catch (e) {
      toast.error(errorMessage(e, "Could not cancel challenge."));
    }
  }

  function renderItem(item: typeof items[number]) {
    const { challenge, days, progress } = item;
    return <ChallengeCard key={challenge.id} challenge={challenge} progress={progress} today={today} pending={blocked} days={days}
      onEdit={(input) => edit(challenge, days, input)} onToggle={(day, done) => void toggle(challenge, days, day, done)} onCancel={() => void cancel(challenge, days)} />;
  }

  function exportChallenges() {
    if (!query.data || query.isError) return;
    downloadFile("np-challenges-" + dateKey(today) + ".json", JSON.stringify({
      format: "np-challenges", version: 1, exported_at: new Date().toISOString(), ...query.data,
    }, null, 2), "application/json");
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Challenges</h1>
          <p className="mt-1 text-sm text-muted-foreground">{format(dayToDate(today), "EEEE, d MMMM")} · Small steps, every day.</p>
        </div>
        <NewChallengeDialog today={today} pending={pending} disabled={blocked} onCreate={create} />
      </div>
      {query.isPending && <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading challenges" /></div>}
      {query.isError && (
        <Card className="flex flex-col items-start gap-2 p-4">
          <p role="alert" className="text-sm text-destructive">{errorMessage(query.error, "Could not load challenges.")}</p>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>Retry</Button>
        </Card>
      )}
      {query.data && (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Card className="p-3 text-center sm:p-4"><Target className="mx-auto mb-2 size-4 text-muted-foreground" /><div className="text-2xl font-semibold tabular-nums">{active.length}</div><div className="text-xs text-muted-foreground">Active</div></Card>
            <Card className="p-3 text-center sm:p-4"><CheckCircle className="mx-auto mb-2 size-4 text-success" /><div className="text-2xl font-semibold tabular-nums">{doneToday}/{due.length}</div><div className="text-xs text-muted-foreground">Done today</div></Card>
            <Card className="p-3 text-center sm:p-4"><Trophy className="mx-auto mb-2 size-4 text-feel-ok" /><div className="text-2xl font-semibold tabular-nums">{earned.length}</div><div className="text-xs text-muted-foreground">Achievements</div></Card>
          </div>
          {items.length === 0 && (
            <Card className="flex flex-col items-center gap-3 p-8 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-muted"><Target className="size-7 text-muted-foreground" /></div>
              <h2 className="font-semibold">Start your first challenge</h2>
              <p className="max-w-xs text-sm text-muted-foreground">Pick something you want to do regularly, choose how long, and check off each day.</p>
            </Card>
          )}
          {active.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Today’s challenges</h2>
              {active.sort((a, b) => Number(a.progress.doneToday) - Number(b.progress.doneToday)).map(renderItem)}
            </section>
          )}
          {upcoming.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Upcoming</h2>
              {upcoming.map(renderItem)}
            </section>
          )}
          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 px-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground"><Trophy className="size-4 text-feel-ok" /> Achievements</h2>
            {earned.length ? earned.map(renderItem) : <Card className="border-dashed p-5 text-sm text-muted-foreground">Your completed challenges and earned rewards will appear here.</Card>}
          </section>
          {archive.length > 0 && (
            <section className="flex flex-col gap-3">
              <button type="button" className="flex items-center justify-between px-1 text-left text-sm font-medium text-muted-foreground" aria-expanded={showArchive} onClick={() => setShowArchive(!showArchive)}>
                Archive · {archive.length} <span className="underline underline-offset-2">{showArchive ? "Hide" : "Show"}</span>
              </button>
              {showArchive && archive.map(renderItem)}
            </section>
          )}
          {items.length > 0 && (
            <div className="flex items-center justify-end">
              <Button size="sm" variant="ghost" disabled={query.isError} onClick={exportChallenges}><Download /> Export challenges</Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
