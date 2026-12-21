const assert=require('node:assert/strict'), fs=require('node:fs'),crypto=require('node:crypto');
async function run(){
let result,iterations,requireStore;
const stamp=()=>process.cpuUsage();

 const {JsonStore,projectAccountState}=requireStore=await import('./src/lib/store.js');
 const {requestAccountContext}=await import('./src/services/request-account-context.js');
 const s=new JsonStore('/tmp/test-state'),a=s.readGlobal();a.activeAccountId='a';
 a.session.account={id:'a'};a.accounts={a:{},b:{}};a.accountStateById={};
 a.threads={chat:{id:'chat',type:'direct'}};
 a.messages={chat:Array.from({length:9000},(_,i)=>({threadId:'chat',senderId:'chat',text:'a'.repeat(360),id:i}))};
 a.accountStateById.b={threads:{chat:{id:'chat',type:'direct'}},messages:{chat:[{threadId:'chat',senderId:'b',text:'private-b'}]},session:{account:{id:'b'}}};
 s.write(a);
 const t=stamp();
 for(let i=0;i<4;i++)requestAccountContext.run({accountId:'a'},()=>{
 const v=projectAccountState(s.readGlobal(),'a');
 assert.equal(v.messages.chat.length,9000);
 v.messages.chat[0].text='edited';assert.notEqual(a.messages.chat[0].text,'edited');
 const mutate=d=>{d.threads.chat.count=i;return d};
 if(s.commitScopedChange) {
   const {nextState,nextSnapshot}=s.commitScopedChange('a',mutate);
   nextSnapshot.threads.chat.count=-1;
   assert.equal(nextState.threads.chat.count,i);
 } else s.update(d=>{requireStore.updateAccountScopedState(d,'a',mutate);return d});
 });
 iterations=process.cpuUsage(t);
 assert.notEqual(a.accountStateById.a.messages.chat[0],a.messages.chat[0]);
 assert.equal(projectAccountState(a,'b').messages.chat[0].text,'private-b');
 const disk=JSON.parse(fs.readFileSync(s.filePath));
 assert.equal(disk.threads.chat.count,3);
 if(s.commitScopedChange) {
   requestAccountContext.run({accountId:'b'},()=>{
     assert.throws(()=>s.commitScopedChange('a',()=>{}));
     s.commitScopedChange('b',d=>{d.threads.chat.n=9;return d});
   });
   const saved=JSON.parse(fs.readFileSync(s.filePath));
   assert.equal(saved.activeAccountId,'a');
   assert.equal(saved.accountStateById.b.threads.chat.n,9);
   assert.deepEqual(saved.messages,disk.messages);
   requestAccountContext.run({accountId:'b'},()=>s.commitScopedChange('b',d=>{delete d.threads.chat.n;return d}));
 }
 const diskBefore=s.readGlobal();
 const persist=s.persistState?.bind(s);
 let writes=0;
 if(persist)s.persistState=(state)=>{writes++;return persist(state)};
 const start=process.cpuUsage();
 const receipts=[];
 for(let i=0;i<10;i++) {
  const error=i===9?'last-error':null;
  if(s.recordDelivery)receipts.push(s.recordDelivery(error));
  else requestAccountContext.run({accountId:'a'},()=>s.update(d=>{
    if(!error)d.integration.lastDeliveryAt=new Date().toISOString();
    d.integration.lastDeliveryError=error;return d;
  }));
 }
 if(persist)s.update(d=>{d.integration.test='unchanged';return d});
 await Promise.all(receipts);
 const used=process.cpuUsage(start);
 const endState=JSON.parse(fs.readFileSync(s.filePath));
 assert.equal(endState.integration.lastDeliveryError,'last-error');
 assert(endState.integration.lastDeliveryAt);
 if(persist){
  assert.equal(endState.integration.test,'unchanged');assert.equal(writes,2);
  assert.deepEqual(endState.messages,disk.messages);
  assert.deepEqual(endState.accountStateById.b,disk.accountStateById.b);
  await s.recordDelivery(null);
  assert.equal(s.readGlobal().integration.lastDeliveryError,null);
 }
 console.log('receipt CPU',Math.round((used.user+used.system)/1000),'writes',persist?writes-2:10);
 result=[disk.messages,disk.threads,disk.accountStateById.b];
 console.log('bytes',fs.statSync(s.filePath).size);
console.log('cpu_ms',Math.round((iterations.user+iterations.system)/1000),'digest',crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex'))
}
run().catch(e=>{console.error(e.message.slice(0,110));process.exit(1)});
