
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
 console.log('PASS separate messages, same thread and message IDs, deduplicated, disk verified');
})().catch(e=>{console.error(e);process.exit(1)});
