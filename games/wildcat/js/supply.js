// World Engineer: supply crates, dropped and found (wave 4), and opening anything by hand.
//   supplyDrop(items)   a crate comes down on a parachute near camp; break it open to get items {id:n}
// Events: drop(d) a crate is on its way; thud({x,y,z}) it lands; pry({x,y,z,i,n,mat}) each blow; crate({x,y,z,items}) broken open.

// ---- the Blender models (foundry/world-engineer): assets/models/finds/<key>.json -> {node:{geo,far,mat}}
const findAssets={},findMats={},FMAT={};
// sawn boards: the plank picture turned to lie along them, each board its own tone
function timber(own,tint){const m=pbrMat('other/planks',{own,tint,dirt:.5,wear:.12}),was=m.onBeforeCompile;
  m.onBeforeCompile=(sh,r)=>{was(sh,r);sh.fragmentShader=sh.fragmentShader
    .replace('uz=vec2(pq.x*ps.z,pq.y);','uz=vec2(pq.x*ps.z,pq.y);ux=ux.yx;uy=uy.yx;uz=uz.yx;')
    .replace('tx.x*=-ps.x;','tx.xy=tx.yx;ty.xy=ty.yx;tz.xy=tz.yx;tx.x*=-ps.x;')
    .replace('diffuseColor.rgb*=alb;','diffuseColor.rgb*=alb*(.72+.56*pbrV(pbrP*vec3(1.3,6.7,1.3)+11.));')};
  m.customProgramCacheKey=()=>'timber';return m}
FMAT.planks=()=>timber('crate','#b08a63');
FMAT.rock=()=>pbrMat('ground/cliff',{own:'finds',scale:.45});
FMAT.stone=()=>pbrMat('ground/limestone',{own:'finds',scale:.35,tint:'#c9bda6'});
FMAT.iron_sky=()=>pbrMat('metal/cast_iron',{own:'sky',scale:.6,tint:'#7a625c',rough:.75});
FMAT.bone=()=>pbrMat('ground/limestone',{own:'bone',scale:.12,tint:'#c9a472'});
FMAT.ochre=()=>new THREE.MeshStandardMaterial({color:'#6a1c08',roughness:1,vertexColors:true});
FMAT.soot=()=>new THREE.MeshStandardMaterial({color:'#17100d',roughness:1,vertexColors:true});
FMAT.crystal=()=>new THREE.MeshStandardMaterial({color:'#9b6ee6',emissive:'#2c1058',roughness:.1,metalness:.15,vertexColors:true});
function findAsset(key){if(key in findAssets)return findAssets[key];const A=assetModel('finds/'+key);if(!A)return null;const nodes={},nk=n=>FMAT[n]?n:nearKey(n),fk=n=>FMAT[n]?n:farKey(n),mat=k=>FMAT[k]?findMats[k]??=FMAT[k]():keyMat(k);
  for(const n in A){const base=n.replace(/\.\d+$/,''),far=base==='far'||base.startsWith('pf_'),k=base.replace(/^pf_/,'p_').replace(/^far$/,'body'),o=nodes[k]??={keys:[],near:[],far:[]};o[far?'far':'near'].push(A[n]);const m=(far?fk:nk)(A[n].material);if(!o.keys.includes(m))o.keys.push(m)}
  const out={};for(const k in nodes){const o=nodes[k];if(!o.near.length)continue;const geo=joinPieces(o.near,o.keys,nk);out[k]={geo,far:o.far.length?joinPieces(o.far,o.keys,fk):geo,mat:o.keys.map(mat)}}
  return findAssets[key]=out}
function findMesh(a){const m=new THREE.Mesh(a.geo,a.mat);m.castShadow=m.receiveShadow=true;m.userData.lod=a;return m}

// ---- the crate: floor, four walls on their lower edges and a lid on its back edge, so it can be taken apart
const CRATE={a:{w:1.2,h:.72,d:.86,f:.13},b:{w:1.46,h:.54,d:.78,f:.09},c:{w:1.02,h:.86,d:.94,f:.17}};
let crateKind='a';
let crateOld=null;
function crateRig(old){const A=findAsset('crate')||findAsset('crate_'+crateKind),C=CRATE[crateKind],g=new THREE.Group(),walls=[];if(!A)return g;
  const part=a=>{const m=findMesh(a);if(old){crateOld??=timber('old','#8a8073');m.material=a.mat.map(q=>q===findMats.planks?crateOld:q)}return m};
  g.add(part(A.body));
  for(const[x,z,ry,k]of[[0,C.d/2,0,'p_long'],[C.w/2,0,Math.PI/2,'p_short'],[0,-C.d/2,Math.PI,'p_long'],[-C.w/2,0,-Math.PI/2,'p_short']]){const o=new THREE.Group(),m=part(A[k]);o.position.set(x,C.f,z);o.rotation.y=ry;o.add(m);g.add(o);walls.push(m)}
  const lid=part(A.p_lid);lid.position.set(0,C.f+C.h,-C.d/2);g.add(lid);g.userData.crate={walls,lid,C};return g}
// how far each part has gone: hits 0..2 loosen it, `t` seconds after the third it falls apart
const crateBounce=t=>{if(t<=0)return 0;const a=t/.42;if(a<1)return a*a;const b=(t-.42)/.2;if(b<1)return 1-.09*4*b*(1-b);const c=(t-.62)/.12;return c<1?1-.025*4*c*(1-c):1};
function cratePose(g,hits,since,open){const P=g.userData.crate;if(!P)return;const{walls,lid,C}=P,j=Math.exp(-since*9)*Math.sin(since*34);
  if(open<0){g.scale.set(1+j*.035*(hits>0),1-j*.06*(hits>0),1+j*.035*(hits>0));const up=hits>=2?.3:hits>=1?.07:0;
    lid.position.set(0,C.f+C.h+Math.max(0,j)*.09,-C.d/2);lid.rotation.set(-up-Math.max(0,j)*.18,0,hits>=2?.05:0);
    walls.forEach((w,i)=>w.rotation.x=(hits>=2?[.07,.03,.05,.09][i]:0)+Math.abs(j)*.05*(hits>0));return}
  g.scale.set(1,1,1);walls.forEach((w,i)=>w.rotation.x=crateBounce(open-[0,.07,.16,.05][i])*[1.6,1.55,1.57,1.62][i]);
  // the lid leaves backwards, turning over, and lands flat behind
  const t=Math.min(open,.85),k=t/.85;lid.position.set(k*.35,C.f+C.h*(1-k)+4*.75*k*(1-k)+(.055-C.f)*k,-C.d/2-k*1.25);lid.rotation.set(-.3-k*(Math.PI*2-.3),k*.4,.05*(1-k))}

// ---- things on their way to the player's pockets
const flying=[];
function flyItems(x,y,z,items,delay=.8){const list=[];for(const k in items){const n=items[k],bits=Math.min(n,n>20?5:4);for(let i=0;i<bits;i++)list.push({k,n:Math.floor(n/bits)+(i<n%bits?1:0)})}
  list.forEach((q,i)=>{let geo=null;try{geo=itemGeo(q.k)}catch(e){}if(!geo)return;const m=new THREE.Mesh(geo,metal),a=i*2.4,r=.12+(i%3)*.11;m.castShadow=true;m.position.set(x+Math.cos(a)*r,y+.1+(i%4)*.07,z+Math.sin(a)*r);m.rotation.set(0,a,(i%2)*.3);scene.add(m);
    flying.push({m,k:q.k,n:q.n,t:-(delay+i*.075),from:m.position.clone(),i})})}
function flyTick(dt){for(let i=flying.length;i--;){const f=flying[i];f.t+=dt;if(f.t<0)continue;const u=Math.min(1,f.t/.5),to=camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(.7).add(camera.position);to.y-=.35;
    f.m.position.lerpVectors(f.from,to,u*u);f.m.position.y+=Math.sin(u*Math.PI)*.9;f.m.rotation.y+=dt*9;f.m.scale.setScalar(1+Math.sin(Math.min(1,u*1.6)*Math.PI)*.35-u*u*.6);
    if(u>=1){scene.remove(f.m);flying.splice(i,1);feed(f.k,f.n);snd.pick()}}}

// ---- dropped crates
const DROPS=[],dropG=new THREE.Group();let dropSeed=0;
const groundAt=(x,z)=>{let y=surf(x,z);while(y>3&&dens(x,y-.12,z)<0)y-=.1;return y};
function dropFree(x,z){if(x<6||z<6||x>NX-7||z>NZ-7)return false;const y=groundAt(x,z);
  for(const[a,b]of[[.9,0],[-.9,0],[0,.9],[0,-.9]])if(Math.abs(groundAt(x+a,z+b)-y)>.4)return false;
  for(const b of blds){const d=BUILD[b.type];if(!d.link&&Math.abs(b.x-x)<d.w/2+1.6&&Math.abs(b.z-z)<d.d/2+1.6)return false}
  if(trees.some(t=>!t.gone&&Math.hypot(t.x-x,t.z-z)<2.4))return false;
  if(DROPS.some(d=>Math.hypot(d.x-x,d.z-z)<2.6)||FINDS.some(f=>!f.hidden&&!f.d&&!f.cave&&Math.hypot(f.x-x,f.z-z)<3))return false;
  if(POCKETS.some(p=>p.open&&Math.hypot(p.x-x,p.z-z)<p.rx+2))return false;return Math.hypot(pl.x-x,pl.z-z)>3.5}
function dropSpot(){const h=blds.find(b=>b.type==='hub')||SPAWN;dropSeed++;
  for(let i=0;i<400;i++){const r=8+i*.06,a=hash(dropSeed,i,171)*TAU,x=h.x+Math.cos(a)*r,z=h.z+Math.sin(a)*r;if(dropFree(x,z))return{x,z}}
  return{x:h.x+9,z:h.z+9}}
function dropAdd(x,z,items,falling){const g=new THREE.Group(),rig=crateRig(false),d={x,z,y:groundAt(x,z),items:{...items},rig,g,hits:0,since:9,open:-1,air:falling?0:-1,down:falling?-1:9,ry:hash(x,z,172)*TAU,v:0,solid:!falling};
  rig.rotation.y=d.ry;g.add(rig);
  if(falling){d.y+=44;const A=findAsset('chute');if(A){d.chute=findMesh(A.body);d.chute.position.y=CRATE[crateKind].f+CRATE[crateKind].h+.06;g.add(d.chute)}}
  g.position.set(x,d.y,z);if(!dropG.parent)scene.add(dropG);dropG.add(g);DROPS.push(d);return d}
function supplyDrop(items){const p=dropSpot(),d=dropAdd(p.x,p.z,items,true);toast('Supply drop','A crate is coming down near camp. Break it open.');
  marks=[{x:p.x,y:groundAt(p.x,p.z)+1,z:p.z,n:'Supply drop',sub:'',c:'#ffc94a',t:0}];drawMarks(true);fire('drop',d);return d}
function dropRemove(d){dropG.remove(d.g);const i=DROPS.indexOf(d);if(i>=0)DROPS.splice(i,1)}
function dropClear(){for(const d of[...DROPS])dropRemove(d);for(const f of flying)scene.remove(f.m);flying.length=0}
function dropTick(d,dt){d.since+=dt;
  if(d.open>=0){d.open+=dt;cratePose(d.rig,3,d.since,d.open);if(d.open>25&&Math.hypot(pl.x-d.x,pl.z-d.z)>6){d.g.position.y-=dt*.25;if(d.g.position.y<d.y-1.2)dropRemove(d)}}
  else if(d.air>=0){d.air+=dt;const g=groundAt(d.x,d.z);d.v=lerp(d.v,6.2,Math.min(1,dt*1.6));d.y-=d.v*dt;
    const sw=Math.sin(d.air*1.7)*.14*Math.min(1,(d.y-g)/8);d.g.position.set(d.x+sw*3,Math.max(g,d.y),d.z+Math.cos(d.air*1.3)*.25*Math.min(1,(d.y-g)/8));d.g.rotation.z=-sw;
    if(d.chute){const open=Math.min(1,d.air/.7);d.chute.scale.set(.15+.85*open+Math.sin(d.air*9)*.015,1.25-.25*open,.15+.85*open-Math.sin(d.air*9)*.015)}
    if(d.y<=g){d.y=g;d.air=-1;d.down=0;d.solid=true;d.since=0;d.g.position.set(d.x,g,d.z);d.g.rotation.z=0;dropThud(d)}}
  else{d.down+=dt;
    const j=Math.exp(-d.down*7)*Math.sin(d.down*22);if(d.hits===0&&d.down<1){d.rig.scale.set(1+j*.1,1-j*.2,1+j*.1);d.rig.position.y=Math.max(0,j)*.18}else{d.rig.position.y=0;cratePose(d.rig,d.hits,d.since,-1)}
    const g=groundAt(d.x,d.z);if(g<d.y-.05){d.v=Math.min(12,(d.v||0)+dt*18);d.y=Math.max(g,d.y-d.v*dt);d.g.position.y=d.y}else d.v=0}
  // the empty canopy sinks beside the crate and lies there
  if(d.chute&&d.air<0){d.after=(d.after||0)+dt;const u=Math.min(1,d.after/1.5),e=u*u*(3-2*u),C=CRATE[crateKind];if(d.away===undefined){d.away=Math.atan2(d.x-pl.x,d.z-pl.z)+.5}const ax=Math.sin(d.away)*3,az=Math.cos(d.away)*3,lie=groundAt(d.x+ax,d.z+az)-d.y;
    d.chute.position.set(e*ax,lerp(C.f+C.h,lie+.1-4.1*.06,e),e*az);d.chute.scale.set(1-e*.2,1-e*.94,1-e*.2);
    if(d.after>30){d.g.remove(d.chute);d.chute=null}}}
function dropThud(d){const dist=Math.hypot(pl.x-d.x,pl.z-d.z);if(dist<30)shake=Math.max(shake,.75*(1-dist/30));
  for(let i=0;i<26;i++){const a=i/26*TAU,s=2.2+Math.random()*2.2;part(d.x+Math.cos(a)*.8,d.y+.12,d.z+Math.sin(a)*.8,Math.cos(a)*s,.4+Math.random()*.7,Math.sin(a)*s,.9+Math.random()*.7,.35,1.5,'#b59670',.5,.6)}
  snd.place();fire('thud',{x:d.x,y:d.y,z:d.z})}

// ---- opening by hand: what can be struck, where, and how many blows it takes
const PRY={crate:[0,.55,0,.85,3,'wood','Hold click to break it open'],derrick:[.85,.45,.65,.75,3,'metal','Hold click to force the tool box'],truck:[1.55,.8,1.05,.75,3,'metal','Hold click to force the locker'],
  cairn:[0,.8,0,.85,2,'stone','Hold click to lift the stones'],meteor:[0,.6,0,1,3,'metal','Hold click to break off the iron'],painting:[0,1.35,.2,1.15,1,'stone','Click to look closely'],
  fossil:[0,.3,0,.9,3,'stone','Hold click to chip it free'],geode:[0,.45,0,.65,2,'stone','Hold click to crack it open'],strongbox:[0,.4,0,.8,3,'metal','Hold click to force the lock']};
const pryO=new THREE.Vector3(),pryD=new THREE.Vector3(),pryC=new THREE.Vector3();
function pryRay(max){let best=null;pryO.copy(camera.position);camera.getWorldDirection(pryD);
  const test=(x,y,z,r,o)=>{pryC.set(x,y,z).sub(pryO);const t=pryC.dot(pryD);if(t<0||t>max+r)return;const q=pryC.lengthSq()-t*t;if(q>r*r)return;const hit=Math.max(0,t-Math.sqrt(r*r-q));if(hit<=max&&(!best||hit<best.t))best={...o,t:hit,r,x,y,z}};
  for(const d of DROPS)if(d.solid&&d.open<0)test(d.x,d.y+.55,d.z,.85,{d});
  for(const f of FINDS)if(!f.hidden&&!f.taken&&Math.abs(f.x-pl.x)<8&&Math.abs(f.z-pl.z)<8){const p=PRY[f.k],c=Math.cos(f.ry),s=Math.sin(f.ry);test(f.x+p[0]*c+p[2]*s,f.y+p[1],f.z-p[0]*s+p[2]*c,p[3],{f})}
  return best}
// player.js loads after this file, so its aim is wrapped once the game is up
let aimBare;
hook('boot',()=>{aimBare=aim;aim=aimHands});
const aimHands=function(max=BREACH,links){const h=aimBare(max,links);if(links||pl.tool!=='dig')return h;const p=pryRay(Math.min(max,REACH+.6));
  // the thing must be the nearest, or barely under the skin of the ground (half dug out)
  if(p&&(!h||p.t<h.t+.3))return{kind:'find',t:p.t,p:pryO.clone().addScaledVector(pryD,p.t),n:UP.clone(),prop:p};return h};
let swing=0;
function pryBlow(q){const f=q.f,d=q.d,p=PRY[f?f.k:'crate'],n=p[4],o=d||f,i=o.hits=(o.hits||0)+1;o.since=0;pl.kick=1;pl.punch=1;shake=Math.max(shake,i>=n?.5:.22);
  const hx=lerp(q.x,pl.x,.3),hy=q.y+.15,hz=lerp(q.z,pl.z,.3),mat=p[5];
  burst(hx,hy,hz,i>=n?26:10,{c:mat==='wood'?'#a9814f':mat==='metal'?'#c9a56a':'#b7a28c',v:i>=n?4:2.4,l:.6,s:.11,g:11});
  mat==='wood'?snd.chop():snd.pick();fire('pry',{x:q.x,y:q.y,z:q.z,i,n,mat});
  if(i<n)return;
  if(d){d.open=0;d.solid=false;for(const k in d.items)give(k,d.items[k]);flyItems(d.x,d.y+CRATE[crateKind].f+.1,d.z,d.items);snd.unlock();burst(d.x,d.y+.2,d.z,30,{c:'#b59670',v:2.2,l:.7,s:.25,s2:.8,a:.3,g:1});marks=marks.filter(m=>m.n!=='Supply drop');drawMarks(true);hud();fire('crate',{x:d.x,y:d.y,z:d.z,items:d.items})}
  else{f.open=0;const K=FINDKINDS[f.k],inv={...game.inv};findTake(f);flyItems(q.x,q.y,q.z,K.give,.1);if(f.k==='crate')fire('crate',{x:f.x,y:f.y,z:f.z,items:K.give})}}
function pryTick(dt){const playing=mode==='play'&&pl.tool==='dig'&&!pl.driving,h=playing?aim(REACH):null,q=h?.kind==='find'?h.prop:null;
  pl.prying=null;if(q){const p=PRY[q.f?q.f.k:'crate'];pl.lay=p[6];pl.prying=p[5]}
  if(!q){swing=0;return}
  if(swing===0&&!mouseL)return;swing+=dt/.42;if(swing>=1){swing=0;pl.bite=0;pryBlow(q)}else pl.bite=swing}
hook('tick',dt=>{pryTick(dt);for(const d of[...DROPS])dropTick(d,dt);flyTick(dt);
  for(const f of FINDS){const m=f.mesh;if(!m||f.hidden)continue;if(f.since!==undefined&&f.since<2){f.since+=dt;
      if(m.userData.crate){if(f.open>=0){f.open+=dt;cratePose(m,3,f.since,f.open)}else cratePose(m,f.hits,f.since,-1)}
      else{const j=Math.exp(-f.since*8)*Math.sin(f.since*30);m.rotation.z=j*.035;m.scale.y=1-j*.03;if(f.open>=0){f.open+=dt;findPose(m,Math.min(1,f.open/.55))}}}}});
// a found crate that has been emptied stays where it was, in pieces
function findReset(){for(const f of FINDS){f.hits=0;delete f.since;f.open=f.taken?9:-1;if(f.mesh?.userData.crate)cratePose(f.mesh,0,9,f.open)}}
hook('build',b=>{const k=BUILD[b.type];if(k.link)return;for(const d of DROPS)if(d.open<0&&Math.abs(d.x-b.x)<k.w/2+.8&&Math.abs(d.z-b.z)<k.d/2+.8){const p=dropSpot();d.x=p.x;d.z=p.z;d.y=groundAt(p.x,p.z)+(d.air>=0?d.y-groundAt(d.x,d.z):0);d.g.position.set(d.x,d.y,d.z)}});
hook('save',x=>{x.drops=DROPS.filter(d=>d.open<0).map(d=>({x:+d.x.toFixed(2),z:+d.z.toFixed(2),items:d.items}))});
hook('load',x=>{dropClear();for(const d of x.drops||[])dropAdd(d.x,d.z,d.items,false);findReset()});
hook('world',()=>{dropClear();findReset()});

// ---- the finds' models (caves.js keeps what they are and where they lie)
// hinge and resting places, as built in foundry/world-engineer/finds.py
const FINDAT={cairn:{loot:[.62,0,.42]},meteor:{loot:[.55,0,.32]},fossil:{loot:[0,.15,0]},geode:{lid:[0,0,0]},strongbox:{lid:[0,.52,-.34],loot:[0,.13,0]},toolbox:{lid:[0,.33,-.22],loot:[0,.1,0]}};
// the locked box at the derrick and the truck: where it stands
const BOXAT={derrick:[.85,.235,.65,-.4],truck:[1.55,.58,1.04,0]};
function findParts(name,g){const A=findAsset(name);if(!A)return false;const P=FINDAT[name]||{};g.add(findMesh(A.body));
  for(const[k,node]of[['lid','p_lid'],['loot','p_loot']])if(A[node]){const m=findMesh(A[node]);m.position.set(...(P[k]||[0,0,0]));g.add(m);g.userData[k]=m}return true}
const findOwn=findModel;
findModel=function(f){if(f.k==='crate')return findAsset('crate')?crateRig(true):findOwn(f);const g=new THREE.Group();if(!findParts(f.k,g))return findOwn(f);
  const at=BOXAT[f.k];if(at){const b=new THREE.Group();if(findParts('toolbox',b)){b.position.set(at[0],at[1],at[2]);b.rotation.y=at[3];g.add(b);g.userData.loot=b.userData.loot;g.userData.lid=b.userData.lid}}
  g.userData.kind=f.k;return g};
// lids swing up and settle; the geode falls open; u runs 0..1
function findPose(m,u){const L=m.userData.lid;if(!L)return;const a=u>=1?1:1+Math.pow(u-1,3)+1.6*Math.pow(u-1,2)*Math.sin(u*Math.PI);
  if(m.userData.kind==='geode'){L.position.set(.2*a,.45*a,.05*a);L.rotation.z=-1.35*a}else L.rotation.x=-1.9*a}
findShow=function(f){const m=f.mesh;if(!m)return;m.visible=!f.hidden;if(m.userData.crate){if(f.taken&&!(f.since<2))cratePose(m,3,9,9);return}
  const l=m.userData.loot;if(l)l.visible=!f.taken;if(!(f.since<2))findPose(m,f.taken?1:0)};
// far off, the plainer mesh
let lodT=0;
hook('late',dt=>{if((lodT+=dt)<.4)return;lodT=0;const p=camera.position;
  for(const f of FINDS){const m=f.mesh;if(!m||!m.visible)continue;const far=Math.hypot(f.x-p.x,f.z-p.z)>(f.k==='truck'||f.k==='derrick'?45:22);if(far===!!m.userData.far)continue;m.userData.far=far;
    m.traverse(o=>{const a=o.userData.lod;if(a)o.geometry=far?a.far:a.geo})}});
FINDKINDS.painting.solid=[[-.9,0,.75],[0,0,.75],[.9,0,.75]];
FINDKINDS.truck.solid=[[-1.6,0,1.05],[0,0,1.05],[1.5,0,1],[2.8,0,.9]];
// put on the ground before these models loaded
hook('assets',()=>{for(const k in findAssets)delete findAssets[k]});
