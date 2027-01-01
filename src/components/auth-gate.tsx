"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePrefetchEntries } from "@/hooks/use-entries";
import { supabase } from "@/lib/supabase";
import { DraftLock } from "./draft-lock";
import { SecondFactor } from "./second-factor";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, loading, signOut } = useAuth();
  const router = useRouter();
  const cache=useQueryClient();
  const [check,setCheck]=useState<{token:string;factor?:string;failed?:boolean}>();
  const token=session?.access_token;
  const ready=!!token && check?.token===token && !check.factor && !check.failed;


  useEffect(() => {
    if (!loading && !session) {
      cache.clear();
      router.replace("/login");
    }
  }, [loading, session, router, cache]);

  useEffect(()=>{
    if(!token) return;
    let active=true;
    async function verify(current:string){
      const result=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(result.error) throw result.error;
      let factor:string|undefined;
      if(result.data.nextLevel==="aal2" && result.data.currentLevel!=="aal2"){
        const factors=await supabase.auth.mfa.listFactors();
        factor=factors.data?.totp[0]?.id;
        if(!factor) throw Error("No supported factor");
      }
      if(active) setCheck({token:current,factor});
    }
    verify(token).catch(()=>{if(active)setCheck({token,failed:true});});
    return ()=>{active=false;};
  },[token]);

  if(ready && session) return <DraftLock key={session.user.id} owner={session.user.id}><Unlocked>{children}</Unlocked></DraftLock>;
  if(token && check?.token===token) return <main className="m-auto space-y-4 p-5 text-center">
    {check.failed ? <button onClick={()=>location.reload()}>Could not verify session. Retry</button> :
      <SecondFactor factor={check.factor} done={()=>location.reload()}/>}
    <button onClick={()=>void signOut()}>Sign out</button>
  </main>;
  return <div className="flex flex-1 items-center justify-center">
    <Loader2 className="size-6 animate-spin text-muted-foreground" />
  </div>;
}

function Unlocked({children}:{children:React.ReactNode}){
  usePrefetchEntries(true);
  return <>{children}</>;
}
