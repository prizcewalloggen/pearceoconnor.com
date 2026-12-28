// Factory Engineer: batching, distance culling and detail levels for large factories.
// visuals.js keeps building b.vis and animating it. Those meshes are moved to a layer no camera draws, and what
// they look like is drawn here: machines as instances, belts, pipes and cables merged into ground chunks.
const BAT={far:40,shadow:70,small:110,chunk:48,ground:96,fine:32,pools:new Map(),chunks:new Map(),hidden:31,frame:0,on:true};
// how far the near meshes and the small stuff round a footing are drawn, by quality level
const BAT_REACH={ultra:[40,36],high:[32,30],medium:[26,22],low:[18,14]};
const batReach=()=>BAT_REACH[typeof gfx==='object'&&gfx.level||'high']||BAT_REACH.high;
const batFr=new THREE.Frustum(),batPV=new THREE.Matrix4(),batSph=new THREE.Sphere(),batHide=new THREE.Matrix4().makeScale(0,0,0);

// ---- one instanced mesh per shape, material and shadow setting
const batMatKey=m=>Array.isArray(m)?m.map(x=>x.id).join():m.id;
function batPool(g,m,cast){const key=g.id+':'+batMatKey(m)+(cast?'s':'');let P=BAT.pools.get(key);
  if(P&&P.count<P.userData.cap)return P;
  const cap=P?P.userData.cap*2:8,M=new THREE.InstancedMesh(g,m,cap);M.count=0;M.castShadow=cast;M.receiveShadow=true;M.frustumCulled=false;M.instanceMatrix.setUsage(THREE.DynamicDrawUsage);M.userData.cap=cap;
  if(P){M.instanceMatrix.array.set(P.instanceMatrix.array);M.count=P.count;scene.remove(P);P.dispose()}
  if(!g.userData.batWatch){g.userData.batWatch=1;g.addEventListener('dispose',batDrop)}
  scene.add(M);BAT.pools.set(key,M);return M}
// A model with a list of materials costs one draw for each of them, and again for every shadow cascade. Its shadow
// is therefore cast by a second copy of the shape in one piece, which writes nothing to the picture itself.
const batNoInk=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}),batSolids=new WeakMap();
function batSolid(g){let s=batSolids.get(g);if(!s){batSolids.set(g,s=new THREE.BufferGeometry());s.index=g.index;for(const n in g.attributes)s.setAttribute(n,g.attributes[n]);
    g.addEventListener('dispose',()=>{batSolids.delete(g);s.dispose()})}return s}
// a shape that is thrown away (base camp being rebuilt) takes its pools with it
function batDrop(e){const g=e.target;g.removeEventListener('dispose',batDrop);delete g.userData.batWatch;for(const[k,P]of BAT.pools)if(P.geometry===g){scene.remove(P);P.dispose();BAT.pools.delete(k)}}
// transparent things (flames, sprites) sort badly as instances, so they are left to draw themselves; a model with
// a material list is a machine with a pane of glass in it, and is worth batching all the same
const batSuits=o=>o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!o.renderOrder&&(Array.isArray(o.material)||!o.material.transparent);
// the meshes of one building that are batched, found again only when something was added to it
function batList(b){const G=b.vis,u=G.userData;let n=0;for(const c of G.children)n+=1+c.children.length;
  if(u.batN!==n){u.batN=n;u.bat=[];G.traverse(o=>{if(batSuits(o)){u.bat.push(o);o.layers.set(BAT.hidden)}})
    const s=new THREE.Box3().setFromObject(G).getBoundingSphere(new THREE.Sphere());s.radius+=1.5;u.batSph=s}
  return u.bat}

// ---- hills: is the whole building behind rising ground?
const batH=new Map();
function batHeight(x,z){const k=(x>>2)*4096+(z>>2);let h=batH.get(k);if(h===undefined)batH.set(k,h=surf((x>>2)*4+2,(z>>2)*4+2));return h}
hook('dig',()=>batH.clear());hook('start',()=>batH.clear());
function batBehindHill(c,s){const dx=s.center.x-c.x,dz=s.center.z-c.z,D=Math.hypot(dx,dz);if(D<60||c.y<batHeight(c.x|0,c.z|0))return false;
  const top=s.center.y+s.radius;for(let d=12;d<D-10;d+=6){const t=d/D;if(batHeight(c.x+dx*t|0,c.z+dz*t|0)>c.y+(top-c.y)*t+3)return true}return false}

// ---- belts, pipes and cables: merged by ground square and material
function batMerge(list){const names=Object.keys(list[0].geometry.attributes);let nv=0,ni=0;for(const o of list){const g=o.geometry;nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
  const out=new THREE.BufferGeometry(),I=new (nv>65535?Uint32Array:Uint16Array)(ni),A={};for(const n of names){const a=list[0].geometry.attributes[n];A[n]=new THREE.BufferAttribute(new a.array.constructor(nv*a.itemSize),a.itemSize,a.normalized)}
  const v=new THREE.Vector3(),nm=new THREE.Matrix3();let at=0,ii=0;
  for(const o of list){const g=o.geometry,n=g.attributes.position.count;o.updateWorldMatrix(true,false);nm.getNormalMatrix(o.matrixWorld);
    for(const k of names){const src=g.attributes[k],dst=A[k];dst.array.set(src.array.subarray(0,n*src.itemSize),at*src.itemSize);
      if(k==='position')for(let i=0;i<n;i++){v.fromBufferAttribute(src,i).applyMatrix4(o.matrixWorld);dst.setXYZ(at+i,v.x,v.y,v.z)}
      else if(k==='normal')for(let i=0;i<n;i++){v.fromBufferAttribute(src,i).applyMatrix3(nm).normalize();dst.setXYZ(at+i,v.x,v.y,v.z)}}
    if(g.index)for(let i=0;i<g.index.count;i++)I[ii++]=g.index.getX(i)+at;else for(let i=0;i<n;i++)I[ii++]=at+i;at+=n}
  for(const n of names)out.setAttribute(n,A[n]);out.setIndex(new THREE.BufferAttribute(I,1));out.computeBoundingSphere();return out}
// note which squares hold what; a square is rebuilt only when its contents or their paint changed
function batAdd(o,x,z,size){const cx=Math.floor(x/size),cz=Math.floor(z/size),m=o.material,key=size+':'+cx+','+cz+':'+m.id+':'+Object.keys(o.geometry.attributes).length;
  let C=BAT.chunks.get(key);if(!C)BAT.chunks.set(key,C={list:[],sig:0,was:-1,mesh:null,mat:m,x:(cx+.5)*size,z:(cz+.5)*size,size});
  C.list.push(o);C.mat=m;C.sig=(C.sig*31+o.id*7+o.geometry.id)%2147483647}
function batLinks(cam){
  for(const C of BAT.chunks.values()){C.list.length=0;C.sig=0}
  for(const b of blds){if(!b.vis||!b.vis.visible)continue;
    if(!BUILD[b.type].link){const list=groundOf(b);for(const o of list)batAdd(o,b.x,b.z,o.userData.fine?BAT.fine:BAT.ground);continue}
    if(!b.pts)continue;const p=b.pts[b.pts.length>>1];for(const o of batList(b))if(o.visible)batAdd(o,p.x,p.z,BAT.chunk)}
  for(const[k,C]of BAT.chunks){if(C.sig!==C.was){C.was=C.sig;if(C.mesh){scene.remove(C.mesh);C.mesh.geometry.dispose();C.mesh=null}
      if(C.list.length){C.mesh=new THREE.Mesh(batMerge(C.list),C.mat);C.mesh.receiveShadow=true;C.mesh.matrixAutoUpdate=false;if(C.mat.transparent)C.mesh.renderOrder=C.mat.userData.order||0;scene.add(C.mesh)}}
    if(!C.list.length){BAT.chunks.delete(k);continue}
    // soil and clods are only worth their triangles close by
    if(C.size===BAT.fine){const e=C.size/2,dx=Math.max(0,Math.abs(C.x-cam.position.x)-e),dz=Math.max(0,Math.abs(C.z-cam.position.z)-e);C.mesh.visible=Math.hypot(dx,dz)<batReach()[1]}
    C.mesh.castShadow=!C.mat.transparent&&!C.mat.userData.noCast&&Math.hypot(C.x-cam.position.x,C.z-cam.position.z)<BAT.shadow+C.size/2}}

// ---- machines
function batMachine(b,cam){const G=b.vis;if(!G.visible)return;const list=batList(b),u=G.userData,s=u.batSph,c=cam.position;
  const D=Math.hypot(s.center.x-c.x,s.center.z-c.z),seen=batFr.intersectsSphere(s);
  // near ones are kept even off screen, because their shadows reach into view
  if(!seen&&D>s.radius+30)return;
  if(D>=60&&(BAT.frame+b.id)%12===0)u.batHill=batBehindHill(c,s);if(u.batHill&&D>=60)return;
  const L=u.lod,far=u.batFar=D>batReach()[0]+(u.batFar?-3:1),cast=D<BAT.shadow;
  for(const o of list){if(!o.visible)continue;let g=o.geometry,small=false;
    let low=null; // the light version of this piece, when the model has one
    if(L&&o===L.base){low=L.M.far;g=far&&low?low:L.M.geo||g}
    else{const i=b.an?b.an.findIndex(a=>a[0]===o):-1;if(i>=0){const p=L?.M.parts?.[i];if(p?.far?.isBufferGeometry)low=p.far;if(far&&low)g=low}else{small=true;if(D>BAT.small)continue}}
    // shadows are thrown by the light version: its outline is the same and it is a fraction of the triangles
    let throws=cast&&!small&&o.castShadow;
    if(throws&&(low||Array.isArray(o.material))){const S=batPool(batSolid(low||g),batNoInk,true);S.setMatrixAt(S.count++,o.matrixWorld);throws=false}
    const P=batPool(g,o.material,throws);P.setMatrixAt(P.count++,o.matrixWorld)}}
function batDraw(r,sc,cam){
  BAT.frame++;for(const P of BAT.pools.values())P.count=0;
  batFr.setFromProjectionMatrix(batPV.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  for(const b of blds)if(b.vis&&!BUILD[b.type].link)batMachine(b,cam);
  batLinks(cam);
  junkDraw(cam);
  for(const P of BAT.pools.values()){P.visible=P.count>0;if(P.visible){P.instanceMatrix.clearUpdateRanges?.();P.instanceMatrix.updateRange={offset:0,count:P.count*16};P.instanceMatrix.needsUpdate=true}}}
scene.onBeforeRender=batDraw;

// ---- ground contact: a concrete pad that reaches down to the ground, trampled dirt round it, and stains that spread as it works
const groundMade=new WeakMap(),batNone=[],batGrime={};
const batNoPad=new Set(['pole','lamp','scaffold','outlet','foundation','bpole','ppole','pump','rig','belt','pipe','cable','splitter','merger','sorter','pmerger','lift','buggy']);
const batStain={pump:'#0d0a08',refinery:'#141009',oilgen:'#100c08',rig:'#0d0a08',miner:'#5a3522',burner:'#16130f',flare:'#14110d',smelter:'#1d1612',sump:'#0d0a08',injector:'#1a1014'};
let groundMats=null;
function groundMaterials(){if(groundMats)return groundMats;
  // blotchy alpha, the same every run
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#b4b4b4';x.fillRect(0,0,256,256);let s=7;const r=()=>(s=s*16807%2147483647)/2147483647;
  for(let i=0;i<900;i++){const px=r()*256,py=r()*256,q=2+r()*r()*26,v=r()<.5?255:30;for(const dx of[-256,0,256])for(const dy of[-256,0,256]){const g=x.createRadialGradient(px+dx,py+dy,0,px+dx,py+dy,q);g.addColorStop(0,`rgba(${v},${v},${v},.55)`);g.addColorStop(1,`rgba(${v},${v},${v},0)`);x.fillStyle=g;x.fillRect(px+dx-q,py+dy-q,q*2,q*2)}}
  const noise=new THREE.CanvasTexture(c);noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  const decal=(opacity,rough,order)=>{const m=new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,opacity,roughness:rough,metalness:0,alphaMap:noise,polygonOffset:true,polygonOffsetFactor:-2-order,polygonOffsetUnits:-2});m.userData.order=order;return m};
  const pad=typeof pbrMat==='function'?pbrMat('other/concrete',{space:'world',dirt:.6,wear:.5,tint:'#b9b2a4'}):new THREE.MeshStandardMaterial({color:'#8d887d',roughness:.9});
  const soil=typeof pbrMat==='function'?pbrMat('ground/gravel',{space:'world',tint:'#d2bea0'}):new THREE.MeshStandardMaterial({color:'#6b503a',roughness:1});
  soil.userData.noCast=true;
  return groundMats={pad,soil,dirt:decal(.85,.98,1),stain:[decal(.45,.5,2),decal(.75,.35,2),decal(1,.22,2)]}}
// a ring draped on the ground: rings is [outward distance, alpha, heap] from the edge of a w by d rectangle.
// heap lifts a ring by an uneven amount, for earth banked against a footing; step is the spacing round the edge
// the ground surface under a spot, to a centimetre, or null when there is none near height y
function batSurface(x,y,z){let h=y+2.4;if(dens(x,h,z)>0)return null;while(h>y-2.6){h-=.2;if(dens(x,h,z)>0){let lo=h,hi=h+.2;for(let i=0;i<5;i++){const m=(lo+hi)/2;dens(x,m,z)>0?lo=m:hi=m}return hi}}return null}
function batDrape(b,w,d,rings,color,step=1.1){const col=new THREE.Color(color),P=[],N=[],U=[],C=[],I=[],side=[];
  const per=(n,f)=>{for(let i=0;i<n;i++)side.push(f(i/n))};const nx=Math.max(3,Math.round(w/step)),nz=Math.max(3,Math.round(d/step));
  per(nx,t=>[-w/2+w*t,-d/2,0,-1]);per(nz,t=>[w/2,-d/2+d*t,1,0]);per(nx,t=>[w/2-w*t,d/2,0,1]);per(nz,t=>[-w/2,d/2-d*t,-1,0]);
  // round the corners off
  for(let i=0,k=0;i<4;i++){const c=side[k],n=i===0?[-.7,-.7]:i===1?[.7,-.7]:i===2?[.7,.7]:[-.7,.7];c[2]=n[0];c[3]=n[1];k+=i%2?nz:nx}
  const [cs,sn]=[[1,0],[0,1],[-1,0],[0,-1]][b.r&3],n=side.length;
  rings.forEach(([out,alpha,heap=0],j)=>side.forEach(([u,v,ou,ov],i)=>{const wob=1+(heap?.45*Math.sin(i*.9+b.id)+.35*Math.sin(i*2.7):.35*Math.sin(i*2.3+b.id))*(j?1:0),lump=heap>0?heap*Math.max(-.5,.6+.55*Math.sin(i*.83+b.id)*Math.sin(i*.29+2)+.4*Math.sin(i*2.1+j)):heap,lx=u+ou*out*wob,lz=v+ov*out*wob,x=b.x+lx*cs-lz*sn,z=b.z+lx*sn+lz*cs;
    const g=batSurface(x,b.y,z),there=g!==null;
    P.push(x,(there?g:b.y)+(heap?lump:.06+j*.004),z);N.push(0,1,0);U.push(x/3.5,z/3.5);C.push(col.r,col.g,col.b,there?alpha:0)}));
  for(let j=0;j+1<rings.length;j++)for(let i=0;i<n;i++){const a=j*n+i,c=j*n+(i+1)%n;I.push(a,c,a+n,c,c+n,a+n)}
  const g=new THREE.BufferGeometry();for(const[k,a,s]of[['position',P,3],['normal',N,3],['uv',U,2],['color',C,4]])g.setAttribute(k,new THREE.Float32BufferAttribute(a,s));g.setIndex(I);
  if(rings.some(r=>r[2]))g.computeVertexNormals();return g}
// loose clods and stones kicked up against a footing, scattered the same way every time
const batClod=new THREE.IcosahedronGeometry(1,0);
function batClods(b,w,d){let s=b.id*7919%2147483646+1;const r=()=>(s=s*16807%2147483647)/2147483647,list=[],[cs,sn]=[[1,0],[0,1],[-1,0],[0,-1]][b.r&3];
  // half of them lie in clumps right against the footing, the rest are strewn further out
  // small ones run the whole way round, so no stretch of the edge is left clean
  let clump=0;const round=(w+d)*2,even=Math.round(round/.16),all=Math.round((w+d)*11);for(let i=all+even;i--;){const edge=i>=all,near=!edge&&i&1;if(near&&i%10===1)clump=r()*round;
    const side=edge?((i-all+r()*.8)*round/even)%round:near?(clump+(r()-.5)*.9+round)%round:r()*round,out=edge?.05+r()*.12:near?.06+r()*r()*.22:.05+r()*r()*r()*.9;let u,v;
    if(side<w){u=side-w/2;v=-d/2-out}else if(side<w+d){u=w/2+out;v=side-w-d/2}else if(side<w*2+d){u=side-w-d-w/2;v=d/2+out}else{u=-w/2-out;v=side-w*2-d-d/2}
    const x=b.x+u*cs-v*sn,z=b.z+u*sn+v*cs,g=batSurface(x,b.y,z);if(g===null)continue;
    const m=new THREE.Mesh(batClod),q=near?.06+r()*r()*.13:edge?.035+r()*.045:.025+r()*r()*.09;m.position.set(x,g+q*.25+(near||edge?.055:0),z); /* near and edge ones ride on the bank */m.rotation.set(r()*3,r()*6,r()*3);m.scale.set(q*(1+r()),q*.6,q);list.push(m)}
  return list.length?batMerge(list):null}
function groundOf(b){let G=groundMade.get(b);const level=batStain[b.type]?Math.min(3,Math.floor((batGrime[b.id]||0)/90)):0;
  if(G&&G.level===level)return G.list;
  const d=BUILD[b.type];if(batNoPad.has(b.type)||b.dv||d.wall||d.w<2)return batNone;const M=groundMaterials(),w=b.type==='hub'?d.w:d.w+.5,q=b.type==='hub'?d.d:d.d+.5;
  if(!G){G={list:[],base:[]};groundMade.set(b,G);const [W,Q]=b.r&1?[q,w]:[w,q];
    if(dens(b.x,b.y-.8,b.z)>0||dens(b.x,b.y-1.6,b.z)>0){ // on the ground, not on a foundation or a deck
      let low=b.y;for(const i of[-W/2,0,W/2])for(const j of[-Q/2,0,Q/2])low=Math.min(low,Math.max(b.y-2.4,facFloor(b.x+i,b.y,b.z+j,.6)-.2));
      // a poured footing that widens downwards, with a lip round its top
      const h=b.y-low+.25,pad=new THREE.BoxGeometry(W,h,Q),P=pad.attributes.position;for(let i=0;i<P.count;i++)if(P.getY(i)<0){P.setX(i,P.getX(i)*(1+h*.22/W));P.setZ(i,P.getZ(i)*(1+h*.22/Q))}
      pad.computeVertexNormals();pad.translate(b.x,b.y+.03-h/2,b.z);const lip=new THREE.BoxGeometry(W+.16,.14,Q+.16);lip.translate(b.x,b.y-.04,b.z);G.base.push(new THREE.Mesh(pad,M.pad),new THREE.Mesh(lip,M.pad));
      // earth heaped against the footing, so no edge of it runs ruler straight; its outer rim dives into the ground
      // the camp's deck is low: its bank stays under the painted edge
      const [h0,o]=b.type==='hub'?[.095,.04]:[.1,0];const bank=new THREE.Mesh(batDrape(b,w+o*2,q+o*2,[[0,1,h0],[.18,1,h0*.8],[.4,1,h0*.35],[.7,1,-.04]],'#ffffff',.3),M.soil),clods=batClods(b,w,q);
      for(const m of[bank,clods&&new THREE.Mesh(clods,M.soil)])if(m){m.userData.fine=true;G.base.push(m)}
      G.base.push(new THREE.Mesh(batDrape(b,w,q,[[-.3,1],[.25,1],[.8,.85],[1.4,.5],[2.1,0]].map(([o,a])=>[b.type==='hub'&&o>0?o*1.7:o,a]),'#5e4631'),M.dirt))}}
  G.level=level;G.stain?.geometry.dispose();G.stain=null;
  if(level&&G.base.length)G.stain=new THREE.Mesh(batDrape(b,w*.5,q*.5,[[0,.9],[w*.28+level*.25,1],[w*.28+.5+level*.7,0]],batStain[b.type]),M.stain[level-1]);
  return G.list=G.stain?[...G.base,G.stain]:G.base}
// digging changes the ground: redo the pieces near the hole
hook('dig',(x,y,z,r)=>{for(const b of blds)if(!BUILD[b.type].link&&Math.abs(b.x-x)<r+9&&Math.abs(b.z-z)<r+9)groundMade.delete(b)});
hook('sim',dt=>{for(const b of blds)if(b.act&&batStain[b.type])batGrime[b.id]=Math.min(600,(batGrime[b.id]||0)+dt)});
hook('remove',b=>{delete batGrime[b.id]});
hook('save',x=>{const o={};for(const k in batGrime)if(batGrime[k]>=90)o[k]=Math.round(batGrime[k]);if(Object.keys(o).length)x.grime=o});
hook('load',x=>{for(const k in batGrime)delete batGrime[k];Object.assign(batGrime,x.grime||{})});

// ---- power lines stir in the wind
const wireU={value:0};let wireMat=null;
function wireMaterial(){if(wireMat)return wireMat;wireMat=new THREE.MeshStandardMaterial({color:'#17181a',roughness:.45,metalness:.6});wireMat.defines={USE_UV:''};
  wireMat.onBeforeCompile=s=>{s.uniforms.wireT=wireU;s.vertexShader='uniform float wireT;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    { float hang=sin(3.14159*uv.x), ph=wireT*1.5+position.x*.13+position.z*.11; transformed.x+=sin(ph)*hang*.11; transformed.z+=cos(ph*.8)*hang*.11; transformed.y+=sin(ph*2.1)*hang*.035; }`)};
  return wireMat}
hook('build',b=>{if(b.type==='cable')b.vis.children[0].material=wireMaterial()});
hook('late',()=>{wireU.value=T});

// ---- a blown fuse throws sparks from every generator and pole on the line
const batSparks=[];
hook('trip',n=>{for(const b of n.m)if((BUILD[b.type].gen||b.type==='pole'||b.type==='outlet')&&batSparks.length<24)batSparks.push({p:local(b,BUILD[b.type].pw),left:1.6,next:Math.random()*.2})});
hook('late',dt=>{for(let i=batSparks.length;i--;){const s=batSparks[i];s.left-=dt;if((s.next-=dt)<=0){s.next=.08+Math.random()*.25;burst(s.p.x,s.p.y,s.p.z,7,{c:'#ffd27a',v:3.5,vy:1,l:.45,s:.09,s2:.02})}if(s.left<=0)batSparks.splice(i,1)}});

// ---- the yard: ground round the machines is trampled, rutted by wheels and spotted with oil.
// One sheet per square of ground, draped on the terrain: how worn each point is, and how far it lies from the
// nearest wheel track, are worked out per corner, so nothing is ever laid twice over the same spot. Looks only.
const YARD={cell:32,step:1,reach:6.5,cells:new Map(),dirty:new Set(),paths:[],near:new Map(),stale:true,show:110};
const yardU={ruts:{value:1},spots:{value:1}};
const yardOn=b=>!batNoPad.has(b.type)&&!b.dv&&!BUILD[b.type].wall&&BUILD[b.type].w>=2&&!BUILD[b.type].link||b.type==='pump'||b.type==='rig';
const yardKey=(i,j)=>i+','+j;
// squares touched by a box of ground
function yardTouch(x0,z0,x1,z1,f){const c=YARD.cell;for(let i=Math.floor(x0/c);i<=Math.floor(x1/c);i++)for(let j=Math.floor(z0/c);j<=Math.floor(z1/c);j++)f(yardKey(i,j),i,j)}
// every machine has a track to the nearest building put up before it (or to camp), so yards join up
function yardPlan(){YARD.stale=false;const list=blds.filter(yardOn),paths=[],near=new Map();
  const add=(k,kind,v)=>{let C=near.get(k);if(!C)near.set(k,C={b:[],p:[],r:[]});C[kind].push(v)};
  for(const b of list){const d=BUILD[b.type],s=Math.max(d.w,d.d)/2+YARD.reach;yardTouch(b.x-s,b.z-s,b.x+s,b.z+s,k=>add(k,'b',b));
    if(b.type==='hub')continue;let to=null,best=45;
    for(const o of list){if(o===b||!(o.id<b.id||o.type==='hub'))continue;const q=Math.hypot(o.x-b.x,o.z-b.z);if(q<best&&Math.abs(o.y-b.y)<1.5){best=q;to=o}}
    if(!to)continue;const dx=to.x-b.x,dz=to.z-b.z,L=Math.hypot(dx,dz)||1,bow=Math.sin(b.id*2.7)*Math.min(6,L*.28),mx=(b.x+to.x)/2-dz/L*bow,mz=(b.z+to.z)/2+dx/L*bow;
    let px=b.x,pz=b.z,run=0;const n=Math.max(2,Math.ceil(L/3));
    for(let i=1;i<=n;i++){const t=i/n,u=1-t,x=u*u*b.x+2*u*t*mx+t*t*to.x,z=u*u*b.z+2*u*t*mz+t*t*to.z,s={ax:px,az:pz,bx:x,bz:z,at:run};run+=Math.hypot(x-px,z-pz);px=x;pz=z;paths.push(s);
      yardTouch(Math.min(s.ax,x)-3,Math.min(s.az,z)-3,Math.max(s.ax,x)+3,Math.max(s.az,z)+3,k=>add(k,'p',s))}}
  // machines that stand together are one works: trodden between, with a drive running round the outside
  const seen=new Set();YARD.works=[];
  for(const a of list){if(seen.has(a))continue;const group=[a];seen.add(a);
    for(let i=0;i<group.length;i++)for(const o of list)if(!seen.has(o)&&Math.abs(o.x-group[i].x)<20&&Math.abs(o.z-group[i].z)<20&&Math.abs(o.y-a.y)<1.5){seen.add(o);group.push(o)}
    if(group.length<3)continue;let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,y=0;for(const b of group){x0=Math.min(x0,b.x);x1=Math.max(x1,b.x);z0=Math.min(z0,b.z);z1=Math.max(z1,b.z);y+=b.y}
    const box={x0:x0-7,z0:z0-7,x1:x1+7,z1:z1+7,y:y/group.length};YARD.works.push(box);yardTouch(box.x0,box.z0,box.x1,box.z1,k=>add(k,'r',box));
    const c=4,pts=[[box.x0+c,box.z0],[box.x1-c,box.z0],[box.x1,box.z0+c],[box.x1,box.z1-c],[box.x1-c,box.z1],[box.x0+c,box.z1],[box.x0,box.z1-c],[box.x0,box.z0+c]];let run=0;
    for(let i=0;i<8;i++){const p=pts[i],q=pts[(i+1)%8],L=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.max(1,Math.ceil(L/3));let px=p[0],pz=p[1];
      for(let j=1;j<=n;j++){const t=j/n,w=j<n?Math.sin((run+L*t)*.21)*1.1:0,x=p[0]+(q[0]-p[0])*t+w*(q[1]-p[1])/(L||1),z=p[1]+(q[1]-p[1])*t-w*(q[0]-p[0])/(L||1),s={ax:px,az:pz,bx:x,bz:z,at:run+L*(j-1)/n};px=x;pz=z;
        yardTouch(Math.min(s.ax,x)-3,Math.min(s.az,z)-3,Math.max(s.ax,x)+3,Math.max(s.az,z)+3,k=>add(k,'p',s))}
      run+=L}}
  // only squares whose machines or tracks changed are laid again
  for(const[k,C]of near){C.sig=C.b.map(b=>b.id).join()+'|'+C.r.map(o=>[o.x0,o.z0,o.x1,o.z1].map(Math.round)).join()+'|'+C.p.map(s=>(s.ax*7+s.az*13+s.bx*17+s.bz*19).toFixed(0)).join();if(YARD.near.get(k)?.sig!==C.sig)YARD.dirty.add(k)}
  for(const k of YARD.near.keys())if(!near.has(k))YARD.dirty.add(k);
  YARD.paths=paths;YARD.near=near}
function yardAt(C,x,z){let wear=0,across=9,along=0;
  for(const b of C.b){const d=BUILD[b.type],w=(b.r&1?d.d:d.w)/2,h=(b.r&1?d.w:d.d)/2,q=Math.hypot(Math.max(0,Math.abs(x-b.x)-w),Math.max(0,Math.abs(z-b.z)-h));
    if(q<YARD.reach){const v=1-q/YARD.reach;wear=Math.max(wear,v*(2-v))}}
  for(const o of C.r){const q=Math.min(x-o.x0,o.x1-x,z-o.z0,o.z1-z);if(q>0)wear=Math.max(wear,Math.min(.62,q*.25))}
  for(const s of C.p){const dx=s.bx-s.ax,dz=s.bz-s.az,l=dx*dx+dz*dz||1,t=clamp(((x-s.ax)*dx+(z-s.az)*dz)/l,0,1),ex=x-s.ax-dx*t,ez=z-s.az-dz*t,q=Math.hypot(ex,ez);
    if(q<Math.abs(across)){across=dx*ez-dz*ex<0?-q:q;along=s.at+Math.sqrt(l)*t}}
  return[wear,across,along]}
let yardMat=null;
function yardNoise(){const a=new Uint8Array(256*256*4);let v=7;for(let i=0;i<a.length;i+=4){v=v*16807%2147483647;a[i]=a[i+1]=a[i+2]=v&255;a[i+3]=255}
  const t=new THREE.DataTexture(a,256,256);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t}
function yardMaterial(){if(yardMat)return yardMat;
  yardMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.96,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  yardMat.onBeforeCompile=s=>{Object.assign(s.uniforms,{yRuts:yardU.ruts,ySpots:yardU.spots,yTex:{value:yardNoise()}});
    s.vertexShader='attribute vec3 yard;varying vec3 vYard,vYW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vYard=yard;vYW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=`uniform float yRuts,ySpots;varying vec3 vYard,vYW;
uniform sampler2D yTex;
float yH=0.;
float yn(vec2 p){vec2 f=fract(p);return texture2D(yTex,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;} // value noise from a table: one read, not four sines
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    { vec2 p=vYW.xz; float big=yn(p*.23), mid=yn(p*1.1+7.), fine=yn(p*6.3), grit=yn(p*19.);
      float wear=vYard.x, sway=vYard.y+(yn(p*.31+9.)-.5)*1.1+(yn(p*1.6+4.)-.5)*.22, a=abs(sway);
      float patchy=smoothstep(.25,.75,wear+(big-.5)*.75+(mid-.5)*.45);
      vec3 c=mix(vec3(.11,.062,.033),vec3(.27,.17,.09),smoothstep(.34,.66,mid*.55+big*.45))*(.7+.6*fine);
      float al=patchy*(.62+.33*smoothstep(.3,.7,mid));
      // two wheel ruts with their tread, a paler crown of loose dirt beside each
      float lane=smoothstep(2.1,1.2,a+(mid-.5)*.7)*yRuts, rut=smoothstep(.34,.14,abs(a-.74+(mid-.5)*.2+(fine-.5)*.09))*yRuts*step(a,1.7)*(.3+.7*smoothstep(.25,.6,yn(p*.55+2.)));
      // an older pass, fainter, that did not keep to the same line
      rut=max(rut,.5*smoothstep(.28,.1,abs(abs(sway+.5+(yn(p*.22+17.)-.5)*1.3)-.74))*yRuts*step(a,1.8)*smoothstep(.45,.7,yn(p*.4+23.)));
      float tread=.45+.55*smoothstep(.35,.65,abs(fract(vYard.z*2.6+abs(a-.74)*2.2)-.5)*2.);
      c=mix(c,vec3(.36,.255,.155)*(.75+.5*fine),lane*.8); al=max(al,lane*.78*(.75+big*.4));
      c=mix(c,vec3(.06,.036,.022)*tread*(.85+.3*fine),rut); al=max(al,rut*(.82+.18*smoothstep(.2,.7,big)));
      float crown=smoothstep(.16,.02,abs(a-1.08))*yRuts; c=mix(c,vec3(.29,.19,.1)*(.7+.6*fine),crown*.7); al=max(al,crown*.55*mid);
      // pale pebbles pressed into it, and oil dripped where machines stand
      float peb=smoothstep(.8,.9,grit)*patchy; c=mix(c,vec3(.27,.19,.12)*(.5+yn(p*41.)),peb*.85);
      // close up: coarse sand and chippings, each lit on one side; gone again before it could shimmer
      float near=1.-smoothstep(.012,.05,fwidth(p.x)+fwidth(p.y));
      vec2 q=mat2(.8,.6,-.6,.8)*p+vec2(yn(p*11.),yn(p*13.+5.))*.03; /* turned and jittered, so the grain shows no rows */
      float sand=yn(q*47.+13.)-.5, chip=smoothstep(.72,.8,yn(q*29.+41.));
      c*=1.+near*(sand*.7); c=mix(c,vec3(.37,.28,.19)*(.55+.8*yn(p*9.+61.)),chip*near*patchy*.75); al=max(al,chip*near*patchy*.9);
      yH=near*(sand*.006+chip*.014)+rut*(tread*.022-.045)+crown*.025+peb*.012+(fine-.5)*.012*patchy+(mid-.5)*.03*patchy;
      float pool=yn(p*1.4+31.)+(yn(p*5.3+11.)-.5)*.5+(yn(p*17.)-.5)*.3, where=smoothstep(.6,.95,wear)*smoothstep(.45,.8,yn(p*.4+3.))*ySpots;
      float oil=where*max(smoothstep(.6,.92,pool)*.75,smoothstep(.78,.9,yn(p*9.+5.))*smoothstep(.42,.62,pool));
      c=mix(c,vec3(.032,.022,.013),oil); al=max(al,oil*.85);
      diffuseColor=vec4(c,al*(.9+.2*fine)); }`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    { // the ruts, crowns and pebbles catch the sun
      vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
      normal=normalize(abs(det)*normal-sign(det)*(dFdx(yH)*r1+dFdy(yH)*r2)); }`)};
  return yardMat}
// grass does not grow under wheels: tufts on the tracks and the worn middle are tucked away, and put back when
// the machines that wore them are gone (the plants themselves are the world's; nothing about them is changed)
let yardBits=null,yardBitsOf=null,yardBitsN=0;const yardHid=new Map(),yardZero=new THREE.Matrix4().makeScale(0,0,0);
function yardGrass(k){for(const[b,m]of yardHid.get(k)||[])if(!b.gone){b.m.setMatrixAt(b.i,m);b.m.instanceMatrix.needsUpdate=true}yardHid.delete(k)}
function yardMow(k,C){if(typeof bits==='undefined')return;
  if(yardBitsOf!==bits||yardBitsN!==bits.length){yardBitsOf=bits;yardBitsN=bits.length;yardBits=new Map();for(const b of bits){const q=yardKey(Math.floor(b.x/YARD.cell),Math.floor(b.z/YARD.cell));let l=yardBits.get(q);if(!l)yardBits.set(q,l=[]);l.push(b)}}
  const hid=[];for(const b of yardBits.get(k)||[]){if(b.gone)continue;const[wear,across]=yardAt(C,b.x,b.z),chance=(b.x*12.9898+b.z*78.233)%1;
    if(Math.abs(across)<1.9||wear>.2+Math.abs(chance)*.6){const m=new THREE.Matrix4();b.m.getMatrixAt(b.i,m);b.m.setMatrixAt(b.i,yardZero);b.m.instanceMatrix.needsUpdate=true;hid.push([b,m])}}
  if(hid.length)yardHid.set(k,hid)}
function yardLay(k){yardGrass(k);const old=YARD.cells.get(k);if(old){scene.remove(old);old.geometry.dispose();YARD.cells.delete(k)}
  const C=YARD.near.get(k);if(!C)return;yardMow(k,C);const[i,j]=k.split(',').map(Number),n=Math.round(YARD.cell/YARD.step),x0=i*YARD.cell,z0=j*YARD.cell;
  const ref=C.b.length?C.b.reduce((s,b)=>s+b.y,0)/C.b.length:null,V=new Array((n+1)*(n+1)),P=[],N=[],A=[],I=[];
  const vert=(a,c)=>{const at=c*(n+1)+a;if(V[at]!==undefined)return V[at];const x=x0+a*YARD.step,z=z0+c*YARD.step,[wear,across,along]=yardAt(C,x,z);
    let y=ref??surf(x,z),g=null;for(const b of C.b)if(Math.abs(b.x-x)<9&&Math.abs(b.z-z)<9){y=b.y;break}g=batSurface(x,y,z);if(g===null){const t=surf(x,z);g=Math.abs(t-y)<6?t:null}
    if(g===null)return V[at]=null;P.push(x,g+.035,z);N.push(0,1,0);A.push(wear,across,along);return V[at]={i:P.length/3-1,y:g,on:wear>.02||Math.abs(across)<2.4}};
  for(let c=0;c<n;c++)for(let a=0;a<n;a++){const cx=x0+(a+.5)*YARD.step,cz=z0+(c+.5)*YARD.step,[w,q]=yardAt(C,cx,cz);if(w<.02&&Math.abs(q)>2.8)continue;
    const p=vert(a,c),r=vert(a+1,c),s=vert(a,c+1),t=vert(a+1,c+1);if(!p||!r||!s||!t)continue;if(Math.max(p.y,r.y,s.y,t.y)-Math.min(p.y,r.y,s.y,t.y)>.7)continue; /* no sheet on a bank or a ledge */
   
    I.push(p.i,s.i,r.i,r.i,s.i,t.i)}
  if(!I.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('yard',new THREE.Float32BufferAttribute(A,3));g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
  const m=new THREE.Mesh(g,yardMaterial());m.receiveShadow=true;m.renderOrder=-1;m.matrixAutoUpdate=false;m.userData.x=x0+YARD.cell/2;m.userData.z=z0+YARD.cell/2;scene.add(m);YARD.cells.set(k,m)}
// a few squares a frame, nearest first, so building never stutters
function yardTick(ms=4){if(YARD.stale)yardPlan();const t=performance.now();
  if(YARD.dirty.size){const d=k=>{const[i,j]=k.split(',');return Math.hypot((+i+.5)*YARD.cell-camera.position.x,(+j+.5)*YARD.cell-camera.position.z)};
    for(const k of [...YARD.dirty].sort((a,b)=>d(a)-d(b))){YARD.dirty.delete(k);yardLay(k);if(performance.now()-t>ms)break}}
  for(const m of YARD.cells.values())m.visible=Math.hypot(m.userData.x-camera.position.x,m.userData.z-camera.position.z)<YARD.show}
function yardClear(){for(const k of [...yardHid.keys()])yardGrass(k);yardBitsOf=null;for(const m of YARD.cells.values()){scene.remove(m);m.geometry.dispose()}YARD.cells.clear();YARD.near=new Map();YARD.dirty.clear();YARD.stale=true}
hook('build',b=>{if(yardOn(b))YARD.stale=true});
hook('remove',b=>{if(yardOn(b))YARD.stale=true});
hook('start',yardClear);
hook('dig',(x,y,z,r)=>yardTouch(x-r,z-r,x+r,z+r,k=>{if(YARD.near.has(k))YARD.dirty.add(k)}));
hook('late',()=>yardTick());

// ---- yard clutter (the Model Artist's clutter()): stacked against the walls of machines, by a seed made from where
// each one stands. No collision and nothing saved: it keeps clear of ports, belts, pipes and every footprint, and is
// laid out again whenever anything is built or taken down, so it never takes a build spot.
const JUNK_SETS=[['pallets','crate'],['drums','drum_down'],['reel','hose'],['toolbox','bucket'],['pallet','bags'],['pipes'],['drum','bucket'],['crate','toolbox'],['pallet','drum'],['hose','drum']];
const JUNK={list:[],stale:true,far:18,show:48,shadow:16};
hook('build',()=>JUNK.stale=true);hook('remove',()=>JUNK.stale=true);hook('start',()=>{JUNK.stale=true;JUNK.list=[]});hook('dig',()=>JUNK.stale=true);
function junkLay(){
  if(typeof clutter!=='function'||!clutter('crate'))return; // the models are still loading
  JUNK.stale=false;JUNK.list=[];
  // what must be kept clear, filed by ground square
  const G=new Map(),file=(x0,z0,x1,z1,o)=>{for(let i=Math.floor(x0/8);i<=Math.floor(x1/8);i++)for(let j=Math.floor(z0/8);j<=Math.floor(z1/8);j++){const k=i+','+j;let l=G.get(k);if(!l)G.set(k,l=[]);l.push(o)}};
  const rect=(x0,z0,x1,z1,m)=>file(x0-m,z0-m,x1+m,z1+m,{x0:x0-m,z0:z0-m,x1:x1+m,z1:z1+m});
  const seg=(a,b,m)=>file(Math.min(a.x,b.x)-m,Math.min(a.z,b.z)-m,Math.max(a.x,b.x)+m,Math.max(a.z,b.z)+m,{a,b,m});
  for(const b of blds){const d=BUILD[b.type];
    if(d.link){if(b.pts)for(let i=1;i<b.pts.length;i++)seg(b.pts[i-1],b.pts[i],b.type==='cable'?.3:.8);continue}
    for(const q of [pickBox(b),...b.boxes||[]])rect(q[0],q[2],q[3],q[5],.05);
    if(!b.dv&&!d.wall)for(let i=0;i<d.ports.length;i++){const w=portW(b,i);seg(w.p,{x:w.p.x+w.d.x*3.2,z:w.p.z+w.d.z*3.2},.9)}}
  const clear=(x,z,r)=>{for(const o of G.get(Math.floor(x/8)+','+Math.floor(z/8))||[]){
      if(o.a){const dx=o.b.x-o.a.x,dz=o.b.z-o.a.z,t=clamp(((x-o.a.x)*dx+(z-o.a.z)*dz)/(dx*dx+dz*dz||1),0,1);if(Math.hypot(x-o.a.x-dx*t,z-o.a.z-dz*t)<o.m+r)return false}
      else if(x+r>o.x0&&x-r<o.x1&&z+r>o.z0&&z-r<o.z1)return false}return true};
  for(const b of blds){if(!yardOn(b)||b.type==='hub')continue;const d=BUILD[b.type],w=(b.r&1?d.d:d.w)/2,h=(b.r&1?d.w:d.d)/2;
    let s=(Math.round(b.x*4)*73856093^Math.round(b.z*4)*19349663)>>>0||1;const r=()=>(s=s*16807%2147483647)/2147483647;r();r();
    let want=2+(r()<.6)+(r()<.3);
    for(let tries=0;want&&tries<28;tries++){const face=r()*4|0,side=r()<.5?-1:1,set=JUNK_SETS[r()*JUNK_SETS.length|0];
      const nx=[0,1,0,-1][face],nz=[-1,0,1,0][face];let at=side*((face&1?h:w)-.55-r()*.3),placed=0; /* from a corner inward: the middle of a face is where you stand */
     
      for(const name of set){const c=clutter(name);if(!c)continue;const turn=(face&1?Math.PI/2:0)+(r()-.5)*.5+(r()<.5?Math.PI:0);
        const[sx,,sz]=c.size,half=Math.max(sx,sz)/2,out=half+.12+r()*.25;
        const x=b.x+(face&1?nx*(w+out):at),z=b.z+(face&1?at:nz*(h+out));if(side*at<.5)break;at-=side*(half*2+.08);
        if(!clear(x,z,half*.85))continue;const y=batSurface(x,b.y,z);if(y===null||Math.abs(y-b.y)>.6)continue;
        rect(x-half,z-half,x+half,z+half,0);placed++;
        JUNK.list.push({name,x,y,z,id:b.id,m:new THREE.Matrix4().makeRotationY(turn).setPosition(x,y-.02,z)})}
      if(placed)want--}}
  if(YARD.stale)yardPlan();junkStacks(clear,rect)}
// spare stock is stood in stacks just outside the drive: seen from across the yard, never underfoot at a machine
const JUNK_STACKS=[['pallets','drums','crate'],['reel','pallet','bags','bucket'],['drums','drum_down','pipes'],['crate','crate','toolbox','drum'],['pipes','pallets','reel']];
function junkStacks(clear,rect){for(const o of YARD.works){const W=o.x1-o.x0,D=o.z1-o.z0;
    for(const[x0,z0,ux,uz,L,nx,nz]of[[o.x0,o.z1,1,0,W,0,-1],[o.x0,o.z0,1,0,W,0,1],[o.x0,o.z0,0,1,D,1,0],[o.x1,o.z0,0,1,D,-1,0]]){
      let s=(Math.round(x0*4)*73856093^Math.round(z0*4)*19349663^(nx*7+nz*13+29))>>>0||1;const r=()=>(s=s*16807%2147483647)/2147483647;r();r();
      for(let d=5+r()*4;d<L-4;d+=11+r()*7){let at=d,back=-(2.1+r()*.8);const set=JUNK_STACKS[r()*JUNK_STACKS.length|0];
        for(const name of set){const c=clutter(name);if(!c)continue;const[sx,,sz]=c.size,half=Math.max(sx,sz)/2,x=x0+ux*at+nx*(back+r()*.5),z=z0+uz*at+nz*(back+r()*.5);at+=half*2+.05;
          if(!clear(x,z,half*.85))continue;const y=batSurface(x,o.y,z);if(y===null||Math.abs(y-o.y)>.9)continue;rect(x-half,z-half,x+half,z+half,0);
          JUNK.list.push({name,x,y,z,id:0,m:new THREE.Matrix4().makeRotationY((ux?0:Math.PI/2)+(r()-.5)*.6).setPosition(x,y-.02,z)})}}}}}
function junkDraw(cam){if(JUNK.stale)junkLay();const c=cam.position;
  for(const j of JUNK.list){const D=Math.hypot(j.x-c.x,j.z-c.z);if(D>JUNK.show)continue;batSph.center.set(j.x,j.y+.5,j.z);batSph.radius=1.2;if(D>25&&!batFr.intersectsSphere(batSph))continue;
    const C=clutter(j.name);if(!C)continue;const g=D>Math.min(JUNK.far,batReach()[0])?C.far:C.geo;
    let throws=D<JUNK.shadow;if(throws){const S=batPool(batSolid(C.far),batNoInk,true);S.setMatrixAt(S.count++,j.m);throws=false}
    const P=batPool(g,C.mat,throws);P.setMatrixAt(P.count++,j.m)}}

// ---- the small works (splitters, lifts, poles, decks) are built in code: give them the machines' worn paint
// and poured concrete in place of the flat material they started with
const BAT_DRESS=new Set(['splitter','merger','sorter','pmerger','lift','outlet','pole','scaffold','bpole','ppole','lamp','pjunc','foundation']);
hook('build',b=>{if(!BAT_DRESS.has(b.type)||typeof pbrMat!=='function')return;
  const m=b.type==='foundation'?groundMaterials().pad:pbrMat('metal/painted',{vertexColors:true,wear:.55,dirt:.6,tint:'#e6e2da',rough:1.15});
  b.vis.traverse(o=>{if(o.isMesh&&o.material===metal)o.material=m})});

// ---- why a machine stands still, readable from across the yard: a sign over it, a different shape for each reason
// (working machines carry none). Shown after a second in that state, so the gap between two cycles never flashes.
const SIGN={meshes:null,far:70,near:3.5};
function signState(b){const d=BUILD[b.type];if(b.act||b.fin||!(d.cat==='Production'||d.cat==='Extraction'||d.gen))return null;
  if(d.mw&&!(b.pn&&b.pn.on))return'power';
  if(d.cat==='Production'&&!RBY[b.rec])return'recipe';
  return/full/i.test(b.why||'')?'full':/waiting|needs/i.test(b.why||'')?'starve':null}
function signArt(kind){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.lineJoin='round';g.lineCap='round';
  const poly=(p,fill,line='#1b1512',w=10)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=line;g.lineWidth=w;g.stroke()};
  const bar=(x,y,w,h)=>{g.fillStyle='#1b1512';g.fillRect(x,y,w,h)};
  if(kind==='starve'){poly([[8,16],[120,16],[64,118]],'#ffb627');bar(56,30,16,34);poly([[42,56],[86,56],[64,82]],'#1b1512')} // a wedge pointing in: feed me
  else if(kind==='full'){poly([[40,8],[88,8],[120,40],[120,88],[88,120],[40,120],[8,88],[8,40]],'#e2452f');for(const y of[34,57,80])bar(32,y,64,15)} // stacked up to the brim
  else if(kind==='power'){poly([[64,6],[122,64],[64,122],[6,64]],'#3a3f46','#ff5a3c',9);poly([[72,26],[42,70],[62,70],[52,102],[88,54],[68,54],[80,26]],'#ffd23f','#1b1512',4)}
  else{g.beginPath();g.arc(64,64,56,0,Math.PI*2);g.fillStyle='#e9e4d6';g.fill();g.lineWidth=10;g.strokeStyle='#1b1512';g.stroke();g.fillStyle='#1b1512';g.font='bold 84px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('?',64,70)}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
const signM=new THREE.Matrix4(),signP=new THREE.Vector3(),signS=new THREE.Vector3();
function signTick(dt){
  if(!SIGN.meshes){SIGN.meshes={};const geo=new THREE.PlaneGeometry(1,1);for(const k of['starve','full','power','recipe']){const m=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({map:signArt(k),transparent:true,alphaTest:.3,toneMapped:false,fog:false}),256);m.frustumCulled=false;m.renderOrder=3;m.count=0;scene.add(m);SIGN.meshes[k]=m}}
  for(const k in SIGN.meshes)SIGN.meshes[k].count=0;if(mode==='title')return;
  for(const b of blds){if(!BUILD[b.type]||BUILD[b.type].link)continue;const s=signState(b);
    if(s!==b.sgn){Object.defineProperty(b,'sgn',{value:s,writable:true,configurable:true,enumerable:false});Object.defineProperty(b,'sgt',{value:0,writable:true,configurable:true,enumerable:false});continue}
    if(!s||(b.sgt+=dt)<1)continue;const D=Math.hypot(b.x-camera.position.x,b.z-camera.position.z);if(D>SIGN.far||D<SIGN.near)continue;
    const M=SIGN.meshes[s];if(M.count>=256)continue;const pop=Math.min(1,(b.sgt-1)/.2),size=(1.05+Math.max(0,D-20)*.02)*pop*(1+.06*Math.sin(T*4+b.id));
    signP.set(b.x,b.y+BUILD[b.type].h+1.1+.08*Math.sin(T*2.4+b.id),b.z);signS.set(size,size,size);M.setMatrixAt(M.count++,signM.compose(signP,camera.quaternion,signS))}
  for(const k in SIGN.meshes){const M=SIGN.meshes[k];M.visible=M.count>0;M.instanceMatrix.needsUpdate=true}}
hook('late',(dt)=>signTick(dt));
