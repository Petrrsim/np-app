import {readSnapshot,saveSnapshot} from "./vault-transport";
import {makePatch} from "./vault-patch";
// Rows retain unknown legacy columns during migration and subsequent edits.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string,any>;
export type Snapshot = {format:"np-full-v2";owner:string;tables:Record<string,Row[]>;sessions:Row[]; counters?:Record<string,number>};
const names="profiles entries people activities markers person_groups person_links person_group_members entry_people entry_markers entry_activities challenges challenge_days".split(" ");
function check(data:Snapshot,owner:string){
 if(data.owner!==owner || data.format!=="np-full-v2" || !Array.isArray(data.sessions))throw Error("Invalid vault");
 for(const name of names){
   const rows=data.tables["np_"+name];
   if(!Array.isArray(rows)||rows.some(r=>(name==="profiles"?r.id:r.user_id)!==owner))throw Error("Invalid table");
 }
 if(data.tables.np_entries.some(r=>typeof r.note!=="string"))throw Error("Missing notes");
 return data;
}
export class Vault {
 private queue=Promise.resolve();
 private closed=false;
 private revision:number;
 private snapshot:Snapshot;
 private constructor(data:Snapshot,revision:number,private supportsPatches:boolean){
   this.snapshot=data;
   this.revision=revision;
 }
 static async connect(owner:string){
   const row=await readSnapshot(0);
   if(!row)throw Error("Diary migration required");
   if(!Number.isSafeInteger(row.revision)||row.revision<1)throw Error("Invalid revision");
   return new Vault(check(row.data,owner),row.revision,row.patches===true);
 }
 read(){
   if(this.closed)throw Error("Locked");
   return this.snapshot;
 }
 close(){this.closed=true;}
 private run<T>(fn:()=>Promise<T>){
   const next=this.queue.then(fn);
   this.queue=next.then(()=>{},()=>{});
   return next;
 }
 write<T>(edit:(data:Snapshot)=>Promise<T>|T){
   return this.run(async()=>{
     const draft=structuredClone(this.read());
     const owner=this.snapshot.owner;
     const result=await edit(draft);
     const revision=this.revision+1;
     this.read();
     check(draft,owner);
     const patch=this.supportsPatches?makePatch(this.snapshot,draft):null;
     const saved=await saveSnapshot(revision,draft,patch);
     if(saved?.revision!==revision)throw Error("Save unconfirmed");
     this.read();
     this.revision=revision;
     this.snapshot=draft;
     return result;
   });
 }
 async pull(canApply=()=>true){
   // A slow background download must not hold up a user's save. Only applying
   // the response is serialized, and older responses cannot overwrite a save.
   const owner=this.read().owner;
   const requested=this.revision;
   const row=await readSnapshot(requested);
   if(!row)return false;
   if(!Number.isSafeInteger(row.revision)||row.revision<=requested)throw Error("Invalid revision");
   return this.run(async()=>{
     this.read();
     if(row.revision<=this.revision)return false;
     if(!canApply())return "deferred";
     this.snapshot=check(row.data,owner);
     this.revision=row.revision;
     this.supportsPatches=row.patches===true;
     return true;
   });
 }
}
let active:Vault|undefined;
export function activate(v?:Vault){active?.close();active=v;}
export function vault(){if(!active)throw Error("Locked");return active;}
