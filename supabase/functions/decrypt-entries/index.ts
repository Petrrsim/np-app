// @ts-nocheck -- Supabase Deno runtime, checked separately from Next.js.
// Retired legacy NP endpoint. No database access, requests or secrets are processed.
Deno.serve(() => new Response(JSON.stringify({error:"Retired endpoint. Update the NP App."}), {
  status:410,
  headers:{"Content-Type":"application/json","Cache-Control":"no-store"}
}));
