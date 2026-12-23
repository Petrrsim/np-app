"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, BellRing, CalendarDays, ChevronDown, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useEntries } from "@/hooks/use-entries";
import { activeAnniversaries, dipPeriods, type Anniversary, type DipSeverity } from "@/lib/anniversaries";
import { dayToDate, todayDay } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { DecryptedEntry } from "@/types/db";

const severityLabel: Record<DipSeverity, string> = { low: "Low NP", deep: "Deep dip", critical: "Mood or flow reached 1" };
const severityStyle: Record<DipSeverity, string> = {
  low: "border-amber-200 bg-amber-50 text-amber-800",
  deep: "border-rose-200 bg-rose-50 text-rose-800",
  critical: "border-rose-300 bg-rose-100 text-rose-900",
};

function rangeLabel(start: number, end: number) {
  const a = dayToDate(start), b = dayToDate(end);
  if (start === end) return format(a, "d MMM yyyy");
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return `${format(a, "d")}–${format(b, "d MMM yyyy")}`;
  if (a.getFullYear() === b.getFullYear()) return `${format(a, "d MMM")} – ${format(b, "d MMM yyyy")}`;
  return `${format(a, "d MMM yyyy")} – ${format(b, "d MMM yyyy")}`;
}

function noteTime(entry: DecryptedEntry) {
  if (!entry.created_at) return null;
  const date = parseISO(entry.created_at);
  return Number.isFinite(date.getTime()) && format(date, "yyyy-MM-dd") === entry.entry_date ? format(date, "HH:mm") : null;
}

function HistoricalLog({ entry, onNavigate }: { entry: DecryptedEntry; onNavigate: () => void }) {
  const time = noteTime(entry);
  const success = entry.success_step === 1 ? "Yes" : entry.success_step === -1 ? "No" : entry.success_step === 0 ? "Neutral" : "–";
  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{time ?? "Log"}{entry.is_important ? " · ! Important" : ""}</span>
        <Link href={`/history?entry=${entry.id}`} onClick={onNavigate} className="inline-flex shrink-0 items-center gap-1 rounded px-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Open log from ${entry.entry_date}${time ? ` at ${time}` : ""} in History`}>
          History <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[["Mood", entry.mood], ["Energy", entry.energy], ["Flow", entry.flow], ["Success", success]].map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col items-center rounded-md bg-muted/70 px-1 py-1.5">
            <span className="text-[10px] text-muted-foreground">{label}</span>
            <span className={cn("text-xs font-semibold tabular-nums", (label === "Mood" || label === "Flow") && value !== null && value !== undefined && Number(value) === 1 && "text-destructive")}>{value ?? "–"}</span>
          </div>
        ))}
      </div>
      {entry.comment?.trim() ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{entry.comment}</p> : !entry.xNotes?.length && <p className="text-xs italic text-muted-foreground">No note</p>}
      {entry.xNotes?.map((note, i) => <div key={`${note.personId}-${i}`} className="space-y-1 rounded-md border-l-2 border-destructive/40 bg-muted/50 p-2">
        <p className="break-words text-xs font-semibold text-muted-foreground">X note · {note.name}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{note.text}</p>
      </div>)}
    </div>
  );
}

function AnniversaryCard({ alert, today, onNavigate, initiallyOpen }: { alert: Anniversary; today: number; onNavigate: () => void; initiallyOpen: boolean }) {
  const total = alert.days.reduce((n, day) => n + day.entries.length, 0);
  return (
    <details open={initiallyOpen} className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-start gap-3 rounded-xl p-3.5 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <div className={cn("flex size-10 shrink-0 flex-col items-center justify-center rounded-lg border font-semibold tabular-nums leading-none", severityStyle[alert.severity])}>
          <span className="text-lg">{alert.years}</span><span className="text-[9px] uppercase">{alert.years === 1 ? "year" : "years"}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", severityStyle[alert.severity])}>{severityLabel[alert.severity]}</span>
            <span className="text-xs font-medium text-muted-foreground">{today < alert.anniversaryStart ? "Starts tomorrow" : today === alert.anniversaryStart ? "Starts today" : "Anniversary in progress"}</span>
          </div>
          <h3 className="text-sm font-semibold leading-snug sm:text-base">{rangeLabel(alert.start, alert.end)}</h3>
          <p className="text-xs text-muted-foreground">{alert.days.length} {alert.days.length === 1 ? "day" : "days"} · {total} {total === 1 ? "log" : "logs"} · Lowest NP estimate {alert.lowest.toFixed(1)}</p>
        </div>
        <ChevronDown className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t bg-muted/25 px-3.5 py-3.5">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><CalendarDays className="size-4 shrink-0" aria-hidden /> Anniversary: {rangeLabel(alert.anniversaryStart, alert.anniversaryEnd)}</div>
        {alert.days.map((day) => <section key={day.day} className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <h4 className="text-xs font-semibold">{format(dayToDate(day.day), "EEE, d MMM yyyy")}</h4>
            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">Daily NP estimate {day.score.toFixed(1)}</span>
          </div>
          {day.entries.map((entry) => <HistoricalLog key={entry.id} entry={entry} onNavigate={onNavigate} />)}
        </section>)}
      </div>
    </details>
  );
}

function useToday() {
  const [day, setDay] = useState(todayDay);
  useEffect(() => {
    const refresh = () => setDay(todayDay());
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return day;
}

export function AnniversaryAlerts() {
  const [open, setOpen] = useState(false);
  const today = useToday();
  const { data: entries, isLoading, isError, isFetching, refetch } = useEntries();
  const periods = useMemo(() => dipPeriods(entries ?? []), [entries]);
  const alerts = useMemo(() => activeAnniversaries(periods, today), [periods, today]);
  const count = alerts.length;
  const urgent = alerts.some((a) => a.severity !== "low");
  const label = count ? `${count} active NP anniversary ${count === 1 ? "reminder" : "reminders"}` : "NP anniversary reminders";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} className={cn("relative size-8 shrink-0 sm:size-10", count > 0 && (urgent ? "bg-rose-100 text-rose-800 hover:bg-rose-100 hover:text-rose-900" : "bg-amber-100 text-amber-800 hover:bg-amber-100 hover:text-amber-900"))}>
          {count ? <BellRing aria-hidden /> : <Bell aria-hidden />}
          {count > 0 && <span aria-hidden className={cn("absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-card px-0.5 text-[10px] font-bold leading-none text-white", urgent ? "bg-rose-700" : "bg-amber-700")}>{count > 9 ? "9+" : count}</span>}
        </Button>
      </DialogTrigger>
      <span className="sr-only" role="status">{count > 0 ? label : ""}</span>
      <DialogContent showCloseButton={false} className="flex max-h-[calc(100dvh-2rem)] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <div className="flex shrink-0 items-start justify-between gap-2 border-b px-4 py-4 sm:px-5">
          <div className="min-w-0 space-y-1.5">
            <DialogTitle className="flex items-center gap-2 leading-snug"><CalendarDays className="size-5 shrink-0 text-muted-foreground" aria-hidden /> NP anniversaries</DialogTitle>
            <DialogDescription>Historical reminders for reflection, not a prediction of how you will feel.</DialogDescription>
          </div>
          <DialogClose asChild><Button type="button" variant="ghost" size="icon" aria-label="Close" className="-mr-1 -mt-1 size-11 shrink-0"><X aria-hidden /></Button></DialogClose>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {isLoading ? <p className="py-8 text-center text-sm text-muted-foreground" role="status">Checking your diary…</p> : isError && !entries ? (
            <div className="space-y-3 rounded-xl border p-4 text-sm"><p>Could not check your diary for anniversaries.</p><Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>Retry</Button></div>
          ) : <>
            {isError && <p className="text-xs text-muted-foreground">Could not refresh diary. Showing cached history. <button className="underline" onClick={() => void refetch()}>Retry</button></p>}
            {count === 0 ? <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-8 text-center"><Bell className="size-6 text-muted-foreground" aria-hidden /><p className="text-sm font-medium">No active anniversaries</p><p className="px-4 text-xs text-muted-foreground">The bell lights up one day before a qualifying anniversary.</p></div> : <>
              <p className="text-xs font-medium text-muted-foreground">{count} {count === 1 ? "period or event" : "periods or events"} to revisit</p>
              {alerts.map((alert) => <AnniversaryCard key={alert.key} alert={alert} today={today} initiallyOpen={count === 1} onNavigate={() => setOpen(false)} />)}
            </>}
            <details className="rounded-lg bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">How reminders are selected</summary>
              <p className="mt-2 leading-relaxed">The NP estimate averages available mood, energy and flow ratings, with a small ±0.5 success adjustment. Missing and invalid ratings are ignored. A daily average of 5 or below, or an individual log of 4 or below, triggers a 1-year reminder. A daily average of 3.5 or below or a log of 3 or below also triggers a 2-year reminder. An actual mood or flow score of 1 triggers reminders for 1, 2 and 3 years. Consecutive qualifying days are grouped and the strongest level applies.</p>
            </details>
          </>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
