import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const input = readFileSync('src/providers/zalo-web-provider.js', 'utf8');
const start = input.indexOf('  startKeepAlive(accountId,');
const end = input.indexOf('  listCredentialEntries()',start);
assert(start>0 && end>start);
const key = 'test';
let tick, writes=0, disconnected=0, mode='ok', probes=0;
const session={status:'connected'};
const state={activeAccountId:'other', accounts:{test:{status:'connected'}}, accountStateById:{test:{session}}};
const adapter=vm.runInNewContext('({'+input.slice(start,end)+'})',{
  requestAccountContext:{getStore:()=>({accountId:key})},
  KEEPALIVE_FAIL_THRESHOLD:3,
  setInterval:fn=>{tick=fn;return 1}
});
const api={keepAlive:async()=>{
 probes++;
 if(mode==='network') throw Error('fetch failed');
 if(mode==='auth') throw Error('invalid session');
}};
Object.assign(adapter,{
  accountClients:new Map([[key,{api}]]), keepAliveTimers:new Map(), keepAliveFailures:new Map(),
  store:{readGlobal:()=>state,update:mutate=>{writes++;mutate({...state,activeAccountId:key,session});}},
  handleConnectionLoss:()=>{disconnected++},emit:()=>{}
});
adapter.startKeepAlive(key,api);
await tick();assert.equal(writes,0);
mode='network';for(let i=0;i<5;i++)await tick();
assert.equal(writes,1);assert.equal(disconnected,0);assert.equal(session.status,'reconnect_failed');
mode='ok';await tick();assert.equal(session.status,'connected');assert.equal(writes,2);
mode='auth';for(let i=0;i<3;i++)await tick();
assert.equal(disconnected,1);
adapter.accountClients.delete(key);await tick();assert.equal(probes,10);
console.log('heartbeat OK');
