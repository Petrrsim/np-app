"use client";

import { useState } from "react";
import { format } from "date-fns";
import { CalendarDays, Check, ChevronDown, Clock, Coffee, Gift, Trophy, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { NewChallengeDialog } from "@/components/challenges/new-challenge-dialog";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { dayToDate } from "@/lib/stats";
import { canEditChallenge, dateKey, type Challenge, type ChallengeProgress, type DayStatus, type NewChallenge } from "@/lib/challenges";

const dayStyles: Record<DayStatus, string> = {
  done: "border-success bg-success text-success-foreground",
  cheat: "border-feel-ok/30 bg-feel-ok/10 text-feel-ok",
  missed: "border-destructive/25 bg-destructive/5 text-destructive",
  today: "border-foreground bg-card text-foreground",
  future: "border-border bg-muted/40 text-muted-foreground/60",
  cancelled: "border-border bg-muted/40 text-muted-foreground/60 line-through",
};
const dayLabels: Record<DayStatus, string> = {
  done: "Completed", cheat: "Cheat day", missed: "Missed", today: "Due today", future: "Upcoming", cancelled: "Cancelled",
};
const statusLabels = { upcoming: "Upcoming", active: "In progress", achieved: "Achievement unlocked", missed: "Not completed", cancelled: "Cancelled" };

function DayCell({ cell, today, editable, pending, onToggle }: {
  cell: ChallengeProgress["weeks"][number]["cells"][number];
  today: number; editable: boolean; pending: boolean;
  onToggle: (day: string, done: boolean) => void;
}) {
  const changeable = editable && cell.day <= today;
  const label = "Day " + cell.number + " · " + format(dayToDate(cell.day), "d MMM yyyy") + " · " + dayLabels[cell.status];
  const inner = cell.status === "done" ? <Check className="size-4" />
    : cell.status === "cheat" ? <Coffee className="size-4" />
    : cell.status === "missed" ? <X className="size-4" /> : <span className="text-xs tabular-nums">{cell.number}</span>;
  const style = cn("flex aspect-square max-h-11 w-full items-center justify-center rounded-md border text-xs font-medium",
    dayStyles[cell.status], cell.day === today && "ring-2 ring-ring/25 ring-offset-1 ring-offset-card",
    changeable && "cursor-pointer transition-transform active:scale-95");
  return changeable ? (
    <button type="button" className={style} aria-label={label + (cell.status === "done" ? " — undo" : " — mark done")}
      aria-pressed={cell.status === "done"} title={label} disabled={pending}
      onClick={() => onToggle(cell.key, cell.status !== "done")}>{inner}</button>
  ) : <div className={style} title={label} aria-label={label}>{inner}</div>;
}

export function ChallengeCard({ challenge, progress: p, today, pending, days, onToggle, onCancel, onEdit }: {
  challenge: Challenge; progress: ChallengeProgress; today: number; pending: boolean;
  days: readonly string[];
  onToggle: (day: string, done: boolean) => void; onCancel: () => void;
  onEdit: (input: NewChallenge) => Promise<boolean>;
}) {
  const [expanded, setExpanded] = useState(false);
  const achieved = p.status === "achieved";
  const active = p.status === "active";
  const upcoming = p.status === "upcoming";
  const current = p.currentWeek;
  const shown = expanded ? p.weeks : current && active ? [current] : [];
  return (
    <Card className={cn("min-w-0 overflow-hidden", achieved && "border-feel-ok/30")}>
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground",
            achieved && "bg-feel-ok/10 text-feel-ok")}>
            {achieved ? <Trophy className="size-6" /> : <CalendarDays className="size-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-base font-semibold leading-snug">{challenge.title}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Clock className="size-3" />{challenge.minutes_per_day} min/day</span>
              <span>{active ? "Day " + p.dayNumber + " of " + challenge.duration_days : challenge.duration_days + " days"}</span>
            </p>
            <p className={cn("mt-1 text-xs font-medium", achieved ? "text-success" : "text-muted-foreground")}>
              {statusLabels[p.status]}{active && p.missed > 0 ? " · Behind weekly target" : ""}
            </p>
          </div>
          {p.editable && (
            <button type="button" onClick={() => onToggle(dateKey(today), !p.doneToday)} disabled={pending}
              title={p.doneToday ? "Undo today's check-in" : "Complete today's task"}
              aria-label={p.doneToday ? "Undo today for " + challenge.title : "Complete today for " + challenge.title}
              aria-pressed={p.doneToday}
              className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl border-2 transition-all active:scale-95 disabled:opacity-50",
                p.doneToday ? "border-success bg-success text-success-foreground" : "border-input bg-card text-muted-foreground hover:border-foreground")}>
              {p.doneToday && <Check className="size-6" />}
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
            <span className="font-medium tabular-nums">{p.completed}/{challenge.duration_days} days completed</span>
            <span className="text-muted-foreground tabular-nums">Target {p.credited}/{p.required}</span>
          </div>
          <div role="progressbar" aria-label="Weekly requirements fulfilled" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-success transition-[width] duration-300" style={{ width: p.percent + "%" }} />
          </div>
          <div className="flex flex-wrap justify-between gap-1 text-[11px] text-muted-foreground">
            <span>{format(dayToDate(p.start), "d MMM yyyy")} – {format(dayToDate(p.end), "d MMM yyyy")}</span>
            <span>{p.minutes} min at current goal</span>
          </div>
        </div>

        {active && current && (
          <div className="flex flex-wrap justify-between gap-1 rounded-lg bg-muted/60 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5"><Coffee className="size-3.5 text-feel-ok" /> Week {current.number}: {current.used}/{current.allowance} cheat days used</span>
            <span className="text-muted-foreground">{current.completed}/{current.target} required</span>
          </div>
        )}
        {upcoming && <p className="text-xs text-muted-foreground">Your first check-in opens on {format(dayToDate(p.start), "d MMM")}.</p>}
        {challenge.reward && (
          <div className={cn("flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm bg-muted/60", achieved && "bg-feel-ok/10")}>
            <Gift className={cn("mt-0.5 size-4 shrink-0", achieved ? "text-feel-ok" : "text-muted-foreground")} />
            <div className="min-w-0"><span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{achieved ? "Reward earned" : "Reward"}</span><span className="break-words">{challenge.reward}</span></div>
          </div>
        )}
        {p.missed > 0 && active && (
          <p className="text-xs text-destructive">Some earlier days exceed your cheat-day limit. You can correct check-ins you forgot while the challenge is open.</p>
        )}
        <div className="flex flex-col gap-2">
          {shown.map((week) => (
            <div key={week.number} className="space-y-1.5">
              <div className="flex justify-between gap-2 text-[11px] text-muted-foreground">
                <span>Week {week.number}</span>
                <span>{week.completed}/{week.target} required · {week.used}/{week.allowance} cheat</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {week.cells.map((cell) => <DayCell key={cell.key} cell={cell} today={today} editable={p.editable} pending={pending} onToggle={onToggle} />)}
              </div>
            </div>
          ))}
          {shown.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Check className="size-3 text-success" /> Done</span>
              <span className="inline-flex items-center gap-1"><Coffee className="size-3 text-feel-ok" /> Cheat</span>
              <span className="inline-flex items-center gap-1"><X className="size-3 text-destructive" /> Missed</span>
              {p.editable && <span>Tap a past day to correct it</span>}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className="-ml-2">
            {expanded ? "Hide full calendar" : "Full calendar"} <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
          </Button>
          {canEditChallenge(challenge, today) && <NewChallengeDialog challenge={challenge} days={days} today={today} pending={pending} disabled={pending} onCreate={onEdit} />}
          {(active || upcoming) && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button type="button" variant="ghost" size="sm" disabled={pending} className="text-muted-foreground hover:text-destructive">Cancel challenge</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancel this challenge?</AlertDialogTitle>
                  <AlertDialogDescription>{challenge.title} will move to your archive. Your completed days will stay saved, but you will not earn an achievement.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep going</AlertDialogCancel>
                  <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={onCancel}>Cancel challenge</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>
    </Card>
  );
}
