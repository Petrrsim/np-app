import {vault,type Row} from "./vault-sync";
import {nextId} from "./vault-db";
import {decodeEntryNote} from "./x-notes";
import {changeSleepQuality} from "./sleep-state";
import type {DecryptedEntry, EntryPerson, EntryActivity, SaveEntryPayload, UpdateEntryPayload} from "@/types/db";

export function fetchAllEntries():DecryptedEntry[]{
  const t=vault().read().tables;
  function index<T>(rows:Row[],map:(r:Row)=>T){
    const groups=new Map<number,T[]>();
    for(const row of rows){
      const group=groups.get(row.entry_id)??[];
      group.push(map(row));
      groups.set(row.entry_id,group);
    }
    return groups;
  }
  const people=index<EntryPerson>(t.np_entry_people,r=>({person_id:r.person_id,np:r.np}));
  const activities=index<EntryActivity>(t.np_entry_activities,r=>({activity:r.activity,feeling:r.feeling}));
  const markers=index<number>(t.np_entry_markers,r=>r.marker_id);
  return t.np_entries.map(r=>{
    const {note,xNotes}=decodeEntryNote(r.note);
    return {...r,comment:note,xNotes,people:people.get(r.id)??[],activities:activities.get(r.id)??[],markers:markers.get(r.id)??[]} as DecryptedEntry;
  });
}

export function save(payload:SaveEntryPayload|UpdateEntryPayload){
  return vault().write(db=>{
    const t=db.tables;
    const id="id" in payload?payload.id:nextId(db,"np_entries");
    const user_id=db.owner;
    if("entry_date" in payload)t.np_entries.push({id,user_id,entry_date:payload.entry_date,created_at:new Date().toISOString()});
    const row=t.np_entries.find(r=>r.id===id);
    if(!row)throw Error("Entry no longer exists");
    const {mood,energy,flow,success,sleep,nightmares,important,note}=payload;
    Object.assign(row,{mood,energy,flow,success_step:success,sleep_quality:sleep,
      has_nightmares:changeSleepQuality(sleep,nightmares).nightmares,is_important:important,note,comment:null,comment_encrypted:null});
    for(const name of ["np_entry_people","np_entry_markers","np_entry_activities"])
      t[name]=t[name].filter(r=>r.entry_id!==id);
    const ref={entry_id:id,user_id};
    for(const {person_id,np} of payload.people)t.np_entry_people.push({...ref,person_id,np});
    for(const marker_id of payload.markers)t.np_entry_markers.push({...ref,marker_id});
    for(const {activity,feeling} of payload.activities)t.np_entry_activities.push({...ref,id:nextId(db,"np_entry_activities"),activity,feeling});
    return {id};
  });
}
