'use strict';
// Keep the socket and packet decoding independent of the WebGL rendering thread.
importScripts('protocol.js?v=2.2.1');
let socket=null,joined=false,round=0,pending=null,changes=new Map(),events=[],delivery=0,inFlight=0,lastPacket=0;
let closing=false,compression=null;
const incoming=[];let processing=false;
let canCompress=false;try{canCompress=typeof DecompressionStream==='function'&&!!new DecompressionStream('deflate')}catch{}
const post=value=>self.postMessage(value);
function clearPending(){pending=null;changes.clear();events=[];inFlight=0}
function flush(){
 if(inFlight||!pending)return;
 const packet=pending;pending=null;
 packet.state.targetChanges=[...changes.values()];changes.clear();packet.events=events;events=[];
 inFlight=++delivery;packet.delivery=inFlight;post(packet);
}
function ping(){
 if(joined&&socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'ping',t:performance.now()}));
}
function handle(msg,arrived){
 if(msg.type==='pong'){post({type:'pong',ms:performance.now()-msg.t});return}
 msg.receivedAt=performance.timeOrigin+arrived;
 if(msg.type==='joined'||msg.type==='reset'){
  if(msg.type==='joined')compression=msg.compression;
  clearPending();round=msg.round;joined=true;post(msg);if(msg.type==='joined')ping();return;
 }
 if(msg.type==='state'&&joined&&msg.round===round){
  for(const row of msg.state.targetChanges)changes.set(row[0],row);
  events.push(...msg.events);
  if(events.length>512){const notices=events.filter(e=>e.type==='notice');events=events.slice(-480);events.unshift(...notices.slice(-16))}
  pending=msg;flush();return;
 }
 if(msg.type==='error')post(msg);
}
async function drainIncoming(){
 if(processing)return;processing=true;
 try{
  while(incoming.length){
   const item=incoming.shift();let data=item.data;
   if(typeof data!=='string'&&compression==='deflate'){
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
    data=await new Response(stream).arrayBuffer();
   }
   if(socket?.readyState!==WebSocket.OPEN)break;
   handle(typeof data==='string'?JSON.parse(data):protocol.decodeFrame(data),item.arrived);
  }
 }catch{socket?.close()}
 finally{processing=false}
}
function connect(data){
 const ws=new WebSocket(data.url);socket=ws;ws.binaryType='arraybuffer';lastPacket=performance.now();
 ws.onopen=()=>ws.send(JSON.stringify({...data.join,compression:canCompress?'deflate':null}));
 ws.onmessage=e=>{
  if(socket!==ws)return;lastPacket=performance.now();
  if(incoming.length>32){ws.close();return}
  incoming.push({data:e.data,arrived:lastPacket});drainIncoming();
 };
 ws.onerror=()=>ws.close();
 ws.onclose=()=>{joined=false;incoming.length=0;clearPending();if(closing)self.close();else post({type:'closed'})};
}
self.onmessage=({data})=>{
 if(data.type==='connect'){connect(data);return}
 if(data.type==='ack'){if(data.delivery===inFlight){inFlight=0;flush()}return}
 if(data.type==='input'){
  if(joined&&socket?.readyState===WebSocket.OPEN&&socket.bufferedAmount<=4096)socket.send(JSON.stringify(data.values));return;
 }
 if(data.type==='leave'){
  closing=true;
  if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'leave'}));
  if(socket&&socket.readyState<WebSocket.CLOSING)socket.close();else self.close();
 }
};
setInterval(()=>{
 if(socket&&performance.now()-lastPacket>8000){socket.close();return}
 ping();
},1500);
