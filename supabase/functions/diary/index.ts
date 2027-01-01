// @ts-nocheck -- Deno runtime, checked separately from Next.js
import {createClient} from "npm:@supabase/supabase-js@2";
import {diary} from "./storage.mjs";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:{...headers,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"600"}});
 if(req.method!=="POST")return reply({},405);
 try{
   const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
   if(!token)return reply({},401);
   const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data:{user},error}=await db.auth.getUser(token);
   if(error||!user||user.is_anonymous||user.id!==Deno.env.get("NP_OWNER"))return reply({},401);
   const table="np_diary_encrypted";
   const result=await diary(Deno.env.get("ENCRYPTION_KEY"),user.id,await req.json(),{
     async read(owner:string,after:number){
       const {data,error}=await db.from(table).select("*").eq("owner",owner).gt("revision",after).maybeSingle();
       if(error)throw error;
       return data;
     },
     async commit(row:{owner:string;revision:number;body:string;iv:string}){
       const {owner,revision,body,iv}=row;
       const query=revision===1?db.from(table).insert(row):db.from(table).update({revision,body,iv}).eq("owner",owner).eq("revision",revision-1);
       const {error,data}=await query.select("revision").single();
       if(error||data?.revision!==revision)throw Error("Conflict");
     }
   });
   return reply({result});
 }catch{return reply({error:"Diary operation failed"},409);}
});
