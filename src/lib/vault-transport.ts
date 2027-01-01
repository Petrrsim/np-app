import {supabase} from "./supabase";
import type {Snapshot} from "./vault-sync";
import type {SnapshotPatch} from "./vault-patch";

type ReadResult = {revision:number;data:Snapshot;patches?:boolean};

// No retries on uncertain writes: the revision check must never be bypassed.
async function exchange(body:Record<string,unknown>){
 const response=await supabase.functions.invoke("diary",{body});
 if(response.error||response.data?.result===undefined)throw Error("Diary sync failed. Check the latest changes before retrying.");
 return response.data.result;
}

export async function readSnapshot(revision:number):Promise<ReadResult|null>{
 // Older Safari and the original endpoint can still use the ordinary JSON path.
 const encoding=typeof DecompressionStream==="function"?"gzip-base64":undefined;
 const result=await exchange({action:"read",revision,protocol:2,encoding});
 if(result?.gzip){
   const binary=atob(result.gzip);
   const bytes=new Uint8Array(binary.length);
   for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
   return {revision:result.revision,patches:result.patches,data:await new Response(stream).json()};
 }
 return result;
}

export async function saveSnapshot(revision:number,data:Snapshot,patch:SnapshotPatch|null){
 const result=await exchange(patch?{action:"patch",revision,patch}:{action:"save",revision,data});
 return result as {revision:number}|null;
}
