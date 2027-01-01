import type { EntryFieldsValue } from "@/components/entry-fields";
import { isXNote } from "@/lib/x-notes";
import { changeSleepQuality } from "@/lib/sleep-state";

import { seal, openBox } from "./vault";
import { toast } from "sonner";
const KEY="np.entry-draft";
let active:{owner:string;key:CryptoKey;raw:string|null}|undefined;
let generation=0;
export function lockDraft(){active=undefined;}
export async function unlockDraft(owner:string,key:CryptoKey){
  const name=KEY+"."+owner;
  const stored=localStorage.getItem(name);
  const old=localStorage.getItem(KEY);
  if(stored && old) throw Error("Conflicting drafts");
  const raw=stored ? await openBox(key,name,JSON.parse(stored)) : old;
  if(old){
    const box=await seal(key,name,old);
    localStorage.setItem(name,JSON.stringify(box));
    localStorage.removeItem(KEY);
  }
  active={owner,key,raw};
}

export interface EntryDraft {
  /** ISO time of the last change. */
  savedAt: string;
  fields: EntryFieldsValue;
}

/** Worth keeping: anything typed or picked beyond the slider values carried over from the last log. */
export function isDraftWorthKeeping(f: EntryFieldsValue, initial: EntryFieldsValue): boolean {
  return (
    f.note.trim() !== "" ||
    (f.xNotes ?? []).some((n) => n.text.trim() !== "") ||
    f.success !== 0 ||
    f.important ||
    f.sleep !== null ||
    f.activities.length > 0 ||
    f.people.length > 0 ||
    f.markers.length > 0 ||
    f.mood !== initial.mood ||
    f.energy !== initial.energy ||
    f.flow !== initial.flow
  );
}

const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);

/** Shape check so a corrupted or outdated stored draft is ignored instead of breaking the form. */
function isFields(v: unknown): v is EntryFieldsValue {
  if (!v || typeof v !== "object") return false;
  const f = v as Record<string, unknown>;
  return (
    isNum(f.mood) &&
    isNum(f.energy) &&
    isNum(f.flow) &&
    [-1, 0, 1].includes(f.success as number) &&
    (f.important === undefined || typeof f.important === "boolean") &&
    (f.sleep === null || [1, 2, 3].includes(f.sleep as number)) &&
    (f.nightmares === undefined || typeof f.nightmares === "boolean") &&
    Array.isArray(f.activities) &&
    Array.isArray(f.people) &&
    Array.isArray(f.markers) &&
    typeof f.note === "string" &&
    (f.xNotes === undefined || (Array.isArray(f.xNotes) && f.xNotes.every(isXNote)))
  );
}

export function loadEntryDraft(): EntryDraft | null {
  try {
    const raw = active?.raw;
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<EntryDraft>;
    return typeof d.savedAt === "string" && isFields(d.fields) ? { savedAt: d.savedAt, fields: { ...d.fields, important: d.fields.important ?? false, ...changeSleepQuality(d.fields.sleep, d.fields.nightmares) } } : null;
  } catch {
    return null;
  }
}

export function saveEntryDraft(fields:EntryFieldsValue){
  if(!active)return;
  const version=++generation;
  const name=KEY+"."+active.owner;
  const raw=JSON.stringify({savedAt:new Date().toISOString(),fields});
  active.raw=raw;
  return seal(active.key,name,raw).then(box=>{
    if(version===generation)localStorage.setItem(name,JSON.stringify(box));
  }).catch(()=>toast.error("Draft could not be saved on this device."));
}
export function clearEntryDraft(){
  if(!active)return;
  generation++;
  active.raw=null;
  try{localStorage.removeItem(KEY+"."+active.owner);}
  catch{toast.error("Could not clear local draft.");}
}
