import {it,expect,vi} from "vitest";
import {diary} from "../../supabase/functions/diary/storage.mjs";
import {tables} from "../../scripts/snapshot.mjs";
import {Vault} from "./vault-sync";
const {invoke}=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock("./supabase",()=>({supabase:{functions:{invoke}}}));
it("syncs between signed-in clients and rejects stale revisions",async()=>{
 const owner="test",secret=crypto.randomUUID();
 const data={owner,format:"np-full-v2",sessions:[],tables:Object.fromEntries(Object.keys(tables).map(t=>[t,[]]))};
 let row:{revision:number}|undefined;
 const store={read:async(_:string,n:number)=>row&&row.revision>n?row:null,
   commit:async(r:{revision:number})=>{if(r.revision!==(row?.revision??0)+1)throw Error("Conflict");row=r;}};
 await diary(secret,owner,{action:"save",revision:1,data},store);
 invoke.mockImplementation(async(name,{body})=>{
   expect(name).toBe("diary");
   return {data:{result:await diary(secret,owner,body,store)}};
 });
 const a=await Vault.connect(owner),b=await Vault.connect(owner);
 await a.write(d=>{d.tables.np_entries.push({user_id:owner,id:1,note:"first",mood:5});});
 await expect(b.write(d=>{d.tables.np_entries=[];})).rejects.toThrow();
 expect(await b.pull()).toBe(true);
 expect(b.read()).toEqual(a.read());
 expect(await b.pull()).toBe(false);
 await b.write(d=>{d.sessions.push({session:{id:"session"},events:[]});});
 await a.pull();
 expect(a.read()).toEqual(b.read());
 await expect(Vault.connect("wrong")).rejects.toThrow();
});

function fixture(owner:string,count=0){
 return {
   owner,format:"np-full-v2" as const,sessions:[],
   tables:Object.fromEntries(Object.keys(tables).map(t=>[t,t==="np_entries"
     ?Array.from({length:count},(_,i)=>({id:i+1,user_id:owner,note:"Synthetic diary entry "+i+" — ".repeat(1)+"sample text ".repeat(35),mood:5}))
     :[]])),
 };
}

function memoryStore(){
 let row:{revision:number;owner:string;body:string;iv:string}|undefined;
 return {
   read:async(_:string,n:number)=>row&&row.revision>n?row:null,
   commit:async(r:NonNullable<typeof row>)=>{
     if(r.revision!==(row?.revision??0)+1)throw Error("Conflict");
     row=r;
   },
 };
}

it("sends a tiny patch for a new entry in a large diary and preserves the full backup read",async()=>{
 const owner="test",secret=crypto.randomUUID(),data=fixture(owner,5000),store=memoryStore();
 await diary(secret,owner,{action:"save",revision:1,data},store);
 let readBytes=0,writeBytes=0;
 invoke.mockImplementation(async(_name,{body})=>{
   const result=await diary(secret,owner,body,store);
   if(body.action==="read")readBytes=JSON.stringify(result).length;
   if(body.action==="patch")writeBytes=JSON.stringify(body).length;
   return {data:{result}};
 });
 const vault=await Vault.connect(owner);
 const fullBytes=JSON.stringify(data).length;
 expect(readBytes).toBeLessThan(fullBytes/4);
 const entry={id:5001,user_id:owner,note:"new synthetic entry",mood:6};
 await vault.write(d=>{
   d.tables.np_entries.push(entry);
   d.tables.np_entry_people.push({entry_id:5001,person_id:1,np:3,user_id:owner});
   d.counters={np_entries:5001};
 });
 expect(writeBytes).toBeGreaterThan(0);
 expect(writeBytes).toBeLessThan(1000);
 // The backup and any old app installation still use the original read contract.
 const saved=await diary(secret,owner,{action:"read",revision:0},store);
 expect(saved).toEqual({revision:2,data:vault.read()});
 expect(saved.data.tables.np_entries).toEqual([...data.tables.np_entries,entry]);
 expect(saved.data.tables.np_entry_people).toHaveLength(1);
});

it("does not block a save behind a slow read or let the old response overwrite it",async()=>{
 const owner="test",secret=crypto.randomUUID(),store=memoryStore();
 await diary(secret,owner,{action:"save",revision:1,data:fixture(owner)},store);
 let release!:()=>void;
 const wait=new Promise<void>(resolve=>{release=resolve;});
 invoke.mockImplementation(async(_name,{body})=>{
   const result=await diary(secret,owner,body,store);
   if(body.action==="read"&&body.revision===1)await wait;
   return {data:{result}};
 });
 const a=await Vault.connect(owner),b=await Vault.connect(owner);
 // Another device updates revision 2 before this client starts its slow read.
 await b.write(d=>{d.tables.np_entries.push({id:1,user_id:owner,note:"first"});});
 const pending=a.pull();
 // A stale local write must fail promptly rather than wait behind the read.
 try{
   await expect(a.write(d=>{d.tables.np_entries.push({id:2,user_id:owner,note:"stale"});})).rejects.toThrow();
 }finally{release();}
 expect(await pending).toBe(true);
 expect(a.read()).toEqual(b.read());

 let release2!:()=>void;
 const wait2=new Promise<void>(resolve=>{release2=resolve;});
 invoke.mockImplementation(async(_name,{body})=>{
   const result=await diary(secret,owner,body,store);
   if(body.action==="read"&&body.revision===2)await wait2;
   return {data:{result}};
 });
 const pending2=a.pull();
 try{
   await a.write(d=>{d.tables.np_entries.push({id:2,user_id:owner,note:"second"});});
   expect(a.read().tables.np_entries).toHaveLength(2);
 }finally{release2();}
 expect(await pending2).toBe(false);
 expect(a.read().tables.np_entries).toHaveLength(2);
},10000);

it("uses the full-save protocol when connected to an older function",async()=>{
 const owner="test",secret=crypto.randomUUID(),store=memoryStore();
 await diary(secret,owner,{action:"save",revision:1,data:fixture(owner)},store);
 const actions:string[]=[];
 invoke.mockImplementation(async(_name,{body})=>{
   actions.push(body.action);
   expect(body.action).not.toBe("patch");
   return {data:{result:await diary(secret,owner,{...body,protocol:undefined},store)}};
 });
 const v=await Vault.connect(owner);
 await v.write(d=>{d.tables.np_entries.push({id:1,user_id:owner,note:"entry"});});
 expect(actions).toEqual(["read","save"]);
});
