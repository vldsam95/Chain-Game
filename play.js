"use strict";
const physics=createSimulation();
const {radius,weight,health,impact,reach,size,factor,tier,titles,recallTime,onField,shotPath,predictMove,CORE,MAX_RADIUS}=physics;
let units=[],targets=[],drops=[],hearts=[],events=[],hero,stats,remaining=0,elapsed=0;
const drySpell=a=>physics.drySpell(a,elapsed);
const $=s=>document.getElementById(s),hud=$('hud'),ctx=hud.getContext('2d');
let W,H,dpr,small,aspect,state='menu',skin=0,clock=0,pausedFrom,muted=false,ac;
let px,zz,centerX,centerZ,scaleUI,qualityMode='auto',quality=1,qualityTime=0,qualityFrames=0,fpsDisplay=0;
try{if(localStorage.getItem('chain-graphics')==='low'){qualityMode='low';quality=.55}}catch{}
const fog=new T.FogExp2(0x9ad8ff,.058);
function resize(){
 W=innerWidth;H=innerHeight;aspect=W/H;small=aspect<=1;
 dpr=min(devicePixelRatio,1.5,2100/W)*quality;
 renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);
 hud.width=W*min(devicePixelRatio,2);hud.height=H*min(devicePixelRatio,2);
 ctx.setTransform(hud.width/W,0,0,hud.height/H,0,0);
 scaleUI=clamp(min(W/1180,H/725),.69,1.32)
}
window.onresize=resize;resize();
function menuScene(){
 scene.fog=fog;field.visible=false;lobby.visible=true;backdrop.visible=true;
 portrait(clock,aspect,small);renderer.render(scene,lens)
}
dress(0);
// Short synthesized cues. Sound starts only after a gesture.
function unlock(){
 if(!muted&&window.AudioContext){ac=ac||new AudioContext();if(ac.state==='suspended')ac.resume()}
}
function note(f,end,duration,level=.045,wave='sine',wait=0){
 if(!ac||muted)return;
 let t=ac.currentTime+wait,o=ac.createOscillator(),v=ac.createGain();
 o.type=wave;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+duration);
 v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(level,t+.007);v.gain.exponentialRampToValueAtTime(.0001,t+duration);
 o.connect(v);v.connect(ac.destination);o.start(t);o.stop(t+duration+.01)
}
function chime(f=460){note(f,f,.19);note(f*1.5,f*1.5,.27,.029,'sine',.078)}
function crunch(power){
 note(173,33,.24,.115*power,'triangle');note(718,68,.115,.031*power,'sawtooth');note(91,36,.29,.093*power)
}
let shake=0,flash=0,popups=[],specks=[],toast='',toastTime=0,hoops=[],prevCoin=0,lastSmash=-1;
const fx=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),780);
const jewels=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshStandardMaterial({roughness:.47,emissive:0x563327}),1400);
const bounty=new T.InstancedMesh(makeBounty(),lit,512);
const glows=new T.InstancedMesh(geo('plane',()=>new T.PlaneGeometry()),new T.MeshBasicMaterial({map:shadeTex,color:0xffd12e,transparent:true,opacity:.71,depthWrite:false,blending:T.AdditiveBlending}),512);
const medallion=makeHeart();
const heartModels=Array.from({length:3},()=>{
 const g=group(field),heart=stamp(g,medallion,0,1,0,.91);
 tor(g,plain(0xff3c72,.82),0,.066,0,.81,.059,32);
 tor(g,plain(0xfff4f8,.87),0,.071,0,.71,.024,32);
 shadow(g,0,0,1.04);return {g,heart}
});
const contactRing=plain(0xffce50,.54),friendlyRing=plain(0xfaffef,.62);
for(let o of [fx,jewels,bounty,glows]){field.add(o);o.frustumCulled=false;o.count=0}
function shower(e,n,color,s=1){
 n=Math.min(780-specks.length,Math.ceil(n*(qualityMode==='low'?.4:quality<.7?.65:1)));
 for(let j=0;j<n;j++){
  let a=Math.random()*TAU,v=(1+Math.random()*6)*s;
  specks.push({x:e.x,z:e.z,y:.64,vx:cos(a)*v,vz:sin(a)*v,vy:Math.random()*7*s+1,t:0,r:(.065+Math.random()*.187)*s,c:Math.random()<.31?0xfff7c6:color})
 }
}
function effects(){
 for(let event of events){
  if(event.private&&event.mine!==hero.id)continue;
  const e={...event,mine:event.mine===hero.id,victim:event.victim===hero.id};
  if(e.type==='notice'){toast=e.text;toastTime=1.74;continue}
  if(dist(e,hero)>24)continue;
  let close=e.mine||e.victim;
  switch(e.type){
   case 'text':popups.push({...e,color:e.victim?'#ff8079':e.color,t:0});break;
   case 'smash':
    shower(e,16,[0xe77727,0xb76026,0xff4613,0xffac18,0xf0adff][e.kind],e.kind===2?1.49:1);
    if(e.kind===2)hoops.push({...e,t:0,c:'#ffbd29',r:3.42});
    if(e.mine&&clock-lastSmash>.052){lastSmash=clock;crunch(.55);shake=max(shake,.072);if(e.kind===2)shake=.21;note(500+min(12,hero.combo)*85,760+min(12,hero.combo)*80,.16,.043,'triangle')}
    break;
   case 'hit':
    shower(e,27,0xff6241);hoops.push({...e,t:0,c:'#fff4cc',r:1.88});
    if(close){shake=.235;crunch(1.44);if(e.victim)flash=.4}
    break;
   case 'ko':shower(e,52,0xffcf43,1.32);hoops.push({...e,t:0,c:'#fff1b1',r:3.45});if(dist(e,hero)<10)note(344,48,.48,.058,'triangle');break;
   case 'magnet':shower(e,31,0x75feff);note(595,69,.32,.029,'square');break;
   case 'bounce':
    shower(e,10,0xffba27,.76);hoops.push({...e,t:0,c:'#fff886',r:.89});
    if(e.mine){shake=max(shake,.083);note(940,420,.128,.048,'triangle');note(1550,1120,.135,.023,'sine',.02)}
    break;
   case 'land':hoops.push({...e,t:0,c:'#fff1c2',r:e.r*1.86});if(e.mine){crunch(.5);shake=max(shake,.068)}break;
   case 'throw':if(e.mine){note(620,66,.214,.055,'triangle');note(1460,389,.097,.014,'square')}break;
   case 'dash':shower(e,13,0xc7ffff,.72);if(dist(hero,e)<1)note(255,574,.146,.033,'triangle');break;
   case 'heal':
    shower(e,32,0x48ffac,.86);hoops.push({...e,t:0,c:'#82ffbd',r:2.07});
    if(e.mine){chime(660);note(990,1320,.27,.047,'sine',.132)}break;
   case 'gift':chime(570);break;
   case 'coin':if(clock-prevCoin>.083){prevCoin=clock;note(1030,1590,.112,.022)}break;
   case 'ready':note(682,779,.096,.018);break;
   case 'level':shower(e,46,0xffdc2e);[392,494,588,784].forEach((n,i)=>note(n,n,.35,.068,'triangle',i*.08));break
  }
 }
 events=[]
}
function particles(dt){
 let i=0;
 for(let s of specks){
  s.t+=dt;s.x+=s.vx*dt;s.z+=s.vz*dt;s.vy-=22*dt;s.y+=s.vy*dt;
  if(i>=780||s.y<0||s.t>.58)continue;
  dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(s.x+s.t*6,s.t*9,s.z);dummy.scale.setScalar(s.r*(1-s.t/.61));
  dummy.updateMatrix();fx.setMatrixAt(i,dummy.matrix);fx.setColorAt(i++,new T.Color(s.c))
 }
 specks=specks.filter(s=>s.y>0&&s.t<.58);
 fx.count=i;fx.instanceMatrix.needsUpdate=true;if(fx.instanceColor)fx.instanceColor.needsUpdate=true;
 i=0;let j=0;
 for(const [n,{g,heart}] of heartModels.entries()){
  const h=hearts[n];g.visible=!!h&&inView(h,2);
  if(!g.visible)continue;
  g.position.set(h.x,0,h.z);
  heart.position.y=1.04+.128*sin(clock*3.4+n);
  heart.rotation.set(-pitch,.31*sin(clock*2+n),0);
  heart.scale.setScalar(.9+.063*max(0,sin(clock*5))**4)
 }
 for(let d of drops){
  if(!inView(d,1))continue;
  if(d.ko&&j<512){
   const size=(.412+.021*min(6,sqrt(d.v)))*clamp(18-d.t);
   const y=.76+.102*sin(d.t*4+d.x)+1.6*sin(PI*clamp(d.t/.61));
   dummy.scale.setScalar(size);dummy.rotation.set(-pitch,.92*sin(d.t*3.4+d.z),.13*sin(4*d.t));
   dummy.position.set(d.x,y,d.z);dummy.updateMatrix();bounty.setMatrixAt(j,dummy.matrix);
   dummy.rotation.set(-PI/2,0,0);dummy.position.y=.076;dummy.scale.setScalar(size*4.26);
   dummy.updateMatrix();glows.setMatrixAt(j++,dummy.matrix);continue
  }
  if(i>=1400)continue;
  let k=(.127+.057*sqrt(d.v))*clamp(18-d.t);
  dummy.scale.set(k,k*1.54,k);dummy.rotation.set(.21,clock*3+d.x,0);dummy.position.set(d.x,.42+.105*sin(d.t*5)+max(0,1-d.t*2)*.98,d.z);
  dummy.updateMatrix();jewels.setMatrixAt(i,dummy.matrix);jewels.setColorAt(i++,new T.Color(d.gift?0x42ffff:0xffe429))
 }
 glows.count=bounty.count=j;glows.instanceMatrix.needsUpdate=bounty.instanceMatrix.needsUpdate=true;
 jewels.count=i;jewels.instanceMatrix.needsUpdate=true;if(jewels.instanceColor)jewels.instanceColor.needsUpdate=true;
}
let stageObjects=group(field),knights=[],actors=[];
function disposeKnight(k){
 k.o.traverse(o=>{if(o.isMesh)o.geometry.dispose()});k.chain.dispose();k.ring.material.dispose();k.fade.dispose();stageObjects.remove(k.p);
}
function addKnight(a){
 let k=buildKnight(a.skin),p=group(stageObjects);p.add(k.o);k.p=p;k.sh=shadow(p,0,0,1.18);
 k.skin=a.skin;k.human=a.human;
 k.ball=stamp(p,flails[a.skin],0,0,0);k.ballShade=shadow(p,0,0,1);
 k.fade=painted.clone();k.fade.transparent=true;k.fade.depthWrite=false;
 k.area=tor(p,a===hero?friendlyRing:contactRing,0,.066,0,1,.016,56);
 k.chain=makeChain(p);k.ring=tor(p,plain(a===hero?0xefffff:0xf84648,.94),0,.055,0,.956,.059,40);
 knights[a.id]=k;
}
function assemble(){
 for(let k of knights)if(k)disposeKnight(k);
 stageObjects.clear();knights=[];actors=[];popups=[];specks=[];hoops=[];shake=flash=toastTime=0;
 for(let a of units)addKnight(a);
 for(let t of targets){
  let p=group(stageObjects,t.x,0,t.z);
  let model=stamp(p,objects[t.kind],0,0,0,1,t.ang),shade=shadow(p,0,0,1.11);actors.push({p,model,shade})
 }
}
const pitch=.878, sy=sin(pitch),cy=cos(pitch);
function inView(o,pad=2){return abs(o.x-centerX)<W/(2*px)+pad&&abs(o.z-centerZ)<H/(2*zz)+pad}
// Render the same bends that guide recall, keeping the mesh count fixed.
function bentChain(k,a,hand,sc){
 const points=[hand];
 for(let i=a.rope.length-2;i>=0;i--){
  const q=a.rope[i];
  points.push(new T.Vector3(q.x-a.x,.51+a.rad*.5,q.z-a.z))
 }
 points.push(k.ball.position);
 const ls=[0];
 for(let j=1;j<points.length;j++)ls.push(ls[j-1]+points[j-1].distanceTo(points[j]));
 const total=ls[ls.length-1],n=clamp(Math.ceil(total/(.16*sc)),2,56);
 const axis=new T.Vector3(1,0,0),dir=new T.Vector3();
 let segment=1;
 for(let i=0;i<n;i++){
  const offset=total*(i+.5)/n;
  while(segment<ls.length-1&&ls[segment]<offset)segment++;
  const v=points[segment-1],w=points[segment];
  dummy.position.lerpVectors(v,w,(offset-ls[segment-1])/(ls[segment]-ls[segment-1]||1));
  dummy.quaternion.setFromUnitVectors(axis,dir.subVectors(w,v).normalize());
  dummy.rotateX(i%2?1.33:.07);
  dummy.scale.set(max(sc,total/n/.164),sc,sc);
  dummy.updateMatrix();k.chain.setMatrixAt(i,dummy.matrix)
 }
 k.chain.count=n;k.chain.instanceMatrix.needsUpdate=true
}
function displayKnight(a,k,dt){
 k.p.visible=onField(a)&&(inView(a,2+2.7*radius(a))||((a.stage==="out"||a.stage==="back"||a.stage==="hold")&&inView({x:a.bx,z:a.bz},a.rad*2+1)));
 if(!k.p.visible)return;
 let h=size(a),r=(a.stage==='ready'||a.stage==='wind')?radius(a):a.rad,moving=clamp(hypot(a.vx,a.vz)/4),walk=sin(a.walk)*moving;
 let busy=a.stage!=='ready'&&a.stage!=='wind',ready=a.stage==='ready';
 let angle=ready?(a===hero?atan2(a.aimX,a.aimZ):atan2(a.dx,a.dz)):atan2(a.ax,a.az);
 let delta=angle-k.o.rotation.y;k.o.rotation.y+=atan2(sin(delta),cos(delta))*min(1,dt*22);
 k.p.position.set(a.x,0,a.z);k.o.scale.setScalar(h);k.body.position.y=abs(walk)*.136+sin(clock*3+a.id)*.033;
 k.o.rotation.x=(a.hurt?.24:0)+(a.dash?.41:0);k.o.rotation.z=a.hurt?sin(clock*61)*.19:0;
 k.head.rotation.x=-.125+.052*sin(clock*3+a.id);k.cape.rotation.x=moving*.44;
 k.boots[0].rotation.x=walk*.74;k.boots[1].rotation.x=-walk*.74;
 k.arms[1].rotation.z=busy?.25:.72;k.arms[1].rotation.x=busy?-1.45:a.stage==='wind'?.75:-.42;
 k.arms[0].rotation.z=-.25;k.arms[0].rotation.x=-walk*.66;
 k.ring.scale.setScalar(.8*h+.14);k.ring.material.color.set(a.safe?0x80fcff:a===hero?0xffffe0:0xe63548);
 let phi=k.o.rotation.y,dir=phi+(busy?.46:1.45);
 let hand=new T.Vector3(sin(dir)*h*.97,.82*h,cos(dir)*h*.97);
 let bx,bz,by;
 if(busy){
  bx=a.bx-a.x;bz=a.bz-a.z;by=r+.088+(a.stage==='out'?.66*sin(PI*a.time/a.full):a.stage==='back'?.44*sin(PI*a.time/a.full):0)
 }else{
  let f=phi+(ready?1.49+sin(4*clock+a.id)*.23:2.23);
  bx=sin(f)*(1.18+r*1.09);bz=cos(f)*(1.18+r*1.09);by=r+.195+sin(clock*5)*.096+(a.stage==='wind'?.34:0)
 }
 // Fade a heavy weapon when its projected silhouette would obscure a fighter.
 const hides=r>1.28&&units.some(b=>onField(b)&&
  hypot(a.x+bx-b.x,(a.z+bz-b.z)*sy-(by-size(b)*1.26)*cy)<r*.99+.55*size(b));
 k.fade.opacity=mix(k.fade.opacity,hides?.34:1,1-exp(-dt*(hides?29:11)));
 k.ball.children[0].material=k.fade.opacity<.985?k.fade:painted;
 k.area.visible=busy&&r>1.28&&a.stage!=='hold';
 if(k.area.visible){k.area.position.set(bx,.066,bz);k.area.scale.setScalar(r)}
 k.sh.visible=k.ballShade.visible=qualityMode!=='low'&&quality>.5;
 k.sh.scale.set(2.85*h,2.13*h,1);
 k.ball.position.set(bx,by,bz);k.ball.scale.setScalar(r);k.ball.rotation.y+=dt*(busy?6.4:1.85);k.ball.rotation.x+=dt*(busy?6:.41);
 k.ballShade.position.set(bx,.039,bz);k.ballShade.scale.set(r*3,r*2.07,1);
 if(busy&&a.rope.length>1)bentChain(k,a,hand,1+.72*factor(a));
 else chain(k.chain,hand,k.ball.position,busy?.123:.269,1+.72*factor(a))
}
function arenaScene(dt){
 field.visible=true;lobby.visible=false;backdrop.visible=qualityMode!=='low'&&quality>=.65;scene.fog=null;
 shake*=exp(-12*dt);flash=max(0,flash-dt);toastTime=max(0,toastTime-dt);
 let height=(small?max(21,18/aspect):18.6)+min(3,factor(hero))*3.65+1.68*weight(hero);
 px=H/height;zz=px*sy;centerX=hero.x+shake*sin(clock*125);centerZ=hero.z+shake*cos(clock*117);
 let w=W/px;
 Object.assign(cam,{left:-w/2,right:w/2,top:height/2,bottom:-height/2,near:.1,far:130});cam.updateProjectionMatrix();
 cam.position.set(centerX,55*sy,centerZ+55*cy);cam.lookAt(centerX,0,centerZ);
 for(let i=0;i<targets.length;i++){
  let t=targets[i],{p,model,shade}=actors[i];p.visible=onField(t)&&inView(t);shade.visible=qualityMode!=='low'&&quality>.5;
  if(p.visible){p.position.set(t.x,0,t.z);
   if(t.kind===3){let j=sin(elapsed*4+t.phase);model.position.y=abs(j)*.28;model.scale.set(1+.084*j,1-.16*j,1);model.rotation.y=.65*sin(elapsed*.95+t.phase)}
  }
 }
 for(let s of scenery){
   let behind=units.some(a=>a.dead<=0&&abs(a.x-s.x)<s.r*1.09&&s.z-a.z>0&&s.z-a.z<s.r*1.92);
   s.copy.scale.y=mix(s.copy.scale.y,s.copy.scale.x*(behind?.18:1),min(1,dt*17))
  }
  for(let a of units){
  let k=knights[a.id];
  if(!k||k.skin!==a.skin||k.human!==a.human){if(k)disposeKnight(k);addKnight(a);k=knights[a.id]}
  displayKnight(a,k,dt);
 }
 for(let p of pillars)p.orb.material.opacity=.67+sin(elapsed*4)*.22;
 particles(dt);renderer.render(scene,cam);
 drawHUD(dt)
}
const sx=x=>W/2+(x-centerX)*px,sz=(z,h=0)=>H/2+(z-centerZ)*zz-h*px*cy;
const gold='#ffda51',cyan='#7bf7ff',red='#ff7169',panel='#081a35e8';
function text(t,x,y,size,color='#fff',align='center',stroke=0,font='arena',width){
 ctx.font=size+'px '+font+',Arial';ctx.textAlign=align;ctx.textBaseline='middle';ctx.lineJoin='round';
 if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle='#061732e6';if(width)ctx.strokeText(t,x,y,width);else ctx.strokeText(t,x,y)}
 ctx.fillStyle=color;if(width)ctx.fillText(t,x,y,width);else ctx.fillText(t,x,y)
}
function rectangle(x,y,w,h,r,c,border){
 ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
 if(border){ctx.strokeStyle=border;ctx.lineWidth=1.3;ctx.stroke()}
}
function circle(x,y,r,c,w=0,s=1){
 ctx.beginPath();ctx.ellipse(x,y,r,r*s,0,0,TAU);if(w){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}else{ctx.fillStyle=c;ctx.fill()}
}
function line(x,y,u,v,c,w){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}
function drawAim(a){
 const me=a===hero;
 if(a.stage!=='wind'&&(!me||a.stage!=='ready'))return;
 const path=shotPath(a,a.stage==='wind'?a.ax:a.aimX,a.stage==='wind'?a.az:a.aimZ);
 if(!path.length)return;
 const rad=path.rad,c=me?'#fff':'#ff3d34';
 ctx.save();ctx.lineCap='round';
 let dot=1.33,bounced=false;
 for(let i=1;i<path.length;i++){
  const p=path[i-1],q=path[i],u=sx(q.x),v=sz(q.z);
  if(!me){
   line(sx(p.x),sz(p.z),u,v,'#ff252546',px*rad*1.74);
   line(sx(p.x),sz(p.z),u,v,c,2.38)
  }else{
   for(;dot<q.d;dot+=.52){
    const f=(dot-p.d)/(q.d-p.d||1),x=sx(mix(p.x,q.x,f)),y=sz(mix(p.z,q.z,f));
    circle(x,y,px*.087,'#162d4866');circle(x,y,px*.063,bounced?gold:c)
   }
  }
  if(q.bounce){
   bounced=true;
   circle(u,v,px*.165,'#182544bd');circle(u,v,px*.116,me?gold:c);
   if(me)dot=q.d+.37
  }else{
   circle(u,v,px*rad,'#09163174',4,sy);circle(u,v,px*rad,bounced&&me?gold:c,2.24,sy)
  }
 }
 ctx.restore()
}
function board(){
 let s=scaleUI,w=W/s,h=H/s,tiny=W<710||H<490,ranked=[...units].sort((a,b)=>b.p-a.p),n=ranked.indexOf(hero)+1;
 ctx.save();ctx.scale(s,s);
 const card=(x,y,w,h)=>rectangle(x,y,w,h,14,panel,'#b7dfff66');
 let tr=tier(hero.p),p=hero.p;
 card(17,17,small?184:233,89);
 const fading=p>360&&drySpell(hero)>0&&onField(hero);
 const endX=small?188:235;
 text(titles[tr].toUpperCase(),32,38,small?18:21,cyan,'left');
 text(Math.floor(p)+' PWR',endX-(fading?15:0),38,small?20:23,gold,'right');
 if(fading){
  const x=endX-5;
  line(x,32,x,43,gold,2.2);line(x-4.5,39,x,44,gold,2.2);line(x+4.5,39,x,44,gold,2.2)
 }
 rectangle(31,57,small?156:204,13,6,'#061125');rectangle(31,57,max(.01,(small?156:204)*clamp(hero.hp/health(hero))),13,6,'#4ce899');
 text(Math.ceil(hero.hp)+' / '+Math.ceil(health(hero))+' HP',32,87,16,'#eff8ff','left');
 text(units.length>1?'#'+n+' / '+units.length:'SOLO',small?188:235,87,17,gold,'right');
 let when=Number.isFinite(remaining)?[Math.floor(remaining/60),Math.floor(remaining%60)].map(x=>('0'+x).slice(-2)).join(':'):'FREE PLAY';
 if(small){text(when,28,133,26,'white','left',4)}else{
  card(w/2-59,16,118,45);text(when,w/2,38,28,remaining<30?red:'#fff')
 }
 const count=units.filter(a=>a.human).length;
 text(count+' PLAYERS  •  '+(units.length-count)+' BOTS'+(pingMs===null?'':'  •  '+Math.round(pingMs)+' MS')+(fpsDisplay?'  •  '+Math.round(fpsDisplay)+' FPS':''),w/2,small?117:77,17,cyan,'center',3);
 if(remaining<=300)text('ARENA RESETS IN '+when,w/2,small?151:128,small?15:19,gold,'center',3);
 if(!tiny&&units.length>1){
  let x=w-199,y=89;
  card(x,y,178,278);text('TOP 10',x+14,y+21,21,gold,'left');text('POWER',x+163,y+21,16,'#a9c8e3','right');
  ranked.slice(0,10).forEach((a,j)=>{
   let py=y+48+j*23;if(a===hero)rectangle(x+6,py-11,166,22,5,'#2072b4');
   text(j+1,x+16,py,16,j<3?gold:'#9eb6d3');
   text(a.name,x+33,py,18,a===hero?cyan:a.human?'#fff':'#c4cfe0','left',0,'arena',100);text(Math.floor(a.p),x+162,py,18,'#fff','right')
  })
 }else if(units.length>1)text('1. '+ranked[0].name+'  '+Math.floor(ranked[0].p),w-20,92,20,gold,'right',4);
 if(!tiny){
  let x=88,y=h-95;
  circle(x,y,65,'#0a213ecd');circle(x,y,65,'#d9f8ffc9',2);
  circle(x,y,59*CORE/R,'#ffcf4722');circle(x,y,59*CORE/R,'#ffe17abf',1.1);
  for(let a of pillars)circle(x+a.x*(59/R),y+a.z*(59/R),3,cyan,1);
  for(const h of hearts){
   const u=x+h.x*(59/R),v=y+h.z*(59/R);
   circle(u,v,5.7,'#791738');circle(u,v,4.9,'#ff386a');
   line(u-3,v,u+3,v,'#fff',1.8);line(u,v-3,u,v+3,'#fff',1.8)
  }
  for(let a of [...units].reverse())if(onField(a)){let u=x+a.x*(59/R),v=y+a.z*(59/R);circle(u,v,a===hero?5:3.2,a===hero?'#fff':ranked[0]===a?gold:'#ff7773');if(a===hero)circle(u,v,8,'#fff',1)}
  text('KOs  '+stats.kills+'    •    SMASHED  '+stats.broken,w-21,h-29,20,'#fff','right',4);
 }
 if(hero.streak&&hero.combo>0&&(hero.combo>1||radius(hero)>=2.45)){
  const large=radius(hero)>=2.45||hero.combo>3;
  const value=hero.smashedPower||0;
  const bonus=large?'   +'+(value<10?value.toFixed(1):Math.round(value))+' PWR':'';
  text(hero.combo+'× COMBO'+bonus,small?w/2:29,small?169:140,large?24:28,gold,small?'center':'left',4)
 }
 let y=touchMode?h-41:h-58;
 if(!touchMode){
  card(w/2-215,y-23,430,54);
  text('LMB   THROW',w/2-139,y+3,20,hero.stage==='ready'?'#fff':'#a2b6d3');text(hero.dashCD?'DASH  '+hero.dashCD.toFixed(1)+'s':'SPACE   DASH',w/2,y+3,20,hero.dashCD?'#a2b6d3':cyan);
  text('Q   SHARE',w/2+144,y+3,20,hero.p>=15?gold:'#a2b6d3')
 }else{
  $('dash').textContent=hero.dashCD?hero.dashCD.toFixed(1):'DASH';$('fire').textContent=hero.stage==='ready'?'AIM':'...'
 }
 if(toastTime>0)text(toast,w/2,small?204:98,26,gold,'center',5);
 else if(elapsed<5&&!tiny&&stats.broken===0)text('Smash crates and slimes to grow your flail',w/2,96,22,'#fff','center',4);
 if(hero.dead>0){rectangle(0,0,w,h,0,'#0a153955');text('RESPAWN IN  '+Math.ceil(hero.dead),w/2,h/2,42,'#fff','center',7)}
 ctx.restore()
}
function drawHUD(dt){
 ctx.clearRect(0,0,W,H);
 if(flash>0){let g=ctx.createRadialGradient(W/2,H/2,H*.36,W/2,H/2,W*.61);g.addColorStop(0,'#f4372300');g.addColorStop(1,'rgba(248,20,0,'+flash+')');ctx.fillStyle=g;ctx.fillRect(0,0,W,H)}
 for(let e of hoops){e.t+=dt;ctx.globalAlpha=clamp(1-e.t*3.33);circle(sx(e.x),sz(e.z),px*e.r*(1-(1-e.t*3.33)**2),e.c,4,sy)}ctx.globalAlpha=1;hoops=hoops.filter(e=>e.t<.3);
 for(let a of units)if(onField(a)&&inView(a,9))drawAim(a);
 for(const h of hearts)if(inView(h,1.7)&&dist(h,hero)<6.4){
  text('+25% HP',sx(h.x),sz(h.z,2.79),max(13,scaleUI*17),'#fff','center',4)
 }
 for(let p of pillars)if(dist(hero,p)<9.5){
  let big=hero.p>=110;
  text(big?'MAGNET  •  DANGER':'MAGNET  •  110+ PWR',sx(p.x),sz(p.z,2.89),max(12,scaleUI*15),big?gold:cyan,'center',4)
 }
 for(let a of units){
  if(!onField(a)||!inView(a,1))continue;
  let x=sx(a.x),y=sz(a.z,3.5*size(a))-12,me=a===hero,s=scaleUI,ex=a.stage==='hold'||a.stage==='back',w=72*s;
  let str=me?a.name:a.name+'  '+Math.floor(a.p);
  if(a.mag)str='TRAPPED';else if(ex&&me)str='EXPOSED';else if(a.safe&&!me)str='SHIELD';
  text(str,x,y,18*s,ex?gold:me?cyan:'#fff','center',4,'arena',170*s);
  rectangle(x-w/2-2,y+11*s,w+4,8*s,4,'#09132c');rectangle(x-w/2,y+13*s,w*clamp(a.hp/health(a)),4*s,2,me?'#50ff97':'#ff615a');
  if(ex){
   let value=a.stage==='back'?a.time:a.time+recallTime(a);
   let d=value;
   if(me){
    let f=clamp(d/(a.returnTotal||1));
    let width=max(56,px*1.7),bottom=sz(a.z)+px*.91+28*s;
    rectangle(x-width/2-1,bottom-1,width+2,6,4,'#172442');
    rectangle(x-width/2,bottom,width*(1-f),4,2,gold)
   }
   text(me?'RETURN  '+d.toFixed(1)+'s':'OPEN',x,sz(a.z)+px*.91+14*s,17*s,gold,'center',4)
  }
 }
 for(let e of popups){e.t+=dt;ctx.globalAlpha=clamp((.86-e.t)*4);text(e.text,sx(e.x),sz(e.z,e.color==='#73ffb5'?6.9:2.4)-e.t*62,(e.big?30:23)*scaleUI,e.color,'center',4)}
 ctx.globalAlpha=1;popups=popups.filter(e=>e.t<.86);board();
 if(!touchMode){
  let x=pointer.x,y=pointer.y;circle(x,y,9,'#13203db0',4);circle(x,y,9,'#fff',2);circle(x,y,2,'#fff')
 }
}
// Input, round lifecycle and fixed-step loop
let touchMode=matchMedia('(pointer:coarse)').matches,keys={},pointer={x:W*.72,y:H*.44},pressed=false,buffer=0,stick={x:0,z:0},aiming=false;
const input={x:1,z:0,dx:0,dz:0,dash:false,gift:false,attack:false};
function clearInput(){keys={};pressed=false;buffer=0;input.dx=input.dz=0;input.dash=input.gift=input.attack=false;stick={x:0,z:0};aiming=false;$('stick').firstElementChild.style.transform=''}
function aim(x,z){let r=hypot(x,z);if(r>.01){input.x=x/r;input.z=z/r}}
function readInput(dt){
 let down=(a,b)=>Number(!!(keys[a]||keys[b]));
 input.dx=stick.x+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');input.dz=stick.z+down('KeyS','ArrowDown')-down('KeyW','ArrowUp');
 if(!touchMode)aim(pointer.x-W/2,(pointer.y-H/2)/sy);
 else if(!aiming&&!buffer){
  let d=reach(hero)+2,t=null;
  for(let a of [...units,...targets])if(a!==hero&&onField(a)&&dist(hero,a)<d){d=dist(hero,a);t=a}
  if(t)aim(t.x-hero.x,t.z-hero.z);else aim(stick.x,stick.z)
 }
 input.attack=!!(pressed||buffer>0||keys.KeyF);buffer=max(0,buffer-dt)
}
function toggleScreen(){
 $('lobby').hidden=state!=='menu';$('touch').hidden=state!=='game'||!touchMode;$('pause').hidden=state!=='game';
 $('overlay').hidden=state==='menu'||state==='game';$('tools').hidden=!$('overlay').hidden;
 document.body.style.cursor=state==='game'?'none':'default';clearInput();if(state!=='game')ackSnapshot()
}
const nameInput=$('playerName');
function randomName(){
 const prefixes=['Sky','Iron','Storm','Frost','Ember','Nova','Shadow','Bolt'];
 const suffixes=['Knight','Wolf','Fox','Rider','Blade','Hawk','Lion','Bear'];
 const pickName=list=>list[Math.floor(Math.random()*list.length)];
 return pickName(prefixes)+pickName(suffixes)+Math.floor(10+Math.random()*90);
}
function showNameError(value){$('nameError').textContent=value;$('nameError').hidden=!value;nameInput.setAttribute('aria-invalid',String(!!value))}
function setName(value){nameInput.value=value;showNameError('')}
let savedName;try{savedName=localStorage.getItem('chain-player-name')}catch{}
setName(protocol.normalizeName(savedName)||randomName());
nameInput.addEventListener('input',()=>showNameError(''));
$('randomName').onclick=()=>{setName(randomName());chime()};
function selectSkin(inc){
 skin=(skin+inc+skins.length)%skins.length;dress(skin);$('skinCount').textContent=(skin+1)+' / '+skins.length;$('skinName').textContent=skins[skin][0].toUpperCase();chime(354+skin*25)
}
// The server owns combat and movement; the player gets immediate visual movement feedback.
let networkWorker=null,connectionReady=false,online=false,token=null,playerId=0,round=0,metadata=null,latest=null,previous=null,snapshotAt=0,snapshotInterval=50;
let reconnectTimer=0,reconnectSince=0,sequence=0,pingMs=null,playerName='',pendingDelivery=0,lastSendAt=0;
let prediction=null,correctionX=0,correctionZ=0,inputHistory=[],lastTrail=0,lastAttack=false,localWindAt=-Infinity;
function ackSnapshot(){if(networkWorker&&pendingDelivery){networkWorker.postMessage({type:'ack',delivery:pendingDelivery});pendingDelivery=0}}
function networkStatus(value){$('network').textContent=value;$('network').hidden=!value}
function leaveOnline(){
 online=false;clearTimeout(reconnectTimer);reconnectSince=0;token=null;latest=previous=null;prediction=null;inputHistory=[];pingMs=null;networkStatus('');
 const worker=networkWorker;networkWorker=null;connectionReady=false;pendingDelivery=0;
 if(worker){worker.postMessage({type:'leave'});setTimeout(()=>worker.terminate(),800)}
}
function goHome(){leaveOnline();state='menu';toggleScreen();ctx.clearRect(0,0,W,H)}
function advanceMovement(a,control,seconds){
 for(let left=seconds;left>0.00001;){const dt=Math.min(1/60,left);predictMove(a,control.dx,control.dz,dt);left-=dt}
}
function predictedDash(a,control){
 if(!onField(a)||a.dashCD>0||a.stun>0||a.dash>0)return;
 const length=hypot(control.dx,control.dz);a.rx=length?control.dx/length:control.x;a.rz=length?control.dz/length:control.z;
 a.dash=.179;a.dashCD=1.64+min(3,factor(a))*.6;
}
function reconcile(actual,initial,now){
 const projected={...actual};
 if(initial){inputHistory=[];correctionX=correctionZ=0;prediction=projected;return}
 const index=inputHistory.findIndex(c=>c.seq===actual.ack);
 if(index>=0){
  const ack=inputHistory[index];inputHistory=inputHistory.slice(index);
  if(onField(actual)){
   let at=Math.max(now-180,ack.at+16),control=ack;
   for(const cmd of inputHistory.slice(1)){
    const end=Math.max(at,Math.min(now,cmd.at));advanceMovement(projected,control,(end-at)/1000);at=end;control=cmd;if(cmd.dash)predictedDash(projected,cmd);
   }
   advanceMovement(projected,input,Math.max(0,now-at)/1000);
  }
 }
 if(!prediction||!onField(actual)||!onField(prediction)||dist(prediction,projected)>2.6){
  prediction=projected;correctionX=correctionZ=0;return;
 }
 correctionX=projected.x-prediction.x;correctionZ=projected.z-prediction.z;
 prediction={...projected,x:prediction.x,z:prediction.z,walk:prediction.walk};
}
function receiveState(data,initial=false,arrived=performance.now()){
 const now=performance.now(),next=protocol.unpack(data,metadata,initial?undefined:latest?.targets);
 if(!initial&&snapshotAt)snapshotInterval=mix(snapshotInterval,clamp(arrived-snapshotAt,30,110),.2);
 previous=initial?next:latest;latest=next;snapshotAt=arrived;
 reconcile(next.units[playerId],initial,now);
 if(initial){renderState(true);assemble();prev=performance.now();qualityTime=qualityFrames=0}
}
function renderState(initial=false){
 if(!latest)return;
 const f=initial?1:clamp((performance.now()-snapshotAt)/snapshotInterval,0,1.5);
 const blend=(a,b)=>{
  if(!a||a===b||a.dead>0||b.dead>0||dist(a,b)>3)return b;
  return {...b,x:mix(a.x,b.x,f),z:mix(a.z,b.z,f)};
 };
 units=latest.units.map((a,i)=>{
  const old=previous?.units[i];
  if(i===playerId||!old||old.human!==a.human||old.skin!==a.skin||old.name!==a.name)return {...a};
  const b={...blend(old,a)};
  if(f>1&&onField(a)){const limit=Math.min(.04,(f-1)*snapshotInterval/1000);b.x=a.x+(a.vx||0)*limit;b.z=a.z+(a.vz||0)*limit}
  if(old.stage===a.stage&&['out','hold','back'].includes(a.stage)&&hypot(old.bx-a.bx,old.bz-a.bz)<8){b.bx=mix(old.bx,a.bx,min(1,f));b.bz=mix(old.bz,a.bz,min(1,f))}
  return b;
 });
 targets=latest.targets.map((a,i)=>{const old=previous?.targets[i];return f<=1?blend(old,a):a});
 ({drops,hearts,remaining,elapsed}=latest);hero=units[playerId];stats=hero.stats;
}
function predictHero(dt){
 if(!prediction||!onField(hero)||performance.now()-snapshotAt>max(250,snapshotInterval*3)||!connectionReady)return;
 const amount=1-exp(-dt*13),x=correctionX*amount,z=correctionZ*amount;
 prediction.x+=x;prediction.z+=z;correctionX-=x;correctionZ-=z;
 advanceMovement(prediction,input,Math.min(dt,.1));
 hero.x=prediction.x;hero.z=prediction.z;hero.vx=prediction.vx;hero.vz=prediction.vz;hero.walk=prediction.walk;
 if(prediction.dash>0){hero.dash=prediction.dash;hero.dashCD=max(hero.dashCD,prediction.dashCD)}
 if(hero.stage==='ready'){
  hero.aimX=input.x;hero.aimZ=input.z;
  if(performance.now()-localWindAt<min(180,max(90,(pingMs||50)+60))){hero.stage='wind';hero.ax=input.x;hero.az=input.z}
 }
}
function connect(){
 if(!online)return;
 const worker=new Worker('network.js?v=2.2.1');networkWorker=worker;connectionReady=false;pendingDelivery=0;sequence=0;inputHistory=[];lastSendAt=0;lastAttack=false;localWindAt=-Infinity;
 function closed(){
  if(networkWorker!==worker||!online)return;
  worker.terminate();networkWorker=null;connectionReady=false;pendingDelivery=0;clearInput();prediction=null;inputHistory=[];
  if(!reconnectSince)reconnectSince=Date.now();
  if(Date.now()-reconnectSince>16000){leaveOnline();state='connectError';modal('CONNECTION LOST','Could not reconnect to the arena.','TRY AGAIN',true);return}
  networkStatus('RECONNECTING…');reconnectTimer=setTimeout(connect,650+Math.random()*250);
 }
 worker.onmessage=({data:msg})=>{
  if(networkWorker!==worker)return;
  if(msg.type==='closed'){closed();return}
  if(msg.type==='pong'){pingMs=pingMs===null?msg.ms:mix(pingMs,msg.ms,.3);return}
  if(msg.type==='error'){
   leaveOnline();state='connectError';
   const action=msg.message.includes('updated')?'RELOAD':msg.message.includes('name')?'CHANGE NAME':'TRY AGAIN';
   modal('ARENA UNAVAILABLE',msg.message,action,true);return;
  }
  const arrived=msg.receivedAt-performance.timeOrigin;
  if(msg.type==='joined'){
   if(msg.version!==protocol.VERSION){leaveOnline();state='connectError';modal('UPDATE REQUIRED','Reload the page to use the current game version.','RELOAD',true);return}
   const first=state==='connecting';token=msg.token;playerId=msg.id;round=msg.round;metadata=msg.map;reconnectSince=0;connectionReady=true;
   state=first?'game':state;receiveState(msg.state,true,arrived);networkStatus('');if(first)toggleScreen();
  }else if(msg.type==='reset'){
   pendingDelivery=0;round=msg.round;metadata=msg.map;receiveState(msg.state,true,arrived);events=[];toast='NEW ROUND  •  LAST RANK #'+msg.result.rank;toastTime=5;
  }else if(msg.type==='state'){
   pendingDelivery=msg.delivery;
   if(msg.round===round&&metadata){receiveState(msg.state,false,arrived);if(state==='game')events.push(...msg.events)}
   if(state!=='game')ackSnapshot();
  }
 };
 worker.onerror=closed;
 const url=(location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws';
 worker.postMessage({type:'connect',url,join:{type:'join',version:protocol.VERSION,mode:'quick',skin,name:playerName,token}});
}
function sendInput(){
 if(!online||!connectionReady||!networkWorker||!token)return;
 const at=performance.now();if(at-lastSendAt<8)return;lastSendAt=at;
 if(state!=='game')clearInput();else readInput(0);
 const seq=++sequence,control={seq,at,dx:input.dx,dz:input.dz,x:input.x,z:input.z,dash:input.dash};
 if(state==='game'&&prediction&&input.dash)predictedDash(prediction,control);
 if(state==='game'&&input.attack&&!lastAttack&&hero.stage==='ready'&&!hero.stun&&!hero.dash)localWindAt=at;
 lastAttack=input.attack;
 networkWorker.postMessage({type:'input',values:[seq,input.dx,input.dz,input.x,input.z,input.attack,input.dash,input.gift]});
 inputHistory.push(control);if(inputHistory.length>64)inputHistory.shift();input.dash=input.gift=false;
}
setInterval(sendInput,1000/40);
function start(){
 playerName=protocol.normalizeName(nameInput.value);
 if(!playerName){showNameError('Enter 1–16 letters, numbers or simple punctuation.');nameInput.focus();return}
 setName(playerName);try{localStorage.setItem('chain-player-name',playerName)}catch{}
 leaveOnline();unlock();chime(392);pointer={x:W*.702,y:H*.45};events=[];
 online=true;token=null;metadata=null;state='connecting';modal('CONNECTING','Joining Quick Game…','CANCEL',true);connect();
}
function modal(heading,msg,resume,home){
 $('heading').textContent=heading;$('message').innerHTML=msg;$('resume').textContent=resume;$('home').hidden=!home;toggleScreen()
}
function pause(){
 if(state!=='game')return;pausedFrom=state;state='pause';
 const powerInfo='<div class="weaponStats"><span>SIZE <b>'+Math.floor(radius(hero)*100/MAX_RADIUS)+'%</b></span><span>DMG <b>'+Math.floor(impact(hero))+'</b></span><span>RANGE <b>'+reach(hero).toFixed(1)+'</b></span></div>';
 modal('MENU • ARENA LIVE','<b>'+Math.floor(hero.p)+' POWER &nbsp; • &nbsp; '+stats.kills+' KOs</b>'+powerInfo+(hero.p>360&&drySpell(hero)>0?'<p dir="rtl"><strong>הכוח דועך מהר יותר.</strong> חיסול יריב יחזיר את הדעיכה לקצב הרגיל למשך 40 שניות.</p>':'')+'<p>The arena continues while this menu is open.</p>','RESUME',true)
}
function help(){
 pausedFrom=state;state='help';
 modal('HOW TO PLAY','<div dir="rtl"><p><strong>המטרה</strong> היא לסיים עם הכי הרבה כוח. שוברים ארגזים, פוגעים ביצורים הכתומים ואוספים גבישים. החביות האדומות מתפוצצות ועלולות לפגוע גם בך.</p><p><strong>הכיכר</strong> מסומנת בזהב במפה הקטנה. יש בה יותר משאבים ומקום לזריקות גדולות. בשוליים אפשר לתפוס מחסה מאחורי עצים ובתים. אם אין מקום לכדור ענק, שטח הפגיעה שלו מצטמצם לאותה זריקה. בהשהיה אפשר לראות את גודל הכדור, הנזק והטווח.</p><p><strong>תנועה</strong> עם WASD או החצים. מכוונים עם העכבר וזורקים בלחיצה שמאלית. החזקה לזריקות חוזרות. במגע גוררים מכפתור AIM ומשחררים, או מקישים לכיוון אוטומטי.</p><p><strong>רווח</strong> להתחמקות מהקו האדום. הכדור החוזר פוגע בחצי נזק. זוז הצידה כדי לשנות את מסלול החזרה. נשק כבד מאט מעט את ההליכה ומגדיל את הטווח. נקודות זהובות מציגות את המשך הזריקה אחרי ריקושט. החל מ־110 כוח העמודים התכולים לוכדים כדורים ומפזרים חלק מהכוח שלהם.</p><p><strong>Q</strong> זורק כוח במתנה או כפיתיון, החל מ־15 כוח. אחרי הפסד חוזרים אוטומטית עם פחות כוח. הסקינים קוסמטיים בלבד.</p><p>ככל שגדלים, מטרות קלות מעניקות פחות כוח. מעל 360 כוח, אחרי 40 שניות ללא חיסול יריב, מופיע חץ ליד הכוח והדעיכה מתחזקת בהדרגה. חיסול עוצר את התוספת לדעיכה. מטבעות זהב נופלים מאבירים שהובסו. לב אדום מחזיר עד רבע מהחיים המרביים. כשהחיים מלאים הלב נשאר במפה.</p></div>','GOT IT',false)
}
function resume(){
 if(state==='connecting')return goHome();
 if(state==='connectError'){
  if($('resume').textContent==='RELOAD')return location.reload();
  if($('resume').textContent==='CHANGE NAME'){goHome();nameInput.focus();return}
  return start();
 }
 state=pausedFrom;toggleScreen();
}
document.addEventListener('click',e=>{if(e.target.closest('button'))e.target.closest('button').blur()});
$('play').onclick=start;
$('prev').onclick=()=>selectSkin(-1);$('next').onclick=()=>selectSkin(1);
function graphicsButton(){const el=$('quality');el.textContent=qualityMode==='low'?'LOW':'AUTO';el.setAttribute('aria-pressed',String(qualityMode==='low'))}
$('quality').onclick=()=>{
 qualityMode=qualityMode==='low'?'auto':'low';quality=qualityMode==='low'?.55:1;graphicsButton();
 try{localStorage.setItem('chain-graphics',qualityMode)}catch{}
 resize();qualityTime=qualityFrames=0;
};graphicsButton();
$('pause').onclick=pause;$('help').onclick=help;$('resume').onclick=resume;
$('home').onclick=goHome;
$('sound').onclick=()=>{muted=!muted;$('waves').setAttribute('d',muted?'M17 9L23 15M23 9L17 15':'M16 9Q19 12 16 15M19 6Q25 12 19 18');unlock();chime()};
onkeydown=e=>{
 if(e.code==='Escape'&&!e.repeat){if(state==='game')pause();else if(state==='pause'||state==='help')resume();return}
 if(e.target.tagName==='BUTTON'&&e.code==='Enter')return;
 if(e.target===nameInput&&e.code!=='Enter')return;
 if(state==='menu'&&e.code==='Enter'){e.preventDefault();start();return}
 if(state!=='game')return;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyF'].includes(e.code))e.preventDefault();
 keys[e.code]=true;if(e.repeat)return;if(e.code==='Space')input.dash=true;if(e.code==='KeyQ')input.gift=true;sendInput()
};
onkeyup=e=>{keys[e.code]=false;if(state==='game')sendInput()};
onblur=()=>{clearInput();if(state==='game')pause()};
document.onvisibilitychange=()=>{if(document.hidden)pause()};
onpointermove=e=>{if(e.pointerType==='mouse'){pointer.x=e.clientX;pointer.y=e.clientY}};
onpointerdown=e=>{
 if(e.target.closest('button,#touch,#overlay'))return;
 if(state!=='game')return;
 if(e.pointerType==='touch'){touchMode=true;$('touch').hidden=false;return}
 pointer.x=e.clientX;pointer.y=e.clientY;
 if(e.button===0){pressed=true;buffer=.144}
 if(e.button===2)input.dash=true;sendInput()
};
onpointerup=e=>{if(e.button===0){pressed=false;if(state==='game')sendInput()}};
oncontextmenu=e=>e.preventDefault();
function dragPad(id,update,release){
 let el=$(id),active=-1;
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);active=e.pointerId;el.onpointermove(e)};
 el.onpointermove=e=>{if(active!==e.pointerId)return;let r=el.getBoundingClientRect();update(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2,r.width)};
 el.onlostpointercapture=e=>{if(active===e.pointerId){active=-1;release()}}
}
dragPad('stick',(x,z,w)=>{let d=max(hypot(x,z),w*.33);stick.x=x/d;stick.z=z/d;
 $('stick').firstElementChild.style.transform='translate('+x/d*w*.31+'px,'+z/d*w*.31+'px)'},()=>{stick={x:0,z:0};$('stick').firstElementChild.style.transform=''});
dragPad('fire',(x,z,w)=>{if(hypot(x,z)>w*.18){aiming=true;aim(x,z/sy)}},()=>{aiming=false;buffer=.194});
$('dash').onpointerdown=()=>{input.dash=true;sendInput()};$('gift').onpointerdown=()=>{input.gift=true;sendInput()};
let prev=performance.now();
function frame(now){
 const rawDt=max(0,(now-prev)/1000);let dt=min(rawDt,.107);prev=now;clock+=dt;
 if(state==='menu')menuScene();
 if(state==='game'){
  renderState();readInput(dt);predictHero(dt);effects();
  if(clock-lastTrail>1/40){
   lastTrail=clock;
   for(const a of units)if(onField(a)&&['out','back'].includes(a.stage)&&dist(hero,{x:a.bx,z:a.bz})<24)shower({x:a.bx,z:a.bz},1,skins[a.skin][2],.53);
  }
  arenaScene(dt);
  ackSnapshot();qualityTime+=rawDt;qualityFrames++;
  if(qualityTime>=1.2){
   fpsDisplay=qualityFrames/qualityTime;
   const next=fpsDisplay<35?max(.4,quality*.75):fpsDisplay>55&&qualityMode==='auto'?min(1,quality+.05):quality;
   if(next!==quality){quality=next;dpr=min(devicePixelRatio,1.5,2100/W)*quality;renderer.setPixelRatio(dpr)}
   qualityTime=qualityFrames=0;
  }
 }
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame);
