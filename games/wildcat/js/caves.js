// World Engineer: caves, landmarks, finds.
// ---- natural caves (frontier worlds only). Each is a chamber and the tunnels that lead to it.
// r: half width, h: half height, d: depth of the middle below the ground. path: [x,z,depth] points; depth 0 or less opens to the sky.
const CAVES=[
  {n:'Whisper Hollow',x:101,z:113,d:10,r:6,h:3.6,path:[[105,112,10],[111,116,12],[116,115,14]]},
  {n:'The Old Throat',x:96,z:52,d:12,r:6.5,h:4,path:[[118,62,-1],[108,57,7],[101,53,13]]},
  {n:'Salt Well',x:40,z:42,d:14,r:8,h:4.5,path:[[66,38,-1],[58,44,4],[50,46,10],[43,43,16]]},
  {n:'Tar Gallery',x:58,z:146,d:15,r:7,h:4,path:[[30,140,-1],[40,137,5],[49,140,11],[57,145,16]]},
  {n:'Fox Den',x:160,z:138,d:9,r:5,h:3.2,path:[[144,130,-1],[150,134,4],[156,137,9.5]]},
  {n:'Deep Choir',x:138,z:107,d:25,r:9,h:5.5,path:[[138,107,25],[143,102,28]]},
  {n:'Lantern Rift',x:54,z:84,d:22,r:6,h:5,path:[[54,84,22],[52,89,23]]},
  {n:'Under Choir',x:104,z:140,d:24,r:7,h:4,path:[[104,140,24],[100,144,26],[97,147,28]]},
];
// a rough-walled hollow: an ellipsoid whose surface is broken up by noise
function hollow(cx,cy,cz,r,ry,rough){const m=rough+2;
  for(let y=Math.max(3,Math.floor(cy-ry-m));y<=Math.min(NY-1,Math.ceil(cy+ry+m));y++)for(let z=Math.max(1,Math.floor(cz-r-m));z<=Math.min(NZ-2,Math.ceil(cz+r+m));z++)for(let x=Math.max(1,Math.floor(cx-r-m));x<=Math.min(NX-2,Math.ceil(cx+r+m));x++){
    const q=Math.hypot((x-cx)/r,(y-cy)/ry,(z-cz)/r),f=(q-1)*Math.min(r,ry)+(noise(x*.34,y*.5,z*.34)-.5)*rough*2,i=vi(x,y,z),v=clamp(f*DS,-127,127);if(v<vox[i])vox[i]=v}}
// hollow out every cave; called by genWorld before the oil pools are cut
function genCaves(){
  for(const c of CAVES){c.y=surf(c.x,c.z)-c.d;
    hollow(c.x,c.y,c.z,c.r,c.h,1.3);
    for(let i=0;i<4;i++){const a=i*1.9+c.x,q=c.r*.62;hollow(c.x+Math.cos(a)*q,c.y-c.h*.2+(hash(i,c.x,91)-.4)*c.h*.5,c.z+Math.sin(a)*q,c.r*.55,c.h*.65,1)}
    const pts=c.path.map(([x,z,d])=>[x,surf(x,z)-d,z]);
    for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/1.1);
      for(let k=0;k<=n;k++){const t=k/n,x=lerp(a[0],b[0],t),y=lerp(a[1],b[1],t),z=lerp(a[2],b[2],t),r=2.25+noise(x*.25,y*.25,z*.25)*.8;hollow(x,y,z,r,r,.45)}}
    c.mouth=c.path[0][2]<=0?{x:c.path[0][0],z:c.path[0][1],y:surf(c.path[0][0],c.path[0][1]),a:Math.atan2(c.path[1][1]-c.path[0][1],c.path[1][0]-c.path[0][0])}:null}}
// the cave a point is inside, or null
const caveAt=(x,y,z)=>worldGen<2?null:CAVES.find(c=>Math.hypot((x-c.x)/(c.r+1),(y-c.y)/(c.h+1),(z-c.z)/(c.r+1))<1)||null;

// ---- what grows and stands in the caves: stalagmites, glowing crystals, timber at the mouths
const caveG=new THREE.Group();let caveBits=[];
const CRYSTAL=['#4fe8d8','#b07cff','#ffb545','#6fe87a'];
// first rock found going up (dir 1) or down (dir -1) from a point in open air
function rockToward(x,y,z,dir){for(let i=0;i<60;i++){const q=y+dir*i*.25;if(dens(x,q,z)>0)return i?q:null}return null}
let glowTex=null;
function makeGlowTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,.55)');r.addColorStop(.35,'rgba(255,255,255,.18)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)}
function caveClear(){for(const m of[...caveG.children]){caveG.remove(m);m.geometry?.dispose()}caveBits=[]}
function caveDecor(){caveClear();if(!caveG.parent)scene.add(caveG);if(worldGen<2)return;
  const spikes=[],gems=[],glows=[],q=new THREE.Quaternion(),m=new THREE.Matrix4(),e=new THREE.Euler(),sc=new THREE.Vector3(),col=new THREE.Color();
  CAVES.forEach((c,ci)=>{const hue=CRYSTAL[ci%CRYSTAL.length];
    for(let i=0;i<70;i++){const a=hash(i,ci,101)*TAU,d=Math.sqrt(hash(i,ci,102))*c.r*1.05,x=c.x+Math.cos(a)*d,z=c.z+Math.sin(a)*d,up=hash(i,ci,103)<.55,y=rockToward(x,c.y,z,up?1:-1);if(y===null)continue;
      const h=(up?.5:.35)+Math.pow(hash(i,ci,104),2)*(up?1.9:1.4),w=.14+h*.13;spikes.push({x,y,z,up,h,w})}
    for(let k=0;k<6;k++){const a=k*TAU/6+hash(k,ci,105),d=c.r*(.55+hash(k,ci,106)*.45),x=c.x+Math.cos(a)*d,z=c.z+Math.sin(a)*d,y=rockToward(x,c.y,z,-1);if(y===null)continue;
      for(let i=0;i<6;i++){const h=.25+hash(i,k+ci*9,107)*(i?.55:1.1);gems.push({x:x+(hash(i,k,108)-.5)*.8*Math.min(1,i),y:y-.1,z:z+(hash(i,k,109)-.5)*.8*Math.min(1,i),h,rx:(hash(i,k,110)-.5)*1.1*Math.min(1,i),rz:(hash(i,k,111)-.5)*1.1*Math.min(1,i),c:hue})}
      glows.push({x,y:y+.5,z,c:hue})}});
  // dripstone: a turned profile with drip rings, leaning and lumpy, wet and pale
  const cone=new THREE.LatheGeometry([[1.25,-.04],[1,.03],[.74,.12],[.66,.17],[.7,.21],[.5,.33],[.43,.45],[.46,.5],[.3,.63],[.2,.76],[.22,.8],[.1,.9],[0,1]].map(v=>new THREE.Vector2(v[0],v[1])),10);
  {const p=cone.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+(noise(a*2.2,y*6,3)-.5)*.55;p.setXYZ(i,x*k+y*y*.22,y,z*k)}cone.computeVertexNormals()}
  const sm=new THREE.InstancedMesh(cone,pbrMat('ground/limestone',{space:'world',scale:1.1,wet:.75}),spikes.length);
  spikes.forEach((s,i)=>{m.compose(sc.set(s.x,s.y+(s.up?.15:-.15),s.z),q.setFromEuler(e.set(s.up?Math.PI:0,i,0)),new THREE.Vector3(s.w,s.h,s.w));sm.setMatrixAt(i,m);col.setScalar(.5+hash(i,3,118)*.35);col.b*=.9;sm.setColorAt(i,col);caveBits.push({mesh:sm,i,x:s.x,y:s.y+(s.up?.35:-.35),z:s.z})});
  const oct=new THREE.OctahedronGeometry(1,0);oct.scale(.17,.5,.17);oct.translate(0,.38,0);
  const gm=new THREE.InstancedMesh(oct,new THREE.MeshBasicMaterial({color:'#ffffff'}),gems.length);
  gems.forEach((g,i)=>{m.compose(sc.set(g.x,g.y,g.z),q.setFromEuler(e.set(g.rx,i*1.7,g.rz)),new THREE.Vector3(g.h,g.h,g.h));gm.setMatrixAt(i,m);gm.setColorAt(i,col.set(g.c).multiplyScalar(.75+hash(i,2,112)*.5));caveBits.push({mesh:gm,i,x:g.x,y:g.y-.3,z:g.z})});
  for(const mesh of[sm,gm]){mesh.frustumCulled=false;caveG.add(mesh)}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(glows.flatMap(g=>[g.x,g.y,g.z]),3));gg.setAttribute('color',new THREE.Float32BufferAttribute(glows.flatMap(g=>{col.set(g.c);return[col.r,col.g,col.b]}),3));
  const pt=new THREE.Points(gg,new THREE.PointsMaterial({size:4.2,map:glowTex??=makeGlowTex(),vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));pt.frustumCulled=false;caveG.add(pt);
  glows.forEach((g,i)=>caveBits.push({glow:pt,i,x:g.x,y:g.y-.9,z:g.z}));
  mouthDecor();caveSettle()}
// a timber frame and fallen rocks at each open mouth, so it reads as a way in (one batch of each)
function mouthDecor(){const open=CAVES.filter(c=>c.mouth);if(!open.length)return;
  const wood=mb().box(.34,4.2,.34,-2.5,1.4,0,'#7a5134').box(.34,4.2,.34,2.5,1.4,0,'#6d4830').box(6,.42,.44,0,3.55,0,'#8a5d3b').box(.2,1.9,.2,-1.95,2.95,0,'#6d4830',0,0,-.8).box(.2,1.9,.2,1.95,2.95,0,'#7a5134',0,0,.8).box(1.5,.7,.08,.3,3.05,.24,'#e3c64a').geo();
  wood.deleteAttribute('color'); // the colour would be read as shade
  const fr=new THREE.InstancedMesh(wood,pbrMat('other/planks',{space:'world',scale:.8,tint:'#c8b4a0'}),open.length),rk=new THREE.InstancedMesh(assetModel('world/rocks')?.boulder_b_0?.geometry||new THREE.IcosahedronGeometry(1,0),pbrMat('ground/cliff',{space:'world',scale:.45}),open.length*14),m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(),col=new THREE.Color();let n=0;
  open.forEach((c,j)=>{const o=c.mouth,ux=Math.cos(o.a),uz=Math.sin(o.a),at=(f,s)=>[o.x+ux*f-uz*s,o.z+uz*f+ux*s];
    const[fx,fz]=at(-2.2,0);fr.setMatrixAt(j,m.compose(v.set(fx,Math.min(o.y,surf(fx,fz)),fz),q.setFromEuler(e.set(0,Math.atan2(ux,uz),0)),sc.set(1,1,1)));
    for(let i=0;i<14;i++){const[x,z]=at(-3+hash(i,c.x,113)*8,(i%2?1:-1)*(3+hash(i,c.x,114)*1.6)),s=.35+Math.pow(hash(i,c.x,115),2)*.9,y=surf(x,z);if(dens(x,y-.6,z)<=0)continue;
      rk.setMatrixAt(n,m.compose(v.set(x,y+s*.2,z),q.setFromEuler(e.set(i,i*2,i*3)),sc.set(s,s,s)));rk.setColorAt(n,col.setScalar(.85+hash(i,c.x,116)*.4));n++}});
  rk.count=n;for(const o of[fr,rk]){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;caveG.add(o)}}
// drop anything whose footing has been dug away
function caveSettle(x0,y0,z0,r){let n=0;for(const b of caveBits){if(b.gone||(r!==undefined&&Math.hypot(b.x-x0,b.y-y0,b.z-z0)>r+1.5))continue;if(dens(b.x,b.y,b.z)>-.05)continue;
    b.gone=1;if(b.mesh){b.mesh.setMatrixAt(b.i,ZERO);b.mesh.instanceMatrix.needsUpdate=true}else{const p=b.glow.geometry.attributes.position;p.setY(b.i,-999);p.needsUpdate=true}}}
hook('boot',caveDecor);hook('world',caveDecor);hook('dig',(x,y,z,r)=>caveSettle(x,y,z,r));hook('load',()=>caveSettle());

// ---- finds: things worth walking or digging to. Each gives a little and tells a little.
// d: metres under the ground (buried: reached by digging). cave: lies on that cave's floor.
const FINDKINDS={
  derrick:{n:'Abandoned derrick',give:{casing:4,tube:8},solid:[[-2.1,-2.1,.45],[2.1,-2.1,.45],[-2.1,2.1,.45],[2.1,2.1,.45]]},
  crate:{n:'Supply crate',give:{tube:10,fitting:10},solid:[[0,0,.75]]},
  truck:{n:'Wrecked water truck',give:{motor:1,wire:12},solid:[[-1.4,0,1.1],[0,0,1.1],[1.5,0,1]]},
  cairn:{n:'Survey cairn',give:{copper:6},solid:[[0,0,.55]],survey:1},
  meteor:{n:'Fallen star',give:{iron:25},solid:[[0,0,.8]],take:1},
  painting:{n:'Painted stone',give:{concrete:6},solid:[[-.6,0,.55],[.6,0,.55]]},
  fossil:{n:'Fossil',give:{limestone:20},take:1},
  geode:{n:'Geode',give:{armcable:2},take:1},
  strongbox:{n:'Buried strongbox',give:{girder:2,charge:4},take:1},
};
const F=(k,x,z,story,o={})=>({k,x,z,story,...o});
const FINDS=[
  F('crate',107,86.5,'Stencilled on the lid: "Field party two. Back Friday." It does not say which Friday.'),
  F('derrick',150,116,'They stopped at eleven metres. The log says the drill bit came up wet, and then nothing more.'),
  F('derrick',38,102,'A boot, a mug and a pay stub. Somebody left in a hurry, or meant to come back.'),
  F('derrick',172,50,'Built right on the canyon lip. You can see every pool from here if you know where to look.'),
  F('crate',74,56,'"Spare fittings. Do NOT leave in the sun." It has been in the sun for years.'),
  F('crate',162,148,'A crate packed with straw and iron stock, and a note: "For whoever digs next."'),
  F('truck',52,50,'The lake was dry even then. The driver painted a fish on the door anyway.'),
  F('truck',122,160,'Both axles broken and the keys still in. The tar flats take what stops moving.'),
  F('meteor',24,46,'Heavy, pitted and warm from the sun. It came further than any of us.',{y0:0}),
  F('cairn',124,73,'"Survey point 7. Black seep to the south-east, smells strong." The bearing still holds.'),
  F('cairn',56,107,'"Survey point 2. Dig where the ground sulks." Good advice, if vague.'),
  F('painting',146,27,'Ochre figures around a black circle, arms raised. You are not the first to find oil here.'),
  F('painting',20,128,'A long row of handprints, the last one smaller than the rest.'),
  F('fossil',109,108,'A coiled shell as wide as your arm. All this was the floor of a sea, and the oil is what is left of it.',{d:6}),
  F('fossil',74,104,'The rib cage of something with too many ribs.',{d:7}),
  F('fossil',0,0,'A fern pressed flat and black. It was green about three hundred million years ago.',{cave:'Deep Choir'}),
  F('geode',96,105,'It rang when your shovel hit it. Violet inside.',{d:4}),
  F('geode',0,0,'Crystals as long as fingers, growing in the dark with nobody watching.',{cave:'Salt Well'}),
  F('geode',0,0,'This one hums faintly when you hold it. Or that is your lamp.',{cave:'Lantern Rift'}),
  F('geode',0,0,'Green glass teeth around a hollow the size of your head.',{cave:'Whisper Hollow'}),
  F('strongbox',0,0,'Payroll for a company that no longer exists. The tools inside still do.',{cave:'Tar Gallery'}),
  F('strongbox',66,122,'Someone buried this and drew no map. Until now it worked.',{d:5}),
  F('crate',0,0,'Lamp oil, rope and a half-eaten tin. An explorer got this far.',{cave:'Fox Den'}),
  F('crate',0,0,'The label reads "Return to Field Office". The field office is not there any more.',{cave:'The Old Throat'}),
].map((f,i)=>({...f,id:i,y:0,taken:false,hidden:false}));

// the model of each kind, built once per find; `loot` disappears or changes once taken
function findModel(f){const body=mb(),loot=mb(),K=f.k,h=i=>hash(f.id,i,131);
  if(K==='derrick'){const wd='#6d4a35',rs='#8c4f38';for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]])body.bar([a*2.1,0,b*2.1],[a*.55,9,b*.55],.26,wd);
    for(let l=0;l<4;l++){const y0=l*2.2,y1=y0+2.2,w=y=>lerp(2.1,.55,y/9);for(const[s,c]of[[1,0],[0,1],[-1,0],[0,-1]]){const P=(t,y)=>s?[s*w(y),y,t*w(y)]:[t*w(y),y,c*w(y)];body.bar(P(-1,y0),P(1,y1),.09,rs);if(l<3||s>0)body.bar(P(-1,y1),P(1,y1),.12,wd)}}
    body.box(1.5,.18,1.5,0,9.05,0,wd).cyl(.45,.16,0,9.45,0,rs,{s:10,rx:Math.PI/2}).rod([0,9.4,0],[.2,3.2,.1],.04,'#2f2a28').bar([-3.4,.25,1],[-1.2,.35,2.9],.3,wd).cyl(.55,.9,-2.9,.45,-.6,'#7b3f34',{s:10}).cyl(.55,.9,3,.3,.9,'#3c6a66',{s:10,rz:Math.PI/2});
    loot.box(1,.6,.7,.3,.3,.2,'#b98a4e').box(1.04,.1,.74,.3,.45,.2,'#2f7f80')}
  else if(K==='crate'){body.box(1.3,.12,1,0,.06,0,'#8a5d3b').box(1.3,.75,.1,0,.45,.45,'#b98a4e').box(1.3,.75,.1,0,.45,-.45,'#b98a4e').box(.1,.75,1,.6,.45,0,'#a5773f').box(.1,.75,1,-.6,.45,0,'#a5773f').box(1.36,.1,.06,0,.35,.52,'#ff6a3d').box(.95,.7,.7,1.25,.35,-.2,'#a5773f',0,.5,0);
    loot.box(1.36,.14,1.06,0,.89,0,'#c99a5b').box(.2,.15,1.1,-.4,.9,0,'#2f7f80').box(.2,.15,1.1,.4,.9,0,'#2f7f80')}
  else if(K==='truck'){body.box(1.5,1.3,1.9,1.45,1.2,0,'#2f7f80').box(1.1,.6,1.8,2.6,.85,0,'#2f7f80').box(.05,.55,1.5,2.22,1.55,0,'#2a3438').box(3.9,.25,1.3,0,.65,0,'#4a3a34').cyl(.92,2.5,-.8,1.6,0,'#c4785a',{s:12,rz:Math.PI/2}).cyl(.95,.14,-1.5,1.6,0,'#8c4f38',{s:12,rz:Math.PI/2}).cyl(.95,.14,0,1.6,0,'#8c4f38',{s:12,rz:Math.PI/2}).box(.5,.3,.04,1.4,1.15,.97,'#e8e0c8');
    for(const[x,z,t]of[[2.3,1,0],[2.3,-1,0],[-1.6,1,0],[-.6,-1,0]])body.cyl(.55,.42,x,.45,z,'#27232a',{s:12,rx:Math.PI/2}).cyl(.22,.46,x,.45,z,'#8d8a86',{s:8,rx:Math.PI/2});
    body.cyl(.55,.4,-2.6,.2,1.7,'#27232a',{s:12});loot.box(.8,.5,.6,.2,1.05,1.05,'#e3c64a').box(.5,.12,.3,.2,1.36,1.05,'#2a2a2e')}
  else if(K==='cairn'){for(let i=0;i<5;i++){const s=.62-i*.09;body.ico(s,h(i)*.14-.07,i*.36+.22,h(i+9)*.14-.07,i%2?'#a4785a':'#8d6a55')}body.cyl(.035,1.5,0,2.6,0,'#6d4a35',{s:6}).box(.75,.42,.03,.4,3.1,0,'#ff6a3d');loot.box(.42,.14,.3,.55,.09,.35,'#e8e0c8',0,.6,0).box(.44,.04,.32,.55,.17,.35,'#2f7f80',0,.6,0)}
  else if(K==='meteor'){loot.ico(.8,0,.55,0,'#3b3440').ico(.45,.45,.75,.2,'#4d4450').ico(.3,-.5,.4,-.25,'#8c6a9a').ico(.16,.15,1.2,0,'#ff9a5a');for(let i=0;i<11;i++){const a=i*TAU/11;body.ico(.2+h(i)*.22,Math.cos(a)*(1.8+h(i+20)*.5),.06,Math.sin(a)*(1.8+h(i+20)*.5),'#5a4a48')}}
  else if(K==='painting'){body.box(2.5,2.3,.6,0,1.1,0,'#d6a875',0,0,.04).box(1.9,.7,.72,.1,2.45,0,'#c4694a',0,0,-.07).ico(.6,-1.4,.3,.1,'#a4785a').ico(.45,1.5,.2,.2,'#8d6a55').cyl(.34,.02,0,1.25,.32,'#1b1416',{s:12,rx:Math.PI/2});
    for(const[x,y]of[[-.75,1.35],[.75,1.3],[-.45,.62],[.5,.66],[0,1.98]])body.box(.09,.26,.02,x,y,.31,'#8f2f22').box(.06,.24,.02,x-.11,y+.18,.31,'#8f2f22',0,0,.75).box(.06,.24,.02,x+.11,y+.18,.31,'#8f2f22',0,0,-.75).box(.06,.2,.02,x-.07,y-.2,.31,'#8f2f22',0,0,-.45).box(.06,.2,.02,x+.07,y-.2,.31,'#8f2f22',0,0,.45).cyl(.075,.02,x,y+.21,.31,'#8f2f22',{s:8,rx:Math.PI/2})}
  else if(K==='fossil'){for(let i=0;i<30;i++){const t=i/30,a=t*TAU*2.3,r=.08+t*.62;loot.ico(.05+t*.12,Math.cos(a)*r,.24,Math.sin(a)*r*.9,i%2?'#e8dcc0':'#cdbd9a')}loot.box(1.7,.2,1.5,0,.1,0,'#8d7a66')}
  else if(K==='geode'){loot.ico(.5,0,.35,0,'#6f625c');for(let i=0;i<9;i++){const a=i*TAU/9,r=i?.22:0;loot.add(new THREE.ConeGeometry(.07,.28+h(i)*.3,5),Math.cos(a)*r,.72+h(i)*.08,Math.sin(a)*r,i%3?'#b07cff':'#e6d2ff')}}
  else if(K==='strongbox'){loot.box(1.1,.6,.7,0,.3,0,'#2f7f80').cyl(.35,1.1,0,.6,0,'#277072',{s:10,rz:Math.PI/2}).box(.08,.66,.74,-.35,.33,0,'#d8b24a').box(.08,.66,.74,.35,.33,0,'#d8b24a').box(.18,.24,.06,0,.5,.37,'#e3c64a')}
  const g=new THREE.Group(),add=m=>{if(!m.g&&!m.parts&&!m.list){}const geo=m.geo();if(!geo)return null;const o=new THREE.Mesh(geo,metal);o.castShadow=o.receiveShadow=true;g.add(o);return o};
  if(!['fossil','geode','strongbox'].includes(K))add(body);g.userData.loot=add(loot);return g}
const findG=new THREE.Group();
// put a find on the ground (or cave floor, or its burial depth)
function findPlace(f){if(f.cave){const c=CAVES.find(c=>c.n===f.cave);if(worldGen<2){f.hidden=true;return}const a=f.id*2.1,d=c.r*.45;f.x=c.x+Math.cos(a)*d;f.z=c.z+Math.sin(a)*d;const y=rockToward(f.x,c.y,f.z,-1);f.y=y===null?c.y-c.h:y}
  else if(f.d)f.y=surf(f.x,f.z)-f.d;
  else{let y=surf(f.x,f.z);while(y>3&&dens(f.x,y-.15,f.z)<0)y-=.2;while(y<NY-4&&dens(f.x,y+.1,f.z)>0)y+=.2;f.y=y}}
function findShow(f){const m=f.mesh;if(!m)return;m.visible=!f.hidden&&!(f.taken&&FINDKINDS[f.k].take&&f.k!=='meteor');const l=m.userData.loot;if(l)l.visible=!f.taken}
function findsBuild(){for(const m of[...findG.children]){findG.remove(m);m.traverse(o=>o.geometry?.dispose())}if(!findG.parent)scene.add(findG);
  for(const f of FINDS){f.hidden=false;f.taken=false;f.mesh=null;findPlace(f);if(f.hidden)continue;f.mesh=findModel(f);f.mesh.position.set(f.x,f.y,f.z);f.ry=f.k==='painting'?.3:hash(f.id,1,132)*TAU;f.mesh.rotation.y=f.ry;findG.add(f.mesh);findShow(f)}}
function findTake(f){if(f.taken||f.hidden)return;f.taken=true;const K=FINDKINDS[f.k];for(const k in K.give){give(k,K.give[k]);feed(k,K.give[k])}findShow(f);
  const got=Object.entries(K.give).map(([k,n])=>n+' '+ITEMS[k].n.toLowerCase()).join(', ');toast(K.n+': '+got,f.story);snd.unlock();hud();
  burst(f.x,f.y+1,f.z,24,{c:'#ffd97a',v:3,l:1,s:.16,g:5});
  if(K.survey){const p=POCKETS.filter(p=>!p.open).sort((a,b)=>Math.hypot(a.x-f.x,a.z-f.z)-Math.hypot(b.x-f.x,b.z-f.z))[0];if(p){marks=[{x:p.x,y:p.y,z:p.z,n:'Surveyed oil',sub:p.dep+' m deep',c:'#ff7a52',t:0}];drawMarks(true)}}
  fire('find',f)}
// buildings standing on a surface find cover it
function findCover(b){const d=BUILD[b.type];if(d.link)return;for(const f of FINDS)if(!f.d&&!f.cave&&!f.hidden&&Math.abs(b.y-f.y)<6&&Math.abs(b.x-f.x)<d.w/2+1.5&&Math.abs(b.z-f.z)<d.d/2+1.5){f.hidden=true;findShow(f)}}
let findT=0;
function findsTick(dt){if(mode!=='play'&&mode!=='panel')return;findT+=dt;const glint=findT>.45;if(glint)findT=0;
  for(const f of FINDS){if(f.hidden)continue;const K=FINDKINDS[f.k],dx=pl.x-f.x,dz=pl.z-f.z,d=Math.hypot(dx,dz);if(d>45)continue;
    if(K.solid&&d<5&&Math.abs(pl.y-f.y)<3){const c=Math.cos(f.ry),s=Math.sin(f.ry);for(const[ax,az,r]of K.solid){const x=f.x+ax*c+az*s,z=f.z-ax*s+az*c,ex=pl.x-x,ez=pl.z-z,l=Math.hypot(ex,ez),min=r+.38;if(l<min&&l>1e-3){pl.x=x+ex/l*min;pl.z=z+ez/l*min}}}
    if(f.taken)continue;
    if(glint&&!f.d&&d>5)part(f.x+(Math.random()-.5),f.y+(f.k==='derrick'?1.2:1)+Math.random(),f.z+(Math.random()-.5),0,.6,0,1.1,.16,.03,'#ffe39a',1,-.2)}}
hook('boot',findsBuild);hook('world',findsBuild);
// nothing far off or deep under ground is worth drawing
hook('late',()=>{const p=camera.position,below=surf(p.x,p.z)-p.y>2;for(const f of FINDS)if(f.mesh&&!f.hidden&&!(f.taken&&FINDKINDS[f.k].take&&f.k!=='meteor')){const d=Math.hypot(f.x-p.x,f.z-p.z);f.mesh.visible=f.d||f.cave?d<30:d<(f.k==='derrick'?190:80)}
  if(caveG.children.length){const near=below||CAVES.some(c=>Math.hypot(c.x-p.x,c.z-p.z)<34||c.mouth&&Math.hypot(c.mouth.x-p.x,c.mouth.z-p.z)<70);caveG.visible=near}});
hook('tick',findsTick);
hook('dig',(x,y,z,r)=>{for(const f of FINDS){if(f.hidden)continue;if(f.d){}else if(!f.cave&&Math.hypot(x-f.x,z-f.z)<r+3){findPlace(f);f.mesh.position.y=f.y}else if(f.cave&&Math.hypot(x-f.x,z-f.z)<r+2){const g=f.y;while(f.y>g-12&&dens(f.x,f.y-.15,f.z)<0)f.y-=.2;f.mesh.position.y=f.y}}});
hook('build',findCover);
hook('start',()=>{for(const b of blds)findCover(b)});
hook('save',x=>{x.finds=FINDS.filter(f=>f.taken).map(f=>f.id)});
hook('load',x=>{for(const f of FINDS){f.taken=(x.finds||[]).includes(f.id);if(f.mesh){if(!f.d&&!f.cave){findPlace(f);f.mesh.position.y=f.y}findShow(f)}}});
// room that plants and rocks must leave round a surface find
const findClear=(x,z)=>worldGen>1&&FINDS.some(f=>!f.d&&!f.cave&&Math.hypot(x-f.x,z-f.z)<(f.k==='derrick'?9:4.5));
// for the map: what has been found, and the derricks, which stand tall enough to be seen from far off
const mapFinds=()=>FINDS.filter(f=>!f.hidden&&(f.taken||f.k==='derrick')).map(f=>({x:f.x,z:f.z,name:FINDKINDS[f.k].n,found:f.taken}));
