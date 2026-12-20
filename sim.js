"use strict";
// Each arena has independent state. Browser and Node use the same physics.
function createSimulation(shared=typeof module==='undefined'?world:require('./world.js')){
const {PI,TAU,R,SKIN_COUNT,cos,sin,hypot,abs,sqrt,min,max,atan2,exp,clamp,mix,dist,dist2,pillars,walls}=shared;
const rand=(a=0,b=1)=>a+(b-a)*Math.random();
// All times in seconds. Positions are in the horizontal XZ plane.
const ROUND_SECONDS=1800,BOT_COUNT=22;
const names=['Pip','Ember','Nyx','Bolt','Taro','Miso','Oak','Juno','Finn','Zola','Milo','Ash','Kite','Lux','Fizz','Ivy','Ace','Nova','Sol','Echo','Rune','Bram','Luna','Boo','Gale','Mint','Jojo','Koi','Ray','Gus','Flint'];
const ranks=[10,45,110,210,360,600,1000,1600,2500],titles=['Squire','Knight','Champion','Warlord','Titan','Colossus','Legend','Mythic','Eternal'];
function tier(p){let i=0;while(i+1<ranks.length&&p>=ranks[i+1])i++;return i}
// The power curve is independent of appearance and travel distance.
// Keep the previous limiting radius. Buying a given early size costs 10% more power.
const BASE=.51, MAX_RADIUS=9, HALF=MAX_RADIUS*.5, LETHAL=MAX_RADIUS*.81;
const factor=a=>sqrt(max(0,a.p-10)/390);
function radius(a){
 if(a.radiusPower===a.p)return a.cachedRadius;
 const p=10+max(0,a.p-10)/1.1;
 const extra=max(0,p-570);
 const r=BASE+1.07*sqrt((p-10)/390)+.32*Math.log1p(max(0,p-210)/290)
          +(extra>0?.00125*extra*(1-exp(-extra/230)):0);
 const late=max(0,r-HALF);
 const expanded=late>0?r+.28*(late-.45*(1-exp(-late/.45))):r;
 const tail=max(0,expanded-7.5);
 a.radiusPower=a.p;a.cachedRadius=min(7.5,expanded)+1.5*tail/(1.5+tail);return a.cachedRadius
}
const weight=a=>radius(a)-BASE;
function strength(r){
 const u=(r-BASE)/(LETHAL-BASE);
 return 56*(3.3*u/(1+2.3*u))
}
const health=a=>100+strength(radius(a))/1.85;
const impact=a=>44+strength(radius(a));
function reach(a){
 const r=radius(a),early=min(r,HALF)-BASE,late=max(0,r-HALF);
 return 6.6+10.6*early/(1.58+early)+.44*late
}
const size=a=>.74+.21*min(factor(a),2.6)+.052*weight(a);
const exposure=a=>.32+min(4.6,1.14*factor(a)**1.65/(1+.19*factor(a)));
const recallTime=a=>.256+.235*min(3,factor(a))+.048*weight(a);
const onField=(a)=>a.dead<=0;
let hearts=[],nextHeart=0;
let units=[],targets=[],drops=[],remaining,elapsed,events=[],roundOver;
function emit(type,o,data={}){events.push({type,x:o.x,z:o.z,...data})}
function label(o,text,color='#fff',big=false){emit('text',o,{text,color,big})}
function notice(a,text){emit('notice',a,{text,mine:a.id,private:true})}
function spot(o,inner=0,outer=R-1){
 for(let n=0;n<60;n++){
  let a=rand(0,TAU),r=sqrt(rand(inner*inner,outer*outer));o.x=cos(a)*r;o.z=sin(a)*r;
  if(walls.every(w=>dist(o,w)>w.bound+.84)&&pillars.every(p=>dist(p,o)>2.2))break
 }
}
const CORE=R*.5, HOME=40, CORE_N=146, RIM_N=356;
// Keep each zone's replenishment budget independent of the fighting elsewhere.
function placeTarget(o,initial){
 let best=-Infinity,x=0,z=0;
 for(let n=0;n<18;n++){
  if(o.core)spot(o,0,CORE);
  else spot(o,CORE,R-1);
  if(initial&&hypot(o.x,o.z-HOME)<6.24)continue;
  let clearance=3;
  for(const t of targets){
   if(t===o||t.dead>0||abs(t.x-o.x)>3||abs(t.z-o.z)>3)continue;
   clearance=min(clearance,dist(t,o))
  }
  for(const h of hearts)clearance=min(clearance,dist(h,o));
  if(clearance>best){best=clearance;x=o.x;z=o.z}
  if(clearance>1.77)break
 }
 if(best>=0){o.x=x;o.z=z}
}
function spawn(o){
 let best=0,x=0,z=0;
 for(let i=0;i<18;i++){
  spot(o,o.p<210&&o.id%7!==0?CORE+3:6,R-4);let d=min(30,...units.filter(u=>u!==o&&onField(u)).map(u=>dist(o,u)));
  if(d>best){best=d;x=o.x;z=o.z}
 }
 Object.assign(o,{x,z,dx:0,dz:1,vx:0,vz:0,kx:0,kz:0,stage:'ready',time:0,dead:0,stun:0,dash:0,dashCD:0,giftCD:0,hurt:0,safe:2,quiet:0,think:0,goal:null,aimX:0,aimZ:1,walk:0,mag:0,wait:rand(.2,.9),swing:0,streak:0,combo:0,peace:5});
 o.hp=health(o)
}
function newUnit(id,skin,human,name){
 const o={id,lastKO:elapsed,joined:elapsed,name:human?(name||'Knight '+(id+1)):names[id%names.length],skin,p:10,skill:rand(.32,.93),bold:rand(.35,1),human,ack:-1,
  stats:{kills:0,broken:0,peak:10,combo:0,deaths:0,hits:0,shots:0},input:{dx:0,dz:0,x:0,z:1,attack:false,dash:false,gift:false}};
 spawn(o);if(human){o.safe=4;o.wait=0}
 return o;
}
function assign(id,skin,human,name){
 const previous=units[id];
 const o=newUnit(id,skin,human,name);
 units[id]=o;
 if(previous){
  for(const a of units)if(a.goal===previous){a.goal=null;a.think=0}
  for(const d of drops)if(d.owner===previous)d.owner=null;
 }
 return o;
}
function reset(){
 remaining=ROUND_SECONDS;elapsed=0;roundOver=false;events=[];units=[];targets=[];drops=[];hearts=[];
 for(let i=0;i<=BOT_COUNT;i++){
  let o=newUnit(i,i%SKIN_COUNT,false);
  units.push(o);
 }
 function target(k,x,z,core=false){
  let o={kind:k,x,z,core,dead:0,ang:rand(-.45,.45),phase:rand(0,7),dir:rand(0,TAU),change:0};
  if(x===undefined)placeTarget(o,true);
  targets.push(o)
 }
 for(let [k,x,z] of [[0,3.96,-1.53],[1,5.3,-1.86],[2,4.73,-.32],[0,5.7,.88],[3,-4.52,1.14],[3,-2.36,4.5],[4,-2.61,-3.98],[1,.37,-4.7]])target(k,x,z+HOME);
 // Match the resource mix in each zone so the difference stays modest.
 const mixKinds=[0,0,0,1,1,2,3,3,3,4];
 for(let i=0;i<CORE_N;i++)target(mixKinds[i%10],undefined,undefined,true);
 for(let i=8;i<RIM_N;i++)target(mixKinds[i%10]);
 hearts=[];spawnHeart();spawnHeart();nextHeart=rand(55,90);
}
// Two initial pickups and a single shared respawn clock for the entire map.
function spawnHeart(){
 if(hearts.length>=3)return;
 const h={heart:true,dead:0};
 for(let j=0;j<80;j++){
  spot(h,7,R-3);
  if(hearts.some(v=>dist(h,v)<R*.54)||units.some(u=>onField(u)&&dist(h,u)<4)||
     targets.some(t=>onField(t)&&dist(h,t)<1.75)||pillars.some(p=>dist(h,p)<4))continue;
  hearts.push(h);return
 }
}
function updateHearts(dt){
 nextHeart-=dt;
 if(nextHeart<=0){spawnHeart();nextHeart=rand(55,90)}
 for(let i=hearts.length-1;i>=0;i--){
  const h=hearts[i];let who=null,nearest=1.14;
  for(const a of units){
   if(!onField(a)||a.hp>=health(a)-.00001)continue;
   const d=dist(a,h);
   if(d<nearest&&clearLeg(a,h,0)){who=a;nearest=d}
  }
  if(!who)continue;
  const cap=health(who),gain=min(cap*.25,cap-who.hp);
  who.hp+=gain;h.dead=1;hearts.splice(i,1);
  label(who,'+'+Math.ceil(gain)+' HP','#73ffb5',true);
  emit('heal',who,{mine:who.id})
 }

}
function earn(a,amount){
 let old=tier(a.p),maxHp=health(a);a.p+=amount;a.hp=min(a.hp,maxHp)+(health(a)-maxHp);
 if(a.human){
  a.stats.peak=max(a.stats.peak,a.p);
  if(old<tier(a.p)){emit('level',a,{mine:a.id,private:true});notice(a,titles[tier(a.p)].toUpperCase()+'  •  POWER UP!')}
 }
}
function loot(o,v,n,owner=null,spread=1.7,ko=false){
 for(let i=0;i<n;i++){let a=ko?(i+rand(-.17,.17))*TAU/n:rand(0,TAU),d=rand(ko?1.1:.32,spread);
 drops.push({x:o.x,z:o.z,v:v/n,vx:cos(a)*d*4,vz:sin(a)*d*4,t:0,owner,ko})}
}
function share(a){
 if(a.giftCD>0||a.stun>0)return;
 if(a.p<15){notice(a,'NEED 15 POWER TO SHARE');return}
 let v=min(a.p-10,max(5,Math.round(a.p*.08)));a.p-=v;a.giftCD=.34;
 drops.push({x:a.x,z:a.z,v,vx:a.aimX*17,vz:a.aimZ*17,t:0,owner:a,gift:true});
 label(a,'−'+v,'#76e8ff');emit('gift',a)
}
function hurt(b,a,amount,dx,dz,mult=1){
 if(b.dead>0||b.safe>0||b.dash>0)return;
 let counter=b.stage==='hold'||b.stage==='back';
 if(counter)amount*=1.46;
 b.hp-=amount;b.kx=dx*min(22,amount*.31);b.kz=dz*min(22,amount*.31);b.quiet=0;b.hurt=.19;
 if(b.stage==='wind'){b.stage='ready';b.wait=.27}
 b.stun=.176;emit('hit',b,{mine:a.id,victim:b.id});
 emit('text',b,{text:(counter?'BREAK!  ':'')+'−'+(b.hp>0?Math.floor(amount):Math.round(amount)),color:'#fff3b1',big:counter,victim:b.id});
 let loss=min(max(0,b.p-10),max(1,b.p*(b.hp<=0?.39:.045*mult)));
 b.p-=loss;
 if(a!==b&&onField(a)){
  a.peace=b.peace=0;
  if(b.hp<=0)a.lastKO=elapsed;
  let ratio=(b.p+loss)/a.p,bonus=clamp(ratio**.7,.08,2.7);
  let take=loss*clamp(.35*bonus,.09,.77);
  earn(a,take+(b.hp<=0?15:3*mult)*bonus);
  if(a.human)a.stats.hits++;
  loss-=take
 }
 if(b.hp<=0)loot(b,max(3,loss),loss>=42?8:loss>=12?6:4,null,2.55,true);
 else if(loss>.6)loot(b,loss,2);
 if(b.hp>0)return;
 b.dead=2.65;b.stage='ready';b.hp=0;emit('ko',b);b.p=max(10,b.p*.89);
 if(a.human&&a!==b){a.stats.kills++;notice(a,'K.O.  •  '+b.name.toUpperCase())}
 if(b.human){b.stats.deaths++;notice(b,a===b?'CAUGHT IN THE BLAST':'K.O.  •  '+a.name.toUpperCase())}
}
function smash(o,a,depth=0){
 if(o.dead>0)return;
 o.dead=o.core?rand(4.8,9.6):rand(6,12);emit('smash',o,{kind:o.kind,mine:a.id});
 if(a.human)a.stats.broken++;
 a.combo=a.streak>0?a.combo+1:1;a.streak=1.34;
 if(a.human)a.stats.combo=max(a.stats.combo,a.combo);
 const scale=(a.p/165)**1.65;
 let gain=[5,6,6,9,13][o.kind]/(1+scale);
 if(onField(a))earn(a,gain*.74);
 loot(o,gain*.26,o.kind===4?4:2);
 if(a.human){
  a.smashedPower=(a.combo===1?0:a.smashedPower||0)+gain*.74;
  if(a.combo<=3&&radius(a)<2.45)label(o,'+'+(gain>=1?Math.round(gain):gain.toFixed(1)),'#fff4ab');
 }
 if(o.kind!==2||depth>5)return;
 for(let b of units)if(onField(b)&&dist(o,b)<3.3){
  let d=dist(o,b)||1;hurt(b,a,52,(b.x-o.x)/d,(b.z-o.z)/d)
 }
 for(let t of targets)if(onField(t)&&dist(o,t)<3.45)smash(t,a,depth+1)
}
function setStage(a,name,t){a.stage=name;a.time=a.full=t;if(name==='hold')a.returnTotal=t+recallTime(a)}
function throwBall(a){
 if(a.stage!=='ready'||a.stun>0||a.wait>0||a.dash>0)return;
 a.ax=a.aimX;a.az=a.aimZ;a.safe=0;
 setStage(a,'wind',a.human?.089:.61-.18*a.skill);
}
function dash(a,dx,dz){
 if(a.dashCD>0||a.stun>0||a.dash>0)return;
 let d=hypot(dx,dz);a.rx=d?dx/d:a.aimX;a.rz=d?dz/d:a.aimZ;
 a.dash=.179;a.dashCD=1.64+min(3,factor(a))*.6;emit('dash',a);
 if(a.p>110)a.p-=a.p*.012*min(3,factor(a))
}
// Use the same solid footprints for movement, the dotted preview and the flail.
// Houses have four flat walls and rounded contact at corners. Trees have round trunks.
const SKIN_EPS=1e-5;
const walkSpeed=a=>(a.human?6.12:5.28)/(1+.245*factor(a)+.049*weight(a));

// Return a normal pointing into free space, and signed clearance from a solid.
function separation(o,w){
 const x=o.x-w.x,z=o.z-w.z;
 if(!w.box){const d=hypot(x,z);return {gap:d-w.r,nx:d?x/d:1,nz:d?z/d:0}}
 const u=x*w.c-z*w.s,v=x*w.s+z*w.c;
 let du=u-clamp(u,-w.hx,w.hx),dv=v-clamp(v,-w.hz,w.hz),gap=hypot(du,dv);
 if(gap>0){du/=gap;dv/=gap}
 else if(abs(u)-w.hx>abs(v)-w.hz){gap=abs(u)-w.hx;du=u<0?-1:1;dv=0}
 else{gap=abs(v)-w.hz;dv=v<0?-1:1;du=0}
 return {gap,nx:du*w.c+dv*w.s,nz:-du*w.s+dv*w.c}
}
function fitSolid(o,pad,border=pad){
 for(let i=0;i<8;i++){
  let moved=false;
  for(const w of walls){
   if(abs(o.x-w.x)>w.bound+pad||abs(o.z-w.z)>w.bound+pad)continue;
   const n=separation(o,w),d=pad-n.gap;
   if(d>1e-8){o.x+=n.nx*d;o.z+=n.nz*d;moved=true}
  }
  contain(o,R-border);
  if(!moved)break
 }
 return o
}
// Ray against an expanded disk, the four walls of an expanded oriented box,
// or the inside of the arena. The earliest time of contact wins.
function firstWall(x,z,dx,dz,limit,pad){
 let nearest=limit,hit=null;
 function accept(t,nx,nz){
  if(t< -1e-6||t>nearest||nx*dx+nz*dz>=-1e-8)return;
  nearest=max(0,t);hit={t:nearest,nx,nz}
 }
 const r=R-pad,dp=x*dx+z*dz;
 const edge=-dp+sqrt(max(0,dp*dp+r*r-x*x-z*z));
 if(edge<=limit)accept(edge,-(x+dx*edge)/r,-(z+dz*edge)/r);
 function disk(cx,cz,rr){
  const u=x-cx,v=z-cz,b=u*dx+v*dz;
  if(b>=0)return;
  const d=rr*rr-(u*dz-v*dx)**2;
  if(d<=1e-12)return;
  const t=-b-sqrt(d);
  accept(t,(u+t*dx)/rr,(v+t*dz)/rr)
 }
 for(const w of walls){
  const rx=x-w.x,rz=z-w.z,extent=w.bound+pad;
  if(abs(rx)>nearest+extent||abs(rz)>nearest+extent||abs(rx*dz-rz*dx)>extent)continue;
  if(!w.box){disk(w.x,w.z,w.r+pad);continue}
  const u=rx*w.c-rz*w.s,v=rx*w.s+rz*w.c,du=dx*w.c-dz*w.s,dv=dx*w.s+dz*w.c;
  if(abs(du)>1e-9){
   const sign=du>0?-1:1,t=(sign*(w.hx+pad)-u)/du;
   if(abs(v+t*dv)<=w.hz)accept(t,sign*w.c,-sign*w.s)
  }
  if(abs(dv)>1e-9){
   const sign=dv>0?-1:1,t=(sign*(w.hz+pad)-v)/dv;
   if(abs(u+t*du)<=w.hx)accept(t,sign*w.s,sign*w.c)
  }
  if(pad>0)for(const i of [-w.hx,w.hx])for(const j of [-w.hz,w.hz])
   disk(w.x+i*w.c+j*w.s,w.z-i*w.s+j*w.c,pad)
 }
 return hit
}
function clearLeg(p,q,r){
 const d=dist(p,q);
 return d<.0001||!firstWall(p.x,p.z,(q.x-p.x)/d,(q.z-p.z)/d,d-.00001,r)
}
function hasSpace(p,r){
 if(hypot(p.x,p.z)>R-r+1e-8)return false;
 for(const w of walls){
  if(abs(p.x-w.x)>r+w.bound||abs(p.z-w.z)>r+w.bound)continue;
  if(separation(p,w).gap<r-1e-8)return false
 }
 return true
}
function anchor(o,r,limit){
 const p=fitSolid({x:o.x,z:o.z},r+.003);
 if(dist(o,p)<=limit&&hasSpace(p,r+.0001)&&clearLeg(p,o,0))return p;
 // When expanded solids overlap, find a nearby legal launch point in sight.
 const step=max(.16,r*.134);
 for(let d=step;d<limit+step;d+=step){
  for(let i=0;i<40;i++){
   const angle=i*TAU/40,q={x:o.x+min(d,limit)*cos(angle),z:o.z+min(d,limit)*sin(angle)};
   if(hasSpace(q,r+.015)&&clearLeg(q,o,0))return q
  }
 }
 return null
}
function shotPath(a,dx,dz,rad=radius(a)){
 const length=reach(a),startX=dx,startZ=dz;
 let p=anchor(a,rad,length-1.25);
 // In a pocket narrower than the head, fold its spikes in for this cast.
 // The preview, moving mesh, wall sweep and hit area use this exact same radius.
 // Keep the full weapon's power and cooldown. No benefit from skin choice.
 while(!p&&rad>.25){
  rad*=.93;
  p=anchor(a,rad,length-1.25)
 }
 if(!p)return [];
 const path=[{x:p.x,z:p.z,d:0}];path.rad=rad;
 const n=hypot(dx,dz)||1;dx/=n;dz/=n;
 let x=p.x,z=p.z,used=0;
 // The radius of an especially large ball can exceed the gap the knight is standing in.
 // Account for any compulsory displacement from the hand in the distance budget.
 const budget=max(.001,length-dist(a,p));
 for(let i=0;i<36&&used<budget;i++){
  const remain=budget-used,hit=firstWall(x,z,dx,dz,remain,rad);
  const travel=hit?hit.t:remain;
  x+=dx*travel;z+=dz*travel;used+=travel;
  const node={x,z,d:used,dx,dz};
  // Tiny opposing gaps can accumulate numerical error after many impacts.
  if(!hasSpace(node,rad-1e-6))break;
  path.push(node);
  if(!hit||budget-used<1e-6)break;
  node.nx=hit.nx;node.nz=hit.nz;node.bounce=true;
  const dot=dx*hit.nx+dz*hit.nz;
  dx-=2*dot*hit.nx;dz-=2*dot*hit.nz;
  const scale=hypot(dx,dz);dx/=scale;dz/=scale;
  // Separate the shapes just enough to avoid a second collision at the same instant.
  x+=hit.nx*SKIN_EPS;z+=hit.nz*SKIN_EPS
 }
 const end=path[path.length-1];
 if(end.bounce||end.d<budget-1e-6){
  return rad>.25?shotPath(a,startX,startZ,rad*.93):[]
 }
 return path
}
function crossesLeg(o,x,z,dx,dz,r){
 if(o.x<min(x,x+dx)-r||o.x>max(x,x+dx)+r||o.z<min(z,z+dz)-r||o.z>max(z,z+dz)+r)return false;
 const u=clamp(((o.x-x)*dx+(o.z-z)*dz)/(dx*dx+dz*dz||1));
 const q={x:x+dx*u,z:z+dz*u};
 return dist(o,q)<r&&clearLeg(q,o,0)
}
// Split the continuous sweep at the precise bounce, never sweeping the chord through a wall.
function strikeLeg(a,to,returning){
 const x=a.bx,z=a.bz,dx=to.x-x,dz=to.z-z,d=hypot(dx,dz);
 a.bx=to.x;a.bz=to.z;
 if(!returning&&a.p>=110&&pillars.some(p=>crossesLeg(p,x,z,dx,dz,2.52))){
  setStage(a,'hold',exposure(a)+1.39);a.mag=1.46;
  const n=a.p*.12;a.p-=n;loot(to,n,7);emit('magnet',to);
  if(a.human)notice(a,'MAGNET!  •  −12% POWER');return false
 }
 for(const t of targets)if(onField(t)&&crossesLeg(t,x,z,dx,dz,a.rad+.73)){
  smash(t,a);a.hitCount++;if(!onField(a))return false
 }
 const mult=returning?.5:1;
 for(const b of units){
  if(b===a||!onField(b)||b.safe>0||b.dash>0||a.hits.has(b))continue;
  if(!crossesLeg(b,x,z,dx,dz,a.rad+.64*size(b)+.13))continue;
  a.hits.add(b);a.hitCount++;
  hurt(b,a,a.damage*mult,d?dx/d:-a.ax,d?dz/d:-a.az,mult)
 }
 return true
}
function fly(a,distance){
 while(a.next<a.path.length){
  const q=a.path[a.next],prev=a.path[a.next-1];
  const end=distance>=q.d-1e-8;
  const f=clamp((distance-prev.d)/(q.d-prev.d||1));
  const dest=end?q:{x:mix(prev.x,q.x,f),z:mix(prev.z,q.z,f)};
  if(!clearLeg(dest,a.rope[0],a.rad))a.rope.unshift({x:a.bx,z:a.bz});
  if(!strikeLeg(a,dest,false))return;
  if(!end)break;
  a.next++;
  if(q.bounce){

   if(a.lastBounce===undefined||elapsed-a.lastBounce>.055){
    emit('bounce',{x:q.x-q.nx*a.rad,z:q.z-q.nz*a.rad},{mine:a.id});
    a.lastBounce=elapsed
   }
  }
 }
 if(a.next>=a.path.length){
  setStage(a,'hold',exposure(a)*(a.hitCount?.64:1));
  emit('land',{x:a.bx,z:a.bz},{r:a.rad,mine:a.id})
 }
}
// Record bends around cover. Pull straight towards the moving player whenever possible.
// Preserve a collision-free polyline when a moving knight slips behind cover.
// Most casts stay straight. If two consecutive anchor samples cut a corner,
// add a point just outside the obstacle instead of pulling through the trunk.
function joinLeg(path,q,r){
 const p=path[path.length-1],d=dist(p,q);
 if(d<.00002)return;
 if(!clearLeg(p,q,r)){
  const nx=(p.z-q.z)/d,nz=(q.x-p.x)/d;
  for(let offset=.045;offset<12;offset*=1.38){
   for(const sign of [-1,1]){
    const via={x:(p.x+q.x)*.5+sign*offset*nx,z:(p.z+q.z)*.5+sign*offset*nz};
    if(hasSpace(via,r)&&clearLeg(p,via,r)&&clearLeg(via,q,r)){
     path.push(via,q);return
    }
   }
  }
  // If a gap is too narrow for this flail, stop at the last safe contact.
  return
 }
 path.push(q)
}
function updateRope(a){
 const q=anchor(a,a.rad,reach(a)+2);
 if(!q)return;
 const from={x:a.bx,z:a.bz},path=a.rope;
 if(clearLeg(from,q,a.rad)){a.rope=[q];return}
 while(path.length>1&&clearLeg(path[path.length-2],q,a.rad))path.pop();
 joinLeg(path,q,a.rad);
 for(let i=path.length-2;i>0;i--)if(clearLeg(from,path[i],a.rad)){path.splice(0,i);break}
}
function reel(a,f){
 const route=a.rope;
 let p={x:a.bx,z:a.bz},length=0;
 for(const q of route){length+=dist(p,q);p=q}
 let travel=length*clamp((f-a.returned)/(1-a.returned||1));a.returned=f;
 while(route.length){
  const q=route[0],d=hypot(a.bx-q.x,a.bz-q.z);
  const end=d<=travel+.00001;
  const to=end?q:{x:mix(a.bx,q.x,travel/d),z:mix(a.bz,q.z,travel/d)};
  if(!strikeLeg(a,to,true))return;
  if(!end||route.length===1)break;
  travel=max(0,travel-d);route.shift()
 }
}
function weapon(a,dt){
 if(a.stage==='ready')return;
 a.time-=dt;
 if(a.stage==='wind'&&a.time<=0){
  a.path=shotPath(a,a.ax,a.az);
  if(!a.path.length){a.stage='ready';a.wait=.12;return}
  a.next=1;a.rope=[a.path[0]];
  a.bx=a.path[0].x;a.bz=a.path[0].z;a.hits=new Set();a.hitCount=0;
  a.length=a.path[a.path.length-1].d;a.rad=a.path.rad;a.damage=impact(a);a.swing=.23;a.lastBounce=undefined;
  setStage(a,'out',.234+.11*min(3,factor(a)));emit('throw',a,{mine:a.id});
  if(a.human)a.stats.shots++
 }
 if(a.stage==='out'){
  const t=clamp(1-a.time/a.full);
  fly(a,(1-(1-t)**1.48)*a.length)
 }
 if(!onField(a)||a.stage==='wind')return;
 updateRope(a);
 if(a.stage==='hold'&&a.time<=0){
  a.returned=0;a.hits.clear();setStage(a,'back',recallTime(a))
 }else if(a.stage==='back'){
  reel(a,clamp(1-a.time/a.full)**1.46);
  if(!onField(a))return;
  if(a.time<=0){a.stage='ready';a.wait=a.human?.038:rand(.57,1.32);if(a.human)emit('ready',a,{mine:a.id,private:true})}
 }
}
function brain(a,dt){
 a.think-=dt;
 if(a.think<=0){
  a.think=rand(.13,.33);let best=-Infinity;a.goal=null;
  function consider(o,value,penalty=1){let s=value-dist(a,o)*penalty+rand(-1.15,1.15);if(s>best){best=s;a.goal=o}}
  // Healthy heavy knights favour the open court. Small knights forage near cover.
  const inward=clamp((a.p-195)/360,-.25,.52)*(a.hp<health(a)*.45?.25:1);
  const d0=hypot(a.x,a.z);
  for(const o of targets)if(onField(o)){
   if(abs(a.x-o.x)>17||abs(a.z-o.z)>17)continue;
   const advance=clamp(d0-hypot(o.x,o.z),-6,6);
   consider(o,[0,.61,.1,1.4,3][o.kind]+inward*advance)
  }
  if(!a.goal)for(const o of targets)if(onField(o))consider(o,0);
  if(a.hp<health(a)*.78)for(const h of hearts)if(dist(h,a)<8)consider(h,9);
  for(let d of drops)if(d.v>1.2)consider(d,min(d.v*.39,6),1.38);
  for(let b of units)if(b!==a&&onField(b)&&!b.safe&&dist(a,b)<13){
   // Prefer unclaimed fights. New spawns get room to rearm unless they hit a rival.
   if(b.peace>0||units.some(u=>u!==a&&u.goal===b&&onField(u))||a.peace>0)continue;
   if(b.p<a.p*.34&&dist(a,b)>3.5)continue;
   let danger=b.hp/health(b),weak=b.stage==='hold'||b.stage==='back';
   let value=1.22+4.95*a.bold+2*(1-danger)+(weak?3:0)-max(0,factor(b)-factor(a))*6;
   consider(b,value,b.human&&elapsed-b.joined<22?1.8:1)
  }
  for(let b of units)if(b!==a&&onField(b)&&b.stage==='wind'&&dist(a,b)<reach(b)+.9){
   let rx=a.x-b.x,rz=a.z-b.z;
   if(abs(rx*b.az-rz*b.ax)<radius(b)+.9&&rx*b.ax+rz*b.az>0&&rand()<a.skill*.47)dash(a,-b.az,b.ax)
  }
 }
 let o=a.goal;if(!o||o.dead>0){a.think=0;return}
 let d=dist(o,a)||.001,x=(o.x-a.x)/d,z=(o.z-a.z)/d;
 let enemy=o.id!==undefined,retreat=enemy&&(a.hp<36||a.stage==='hold'||a.stage==='back');
 let bias=sin(elapsed*2.32+a.id)*.41;
 a.dx=x*(retreat?-1:1)-z*bias;a.dz=z*(retreat?-1:1)+x*bias;
 if(!enemy&&!o.heart&&o.v===undefined&&a.p>300&&hypot(a.x,a.z)>CORE*.78){
  const drift=.23*clamp((a.p-300)/280)/hypot(a.x,a.z);
  a.dx-=a.x*drift;a.dz-=a.z*drift
 }
 if(d<reach(a)-.19&&!o.heart&&o.v===undefined&&a.stage==='ready'){
  let error=rand(-1,1)*(.235-.2*a.skill),lead=enemy?.35*a.skill:0;
  let ax=x-z*error+(o.vx||0)*lead/d,az=z+x*error+(o.vz||0)*lead/d;
  let len=hypot(ax,az)||1;a.aimX=ax/len;a.aimZ=az/len;
  let risk=a.p>=110&&pillars.some(p=>{let u=p.x-a.x,v=p.z-a.z;return abs(u*a.aimZ-v*a.aimX)<2.6&&u*a.aimX+v*a.aimZ>0&&dist(a,p)<reach(a)+2});
  if(risk&&a.skill>.52){a.dx=-z;a.dz=x;a.goal=null}
  else throwBall(a)
 }
 if(d<2.86&&enemy&&a.stage==='wind'){a.dx=-x;a.dz=-z}
}
function contain(o,r=R){
 let d=hypot(o.x,o.z);if(d>r){o.x*=r/d;o.z*=r/d}
}
// Only a rival KO interrupts the extra decay. Respawning, collecting coins
// and hitting neutral targets do not refresh the clock. No KO penalty in solo.
function drySpell(a,currentElapsed=elapsed){
 return clamp((currentElapsed-a.lastKO-40)/45)
}
function decay(a,dt){
 const natural=max(0,a.p-175)*(.0028+.00046*clamp((a.p-600)/850));
 const idle=max(0,a.p-360)*.0035*drySpell(a);
 a.p-=(natural+idle)*dt;
 a.hp=min(a.hp,health(a))
}
// The same movement and wall collision are used for client visual prediction.
function moveKnight(a,dt){
  let speed=walkSpeed(a)*(a.stun?0:a.stage==='hold'?.74:1),l=max(1,hypot(a.dx,a.dz));
  a.vx=mix(a.vx,a.dx*speed/l,dt*16);a.vz=mix(a.vz,a.dz*speed/l,dt*16);
  a.x+=((a.dash?a.rx*21:a.vx)+a.kx)*dt;a.z+=((a.dash?a.rz*21:a.vz)+a.kz)*dt;
  a.walk+=dt*hypot(a.vx,a.vz)*2.73;a.kx*=exp(-dt*9);a.kz*=exp(-dt*9);
  fitSolid(a,.31,0);
}
function predictMove(a,dx,dz,dt){
 a.dx=dx;a.dz=dz;a.stun=max(0,a.stun-dt);a.dash=max(0,a.dash-dt);
 moveKnight(a,dt);
}
function tick(dt){
 if(roundOver)return;
 elapsed+=dt;remaining-=dt;
 if(remaining<=0){remaining=0;roundOver=true;return}
 for(let a of units){
  if(a.dead>0){a.input.dash=a.input.gift=false;a.dead-=dt;if(a.dead<=0){spawn(a);if(a.human)notice(a,'BACK IN THE ARENA')}continue}
  for(let k of ['stun','dashCD','dash','hurt','safe','giftCD','wait','mag','swing','streak','peace'])a[k]=max(0,a[k]-dt);
  if(a.human){
   const input=a.input;
   a.ack=input.seq??a.ack;
   a.dx=input.dx;a.dz=input.dz;
   a.aimX=input.x;a.aimZ=input.z;
   if(input.dash)dash(a,a.dx,a.dz);
   if(input.gift)share(a);
   if(input.attack)throwBall(a);
   input.dash=input.gift=false;
  }else brain(a,dt);
  a.quiet+=dt;if(a.quiet>4)a.hp+=15*dt;
  decay(a,dt);
  moveKnight(a,dt);weapon(a,dt)
 }
 for(let o of targets){
  if(o.dead>0){o.dead-=dt;if(o.dead<=0)placeTarget(o,false);continue}
  if(o.kind===3){o.change-=dt;if(o.change<0){o.change=rand(.7,3.4);o.dir=rand(0,TAU)}
    o.x+=sin(o.dir)*dt*.735;o.z+=cos(o.dir)*dt*.735;fitSolid(o,.35,2)}
 }
 // Keep bodies separate during close combat. A dash can pass through.
 for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++){
   let a=units[i],b=units[j];
   if(!onField(a)||!onField(b)||a.dash||b.dash)continue;
   const squared=dist2(a,b);if(squared<=0||squared>7.84)continue;
   const d=sqrt(squared);
   const spacing=.824*(size(a)+size(b));if(d>spacing)continue;
   let f=(spacing-d)*.34/d,x=(b.x-a.x)*f,z=(b.z-a.z)*f;
   a.x-=x;a.z-=z;b.x+=x;b.z+=z;fitSolid(a,.31,0);fitSolid(b,.31,0)
 }
 for(let i=drops.length-1;i>=0;i--){
  let d=drops[i];d.t+=dt;d.x+=d.vx*dt;d.z+=d.vz*dt;d.vx*=exp(-4*dt);d.vz*=exp(-4*dt);if(d.ko&&d.t<1.8)fitSolid(d,.35);else contain(d);
  let near=null,r2=2.69*2.69;
  if(d.t>(d.ko?.68:.22))for(const a of units){
   if(!onField(a)||(a===d.owner&&d.t<=3))continue;
   const squared=dist2(a,d);
   if(squared<r2){r2=squared;near=a}
  }
  if(near){
   let f=min(1,dt*11);d.x=mix(d.x,near.x,f);d.z=mix(d.z,near.z,f);
   if(r2<.64){
    // Loose bounties taper for giants. Direct duel rewards and gifts stay intact.
    const value=d.ko?d.v/(1+.00042*max(0,near.p-600)):d.v;
    earn(near,value);if(near.human)emit('coin',d,{mine:near.id,private:true});d.t=100}
  }
  if(d.t>18)drops.splice(i,1)
 }
 updateHearts(dt);
}

return {reset,assign,tick,radius,weight,health,impact,reach,size,factor,tier,titles,recallTime,onField,shotPath,drySpell,predictMove,CORE,MAX_RADIUS,
 get units(){return units},get targets(){return targets},get drops(){return drops},get hearts(){return hearts},get remaining(){return remaining},
 get elapsed(){return elapsed},get roundOver(){return roundOver},
 drainEvents(){const out=events;events=[];return out}};
}
if(typeof module!=='undefined')module.exports=createSimulation;
