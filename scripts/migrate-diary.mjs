import {connect,env,readAll,loadHistory} from "./np-history.mjs";
import {collect,pack} from "./snapshot.mjs";
import {current,exchange} from "./diary-store.mjs";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const client=await connect();
const data=await collect(client,readAll,loadHistory);
writeFileSync(process.argv[2],pack(data,env("BACKUP_PASSPHRASE")),{flag:"wx",mode:0o600});
if(process.argv[3]==="--apply"){

 await exchange(client,"save",1,data);
 const restored=await current(client);
 try{assert.deepStrictEqual(restored.data,data);}catch{throw Error("Migration verification failed");}
 console.log("Encrypted diary verified. Legacy records remain in place.");
}
