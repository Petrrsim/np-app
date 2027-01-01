const bytes=new TextEncoder();
const names="profiles entries people activities markers person_groups person_links person_group_members entry_people entry_markers entry_activities challenges challenge_days".split(" ");
export function validate(data,owner){
 if(!owner||data?.owner!==owner||data.format!=="np-full-v2"||!Array.isArray(data.sessions)||data.sessions.some(d=>!d.session?.id||!Array.isArray(d.events)))throw Error("Invalid diary");
 for(const name of names){
   const rows=data.tables["np_"+name];
   if(!Array.isArray(rows)||rows.some(r=>(name==="profiles"?r.id:r.user_id)!==owner))throw Error("Invalid ownership");
 }
 if(data.tables.np_entries.some(r=>typeof r.note!=="string"))throw Error("Missing notes");
}
function encode(raw){
 const arr=new Uint8Array(raw);
 let s="";
 for(let i=0;i<arr.length;i+=8192)s+=String.fromCharCode(...arr.subarray(i,i+8192));
 return btoa(s);
}
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
export async function diary(secret,owner,request,store){
 if(!secret||secret.length<16||!owner)throw Error("Configuration missing");
 const master=await crypto.subtle.importKey("raw",bytes.encode(secret),"HKDF",false,["deriveKey"]);
 if(request.action==="draft"){
   const draft=await crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:bytes.encode(owner),info:bytes.encode("np/draft/v1")},master,{name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
   return encode(await crypto.subtle.exportKey("raw",draft));
 }
 const key=await crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:bytes.encode(owner),info:bytes.encode("np/diary/v1")},master,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 const aad=n=>bytes.encode("np/diary/v1/"+owner+"/"+n);
 const {action,revision,data}=request;
 if(!Number.isSafeInteger(revision)||revision<0)throw Error("Invalid revision");
 if(action==="read"){
   const row=await store.read(owner,revision);
   if(!row)return null;
   if(row.owner!==owner||row.revision<=revision)throw Error("Invalid record");
   const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(row.iv),additionalData:aad(row.revision)},key,decode(row.body));
   const snapshot=JSON.parse(new TextDecoder().decode(plain));
   validate(snapshot,owner);
   return {revision:row.revision,data:snapshot};
 }
 if(action!=="save"||revision<1)throw Error("Invalid action");
 validate(data,owner);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const body=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(revision)},key,bytes.encode(JSON.stringify(data)));
 await store.commit({owner,revision,iv:encode(iv),body:encode(body)});
 return {revision};
}
