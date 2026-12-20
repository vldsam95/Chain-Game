'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const {inflateSync}=require('node:zlib');
const protocol=require('../protocol');
const createSimulation=require('../sim');
const {setTimeout:delay}=require('node:timers/promises');

function client(url,origin){
 const ws=new WebSocket(url,{origin}),queue=[],waiters=new Set();
 let metadata,targets,compression;
 ws.on('message',(buf,binary)=>{
  const msg=binary?protocol.decodeFrame(compression==='deflate'?inflateSync(buf):buf):JSON.parse(buf);
  if(msg.type==='joined')compression=msg.compression;
  if(msg.type==='joined'||msg.type==='reset'){metadata=msg.map;msg.decoded=protocol.unpack(msg.state,metadata);targets=msg.decoded.targets}
  else if(msg.type==='state'){msg.decoded=protocol.unpack(msg.state,metadata,targets);targets=msg.decoded.targets}
  queue.push(msg);for(const wake of waiters)wake();
 });
 ws.on('error',()=>{});
 return {ws,async next(predicate,timeout=5000){
  const end=Date.now()+timeout;
  for(;;){
   const index=queue.findIndex(predicate);if(index>=0)return queue.splice(index,1)[0];
   if(Date.now()>end)throw new Error('Timed out waiting for message');
   await new Promise(resolve=>{const wake=()=>{clearTimeout(timer);waiters.delete(wake);resolve()};const timer=setTimeout(wake,100);waiters.add(wake)});
  }
 },send(obj){ws.send(JSON.stringify(obj))}};
}
function counts(packet){const units=protocol.unpackUnits(packet.state);return [units.filter(a=>a.human).length,units.filter(a=>!a.human).length]}
test('simulation maintains slot count, independent arenas, valid physics and per-player input',()=>{
 const s=createSimulation(),other=createSimulation();s.reset();other.reset();
 const first=s.assign(0,2,true),second=s.assign(1,3,true);first.x=0;first.z=0;first.input.dx=1;
 const start=first.x;
 for(let i=0;i<60;i++)s.tick(1/60);
 assert.equal(s.units.length,23);assert.equal(s.units.filter(a=>a.human).length,2);
 assert.ok(first.x>start);assert.ok(Number.isFinite(second.hp));assert.equal(other.elapsed,0);
 s.assign(1,3,false);assert.equal(s.units.filter(a=>!a.human).length,22);
});
test('Quick Game replaces bots, validate inputs, reconnect, warn and reset', {timeout:30000},async t=>{
 const port=43000+Math.floor(Math.random()*10000),origin=`http://127.0.0.1:${port}`,url=`ws://127.0.0.1:${port}/ws`;
 const processServer=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),ROUND_SECONDS:'8',WARNING_SECONDS:'3'},stdio:['ignore','pipe','inherit']});
 t.after(()=>processServer.kill());
 for(let i=0;i<80;i++){try{if((await fetch(origin+'/healthz')).ok)break}catch{}await delay(50)}
 const denied=client(url,'https://unrelated.example');const [err]=await once(denied.ws,'error');assert.match(err.message,/403/);
 const a=client(url,origin);t.after(()=>a.ws.terminate());await once(a.ws,'open');a.send({type:'join',version:protocol.VERSION,mode:'quick',skin:2,name:'שלום',compression:'deflate' });
 const first=await a.next(m=>m.type==='joined');assert.deepEqual(counts(first),[1,22]);assert.equal(first.decoded.units[first.id].name,'שלום');assert.equal(first.compression,'deflate');
 const b=client(url,origin);t.after(()=>b.ws.terminate());await once(b.ws,'open');b.send({type:'join',version:protocol.VERSION,mode:'quick',skin:3,name:'Friend' });
 const second=await b.next(m=>m.type==='joined');assert.notEqual(first.id,second.id);assert.deepEqual(counts(second),[2,21]);
 await a.next(m=>m.type==='state'&&counts(m)[0]===2);
 const before=protocol.unpack(second.state,second.map).units[second.id];
 let seq=0;const controls=setInterval(()=>b.send([++seq,1,0,1,0,true,false,false]),30);t.after(()=>clearInterval(controls));
 const moved=await a.next(m=>m.type==='state'&&counts(m)[0]===2&&Math.abs(m.decoded.units[second.id].x-before.x)>.25);assert.equal(counts(moved)[0],2);
 clearInterval(controls);b.ws.terminate();await once(b.ws,'close');await delay(100);
 const c=client(url,origin);t.after(()=>c.ws.terminate());await once(c.ws,'open');c.send({type:'join',version:protocol.VERSION,mode:'quick',skin:3,name:'Friend' ,token:second.token});
 const resumed=await c.next(m=>m.type==='joined');assert.equal(resumed.id,second.id);assert.equal(resumed.token,second.token);assert.equal(resumed.decoded.units[second.id].name,'Friend');
 const duplicate=client(url,origin);t.after(()=>duplicate.ws.terminate());await once(duplicate.ws,'open');duplicate.send({type:'join',version:protocol.VERSION,mode:'quick',skin:1,name:'friend'});
 assert.match((await duplicate.next(m=>m.type==='error')).message,/name/);
 const alternate=client(url,origin);t.after(()=>alternate.ws.terminate());await once(alternate.ws,'open');alternate.send({type:'join',version:protocol.VERSION,mode:'wild',skin:1,name:'Nope'});assert.equal((await once(alternate.ws,'close'))[0],1008);
 c.send({type:'leave'});await a.next(m=>m.type==='state'&&counts(m)[0]===1);
 const bad=client(url,origin);t.after(()=>bad.ws.terminate());await once(bad.ws,'open');bad.send({type:'join',version:protocol.VERSION,mode:'quick',skin:4,name:'Other' });await bad.next(m=>m.type==='joined');
 bad.send([1,100,0,1,0,true,false,false]);const [code]=await once(bad.ws,'close');assert.equal(code,1008);
 await a.next(m=>m.type==='state'&&m.events.some(e=>e.type==='notice'&&e.text==='ARENA RESET SOON'),10000);
 const reset=await a.next(m=>m.type==='reset',10000);assert.equal(reset.round,2);assert.equal(reset.state.remaining,8);assert.equal(reset.decoded.units[first.id].p,10);assert.equal(reset.decoded.units[first.id].name,'שלום');
 const page=await fetch(origin+'/');assert.match(page.headers.get('x-robots-tag'),/noindex/);
 assert.equal(page.headers.get('clear-site-data'),'"cache"');assert.match(page.headers.get('set-cookie'),/chain_cache_version=2.2.1/);
 assert.equal((await fetch(origin+'/',{headers:{cookie:'chain_cache_version=2.2.1'}})).headers.get('clear-site-data'),null);
 assert.match((await fetch(origin+'/play.js?v=2.2.1')).headers.get('cache-control'),/immutable/);
 assert.equal((await fetch(origin+'/network.js?v=2.2.1')).status,200);
 assert.equal((await fetch(origin+'/server.js')).status,404);
 assert.equal((await fetch(origin+'/robots.txt')).status,200);
});

test('binary target deltas reconstruct the same arena and preserve stationary targets',()=>{
 const s=createSimulation();s.reset();s.assign(0,0,true,'ישראל');
 const metadata=protocol.map(s),baseline=protocol.targetState(s),before=protocol.unpack(protocol.pack(s,baseline),metadata);
 s.targets[0].x+=.125;s.targets[1].dead=1;s.drops.push({x:1.75,z:-3.24,v:12.125,t:.4,ko:true,gift:false});
 const updated=protocol.targetState(s),frame=protocol.encodeFrame(s,1,123,[],baseline,updated),decoded=protocol.decodeFrame(frame);
 assert.equal(decoded.targetCount,2);
 const after=protocol.unpack(decoded.state,metadata,before.targets);
 assert.equal(after.targets[0].x,updated[0][0]/100);assert.equal(after.targets[1].dead,1);assert.equal(after.targets[2],before.targets[2]);
 assert.equal(after.units[0].name,'ישראל');assert.deepEqual(after.drops,[{x:1.75,z:-3.24,v:12.125,t:.4,ko:true,gift:false}]);
 assert.ok(frame.byteLength<Buffer.byteLength(JSON.stringify(protocol.pack(s))));
 assert.equal(protocol.normalizeName('  שלום  עולם  '),'שלום עולם');assert.equal(protocol.normalizeName('<script>'),null);assert.equal(protocol.normalizeName('\u202eabc'),null);
 const a={...after.units[0],x:0,z:0};s.predictMove(a,1,0,1/60);assert.ok(a.x>0);assert.notEqual(s.units[0].x,a.x);
});

test('network worker coalesces snapshots while the rendering thread is busy',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),{performance}=require('node:perf_hooks');
 const messages=[];let socket;
 class FakeSocket{
  static OPEN=1;static CLOSING=2;
  constructor(){socket=this;this.readyState=1;this.bufferedAmount=0;this.sent=[]}
  send(value){this.sent.push(value)}
  close(){this.readyState=2}
 }
 const self={postMessage:msg=>messages.push(msg),close(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../network.js'),'utf8'),{importScripts(){},protocol,WebSocket:FakeSocket,self,performance,setInterval(){return 1},Map});
 self.onmessage({data:{type:'connect',url:'ws://example.invalid/ws',join:{type:'join'}}});socket.onopen();
 const s=createSimulation();s.reset();s.assign(0,0,true,'Guest');
 const metadata=protocol.map(s);let baseline=protocol.targetState(s);
 socket.onmessage({data:JSON.stringify({type:'joined',round:1,state:protocol.pack(s,baseline),map:metadata})});
 function frame(index){s.targets[index].x+=.2;const next=protocol.targetState(s);socket.onmessage({data:protocol.encodeFrame(s,1,123,[],baseline,next)});baseline=next}
 frame(0);const first=messages.at(-1);assert.equal(first.type,'state');assert.equal(first.state.targetChanges.length,1);
 frame(1);frame(2);assert.equal(messages.at(-1),first);
 self.onmessage({data:{type:'ack',delivery:first.delivery}});
 const later=messages.at(-1);assert.notEqual(later.delivery,first.delivery);assert.deepEqual(Array.from(later.state.targetChanges,row=>row[0]),[1,2]);
 self.onmessage({data:{type:'ack',delivery:first.delivery}});frame(3);assert.equal(messages.at(-1),later);
 self.onmessage({data:{type:'ack',delivery:later.delivery}});assert.equal(messages.at(-1).state.targetChanges[0][0],3);
});
