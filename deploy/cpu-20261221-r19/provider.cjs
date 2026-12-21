
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const {JsonStore}=await import('./src/lib/store.js');
 const {runWithAccount}=await import('./src/services/request-account-context.js');
 const {ZaloWebProvider}=await import('./src/providers/zalo-web-provider.js');
 const store=new JsonStore('/tmp/s');
 let state=store.readGlobal();state.activeAccountId='a';state.accounts={a:{},b:{}};state.session.account={id:'a'};state.accountStateById={b:{messages:{},threads:{chat:{id:'chat',type:'direct'}},session:{account:{id:'b'}}}};
 state.threads={chat:{id:'chat',type:'direct'}};store.write(state);
 const provider=Object.create(ZaloWebProvider.prototype);
 provider.store=store;provider.messageClaims=new Set();provider.emit=()=>{};
 for(const k of ['b','a'])await runWithAccount(k,async()=>{
  const payload={type:0,threadId:'chat',data:{uidFrom:'chat',msgId:'same',content:k,msgType:'webchat',ts:1700000000000}};
  await provider.ingestIncomingMessage(payload,k);
  assert.ok((await provider.ingestIncomingMessage(payload,k)).duplicate);
  const s=store.read();assert.equal(s.messages.chat.length,1);
  assert.equal(s.messages.chat[0].text,k);
 });
 const d=JSON.parse(fs.readFileSync(store.filePath));
 assert.equal(d.activeAccountId,'a');
 assert.equal(d.messages.chat[0].text,'a');
 assert.equal(d.accountStateById.b.messages.chat[0].text,'b');
 const handlers={};const calls=[],eventIds=[];
 provider.realtimeAttached=new Set();
 provider.deliverWebhookEvent=async (type,p,k)=>{calls.push([type,p.data.actionId,k])};
 provider.emit=(type,p)=>{if(p.kind==='reaction')eventIds.push(p.reaction.actionId)};
 provider.attachRealtime('a',{listener:{on:(key,fn)=>{handlers[key]=fn},start(){}}});
 const save=store.persistState.bind(store);let writes=0;
 store.persistState=d=>{writes++;return save(d)};
 const actions=Array.from({length:130},(_,i)=>String(i+1));
 await Promise.all(actions.map(actionId=>handlers.reaction({
   threadId:'chat', data:{uidFrom:'chat',actionId,ts:1700000000001,
   content:{rMsg:[{gMsgID:'same',cMsgID:'x'}],rIcon:'x'}}
 })));
 assert.deepEqual(calls,actions.map(id=>['reaction',id,'a']));
 assert.deepEqual(eventIds,actions);
 await handlers.undo({threadId:'chat',data:{msgId:'same',cliMsgId:'x'}});
 const out=JSON.parse(fs.readFileSync(store.filePath));
 assert.equal(out.messages.chat[0].recalled,true);
 assert.equal(out.messages.chat[0].reactions.length,130);
 assert.equal(out.accountStateById.b.messages.chat[0].text,'b');
 assert.equal(calls.length,131);
 console.log('PASS 130 reactions and one recall, ordered deliveries, writes',writes);
 console.log('PASS separate messages, same thread and message IDs, deduplicated, disk verified');
})().catch(e=>{console.error(e);process.exit(1)});
