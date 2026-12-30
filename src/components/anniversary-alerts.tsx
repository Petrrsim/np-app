"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Rewind, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { NightmareBadge } from "@/components/sleep-picker";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useEntries } from "@/hooks/use-entries";
import { hasLookbackWarning, isWarningRating, lookbackWindows, validRating, type LookbackWindow, type LookbackYear } from "@/lib/anniversaries";
import { dayToDate, todayDay } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { DecryptedEntry } from "@/types/db";

const warningLabel: Record<LookbackYear, string> = { 1: "Rating ≤ 3", 2: "Rating ≤ 2", 3: "Rating = 1" };
const warningStyle: Record<LookbackYear, string> = {
  1: "border-amber-200 bg-amber-50 text-amber-800",
  2: "border-orange-200 bg-orange-50 text-orange-800",
  3: "border-rose-200 bg-rose-50 text-rose-800",
};

function noteTime(entry: DecryptedEntry) {
  if (!entry.created_at) return null;
  const date = parseISO(entry.created_at);
  return Number.isFinite(date.getTime()) && format(date, "yyyy-MM-dd") === entry.entry_date ? format(date, "HH:mm") : null;
}

function HistoricalLog({ entry, years, onNavigate }: { entry: DecryptedEntry; years: LookbackYear; onNavigate: () => void }) {
  const warning = hasLookbackWarning(entry, years);
  const time = noteTime(entry);
  const success = entry.success_step === 1 ? "Yes" : entry.success_step === -1 ? "No" : entry.success_step === 0 ? "Neutral" : "–";
  return (
    <div className={cn("space-y-2 rounded-xl border bg-card p-3", warning && (years === 1 ? "border-l-2 border-l-amber-500" : years === 2 ? "border-l-2 border-l-orange-500" : "border-l-2 border-l-rose-500"))}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs font-medium text-muted-foreground">{time ?? "Log"}{entry.is_important ? " · ! Important" : ""}</span>
          {entry.has_nightmares && <NightmareBadge />}
        </div>
        <Link href={`/history?entry=${entry.id}`} onClick={onNavigate} className="inline-flex shrink-0 items-center gap-1 rounded px-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Open log from ${entry.entry_date}${time ? ` at ${time}` : ""} in History`}>
          History <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[["Mood", entry.mood], ["Energy", entry.energy], ["Flow", entry.flow], ["Success", success]].map(([label, value]) => {
          const isState = label !== "Success";
          const low = isState && isWarningRating(value, years);
          return <div key={label} className={cn("flex min-w-0 flex-col items-center rounded-md border border-transparent bg-muted/70 px-1 py-1.5", low && warningStyle[years])}>
            <span className={cn("text-[10px]", !low && "text-muted-foreground")}>{label}</span>
            <span className="text-xs font-semibold tabular-nums">{isState ? validRating(value) ?? "–" : value}</span>
          </div>;
        })}
      </div>
      {entry.comment?.trim() ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{entry.comment}</p> : !entry.xNotes?.length && <p className="text-xs italic text-muted-foreground">No note</p>}
      {entry.xNotes?.map((note, i) => <div key={`${note.personId}-${i}`} className="space-y-1 rounded-md border-l-2 border-destructive/40 bg-muted/50 p-2">
        <p className="break-words text-xs font-semibold text-muted-foreground">X note · {note.name}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{note.text}</p>
      </div>)}
    </div>
  );
}

function LookbackDays({ window, onNavigate }: { window: LookbackWindow; onNavigate: () => void }) {
  return (
    <div className="space-y-4">
      {window.days.map((day) => (
        <section key={day.day} className="space-y-2">
          <div className={cn("flex flex-wrap items-center justify-between gap-1 rounded-lg px-2.5 py-2", day.day === window.center ? "bg-primary/5" : "bg-muted/50")}>
            <div className="min-w-0">
              <h3 className={cn("text-sm font-semibold", day.day !== window.center && "text-muted-foreground")}>{format(dayToDate(day.day), "EEE, d MMM yyyy")}</h3>
              {day.day === window.center && <p className="text-[11px] font-medium text-muted-foreground">On this day</p>}
            </div>
            {day.warning && <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", warningStyle[window.years])}>{warningLabel[window.years]}</span>}
          </div>
          {day.entries.length ? day.entries.map((entry) => <HistoricalLog key={entry.id} entry={entry} years={window.years} onNavigate={onNavigate} />) : <p className="px-2.5 text-xs italic text-muted-foreground">No logs</p>}
        </section>
      ))}
    </div>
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
  const [selectedYear, setSelectedYear] = useState<LookbackYear>(1);
  const today = useToday();
  const { data: entries, isLoading, isError, isFetching, refetch } = useEntries();
  const windows = useMemo(() => lookbackWindows(entries ?? [], today), [entries, today]);
  const warnings = windows.filter((window) => window.warning);
  const selected = windows.find((window) => window.years === selectedYear) ?? windows[0];
  const level = warnings.at(-1)?.years;
  const label = warnings.length ? `Rewind — warnings for ${warnings.map((window) => `${window.years} ${window.years === 1 ? "year" : "years"} ago`).join(", ")}` : "Rewind — on this day";

  function changeOpen(next: boolean) {
    if (next) setSelectedYear(1);
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} className={cn("relative size-8 shrink-0 sm:size-10", level && (level === 1 ? "bg-amber-100 text-amber-800 hover:bg-amber-100 hover:text-amber-900" : "bg-rose-100 text-rose-800 hover:bg-rose-100 hover:text-rose-900"))}>
          <Rewind aria-hidden />
          {warnings.length > 0 && <span aria-hidden className="absolute -right-0.5 -top-1 flex items-center justify-center gap-px">{warnings.map(({ years }) => <span key={years} className={cn("flex size-3 items-center justify-center rounded-full border border-card text-[9px] font-bold leading-none tabular-nums text-white", years === 1 ? "bg-amber-700" : years === 2 ? "bg-orange-700" : "bg-rose-700")}>{years}</span>)}</span>}
        </Button>
      </DialogTrigger>
      <span className="sr-only" role="status">{warnings.length ? label : ""}</span>
      <DialogContent showCloseButton={false} className="flex max-h-[calc(100dvh-2rem)] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <div className="flex shrink-0 items-start justify-between gap-2 border-b px-4 py-4 sm:px-5">
          <div className="min-w-0 space-y-1.5">
            <DialogTitle className="flex items-center gap-2 leading-snug"><Rewind className="size-5 shrink-0 text-muted-foreground" aria-hidden /> Rewind</DialogTitle>
            <DialogDescription>Look back on this day and the days around it.</DialogDescription>
          </div>
          <DialogClose asChild><Button type="button" variant="ghost" size="icon" aria-label="Close" className="-mr-1 -mt-1 size-11 shrink-0"><X aria-hidden /></Button></DialogClose>
        </div>
        {!isLoading && (!isError || entries) && <div className="flex shrink-0 gap-1.5 border-b px-4 py-3 sm:px-5" aria-label="Lookback year">
          {windows.map((window) => <Button key={window.years} type="button" size="sm" variant="outline" aria-pressed={selected.years === window.years} onClick={() => setSelectedYear(window.years)} className={cn("h-9 min-w-0 flex-1 gap-1 px-2 text-xs", selected.years === window.years ? "border-primary bg-primary text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground" : "bg-card", window.warning && selected.years !== window.years && warningStyle[window.years])}>
            {window.years} {window.years === 1 ? "year" : "years"} ago
            {window.warning && <span aria-label="Warning" className={cn("size-1.5 shrink-0 rounded-full", selected.years === window.years ? "bg-amber-300" : "bg-current")} />}
          </Button>)}
        </div>}
        <div key={selected.years} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {isLoading ? <p className="py-8 text-center text-sm text-muted-foreground" role="status">Loading your diary…</p> : isError && !entries ? (
            <div className="space-y-3 rounded-xl border p-4 text-sm"><p>Could not load your historical logs.</p><Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>Retry</Button></div>
          ) : <>
            {isError && <p className="text-xs text-muted-foreground">Could not refresh diary. Showing cached history. <button className="underline" onClick={() => void refetch()}>Retry</button></p>}
            {selected.warning && <div className={cn("rounded-xl border px-3 py-2 text-xs font-medium", warningStyle[selected.years])}>{warningLabel[selected.years]} in this period. A historical reminder, not a forecast.</div>}
            <LookbackDays window={selected} onNavigate={() => changeOpen(false)} />
            <details className="rounded-lg bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">Warning rules</summary>
              <p className="mt-2 leading-relaxed">Across the three-day window, any individual Mood, Energy or Flow rating of 3 or below triggers warning 1 at one year; 2 or below triggers warning 2 at two years; and 1 triggers warning 3 at three years. Missing and invalid ratings are ignored.</p>
            </details>
          </>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
