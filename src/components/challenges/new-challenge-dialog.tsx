"use client";

import { useState } from "react";
import { CalendarDays, Clock, Gift, Plus, Trophy, Loader2, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { dateKey, requiredDays, validateChallenge, validateChallengeEdit, type Challenge, type NewChallenge } from "@/lib/challenges";

export function NewChallengeDialog({ today, pending, disabled, onCreate, challenge, days = [] }: {
  today: number;
  pending: boolean;
  disabled: boolean;
  onCreate: (input: NewChallenge) => Promise<boolean>;
  challenge?: Challenge;
  days?: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant={challenge ? "ghost" : "default"} disabled={disabled}>
          {challenge ? <><Pencil /> Edit</> : <><Plus /> New challenge</>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{challenge ? "Edit challenge" : "New challenge"}</DialogTitle>
          <DialogDescription>{challenge ? "Update your goals and reward. Your completed days stay saved." : "Make a small daily commitment. Earn an achievement when you finish."}</DialogDescription>
        </DialogHeader>
        {open && <ChallengeForm today={today} pending={pending} challenge={challenge} days={days} onCreate={async (input) => {
          if (await onCreate(input)) setOpen(false);
        }} />}
      </DialogContent>
    </Dialog>
  );
}

function ChallengeForm({ today, pending, onCreate, challenge, days }: {
  today: number;
  pending: boolean;
  onCreate: (input: NewChallenge) => Promise<void>;
  challenge?: Challenge;
  days: readonly string[];
}) {
  const initialWeeks = !challenge || challenge.duration_days % 7 === 0;
  const [title, setTitle] = useState(challenge?.title ?? "");
  const [minutes, setMinutes] = useState(String(challenge?.minutes_per_day ?? 10));
  const [length, setLength] = useState(challenge ? String(challenge.duration_days / (initialWeeks ? 7 : 1)) : "2");
  const [unit, setUnit] = useState<"days" | "weeks">(initialWeeks ? "weeks" : "days");
  const [start, setStart] = useState(challenge?.start_date ?? dateKey(today));
  const [cheats, setCheats] = useState(challenge?.cheat_days_per_week ?? 0);
  const [reward, setReward] = useState(challenge?.reward ?? "");
  const startLocked = !!challenge && days.length > 0;
  const minStart = challenge && challenge.start_date < dateKey(today) ? challenge.start_date : dateKey(today);
  const [error, setError] = useState("");
  const duration = Number(length) * (unit === "weeks" ? 7 : 1);
  const validDuration = Number.isInteger(duration) && duration >= 1 && duration <= 365;
  const target = validDuration ? requiredDays(duration, cheats) : 0;
  const validMinutes = Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 1440;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const input: NewChallenge = {
      title: title.trim(), minutes_per_day: Number(minutes), start_date: start,
      duration_days: duration, cheat_days_per_week: cheats, reward: reward.trim(),
    };
    const issue = challenge ? validateChallengeEdit(input, challenge, days, today) : validateChallenge(input, today);
    if (issue) { setError(issue); return; }
    setError("");
    await onCreate(input);
  }

  return (
    <form className="flex min-w-0 flex-col gap-4" onSubmit={submit}>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Challenge name
        <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Learn German, read, study a course…" maxLength={120} required disabled={pending} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          <span className="flex items-center gap-1.5"><Clock className="size-4 text-muted-foreground" /> Minutes / day</span>
          <Input type="number" inputMode="numeric" min={1} max={1440} step={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} required disabled={pending} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          <span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-muted-foreground" /> Start date</span>
          <Input className="min-w-0 px-2" type="date" min={minStart} value={start} onChange={(e) => setStart(e.target.value)} required disabled={pending || startLocked} />
          {startLocked && <span className="text-xs font-normal text-muted-foreground">Fixed after your first check-in.</span>}
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="challenge-duration" className="text-sm font-medium">Duration</label>
        <div className="flex gap-2">
          <Input id="challenge-duration" className="min-w-0 flex-1" type="number" inputMode="numeric" min={1} max={unit === "weeks" ? 52 : 365} step={1}
            value={length} onChange={(e) => setLength(e.target.value)} required disabled={pending} />
          <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Duration unit">
            {(["days", "weeks"] as const).map((u) => (
              <button key={u} type="button" disabled={pending} aria-pressed={unit === u} onClick={() => setUnit(u)}
                className={cn("rounded-md px-3 text-xs font-medium capitalize", unit === u ? "bg-card shadow-sm" : "text-muted-foreground")}>{u}</button>
            ))}
          </div>
        </div>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Cheat days per week
        <select className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm" value={cheats} onChange={(e) => setCheats(Number(e.target.value))} disabled={pending}>
          {Array.from({ length: 7 }, (_, n) => <option key={n} value={n}>{n === 0 ? "None — every day" : n + (n === 1 ? " day" : " days")}</option>)}
        </select>
        <span className="text-xs font-normal text-muted-foreground">Missed days are automatically counted as cheat days up to your weekly limit. Weeks start on your challenge’s start date; partial weeks are prorated down.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span className="flex items-center gap-1.5"><Gift className="size-4 text-muted-foreground" /> Reward <span className="font-normal text-muted-foreground">(optional)</span></span>
        <Input value={reward} onChange={(e) => setReward(e.target.value)} maxLength={500} placeholder="Treat yourself to something…" disabled={pending} />
      </label>
      {validDuration && validMinutes && (
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/70 p-3 text-center">
          <div><p className="text-lg font-semibold tabular-nums">{duration}</p><p className="text-[11px] text-muted-foreground">Days</p></div>
          <div><p className="text-lg font-semibold tabular-nums">{target}</p><p className="text-[11px] text-muted-foreground">Required</p></div>
          <div><p className="text-lg font-semibold tabular-nums">{Math.round(target * Number(minutes) / 60 * 10) / 10}h</p><p className="text-[11px] text-muted-foreground">Min. effort</p></div>
        </div>
      )}
      {challenge && <p className="text-xs text-muted-foreground">Duration, daily minutes and cheat days apply to the whole challenge. Progress and achievement requirements will be recalculated; recorded days will not be removed.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter><Button type="submit" disabled={pending || !title.trim()}>{pending ? <Loader2 className="animate-spin" /> : challenge ? <Pencil /> : <Trophy />} {challenge ? "Save changes" : "Start challenge"}</Button></DialogFooter>
    </form>
  );
}
