'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {deflate}=require('node:zlib');
const {performance}=require('node:perf_hooks');
const {WebSocketServer,WebSocket}=require('ws');
const createSimulation=require('./sim');
const protocol=require('./protocol');
const {SKIN_COUNT}=require('./world');
const ASSET_VERSION=require('./package.json').version;
const PORT=Number(process.env.PORT||4387),HOST=process.env.HOST||'127.0.0.1';
const origins=new Set((process.env.ALLOWED_ORIGINS||`http://localhost:${PORT},http://127.0.0.1:${PORT}`).split(',').map(s=>s.trim()));
const MAX_SOCKETS=40,MAX_IP=30,GRACE=12000,STEP=1000/60,SNAPSHOT_EVERY=3;
const ROOM_SECONDS=Number(process.env.ROUND_SECONDS||1800);
const WARNING_SECONDS=Number(process.env.WARNING_SECONDS||300);
if(!Number.isFinite(ROOM_SECONDS)||ROOM_SECONDS<1||ROOM_SECONDS>1800||!Number.isFinite(WARNING_SECONDS)||WARNING_SECONDS<1||WARNING_SECONDS>=ROOM_SECONDS)throw new Error('Invalid round timing');
const rooms=new Set(),sessions=new Map(),ips=new Map();
const assets=new Map([
 ['/', ['index.html','text/html; charset=utf-8']],['/index.html',['index.html','text/html; charset=utf-8']],
 ...['world.js','three.min.js','art.js','sim.js','protocol.js','network.js','play.js'].map(f=>['/'+f,[f,'text/javascript; charset=utf-8']]),
 ['/style.css',['style.css','text/css; charset=utf-8']],...['body.ttf','display.ttf'].map(f=>['/'+f,[f,'font/ttf']]),
 ...['barlow-condensed-license.txt','montserrat-license.txt','THREE-LICENSE.txt'].map(f=>['/'+f,[f,'text/plain; charset=utf-8']])
]);
const staticFiles=new Map([...assets].map(([url,[file,type]])=>[url,{body:fs.readFileSync(path.join(__dirname,file)),type}]));
const headers={'X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':`default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${[...origins].map(o=>o.replace(/^http/,'ws')).join(' ')}; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`};
const server=http.createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:10000},(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{'Allow':'GET, HEAD'}).end();return}
 const [url,query]=req.url.split('?');
 // Invalidate only the game's cached resources once per browser and release.
 if((url==='/'||url==='/index.html')&&req.method==='GET'){
  const marker='chain_cache_version='+ASSET_VERSION;
  if(!(req.headers.cookie||'').split(';').some(c=>c.trim()===marker)){
   res.setHeader('Clear-Site-Data','"cache"');
   res.setHeader('Set-Cookie',marker+'; Max-Age=31536000; Path=/; Secure; HttpOnly; SameSite=Strict');
  }
 }
 if(url==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'}).end(req.method==='HEAD'?undefined:'User-agent: *\nDisallow:\n');return}
 if(url==='/healthz'){
  const payload=JSON.stringify({ok:true,version:protocol.VERSION,rooms:[...rooms].map(r=>({mode:r.mode,players:r.members.size,bots:r.sim.units.length-r.members.size,round:r.round,tickHz:r.tickHz,snapshotHz:r.snapshotHz,remaining:Math.max(0,Math.ceil((r.endsAt-performance.now())/1000))}))});
  res.writeHead(200,{'Content-Type':'application/json'}).end(req.method==='HEAD'?undefined:payload);return;
 }
 const asset=staticFiles.get(url);
 if(!asset){res.writeHead(404).end();return}
 const {type,body}=asset;
 if(url!=='/'&&url!=='/index.html'&&query==='v='+ASSET_VERSION)res.setHeader('Cache-Control','public, max-age=31536000, immutable');
 res.writeHead(200,{'Content-Type':type,'Content-Length':body.length});res.end(req.method==='HEAD'?undefined:body);
});
const wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
function ipFor(req){
 // The production reverse proxy overwrites this header and the server binds to loopback.
 return process.env.TRUST_PROXY==='1'?req.headers['x-real-ip']||req.socket.remoteAddress:req.socket.remoteAddress;
}
function reject(socket,status){socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)}
server.on('upgrade',(req,socket,head)=>{
 if(req.url!=='/ws'||!origins.has(req.headers.origin)){reject(socket,'403 Forbidden');return}
 const ip=ipFor(req);
 if(wss.clients.size>=MAX_SOCKETS||(ips.get(ip)||0)>=MAX_IP){reject(socket,'429 Too Many Requests');return}
 socket.setNoDelay(true);
 wss.handleUpgrade(req,socket,head,ws=>{ws.ip=ip;wss.emit('connection',ws)});
});
function send(ws,data){
 if(ws?.readyState!==WebSocket.OPEN)return;
 if(ws.bufferedAmount>64*1024){ws.terminate();return}
 const binary=data instanceof Uint8Array;
 ws.send(binary?data:JSON.stringify(data),{binary},err=>{if(err)ws.terminate()});
}
function newRoom(){
 const sim=createSimulation();sim.reset();
 const now=performance.now();
 const room={mode:'quick',sim,members:new Map(),round:1,map:protocol.map(sim),targetState:protocol.targetState(sim),events:[],ticks:0,due:false,encoding:null,endsAt:now+ROOM_SECONDS*1000,warned:false,
  sampleAt:now,sampleTicks:0,sampleFrames:0,tickHz:0,snapshotHz:0};
 rooms.add(room);return room;
}
function neutral(session){
 const a=session.room.sim.units[session.id];
 Object.assign(a.input,{dx:0,dz:0,attack:false,dash:false,gift:false});
}
function release(session){
 if(!sessions.delete(session.token))return;
 const room=session.room;room.members.delete(session.id);
 if(session.ws){session.ws.session=null;session.ws.close(1000,'Left arena')}
 if(!room.members.size){rooms.delete(room);return}
 room.sim.assign(session.id,session.id%SKIN_COUNT,false);
}
function welcome(ws,session){
 const r=session.room;
 send(ws,{type:'joined',version:protocol.VERSION,compression:session.compression,token:session.token,id:session.id,mode:r.mode,round:r.round,map:r.map,state:protocol.pack(r.sim,r.targetState,Math.max(0,(r.endsAt-performance.now())/1000))});
}
function join(ws,msg){
 if(msg.version!==protocol.VERSION){send(ws,{type:'error',message:'The game was updated. Reload this page.'});ws.close(1008,'Update required');return}
 const name=protocol.normalizeName(msg.name);
 if(ws.session||msg.mode!=='quick'||!Number.isInteger(msg.skin)||msg.skin<0||msg.skin>=SKIN_COUNT||!name){ws.close(1008,'Invalid join');return}
 let session=typeof msg.token==='string'?sessions.get(msg.token):null;
 if(session&&(session.ws||session.expiresAt>Date.now())){
  if(session.ws){session.ws.session=null;session.ws.terminate()}
  session.compression=msg.compression==='deflate'?'deflate':null;session.ws=ws;session.expiresAt=0;session.lastInput=Date.now();session.seq=-1;ws.session=session;neutral(session);
  session.room.sim.units[session.id].ack=-1;session.room.sim.units[session.id].input.seq=-1;welcome(ws,session);return;
 }
 if([...sessions.values()].some(s=>s.name.toLowerCase()===name.toLowerCase())){
  send(ws,{type:'error',message:'That name is already in the arena. Choose another name.'});ws.close(1008,'Name in use');return;
 }
 const room=[...rooms][0]||newRoom();
 const id=room.sim.units.findIndex(a=>!a.human);
 if(id<0){send(ws,{type:'error',message:'The arena is full. Try again shortly.'});ws.close(1013,'Arena full');return}
 session={token:randomBytes(24).toString('base64url'),id,name,compression:msg.compression==='deflate'?'deflate':null,skin:msg.skin,room,ws,expiresAt:0,lastInput:Date.now(),seq:-1};
 room.sim.assign(id,msg.skin,true,name);room.members.set(id,session);sessions.set(session.token,session);ws.session=session;welcome(ws,session);
}
function readInput(session,msg){
 if(!Array.isArray(msg)||msg.length!==8)return false;
 const [seq,dx,dz,x,z,attack,dash,gift]=msg;
 if(!Number.isSafeInteger(seq)||seq<0||![dx,dz,x,z].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=2)||![attack,dash,gift].every(v=>typeof v==='boolean'))return false;
 if(seq<=session.seq)return true;
 const input=session.room.sim.units[session.id].input,move=Math.max(1,Math.hypot(dx,dz)),aim=Math.hypot(x,z);
 input.dx=dx/move;input.dz=dz/move;
 if(aim>.001){input.x=x/aim;input.z=z/aim}
 input.attack=attack;input.dash||=dash;input.gift||=gift;
 input.seq=seq;session.seq=seq;session.lastInput=Date.now();return true;
}
wss.on('connection',ws=>{
 ips.set(ws.ip,(ips.get(ws.ip)||0)+1);ws.alive=true;ws.budget=80;ws.refill=performance.now();
 const deadline=setTimeout(()=>{if(!ws.session)ws.close(1008,'Join timeout')},5000);deadline.unref();
 ws.on('pong',()=>ws.alive=true);
 ws.on('error',()=>ws.terminate());
 ws.on('message',(buf,binary)=>{
  const now=performance.now();ws.budget=Math.min(80,ws.budget+(now-ws.refill)*.06);ws.refill=now;
  if(binary||--ws.budget<0){ws.close(1008,'Message limit');return}
  let msg;try{msg=JSON.parse(buf.toString())}catch{ws.close(1007,'Invalid JSON');return}
  if(!ws.session){if(msg?.type==='join')join(ws,msg);else ws.close(1008,'Join required');return}
  if(msg?.type==='leave'){release(ws.session);return}
  if(msg?.type==='ping'&&typeof msg.t==='number'&&Number.isFinite(msg.t)){send(ws,{type:'pong',t:msg.t});return}
  if(!readInput(ws.session,msg))ws.close(1008,'Invalid input');
 });
 ws.on('close',()=>{
  clearTimeout(deadline);const count=(ips.get(ws.ip)||1)-1;if(count)ips.set(ws.ip,count);else ips.delete(ws.ip);
  const s=ws.session;if(s&&s.ws===ws){neutral(s);s.ws=null;s.expiresAt=Date.now()+GRACE}
 });
});
function resetRoom(r,now){
 const ranks=[...r.sim.units].sort((a,b)=>b.p-a.p);
 const results=new Map([...r.members].map(([id])=>[id,{rank:ranks.findIndex(a=>a.id===id)+1,power:Math.floor(r.sim.units[id].p)}]));
 r.sim.reset();r.round++;r.map=protocol.map(r.sim);r.targetState=protocol.targetState(r.sim);r.events=[];r.due=false;r.encoding=null;r.endsAt=now+ROOM_SECONDS*1000;r.warned=false;
 for(const session of r.members.values())r.sim.assign(session.id,session.skin,true,session.name);
 const state=protocol.pack(r.sim,r.targetState,ROOM_SECONDS);
 for(const session of r.members.values())send(session.ws,{type:'reset',round:r.round,map:r.map,state,result:results.get(session.id)});
}
function step(now){
 for(const session of sessions.values()){
  if(!session.ws&&session.expiresAt<=Date.now()){release(session);continue}
  if(Date.now()-session.lastInput>500)neutral(session);
 }
 for(const r of rooms){
  if(now>=r.endsAt||r.sim.roundOver){resetRoom(r,now);continue}
  if(!r.warned&&r.endsAt-now<=WARNING_SECONDS*1000){r.warned=true;r.events.push({type:'notice',text:WARNING_SECONDS===300?'ARENA RESET IN 5 MINUTES':'ARENA RESET SOON'})}
  r.sim.tick(1/60);r.events.push(...r.sim.drainEvents());r.sampleTicks++;
  if(++r.ticks%SNAPSHOT_EVERY===0)r.due=true;
 }
}
function broadcast(now){
 for(const r of rooms){
  if(r.due&&!r.encoding){
   const targets=protocol.targetState(r.sim);
   const packet=protocol.encodeFrame(r.sim,r.round,Math.max(0,(r.endsAt-now)/1000),r.events,r.targetState,targets);
   r.targetState=targets;r.events=[];r.due=false;
   // Capture each socket and its negotiated format. A later join receives this target baseline in its welcome.
   const recipients=[...r.members.values()].filter(s=>s.ws?.readyState===WebSocket.OPEN).map(s=>({ws:s.ws,compression:s.compression}));
   const flight={round:r.round};r.encoding=flight;
   function deliver(err,compressed){
    if(r.encoding!==flight||r.round!==flight.round||!rooms.has(r))return;
    r.encoding=null;r.sampleFrames++;
    for(const recipient of recipients){
     if(err&&recipient.compression==='deflate'){recipient.ws.terminate();continue}
     send(recipient.ws,recipient.compression==='deflate'?compressed:packet);
    }
   }
   // Compress the shared frame off the simulation thread and coalesce overdue updates.
   if(recipients.some(s=>s.compression==='deflate'))deflate(packet,{level:1,memLevel:4},deliver);
   else deliver(null,null);
  }
  if(now-r.sampleAt>=1000){
   const seconds=(now-r.sampleAt)/1000;r.tickHz=Math.round(r.sampleTicks/seconds);r.snapshotHz=Math.round(r.sampleFrames/seconds);
   r.sampleAt=now;r.sampleTicks=0;r.sampleFrames=0;
  }
 }
}
let next=performance.now();
const loop=setInterval(()=>{
 const now=performance.now();let ticks=0;
 while(now>=next&&ticks++<5){step(now);next+=STEP}
 if(now-next>5*STEP)next=now+STEP;
 broadcast(performance.now());
},8);
const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue}ws.alive=false;ws.ping()}},10000);
function shutdown(){clearInterval(loop);clearInterval(heartbeat);for(const ws of wss.clients)ws.terminate();server.close(()=>process.exit(0))}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
server.listen(PORT,HOST,()=>console.log(`Chain Game listening on ${HOST}:${PORT}`));
