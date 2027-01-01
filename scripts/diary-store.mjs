import {validate} from "./snapshot.mjs";
export async function exchange(client,action,revision,data){
 const result=await client.functions.invoke("diary",{body:{action,revision,data}});
 if(result.error||!result.data?.result)throw Error("Diary unavailable or changed. Check migration and retry.");
 return result.data.result;
}
export async function current(client){
 const row=await exchange(client,"read",0);
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user||row.data.owner!==user.id)throw Error("Owner mismatch");
 validate(row.data,true);
 return row;
}
export function history(snapshot){
 const t=snapshot.tables;
 const activities=t.np_activities,people=t.np_people,markers=t.np_markers;
 const map=(rows,key,label)=>new Map(rows.map(r=>[r[key],r[label]]));
 const a=map(activities,"key","label"),p=map(people,"id","name"),m=map(markers,"id","name");
 const names={activity:k=>a.get(k)??k,person:k=>p.get(k)??"#"+k,marker:k=>m.get(k)??"#"+k};
 const entries=t.np_entries.map(r=>({...r,comment:r.note,activities:[],people:[],markers:[]}));
 const byId=new Map(entries.map(r=>[r.id,r]));
 for(const r of t.np_entry_activities)byId.get(r.entry_id).activities.push({activity:r.activity,feeling:r.feeling});
 for(const r of t.np_entry_people)byId.get(r.entry_id).people.push({person_id:r.person_id,np:r.np});
 for(const r of t.np_entry_markers)byId.get(r.entry_id).markers.push(r.marker_id);
 return {entries,names,lists:{activities,people,markers}};
}
