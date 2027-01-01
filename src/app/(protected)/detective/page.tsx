"use client";

import { useState, useRef, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, History, Loader2, Plus, ScanSearch, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/auth-context";
import { useEntries, usePeople, useMarkers } from "@/hooks/use-entries";
import { EntryCard } from "@/components/entry-card";
import { PersonSelect } from "@/components/person-select";
import { MarkerPicker } from "@/components/marker-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {vault} from "@/lib/vault-sync";
import { supabase } from "@/lib/supabase";
import { cn, errorMessage } from "@/lib/utils";
import { downloadFile } from "@/lib/export";
import { MONTHS, fold, grouped, periodKey, periodRange, ratingDelta, recentXEntries, type Period } from "@/lib/remoof-view";
import type { DecryptedEntry } from "@/types/db";

const METRICS = [["mood", "Mood"], ["ease", "Inner ease"], ["flow", "Flow & clarity"], ["energy", "Physical energy"]] as const;
type Metric = typeof METRICS[number][0];
type Ratings = Partial<Record<Metric, number>>;
type Answers = Record<string, string>;
type Session = { id: string; anchor: string; emotions: string[]; before: Ratings; dates: Period[]; recentEntryIds?: number[]; created_at: string; updated_at: string; algorithm_version: string };
type Outcome = "relief" | "same" | "harder" | "unsure";
type Discovery = { kind: "discovery"; period: string; note: string; remembered: string; personIds: number[]; markerIds: number[]; entryIds: number[] };
type Reflection = { kind: "reflection"; outcome: Outcome; ratings: Ratings; note: string; markerIds: number[] };
type SavedEvent = (Discovery | Reflection) & { id: string; created_at: string };
type Detail = { session: Session; events: SavedEvent[] };
type NewDraft = { id: string; anchor: string; emotions: string[]; before: Ratings; locked: boolean; answers: Answers; rotation: number };
const EMOTIONS = ["Sad", "Anxious", "Afraid", "Angry", "Frustrated", "Lonely", "Ashamed", "Guilty", "Overwhelmed", "Empty", "Jealous", "Confused", "Restless", "Hopeless", "Disappointed", "Numb", "Worried", "Tense"];
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const OPTIONAL = [["musicalInstrument","A musical instrument"],["food","A food"],["sea","A sea"],["color","A colour"],["plant","A plant"],["animal","An animal"],["sport","A sport"]] as const;
const OUTCOMES: Record<Outcome,string> = { relief:"I felt relief", same:"About the same", harder:"It felt harder", unsure:"Not sure yet" };
const SELECT = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground";
const chip = (on:boolean) => cn("rounded-full border px-3 py-2 text-sm transition-colors", on ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:bg-accent");
const localDate = () => format(new Date(), "yyyy-MM-dd");
const fresh = (): NewDraft => ({ id:crypto.randomUUID(),anchor:localDate(),emotions:[],before:{},locked:false,answers:{},rotation:0 });
function stamp(s:string) { return format(parseISO(s),"d MMM yyyy, HH:mm"); }
function isComplete(a:Answers) { return [...(a.letter??"").trim()].length===1 && !!a.dayOfWeek && !!a.number && !!a.otherNumber && !!a.month; }
function useTabDraft<T>(key:string,init:()=>T) {
  const [value,set]=useState<T>(init);
  return {value,set,reset:()=>set(init())};
}
async function request<T>(body:Record<string,unknown>):Promise<T> {
  const client=vault();
  if(body.action==="list")return {sessions:client.read().sessions.map(d=>d.session)} as T;
  if(body.action==="get"){
    const d=client.read().sessions.find(d=>d.session.id===body.id);
    if(!d)throw Error("Session no longer available");
    return d as T;
  }
  let dates:Period[]=[];
  if(body.action==="create"){
    const {data,error}=await supabase.functions.invoke("np-suggest",{body:{anchor:body.anchor,answers:body.answers}});
    if(error||!Array.isArray(data?.dates))throw Error("Could not request suggestions. Please retry.");
    dates=data.dates;
  }
  return client.write(data=>{
    const now=new Date().toISOString();
    if(body.action==="delete"){
      data.sessions=data.sessions.filter(d=>d.session.id!==body.id);
      return {ok:true} as T;
    }
    if(body.action==="create"){
      const {id,anchor,before,emotions,recentEntryIds}=body;
      const session={id,anchor,before,emotions,recentEntryIds,dates,created_at:now,updated_at:now,algorithm_version:"private"};
      const existing=data.sessions.find(d=>d.session.id===id);
      if(existing)return {session:existing.session} as T;
      data.sessions.unshift({session,events:[]});
      return {session} as T;
    }
    const detail=data.sessions.find(d=>d.session.id===body.sessionId);
    if(!detail||body.action!=="append")throw Error("Session no longer available");
    const event=detail.events.find((e:SavedEvent)=>e.id===body.id)??{...body.event as object,id:body.id,created_at:now};
    if(!detail.events.includes(event))detail.events.push(event);
    detail.session.updated_at=now;
    return {event} as T;
  });
}
function RatingsFields({value,onChange}:{value:Ratings;onChange:(r:Ratings)=>void}) {
  return <div className="grid grid-cols-2 gap-3">
    {METRICS.map(([key,label])=><label key={key} className="flex flex-col gap-1 text-sm font-medium">{label}<Input className="h-11" type="number" inputMode="numeric" min={0} max={100} step={1} placeholder="Optional" value={value[key]??""} onChange={e=>{
      const next={...value};const v=e.target.value;if(v==="")delete next[key];else{const n=Number(v);if(!Number.isInteger(n)||n<0||n>100)return;next[key]=n;}onChange(next);
    }}/></label>)}
  </div>;
}
function SelectPrompt({label,value,onChange,options,optional=false}:{label:string;value:string;onChange:(s:string)=>void;options:{value:string;label:string}[];optional?:boolean}) {
  return <label className="flex flex-col gap-1.5 text-sm font-medium">{label}{optional&&<span className="text-xs font-normal text-muted-foreground">Optional</span>}<select className={SELECT} value={value} onChange={e=>onChange(e.target.value)}><option value="">{optional?"Skip":"Choose…"}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
function JournalList({entries,selected,onToggle}:{entries:DecryptedEntry[];selected?:number[];onToggle?:(id:number)=>void}) {
  if(!entries.length)return <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No NP entries for this period. You can reflect on memories, photos or your calendar instead.</p>;
  return <div className="space-y-3">{entries.map(e=><div key={e.id} className="space-y-1">
    {onToggle&&<label className="flex items-center gap-2 px-1 text-xs text-muted-foreground"><input type="checkbox" checked={selected?.includes(e.id)??false} onChange={()=>onToggle(e.id)}/> Link this entry to my discovery</label>}
    <EntryCard entry={e}/>
  </div>)}</div>;
}

export default function DetectivePage(){
  const {user}=useAuth();
  return user?<Detective key={user.id} owner={user.id}/>:null;
}
function Detective({owner}:{owner:string}) {
  const qc=useQueryClient();
  const draft=useTabDraft("np.remoof.new."+owner,fresh);
  const d=draft.value;
  const [mode,setMode]=useState<"home"|"new"|"session">(()=>d.emotions.length||d.locked?"new":"home");
  const [selectedId,setSelectedId]=useState("");
  const [custom,setCustom]=useState("");
  const [busy,setBusy]=useState(false);
  const pendingRef=useRef(false);
  const [error,setError]=useState("");
  const listKey=["remoof",owner,"list"];
  const list=useQuery({queryKey:listKey,queryFn:()=>request<{sessions:Session[]}>({action:"list"})});
  const detail=useQuery({queryKey:["remoof",owner,"detail",selectedId],queryFn:()=>request<Detail>({action:"get",id:selectedId}),enabled:mode==="session"&&!!selectedId});
  const entries=useEntries();
  const {data:people}=usePeople();
  const {data:markers}=useMarkers();
  const recent=useMemo(()=>recentXEntries(entries.data??[],d.anchor,d.emotions),[entries.data,d.anchor,d.emotions]);
  function patch(p:Partial<NewDraft>){draft.set({...d,...p})}
  function answer(key:string,value:string){patch({answers:{...d.answers,[key]:value}})}
  function toggleEmotion(word:string){const existing=d.emotions.find(w=>fold(w)===fold(word));if(existing)patch({emotions:d.emotions.filter(w=>w!==existing)});else if(d.emotions.length<12)patch({emotions:[...d.emotions,word]})}
  function addCustom(){const word=custom.trim().slice(0,80);if(word&&!d.emotions.some(w=>fold(w)===fold(word))&&d.emotions.length<12){patch({emotions:[...d.emotions,word]});setCustom("")}}
  function view(id:string){setError("");setSelectedId(id);setMode("session")}
  function start(){setError("");if(!d.emotions.length&&!d.locked)patch({anchor:localDate()});setMode("new")}
  async function generate(){
    if(pendingRef.current||!isComplete(d.answers)||!d.emotions.length)return;
    pendingRef.current=true;setBusy(true);setError("");
    try{
      const data=await request<{session:Session}>({action:"create",id:d.id,anchor:d.anchor,emotions:d.emotions,before:d.before,answers:d.answers,recentEntryIds:recent.map(e=>e.id)});
      draft.reset();
      void qc.invalidateQueries({queryKey:["remoof",owner,"detail",data.session.id]});
      void qc.invalidateQueries({queryKey:listKey});
      view(data.session.id);
    }catch(e){setError(errorMessage(e,"Could not save your session."))}
    finally{pendingRef.current=false;setBusy(false)}
  }
  async function append(id:string,event:Discovery|Reflection){
    const result=await request<{event:SavedEvent}>({action:"append",id,sessionId:selectedId,event});
    qc.setQueryData<Detail>(["remoof",owner,"detail",selectedId],old=>old?{...old,events:[...old.events.filter(e=>e.id!==result.event.id),result.event].sort((a,b)=>a.created_at.localeCompare(b.created_at))}:old);
    void qc.invalidateQueries({queryKey:listKey});
    void qc.invalidateQueries({queryKey:["remoof",owner,"detail",selectedId]});
    toast.success("Saved to your Detective session.");
  }
  async function deleteSession(id:string){
    await request<{ok:true}>({action:"delete",id});
    await qc.cancelQueries({queryKey:listKey});
    const detailKey=["remoof",owner,"detail",id];
    await qc.cancelQueries({queryKey:detailKey});
    qc.setQueryData<{sessions:Session[]}>(listKey,old=>old?{sessions:old.sessions.filter(s=>s.id!==id)}:old);
    if(selectedId===id){setMode("home");setSelectedId("");setError("")}
    qc.removeQueries({queryKey:detailKey});
    try{
      const discoveryPrefix="np.remoof.discovery."+owner+"."+id+".";
      const afterKey="np.remoof.after."+owner+"."+id;
      for(let i=sessionStorage.length-1;i>=0;i--){
        const key=sessionStorage.key(i);
        if(key&&(key.startsWith(discoveryPrefix)||key===afterKey))sessionStorage.removeItem(key);
      }
    }catch{/* tab storage may be blocked */}
    void qc.invalidateQueries({queryKey:listKey});
    toast.success("Remoof session deleted.");
  }
  const names=(ids:number[],source:{id:number;name:string}[]|undefined)=>ids.map(id=>source?.find(p=>p.id===id)?.name??"Archived item").join(" · ");
  return <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight">Detective</h1><p className="mt-1 text-sm text-muted-foreground">Remoof · a guided space for exploring feelings and memories.</p></div>
      {mode!=="home"&&<div className="flex items-center gap-2">
        {mode==="session"&&detail.data&&<DeleteSessionButton id={selectedId} onDelete={deleteSession}/>}
        <Button variant="outline" size="sm" onClick={()=>{setMode("home");setError("")}} disabled={busy}><ArrowLeft/> Sessions</Button>
      </div>}
    </header>
    {mode==="home"&&<>
      <Card className="space-y-5 p-5 sm:p-7">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-muted"><ScanSearch className="size-6"/></div>
        <div><h2 className="text-xl font-semibold">Make space for what you feel.</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Notice your emotions, answer a few prompts, and revisit selected periods of your past at your own pace.</p></div>
        <Button size="lg" className="w-full sm:w-auto" onClick={start}><Plus/>{d.emotions.length||d.locked?"Continue draft":"New session"}</Button>
        <p className="text-xs leading-relaxed text-muted-foreground">Suggested periods are reflection prompts, not evidence of a cause or of another person’s emotions. You do not need to find a connection.</p>
      </Card>
      <section className="space-y-3"><h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground"><History className="size-4"/> Session history</h2>
      {list.isPending&&<div className="p-5 text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin"/> Loading sessions…</div>}
      {list.isError&&<Card className="space-y-2 p-4"><p role="alert" className="text-sm text-destructive">{errorMessage(list.error,"Could not load sessions.")}</p><Button variant="outline" onClick={()=>void list.refetch()}>Retry</Button></Card>}
      {list.data?.sessions.length===0&&<Card className="border-dashed p-5 text-sm text-muted-foreground">Your saved sessions will appear here.</Card>}
      {list.data?.sessions.map(s=><Card key={s.id} className="flex items-center gap-1 p-2">
        <button type="button" onClick={()=>view(s.id)} className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl p-2 text-left transition-colors hover:bg-accent">
          <div className="min-w-0"><p className="font-medium break-words">{s.emotions.join(" · ")}</p><p className="mt-1 text-xs text-muted-foreground">{stamp(s.created_at)} · {grouped(s.dates).length} suggested periods</p></div><ArrowRight className="size-4 shrink-0 text-muted-foreground"/>
        </button>
        <DeleteSessionButton id={s.id} onDelete={deleteSession}/>
      </Card>)}</section>
    </>}
    {mode==="new"&&<>
      <div className="grid grid-cols-3 gap-2 text-xs font-medium">
        {["Emotions","Questionnaire","Explore"].map((label,i)=><div key={label} className={cn("rounded-lg px-2 py-2 text-center",i===(d.locked?1:0)?"bg-foreground text-background":"bg-muted text-muted-foreground")}>{i+1}. {label}</div>)}
      </div>
      <Card className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">How do you feel right now?</h2><p className="mt-1 text-sm text-muted-foreground">Choose up to 12 emotions. There are no wrong answers.</p></div>{d.locked&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>patch({locked:false})}>Edit</Button>}</div>
        <div className="flex flex-wrap gap-2">{[...EMOTIONS,...d.emotions.filter(w=>!EMOTIONS.some(x=>fold(x)===fold(w)))].filter(w=>!d.locked||d.emotions.some(x=>fold(x)===fold(w))).map(word=>{
          const on=d.emotions.some(w=>fold(w)===fold(word));return <button key={word} type="button" className={chip(on)} aria-pressed={on} disabled={d.locked||(!on&&d.emotions.length>=12)} onClick={()=>toggleEmotion(word)}>{word}</button>})}</div>
        {!d.locked&&<>
          <form className="flex gap-2" onSubmit={e=>{e.preventDefault();addCustom()}}><Input value={custom} onChange={e=>setCustom(e.target.value)} maxLength={80} placeholder="Your own emotion"/><Button type="submit" variant="outline" disabled={!custom.trim()||d.emotions.length>=12}>Add</Button></form>
          <div className="border-t pt-4"><h3 className="mb-1 font-medium">Before exploring</h3><p className="mb-3 text-xs text-muted-foreground">Optional ratings from 0 to 100. Leave any blank.</p><RatingsFields value={d.before} onChange={before=>patch({before})}/></div>
          <Button className="w-full" disabled={!d.emotions.length||list.isPending||list.isError} onClick={()=>patch({locked:true,rotation:(list.data?.sessions.length??0)%OPTIONAL.length})}>Continue <ArrowRight/></Button>
          {list.isError&&<Button variant="outline" onClick={()=>void list.refetch()}>Retry loading session history</Button>}
        </>}
        {d.locked&&<p className="flex items-center gap-1 text-xs text-muted-foreground"><Check className="size-4"/> Emotional profile selected</p>}
      </Card>
      {d.locked&&<>
        {recent.length>0&&<Card className="p-4"><details><summary className="cursor-pointer text-sm font-medium">Recent X observations with matching emotion words ({recent.length})</summary><p className="my-3 text-xs text-muted-foreground">These are person-linked X notes you wrote. They reflect your observations, not verified information about someone else or evidence of an emotional cause.</p><JournalList entries={recent}/></details></Card>}
        <Card className="space-y-4 p-5">
          <div><h2 className="text-lg font-semibold">Dealteration form</h2><p className="mt-1 text-sm text-muted-foreground">Answer with whatever comes to mind. You can skip the optional prompts.</p></div>
          <form className="space-y-4" onSubmit={e=>{e.preventDefault();void generate()}}>
            <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
              <label className="flex flex-col gap-1.5 text-sm font-medium">A letter<Input autoComplete="off" value={d.answers.letter??""} onChange={e=>answer("letter",e.target.value)} placeholder="Enter one letter" required/></label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectPrompt label="A day of the week" value={d.answers.dayOfWeek??""} onChange={v=>answer("dayOfWeek",v)} options={DAYS.map((label,i)=>({label,value:String(i+1)}))}/>
                <SelectPrompt label="Another day of the week" optional value={d.answers.otherDayOfWeek??""} onChange={v=>answer("otherDayOfWeek",v)} options={DAYS.map((label,i)=>({label,value:String(i+1)}))}/>
                {(["number","otherNumber"] as const).map((key,i)=><SelectPrompt key={key} label={i?"Another number from 1 to 42":"A number from 1 to 42"} value={d.answers[key]??""} onChange={v=>answer(key,v)} options={Array.from({length:42},(_,j)=>({label:String(j+1),value:String(j+1)}))}/>)}
                <SelectPrompt label="A month" value={d.answers.month??""} onChange={v=>answer("month",v)} options={MONTHS.map((label,i)=>({label,value:String(i+1)}))}/>
                <SelectPrompt label="A season" optional value={d.answers.season??""} onChange={v=>answer("season",v)} options={["Spring","Summer","Autumn","Winter"].map(label=>({label,value:label.toLowerCase()}))}/>
              </div>
              {[OPTIONAL[d.rotation%OPTIONAL.length],OPTIONAL[(d.rotation+1)%OPTIONAL.length]].map(([key,label])=><label className="flex flex-col gap-1.5 text-sm font-medium" key={key}>{label} <span className="text-xs font-normal text-muted-foreground">Optional</span><Input autoComplete="off" maxLength={300} value={d.answers[key]??""} onChange={e=>answer(key,e.target.value)}/></label>)}
            </fieldset>
            {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button className="w-full" type="submit" disabled={busy||!isComplete(d.answers)}>{busy?<Loader2 className="animate-spin"/>:<CalendarDays/>}{busy?"Saving session…":"Find periods to explore"}</Button>
          </form>
        </Card>
      </>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>Save before leaving this screen.</span><Button variant="ghost" size="sm" disabled={busy} onClick={()=>{draft.reset();setError("");setMode("home")}}>Discard draft</Button></div>
    </>}
    {mode==="session"&&<>
      {detail.isPending&&<Card className="p-6 text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin"/> Loading session…</Card>}
      {detail.isError&&<Card className="space-y-2 p-4"><p role="alert" className="text-sm text-destructive">{errorMessage(detail.error,"Could not open session.")}</p><Button variant="outline" onClick={()=>void detail.refetch()}>Retry</Button></Card>}
      {detail.data&&<Explore key={selectedId} owner={owner} detail={detail.data} entries={entries.data??[]} entriesLoading={entries.isPending} entriesError={entries.isError} retryEntries={()=>void entries.refetch()} append={append} personNames={ids=>names(ids,people)} markerNames={ids=>names(ids,markers)}/>}
    </>}
  </main>
}

function Explore({owner,detail,entries,entriesLoading,entriesError,retryEntries,append,personNames,markerNames}:{owner:string;detail:Detail;entries:DecryptedEntry[];entriesLoading:boolean;entriesError:boolean;retryEntries:()=>void;append:(id:string,event:Discovery|Reflection)=>Promise<void>;personNames:(ids:number[])=>string;markerNames:(ids:number[])=>string}){
  const {session:s,events}=detail;
  const periods=grouped(s.dates);
  const [period,setPeriod]=useState(periods[0]?periodKey(periods[0]):"other");
  const [showJournal,setShowJournal]=useState(true);
  const selected=periods.find(p=>periodKey(p)===period);
  const range=selected?periodRange(selected):null;
  const logs=range?entries.filter(e=>e.entry_date>=range.from&&e.entry_date<=range.to):[];
  const recentLogs=entries.filter(e=>(s.recentEntryIds??[]).includes(e.id));
  const discoveries=events.filter((e):e is SavedEvent & Discovery=>e.kind==="discovery");
  const reflections=events.filter((e):e is SavedEvent & Reflection=>e.kind==="reflection");
  const periodLabel=(key:string)=>{const p=periods.find(x=>periodKey(x)===key);return p?periodRange(p).label:"Other memories / uncertain dates"};
  function exportSession(){downloadFile("np-detective-"+s.anchor+".json",JSON.stringify({format:"np-remoof",version:1,session:s,events},null,2),"application/json")}
  return <>
    <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Your exploration</h2><span className="text-xs text-muted-foreground">{stamp(s.created_at)}</span></div>
      <div className="flex flex-wrap gap-2">{s.emotions.map(e=><span key={e} className="rounded-full bg-muted px-3 py-1 text-sm">{e}</span>)}</div>
      {!!Object.keys(s.before).length&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{METRICS.filter(([k])=>s.before[k]!==undefined).map(([k,label])=><div key={k} className="rounded-lg bg-muted p-2 text-center"><div className="text-xs text-muted-foreground">{label} · before</div><div className="font-semibold tabular-nums">{s.before[k]}</div></div>)}</div>}
      <p className="text-xs leading-relaxed text-muted-foreground">These periods are prompts, not evidence of an emotional source. Explore only what feels useful. It is also fine if nothing comes to mind or you want to stop.</p>
    </Card>
    {!!s.recentEntryIds?.length&&<Card className="p-4"><details><summary className="cursor-pointer text-sm font-medium">Recent X observations linked to this session ({s.recentEntryIds.length})</summary><p className="my-3 text-xs text-muted-foreground">These are the journal references selected when the session was saved. Later edits or deletions may affect them. They are your observations, not evidence of an emotional cause.</p>{entriesLoading?<p className="text-sm text-muted-foreground">Loading journal…</p>:entriesError?<Button variant="outline" onClick={retryEntries}>Retry loading journal</Button>:<JournalList entries={recentLogs}/>}</details></Card>}
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground"><CalendarDays className="size-4"/> Suggested periods</h2>
      {periods.length===0&&<p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No periods were returned for this session. You can still reflect on other or uncertain memories below.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{periods.map((p,i)=>{
        const key=periodKey(p);const count=discoveries.filter(e=>e.period===key).length;
        return <button key={key} type="button" onClick={()=>{setPeriod(key);setShowJournal(true)}} aria-pressed={period===key} className={cn("min-w-0 rounded-xl border p-3 text-left transition-colors",period===key?"border-foreground bg-foreground text-background":"border-border bg-card hover:bg-accent")}>
          <div className="text-xs opacity-70">Period {i+1} {count>0?" · "+count+" saved":""}</div><div className="mt-1 text-sm font-semibold">{periodRange(p).label}</div>
        </button>
      })}</div>
      <Button className="w-full" variant={period==="other"?"default":"outline"} onClick={()=>setPeriod("other")}>Other memories / uncertain dates</Button>
    </section>
    <DiscoveryEditor key={s.id+"."+period} storageKey={"np.remoof.discovery."+owner+"."+s.id+"."+period} period={period} label={periodLabel(period)} append={append} logs={logs} showJournal={showJournal} toggleJournal={()=>setShowJournal(v=>!v)} entriesLoading={entriesLoading} entriesError={entriesError} retryEntries={retryEntries}/>
    <section className="space-y-3"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Saved discoveries · {discoveries.length}</h2>
      {discoveries.length===0&&<p className="text-sm text-muted-foreground">Nothing saved yet.</p>}
      {discoveries.map(e=><Card key={e.id} className="space-y-2 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{periodLabel(e.period)}</span><span className="text-xs text-muted-foreground">{stamp(e.created_at)}</span></div>
        {e.remembered&&<p className="text-xs text-muted-foreground">Remembered time: {e.remembered}</p>}
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{e.note}</p>
        {!!e.personIds.length&&<p className="text-xs text-muted-foreground">People linked by you: {personNames(e.personIds)}</p>}
        {!!e.markerIds.length&&<p className="text-xs text-muted-foreground">Markers: {markerNames(e.markerIds)}</p>}
        {!!e.entryIds.length&&<details className="text-xs text-muted-foreground"><summary className="cursor-pointer">{e.entryIds.length} linked journal entries</summary><div className="mt-2"><JournalList entries={entries.filter(row=>e.entryIds.includes(row.id))}/></div></details>}
      </Card>)}
    </section>
    <ReflectionEditor storageKey={"np.remoof.after."+owner+"."+s.id} append={append}/>
    {reflections.length>0&&<section className="space-y-3"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Saved reflections</h2>
      {reflections.map(e=><Card key={e.id} className="space-y-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{OUTCOMES[e.outcome]}</h3><span className="text-xs text-muted-foreground">{stamp(e.created_at)}</span></div>
        {e.note&&<p className="whitespace-pre-wrap break-words text-sm">{e.note}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{METRICS.filter(([k])=>e.ratings[k]!==undefined).map(([k,label])=>{
          const after=e.ratings[k]!,before=s.before[k],delta=ratingDelta(before,after);
          return <div key={k} className="rounded-lg bg-muted p-2 text-center"><div className="text-xs text-muted-foreground">{label}</div><div className="font-semibold tabular-nums">{after}</div>{delta!==null&&<div className="text-xs text-muted-foreground">{before} → {after} ({delta>0?"+":""}{delta})</div>}</div>
        })}</div>
        {!!e.markerIds.length&&<p className="text-xs text-muted-foreground">Markers: {markerNames(e.markerIds)}</p>}
      </Card>)}
    </section>}
    <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={exportSession}>Export session (JSON)</Button></div>
  </>
}
function DiscoveryEditor({storageKey,period,label,append,logs,showJournal,toggleJournal,entriesLoading,entriesError,retryEntries}:{storageKey:string;period:string;label:string;append:(id:string,event:Discovery)=>Promise<void>;logs:DecryptedEntry[];showJournal:boolean;toggleJournal:()=>void;entriesLoading:boolean;entriesError:boolean;retryEntries:()=>void}){
  const draft=useTabDraft(storageKey,()=>({id:crypto.randomUUID(),note:"",remembered:"",personIds:[] as number[],markerIds:[] as number[],entryIds:[] as number[]}));
  const d=draft.value;
  const {data:people}=usePeople();
  const [busy,setBusy]=useState(false);const pending=useRef(false);const [error,setError]=useState("");
  function patch(p:Partial<typeof d>){draft.set({...d,...p})}
  async function save(){
    if(pending.current||!d.note.trim())return;
    pending.current=true;setBusy(true);setError("");
    try{await append(d.id,{kind:"discovery",period,note:d.note,remembered:d.remembered,personIds:d.personIds,markerIds:d.markerIds,entryIds:d.entryIds});draft.reset()}
    catch(e){setError(errorMessage(e,"Could not save discovery."))}
    finally{pending.current=false;setBusy(false)}
  }
  return <Card className="space-y-4 p-4 sm:p-5"><div><h2 className="text-lg font-semibold">{label}</h2><p className="mt-1 text-sm text-muted-foreground">What do you actually remember? What feelings or associations arise now?</p></div>
    {period!=="other"&&<div className="space-y-3">
      <Button variant="outline" className="w-full justify-between" onClick={toggleJournal}><span className="flex items-center gap-2"><BookOpen className="size-4"/> NP entries {entriesLoading?"":entriesError?"":"· "+logs.length}</span>{showJournal?"Hide":"Show"}</Button>
      {showJournal&&(entriesLoading?<p className="text-sm text-muted-foreground">Loading journal…</p>:entriesError?<div className="space-y-2"><p className="text-sm text-destructive">Could not load journal.</p><Button variant="outline" onClick={retryEntries}>Retry</Button></div>:<JournalList entries={logs} selected={d.entryIds} onToggle={busy?undefined:id=>patch({entryIds:d.entryIds.includes(id)?d.entryIds.filter(x=>x!==id):[...d.entryIds,id]})}/>)}
    </div>}
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
      <label className="flex flex-col gap-1.5 text-sm font-medium">Remembered time (optional)<Input value={d.remembered} maxLength={500} onChange={e=>patch({remembered:e.target.value})} placeholder="e.g. Summer 2022, or not sure"/></label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">My discovery<Textarea rows={5} value={d.note} maxLength={12000} onChange={e=>patch({note:e.target.value})} placeholder="Write what came to mind, and any uncertainty or alternative explanations…"/></label>
      <div className="space-y-2"><PersonSelect label="Link a person (optional)" candidates={(people??[]).filter(p=>!p.hidden&&!d.personIds.includes(p.id))} onSelect={id=>patch({personIds:[...d.personIds,id]})}/><div className="flex flex-wrap gap-2">{d.personIds.map(id=><button key={id} type="button" className={chip(true)} onClick={()=>patch({personIds:d.personIds.filter(x=>x!==id)})}>{people?.find(p=>p.id===id)?.name??"Archived person"} ×</button>)}</div></div>
      <div className="space-y-2"><p className="text-sm font-medium">Markers (optional)</p><MarkerPicker value={d.markerIds} onChange={markerIds=>patch({markerIds})}/></div>
    </fieldset>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button className="w-full" disabled={busy||!d.note.trim()} onClick={()=>void save()}>{busy?<Loader2 className="animate-spin"/>:<Check/>} Save discovery</Button>
  </Card>
}
function ReflectionEditor({storageKey,append}:{storageKey:string;append:(id:string,event:Reflection)=>Promise<void>}){
  const draft=useTabDraft(storageKey,()=>({id:crypto.randomUUID(),outcome:"" as Outcome|"",ratings:{} as Ratings,note:"",markerIds:[] as number[]}));
  const d=draft.value;
  const [busy,setBusy]=useState(false);const pending=useRef(false);const [error,setError]=useState("");
  function patch(p:Partial<typeof d>){draft.set({...d,...p})}
  async function save(){
    if(!d.outcome||pending.current)return;
    pending.current=true;setBusy(true);setError("");
    try{await append(d.id,{kind:"reflection",outcome:d.outcome,ratings:d.ratings,note:d.note,markerIds:d.markerIds});draft.reset()}
    catch(e){setError(errorMessage(e,"Could not save reflection."))}
    finally{pending.current=false;setBusy(false)}
  }
  return <Card className="space-y-4 p-5">
    <div><h2 className="text-lg font-semibold">How do you feel afterwards?</h2><p className="mt-1 text-sm text-muted-foreground">Optional. Record how things feel now, without needing to explain why.</p></div>
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
      <div className="grid grid-cols-2 gap-2">{(Object.keys(OUTCOMES) as Outcome[]).map(key=><button key={key} type="button" aria-pressed={d.outcome===key} className={cn("rounded-lg border p-3 text-sm",d.outcome===key?"border-foreground bg-foreground text-background":"border-border hover:bg-accent")} onClick={()=>patch({outcome:key})}>{OUTCOMES[key]}</button>)}</div>
      <RatingsFields value={d.ratings} onChange={ratings=>patch({ratings})}/>
      <label className="flex flex-col gap-1.5 text-sm font-medium">Reflection (optional)<Textarea rows={3} value={d.note} maxLength={12000} onChange={e=>patch({note:e.target.value})} placeholder="What changed, if anything?"/></label>
      <MarkerPicker value={d.markerIds} onChange={markerIds=>patch({markerIds})}/>
    </fieldset>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button className="w-full" disabled={busy||!d.outcome} onClick={()=>void save()}>{busy?<Loader2 className="animate-spin"/>:<Check/>} Save reflection</Button>
  </Card>
}
function DeleteSessionButton({id,onDelete}:{id:string;onDelete:(id:string)=>Promise<void>}){
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const pending=useRef(false);
  async function confirm(){
    if(pending.current)return;
    pending.current=true;setBusy(true);setError("");
    try{await onDelete(id);setOpen(false)}
    catch(e){setError(errorMessage(e,"Could not delete the session. Please try again."))}
    finally{pending.current=false;setBusy(false)}
  }
  return <AlertDialog open={open} onOpenChange={next=>{if(!pending.current){setOpen(next);setError("")}}}>
    <AlertDialogTrigger asChild>
      <Button type="button" variant="ghost" size="icon" aria-label="Delete Remoof session" title="Delete Remoof session" className="shrink-0 text-muted-foreground hover:text-destructive"><Trash2 className="size-4"/></Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete this Remoof session?</AlertDialogTitle>
        <AlertDialogDescription>This permanently deletes the session and its saved discoveries and reflections. Your original NP journal entries will not be deleted. This cannot be undone.</AlertDialogDescription>
      </AlertDialogHeader>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <AlertDialogAction disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={e=>{e.preventDefault();void confirm()}}>{busy?<Loader2 className="animate-spin"/>:<Trash2/>}{busy?"Deleting…":"Delete session"}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
