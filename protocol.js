"use strict";
// JSON for joins and round resets; compact binary state frames during play.
const protocol=(()=>{
 const VERSION=2,NAME_LIMIT=16;
 const fields=['id','skin','human','name','x','z','dx','dz','vx','vz','aimX','aimZ','p','hp','dead','safe','stage','time','full','ax','az','bx','bz','rad','walk','hurt','dash','dashCD','giftCD','mag','streak','combo','lastKO','returnTotal','smashedPower','stun','kx','kz','rx','rz','ack'];
 const statFields=['kills','broken','peak','combo','deaths','hits','shots'];
 const round=n=>typeof n==='number'?Math.round(n*1000)/1000:n;
 const coordinate=n=>Math.round(n*100);
 const encoder=new TextEncoder(),decoder=new TextDecoder();
 function normalizeName(value){
  if(typeof value!=='string'||value.length>64)return null;
  const name=value.normalize('NFKC').trim().replace(/ +/g,' ');
  if([...name].length<1||[...name].length>NAME_LIMIT||!/[\p{L}\p{N}]/u.test(name)||!/^[\p{L}\p{M}\p{N} _.'-]+$/u.test(name))return null;
  return name;
 }
 function targetState(sim){
  return sim.targets.map(t=>[coordinate(t.x),coordinate(t.z),t.dead>0?1:0]);
 }
 function common(sim,remaining=sim.remaining){
  return {elapsed:round(sim.elapsed),remaining:round(remaining),
   units:sim.units.map(a=>[...fields.map(k=>round(a[k])),a.rope?.map(p=>[round(p.x),round(p.z)])||[],statFields.map(k=>round(a.stats[k]))]),
   hearts:sim.hearts.map(h=>[round(h.x),round(h.z)])};
 }
 function pack(sim,targets=targetState(sim),remaining=sim.remaining){
  return {...common(sim,remaining),targets:targets.map(([x,z,dead])=>[x/100,z/100,dead]),
   drops:sim.drops.map(d=>[round(d.x),round(d.z),round(d.v),round(d.t),!!d.ko,!!d.gift])};
 }
 function map(sim){return sim.targets.map(t=>[t.kind,round(t.ang),round(t.phase)])}
 function encodeFrame(sim,roundNumber,remaining,events,previousTargets,nextTargets){
  const changes=[];
  for(let i=0;i<nextTargets.length;i++){
   const a=nextTargets[i],b=previousTargets[i];
   if(a[0]!==b[0]||a[1]!==b[1]||a[2]!==b[2])changes.push(i);
  }
  const header=encoder.encode(JSON.stringify({type:'state',round:roundNumber,state:common(sim,remaining),events,targetCount:changes.length,dropCount:sim.drops.length}));
  const bytes=new Uint8Array(4+header.length+changes.length*7+sim.drops.length*11);
  const view=new DataView(bytes.buffer);view.setUint32(0,header.length,true);bytes.set(header,4);
  let offset=4+header.length;
  for(const i of changes){
   const [x,z,dead]=nextTargets[i];view.setUint16(offset,i,true);view.setInt16(offset+2,x,true);view.setInt16(offset+4,z,true);view.setUint8(offset+6,dead);offset+=7;
  }
  for(const d of sim.drops){
   view.setInt16(offset,coordinate(d.x),true);view.setInt16(offset+2,coordinate(d.z),true);view.setFloat32(offset+4,d.v,true);
   view.setUint16(offset+8,Math.min(65535,Math.round(d.t*100)),true);view.setUint8(offset+10,(d.ko?1:0)|(d.gift?2:0));offset+=11;
  }
  return bytes;
 }
 function decodeFrame(buffer){
  const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<4)throw new Error('Invalid state frame');
  const length=view.getUint32(0,true);
  if(length>bytes.length-4)throw new Error('Invalid state header');
  const msg=JSON.parse(decoder.decode(bytes.subarray(4,4+length)));
  if(msg.type!=='state'||!Number.isInteger(msg.targetCount)||!Number.isInteger(msg.dropCount)||msg.targetCount<0||msg.dropCount<0||4+length+msg.targetCount*7+msg.dropCount*11!==bytes.length)throw new Error('Invalid state length');
  let offset=4+length;
  msg.state.targetChanges=[];msg.state.drops=[];
  for(let i=0;i<msg.targetCount;i++){
   msg.state.targetChanges.push([view.getUint16(offset,true),view.getInt16(offset+2,true)/100,view.getInt16(offset+4,true)/100,view.getUint8(offset+6)]);offset+=7;
  }
  for(let i=0;i<msg.dropCount;i++){
   const flags=view.getUint8(offset+10);
   msg.state.drops.push([view.getInt16(offset,true)/100,view.getInt16(offset+2,true)/100,view.getFloat32(offset+4,true),view.getUint16(offset+8,true)/100,!!(flags&1),!!(flags&2)]);offset+=11;
  }
  return msg;
 }
 function unpackUnits(data){
  return data.units.map(row=>{
   const a={};for(let i=0;i<fields.length;i++)a[fields[i]]=row[i]??0;
   a.rope=row[fields.length].map(([x,z])=>({x,z}));
   a.stats={};for(let i=0;i<statFields.length;i++)a.stats[statFields[i]]=row[fields.length+1][i];return a;
  });
 }
 function unpack(data,metadata,previousTargets){
  function target(i,x,z,dead){const [kind,ang,phase]=metadata[i];return {x,z,dead,kind,ang,phase}}
  let targets;
  if(data.targets)targets=data.targets.map(([x,z,dead],i)=>target(i,x,z,dead));
  else{
   if(!previousTargets)throw new Error('Missing arena baseline');
   targets=previousTargets.slice();
   for(const [i,x,z,dead] of data.targetChanges)targets[i]=target(i,x,z,dead);
  }
  return {units:unpackUnits(data),targets,elapsed:data.elapsed,remaining:data.remaining,
   drops:data.drops.map(([x,z,v,t,ko,gift])=>({x,z,v,t,ko,gift})),hearts:data.hearts.map(([x,z])=>({x,z}))};
 }
 return {VERSION,NAME_LIMIT,normalizeName,pack,map,targetState,encodeFrame,decodeFrame,unpackUnits,unpack};
})();
if(typeof module!=='undefined')module.exports=protocol;
