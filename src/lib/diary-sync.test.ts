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
