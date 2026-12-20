'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const protocol=require('../protocol');
const createSimulation=require('../sim');
const {setTimeout:delay}=require('node:timers/promises');

function client(url,origin){
 const ws=new WebSocket(url,{origin}),queue=[],waiters=new Set();
 ws.on('message',buf=>{const msg=JSON.parse(buf);queue.push(msg);for(const wake of waiters)wake()});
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
function counts(packet,map){const {units}=protocol.unpack(packet.state,map);return [units.filter(a=>a.human).length,units.filter(a=>!a.human).length]}
test('simulation maintains slot count, independent arenas, valid physics and per-player input',()=>{
 const s=createSimulation(),other=createSimulation();s.reset('wild');other.reset('blitz');
 const first=s.assign(0,2,true),second=s.assign(1,3,true);first.x=0;first.z=0;first.input.dx=1;
 const start=first.x;
 for(let i=0;i<60;i++)s.tick(1/60);
 assert.equal(s.units.length,31);assert.equal(s.units.filter(a=>a.human).length,2);
 assert.ok(first.x>start);assert.ok(Number.isFinite(second.hp));assert.equal(other.elapsed,0);
 s.assign(1,3,false);assert.equal(s.units.filter(a=>!a.human).length,30);
});
test('WebSocket rooms replace bots, validate inputs, reconnect, warn and reset', {timeout:30000},async t=>{
 const port=43000+Math.floor(Math.random()*10000),origin=`http://127.0.0.1:${port}`,url=`ws://127.0.0.1:${port}/ws`;
 const processServer=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),ROUND_SECONDS:'8',WARNING_SECONDS:'3'},stdio:['ignore','pipe','inherit']});
 t.after(()=>processServer.kill());
 for(let i=0;i<80;i++){try{if((await fetch(origin+'/healthz')).ok)break}catch{}await delay(50)}
 const denied=client(url,'https://unrelated.example');const [err]=await once(denied.ws,'error');assert.match(err.message,/403/);
 const a=client(url,origin);t.after(()=>a.ws.terminate());await once(a.ws,'open');a.send({type:'join',version:protocol.VERSION,mode:'wild',skin:2});
 const first=await a.next(m=>m.type==='joined');assert.deepEqual(counts(first,first.map),[1,30]);
 const b=client(url,origin);t.after(()=>b.ws.terminate());await once(b.ws,'open');b.send({type:'join',version:protocol.VERSION,mode:'wild',skin:3});
 const second=await b.next(m=>m.type==='joined');assert.notEqual(first.id,second.id);assert.deepEqual(counts(second,second.map),[2,29]);
 await a.next(m=>m.type==='state'&&counts(m,first.map)[0]===2);
 const before=protocol.unpack(second.state,second.map).units[second.id];
 let seq=0;const controls=setInterval(()=>b.send([++seq,1,0,1,0,true,false,false]),30);t.after(()=>clearInterval(controls));
 const moved=await a.next(m=>m.type==='state'&&counts(m,first.map)[0]===2&&Math.abs(protocol.unpack(m.state,first.map).units[second.id].x-before.x)>.25);assert.equal(counts(moved,first.map)[0],2);
 clearInterval(controls);b.ws.terminate();await once(b.ws,'close');await delay(100);
 const c=client(url,origin);t.after(()=>c.ws.terminate());await once(c.ws,'open');c.send({type:'join',version:protocol.VERSION,mode:'wild',skin:3,token:second.token});
 const resumed=await c.next(m=>m.type==='joined');assert.equal(resumed.id,second.id);assert.equal(resumed.token,second.token);
 c.send({type:'leave'});await a.next(m=>m.type==='state'&&counts(m,first.map)[0]===1);
 const bad=client(url,origin);t.after(()=>bad.ws.terminate());await once(bad.ws,'open');bad.send({type:'join',version:protocol.VERSION,mode:'wild',skin:4});await bad.next(m=>m.type==='joined');
 bad.send([1,100,0,1,0,true,false,false]);const [code]=await once(bad.ws,'close');assert.equal(code,1008);
 await a.next(m=>m.type==='state'&&m.events.some(e=>e.type==='notice'&&e.text==='ARENA RESET SOON'),10000);
 const reset=await a.next(m=>m.type==='reset',10000);assert.equal(reset.round,2);assert.equal(reset.state.remaining,8);assert.equal(protocol.unpack(reset.state,reset.map).units[first.id].p,10);
 assert.equal((await fetch(origin+'/server.js')).status,404);
});
