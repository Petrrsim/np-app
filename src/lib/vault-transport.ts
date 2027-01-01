import {supabase} from "./supabase";
import type {Snapshot} from "./vault-sync";
export async function exchange(action:"read"|"save",revision:number,data?:Snapshot){
 const response=await supabase.functions.invoke("diary",{body:{action,revision,data}});
 if(response.error||response.data?.result===undefined)throw Error("Diary sync failed. Check the latest changes before retrying.");
 return response.data.result as {revision:number;data:Snapshot}|null;
}
