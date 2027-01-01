import {vault,type Snapshot,type Row} from "./vault-sync";

export function nextId(db:Snapshot,name:string){
 const counters=db.counters??={};
 const last=counters[name]??db.tables[name].reduce((n,r)=>Math.max(n,Number(r.id)),0);
 if(!Number.isSafeInteger(last+1))throw Error("Invalid id");
 return counters[name]=last+1;
}

function cascade(db:Snapshot,name:string,ids:Set<number>){
 const remove=(table:string,...keys:string[])=>{
   db.tables[table]=db.tables[table].filter(r=>!keys.some(k=>ids.has(r[k])));
 };
 if(name==="np_people"){
   remove("np_entry_people","person_id");
   remove("np_person_group_members","person_id");
   remove("np_person_links","person_a","person_b");
 }
 if(name==="np_person_groups")remove("np_person_group_members","group_id");
 if(name==="np_markers")remove("np_entry_markers","marker_id");
 if(name==="np_entries")for(const t of ["people","markers","activities"])remove("np_entry_"+t,"entry_id");
}

function defaults(db:Snapshot,name:string):Row{
 const now=new Date().toISOString();
 switch(name){
 case "np_challenges":return {id:crypto.randomUUID(),created_at:now,cancelled_at:null};
 case "np_challenge_days":return {completed_at:now};
 case "np_person_group_members":return {};
 case "np_person_links":return {id:nextId(db,name),updated_at:now};
 case "np_person_groups":return {id:nextId(db,name),position:null,parent_id:null};
 case "np_people":return {id:nextId(db,name),position:null,hidden:false,vibe:null,romantic:false,note:"",note_updated_at:null};
 default:return {id:nextId(db,name),hidden:false,position:null};
 }
}

// Small in-memory adapter for the existing list hooks. Only a transaction gets write access.
type Tables={
 np_people:import("@/types/db").Person;
 np_person_groups:Omit<import("@/types/db").PersonGroup,"members">&{np_person_group_members:{person_id:number}[]};
 np_markers:import("@/types/db").Marker;
 np_activities:import("@/types/db").ActivityType;
 np_challenges:import("./challenges").Challenge;
 np_challenge_days:import("./challenges").ChallengeDay;
};
type RecordOf<N extends string>=N extends keyof Tables?Tables[N]:Row;
class Query<N extends string> {
 private filters:((r:Row)=>boolean)[]=[];
 private orders:[string,boolean][]=[];
 private start=0;
 private end?:number;
 private mode="read";
 private values:Row[]=[];
 private keys:string[]=[];
 private ignore=false;
 constructor(private db:Snapshot,private name:N,private writable:boolean){}
 select(_fields:string){return this;}
 eq(k:string,v:unknown){this.filters.push(r=>r[k]===v);return this;}
 is(k:string,v:null){return this.eq(k,v);}
 not(k:string,_op:"is",_value:null){this.filters.push(r=>r[k]!=null);return this;}
 in(k:string,values:number[]){this.filters.push(r=>values.includes(r[k]));return this;}
 range(a:number,b:number){this.start=a;this.end=b+1;return this;}
 limit(n:number){this.end=n;return this;}
 order(k:string,opts?:{ascending?:boolean;nullsFirst?:false}){this.orders.push([k,opts?.ascending!==false]);return this;}
 update(value:Row){this.mode="update";this.values=[value];return this;}
 delete(){this.mode="delete";return this;}
 insert(value:Row|Row[]){this.mode="insert";this.values=Array.isArray(value)?value:[value];return this;}
 upsert(value:Row|Row[],opts:{onConflict:string;ignoreDuplicates?:boolean}){
   this.keys=opts.onConflict.split(",");this.ignore=!!opts.ignoreDuplicates;return this.insert(value);
 }
 private execute(){
   const {db,name}=this;
   const rows=db.tables[name];
   if(this.mode!=="read"&&!this.writable)throw Error("Missing transaction");
   const matches=(r:Row)=>this.filters.every(f=>f(r));
   let result=rows.filter(matches);
   if(this.mode==="delete"){
     if(["np_entries","np_people","np_markers","np_activities","np_person_groups","np_person_links"].includes(name))nextId(db,name);
     cascade(db,name,new Set(result.map(r=>r.id)));
     db.tables[name]=rows.filter(r=>!matches(r));
   }
   if(this.mode==="update")for(const row of result)Object.assign(row,this.values[0]);
   if(this.mode==="insert")result=this.values.map(value=>{
     const prior=this.keys.length&&rows.find(r=>this.keys.every(k=>r[k]===value[k]));
     if(prior)return this.ignore?prior:Object.assign(prior,value);
     const row={...defaults(db,name),...value,user_id:db.owner};
     rows.push(row);
     return row;
   });
   if(this.mode!=="read"&&["np_people","np_markers","np_activities","np_person_groups"].includes(name)){
     for(const row of result){
       const field=name==="np_activities"?"label":"name";
       if(rows.some(r=>r!==row && r[field].trim().toLowerCase()===row[field].trim().toLowerCase()))throw Error("Name already used");
     }
   }
   result.sort((a,b)=>{
     for(const [k,asc] of this.orders){
       if(a[k]===b[k])continue;
       if(a[k]==null)return 1;
       if(b[k]==null)return -1;
       return (a[k]<b[k]?-1:1)*(asc?1:-1);
     }
     return 0;
   });
   result=structuredClone(result.slice(this.start,this.end));
   if(name==="np_person_groups")for(const r of result)
     r.np_person_group_members=db.tables.np_person_group_members.filter(m=>m.group_id===r.id);
   return result as RecordOf<N>[];
 }
 run(){return {data:this.execute(),error:null as {code:string;message:string}|null};}
 single(){const data=this.execute();if(data.length!==1)throw Error("Record changed");return {data:data[0],error:null as {code:string;message:string}|null};}
 maybeSingle(){return {data:this.execute()[0]??null,error:null as {code:string;message:string}|null};}
}
export const local={from:<N extends string>(name:N)=>new Query(vault().read(),name,false)};
export function transaction<T>(edit:(db:typeof local)=>Promise<T>){
 return vault().write(async draft=>{
   const result=await edit({from:name=>new Query(draft,name,true)});
   const parents=new Map(draft.tables.np_person_groups.map(g=>[g.id,g.parent_id]));
   for(const id of parents.keys()){
     const seen=new Set();
     for(let i=id;i!=null;i=parents.get(i)){
       if(seen.has(i))throw Error("Groups cannot contain themselves");
       seen.add(i);
     }
   }
   return result;
 });
}
