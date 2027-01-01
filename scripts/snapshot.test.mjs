import {it,expect} from "vitest";
import {tables,pack,unpack,validate} from "./snapshot.mjs";
it("recovers complete data offline and rejects altered ciphertext and missing rows",()=>{
 const data={format:"np-full-v2",owner:"test",sessions:[],tables:Object.fromEntries(Object.keys(tables).map(k=>[k,[]]))};
 data.tables.np_entries.push({id:1,user_id:"test",comment_encrypted:"legacy",note:"private diary",has_nightmares:true,mood:2});
 const password="test only passphrase";
 const raw=pack(data,password);
 expect(raw).not.toMatch(/private diary|has_nightmares|"mood"/);
 expect(unpack(raw,password)).toEqual(data);
 expect(()=>unpack(raw,"wrong")).toThrow();
 const tampered=JSON.parse(raw);
 tampered.body=(tampered.body[0]==="A"?"B":"A")+tampered.body.slice(1);
 expect(()=>unpack(JSON.stringify(tampered),password)).toThrow();
 data.tables.np_entries[0].note="";
 expect(()=>validate(data)).toThrow();
},15000);
