import {exchange} from "./vault-transport";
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
 private constructor(data:Snapshot,revision:number){
   this.snapshot=data;
   this.revision=revision;
 }
 static async connect(owner:string){
   const row=await exchange("read",0);
   if(!row)throw Error("Diary migration required");
   return new Vault(check(row.data,owner),row.revision);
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
     const saved=await exchange("save",revision,check(draft,owner));
     if(saved?.revision!==revision)throw Error("Save unconfirmed");
     this.read();
     this.revision=revision;
     this.snapshot=draft;
     return result;
   });
 }
 pull(canApply=()=>true){
   return this.run(async()=>{
     const owner=this.read().owner;
     const row=await exchange("read",this.revision);
     if(!row)return false;
     if(!Number.isSafeInteger(row.revision)||row.revision<=this.revision)throw Error("Invalid revision");

     this.read();
     if(!canApply())return "deferred";
     this.snapshot=check(row.data,owner);
     this.revision=row.revision;
     return true;
   });
 }
}
let active:Vault|undefined;
export function activate(v?:Vault){active?.close();active=v;}
export function vault(){if(!active)throw Error("Locked");return active;}
