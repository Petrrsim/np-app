/** Display and journal-context helpers only. Date selection is handled by the private backend. */
import type { DecryptedEntry } from "@/types/db";

export type Period = { date: string; week: number; month: number; year: number };
export const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export const periodKey = (p:Period) => [p.year,p.month,p.week].join("-");
export function periodRange(p:Period) {
  const start=(p.week-1)*7+1;
  const end=Math.min(start+6,new Date(Date.UTC(p.year,p.month,0)).getUTCDate());
  const prefix=String(p.year)+"-"+String(p.month).padStart(2,"0")+"-";
  return {from:prefix+String(start).padStart(2,"0"),to:prefix+String(end).padStart(2,"0"),label:start+"–"+end+" "+MONTHS[p.month-1]+" "+p.year};
}
export function grouped(dates:Period[]) {
  return [...new Map(dates.map(p=>[periodKey(p),p])).values()];
}
export function ratingDelta(before:number|undefined,after:number|undefined):number|null {
  return before===undefined||after===undefined?null:after-before;
}
export function fold(s:string){return s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();}
function tokens(s:string){return fold(s).match(/[\p{L}\p{N}]+/gu)??[];}
function matchesWords(s:string, words:string[]) {
  const hay=" "+tokens(s).join(" ")+" ";
  return words.some(w=>{const phrase=tokens(w).join(" ");return !!phrase&&hay.includes(" "+phrase+" ")});
}
/** NP has person-linked X notes, not Moodify's structured confirmed emotion records.
 * Only select explicit journal observations with matching text; never infer emotions or causes.
 */
export function recentXEntries<T extends Pick<DecryptedEntry,"id"|"entry_date"|"xNotes">>(entries:T[],anchor:string,words:string[]):T[]{
  if(!words.length)return [];
  const start=new Date(anchor+"T12:00:00Z");
  if(Number.isNaN(start.getTime()))return [];
  start.setUTCDate(start.getUTCDate()-6);
  const from=start.toISOString().slice(0,10);
  return entries.filter(e=>e.entry_date>=from&&e.entry_date<=anchor&&e.xNotes?.some(n=>n.personId!==null&&matchesWords(n.text,words)))
    .sort((a,b)=>b.entry_date.localeCompare(a.entry_date)||b.id-a.id).slice(0,100);
}
