// The rough-ground buggy and the grapple: getting about once your own legs are not enough.
{const own=(id,x)=>{if(!MILES.some(m=>m.un.includes(id)))MILES.find(m=>m.n===x)?.un.push(id)}; // the production planner may move these
BUILD.buggy={n:'Buggy',cat:'Logistics',w:3,d:4,h:2,cost:{tube:12,fitting:12,wire:6},ports:[],desc:'Drive it over dug ground and carry 300 items. E to get in. Building another brings yours here.'};
EXTRA['@grapple']='Grapple: press Z to haul yourself to where you aim';
own('@grapple','Black gold');own('buggy','Assembly line')}

// ---- the model (also the build menu picture)
MODELS.buggy=()=>{const m=mb().box(1.7,.3,3.1,0,.72,0,COL.dark).box(1.5,.42,1,0,1.05,-1,COL.teal).box(1.55,.08,.8,0,1.27,-1.02,COL.teal).box(.3,.09,.82,0,1.275,-1.02,COL.cream).box(1.8,.14,.5,0,.95,-1.62,COL.mid).hazard(1.7,0,.82,1.62,.12)
    .box(1.6,.1,1,0,.95,1.05,COL.cream).box(.1,.4,1,.78,1.15,1.05,COL.red).box(.1,.4,1,-.78,1.15,1.05,COL.red).box(1.6,.4,.1,0,1.15,1.55,COL.red)
    .box(.5,.12,.5,-.36,1,.12,COL.blk).box(.5,.55,.12,-.36,1.3,.42,COL.blk).box(1.5,.3,.14,0,1.12,-.48,COL.dark).tor(.17,.035,-.36,1.36,-.34,COL.blk,-.5).cyl(.03,.35,-.36,1.28,-.42,COL.mid,{rx:1.1});
  for(const s of[-1,1]){m.bar([s*.8,.85,-.5],[s*.72,2.05,-.2],.09,COL.yel).bar([s*.72,2.05,-.2],[s*.72,2.05,.55],.09,COL.yel).bar([s*.72,2.05,.55],[s*.8,.95,.7],.09,COL.yel)
    .box(.5,.1,1,s*1.02,1.14,-1.12,COL.red).box(.5,.1,1,s*1.02,1.14,1.12,COL.red).sph(.13,s*.55,1.1,-1.55,'#fff3c8')}
  m.bar([-.72,2.05,-.2],[.72,2.05,-.2],.09,COL.yel).bar([-.72,2.05,.55],[.72,2.05,.55],.09,COL.yel);
  const wheel=()=>mb().cyl(.55,.42,0,0,0,COL.blk,{rz:Math.PI/2,s:20}).cyl(.3,.45,0,0,0,COL.steel,{rz:Math.PI/2,s:10}).box(.47,.1,.5,0,0,0,COL.yel).box(.47,.5,.1,0,0,0,COL.yel);
  return{geo:m,parts:[[-1.05,-1.15],[1.05,-1.15],[-1.05,1.15],[1.05,1.15]].map(([x,z])=>({geo:wheel(),pos:[x,.55,z],tick(){}}))}};

// the Blender buggy, joined into one vertex-coloured mesh, is also the build menu picture and the placement ghost
function vehKitModel(){const kit=assetModel('buggy/kit');if(!kit)return null;
  const tone={painted_teal:'#2c6a66',painted_coral:'#a94a38',painted_cream:'#c4b89c',painted_yellow:'#c89a24',painted_dark:'#2f3436',canvas:'#6d6549',rubber:'#1d1e1f',glow_warm:'#fff0c0'};
  const P=[],N=[],C=[],U=[],v=new THREE.Vector3(),n=new THREE.Vector3(),c=new THREE.Color(),nm=new THREE.Matrix3();
  const put=(name,at)=>{for(const k in kit)if(k===name||k.startsWith(name+'.')){const{geometry:g,material,matrix}=kit[k],M=at.clone().multiply(matrix),a=g.attributes.position,b=g.attributes.normal,I=g.index;nm.getNormalMatrix(M);c.set(tone[material]||'#80868a');
      for(let i=0,L=I?I.count:a.count;i<L;i++){const j=I?I.getX(i):i;v.fromBufferAttribute(a,j).applyMatrix4(M);n.fromBufferAttribute(b,j).applyMatrix3(nm).normalize();P.push(v.x,v.y,v.z);N.push(n.x,n.y,n.z);C.push(c.r,c.g,c.b);U.push(v.x,v.z)}}};
  put('body_low',new THREE.Matrix4());for(const[x,z]of[[-1.05,-1.15],[1.05,-1.15],[-1.05,1.15],[1.05,1.15]])put('wheel_low',new THREE.Matrix4().makeTranslation(x,.55,z).multiply(new THREE.Matrix4().makeRotationY(x<0?Math.PI:0)));
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));
  return{geo,far:geo,parts:[],asset:true}}
{const was=model;model=function(type){if(type!=='buggy')return was(type);return MC.buggy?.asset?MC.buggy:(MC.buggy=vehKitModel())||was(type)}}

// ---- driving
const veh={on:false,in:false,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,gr:false,cockpit:false,steer:0,spin:0,store:{},G:null,safe:null,hold:0,cam:new THREE.Vector3(),at:new THREE.Vector3()};
const VEH={max:16,back:7,acc:10,brake:20,cap:300,wx:1.05,wz:1.15};
let vehPend=null,vehLamp=null;
const vehCount=()=>Object.values(veh.store).reduce((a,b)=>a+b,0);
// height of whatever a wheel would rest on at x,z, looking down from top
function vehGround(x,z,top){let g=-1e9;if(dens(x,top,z)>0)g=top+.3;else for(let y=top;y>top-5;y-=.25)if(dens(x,y-.25,z)>0){let a=y,b=y-.25;for(let i=0;i<6;i++){const m=(a+b)/2;dens(x,m,z)>0?b=m:a=m}g=a;break}
  for(const b of blds)if(b.boxes&&Math.abs(b.x-x)<9&&Math.abs(b.z-z)<9)for(const q of b.boxes)if(x>q[0]&&x<q[3]&&z>q[2]&&z<q[5]&&q[4]<=top&&q[4]>g)g=q[4];return g}
const vehDirs=()=>{const s=Math.sin(veh.yaw),c=Math.cos(veh.yaw);return[-s,-c,c,-s]}; // forward x,z then right x,z
function vehSpawn(x,y,z,yaw){Object.assign(veh,{on:true,x,y,z,yaw,vx:0,vy:0,vz:0,pitch:0,roll:0,safe:null});if(!veh.G){veh.G=new THREE.Group();veh.G.rotation.order='YXZ';const kit=assetModel('buggy/kit');if(kit)vehBuild(kit);else{const M=model('buggy');veh.G.add(mesh(M.geo,metal));veh.wheels=M.parts.map(p=>{const w=mesh(p.geo,metal);w.position.set(...p.pos);veh.G.add(w);return w})}}
  if(veh.rig)vehRigReset();
  scene.add(veh.G);vehPose(1)}
// ---- the buggy as you see it: Blender parts, a sprung body, working suspension and lit dials
function vehBuild(kit){
  const paint=c=>pbrMat('metal/painted',{color:c,tint:new THREE.Color(c).multiplyScalar(1.55).getHex(),wear:.46,dirt:.42});
  const own={painted_teal:paint('#2c6a66'),painted_coral:paint('#a94a38'),painted_cream:paint('#c4b89c'),painted_yellow:paint('#c89a24'),painted_dark:paint('#2f3436'),
    canvas:pbrMat('other/canvas',{color:'#6d6549',tint:0x9a9070,dirt:.45,wear:.01}),rubber:pbrMat('other/rubber',{dirt:.55,rough:1.02})};
  const glow=pbrSlot('glow_warm').clone(),mats=n=>n==='glow_warm'?glow:own[n]||pbrSlot(n);
  const part=name=>{const g=new THREE.Group();for(const k in kit)if(k===name||k.startsWith(name+'.')){const m=new THREE.Mesh(kit[k].geometry,mats(kit[k].material));m.applyMatrix4(kit[k].matrix);m.castShadow=m.receiveShadow=true;g.add(m)}return g};
  const G=veh.G,sprung=new THREE.Group(),body=new THREE.Group();sprung.position.y=.7;body.position.y=-.7;const hi=part('body'),lo=part('body_low');body.add(hi,lo);sprung.add(body);G.add(sprung);
  veh.wheels=[[-1.05,-1.15],[1.05,-1.15],[-1.05,1.15],[1.05,1.15]].map(([x,z])=>{const w=new THREE.Group(),t=new THREE.Group();t.add(part('wheel'),part('wheel_low'));w.rotation.order='YXZ';if(x<0)t.rotation.y=Math.PI;w.position.set(x,.55,z);w.add(t);G.add(w);return w});
  const links=veh.wheels.map(w=>{const x=Math.sign(w.position.x),z=Math.sign(w.position.z),arm=part('arm'),spring=part('spring'),damper=part('damper');G.add(arm,spring,damper);return{w,arm,spring,damper,in:[x*.56,.62,z*1.15],top:[x*.6,1.1,z*1.02]}});
  // steering wheel on its column
  const column=new THREE.Group(),steer=part('steer');column.position.set(-.36,1.11,-.19);column.rotation.x=-.5;column.add(steer);body.add(column);
  // its own rubber, so the rim can carry a little dash light after dark
  const rim=pbrMat('other/rubber',{dirt:.5,rough:1.03});steer.traverse(o=>{if(o.isMesh&&o.material===own.rubber)o.material=rim});
  // the driver's gloves at ten and two, the sleeves running back to the seat
  const driver=new THREE.Group(),arms=assetModel('hands/kit');column.add(driver);
  if(arms&&hands.G){column.updateMatrix();const toColumn=column.matrix.clone().invert();
    for(const s of[-1,1]){const a=Math.PI/2-s*1.05,elbow=new THREE.Vector3(-.36+s*.33,1.17,.3).applyMatrix4(toColumn);
      handsGrip(arms,driver,[Math.cos(a)*.18,Math.sin(a)*.18,0],[Math.sin(a)*s,-Math.cos(a)*s,0],elbow.toArray(),s<0,s*.3)}}
  // two dials: speed, and how full the trunk is
  const dial=(x,r,label,max,step)=>{const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');q.fillStyle='#07100f';q.fillRect(0,0,256,256);q.translate(128,128);q.strokeStyle=q.fillStyle='#ffd9a0';q.textAlign='center';q.textBaseline='middle';
    for(let i=0;i<=20;i++){const a=Math.PI*(.75+1.5*i/20),big=i%5===0;q.lineWidth=big?7:3;q.strokeStyle=i>16?'#ff6a45':'#ffd9a0';q.beginPath();q.moveTo(Math.cos(a)*(big?88:98),Math.sin(a)*(big?88:98));q.lineTo(Math.cos(a)*114,Math.sin(a)*114);q.stroke()}
    q.font='600 30px "Barlow Condensed",sans-serif';for(let v=0;v<=max;v+=step){const a=Math.PI*(.75+1.5*v/max);q.fillText(v,Math.cos(a)*68,Math.sin(a)*68)}q.font='600 26px "Barlow Condensed",sans-serif';q.fillText(label,0,70);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const face=new THREE.Mesh(new THREE.CircleGeometry(r,32),new THREE.MeshBasicMaterial({map:t}));face.position.set(x,1.27,-.353);const n=part('needle');n.position.set(x,1.27,-.345);n.scale.setScalar(r/.055);body.add(face,n);return{face,n,v:0}};
  const far=part('far');G.add(far);
  veh.rig={far,hi,lo,sprung,links,steer,glow,rim,driver,speed:dial(-.27,.088,'km/h',60,20),load:dial(-.47,.07,'LOAD',300,100),
    dirt:[...new Set(Object.values(own))].map(m=>[m.userData.pbr.u.pbrDirt,m.userData.pbr.u.pbrDirt.value]),grime:0};
  // tyre tracks: two ribbons of pressed tread that stay behind for a while
  const N=700,pos=new Float32Array(N*12),col=new Float32Array(N*16),uv=new Float32Array(N*8),idx=[];for(let i=0;i<N;i++){const a=i*4;idx.push(a,a+2,a+1,a+1,a+2,a+3);uv.set([0,0,1,0,0,1,1,1],i*8)}
  const q=new THREE.BufferGeometry();q.setIndex(idx);q.setAttribute('position',new THREE.BufferAttribute(pos,3));q.setAttribute('color',new THREE.BufferAttribute(col,4));q.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='rgba(255,255,255,.28)';x.fillRect(8,0,48,64);x.strokeStyle='#fff';x.lineWidth=9;for(let y=-8;y<80;y+=21){x.beginPath();x.moveTo(8,y+9);x.lineTo(31,y);x.moveTo(56,y+19);x.lineTo(33,y+10);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapT=THREE.RepeatWrapping;
  const mesh_=new THREE.Mesh(q,new THREE.MeshBasicMaterial({map:t,color:'#1c100a',vertexColors:true,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,side:THREE.DoubleSide}));mesh_.frustumCulled=false;mesh_.renderOrder=-1;scene.add(mesh_);
  veh.tracks={mesh:mesh_,N,i:0,n:0,last:[null,null]}}
function vehRigReset(){const R=veh.rig;Object.assign(R,{h:0,vh:0,p:0,vp:0,r:0,vr:0,vf:0,yaw:veh.yaw,vy:0});const K=veh.tracks;K.last=[null,null];K.mesh.geometry.attributes.color.array.fill(0);K.mesh.geometry.attributes.color.needsUpdate=true;K.n=K.i=0}
function vehTrack(side,x,y,z){const K=veh.tracks,last=K.last[side];if(!last){K.last[side]={x,y,z,l:null,r:null,v:0};return}
  const dx=x-last.x,dz=z-last.z,d=Math.hypot(dx,dz);if(d<.3)return;if(d>1.5||Math.abs(y-last.y)>.6){K.last[side]=null;return}
  const ox=-dz/d*.17,oz=dx/d*.17,l=[x+ox,y,z+oz],r=[x-ox,y,z-oz],v=last.v+d/.55,pl_=last.l||[last.x+ox,last.y,last.z+oz],pr=last.r||[last.x-ox,last.y,last.z-oz],g=K.mesh.geometry,i=K.i;
  g.attributes.position.array.set([...pl_,...pr,...l,...r],i*12);g.attributes.uv.array.set([0,last.v,1,last.v,0,v,1,v],i*8);
  K.i=(i+1)%K.N;K.n=Math.min(K.N,K.n+1);K.last[side]={x,y,z,l,r,v:v%64};
  const C=g.attributes.color.array;C.set([1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],i*16);
  // the oldest fifth fades out before it is written over
  for(let k=0;k<K.N/5;k++){const j=(K.i+k)%K.N,a=k/(K.N/5);for(let m=0;m<4;m++)C[j*16+m*4+3]=Math.min(C[j*16+m*4+3],a)}
  for(const a of Object.values(g.attributes))a.needsUpdate=true}
const vehUp=new THREE.Vector3(0,1,0),vehA=new THREE.Vector3(),vehB=new THREE.Vector3();
function vehRigTick(dt){const R=veh.rig;if(!R||!(dt>0))return;const[fx,fz,rx,rz]=vehDirs(),vf=veh.vx*fx+veh.vz*fz,calm=ctl.reduceMotion,
    ax=clamp((vf-R.vf)/dt,-30,30),turn=Math.atan2(Math.sin(veh.yaw-R.yaw),Math.cos(veh.yaw-R.yaw))/dt,lat=clamp(-turn*vf,-25,25),bump=clamp(veh.vy-R.vy,-9,9);
  R.vf=vf;R.yaw=veh.yaw;R.vy=veh.vy;R.vh-=bump*.16;
  const tp=clamp(ax*.0045,-.075,.06),tr=clamp(lat*.0045,-.075,.075),rough=veh.gr?Math.min(1,Math.abs(vf)/10):0;
  for(let t=Math.min(dt,.1);t>0;t-=1/120){const h=Math.min(t,1/120);R.vh+=(-150*R.h-11*R.vh)*h;R.h+=R.vh*h;R.vp+=((tp-R.p)*110-9*R.vp)*h;R.p+=R.vp*h;R.vr+=((tr-R.r)*110-9*R.vr)*h;R.r+=R.vr*h}
  const S=R.sprung;S.position.y=.7+(calm?0:clamp(R.h,-.14,.14)+Math.sin(T*31)*.004*rough);S.rotation.set(calm?0:R.p,0,calm?0:R.r);S.updateMatrix();
  for(const L of R.links){const w=L.w.position,side=Math.sign(w.x);
    vehA.set(...L.in);vehB.set(w.x-side*.17,w.y-.08,w.z);let d=vehB.clone().sub(vehA);const len=d.length();L.arm.position.copy(vehA);L.arm.scale.set(len,1,1);L.arm.quaternion.setFromUnitVectors(_q.set(1,0,0),d.divideScalar(len));
    vehB.lerpVectors(vehA,vehB,.8);vehB.y+=.05;vehA.set(L.top[0],L.top[1]-.7,L.top[2]).applyMatrix4(S.matrix);d=vehA.clone().sub(vehB);const h=Math.max(.15,d.length());d.divideScalar(h);
    for(const o of[L.spring,L.damper]){o.position.copy(vehB);o.scale.set(1,h,1);o.quaternion.setFromUnitVectors(vehUp,d)}}
  R.steer.rotation.z=-veh.steer*1.9;
  // hands follow the wheel part of the way, as a driver's do when the grip slides
  R.driver.rotation.z=R.steer.rotation.z*.3;R.driver.visible=veh.in&&veh.cockpit;
  // past 40 m one small model stands in; quality "low" takes the decimated parts and drops the springs
  const away=!veh.in&&camera.position.distanceTo(veh.G.position)>40,low=typeof gfx!=='undefined'&&gfx.level==='low';
  R.far.visible=away;S.visible=!away;R.hi.visible=!low;R.lo.visible=low;
  for(const L of R.links){L.w.visible=L.arm.visible=L.damper.visible=!away;L.spring.visible=!away&&!low;const t=L.w.children[0].children;t[0].visible=!low;t[1].visible=low}
  const needle=(o,f)=>{o.v+=(f-o.v)*Math.min(1,dt*9);o.n.rotation.z=Math.PI*.75-Math.PI*1.5*o.v};needle(R.speed,Math.min(1,Math.abs(vf)*3.6/60));needle(R.load,Math.min(1,vehCount()/VEH.cap));
  const lit=veh.in&&pl.lamp,face=lit?1.6:1.15;R.speed.face.material.color.setScalar(face);R.load.face.material.color.setScalar(face);R.glow.emissiveIntensity=lit?4.5:.25;
  R.rim.emissive.set(lit&&veh.cockpit&&(game.time<.25||game.time>.75)?'#1d1108':'#000000');
  // dust off the back wheels, tracks under them, grime on the paint
  const v=Math.abs(vf),slide=Math.abs(veh.vx*rx+veh.vz*rz);if(v>.5&&veh.gr){R.grime=Math.min(1,R.grime+v*dt/900);for(const[u,base]of R.dirt)u.value=base+R.grime*(.85-base)}
  for(let side=0;side<2;side++){const s=side?1.05:-1.05,x=veh.x+rx*s-fx*1.15,z=veh.z+rz*s-fz*1.15;let y=veh.gr?vehGround(x,z,veh.y+.9):null;if(y===null||y<veh.y-1){veh.tracks.last[side]=null;continue}
    if(v>.3||slide>1)vehTrack(side,x,y+.035,z);
    if(typeof burst==='function'&&(v>3||slide>2.5)&&Math.random()<dt*(v*1.1+slide*3))burst(x-fx*.4*Math.sign(vf),y+.2,z-fz*.4*Math.sign(vf),1,{c:'#b9936c',v:.7,vy:.5,l:1.1,s:.5,s2:1.9,a:.34,g:.4,k:1})}}
hook('dig',(x,y,z,r)=>{const K=veh.tracks;if(!K)return;const P=K.mesh.geometry.attributes.position.array,C=K.mesh.geometry.attributes.color;for(let i=0;i<K.N*4;i++)if(Math.hypot(P[i*3]-x,P[i*3+1]-y,P[i*3+2]-z)<r+.4)C.array[(i>>2)*16+3]=C.array[(i>>2)*16+7]=C.array[(i>>2)*16+11]=C.array[(i>>2)*16+15]=0;C.needsUpdate=true});

// push the body out of rock and machines
let vehRocks=[],vehRocksOf=null;
function vehWalls(){const[fx,fz,rx,rz]=vehDirs();let hit=0;
  // boulders and ore knuckles big enough to stop a wheel; small stones are driven over
  if(vehRocksOf!==rockAll){vehRocksOf=rockAll;vehRocks=rockAll.filter(it=>it.r>.5)}
  const near=vehRocks.filter(it=>!it.gone&&Math.abs(it.x-veh.x)<5&&Math.abs(it.z-veh.z)<5&&it.y+it.r*.7>veh.y+.45&&it.y-it.r<veh.y+2);
  for(const[a,b]of[[-.35,-1.15],[.35,-1.15],[-.35,1.15],[.35,1.15]]){const x=veh.x+rx*a-fx*b,z=veh.z+rz*a-fz*b,y=veh.y+1.45,d=dens(x,y,z),R=.68;
    if(d>-R&&normalAt(x,y,z,_q).y<.55){const pen=Math.min(.35,d+R),l=Math.hypot(_q.x,_q.z);if(_q.y<-.5){veh.y-=pen*.5;veh.vy=Math.min(0,veh.vy)}if(l>.25){const nx=_q.x/l,nz=_q.z/l,m=pen/Math.max(.6,l);veh.x+=nx*m*.7;veh.z+=nz*m*.7;const k=veh.vx*nx+veh.vz*nz;if(k<0){veh.vx-=k*nx*1.15;veh.vz-=k*nz*1.15;hit=Math.max(hit,-k)}}}
    const push=(x0,z0,x1,z1)=>{const cx=clamp(x,x0,x1),cz=clamp(z,z0,z1),dx=x-cx,dz=z-cz,D=Math.hypot(dx,dz);if(D>=R||D<1e-4)return;const nx=dx/D,nz=dz/D;veh.x+=nx*(R-D);veh.z+=nz*(R-D);const k=veh.vx*nx+veh.vz*nz;if(k<0){veh.vx-=k*nx*1.15;veh.vz-=k*nz*1.15;hit=Math.max(hit,-k)}};
    for(const bl of blds)if(bl.boxes&&Math.abs(bl.x-x)<9&&Math.abs(bl.z-z)<9)for(const q of bl.boxes)if(q[4]>veh.y+.75&&q[1]<veh.y+2.1)push(q[0],q[2],q[3],q[5]);
    for(const it of near){const dx=x-it.x,dz=z-it.z,D=Math.hypot(dx,dz),K=it.r*.8+.4;if(D<K&&D>1e-4){const nx=dx/D,nz=dz/D,m=Math.min(.12,K-D);veh.x+=nx*m;veh.z+=nz*m;const k=veh.vx*nx+veh.vz*nz;if(k<0){veh.vx-=k*nx*1.15;veh.vz-=k*nz*1.15;hit=Math.max(hit,-k)}}}
    for(const t of trees)if(!t.gone&&Math.abs(t.y-veh.y)<3&&Math.abs(t.x-x)<2&&Math.abs(t.z-z)<2)push(t.x-.15,t.z-.15,t.x+.15,t.z+.15)}
  if(hit>5){shake=Math.max(shake,Math.min(.8,hit/16));snd.place()}}
function vehStep(dt,gas,turn,hand){
  for(let left=dt;left>1e-6;left-=1/90){const h=Math.min(left,1/90),[fx,fz,rx,rz]=vehDirs();let vf=veh.vx*fx+veh.vz*fz,vr=veh.vx*rx+veh.vz*rz;
    veh.steer=lerp(veh.steer,turn,Math.min(1,h*9));
    if(veh.gr){if(gas){if(gas*vf<-.5)vf+=gas*VEH.brake*h;else vf+=gas*VEH.acc*Math.max(0,1-Math.abs(vf)/(gas>0?VEH.max:VEH.back))*h*(gas>0?1:.7)}
      vf*=Math.exp(-(gas?.12:1.1)*h);vf-=13*Math.sin(veh.pitch)*h;vr*=Math.exp(-(hand?1.4:9)*h);if(hand)vf*=Math.exp(-1.6*h);if(!gas&&Math.abs(vf)<.8&&Math.abs(veh.pitch)<.3)vf*=Math.exp(-6*h)}
    veh.yaw-=veh.steer*clamp(vf/4,-1,1)*(2.1-Math.min(1,Math.abs(vf)/VEH.max)*1.1)*(hand?1.35:1)*(veh.gr?1:.25)*h;
    const[gx,gz,qx,qz]=vehDirs();veh.vx=gx*vf+qx*vr;veh.vz=gz*vf+qz*vr;
    veh.x=clamp(veh.x+veh.vx*h,4,NX-5);veh.z=clamp(veh.z+veh.vz*h,4,NZ-5);veh.vy=Math.max(-30,veh.vy-20*h);const y0=veh.y;veh.y+=veh.vy*h;
    const w=[];for(const[a,b]of[[-1,1],[1,1],[-1,-1],[1,-1]]){const g=vehGround(veh.x+qx*a*VEH.wx+gx*b*VEH.wz,veh.z+qz*a*VEH.wx+gz*b*VEH.wz,veh.y+1.3);w.push(g>veh.y+1.15?null:g)} // a higher rise is a wall
    const known=w.filter(g=>g!==null&&g>veh.y-1.2);let mid=vehGround(veh.x,veh.z,veh.y+1.3);if(mid>veh.y+1.15)mid=null;
    const top=Math.max(...known),rest=known.length?Math.max([0,1,2,3].reduce((a,i)=>a+Math.max(w[i]??top,top-.5),0)/4,mid??-1e9):mid??-1e9; // wheels hang over small holes
    if(veh.y<=rest+(veh.gr?.25:.02)&&veh.vy<=(veh.gr?6:0)){const fall=veh.vy;veh.y=veh.y<rest?Math.min(rest,veh.y+Math.max(.04,(rest-veh.y)*.5)):rest;veh.vy=veh.gr?clamp((veh.y-y0)/h,-8,4):0;if(!veh.gr&&fall<-9){shake=Math.max(shake,.5);snd.place()}veh.gr=true}else veh.gr=false;
    if(veh.gr){const y=i=>w[i]!==null&&w[i]>veh.y-1.2?w[i]:veh.y,k=Math.min(1,h*11);
      veh.pitch=lerp(veh.pitch,clamp(Math.atan2((y(0)+y(1)-y(2)-y(3))/2,VEH.wz*2),-.8,.8),k);veh.roll=lerp(veh.roll,clamp(Math.atan2((y(1)+y(3)-y(0)-y(2))/2,VEH.wx*2),-.7,.7),k)}
    veh.stuck=gas&&veh.gr&&Math.abs(vf)<1.4?(veh.stuck||0)+h:0;if(veh.stuck>.7){veh.stuck=0;veh.vy=8;veh.vx=gx*gas*5.5;veh.vz=gz*gas*5.5;veh.gr=false;snd.place()} // wedged: hop out
    veh.wy=w;veh.spin+=vf*h/.55;vehWalls();if(veh.y<3){veh.y=surf(veh.x,veh.z)+1;veh.vy=0}}
  if(veh.gr&&Math.abs(veh.roll)<.35&&Math.abs(veh.pitch)<.4&&(!veh.safe||Math.hypot(veh.x-veh.safe[0],veh.z-veh.safe[2])>5))veh.safe=[veh.x,veh.y,veh.z,veh.yaw]}
function vehPose(k){const G=veh.G;G.position.set(veh.x,veh.y,veh.z);G.rotation.set(veh.pitch,veh.yaw,veh.roll);veh.wheels.forEach((w,i)=>{const front=i<2,j=[0,1,2,3][i],g=veh.wy?.[j];
    const want=g===null||g===undefined?.55:clamp(g+.55-veh.y-(front?1:-1)*Math.sin(veh.pitch)*VEH.wz-(i&1?1:-1)*Math.sin(veh.roll)*VEH.wx,.3,.85);
    w.position.y=lerp(w.position.y,want,k);w.rotation.order='YXZ';w.rotation.set(-veh.spin,front?-veh.steer*.5:0,0)})}
function vehSeat(){const[fx,fz]=vehDirs();pl.x=veh.x+fx*-.1;pl.y=veh.y+.35;pl.z=veh.z+fz*-.1;pl.vx=veh.vx;pl.vz=veh.vz;pl.vy=0;pl.gr=true;pl.air=0;pl.seat=[pl.x,pl.z]}
// called by movePlayer: true while the player is in the driving seat
function vehDrive(dt){
  if(!veh.on)return false;
  if(veh.in&&pl.seat&&Math.hypot(pl.x-pl.seat[0],pl.z-pl.seat[1])>.5)vehLeave(true); // something else moved the player
  const drive=veh.in&&mode==='play',gas=drive?clamp((keys.KeyW?1:0)-(keys.KeyS?1:0)+(pl.padF||0),-1,1):0,turn=drive?clamp((keys.KeyD?1:0)-(keys.KeyA?1:0)+(pl.padS||0),-1,1):0;
  if(veh.in||Math.abs(veh.x-pl.x)<70&&Math.abs(veh.z-pl.z)<70)vehStep(dt,gas,turn,veh.in?!!keys.Space||mode!=='play':true);
  if(drive&&keys.KeyR){if((veh.hold+=dt)>.8&&veh.safe){veh.hold=0;[veh.x,veh.y,veh.z,veh.yaw]=veh.safe;veh.vx=veh.vy=veh.vz=veh.pitch=veh.roll=0;note('Buggy set back on firm ground')}}else veh.hold=0;
  if(veh.in)vehSeat();return veh.in}
function vehEnter(){veh.in=true;pl.driving=true;pl.low=false;pl.hook=null;pl.mantle=null;setTool('dig');mouseL=false;document.body.classList.add('driving');pl.yaw=veh.yaw;pl.pitch=-.2;veh.at.set(veh.x,veh.y+1.8,veh.z);veh.cam.copy(camera.position);vehSeat();snd.ui();note('W S drive, Space brake, Tab trunk, N camera, hold R to reset, E get out')}
function vehLeave(moved){veh.in=false;pl.driving=false;pl.seat=null;document.body.classList.remove('driving');if(moved)return;
  const[fx,fz,rx,rz]=vehDirs(),free=(x,y,z)=>dens(x,y+.5,z)<-.3&&dens(x,y+1.3,z)<-.3&&!solid(x,y+1,z);
  for(const[a,b]of[[-1.9,0],[1.9,0],[0,-2.6],[0,2.6],[-2.6,-1.5],[2.6,1.5]]){const x=veh.x+rx*a+fx*b,z=veh.z+rz*a+fz*b;for(const up of[.2,.8,1.6])if(free(x,veh.y+up,z)){pl.x=x;pl.y=veh.y+up;pl.z=z;pl.vx=pl.vz=pl.vy=0;return}}
  pl.y=veh.y+2.3;pl.vx=pl.vz=pl.vy=0}
// E: get in or out. Returns false to let E do its usual job
function vehUse(){if(veh.in){vehLeave();snd.ui();return true}
  if(!veh.on||Math.hypot(pl.x-veh.x,pl.z-veh.z)>3.4||Math.abs(pl.y-veh.y)>2.5||interactTarget())return false;vehEnter();return true}
function vehView(){if(veh.in){veh.cockpit=!veh.cockpit;pl.pitch=veh.cockpit?-.1:-.2;pl.yaw=veh.yaw;snd.ui()}}
// with the dismantle tool, clicking the buggy packs it up for a full refund
function vehClick(){if(veh.in)return true;if(!veh.on||pl.tool!=='remove')return false;camera.getWorldDirection(_d);_q.set(veh.x,veh.y+1,veh.z).sub(camera.position);const t=_q.dot(_d);if(t<0||t>10||_q.lengthSq()-t*t>2.6)return false;
  pay(BUILD.buggy.cost,1);for(const k in veh.store)give(k,veh.store[k]);veh.store={};veh.on=false;scene.remove(veh.G);snd.remove();note('Buggy packed up');hud();return true}
function vehCamera(dt){
  if(!veh.in)return false;const[fx,fz]=vehDirs(),idle=T-(pl.looked||0)>1.3&&Math.hypot(veh.vx,veh.vz)>1.5;
  if(idle){const d=Math.atan2(Math.sin(veh.yaw-pl.yaw),Math.cos(veh.yaw-pl.yaw)),k=Math.min(1,dt*3);pl.yaw+=d*k;pl.pitch=lerp(pl.pitch,veh.cockpit?-.1:-.2,k*.5)}
  const calm=ctl.reduceMotion,amt=calm?0:ctl.shake,j=()=>(Math.random()-.5)*shake*shake*.12*amt;
  if(veh.cockpit){_q.set(-.36,1.9,.3).applyEuler(veh.G.rotation);camera.position.set(veh.x+_q.x+j(),veh.y+_q.y+j(),veh.z+_q.z+j());const r=Math.cos(pl.yaw-veh.yaw);
    camera.rotation.set(pl.pitch+(calm?0:veh.pitch*r),pl.yaw,calm?0:veh.roll*r*.6);return true}
  veh.at.lerp(_q.set(veh.x,veh.y+1.9,veh.z),Math.min(1,dt*16));
  const cp=Math.cos(pl.pitch),D=_d.set(Math.sin(pl.yaw)*cp,-Math.sin(pl.pitch),Math.cos(pl.yaw)*cp);let far=6.5+Math.hypot(veh.vx,veh.vz)*.08;
  const t=rayTerrain(veh.at,D,far+.4);if(t<far+.4)far=Math.max(.6,t-.45);
  for(const b of blds)if(b.boxes&&Math.abs(b.x-veh.x)<14&&Math.abs(b.z-veh.z)<14){const r=rayBox(veh.at,D,pickBox(b));if(r&&r.t<far+.3)far=Math.max(.6,r.t-.35)}
  _o.copy(veh.at).addScaledVector(D,far);veh.cam.lerp(_o,Math.min(1,dt*(far<4?30:11)));if(dens(veh.cam.x,veh.cam.y,veh.cam.z)>-.25)veh.cam.copy(_o);
  camera.position.set(veh.cam.x+j(),veh.cam.y+j(),veh.cam.z+j());camera.rotation.set(pl.pitch,pl.yaw,0);return true}

// true if a building box [x0,y0,z0,x1,y1,z1] would sit on the buggy, for placement
function vehBlocks(q){if(!veh.on)return false;const[fx,fz]=vehDirs();return[-1,0,1].some(k=>{const x=veh.x+fx*k,z=veh.z+fz*k;return x+1.1>q[0]&&x-1.1<q[3]&&z+1.1>q[2]&&z-1.1<q[5]&&veh.y+2>q[1]&&veh.y+.2<q[4]})}

// ---- trunk
function vehTrunk(){openPanel('trunk')}
function vehMove(k,dir){if(dir>0){const n=Math.min(game.inv[k]||0,VEH.cap-vehCount());if(n>0){give(k,-n);veh.store[k]=(veh.store[k]||0)+n;snd.place()}else note('The trunk is full')}
  else if(veh.store[k]){give(k,veh.store[k]);delete veh.store[k];snd.craft()}}
document.addEventListener('click',e=>{const t=e.target.closest?.('[data-veh]');if(!t||panel?.kind!=='trunk')return;const[a,k]=t.dataset.veh.split(':');if(a==='all')for(const i in{...veh.store})vehMove(i,-1);else vehMove(k,a==='put'?1:-1);hud();renderPanel()});

// ---- grapple
const GRAP={range:34,speed:17};
let rope=null;
function grappleFire(){if(pl.hook){grappleOff(true);return}if(pl.driving||mode!=='play')return;if(!unlocked.has('@grapple'))return note('You have no grapple yet');
  camera.getWorldDirection(_d);_o.copy(camera.position);let t=rayTerrain(_o,_d,GRAP.range);for(const b of blds)if(b.boxes&&Math.hypot(b.x-pl.x,b.z-pl.z)<GRAP.range+8){const r=rayBox(_o,_d,pickBox(b));if(r&&r.t<t)t=r.t}
  if(!(t<=GRAP.range)){snd.deny();return note('Out of reach')}
  pl.hook={p:_o.clone().addScaledVector(_d,t),t:0,best:1e9,stall:0};pl.mantle=null;pl.low=false;pl.slide=0;snd.place()}
function grappleOff(hop){const k=pl.hook;pl.hook=null;if(!k)return;pl.jumped=false;if(hop){pl.vy=Math.max(pl.vy,7);pl.air=0}}
// called by movePlayer: true while being hauled along the line
function grappleMove(dt){const k=pl.hook;if(!k)return false;
  if(keys.Space&&!k.held&&k.t>.12){grappleOff(true);pl.jbuf=0;return false}k.held=!!keys.Space;k.t+=dt;
  const dx=k.p.x-pl.x,dy=k.p.y-(pl.y+1),dz=k.p.z-pl.z,D=Math.hypot(dx,dy,dz),H=Math.hypot(dx,dz)||1e-4;
  if(D<k.best-.3){k.best=D;k.stall=0}else k.stall+=dt;
  if(D<1.5||k.stall>.45||k.t>4){pl.hook=null;pl.jumped=false; // arrive: kick up over a lip if there is one
    if(dy>-1){const nx=dx/H,nz=dz/H;pl.vy=clamp(Math.sqrt(40*Math.max(0,k.p.y-pl.y+1.6)),9,14);pl.vx=nx*4.5;pl.vz=nz*4.5;pl.yawLip=Math.atan2(-nx,-nz);pl.lip=.8}return false}
  const a=Math.min(1,9*dt),s=Math.min(GRAP.speed,6+k.t*30);pl.vx+=(dx/D*s-pl.vx)*a;pl.vy+=(dy/D*s-pl.vy)*a;pl.vz+=(dz/D*s-pl.vz)*a;
  const n=Math.ceil(dt*s/.2),h=dt/n;pl.gr=false;for(let i=0;i<n;i++){pl.x+=pl.vx*h;pl.y+=pl.vy*h;pl.z+=pl.vz*h;collide()}pl.air=0;return true}
// after the line lets go, grab any lip on the way past without needing a key
hook('tick',dt=>{if(!(pl.lip>0))return;pl.lip-=dt;if(pl.gr||pl.mantle){pl.lip=0;return}const yaw=pl.yaw;pl.yaw=pl.yawLip;const t=pl.vy<4&&ledgeAhead();pl.yaw=yaw;if(t){pl.mantle={x0:pl.x,y0:pl.y,z0:pl.z,x1:t.x,y1:t.y,z1:t.z,dx:t.dx,dz:t.dz,t:0};pl.lip=0}});

// ---- wiring
// the strike and blasts hit the camera; a gusher close by keeps it trembling
const jolt=k=>{pl.dipV=(pl.dipV||0)-k;pl.punch=Math.max(pl.punch||0,k)};
hook('breach',p=>jolt(clamp(2.2-Math.hypot(pl.x-p.x,pl.z-p.z)/14,0,1.6)));
hook('dig',(x,y,z,r)=>{if(r>3)jolt(clamp(2-Math.hypot(pl.x-x,pl.y-y,pl.z-z)/10,0,1.5))});
hook('tick',()=>{for(const p of POCKETS)if(p.gush>0&&p.hole){const d=Math.hypot(pl.x-p.hole[0],pl.z-p.hole[1]);if(d<22)shake=Math.max(shake,.55*(1-d/22)*Math.min(1,p.gush/3))}});
// you cannot walk through a parked buggy
hook('tick',()=>{if(!veh.on||veh.in||pl.y>veh.y+1.5||pl.y<veh.y-1.6)return;const[fx,fz]=vehDirs();for(const k of[-.85,.85]){const x=pl.x-veh.x-fx*k,z=pl.z-veh.z-fz*k,d=Math.hypot(x,z),R=1.35;if(d<R&&d>1e-3){const nx=pl.x+x/d*(R-d),nz=pl.z+z/d*(R-d);if(dens(nx,pl.y+1,nz)<-.2){pl.x=nx;pl.z=nz}}}});
{const style=document.createElement('style');style.textContent='body.driving #cross,body.driving #prompt{visibility:hidden}';document.head.append(style)}
hook('boot',()=>{rope=new THREE.Mesh(new THREE.CylinderGeometry(.014,.014,1,6).translate(0,.5,0),new THREE.MeshBasicMaterial({color:'#e9e3d2'}));rope.visible=false;rope.frustumCulled=false;scene.add(rope);
  vehLamp=new THREE.SpotLight('#ffe9c4',150,55,.72,.7,1);vehLamp.visible=false;scene.add(vehLamp,vehLamp.target);
  PH.trunk=()=>{const row=(o,a,none)=>Object.entries(o).filter(([,v])=>v>0).map(([k,v])=>`<button data-veh="${a}:${k}">${img(k)}<b>${Math.floor(v)}</b><span>${ITEMS[k].n}</span></button>`).join('')||`<p class="none">${none}</p>`;
    return phead('Buggy trunk',`${vehCount()} of ${VEH.cap} items. Click to move a stack.`)+`<div class="two"><section><h3>Carrying</h3><div class="slots">${row(game.inv,'put','Nothing')}</div></section><section><h3>In the trunk</h3><div class="slots">${row(veh.store,'take','Empty')}</div><div class="row"><button data-veh="all:" ${vehCount()?'':'disabled'}>Take everything</button></div></section></div>`}});
hook('build',b=>{if(b.type==='buggy'&&!loading)vehPend=b});
hook('tick',()=>{const b=vehPend;if(!b)return;vehPend=null;if(!byId.has(b.id))return;removeB(b,false);
  if(veh.on){pay(BUILD.buggy.cost,1);if(veh.in)vehLeave(true);note('Your buggy was brought here')}vehSpawn(b.x,b.y+.1,b.z,-(b.r||0)*Math.PI/2);setTool('dig');hud()});
hook('late',dt=>{
  if(veh.tracks)veh.tracks.mesh.visible=veh.on;
  if(veh.on){vehPose(Math.min(1,dt*18));vehRigTick(dt);if(veh.in&&typeof tool!=='undefined')tool.visible=false;const on=veh.in&&pl.lamp&&mode!=='title';vehLamp.visible=on;if(on){const[fx,fz]=vehDirs();vehLamp.position.set(veh.x+fx*1.3,veh.y+2.1,veh.z+fz*1.3);vehLamp.target.position.set(veh.x+fx*9,veh.y+.5+Math.sin(veh.pitch)*10,veh.z+fz*11);head.intensity=0}}
  const k=pl.hook;rope.visible=!!k;if(k){_o.set(.28,-.3,-.7).applyMatrix4(camera.matrixWorld);_q.copy(k.p).sub(_o);const l=_q.length();rope.position.copy(_o);rope.scale.set(1,l*Math.min(1,k.t*9),1);rope.quaternion.setFromUnitVectors(UP,_q.divideScalar(l||1))}});
hook('save',x=>{if(veh.on)x.buggy={x:veh.x,y:veh.y,z:veh.z,yaw:veh.yaw,in:veh.in,store:veh.store}});
hook('load',x=>{const b=x.buggy;if(!b)return;vehSpawn(b.x,b.y,b.z,b.yaw);veh.store={...b.store};if(b.in){vehEnter();vehSeat()}});
// saves already past the milestone that now grants these get them too
hook('start',()=>{for(const m of MILES.slice(0,game.mile))for(const u of m.un)if(u==='buggy'||u==='@grapple')unlocked.add(u)});
