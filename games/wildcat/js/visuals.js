// How buildings and belt items look and move. Detail switching is in batch.js; the hands are in player.js.
// ---- building visuals
const arrowGeo=(()=>{const g=new THREE.ConeGeometry(.32,.8,4);g.rotateZ(-Math.PI/2);return g})(),am=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.9,depthTest:false}),arrIn=am('#ffb13d'),arrOut=am('#57e08d'),arrBi=am('#6fd3ff');
const portPool=[];
function showPorts(){const t=pl.tool,k=t==='belt'?'s':t==='pipe'?'f':null;let n=0;if(k&&mode==='play')for(const b of blds){const d=BUILD[b.type];if(d.link||Math.hypot(b.x-pl.x,b.z-pl.z)>30)continue;for(let i=0;i<d.ports.length&&n<70;i++){const w=portW(b,i);if((w.k[0]==='f')!==(k==='f')||!free(b,i))continue;const m=portPool[n]||(portPool[n]=(()=>{const m=new THREE.Mesh(arrowGeo,arrIn);m.renderOrder=9;scene.add(m);return m})());n++;m.visible=true;const inn=w.k.endsWith('i');m.material=w.k==='f'?arrBi:inn?arrIn:arrOut;_q.copy(w.d).multiplyScalar(inn?-1:1);m.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),_q);m.position.copy(w.p).addScaledVector(w.d,.7+Math.sin(T*5)*.1);m.scale.setScalar(start&&start.b===b&&start.port===i?1.7:1)}}for(;n<portPool.length;n++)portPool[n].visible=false}
const mesh=(g,m,s=true)=>{const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=s;return o};
const lightGeo=new THREE.SphereGeometry(.18,10,8),flameGeo=new THREE.LatheGeometry([[0,-1.15],[.34,-1],[.56,-.55],[.5,0],[.3,.55],[.16,.95],[0,1.45]].map(p=>new THREE.Vector2(...p)),9),coreGeo=flameGeo.clone().scale(.55,.6,.55).translate(0,-.42,0),coreMat=new THREE.MeshBasicMaterial({color:'#fff0b0'});
function visual(b){const G=b.vis=new THREE.Group(),d=BUILD[b.type];
  if(b.type==='belt'){const[g,r]=ribbon(b.pts,b.cl);G.add(mesh(g,beltMat),mesh(r,paintMat()))}
  else if(b.type==='pipe'){G.add(mesh(tube(b.pts,.3,12),FM.none));for(const i of[0,b.pts.length-1]){const m=mesh(new THREE.CylinderGeometry(.38,.38,.18,14),FM.none);const a=b.pts[i?i-1:0],c=b.pts[i?i:1];m.position.copy(b.pts[i]);m.quaternion.setFromUnitVectors(UP,c.clone().sub(a).normalize());G.add(m)}}
  else if(b.type==='cable'){const m=mesh(tube(b.pts,.035,5),LM.dark,false);m.castShadow=true;G.add(m)}
  else{const M=model(b.type);const base=mesh(M.geo,M.mat||metal);G.userData.lod={base,M};G.position.set(b.x,b.y,b.z);if(b.type==='hub')G.userData.camp=M;
    if(b.type==='ppole'){G.add(base);base.quaternion.setFromUnitVectors(UP,new THREE.Vector3(...b.n))}
    else if(b.dv){G.rotation.y=-Math.atan2(b.dv[2],b.dv[0]);G.add(base)}
    else{G.rotation.y=-b.r*Math.PI/2;G.add(base);b.an=[];for(const p of M.parts||[]){const m=mesh(p.geo,p.mat||metal);m.position.set(...p.pos);G.add(m);b.an.push([m,p.tick])}
      if(M.light){b.li=new THREE.Mesh(lightGeo,LM.idle);b.li.position.set(...M.light);b.li.position.y+=.1;if(d.w<=2)b.li.scale.setScalar(.65);if(M.lamp)b.li.scale.setScalar(M.lamp);G.add(b.li)}
      for(const g of M.glow||[]){const m=new THREE.Mesh(g.geo,LM.dark);m.position.set(...g.pos);G.add(m);(b.gl??=[]).push([m,g.lamp?lampMat:glowMat])}
      if(M.win){G.userData.win=new THREE.Mesh(M.win,winDay);G.add(G.userData.win)}
      if(M.level){b.lv=new THREE.Mesh(M.level.geo,FM.none);b.lv.position.set(...M.level.pos);G.add(b.lv)}
      if(M.flame){b.fm=new THREE.Mesh(flameGeo,new THREE.MeshBasicMaterial({color:'#ff7a22',transparent:true,opacity:.75,depthWrite:false}));b.fm.add(new THREE.Mesh(coreGeo,coreMat));b.fm.position.set(...M.flame);G.add(b.fm)}}}
  scene.add(G)}
function unvisual(b){scene.remove(b.vis);if(BUILD[b.type].link)b.vis.traverse(o=>o.geometry?.dispose())}
// base camp is rebuilt whenever a milestone is reached (or a save is loaded)
function campSync(){const b=blds.find(b=>b.type==='hub');if(!b)return;const was=b.vis.userData.camp??=MC.hub;if(was===MC.hub&&MC.hub.lv===game.mile)return;
  scene.remove(b.vis);for(const g of[was.geo,was.far,was.win,...was.parts.flatMap(p=>[p.geo,p.far])])g?.dispose();visual(b);b.vis.userData.camp=MC.hub}
function animate(dt){campSync();let near=0;const lamps=[],dark=game.time<.25||game.time>.77;
  for(const b of blds){if(!b.an)continue;const D=Math.hypot(b.x-pl.x,b.y-pl.y,b.z-pl.z);if(b.type==='lamp'&&b.act)lamps.push([D,b]);
    if(D>95)continue;
    for(const[m,t]of b.an)t(m,T+b.id,b.act,dt,b);if(b.li)b.li.material=b.act?LM.on:(BUILD[b.type].mw&&b.busy)?LM.off:LM.idle;if(b.gl)for(const[m,k]of b.gl)m.material=b.act?k:LM.dark;
    const wn=b.vis.userData.win;if(wn)wn.material=dark&&(b.act||!BUILD[b.type].mw)?winLit:winDay;
    if(b.lv){const f=b.fn?b.fn.vol/b.fn.cap:0;b.lv.scale.y=Math.max(.01,f);b.lv.position.y=.85+1.7*f;b.lv.material=FM[b.fn?.fl||'none']}
    if(b.fm){b.fm.visible=!!b.act;if(b.act){b.fm.scale.set(1+Math.sin(T*19)*.15,1+Math.sin(T*23)*.25,1+Math.cos(T*17)*.15);b.fm.position.y=10.75;b.fm.rotation.set(Math.sin(T*7.3+b.id)*.09,T*3,Math.sin(T*9.1)*.09);if(Math.random()<dt*9)part(b.x,b.y+12,b.z,.3,3,.2,2.5,.5,2.2,'#2a2522',.5,-.3)}}
    const s=MODELS[b.type]&&MC[b.type].smoke;if(s&&b.act&&D<70&&Math.random()<dt*5){const p=local(b,s);part(p.x,p.y,p.z,(Math.random()-.5)*.4,1.6,(Math.random()-.5)*.4,2.6,.35,1.7,b.type==='burner'||b.type==='oilgen'?'#4a433e':'#d9d2c6',.42,-.25)}
    if(b.launch>0&&b.launch<14){const y=b.y+3+Math.pow(Math.max(0,b.launch-2.5),2)*3.2;for(let i=0;i<8;i++)part(b.x+(Math.random()-.5)*2,Math.min(y,200),b.z+(Math.random()-.5)*2,(Math.random()-.5)*9,-7,(Math.random()-.5)*9,1.6,1.2,4,i%3?'#e8ddcf':'#ffb35c',.8,-1);shake=Math.max(shake,.35)}
    if(b.act&&D<26&&BUILD[b.type].mw)near=Math.max(near,1-D/26)}
  snd.hum(near);lamps.sort((a,b)=>a[0]-b[0]);lampL.forEach((l,i)=>{const e=lamps[i];l.intensity=e?26:0;if(e)l.position.set(e[1].x,e[1].y+3,e[1].z)});beltMat.map.offset.y=-(T*bspeed())%1}
// ---- goods on the belts: full models close by, a light one past 14 m, one draw call each an item type
const itemMeshes={},_pv=new THREE.Vector3(),_ix=new THREE.Vector3(),_iy=new THREE.Vector3(),_iz=new THREE.Vector3(),_ifr=new THREE.Frustum(),_ipm=new THREE.Matrix4(),_isph=new THREE.Sphere(new THREE.Vector3(),.6);
const itemJit=new WeakMap();let jitN=0; // how each thing landed on the belt: a little aside, a little turned
const itemsOf=(id,far)=>{const key=far?id+'|far':id;let e=itemMeshes[key];if(!e)e=itemMeshes[key]={m:null,n:0,cap:0,geo:null};const geo=far?itemFar(id):itemModel(id);
  if(!e.m||e.n>=e.cap||e.geo!==geo){const cap=!e.m?64:e.n>=e.cap?e.cap*2:e.cap,m=new THREE.InstancedMesh(geo,itemMat,cap);m.frustumCulled=false;m.castShadow=!far;m.receiveShadow=!far;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if(e.m){m.instanceMatrix.array.set(e.m.instanceMatrix.array.subarray(0,e.n*16));scene.remove(e.m);e.m.dispose()}scene.add(m);e.m=m;e.cap=cap;e.geo=geo}return e};
function drawItems(){for(const k in itemMeshes)itemMeshes[k].n=0;
  _ifr.setFromProjectionMatrix(_ipm.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));const C=camera.position;
  for(const b of blds){if(b.type!=='belt'||!b.items.length)continue;if(b.pts[0].distanceTo(C)>110+b.len)continue;let j=b.pts.length-1;for(const it of b.items){while(j>1&&b.cl[j-1]>it.p)j--;const a=b.pts[j-1],c=b.pts[j],t=clamp((it.p-b.cl[j-1])/(b.cl[j]-b.cl[j-1]||1),0,1);_pv.copy(a).lerp(c,t);
      const d2=_pv.distanceToSquared(C);if(d2>12100)continue;_isph.center.copy(_pv);if(d2>64&&!_ifr.intersectsSphere(_isph))continue; // what is close but out of view still casts its shadow
      let h=itemJit.get(it);if(h===undefined){h=(++jitN*.618034)%1;itemJit.set(it,h)}
      _ix.subVectors(c,a).normalize();_iz.set(-_ix.z,0,_ix.x).normalize();_iy.crossVectors(_iz,_ix);
      const yaw=(h-.5)*.34,side=((h*7.13)%1-.5)*.1,cs=Math.cos(yaw),sn=Math.sin(yaw);
      _pv.addScaledVector(_iz,side).addScaledVector(_iy,.02);
      const ex=_ix.x*cs+_iz.x*sn,ey=_ix.y*cs+_iz.y*sn,ez=_ix.z*cs+_iz.z*sn,fx=_iz.x*cs-_ix.x*sn,fy=_iz.y*cs-_ix.y*sn,fz=_iz.z*cs-_ix.z*sn;
      _m.set(ex,_iy.x,fx,_pv.x, ey,_iy.y,fy,_pv.y, ez,_iy.z,fz,_pv.z, 0,0,0,1);
      const e=itemsOf(it.t,d2>196);e.m.setMatrixAt(e.n++,_m)}}
  for(const k in itemMeshes){const e=itemMeshes[k];if(!e.m)continue;e.m.count=e.n;e.m.visible=e.n>0;if(e.n){const u=e.m.instanceMatrix;if(u.addUpdateRange){u.clearUpdateRanges();u.addUpdateRange(0,e.n*16)}u.needsUpdate=true}}}
