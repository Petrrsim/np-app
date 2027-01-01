import {it,expect} from "vitest";
import {diary} from "../supabase/functions/diary/storage.mjs";
import {tables,pack,unpack} from "./snapshot.mjs";
import {archive,readArchive} from "./backup-crypto.mjs";
import {history} from "./diary-store.mjs";
it("protects the full diary and detects stale writes, wrong owners and tampering",async()=>{
 const secret=crypto.randomUUID(),owner="sample";
 const data={owner,format:"np-full-v2",sessions:[{session:{id:"sample",emotions:["private feeling"]},events:[{note:"private event"}]}],tables:Object.fromEntries(Object.keys(tables).map(t=>[t,[]]))};
 data.tables.np_entries=Array.from({length:5000},(_,id)=>({id,user_id:owner,note:"private diary",mood:3,has_nightmares:true}));
 data.tables.np_people.push({user_id:owner,id:1,name:"private name"});
 let row;
 const store={read:async()=>row,commit:async r=>{if(r.revision!==(row?.revision??0)+1)throw Error();row=r;}};
 const save={action:"save",revision:1,data},read={action:"read",revision:0};
 await diary(secret,owner,save,store);
 expect(Object.keys(row).sort()).toEqual(["body","iv","owner","revision"]);
 expect(JSON.stringify(row)).not.toMatch(/private diary|private event|private feeling|private name|"mood"|"nightmares"/);
 await expect(diary(secret,owner,save,store)).rejects.toThrow();
 await expect(diary(secret,"other",save,store)).rejects.toThrow();
 await expect(diary(secret+"x",owner,read,store)).rejects.toThrow();
 const result=await diary(secret,owner,read,store);
 expect(result.data).toEqual(data);
 expect(history(result.data).entries[0].comment).toBe("private diary");
 row.revision++;
 await expect(diary(secret,owner,read,store)).rejects.toThrow();
 const file=pack(data,secret);
 expect(unpack(file,secret)).toEqual(data);
 const old={format:"np-diary-backup",logs:[{removed_from_app:true,mood:2}]};
 const wrapped=archive(old,secret);
 expect(wrapped).not.toContain('"mood"');
 expect(readArchive(JSON.parse(wrapped),secret)).toEqual(old);
 expect(readArchive(old,secret)).toEqual(old);
},30000);

it("patches exact revisions, refuses malformed and cross-owner changes, and preserves legacy snapshots",async()=>{
 const owner="sample",secret=crypto.randomUUID();
 const data={owner,format:"np-full-v2",created:"legacy metadata",sessions:[],tables:Object.fromEntries(Object.keys(tables).map(t=>[t,[]]))};
 data.tables.np_entries=[{id:1,user_id:owner,note:"old"},{id:2,user_id:owner,note:"keep"}];
 let row;
 const store={read:async(_,n)=>row?.revision>n?row:null,commit:async r=>{
   if(r.revision!==(row?.revision??0)+1)throw Error("Conflict");
   row=r;
 }};
 await diary(secret,owner,{action:"save",revision:1,data},store);
 const edit={collection:"np_entries",start:0,remove:1,rows:[{id:1,user_id:owner,note:"updated"}]};
 const patch={action:"patch",revision:2,patch:{edits:[edit],counters:{np_entries:2}}};
 for(const invalid of [
   {...edit,collection:"__proto__"},
   {...edit,start:-1},
   {...edit,remove:99},
   {...edit,rows:[{id:1,user_id:"another owner",note:"no"}]},
 ]){
   await expect(diary(secret,owner,{...patch,patch:{...patch.patch,edits:[invalid]}},store)).rejects.toThrow();
   expect(row.revision).toBe(1);
 }
 await expect(diary(secret,owner,{...patch,patch:{...patch.patch,edits:[edit,edit]}},store)).rejects.toThrow();
 await diary(secret,owner,patch,store);
 await expect(diary(secret,owner,patch,store)).rejects.toThrow();
 const result=await diary(secret,owner,{action:"read",revision:0},store);
 expect(result.data).toEqual({...data,tables:{...data.tables,np_entries:[edit.rows[0],data.tables.np_entries[1]]},counters:{np_entries:2}});
 expect(result.data.created).toBe("legacy metadata");
 // Tampering with the previous encrypted snapshot prevents patch writes too.
 row.body=(row.body[0]==="A"?"B":"A")+row.body.slice(1);
 await expect(diary(secret,owner,{...patch,revision:3},store)).rejects.toThrow();
 expect(row.revision).toBe(2);
});
