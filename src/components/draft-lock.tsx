"use client";
import {useEffect,useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {Vault,activate} from "@/lib/vault-sync";
import {supabase} from "@/lib/supabase";
import {unlockDraft,lockDraft} from "@/lib/entry-draft";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/contexts/auth-context";

export function DraftLock({owner,children}:{owner:string;children:React.ReactNode}){
 const [ready,setReady]=useState<Vault>();
 const [attempt,retry]=useState(0);
 const [error,setError]=useState("");
 const cache=useQueryClient();
 const {signOut}=useAuth();
 useEffect(()=>{
   let stopped=false;
   async function load(){
     const [v,{data,error}]=await Promise.all([
       Vault.connect(owner),
       supabase.functions.invoke("diary",{body:{action:"draft"}}),
     ]);
     if(error||!data?.result)throw Error();
     const key=await crypto.subtle.importKey("raw",Uint8Array.from(atob(data.result),c=>c.charCodeAt(0)),"AES-GCM",false,["encrypt","decrypt"]);
     if(stopped)return v.close();
     await unlockDraft(owner,key);
     if(stopped)return v.close();
     activate(v);setReady(v);
   }
   load().catch(()=>{if(!stopped)setError("Could not open diary. Check connection and migration status.");});
   return ()=>{stopped=true;activate();lockDraft();cache.clear();};
 },[owner,cache,attempt]);
 useEffect(()=>{
   if(!ready)return;
   let stopped=false,pending=false;
   async function sync(){

     if(stopped||pending||document.hidden)return;
     pending=true;
     try{
       const changed=await ready!.pull(()=>!document.querySelector('[role="dialog"], [role="alertdialog"], textarea:focus, input:focus'));
       if(changed==="deferred"){
         if(!stopped)setError("Another device saved changes. Close the editor to refresh before retrying.");
         return;
       }
       if(!stopped&&changed)await cache.invalidateQueries({refetchType:"all"});
       if(!stopped)setError("");
     }catch{if(!stopped)setError("Sync unavailable. Check your connection before saving.");}
     finally{pending=false;}
   }
   const poll=setInterval(sync,15000);
   window.addEventListener("focus",sync);
   window.addEventListener("online",sync);
   document.addEventListener("visibilitychange",sync);
   return ()=>{
     stopped=true;clearInterval(poll);
     window.removeEventListener("focus",sync);
     window.removeEventListener("online",sync);
     document.removeEventListener("visibilitychange",sync);
   };
 },[ready,cache]);
 if(ready)return <>{error&&<p role="alert" className="bg-destructive text-white p-2">{error}</p>}{children}</>;
 return <main className="m-auto p-6 space-y-3">
 <p role="status">{error||"Opening diary…"}</p>
 {error&&<Button onClick={()=>{setError("");retry(n=>n+1);}}>Retry</Button>}
 <Button variant="ghost" onClick={()=>void signOut()}>Sign out</Button>
 </main>;
}
