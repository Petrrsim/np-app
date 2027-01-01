"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SecondFactor({ factor, done }: { factor?: string; done?: () => void }) {
  const [setup,setSetup] = useState<{id:string;secret:string}>();
  const [code,setCode]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const id=factor ?? setup?.id;
  async function submit(){
    setBusy(true);
    setMessage("");
    try {
      if(!id){
        const factors=await supabase.auth.mfa.listFactors();
        if(factors.error) throw factors.error;
        if(factors.data.totp.length) return setMessage("Authenticator already active.");
        const result=await supabase.auth.mfa.enroll({factorType:"totp",issuer:"NP Diary"});
        if(result.error) throw result.error;
        setSetup({id:result.data.id,secret:result.data.totp.secret});
      }else{
        const result=await supabase.auth.mfa.challengeAndVerify({factorId:id,code});
        if(result.error) throw result.error;
        setSetup(undefined);
        setCode("");
        setMessage("Authenticator verified.");
        done?.();
      }
    } catch {setMessage("Verification failed. Check your connection and try a fresh code.");}
    finally {setBusy(false);}
  }
  return <form className="mx-auto w-full max-w-md space-y-3 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();if(!busy) void submit();}}>
    <h2 className="font-semibold">Authenticator app</h2>
    {!factor && <p className="text-sm text-muted-foreground">Set up two-step sign-in to open your vault. Keep a secure copy of your setup key for recovery.</p>}
    {setup && <p className="break-all text-sm">Enter this key manually in your authenticator. <code>{setup.secret}</code></p>}
    {id && <Input required aria-label="Six-digit code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Six-digit code" value={code} onChange={e=>setCode(e.target.value)}/>}
    <Button disabled={busy}>{id?"Verify code":"Set up authenticator"}</Button>
    <p role="status">{message}</p>
  </form>;
}
