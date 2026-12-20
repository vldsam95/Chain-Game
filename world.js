"use strict";
if(typeof window!=='undefined')window.addEventListener('error',()=>{document.getElementById('error').hidden=false});
// Shared geometry and deterministic arena layout used by rendering and physics.
const world = (() => {
 const PI=Math.PI,TAU=2*PI,R=58,SKIN_COUNT=16;
 const {cos,sin,hypot,abs,sqrt,min,max,atan2,exp}=Math;
 const clamp=(x,a=0,b=1)=>max(a,min(b,x));
 const mix=(a,b,t)=>a+(b-a)*t;
 // Arena coordinates are bounded, so squared distance is safe and avoids Math.hypot's general-purpose overhead.
 const dist2=(a,b)=>{const x=a.x-b.x,z=a.z-b.z;return x*x+z*z};
 const dist=(a,b)=>sqrt(dist2(a,b));
 function random(seed=8123){
  return (a=0,b=1)=>{seed=seed*16807%2147483647;return a+(b-a)*seed/2147483647};
 }
 function layout(rand=random()){
  const backdrop=[],scenery=[],pillars=[];
  for(let i=0;i<6;i++){
   const a=i*PI/3+.45;pillars.push({x:cos(a)*17,z:sin(a)*17});
  }
  const pick=()=>Math.floor(rand(0,3));
  for(let i=0;i<75;i++){
   const a=i*2.4,d=rand(39,53);
   backdrop.push({model:'tree',index:pick(),x:cos(a)*d,z:sin(a)*d,scale:rand(.7,2.2),angle:i,r:2.3});
  }
  for(let i=0;i<17;i++){
   const a=i*TAU/17;
   backdrop.push({model:i%4?'house':'tower',index:i%4?pick():0,x:cos(a)*43,z:sin(a)*43,scale:rand(1.09,1.63),angle:-a-PI/2,r:4});
  }
  for(let i=0;i<18;i++){
   const a=i*TAU/18+.163,d=i%3===0?25.45:rand(27.5,30.6),house=i%3===0;
   scenery.push({model:house?'house':'tree',index:pick(),x:cos(a)*d,z:sin(a)*d,scale:house?.78:.77,angle:-a-PI/2,r:house?3.2:1.97});
  }
  for(let i=0;i<12;i++){
   const a=i*TAU/12+.24,d=rand(20.6,22.35);
   if(abs(a-PI/2)<.33)continue;
   scenery.push({model:'tree',index:i%3,x:cos(a)*d,z:sin(a)*d,scale:.69,angle:i,r:1.87});
  }
  return {backdrop,scenery,pillars};
 }
 const map=layout(),scale=R/34;
 const pillars=map.pillars.map(p=>({x:p.x*scale,z:p.z*scale}));
 const walls=map.scenery.map(s=>{
  const r=s.r*s.scale*scale,k=r/3.2,box=s.model==='house';
  return {x:s.x*scale,z:s.z*scale,c:cos(s.angle),s:sin(s.angle),box,hx:2.08*k,hz:1.835*k,r:r*.63,bound:box?2.8*k:r*.63};
 });
 return {PI,TAU,R,SKIN_COUNT,cos,sin,hypot,abs,sqrt,min,max,atan2,exp,clamp,mix,dist,dist2,random,layout,pillars,walls};
})();
if(typeof module!=='undefined')module.exports=world;
