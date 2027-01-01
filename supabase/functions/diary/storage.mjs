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
 if(typeof arr.toBase64==="function")return arr.toBase64();
 let s="";
 for(let i=0;i<arr.length;i+=8192)s+=String.fromCharCode(...arr.subarray(i,i+8192));
 return btoa(s);
}
function decode(s){
 if(typeof Uint8Array.fromBase64==="function")return Uint8Array.fromBase64(s);
 const binary=atob(s);
 const arr=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)arr[i]=binary.charCodeAt(i);
 return arr;
}

// The patch is applied only to the authenticated, exact predecessor revision.
// All collection edits use the original order; no arbitrary object paths or keys.
export function applyPatch(data,patch){
 if(!patch||!Array.isArray(patch.edits)||patch.edits.length>names.length+1)throw Error("Invalid patch");
 const seen=new Set();
 for(const {collection,start,remove,rows} of patch.edits){
   if(seen.has(collection))throw Error("Duplicate collection");
   seen.add(collection);
   if(collection!=="sessions"&&!names.some(name=>"np_"+name===collection))throw Error("Invalid collection");
   const previous=collection==="sessions"?data.sessions:data.tables[collection];
   if(!Number.isSafeInteger(start)||start<0||start>previous.length||
      !Number.isSafeInteger(remove)||remove<0||remove>previous.length-start||!Array.isArray(rows))
     throw Error("Invalid edit");
   const next=previous.slice(0,start).concat(rows,previous.slice(start+remove));
   if(collection==="sessions")data.sessions=next;
   else data.tables[collection]=next;
 }
 if(patch.counters===null)delete data.counters;
 else {
   const counters=patch.counters;
   if(!counters||typeof counters!=="object"||Array.isArray(counters)||
      Object.entries(counters).some(([k,v])=>!names.some(name=>"np_"+name===k)||!Number.isSafeInteger(v)||v<0))
     throw Error("Invalid counters");
   data.counters=counters;
 }
 return data;
}

export async function diary(secret,owner,request,store){
 if(!secret||secret.length<16||!owner)throw Error("Configuration missing");
 const master=await crypto.subtle.importKey("raw",bytes.encode(secret),"HKDF",false,["deriveKey"]);
 if(request.action==="draft"){
   const draft=await crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:bytes.encode(owner),info:bytes.encode("np/draft/v1")},master,{name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
   return encode(await crypto.subtle.exportKey("raw",draft));
 }
 const key=await crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:bytes.encode(owner),info:bytes.encode("np/diary/v1")},master,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 const aad=n=>bytes.encode("np/diary/v1/"+owner+"/"+n);
 const {action,revision}=request;
 if(!Number.isSafeInteger(revision)||revision<0)throw Error("Invalid revision");
 async function open(row){
   if(row.owner!==owner||!Number.isSafeInteger(row.revision)||row.revision<1)throw Error("Invalid record");
   const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(row.iv),additionalData:aad(row.revision)},key,decode(row.body));
   const snapshot=JSON.parse(new TextDecoder().decode(plain));
   validate(snapshot,owner);
   return snapshot;
 }
 if(action==="read"){
   const row=await store.read(owner,revision);
   if(!row)return null;
   if(row.revision<=revision)throw Error("Invalid record");
   const snapshot=await open(row);
   // Compression applies only to the HTTPS response, not the encrypted database
   // format. Legacy clients/backups continue receiving the unmodified JSON.
   const patches=request.protocol===2;
   if(patches&&request.encoding==="gzip-base64"){
     const stream=new Blob([JSON.stringify(snapshot)]).stream().pipeThrough(new CompressionStream("gzip"));
     return {revision:row.revision,patches,gzip:encode(await new Response(stream).arrayBuffer())};
   }
   return {revision:row.revision,data:snapshot,...(patches?{patches}: {})};
 }
 if((action!=="save"&&action!=="patch")||revision<1)throw Error("Invalid action");
 let data=request.data;
 if(action==="patch"){
   if(revision<2)throw Error("Invalid patch revision");
   const row=await store.read(owner,revision-2);
   if(!row||row.revision!==revision-1)throw Error("Conflict");
   data=applyPatch(await open(row),request.patch);
 }
 validate(data,owner);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const body=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(revision)},key,bytes.encode(JSON.stringify(data)));
 await store.commit({owner,revision,iv:encode(iv),body:encode(body)});
 return {revision};
}
