"use strict";
// Versioned compact snapshots; geometry and rules live in world.js and sim.js.
const protocol=(()=>{
 const VERSION=1;
 const fields=['id','skin','human','name','x','z','dx','dz','vx','vz','aimX','aimZ','p','hp','dead','safe','stage','time','full','ax','az','bx','bz','rad','walk','hurt','dash','dashCD','giftCD','mag','streak','combo','lastKO','returnTotal','smashedPower'];
 const round=n=>typeof n==='number'?Math.round(n*1000)/1000:n;
 function pack(sim){
  return {elapsed:round(sim.elapsed),remaining:Number.isFinite(sim.remaining)?round(sim.remaining):null,
   units:sim.units.map(a=>[...fields.map(k=>round(a[k])),a.rope?.map(p=>[round(p.x),round(p.z)])||[],a.stats]),
   targets:sim.targets.map(t=>[round(t.x),round(t.z),t.dead>0?1:0]),
   drops:sim.drops.map(d=>[round(d.x),round(d.z),round(d.v),round(d.t),!!d.ko,!!d.gift]),
   hearts:sim.hearts.map(h=>[round(h.x),round(h.z)])};
 }
 function map(sim){return sim.targets.map(t=>[t.kind,round(t.ang),round(t.phase)])}
 function unpack(data,metadata){
  const units=data.units.map(row=>{
   const a=Object.fromEntries(fields.map((k,i)=>[k,row[i]??0]));
   a.rope=row[fields.length].map(([x,z])=>({x,z}));a.stats=row[fields.length+1];return a;
  });
  const targets=data.targets.map(([x,z,dead],i)=>{const [kind,ang,phase]=metadata[i];return {x,z,dead,kind,ang,phase}});
  return {units,targets,elapsed:data.elapsed,remaining:data.remaining??Infinity,
   drops:data.drops.map(([x,z,v,t,ko,gift])=>({x,z,v,t,ko,gift})),hearts:data.hearts.map(([x,z])=>({x,z}))};
 }
 return {VERSION,pack,map,unpack};
})();
if(typeof module!=='undefined')module.exports=protocol;
