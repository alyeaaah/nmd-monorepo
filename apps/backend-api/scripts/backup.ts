/**
 * Operator-only encrypted application-schema checkpoint. No plaintext dump,
 * URL argv, public artifact or implicit output location. A real restore in an
 * isolated approved database is still required before accepting the receipt.
 */
import "dotenv/config";
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { encryptCheckpoint, privateDirectory, readBackupKey } from "./backup-format";

function ensure(ok:unknown,message:string):asserts ok {if(!ok)throw new Error(message);}
function exitSuccess(process:ChildProcess, label:string) {
  return new Promise<void>((resolve,reject)=>{
    process.once("error",()=>reject(new Error(label+" could not start.")));
    process.once("exit",(code)=>code===0?resolve():reject(new Error(label+" failed; details withheld.")));
  });
}

async function main(){
  ensure(process.env.DIRECT_URL,"DIRECT_URL required.");
  ensure(process.env.BACKUP_OUTPUT_DIR && process.env.BACKUP_KEY_FILE,"Explicit private backup directory and key file required.");
  const dest=await privateDirectory(process.env.BACKUP_OUTPUT_DIR);
  const key=await readBackupKey(process.env.BACKUP_KEY_FILE);
  const url=new URL(process.env.DIRECT_URL);
  ensure(["postgres:","postgresql:"].includes(url.protocol)&&url.hostname&&url.username&&url.pathname.length>1,"Expected a direct PostgreSQL URL.");
  ensure(url.port!=="6543","Use a direct/session connection, never the transaction pooler.");
  ensure([...url.searchParams.keys()].every(k=>["sslmode","sslrootcert","connect_timeout"].includes(k)),"Unsupported connection option; use an explicit reviewed direct/session connection.");
  const local=["127.0.0.1","localhost","[::1]"].includes(url.hostname);
  const sslmode=url.searchParams.get("sslmode")??(local?"disable":"verify-full");
  ensure(local?["disable","verify-full"].includes(sslmode):sslmode==="verify-full","Remote backup requires verified TLS.");
  const output=join(dest,"nmdc-public-"+new Date().toISOString().replace(/[:.]/g,"-")+"-"+randomUUID().slice(0,8)+".dump.nmdc");
  // Libpq gets the DB connection via subprocess environment, never argv.
  // Ignore all subprocess error bodies, which may contain connection details.
  const common={PATH:process.env.PATH,HOME:process.env.HOME,LANG:process.env.LANG};
  const pgEnv={...common,PGHOST:url.hostname,PGPORT:url.port||"5432",PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGSSLMODE:sslmode,PGCONNECT_TIMEOUT:url.searchParams.get("connect_timeout")??"15",
    ...(url.searchParams.get("sslrootcert")?{PGSSLROOTCERT:url.searchParams.get("sslrootcert")!}:process.env.PGSSLROOTCERT?{PGSSLROOTCERT:process.env.PGSSLROOTCERT}:{})};
  const dump=spawn("pg_dump",["--no-password","--format=custom","--schema=public"],{env:pgEnv,stdio:["ignore","pipe","ignore"]});
  let published=false;
  const timer=setTimeout(()=>{dump.kill("SIGTERM");},300000);
  try{
    // Wait for all participants to settle before cleanup: a failed dump can
    // still have emitted a syntactically valid encrypted but incomplete stream.
    const dumpCompleted=exitSuccess(dump,"pg_dump");
    const states=await Promise.allSettled([dumpCompleted,encryptCheckpoint(dump.stdout,output,key,dumpCompleted).then(()=>{published=true;})]);
    ensure(states.every(state=>state.status==="fulfilled"),"Dump/encryption failed.");
    console.log("Encrypted public-schema checkpoint created in the configured private directory; verify isolated restore before release.");
  }catch{
    dump.kill("SIGTERM");
    if(published)await unlink(output).catch(()=>undefined);
    throw new Error("Checkpoint failed; partial output removed.");
  }finally{clearTimeout(timer);key.fill(0);}
}
main().catch(()=>{console.error("Encrypted checkpoint failed. Check private directory, key file and direct connection locally; no credentials logged.");process.exitCode=1;});
