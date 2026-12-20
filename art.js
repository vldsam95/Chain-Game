"use strict";
const T=THREE, PI=Math.PI,TAU=2*PI,{cos,sin,hypot,abs,sqrt,min,max,atan2,exp}=Math;
const clamp=(x,a=0,b=1)=>max(a,min(b,x)), mix=(a,b,t)=>a+(b-a)*t,dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
let seed=8123;
function rand(a=0,b=1){seed=seed*16807%2147483647;return a+(b-a)*seed/2147483647}
const pick=a=>a[Math.floor(rand(0,a.length))];
const canvas=document.querySelector('#world'), renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
const scene=new T.Scene(),cam=new T.OrthographicCamera(),lens=new T.PerspectiveCamera(34,1,.08,170);
scene.background=new T.Color(0x91dcfc);
const skyLight=new T.HemisphereLight(0xfffaff,0xbfc7ff,1.53),sun=new T.DirectionalLight(0xffebc4,2.44),rim=new T.DirectionalLight(0xc2f6ff,1.3);
sun.position.set(-9,16,8);rim.position.set(4,5,-9);scene.add(skyLight,sun,rim);
function group(p,x=0,y=0,z=0){let o=new T.Group();if(p)p.add(o);o.position.set(x,y,z);return o}
const geometries={},mats={};
const geo=(key,f)=>geometries[key]||(geometries[key]=f());
const mat=(c)=>typeof c=='object'?c:mats[c]||(mats[c]=new T.MeshStandardMaterial({color:c,roughness:.78}));
const plain=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity==1});
function put(p,g,c,x,y,z,w=1,h=1,d=1){let o=new T.Mesh(g,mat(c));p.add(o);o.position.set(x,y,z);o.scale.set(w,h,d);return o}
function box(p,c,x,y,z,w,h,d,ry=0){let o=put(p,geo('b',()=>new T.BoxGeometry()),c,x,y,z,w,h,d);o.rotation.y=ry;return o}
function orb(p,c,x,y,z,w,h=w,d=w,n=12){return put(p,geo('s'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.7))),c,x,y,z,w,h,d)}
function gem(p,c,x,y,z,w,h=w,d=w,n=0){return put(p,geo('d'+n,()=>new T.DodecahedronGeometry(1,n)),c,x,y,z,w,h,d)}
function cyl(p,c,x,y,z,rt,rb,h,n=12){
 let r=max(rt,rb),q=(rt/rb).toFixed(3);
 return put(p,geo('c'+q+'/'+n,()=>new T.CylinderGeometry(rt/r,rb/r,1,n)),c,x,y,z,r,h,r)
}
function tor(p,c,x,y,z,r,b,n=24){let o=put(p,geo('t'+n+'/'+(b/r).toFixed(2),()=>new T.TorusGeometry(1,b/r,6,n)),c,x,y,z,r,r,r);o.rotation.x=PI/2;return o}
const up=new T.Vector3(0,1,0);
function point(o,dx,dy,dz){o.quaternion.setFromUnitVectors(up,new T.Vector3(dx,dy,dz).normalize());return o}
function rod(p,c,a,b,r,t=r,n=8){let v=b.map((k,i)=>k-a[i]);return point(cyl(p,c,...a.map((k,i)=>k+v[i]/2),t,r,hypot(...v),n),...v)}
// Bake multiple local meshes into a single draw call, preserving normals and linear colours.
const painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.72}),lit=new T.MeshBasicMaterial({vertexColors:true});
function bake(root,material=painted){
 root.updateWorldMatrix(true,true);let inv=root.matrixWorld.clone().invert(),m=new T.Matrix4(),nm=new T.Matrix3(),v=new T.Vector3();
 let pos=[],norm=[],col=[],idx=[];
 root.traverse(o=>{if(!o.isMesh)return;let g=o.geometry,a=g.attributes,c=o.material.color,off=pos.length/3;
  m.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(m);
  for(let i=0;i<a.position.count;i++){
   v.fromBufferAttribute(a.position,i).applyMatrix4(m);pos.push(v.x,v.y,v.z);
   v.fromBufferAttribute(a.normal,i).applyNormalMatrix(nm);norm.push(v.x,v.y,v.z);
   col.push(c.r,c.g,c.b);if(!g.index)idx.push(off+i)
  }if(g.index)for(let i of g.index.array)idx.push(off+i)
 });
 root.clear();let g=new T.BufferGeometry();for(let [k,x] of Object.entries({position:pos,normal:norm,color:col}))g.setAttribute(k,new T.Float32BufferAttribute(x,3));
 g.setIndex(idx);g.computeBoundingSphere();let o=new T.Mesh(g,material);root.add(o);return root
}
function stamp(p,model,x,y,z,s=1,r=0){let o=model.clone();p.add(o);o.position.set(x,y,z);o.scale.setScalar(s);o.rotation.y=r;return o}
function texture(size,fn){let c=document.createElement('canvas');c.width=c.height=size;fn(c.getContext('2d'),size);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
const shadeTex=texture(128,(c,n)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#ffffff');g.addColorStop(.54,'#ffffffcb');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,n,n)});
const shadeMat=new T.MeshBasicMaterial({map:shadeTex,transparent:true,opacity:.44,color:0x201b3d,depthWrite:false});
function shadow(p,x,z,r,d=r*.75,y=.032){let o=put(p,geo('plane',()=>new T.PlaneGeometry()),shadeMat,x,y,z,r*2,d*2,1);o.rotation.x=-PI/2;return o}
const skins=[
 ['Skyguard',0x139dfa,0x53fcff,0xffbd36,0x17284c,0xe2f4ff,0xe93238],
 ['Ember',0xf83824,0xffdb6e,0xff9734,0x321e39,0xb04b42,0x671533],
 ['Moonfang',0x8442ed,0xff91fc,0xffbf50,0x271844,0xb692ff,0xe12989],
 ['Jade',0x00ba89,0xa7ff9c,0xffca5a,0x123639,0xb6f0cf,0x065968],
 ['Frost',0x86cfff,0xeeffff,0xc1e5ff,0x272f58,0x5990cd,0x1660dd],
 ['Rose',0xff3c87,0xffffaa,0xffb949,0x492244,0xffbedf,0xb12155],
 ['Sunwing',0xff9900,0x60faff,0xffbf26,0x343464,0xfff8dd,0x098ebd],
 ['Bamboo',0x06be96,0x98ffb8,0xffb633,0x1c2439,0xfff8ed,0x009578],
 ['Ronin',0xfa383a,0xffd55f,0xffaf28,0x191c36,0xb31835,0x2d2143],
 ['Monarch',0xaf4dff,0xffaced,0xffba28,0x2d1459,0x9152f0,0xb61e70],
 ['Grove',0x37c754,0xeeff83,0xe7ab42,0x1c433f,0x219c76,0xe07429],
 ['Nebula',0xff4cbc,0x52ffff,0x66cbff,0x181e57,0x554cbe,0x2e1f77],
 ['Solstice',0xff9727,0xfff9a5,0xffbe27,0x17205c,0x2553af,0x6024ac],
 ['Reef',0x00cdbb,0xa9fff2,0xffab5e,0x083b55,0x0094a5,0xff635e],
 ['Vulcan',0xff520c,0xffe461,0xff8a24,0x2c1626,0x47364c,0xbf2024],
 ['Lotus',0xfe77ab,0xfff0c3,0xffcd60,0x4a205d,0xd44482,0x179889]
];
const dark=0x0d142d, brass=0xb56622,white=0xfff6cc;
function buildKnight(i){
 const [,blue,ice,gold,navy,steel,red]=skins[i],o=group(),body=group(o),head=group(body,0,1.59,0),boots=[],arms=[];
 for(let s of [-1,1]){
  let leg=group(o,s*.218,.67,0);boots.push(leg);
  cyl(leg,navy,0,-.21,0,.17,.175,.42,10);orb(leg,navy,0,-.47,.07,.215,.19,.295);
  cyl(leg,gold,0,-.32,0,.224,.21,.082);cyl(leg,steel,0,-.42,0,.211,.19,.16);
  orb(leg,dark,0,-.595,.068,.225,.066,.3);bake(leg)
  let arm=group(body,s*.49,1.03,0);arms.push(arm);
  orb(arm,navy,0,-.23,.04,.154,.32,.17);
  orb(arm,steel,0,0,0,.275,.245,.29);
  cyl(arm,gold,0,-.055,0,.279,.289,.078);
  cyl(arm,navy,0,-.12,0,.261,.235,.076);
  cyl(arm,steel,0,-.32,.11,.19,.22,.25);
  cyl(arm,gold,0,-.45,.11,.224,.218,.06);
  orb(arm,navy,0,-.55,.17,.205,.2,.195);bake(arm)
 }
 let suit=group(body);
 orb(suit,navy,0,.83,0,.483,.52,.36);cyl(suit,blue,0,.71,0,.365,.482,.46);
 cyl(suit,navy,0,.63,0,.46,.465,.117);box(suit,gold,0,.63,.46,.2,.15,.045);
 orb(suit,steel,0,.95,.055,.476,.3,.36);
 orb(suit,red,0,1.16,0,.56,.18,.527);
 orb(suit,red,0,1.09,.29,.4,.19,.28);
 gem(suit,gold,0,.979,.505,.17,.18,.083);gem(suit,ice,0,1,.576,.094,.103,.042);
 bake(suit);
 let cape=group(body,0,1.12,-.28);rod(cape,red,[0,0,0],[.25,-.74,-.53],.31,.49,7).scale.x*=1.05;bake(cape)
 // Helmet with a deep inset, brass rim, angled glowing eyes and swept plume.
 orb(head,navy,0,.073,0,.704,.626,.629,24);
 orb(head,steel,0,.185,-.06,.738,.591,.659,22);
 orb(head,gold,0,.018,.224,.734,.531,.573,36);
 orb(head,0x071027,0,-.018,.314,.652,.416,.562,48);
 for(let s of [-1,1]){
   let eye=orb(head,ice,s*.249,.01,.833,.065,.141,.043,16);eye.rotation.z=-s*.23;
   orb(head,0xffffff,s*.25,.044,.865,.036,.071,.016);
   let cheek=orb(head,steel,s*.602,-.05,.33,.142,.34,.217);cheek.rotation.z=-s*.18;
   orb(head,navy,s*.721,.066,0,.116,.266,.257);
   orb(head,gold,s*.758,.082,.02,.127,.2,.19);
   orb(head,blue,s*.812,.08,.05,.096,.12,.121);
   if(i===12){
    for(let j=0;j<3;j++){
     rod(head,j===1?white:gold,[s*.693,.166,.045],[s*(1.11-.19*j),.31+.299*j,-.106],.127,.012,4)
    }
   }else if(i===13){
    for(let j=0;j<3;j++){
     const x=s*(1.16-j*.114),y=.18+j*.278;
     rod(head,blue,[s*.61,.16,-.023],[x,y,-.297],.18,.014,4);
     rod(head,ice,[s*.71,.146,.119],[x,y,-.264],.045,.007)
    }
    orb(head,white,s*.809,.083,.169,.103)
   }else if(i===14){
    rod(head,navy,[s*.521,.298,-.13],[s*.93,.594,-.1],.244,.166,6);
    rod(head,blue,[s*.887,.548,-.105],[s*.993,.691,-.1],.181,.147,6);
    rod(head,steel,[s*.986,.672,-.1],[s*1.07,1.087,-.04],.155,0,6);
    gem(head,ice,s*.814,.04,.128,.119)
   }else if(i===15){
    for(let j=0;j<3;j++){
     const petal=orb(head,j===1?0xffc2db:blue,s*(.743+j*.034),.219+j*.121,-.186+j*.052,.128,.307,.133);
     petal.rotation.z=-s*(1.38-j*.32)
    }
    gem(head,gold,s*.79,.211,.145,.096,.159,.1)
   }else if(i===6){
    // Staggered ivory feather blades.
    for(let j=0;j<3;j++){
     let plume=orb(head,j===2?gold:steel,s*(.858+j*.055),.205+j*.151,-.08-j*.04,.129,.38,.117);
     plume.rotation.z=-s*(1.05-j*.17)
    }
    gem(head,ice,.827*s,.17,.158,.104)
   }else if(i===7){
    orb(head,navy,s*.545,.655,-.096,.277,.287,.182,18);
    orb(head,0x545474,s*.545,.667,.036,.16,.17,.056,16);
    orb(head,blue,s*.731,.096,.181,.108,.125,.125)
   }else if(i===8){
    for(let j=0;j<3;j++)box(head,j===1?navy:steel,s*(.757+.051*j),.002-.125*j,-.054,.31,.149,.74).rotation.z=s*.22;
    rod(head,gold,[0,.465,.64],[s*.53,.66,.536],.119,.089);
    rod(head,gold,[s*.525,.65,.536],[s*.881,1.11,.308],.094,0);
    gem(head,gold,s*.815,.116,.232,.098)
   }else if(i===9){
    gem(head,gold,s*.792,.063,.02,.169,.249,.239);
    gem(head,ice,s*.864,.062,.12,.111,.182,.15)
   }else if(i===10){
    rod(head,0xa34d23,[s*.521,.394,-.1],[s*.953,.765,-.11],.146,.091);
    rod(head,brass,[s*.928,.74,-.11],[s*.961,1.168,-.186],.096,.016);
    rod(head,brass,[s*.911,.712,-.11],[s*1.249,.88,-.192],.091,.014);
    rod(head,brass,[s*.674,.51,-.1],[s*.65,.943,-.21],.083,.01);
    orb(head,blue,s*.774,.49,.064,.131,.263,.1).rotation.z=-s*1.22;
    gem(head,ice,s*.958,1.16,-.186,.075)
   }else if(i===11){
    tor(head,blue,s*.813,.079,.03,.211,.042).rotation.z=PI/2;
    rod(head,gold,[s*.695,.32,-.15],[s*.983,.85,-.291],.091,.032);
    gem(head,blue,s*.982,.851,-.292,.125,.178,.124);
    gem(head,ice,s*.982,.873,-.213,.079,.095,.079)
   }else if(i===2||i===5){
    rod(head,navy,[s*.49,.45,0],[s*.704,.997,-.099],.23,0,4);rod(head,blue,[s*.49,.48,.083],[s*.68,.89,.002],.144,0,4)
   }else{
    rod(head,gold,[s*.624,.19,.02],[s*.961,.469,-.095],.155,.119);
    rod(head,gold,[s*.958,.46,-.095],[s*1.033,.887,-.245],.122,0);
    rod(head,white,[s*.636,.207,.129],[s*.964,.48,-.01],.049,.026);
    if(i===0||i===4)rod(head,steel,[s*.736,.069,-.06],[s*1.09,.357,-.316],.104,0)
   }
   let brow=orb(head,gold,s*.332,.319,.593,.397,.077,.099);brow.rotation.order='YXZ';brow.rotation.y=s*.49;brow.rotation.z=s*.24;
 }
 orb(head,navy,0,.502,.112,.231,.295,.511);
 orb(head,gold,0,.633,.061,.153,.187,.478);
 let crown=box(head,gold,0,.364,.654,.291,.291,.116);crown.rotation.z=PI/4;
 let jewel=box(head,blue,0,.367,.726,.176,.176,.05);jewel.rotation.z=PI/4;
 box(head,ice,0,.398,.757,.086,.088,.02).rotation.z=PI/4;
 if(i===12){
  for(let j=0;j<8;j++){
   const t=j*PI/4;
   rod(head,gold,[0,.823,.095],[sin(t)*(j%2?.356:.446),.823+cos(t)*(j%2?.356:.446),.095],.123,0,4)
  }
  gem(head,ice,0,.823,.168,.159)
 }else if(i===13){
  for(let j=0;j<4;j++){
   const q=orb(head,j%2===0?blue:ice,0,1.013-.098*j,-j*.188,.116,.264,.206);
   q.rotation.x=-.52
  }
 }else if(i===14){
  for(let j=0;j<4;j++){
   const pt=[0,1.222-.118*j,-j*.223-.102];
   rod(head,j%2?blue:gold,[0,.607,-j*.143],pt,.195,0,5)
  }
 }else if(i===15){
  for(let j=0;j<8;j++){
   const a=j*TAU/8;
   point(orb(head,j%2?blue:0xffbada,.27*cos(a),.811,.27*sin(a),.126,.325,.125),cos(a),.64,sin(a))
  }
  orb(head,gold,0,.927,0,.226,.181,.226)
 }else if(i===6){
  tor(head,gold,0,1.019,-.081,.474,.057,32);
  tor(head,white,0,1.054,-.081,.47,.027,32)
 }else if(i===7){
  for(let j=0;j<3;j++)orb(head,j===1?blue:0x6ed940,(j-1)*.133,.82,-.061,.107,.233,.08).rotation.z=(1-j)*.83
 }else if(i===8){
  cyl(head,navy,0,.546,0,.481,.845,.198,16);
  cyl(head,steel,0,.664,0,.369,.506,.132,16);
  gem(head,gold,0,.808,0,.12)
 }else if(i===9){
  cyl(head,gold,0,.748,0,.59,.526,.226);
  tor(head,white,0,.649,0,.528,.034);
  for(let j=0;j<8;j++){
   let x=sin(j*PI/4),z=cos(j*PI/4);
   rod(head,gold,[x*.502,.79,z*.502],[x*.637,j%2?1.04:1.167,z*.637],.172,.024,5);
   gem(head,j%2?ice:blue,.633*x,j%2?1.04:1.167,.633*z,.074)
  }
 }else if(i===10){
  for(let j=-2;j<=2;j++)gem(head,j%2===0?blue:0x99ea35,j*.152,.754,-.081,.141,.303,.164).rotation.z=-j*.47
 }else if(i===11){
  let ring=tor(head,blue,0,.814,-.096,.495,.038);ring.rotation.y=.47;
  gem(head,ice,0,.918,-.094,.153,.251,.153);
  gem(head,white,.448,1.04,-.096,.075)
 }else if(i!==2&&i!==5){
 for(let j=0;j<5;j++){
  let x=j*.062;let pl=orb(head,j==1?ice:blue,x,.824+sin(j*.94)*.189,-j*.19,.167-j*.012,.244,.257,12);pl.rotation.x=-.44
 }rod(head,blue,[.21,.75,-.72],[.38,.27,-.98],.135,0)}
 bake(head);o.userData={};return {o,body,arms,boots,head,cape}
}
// All four ceremonial heads share the same sphere collision and throw rules.
// Only the baked meshes differ. The longest spike stays within the old silhouette.
function ceremonialFlail(i){
 const [,blue,ice,gold,navy,steel,red]=skins[i],p=group();
 if(i===12){
  // Golden eight-ray sun with a sapphire set into both faces.
  gem(p,steel,0,0,0,.886,.886,.886,1);
  tor(p,gold,0,0,0,.802,.11).rotation.x=0;
  for(let j=0;j<8;j++){
   const t=j*TAU/8;
   rod(p,gold,[.623*cos(t),.623*sin(t),0],[1.313*cos(t),1.313*sin(t),0],.365,0,4);
   rod(p,ice,[.813*cos(t),.813*sin(t),.178],[1.27*cos(t),1.27*sin(t),.022],.091,0,4)
  }
  for(let dir of [-1,1]){
   tor(p,blue,0,0,dir*.599,.526,.112).rotation.x=0;
   tor(p,gold,0,0,dir*.727,.371,.079).rotation.x=0;
   rod(p,ice,[0,0,.66*dir],[0,0,1.141*dir],.355,0,6)
  }
 }else if(i===13){
  // Swept fins on two offset rows with a pearl on either pole.
  orb(p,navy,0,0,0,.863,.863,.863,18);
  tor(p,gold,0,0,0,.848,.062);
  for(let dir of [-1,1]){
   for(let j=0;j<6;j++){
    const t=j*TAU/6+dir*.244;
    const v=[cos(t)*.61,.245*dir,sin(t)*.61];
    const tip=[cos(t+.314)*1.144,.571*dir,sin(t+.314)*1.144];
    rod(p,blue,v,tip,.322,0,4);
    rod(p,ice,[v[0],.521*dir,v[2]],tip,.146,0,4)
   }
   tor(p,red,0,.751*dir,0,.37,.096);
   orb(p,white,0,.832*dir,0,.295)
  }
 }else if(i===14){
  // A forged clinker core with hexagonal obsidian teeth and hot seams.
  gem(p,blue,0,0,0,.91);
  for(const arr of [[1,1,0],[1,0,1],[0,1,1]])for(const x of [-1,1])for(const y of [-1,1]){
   let signs=[x,y];const v=arr.map(c=>c?signs.pop()*Math.SQRT1_2:0);
   const at=d=>v.map(c=>c*d);
   rod(p,navy,at(.58),at(.896),.349,.304,6);
   rod(p,gold,at(.894),at(.961),.305,.267,6);
   rod(p,steel,at(.953),at(1.267),.264,.077,6);
   gem(p,ice,...at(1.259),.075)
  }
 }else{
  // Three layers of petals and an amber seed cluster.
  gem(p,navy,0,0,0,.834,.834,.834,1);
  for(let row of [-1,0,1])for(let j=0;j<8;j++){
   const a=j*PI/4+(row===0?0:PI/8);
   const n=[cos(a)*(row?.709:1),row*.705,sin(a)*(row?.709:1)];
   const pt=d=>n.map(k=>k*d);
   const tip=row?1.167:1.313;
   rod(p,row?blue:steel,pt(.578),pt(.907),.221,.314,5);
   rod(p,row?0xffbed8:blue,pt(.895),pt(tip),.315,0,5)
  }
  for(const d of [-1,1]){
   tor(p,gold,0,.826*d,0,.302,.069);
   gem(p,ice,0,.92*d,0,.245)
  }
 }
 return bake(p)
}
function makeFlail(i){
 if(i>=12)return ceremonialFlail(i);
 let [,blue,ice,gold,navy,steel]=skins[i],p=group();
 gem(p,navy,0,0,0,.886,.886,.886,1);
 for(let j=0;j<3;j++){let b=tor(p,blue,0,0,0,.852,.05);if(j==1)b.rotation.x=0;if(j==2)b.rotation.z=PI/2}
 for(let j=0;j<14;j++){
  let v=j<8?[j&1?1:-1,j&2?1:-1,j&4?1:-1].map(k=>k*.57735):[0,1,2].map(k=>k==Math.floor((j-8)/2)?(j%2?1:-1):0);
  rod(p,gold,v.map(k=>k*.756),v.map(k=>k*.916),.265,.218,8);
  if(i===7&&j>=8)gem(p,blue,...v.map(k=>k*.993),.197);
  else if(i===11&&j<8)rod(p,ice,v.map(k=>k*.9),v.map(k=>k*1.332),.219,0,4);
  else rod(p,j<8?steel:gold,v.map(k=>k*.9),v.map(k=>k*(j<8?1.332:1.19)),.219,0,6)
 }
 return bake(p)
}
const flails=skins.map((_,i)=>makeFlail(i));
let link=group();tor(link,0x344363,0,0,0,.081,.034,10).scale.x*=1.5;bake(link);
function makeChain(p){let m=new T.InstancedMesh(link.children[0].geometry,painted,56);p.add(m);m.frustumCulled=false;return m}
let dummy=new T.Object3D();
function chain(m,a,b,sag,sc=1){
 let dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,L=hypot(dx,dy,dz),n=clamp(Math.ceil((L+sag*.65)/(.16*sc)),2,56);
 m.count=n;let u=new T.Vector3(1,0,0),w=new T.Vector3();
 for(let j=0;j<n;j++){let f=(j+.5)/n;dummy.position.set(a.x+f*dx,a.y+f*dy-sag*sin(f*PI),a.z+f*dz);dummy.quaternion.setFromUnitVectors(u,w.set(dx,dy-sag*PI*cos(f*PI),dz).normalize());dummy.rotateX(j%2?1.33:.07);dummy.scale.set(max(sc,L/n/.164),sc,sc);dummy.updateMatrix();m.setMatrixAt(j,dummy.matrix)}
 m.instanceMatrix.needsUpdate=true
}
function pine(){
 let p=group();cyl(p,0x874529,0,.9,0,.195,.29,1.8,7);
 for(let i=0;i<3;i++)cyl(p,[0x116655,0x15816a,0x3fa054][i],0,1.6+i*.83,0,0,1.32-i*.23,2.15,9);return bake(p)
}
function oak(colors){
 let p=group();cyl(p,0x84462d,0,1.33,0,.225,.43,2.66,8);
 for(let i=0;i<6;i++){let x=sin(i*2.4)*1.02,z=cos(i*2.4)*1.02;
 rod(p,0x84462d,[0,1.43,0],[x,2.59,z],.129,.118);
 gem(p,colors[i%3],x,2.73+sin(i*8.2)*.3,z,1.18,1.11,1.15,1)}
 gem(p,colors[2],0,3.77,0,1.51,1.42,1.55,1);return bake(p)
}
let trees=[pine(),oak([0x67ab27,0x77c134,0xb8d93a]),oak([0xd95023,0xf78321,0xffaf27])];
function house(roof){
 let p=group(),wood=0x803f22,cream=0xffe4a3;
 box(p,cream,0,1.55,0,4,3.1,3.5);box(p,0x8a7e77,0,.27,0,4.28,.56,3.78);
 for(let s of [-1,1]){
  box(p,wood,1.93*s,1.78,1.72,.18,2.95,.24);box(p,wood,1.93*s,1.78,-1.72,.18,2.95,.24);
  box(p,wood,s*1.94,2.81,0,.16,.21,3.8);
  for(let i=0;i<5;i++){
   let r=box(p,i===4?wood:roof,s*(.34+i*.48),4.88-i*.46,0,.899,.185,4.54);r.rotation.z=-s*.77;
   box(p,cream,0,3.1+i*.391,0,4-i*.8,.51,3.5)
  }
  box(p,wood,1.21*s,1.69,1.76,.877,1,.11);box(p,0xffb334,1.21*s,1.69,1.82,.661,.785,.09);
  box(p,wood,1.21*s,1.69,1.88,.056,.81,.042);box(p,wood,1.21*s,1.69,1.88,.71,.067,.042);
  box(p,wood,1.21*s,1.16,1.88,1,.117,.39);
  box(p,wood,1.978*s,1.89,0,.14,1,1.35);box(p,0xffb334,2.06*s,1.89,0,.1,.78,1.1);
  box(p,wood,2.14*s,1.89,0,.06,.88,.1);
  box(p,wood,s*1.1,4.02,1.842,.188,3.19,.17).rotation.z=s*.81
 }
 box(p,wood,0,2.92,1.774,4.3,.22,.21);box(p,wood,0,4,1.799,.197,2.11,.153);
 box(p,0x563325,0,1,1.821,1.115,2,.198);box(p,0xb45b27,0,.97,1.938,.85,1.87,.12);
 orb(p,0xffc13d,.289,1,2.023,.089);box(p,0xa14a33,1.451,4.18,-1,.64,2,.63);box(p,0x6f423b,1.451,5.14,-1,.789,.28,.79);
 return bake(p)
}
function turret(){
 let p=group();cyl(p,0xeadab8,0,4,0,1.883,2.2,8,12);cyl(p,0x8b746a,0,7,0,2.15,2.15,.32);
 for(let i=0;i<8;i++){let a=i*PI/4;box(p,0x293247,sin(a)*1.948,5.67,cos(a)*1.948,.559,1.717,.241,a)}
 for(let j=0;j<3;j++)cyl(p,[0x1a519a,0x1767bd,0x2c83d5][j],0,9.06+1.74*j,0,.81-j*.4,2.66-.83*j,2.43);
 cyl(p,0x974325,0,14.58,0,.047,.056,2.15);box(p,0xef3633,.816,15,0,1.631,.78,.066);orb(p,0xffaf12,0,13.8,0,.26);return bake(p)
}
let huts=[house(0x137ec2),house(0xe95729),house(0x119a85)],tower=turret();
function crate(barrel=false,bomb=false){
 let p=group(),wood=bomb?0xe93027:0xc26422,rim=bomb?0x482b3a:0x704024;
 if(barrel){
  cyl(p,wood,0,.622,0,.526,.526,1.22);
  for(let h of [.179,1.056])cyl(p,rim,0,h,0,.566,.566,.147);
  cyl(p,0xffac47,0,1.246,0,.499,.499,.053);tor(p,rim,0,1.271,0,.487,.045);
  if(bomb){for(let s of [-1,1])box(p,white,0,.599,.538,.131,.901,.065).rotation.z=s*.783;rod(p,dark,[0,1.24,0],[.1,1.59,0],.065);gem(p,0xffde41,.099,1.589,0,.133)}
 }else{
  box(p,wood,0,.617,0,1.17,1.19,1.17);
  for(let s of [-1,1]){
   for(let t of [-1,1]){
    box(p,0xffad48,.55*s,.62,.55*t,.17,1.245,.17);
    box(p,0xf49a39,0,.62+s*.532,t*.571,1.216,.164,.142);box(p,0xf49a39,t*.571,.62+s*.532,0,.142,.164,1.216);
   }
   box(p,0xffb550,0,.602,s*.599,.155,1.369,.085).rotation.z=.78
  }
  box(p,0xffc560,0,1.213,0,1.48,.114,.189,.78);
 }
 return bake(p)
}
function slime(){
 let p=group();orb(p,0xfc8127,0,.51,0,.75,.61,.682);orb(p,0xffc851,0,.371,.382,.531,.317,.365);
 for(let s of [-1,1]){orb(p,dark,s*.228,.623,.641,.06,.098,.048);orb(p,white,s*.23,.663,.671,.025);orb(p,0xfe5431,s*.397,.485,.558,.098,.046,.059)}
 orb(p,0x67ab22,-.16,1.142,0,.32,.1,.165).rotation.z=-.43;orb(p,0x96d727,.145,1.163,0,.27,.099,.175).rotation.z=.68;
 return bake(p)
}
function crystal(){
 let p=group();for(let i=-1;i<=1;i++){let q=group(p,i*.364,0,0);q.rotation.z=-i*.39;
 let h=i?.85:1.35;cyl(q,0x913bf0,0,h/2,0,.314,.254,h,5);cyl(q,0xf583ff,0,h+.279,0,0,.314,.56,5)}
 return bake(p)
}
function magnet(){
 let p=group();cyl(p,0x484265,0,.177,0,.915,1.01,.352,8);
 cyl(p,0x27294c,0,.84,0,.539,.739,1.157,8);
 for(let y of [.364,1.212])cyl(p,0x00f9ff,0,y,0,.79,.79,.112,8);
 for(let s of [-1,1]){box(p,0x443684,.557*s,1.68,0,.347,.969,.482);box(p,0x59ffff,.557*s,2.189,0,.352,.332,.49)}
 let q=put(p,new T.OctahedronGeometry(.423),0x00ffff,0,1.97,0,1,1.7,1);
 return bake(p)
}
const objects=[crate(),crate(true),crate(true,true),slime(),crystal()],pole=magnet();
const field=group(scene),arena=group(field),backdrop=group(scene),lobby=group(scene);
const R=58,pillars=[];
for(let i=0;i<6;i++){let a=i*PI/3+.45;pillars.push({x:cos(a)*17,z:sin(a)*17})}
let environment=[],scenery=[];
function decorate(p,model,x,z,s,a,r){
 let copy=stamp(p,model,x,0,z,s,a);if(p===arena)scenery.push({copy,x,z,r:r*s,house:huts.includes(model)});environment.push([x,z,r*s])
}
for(let i=0;i<75;i++){
 let a=i*2.4,d=rand(39,53);
 decorate(backdrop,pick(trees),cos(a)*d,sin(a)*d,rand(.7,2.2),i,2.3)
}
for(let i=0;i<17;i++){
 let a=i*TAU/17;
 decorate(backdrop,i%4?pick(huts):tower,cos(a)*43,sin(a)*43,rand(1.09,1.63),-a-PI/2,4)
}
let decor=group(arena);
for(let i=0;i<44;i++){
 let a=i*TAU/44,x=cos(a)*34.1,z=sin(a)*34.1;
 for(let j of [.48,1.01])box(decor,0xb46736,x,j,z,4.93,.191,.179,-a+PI/2);
 box(decor,0x854a2c,x, .693,z,.318,1.38,.328,-a);
 if(!(i%4)){cyl(decor,0x844128,x,1.96,z,.063,.081,3.92);orb(decor,0xffbb25,x,3.99,z,.135);box(decor,i%8?0xe83e38:0x246de3,x+.733,3.32,z,1.45,.892,.075)}
}
// Two staggered belts with open approaches between the six magnets.
// The centre is clear. Keep a small patch open for the first throw in the south.
for(let i=0;i<18;i++){
 const a=i*TAU/18+.163,d=i%3===0?25.45:rand(27.5,30.6);
 const house=i%3===0;
 decorate(arena,house?pick(huts):pick(trees),cos(a)*d,sin(a)*d,house?.78:.77,-a-PI/2,house?3.2:1.97)
}
for(let i=0;i<12;i++){
 const a=i*TAU/12+.24,d=rand(20.6,22.35);
 if(abs(a-PI/2)<.33)continue;
 decorate(arena,trees[i%3],cos(a)*d,sin(a)*d,.69,i,1.87)
}
for(let i=0;i<310;i++){
 let x=rand(-34,34),z=rand(-34,34);if(hypot(x,z)>34)continue;
 for(let j of [-1,0,1])rod(decor,pick([0x599d32,0x87c031,0x419634]),[x+j*.13,0,z],[x+j*.23,rand(.133,.39),z],.092,0,4);
 if(i%3===0)for(let j=0;j<4;j++)gem(decor,pick([0xfffaac,0xff9fac,0xffffff]),x+rand(-.6,.6),.193,z+rand(-.37,.37),.115,.113,.115)
}
bake(decor);
const floorMap=texture(2048,(c,n)=>{
 c.translate(n/2,n/2);c.scale(n/84,n/84);
 c.fillStyle='#8dca50';c.fillRect(-44,-44,88,88);
 function dot(x,z,r,color,h=r){c.fillStyle=color;c.beginPath();c.ellipse(x,z,r,h,0,0,TAU);c.fill()}
 function path(w,col){
 c.beginPath();c.arc(0,0,12.7,0,TAU);c.moveTo(27,0);c.arc(0,0,27,0,TAU);
 for(let i=0;i<6;i++){let a=i*PI/3+.16;c.moveTo(0,0);c.lineTo(37*cos(a),37*sin(a))}
 c.lineWidth=w;c.strokeStyle=col;c.stroke()}
 path(4.92,'#a8cb57');path(4.13,'#e6ba70');path(3.81,'#f0c983');
 // Inlaid sun compass in the open square, echoed by the minimap.
 c.beginPath();c.arc(0,0,17,0,TAU);c.lineWidth=.12;c.strokeStyle='#ffed9977';c.stroke();
 for(let i=0;i<36;i++){
  const a=i*TAU/36+.45;
  if(i%6===0)continue;
  c.save();c.rotate(a);c.translate(17,0);c.rotate(Math.PI/4);
  c.fillStyle='#fff4a5bb';c.fillRect(-.14,-.14,.28,.28);c.restore()
 }
 dot(0,0,5.1,'#cba468');dot(0,0,4.78,'#ffe0a0');dot(0,0,4.31,'#dfb57c');
 for(let i=0;i<12;i++){
  c.save();c.rotate(i*PI/6);
  c.beginPath();c.moveTo(1.22,-.39);c.lineTo(i%2?3.08:4,0);c.lineTo(1.22,.39);c.closePath();
  c.fillStyle=i%2?'#efc986':'#f5d592';c.fill();c.restore()
 }
 dot(0,0,1.58,'#f8d28b');dot(0,0,1.32,'#d8ac6c');dot(0,0,.99,'#ffdf97');
 for(let i=0;i<12000;i++){let x=rand(-37,37),z=rand(-37,37),r=rand(.034,.431);dot(x,z,r,pick(['#6f701116','#fffc9621','#ffffd328','#78772a18']),r*.58)}
 for(let i=0;i<320;i++){let a=i*2.4,d=pick([12.7,27])+rand(-1.8,1.8),x=cos(a)*d,z=sin(a)*d,r=rand(.14,.489);dot(x,z+.07,r,'#c59a69',r*.65);dot(x,z,r,'#f8da9b',r*.65)}
 for(let [x,z,r] of environment){
 let g=c.createRadialGradient(x,z,0,x,z,r*1.39);g.addColorStop(0,'#2d353a9f');g.addColorStop(.74,'#1843335c');g.addColorStop(1,'#26322600');dot(x,z,r*1.39,g)}
});
let floor=put(arena,new T.PlaneGeometry(84,84),new T.MeshBasicMaterial({map:floorMap}),0,0,0);floor.rotation.x=-PI/2;
for(let a of pillars){
 stamp(arena,pole,a.x,0,a.z);shadow(arena,a.x,a.z,1.52);let ring=tor(arena,plain(0x97ffff,.8),a.x,.05,a.z,2.51,.055,44);
 a.orb=ring
}
for(let i=0;i<25;i++){
 let a=TAU*i/25;gem(backdrop,pick([0x407e96,0x5489a1,0x736da1]),sin(a)*71,-2,cos(a)*71,13,rand(10,28),16)
}
// Close-up hero on the rampart overlooking the village

 const kMap=R/34;
 arena.scale.setScalar(kMap);backdrop.scale.setScalar(kMap);
 for(const p of pillars){p.x*=kMap;p.z*=kMap;p.orb.scale.multiplyScalar(1/kMap)}
 for(const row of environment)for(let i=0;i<3;i++)row[i]*=kMap;
 for(const tree of scenery){tree.x*=kMap;tree.z*=kMap;tree.r*=kMap}
 const stage=group(lobby);
cyl(stage,0x8194ab,0,-.386,0,2.711,2.76,.76,32);
cyl(stage,0x404d69,0,-.411,0,2.798,2.786,.13,32);
tor(stage,0xf9be49,0,.012,0,2.521,.043,64);
tor(stage,0x394768,0,.014,0,2.347,.027,64);
for(let i=0;i<20;i++)box(stage,0x465570,sin(i*PI/10)*2.427,.009,cos(i*PI/10)*2.427,.021,.019,.529,i*PI/10);
bake(stage);shadow(lobby,-.492,.033,1.15,.757);
let introChain=makeChain(lobby),introHero,introBall;
let introShadow=shadow(lobby,1.627,.39,1.041);
let village=group(lobby,0,-2.7,-3);
box(village,0x72b03b,0,-.25,0,85,.42,81);
for(let i=0;i<17;i++)stamp(village,pick(trees),rand(-22,22),0,rand(-18,-5),rand(.8,1.44),i);
for(let i=-3;i<4;i++)stamp(village,pick(huts),i*6,0,-11-abs(i)*2,1,i*.39);
for(let i of [-12,-5,9,16])stamp(village,tower,i,0,-22,1.11,i);
for(let i=0;i<5;i++)gem(village,0xffffff,rand(-31,26),rand(6,13),-42,6,1.33,2,1);
function dress(i){
 if(introHero){lobby.remove(introHero.o,introBall);introHero.o.traverse(o=>{if(o.isMesh)o.geometry.dispose()})}
 introHero=buildKnight(i);lobby.add(introHero.o);introBall=stamp(lobby,flails[i],1.59,1,.36,.79)
}
function portrait(t,aspect,small){
 let {o,head,body,arms}=introHero;
 o.position.x=-.532;o.rotation.y=-.23+sin(t*.65)*.078;body.position.y=.035*sin(t*2.5);
 head.rotation.x=.056*sin(t*2.5);head.rotation.y=-.09+sin(t)*.102;
 arms[1].rotation.z=1.09;arms[1].rotation.x=-.72;arms[0].rotation.z=-.32;arms[0].rotation.x=-.481;
 introBall.position.set(1.406,.981+.075*sin(t*2),.38);introBall.rotation.set(.292+t*.12,.419+t*.23,.15);
 chain(introChain,new T.Vector3(.282,.824+body.position.y,.49),introBall.position,.434,1.37);
 let y=small?1.48:1.34,d=small?max(9.26,7.93/aspect):max(6.69,14.28/aspect);
 lens.position.set(0,y+d*.23,d);fog.density=.401/d;lens.lookAt(0,y,0);lens.aspect=aspect;
 lens.setViewOffset(1000*aspect,1000,small?0:-193*aspect,small?247:0,1000*aspect,1000);
}

// Pickups have separate silhouettes so ordinary shards, bounties and health read at a glance.
function makeBounty(){
 const p=group();
 point(cyl(p,0xb1550b,0,0,0,1,1,.28,20),0,0,1);
 for(const s of [-1,1]){
  point(cyl(p,0xffab06,0,0,s*.15,.89,.89,.047,20),0,0,1);
  tor(p,0xffe851,0,0,s*.155,.848,.104,20).rotation.x=0;
  box(p,0xbd5104,0,-.055,s*.19,.759,.759,.05).rotation.z=PI/4;
  box(p,0xfff799,0,.047,s*.229,.67,.67,.057).rotation.z=PI/4
 }
 return bake(p,lit).children[0].geometry
}
function makeHeart(){
 const p=group(),shape=new T.Shape();
 shape.moveTo(0,-.61);
 for(const s of [1,-1]){
  if(s===1){
   shape.bezierCurveTo(.12,-.49,.68,-.108,.68,.233);
   shape.bezierCurveTo(.68,.63,.225,.727,0,.41)
  }else{
   shape.bezierCurveTo(-.225,.727,-.68,.63,-.68,.233);
   shape.bezierCurveTo(-.68,-.108,-.12,-.49,0,-.61)
  }
 }
 const g=new T.ExtrudeGeometry(shape,{depth:.157,bevelSegments:3,bevelThickness:.07,bevelSize:.068,curveSegments:10});
 put(p,g,0x911642,0,-.03,-.23,1.13,1.13,.89);
 put(p,g,0xffeee0,0,0,-.132,1.087,1.087,.917);
 put(p,g,0xfe1746,0,0,-.027,.96,.96,1);
 box(p,0xffffff,0,.06,.222,.16,.58,.076);
 box(p,0xffffff,0,.06,.224,.58,.16,.076);
 orb(p,0xffb1c2,-.355,.397,.196,.125,.057,.044).rotation.z=.46;
 return bake(p)
}
