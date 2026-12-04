/** Local failure-injection fixture. Never point this at a shared queue or database. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFileSync,createWriteStream} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
const require=createRequire(new URL('../../apps/worker/package.json',import.meta.url));
const {Worker,Queue}=require('bullmq');const Redis=require('ioredis');
for(const [name,port] of [['DATABASE_URL','55436'],['REDIS_URL','56386']] as const){const url=new URL(process.env[name]!);assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,port);}
assert.equal(process.env.S3_BUCKET,'tdd05-private');
const {withTenant,disconnectAll}=await import('../../packages/db/src/index');
const {createLearningProcessor}=await import('../../apps/worker/src/processors/learning');
const {textAiEnvSchema}=await import('../../packages/ai/src/text');
const {S3ObjectStore}=await import('../../packages/storage/src/index');
const trace=(event:string,data:object={})=>console.log(JSON.stringify({at:new Date().toISOString(),event,...data}));
const connection=new Redis(process.env.REDIS_URL,{maxRetriesPerRequest:null});
if(process.argv[2]==='worker'){
 if(process.env.TDD_CRASH_AFTER_EXPORT==='true'){
  const put=S3ObjectStore.prototype.put;
  S3ObjectStore.prototype.put=async function(key,bytes,mime){const r=await put.call(this,key,bytes,mime);if(key.includes('/exports/')){trace('export.written.before.commit',{key});await new Promise(()=>{});}return r;};
 }
 const processor=createLearningProcessor({textAi:textAiEnvSchema.parse(process.env),stagingDir:process.env.STAGING_DIR!});
 const worker=new Worker('learning',processor,{connection,concurrency:1,lockDuration:1000,stalledInterval:1000});
 worker.on('failed',(job:any,error:Error)=>trace('queue.failed',{id:job?.id,attempts:job?.attemptsMade,error:error.message}));
 worker.on('stalled',(id:string)=>trace('queue.stalled',{id}));worker.on('completed',(job:any)=>trace('queue.completed',{id:job.id}));
 await worker.waitUntilReady();trace('worker.ready');
 process.on('SIGTERM',()=>void(async()=>{await worker.close();await connection.quit();await disconnectAll();process.exit(0)})());
}else{
 const queue=new Queue('learning',{connection});const children=new Set<ReturnType<typeof spawn>>();
 const ids=JSON.parse(readFileSync('.audit/tdd-2026-12-03/journey-ids.json','utf8'));
 const tenant=ids.tenant;const owner=(await withTenant(tenant,db=>db.user.findFirstOrThrow({where:{email:'creator@aurora.dev'}}))).id;
 async function poll(check:()=>Promise<any>,label:string){for(let i=0;i<300;i++){const v=await check();if(v)return v;await sleep(100);}throw Error('Timeout '+label);}
 async function worker(crash=false){const p=spawn(process.execPath,['--import',require.resolve('tsx'),'scripts/verification/tdd06-jobs.mts','worker'],{env:{...process.env,TDD_CRASH_AFTER_EXPORT:String(crash)},stdio:['ignore','pipe','pipe']});children.add(p);let log='';p.stdout!.on('data',d=>{log+=d;process.stdout.write(d)});p.stderr!.pipe(process.stderr);await poll(async()=>log.includes('worker.ready'),'worker ready');return {p,written:()=>log.includes('export.written.before.commit')};}
 async function stop(p:ReturnType<typeof spawn>,signal:NodeJS.Signals='SIGTERM'){const done=new Promise(r=>p.once('exit',r));p.kill(signal);await done;children.delete(p);trace('process.stopped',{pid:p.pid,signal});}
 async function task(kind:string,input:any){const id=randomUUID();await withTenant(tenant,async db=>{await db.learningTask.create({data:{id,tenantId:tenant,ownerId:owner,kind,input}});await db.job.create({data:{id,tenantId:tenant,queue:'learning',entityType:'learning_task',entityId:id,payload:{tenantId:tenant,taskId:id},maxAttempts:2}})});return id;}
 const enqueue=(id:string)=>queue.add('learning',{tenantId:tenant,taskId:id},{jobId:id,attempts:2,backoff:{type:'fixed',delay:200}});
 const row=(id:string)=>withTenant(tenant,db=>db.learningTask.findUniqueOrThrow({where:{id}}));
 try{
  const id=await task('plan_export',{releaseId:ids.releaseId,releaseTenantId:tenant,format:'pdf',audience:'teacher',progress:null});
  const first=await worker(true);await enqueue(id);await poll(async()=>first.written(),'S3 write');await stop(first.p,'SIGKILL');
  assert.equal((await row(id)).status,'active');trace('restart.pending',{id});
  const second=await worker();await poll(async()=>(await row(id)).status==='completed','restart completion');
  const completed=await row(id);const result=completed.result;
  const beforeCount=await withTenant(tenant,db=>db.learningTask.count({where:{id}}));
  await enqueue(id);await sleep(250);assert.deepEqual((await row(id)).result,result);assert.equal(beforeCount,1);
  const qj=await queue.getJob(id);await qj.retry('completed');await poll(async()=>(await queue.getJob(id)).getState().then((x:string)=>x==='completed'),'forced redelivery');
  assert.deepEqual((await row(id)).result,result);trace('duplicate.no.side.effect',{id,result});
  const sourceId=randomUUID();await withTenant(tenant,db=>db.learningSource.create({data:{id:sourceId,tenantId:tenant,ownerId:owner,title:'Missing fixture object',mime:'text/plain',status:'extracting',storagePath:`s3://tdd05-private/learning/${tenant}/missing-source`,passages:[]}}));
  const failure=await task('extract',{sourceId});await enqueue(failure);await poll(async()=>(await row(failure)).status==='failed','retry exhaustion');const failed=await withTenant(tenant,db=>db.job.findUniqueOrThrow({where:{id:failure}}));assert.equal(failed.attempts,2);assert.equal(failed.status,'failed');assert(failed.finishedAt);trace('retry.limit',{id:failure,attempts:failed.attempts,status:failed.status});
  const invalid=await task('retired-kind',{});await enqueue(invalid);await poll(async()=>(await row(invalid)).status==='failed','unrecoverable');const ir=await withTenant(tenant,db=>db.job.findUniqueOrThrow({where:{id:invalid}}));assert.equal(ir.attempts,1);trace('unrecoverable.no.retry',{id:invalid,attempts:ir.attempts});
  await stop(second.p);trace('jobs.passed');
 }finally{for(const p of children)p.kill('SIGKILL');await queue.close();await connection.quit();await disconnectAll();}
}
