// Web Crypto only. Local draft encryption only.
const utf8=new TextEncoder();
const random=(size:number)=>crypto.getRandomValues(new Uint8Array(size));
function encode(bytes:Uint8Array){
  let s="";
  for(let i=0;i<bytes.length;i+=8192) s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
function decode(s:string){
  return Uint8Array.from(atob(s),c=>c.charCodeAt(0));
}
export type Box={iv:string;body:string};
export async function seal(key:CryptoKey,context:string,value:string):Promise<Box>{
  const iv=random(12);
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(context)},key,utf8.encode(value));
  return {iv:encode(iv),body:encode(new Uint8Array(bytes))};
}
export async function openBox(key:CryptoKey,context:string,box:Box){
  const iv=decode(box.iv);
  if(iv.length!==12) throw Error("Invalid nonce");
  const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:utf8.encode(context)},key,decode(box.body));
  return new TextDecoder("utf-8",{fatal:true}).decode(raw);
}
