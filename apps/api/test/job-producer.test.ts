import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { JobProducer } from '../src/lib/jobs';
const record = () => ({ id:randomUUID(),queue:'learning' as const,tenantId:randomUUID(),entityType:'learning_task',entityId:randomUUID(),payload:{fixture:true},maxAttempts:2 });
describe('HTTP producer outage budgets',()=>{
 it('returns a failure when Redis accepts TCP but never answers, and closes cleanly',async()=>{
  const sockets=new Set<import('node:net').Socket>();
  const server=createServer(socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const producer=new JobProducer({redisUrl:`redis://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`});
  try{const start=Date.now();const result=await producer.enqueue(record());expect(result.enqueued).toBe(false);expect(Date.now()-start).toBeLessThan(5000);}
  finally{await producer.close();for(const socket of sockets)socket.destroy();await new Promise<void>(r=>server.close(()=>r()));}
 });
 it('keeps producers for distinct Redis endpoints isolated',async()=>{
  const dead=createServer();await new Promise<void>(r=>dead.listen(0,'127.0.0.1',r));const port=(dead.address() as import('node:net').AddressInfo).port;await new Promise<void>(r=>dead.close(()=>r()));
  const unavailable=new JobProducer({redisUrl:`redis://127.0.0.1:${port}`});const available=new JobProducer({redisUrl:process.env.REDIS_URL!});
  try{expect((await unavailable.enqueue(record())).enqueued).toBe(false);expect((await available.enqueue(record())).enqueued).toBe(true);expect((await unavailable.enqueue(record())).enqueued).toBe(false);}
  finally{await unavailable.close();await available.close();}
 });
});
