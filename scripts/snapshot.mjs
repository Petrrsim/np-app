import { newKdf, deriveKey, encrypt, decrypt } from "./backup-crypto.mjs";

export const tables = {
  np_profiles:["id"], np_entries:["id"], np_people:["id"], np_activities:["id"],
  np_markers:["id"], np_person_groups:["id"], np_person_links:["id"],
  np_person_group_members:["group_id","person_id"], np_entry_people:["entry_id","person_id"],
  np_entry_markers:["entry_id","marker_id"], np_entry_activities:["id"],
  np_challenges:["id"], np_challenge_days:["challenge_id","day"]
};

export function validate(data,live=false) {
  if(data?.format !== "np-full-v2" || !data.owner || !Array.isArray(data.sessions))
    throw Error("Invalid snapshot");
  for(const [name,keys] of Object.entries(tables)){
    const rows=data.tables[name];
    if(!Array.isArray(rows) || rows.some(r=>(name==="np_profiles"?r.id:r.user_id)!==data.owner ||
      keys.some(k=>r[k]==null)) ||
      new Set(rows.map(r=>JSON.stringify(keys.map(k=>r[k])))).size!==rows.length)
      throw Error("Invalid ownership or incomplete rows: "+name);
  }
  const rows=data.tables.np_entries;
  if((!live && !rows.length) || rows.some(r=>typeof r.note!=="string" || (r.comment_encrypted && !r.note)))
    throw Error("Missing decrypted diary content");
  if((!live && data.sessions.length>=1000) || data.sessions.some(s=>!s.session?.id ||
    !Array.isArray(s.events) || (!live && s.events.length>=1000)))
    throw Error("Session export incomplete or at server limit");
  return data;
}

export function pack(data,password){
  if(!password) throw Error("Missing backup passphrase");
  const kdf=newKdf();
  const raw=JSON.stringify(validate(data,true));
  const result=JSON.stringify({version:2,kdf,body:encrypt(deriveKey(password,kdf),raw)});
  if(JSON.stringify(unpack(result,password))!==raw) throw Error("Recovery check failed");
  return result;
}

export function unpack(raw,password){
  const {version,kdf,body}=JSON.parse(raw);
  if(version!==2 || kdf?.name!=="scrypt" || kdf.N!==131072 || kdf.r!==8 || kdf.p!==1 ||
    !/^[a-zA-Z0-9+/]{22}==$/.test(kdf.salt) || typeof body!=="string") throw Error("Invalid format");
  return validate(JSON.parse(decrypt(deriveKey(password,kdf),body)),true);
}

export async function collect(client,readAll,loadHistory){
  const {data:{user},error}=await client.auth.getUser();
  if(error || !user) throw Error("Sign-in required");
  async function read(){
    return Object.fromEntries(await Promise.all(Object.entries(tables).map(async ([name,order])=>
      [name,await readAll(client,name,"*",order)])));
  }
  const first=await read();
  const {entries}=await loadHistory(client);
  const sessions=await sessionExport(client);
  if(JSON.stringify(first)!==JSON.stringify(await read()))throw Error("Records changed during migration");
  const notes=new Map(entries.map(e=>[e.id,e.comment]));
  if(notes.size!==first.np_entries.length) throw Error("Entry count mismatch");
  for(const row of first.np_entries) row.note=notes.get(row.id);
  return validate({format:"np-full-v2",created:new Date().toISOString(),owner:user.id,tables:first,sessions});
}

export async function sessionExport(client){
  async function request(body){
    const {data,error}=await client.functions.invoke("remoof-session",{body});
    if(error || !data) throw Error("Session export failed");
    return data;
  }
  const list=(await request({action:"list"})).sessions;
  if(list.length>=1000)throw Error("Session export limit reached");
  const sessions=[];
  for(const {id} of list){
    const item=await request({action:"get",id});
    if(item.session?.id!==id||item.events.length>=1000) throw Error("Session mismatch");
    sessions.push(item);
  }
  if(JSON.stringify(list)!==JSON.stringify((await request({action:"list"})).sessions))throw Error("Session history changed");
  return sessions;
}
