// Placing buildings, belts, pipes and cables: snapping, drag rows, routing, undo, copy and blueprints.
// ---- placing
let facDrag=null,facCopy=null,facRec=null,facLinkDrag=null,facAlt=false,facLiftH=0,facLiftDn=false,facBP={mode:'select',i:0,c0:null};
const facHist=[];
function setTool(t){start=null;facDrag=null;pl.tool=t;if(facCopy&&facCopy.type!==t)facCopy=null;facBP.c0=null;clearGhost();if(t!=='dig')snd.ui();hud()}
const free=(b,i)=>!use.has(pk(b.id,i));
function pickPort(kind,not){ // nearest matching free port to the crosshair
  camera.getWorldDirection(_d);let best=null,bs=.09;const max=aimHit?aimHit.t+3:BREACH;
  for(const b of blds){const d=BUILD[b.type];if(d.link||b.id===not)continue;
    if(kind==='cable'){if(!d.pw)continue;const q=pickBox(b),r=aimHit?.b===b?{t:aimHit.t}:null;const c=local(b,d.pw).sub(camera.position),t=c.length(),s=r?-1:1-c.normalize().dot(_d);if(t<BREACH&&s<bs*.12){bs=s/.12;best={b,port:'p',p:local(b,d.pw)}}continue}
    for(let i=0;i<d.ports.length;i++){if(!free(b,i))continue;const w=portW(b,i),fl=w.k[0]==='f';if(fl!==(kind==='pipe'))continue;if(start&&kind==='belt'&&w.k===start.k)continue;
      const c=_q.copy(w.p).sub(camera.position),t=c.length();if(t>max||t>BREACH)continue;const s=1-c.normalize().dot(_d),lim=Math.min(.06,.9/(t*t)+.002);if(s<lim&&s<bs){bs=s;best={b,port:i,p:w.p,d:w.d,k:w.k}}}}
  return best}
// aiming anywhere on a machine picks its best free port: an output to start from, then a matching input
function facBodyPort(kind){
  const b=aimHit?.kind==='bld'?aimHit.b:null;if(!b||BUILD[b.type].link||b===start?.b||b.dv)return null;
  const want=start?.k==='o'||start?.k==='fo'?'i':start?.k==='i'||start?.k==='fi'?'o':null;let best=null,bs=1e9;
  BUILD[b.type].ports.forEach((q,i)=>{const fl=q.k[0]==='f';if(fl!==(kind==='pipe')||!free(b,i))return;const end=q.k.slice(-1),two=q.k==='f';if(want&&!two&&end!==want)return;
    const w=portW(b,i),s=w.p.distanceTo(aimHit.p)+(!want&&end!=='o'&&!two?100:0);if(s<bs){bs=s;best={b,port:i,p:w.p,d:w.d,k:w.k}}});
  return best}
// does a belt or pipe path run through a machine, or through rock
function facClash(pts,cl,a,z){const len=cl[cl.length-1];let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,run=0,bur=0,hit=null,steep=false;
  for(const p of pts){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)}
  const near=[];for(const b of blds)if(b.boxes)for(const q of b.boxes)if(q[0]<x1+.4&&q[3]>x0-.4&&q[2]<z1+.4&&q[5]>z0-.4)near.push([q,b]);
  for(let i=1;i<pts.length;i++){const q=pts[i],o=pts[i-1];if(dens(q.x,q.y,q.z)>.3){run+=cl[i]-cl[i-1];bur=Math.max(bur,run)}else run=0;
    if(Math.abs(q.y-o.y)>Math.hypot(q.x-o.x,q.z-o.z)*1.3)steep=true;
    if(!hit&&cl[i]>1.4&&cl[i]<len-1.4)for(const[w,b]of near)if(q.x>w[0]-.3&&q.x<w[3]+.3&&q.z>w[2]-.3&&q.z<w[5]+.3&&q.y+.3>w[1]&&q.y<w[4]){hit=b;break}}
  return{bur,hit,steep}}
const FAC_VIAS=[null,[0,3],[0,-3],[2,0],[3.2,0],[0,5],[0,-5],[2,4],[2,-4],[5,0]];
function linkPlan(type){const d=BUILD[type];let port=pickPort(type,start?.b?.id),noPort='';
  if(type!=='cable'&&aimHit?.kind==='bld'){const own=facBodyPort(type);if(!port||port.b!==aimHit.b)port=own||port;if(!port&&!aimHit.b.dv&&aimHit.b!==start?.b)noPort='The '+BUILD[aimHit.b.type].n.toLowerCase()+' has no free '+(type==='pipe'?'pipe port':start?.k==='o'?'input':start?'output':'belt port')}
  let end=port;
  if(!end&&!noPort&&type!=='cable'&&aimHit&&aimHit.kind!=='oil'&&aimHit.kind!=='bld'){const n=aimHit.n.y>.5?UP.clone():aimHit.n.clone();if(type==='belt'&&aimHit.n.y<=.5)n.set(aimHit.n.x*.9,.3,aimHit.n.z*.9);end={pole:1,p:aimHit.p.clone().addScaledVector(n,type==='pipe'&&aimHit.n.y<=.5?.75:1),n:n.normalize()}}
  if(!start||!end)return{end,ok:!!end,why:noPort||(type==='cable'?'Aim at a machine or power pole':start?'':'Aim at a machine or the ground')};
  const D=end.p.clone().sub(start.p);if(type==='belt')D.y=0;if(D.lengthSq()<.01)D.set(1,0,0);D.normalize();
  if(type==='cable'){const len=start.p.distanceTo(end.p),c=linkCost(type,len),dup=blds.some(w=>w.type==='cable'&&((w.a[0]===start.b.id&&w.z[0]===end.b.id)||(w.z[0]===start.b.id&&w.a[0]===end.b.id)));return{end,pts:sag(start.p,end.p),len,cost:c,ok:len<d.max&&has(c)&&!dup,why:dup?'Already connected':len>=d.max?'Too long: add pole':has(c)?'':'Not enough wire'}}
  const sd=start.d||D,ed=end.d?end.d.clone().negate():D;
  const shape=via=>{const pts=linkPts({p:start.p,d:sd},{p:end.p,d:ed.clone().negate()},via),cl=cum(pts),len=cl[cl.length-1],c=linkCost(type,len),{bur,hit,steep}=facClash(pts,cl);
    const why=len>d.max?'Too long':len<1?'Too short':bur>1.6?'Ground in the way':type==='belt'&&steep?'Too steep: use lift':!has(c)?'Not enough '+ITEMS[Object.keys(c)[0]].n.toLowerCase():'';
    return{end,D,pts,len,cost:c,ok:!why,why,hit,via}};
  const direct=shape(null);if(direct.ok&&!direct.hit)return direct;
  for(const v of FAC_VIAS.slice(1)){const s=shape(v);if(s.ok&&!s.hit)return s}
  return direct}
// height of the floor under a spot, looking down from y+up
function facFloor(x,y,z,up=2.5){for(let h=y+up;h>y-6;h-=.2)if(dens(x,h,z)>0)return h+.2;return y}
// why a building cannot stand here ('' if it can), and the building in the way
function facCheck(type,x,y,z,r,hh,free){const d=BUILD[type];let why='',hit=null;const bs=type==='scaffold'?[[x-1,y,z-1,x+1,y+4,z+1]]:boxesOf(type,x,y,z,r,hh);
  for(const b of blds)for(const q of b.type==='scaffold'?[pickBox(b)]:b.boxes||[])for(const w of bs)if(!why&&w[0]+.06<q[3]&&w[3]-.06>q[0]&&w[2]+.06<q[5]&&w[5]-.06>q[2]&&Math.max(w[1],y)+.1<q[4]&&w[4]-.06>q[1]+(b.type==='foundation'||b.boxes?.length===0?0:1)){why='Overlaps the '+BUILD[b.type].n.toLowerCase();hit=b}
  if(!why&&type!=='foundation'&&type!=='road'&&!d.wall)for(const l of blds){if(!l.pts||l.type==='cable'||(l.pts[0].x-x)**2+(l.pts[0].z-z)**2>(l.len+12)**2)continue;
    if(l.pts.some(p=>bs.some(w=>p.x>w[0]-.2&&p.x<w[3]+.2&&p.z>w[2]-.2&&p.z<w[5]+.2&&p.y>y-2&&p.y<w[4]))){why=(l.type==='belt'?'Belt':'Pipe')+' in the way';hit=l;break}}
  if(!['pump','scaffold','foundation','road'].includes(type)&&!d.wall&&!why){let s=0;const a=(r&1?d.d:d.w)/2-.3,b=(r&1?d.w:d.d)/2-.3;for(const i of[-a,a])for(const j of[-b,b])if(dens(x+i,y-2.2,z+j)>0||blds.some(f=>f.type==='foundation'&&Math.abs(f.x-x-i)<2.1&&Math.abs(f.z-z-j)<2.1&&Math.abs(f.y+.5-y)<.3))s++;if(s<3)why=unlocked.has('foundation')?'Needs a foundation':'Ground too uneven'}
  if(d.lift&&!why)for(let h=2;h<hh+1;h+=1)if(dens(x,y+h,z)>.3){why='Rock above: [ lowers';break}
  if(type!=='scaffold'&&type!=='foundation')for(const w of bs)if(pl.x>w[0]-.3&&pl.x<w[3]+.3&&pl.z>w[2]-.3&&pl.z<w[5]+.3&&pl.y<w[4]&&pl.y+1.7>y)why='You\u2019re in the way';
  if(!why&&type!=='buggy'&&typeof vehBlocks==='function'&&bs.some(w=>vehBlocks(w)))why='Move your buggy';
  const c=unitCost(type,hh);if(!free&&!has(c))why=costShort(c);
  if(type==='terminal'&&blds.some(b=>b.type==='terminal'))why='Only one terminal';
  return{why,hit}}
// pull a new building into line with its neighbours, and into line with their ports so belts run straight
// a second port of a kind on the same face (added at the end of a list) does not pull the snap
const facMain=(P,p)=>{const off=q=>Math.abs(q.dir&1?q.x:q.z);return!P.some(q=>q.k===p.k&&q.dir===p.dir&&off(q)<off(p))};
function facSnap(type,x,y,z,r){
  const d=BUILD[type],out={x,y,z,g:[]};if(facAlt)return out;const half=(t,q)=>{const e=BUILD[t];return q&1?[e.d/2,e.w/2]:[e.w/2,e.d/2]},[hx,hz]=half(type,r);let bx=1.3,bz=1.3,nx=null,nz=null;
  const offs=d.ports.filter(p=>facMain(d.ports,p)).map(p=>[...rot(p.x,p.z,r),(p.dir+r)&3,p.k]);
  for(const b of blds){const e=BUILD[b.type];if(e.link||b.dv||b.type==='hub'||Math.abs(b.x-x)>16||Math.abs(b.z-z)>16||Math.abs(b.y-y)>2)continue;const[ax,az]=half(b.type,b.r);
    const tx=(v,s)=>{const k=Math.abs(v-x)+s;if(k<bx){bx=k;out.x=v;nx=b}},tz=(v,s)=>{const k=Math.abs(v-z)+s;if(k<bz){bz=k;out.z=v;nz=b}};
    tx(b.x,0);tz(b.z,0);
    if(Math.abs(z-b.z)<az+hz){tx(b.x+ax+hx+1,.05);tx(b.x-ax-hx-1,.05)}if(Math.abs(x-b.x)<ax+hx){tz(b.z+az+hz+1,.05);tz(b.z-az-hz-1,.05)}
    for(let i=0;i<e.ports.length;i++){if(!facMain(e.ports,e.ports[i]))continue;const w=portW(b,i),wd=w.d.x>.5?0:w.d.z>.5?1:w.d.x<-.5?2:3;for(const[ox,oz,od,k]of offs){if(((od+2)&3)!==wd||(k[0]==='f')!==(w.k[0]==='f'))continue;if(od&1)tx(w.p.x-ox,-.1);else tz(w.p.z-oz,-.1)}}}
  const n=nx||nz;if(n&&Math.abs(n.y-y)<.4)out.y=n.y;
  if(nx&&Math.abs(nx.x-out.x)<.05)out.g.push([out.x,out.z,nx.x,nx.z]);if(nz&&Math.abs(nz.z-out.z)<.05)out.g.push([out.x,out.z,nz.x,nz.z]);
  return out}
function planPlace(type){
  if(BUILD[type].link)return linkPlan(type);const d=BUILD[type],h=aimHit;if(!h)return{ok:false,why:'Aim at the ground',none:1};
  let r=pl.rot,x=Math.round(h.p.x),z=Math.round(h.p.z),y=h.p.y,ex={},g=[];
  if(facCopy?.type===type)for(const k of['rec','oc','f'])if(facCopy[k]!==undefined)ex[k]=Array.isArray(facCopy[k])?facCopy[k].slice():facCopy[k];
  if(d.wall){if(h.kind==='oil'||h.kind==='tree')return{x,y,z,r,ok:false,why:'Needs a wall'};const n=h.n.clone().normalize();x=h.p.x+n.x*.3;y=h.p.y+n.y*.3;z=h.p.z+n.z*.3;const c=unitCost(type),near=blds.find(b=>b.type===type&&Math.hypot(b.x-x,b.y-y,b.z-z)<.7),why=near?'Overlaps the wall outlet':costShort(c);return{x,y,z,r:0,ex:{n:n.toArray()},ok:!why,why,hit:near}}
  if(type==='miner'){const n=NODES.filter(n=>Math.hypot(n.x-h.p.x,n.z-h.p.z)<6)[0];if(!n)return{x,y,z,r,ok:false,why:'Needs an outcrop'};x=n.x;z=n.z;y=n.y+.15;ex={ore:n.t,nd:n.id}}
  else if(type==='pump'){const p=h.pocket||POCKETS.find(p=>p.open&&Math.hypot(p.x-h.p.x,p.z-h.p.z)<p.rx&&Math.abs(h.p.y-p.y)<p.ry+1);if(!p)return{x,y,z,r,ok:false,why:'Needs open oil'};x=p.x;z=p.z;y=p.oil+.05;ex={pk:p.id}}
  else if(type==='scaffold'){if(h.kind==='bld'&&h.b.type==='scaffold'){x=h.b.x;z=h.b.z;y=h.b.y+4;while(scafAt(x,z,y))y+=4}}
  else if(type==='foundation'){if(h.kind==='bld'&&h.b.type==='foundation'){x=h.b.x;z=h.b.z;y=h.b.y;if(h.n.y>.5){const a=h.p.x-x,b=h.p.z-z;Math.abs(a)>Math.abs(b)?x+=Math.sign(a)*4:z+=Math.sign(b)*4}else{x+=h.n.x*4;z+=h.n.z*4}}
    else{const nb=blds.find(b=>b.type==='foundation'&&Math.abs(b.x-h.p.x)<6&&Math.abs(b.z-h.p.z)<6&&Math.abs(b.y-y)<2);if(nb){x=nb.x+Math.round((h.p.x-nb.x)/4)*4;z=nb.z+Math.round((h.p.z-nb.z)/4)*4;y=nb.y}else y-=.1}}
  else if(type==='road'){ // slabs lie in one grid with their neighbours; aim at one to carry it on
    const nb=h.kind==='bld'&&h.b.type==='road'?h.b:blds.find(b=>b.type==='road'&&Math.abs(b.x-h.p.x)<6&&Math.abs(b.z-h.p.z)<6&&Math.abs(b.y-h.p.y)<1.5);
    if(nb){x=nb.x+Math.round((h.p.x-nb.x)/4)*4;z=nb.z+Math.round((h.p.z-nb.z)/4)*4;y=nb.y}else y-=.12}
  else if(h.kind==='bld'){if(h.b.type!=='foundation'||h.n.y<.5)return{x,y,z,r,ok:false,why:'Overlaps the '+BUILD[h.b.type].n.toLowerCase(),hit:h.b};y=h.b.y+.5;({x,z,g}=facSnap(type,x,y,z,r))}
  else if(h.kind==='oil')return{x,y,z,r,ok:false,why:'Pumpjacks only on oil'};
  else({x,y,z,g}=facSnap(type,x,y,z,r));
  if(d.lift){ex.hh=facLiftH||(facCopy?.type===type&&facCopy.hh)||clamp(Math.ceil(surf(x,z)-y)+1,4,40);if(facLiftDn||(facCopy?.type===type&&facCopy.dn))ex.dn=true}
  const{why,hit}=facCheck(type,x,y,z,r,ex.hh);
  return{x,y,z,r,ex,g,hit,ok:!why,why}}
function clearGhost(){if(ghost){scene.remove(ghost);if(ghost.own)ghost.traverse(o=>o.geometry?.dispose());ghost=null;ghostKey=''}placing=null;facClearMarks()}

// ---- guide lines and the outline of what is in the way
let facLines=null,facBox=null;
function facClearMarks(){if(facLines)facLines.visible=false;if(facBox)facBox.visible=false}
function facDrawMarks(segs,hit,col='#8ff5d8'){
  if(!facLines){facLines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#8ff5d8',transparent:true,opacity:.85,depthTest:false}));facLines.frustumCulled=false;facLines.renderOrder=8;scene.add(facLines);
    facBox=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),new THREE.LineBasicMaterial({color:'#ff4a36',depthTest:false}));facBox.renderOrder=9;scene.add(facBox)}
  facLines.visible=segs.length>0;if(segs.length){facLines.geometry.dispose();facLines.geometry=new THREE.BufferGeometry().setFromPoints(segs.flat());facLines.material.color.set(col)}
  facBox.visible=!!hit;if(hit){const m=hit.pts&&hit.pts[hit.pts.length>>1],q=m?[m.x-.6,m.y-.4,m.z-.6,m.x+.6,m.y+.4,m.z+.6]:pickBox(hit);facBox.position.set((q[0]+q[3])/2,(q[1]+q[4])/2,(q[2]+q[5])/2);facBox.scale.set(q[3]-q[0]+.15,q[4]-q[1]+.15,q[5]-q[2]+.15)}}
// a see-through copy of a building
function facGhostOf(type,mat){const M=model(type),g=new THREE.Group();g.add(new THREE.Mesh(M.geo,mat));for(const q of M.parts||[]){const m=new THREE.Mesh(q.geo,mat);m.position.set(...q.pos);g.add(m)}return g}
// while building, the crosshair looks through trees: they are cleared away by what you build
function facAim(links){let h=aim(BREACH,links);const hid=[];while(h?.kind==='tree'&&hid.length<6){h.tree.gone=1;hid.push(h.tree);h=aim(BREACH,links)}for(const t of hid)t.gone=0;return h}
// the preview is a hologram: bright edges, thin scan lines, the machine still visible through it
const holoU={value:0};
function holoMat(color){return new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{c:{value:new THREE.Color(color)},t:holoU},
  vertexShader:'varying vec3 n,e,w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);e=cameraPosition-p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader:'uniform vec3 c;uniform float t;varying vec3 n,e,w;void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(e))),2.2);float line=smoothstep(.82,1.,fract(w.y*3.-t*.7));float a=.11+rim*.75+line*.16;gl_FragColor=vec4(c*(1.+rim*.9),a);}'})}
hook('boot',()=>{ghostOK=holoMat('#63e6dc');ghostNo=holoMat('#ff5236')});
// ---- weight: how a new building arrives, how one leaves, a new line being laid
let facNo=0;
const facDrops=[], facOut=[], facLays=[];
// falls, squashes on landing, throws back up a little and settles: [lift in metres, height, width] at time t
const FAC_LEN=.36, FAC_HIT=.13;
function facFall(t){if(t<FAC_HIT){const u=t/FAC_HIT;return[.9*(1-u*u),1.05,.97]}const u=(t-FAC_HIT)/(FAC_LEN-FAC_HIT),q=Math.sin(u*Math.PI*2)*(1-u);return[u>.4?.07*Math.sin((u-.4)/.6*Math.PI):0,1-.17*q,1+.09*q]}
function facArrive(b,delay=0){facDrops.push({b,t:-delay});if(delay&&b.vis)b.vis.scale.setScalar(.001)}
function facWeight(dt){
  for(let i=facDrops.length;i--;){const d=facDrops[i],b=d.b;d.t+=dt;if(!byId.has(b.id)||!b.vis){facDrops.splice(i,1);continue}if(d.t<0)continue;
    const[up,sy,sx]=d.t<FAC_LEN?facFall(d.t):[0,1,1];b.vis.position.y=b.y+up;b.vis.scale.set(sx,sy,sx);
    if(!d.hit&&d.t>=FAC_HIT){d.hit=1;shake=Math.max(shake,Math.min(.2,.05+BUILD[b.type].w*BUILD[b.type].d*.004)*(Math.hypot(b.x-pl.x,b.z-pl.z)<25?1:0));fire('placed',b)}
    if(d.t>=FAC_LEN)facDrops.splice(i,1)}}
// taking down: the building hops, folds up and flies to you
function facLeave(b){const g=b.vis;if(!g)return;g.traverse(o=>o.layers.set(0));delete g.userData.batN;g.visible=true;g.scale.set(1,1,1);scene.add(g);facOut.push({g,t:0,from:g.position.clone()})}
function facLeaveTick(dt){for(let i=facOut.length;i--;){const o=facOut[i],g=o.g;o.t+=dt;const u=Math.min(1,o.t/.32);
    if(u<.25){const k=Math.sin(u/.25*Math.PI/2);g.position.set(o.from.x,o.from.y+.25*k,o.from.z);g.scale.set(1-.08*k,1+.12*k,1-.08*k)}
    else{const v=(u-.25)/.75,k=v*v;g.position.set(o.from.x+(pl.x-o.from.x)*k*.9,o.from.y+.25+(pl.y+.7-o.from.y-.25)*k,o.from.z+(pl.z-o.from.z)*k*.9);g.scale.setScalar(Math.max(.01,.92*(1-k)));g.rotation.y+=dt*7*v}
    if(u>=1){scene.remove(g);facOut.splice(i,1)}}}
// a new belt, pipe or cable: a bright run from its start to its end
let facGlowMat=null;
function facLay(l){if(!l?.pts)return;facGlowMat??=new THREE.MeshBasicMaterial({color:'#8ff5e0',transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false});const m=new THREE.Mesh(tube(l.pts,l.type==='pipe'?.38:l.type==='belt'?.3:.1,7),facGlowMat);m.geometry.setDrawRange(0,0);m.frustumCulled=false;scene.add(m);facLays.push({m,t:0,l});fire('placed',l)}
function facLayTick(dt){for(let i=facLays.length;i--;){const a=facLays[i],g=a.m.geometry,n=g.index.count;a.t+=dt;const u=a.t/.42,head=Math.min(1,u/.6),tail=Math.max(0,(u-.6)/.4),s=Math.floor(n*tail/3)*3;
    g.setDrawRange(s,Math.max(0,Math.floor(n*head/3)*3-s));if(u>=1||!byId.has(a.l.id)){scene.remove(a.m);g.dispose();facLays.splice(i,1)}}}
hook('remove',(b,refund)=>{if(!refund||loading)return;fire('removed',b);if(!BUILD[b.type].link)facLeave(b)});
// the preview glides to where it will go, pops when it first appears and shakes its head when it cannot
function facGlide(dt){facNo=Math.max(0,facNo-dt);const u=ghost?.userData;if(!u?.to)return;const k=1-Math.exp(-dt*26);u.cur.lerp(u.to,k);u.age+=dt;
  ghost.position.copy(u.cur);if(facNo>0){const s=Math.sin(facNo*55)*facNo*.9;ghost.position.x+=Math.cos(pl.yaw)*s;ghost.position.z-=Math.sin(pl.yaw)*s}
  const turn=Math.atan2(Math.sin(u.ry-ghost.rotation.y),Math.cos(u.ry-ghost.rotation.y));ghost.rotation.y+=turn*k;ghost.scale.setScalar(1+.14*Math.max(0,1-u.age/.16))}
hook('late',dt=>{holoU.value=T;facWeight(dt);facLeaveTick(dt);facLayTick(dt);facGlide(dt)});
// the footprint under the preview: corner brackets and a faint floor
function facPad(d){const m=new THREE.MeshBasicMaterial({color:'#7cf0c8',transparent:true,opacity:.95,depthWrite:false}),f=new THREE.MeshBasicMaterial({color:'#7cf0c8',transparent:true,opacity:.14,depthWrite:false}),g=new THREE.Group();
  const add=(w,h,x,z,mat)=>{const q=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);q.rotation.x=-Math.PI/2;q.position.set(x,0,z);q.userData.pad=1;q.renderOrder=7;g.add(q)};
  const a=d.w/2+.12,b=d.d/2+.12,n=Math.min(.7,d.w*.28,d.d*.28),t=.16;add(a*2,b*2,0,0,f);
  for(const i of[-1,1])for(const j of[-1,1]){add(n,t,i*(a-n/2),j*b,m);add(t,n,i*a,j*(b-n/2),m)}
  g.position.y=.07;g.keep=1;g.mats=[m,f];return g}
function updateGhost(){
  aimHit=pl.tool==='dig'?aim(BREACH):facAim(pl.tool==='remove');showPorts();const t=pl.tool;if(t==='dig'||t==='remove'||mode!=='play'){clearGhost();if(t==='remove'&&mode==='play'){const b=aimHit?.b;if(b&&aimHit.t<14&&b.type!=='hub')facDrawMarks([],b)}return}
  if(t==='@bp')return facPrintGhost();
  if(facDrag)return;
  const p=planPlace(t),mat=p.ok?ghostOK:ghostNo;
  if(BUILD[t].link){clearGhost();placing=p;ghost=new THREE.Group();ghost.own=1;
    if(p.pts){if(t==='belt'){const[g,r]=ribbon(p.pts,cum(p.pts));ghost.add(new THREE.Mesh(g,mat),new THREE.Mesh(r,mat))}else ghost.add(new THREE.Mesh(tube(p.pts,t==='pipe'?.3:.05,8),mat))}
    else if(p.end){const m=new THREE.Mesh(new THREE.SphereGeometry(.35,12,8),mat);m.position.copy(p.end.p);ghost.add(m)}scene.add(ghost);return}
  if(ghostKey!==t){clearGhost();ghost=facGhostOf(t,mat);
    if(BUILD[t].lift){const c=new THREE.Mesh(facCol,mat),h=facGhostOf(t,mat);c.keep=h.keep=1;ghost.add(c,h);ghost.lift=[c,h]}
    for(const q of BUILD[t].ports){const m=new THREE.Mesh(arrowGeo,q.k.endsWith('i')?arrIn:q.k.endsWith('o')?arrOut:arrBi),o=q.k.endsWith('i')?1:0;m.position.set(q.x+DX[q.dir]*1.1,q.y+.3,q.z+DZ[q.dir]*1.1);m.rotation.y=-(q.dir+(o?2:0))*Math.PI/2;m.keep=1;m.port=q;ghost.add(m)}
    if(!BUILD[t].lift){ghost.pad=facPad(BUILD[t]);ghost.add(ghost.pad)}
    Object.assign(ghost.userData,{to:null,cur:new THREE.Vector3(),age:0,ry:0,snap:''});scene.add(ghost);ghostKey=t}
  placing=p;ghost.visible=!p.none;if(p.none)return facClearMarks();
  {const u=ghost.userData,far=!u.to||Math.hypot(p.x-u.cur.x,p.z-u.cur.z)>6;u.to??=new THREE.Vector3();u.to.set(p.x,p.y+.06,p.z);u.ry=-p.r*Math.PI/2;if(far){u.cur.copy(u.to);ghost.position.copy(u.cur);ghost.rotation.y=u.ry}
    const snap=p.g?.length?p.x.toFixed(1)+','+p.z.toFixed(1):'';if(snap&&snap!==u.snap)snd.play?.('ui',{gain:.35,rate:1.7});u.snap=snap}
  if(ghost.pad){const[m,f]=ghost.pad.mats;m.color.set(p.ok?'#f4fffb':'#ff3a20');f.color.set(p.ok?'#7cf0c8':'#ff5236')}
  ghost.traverse(c=>{if(c.isMesh&&!c.port&&!c.userData.pad)c.material=mat});
  if(ghost.lift){const hh=p.ex?.hh||4,[c,h]=ghost.lift;c.scale.y=hh;c.position.y=1+hh/2;h.position.y=hh;for(const m of ghost.children)if(m.port)m.position.y=m.port.y+.3+((m.port.k==='o')!==!!p.ex?.dn?hh:0)}
  facDrawMarks((p.g||[]).map(([a,b,c,e])=>[new THREE.Vector3(a,p.y+.2,b),new THREE.Vector3(c,p.y+.2,e)]),p.ok?null:p.hit)}
function mkPole(type,e,D){return addB({type,x:e.p.x,y:e.p.y,z:e.p.z,dv:D.toArray(),n:e.n.toArray()})}
// pay for one building, clear the ground it needs and put it up
function facPut(type,p,quiet,delay){const d=BUILD[type],ex=p.ex||{};pay(unitCost(type,ex.hh));
  if(!['miner','pump','pole','lamp','scaffold'].includes(type)&&!d.wall){const h=d.lift?2:d.h,a=(p.r&1?d.d:d.w)/2+.2,b=(p.r&1?d.w:d.d)/2+.2,y=p.y+.35;let need=false;for(let i=-a;i<=a;i+=.8)for(let j=-b;j<=b;j+=.8)for(let k=0;k<Math.min(5,h+2);k+=1)if(dens(p.x+i,y+k,p.z+j)>-.2)need=true;if(need)carveBox(p.x-a,y,p.z-b,p.x+a,p.y+Math.max(3.5,h),p.z+b)}
  clearPlants(p.x,p.y+.5,p.z,Math.hypot(d.w,d.d)/2+.4);const made=addB({type,x:p.x,y:p.y,z:p.z,r:p.r,...ex});if(!d.wall)facArrive(made,delay);else fire('placed',made);
  if(!quiet)snd.place();return made}
function clickPlace(){
  const t=pl.tool;if(!facDrag)updateGhost();const p=placing;
  if(t==='remove'){if(aimHit?.kind==='bld'&&aimHit.t<14){const b=aimHit.b;if(b.type==='hub')return note('Base camp cannot be dismantled');burst(aimHit.p.x,aimHit.p.y,aimHit.p.z,14,{c:'#bfe',v:3,l:.4,s:.15});facDo(()=>removeB(b));if(start?.b===b)start=null;snd.remove();hud()}return}
  if(t==='@bp')return facPrintClick();
  if(!p||!p.ok){snd.deny();facNo=.28;note(p?.why||'Cannot build here');return}
  if(BUILD[t].link){if(!start){start=p.end;facLinkDrag=start;snd.ui();return}
    if(p.pts===undefined)return;facDo(()=>{pay(p.cost);let A=start,B=p.end;const rev=t==='belt'&&A.k==='i'||(t==='belt'&&A.pole&&B.k==='o');const D=rev?p.D.clone().negate():p.D;
      if(t==='cable'){facLay(addB({type:'cable',a:[A.b.id,'p'],z:[B.b.id,'p']}));start={b:B.b,port:'p',p:B.p};return}
      if(rev)[A,B]=[B,A];
      if(A.pole)A={b:mkPole(t==='belt'?'bpole':'ppole',A,D),port:1};let np=null;if(B.pole){np=mkPole(t==='belt'?'bpole':'ppole',B,D);B={b:np,port:0}}
      const via=p.via&&[p.via[0],rev?-p.via[1]:p.via[1]];facLay(addB({type:t,a:[A.b.id,A.port],z:[B.b.id,B.port],...(via?{via}:{})}));
      const nb=rev?(p.end.pole?{b:A.b,i:0}:null):(np?{b:np,i:1}:null);if(nb){const w=portW(nb.b,nb.i);start={b:nb.b,port:nb.i,p:w.p,d:w.d,k:w.k}}else start=null});snd.place();return hud()}
  const rec=facDo(()=>facPut(t,p));
  if(t==='terminal')setTool('dig');else if(!['miner','pump','rig'].includes(t)&&!BUILD[t].wall)facDrag={type:t,r:p.r,x:p.x,y:p.y,z:p.z,ex:p.ex||{},rec,cells:[]};hud()}
function interactTarget(){const h=aim(6);return h?.kind==='bld'?h.b:null}

// ---- drag a row (a rectangle for foundations, a stack for ladder towers); release builds it
let facRow=null;
function facDropRow(){if(facRow){scene.remove(facRow);facRow=null}facClearMarks()}
// the spots from the first building to the aimed point, each with whether it can be built
function facRowCells(tx,tz,ty){const D=facDrag,t=D.type,d=BUILD[t],cells=[],unit=unitCost(t,D.ex.hh);let count=0;
  const add=(x,y,z)=>{let why=facCheck(t,x,y,z,D.r,D.ex.hh,true).why;if(!why){const need={};for(const k in unit)need[k]=unit[k]*(count+1);why=costShort(need)}if(!why)count++;cells.push({x,y,z,r:D.r,ex:{...D.ex},ok:!why,why})};
  if(t==='scaffold'){for(let i=1;i<=Math.min(12,Math.floor((ty-D.y)/4));i++)add(D.x,D.y+i*4,D.z);return cells}
  const w=D.r&1?d.d:d.w,q=D.r&1?d.w:d.d,dx=tx-D.x,dz=tz-D.z;
  if(t==='foundation'||t==='road'){const nx=clamp(Math.round(dx/4),-8,8),nz=clamp(Math.round(dz/4),-8,8);for(let i=0;i<=Math.abs(nx);i++)for(let j=0;j<=Math.abs(nz);j++)if(i||j)add(D.x+i*4*Math.sign(nx),D.y,D.z+j*4*Math.sign(nz));return cells}
  const alongX=Math.abs(dx)>=Math.abs(dz),len=alongX?dx:dz,step=t==='pole'?12:t==='lamp'?8:(alongX?w:q)+1,n=Math.min(30,Math.floor((Math.abs(len)+step*.4)/step)),s=Math.sign(len);
  for(let i=1;i<=n;i++){const x=D.x+(alongX?i*step*s:0),z=D.z+(alongX?0:i*step*s);add(x,facFloor(x,D.y,z,t==='pole'?6:2.5),z)}
  return cells}
function facDragTick(){const D=facDrag;if(!D)return;if(mode!=='play'||pl.tool!==D.type){facDrag=null;facDropRow();return}
  camera.getWorldDirection(_d);const o=camera.position,flat=Math.hypot(_d.x,_d.z)||1e-3;let tx=D.x,tz=D.z,ty=D.y;
  if(D.type==='scaffold'){const dist=Math.hypot(D.x-o.x,D.z-o.z);ty=o.y+_d.y/flat*dist}
  else{const k=_d.y<-.02?(D.y-o.y)/_d.y:BREACH,u=Math.min(k>0?k:BREACH,BREACH);tx=o.x+_d.x*u;tz=o.z+_d.z*u}
  const cells=facRowCells(tx,tz,ty),key=cells.map(c=>c.x.toFixed(1)+','+c.y.toFixed(1)+','+c.z.toFixed(1)+c.ok).join(';');
  if(key===D.key)return;D.key=key;D.cells=cells;facDropRow();
  if(!cells.length)return;if(ghost)ghost.visible=false;facRow=new THREE.Group();
  for(const c of cells){const g=facGhostOf(D.type,c.ok?ghostOK:ghostNo);g.position.set(c.x,c.y,c.z);g.rotation.y=-c.r*Math.PI/2;facRow.add(g)}scene.add(facRow);
  const bad=cells.find(c=>!c.ok),n=cells.filter(c=>c.ok).length;placing={ok:!bad||n>0,why:bad?bad.why:'',row:n+1,len:0};
  const last=cells[cells.length-1];facDrawMarks([[new THREE.Vector3(D.x,D.y+.25,D.z),new THREE.Vector3(last.x,last.y+.25,last.z)]],null)}
function facDragEnd(){const D=facDrag;facDrag=null;facDropRow();if(!D)return;const cells=D.cells.filter(c=>c.ok);if(!cells.length)return;
  facDo(()=>{let prev=byId.get(D.rec.built[D.rec.built.length-1]);let n=0;for(const c of cells){if(!has(unitCost(D.type,c.ex.hh)))break;const b=facPut(D.type,c,true,n++*.07);
    if(D.type==='pole'&&prev&&unlocked.has('cable')){const len=local(prev,BUILD.pole.pw).distanceTo(local(b,BUILD.pole.pw)),cost=linkCost('cable',len);if(len<BUILD.cable.max&&has(cost)){pay(cost);facLay(addB({type:'cable',a:[prev.id,'p'],z:[b.id,'p']}))}}prev=b}},D.rec);
  snd.place();note('Built '+(cells.length+1)+'. Ctrl+Z undoes them all.');hud()}

// ---- undo
function facDo(fn,rec){const r=rec||{built:[],removed:[]},outer=facRec;facRec=r;try{fn()}finally{facRec=outer}if(!rec&&(r.built.length||r.removed.length)){facHist.push(r);if(facHist.length>60)facHist.shift()}return r}
const facSnapOf=b=>JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(b).filter(([k])=>!STRIP.has(k)))));
hook('build',b=>{if(facRec&&!loading)facRec.built.push(b.id)});
hook('remove',(b,refund)=>{if(facRec&&refund!==undefined)facRec.removed.push({o:facSnapOf(b),back:refund?refundOf(b):{}})});
function facUndo(){
  const r=facHist[facHist.length-1];if(!r){note('Nothing to undo');return false}
  if(r.built.length){facHist.pop();let n=0;for(const id of r.built.slice().reverse()){const b=byId.get(id);if(b){removeB(b);n++}}if(!n)return facUndo()}
  else{const need={};for(const s of r.removed)for(const k in s.back)need[k]=(need[k]||0)+s.back[k];if(!has(need)){note('Cannot undo: you have used those parts');snd.deny();return false}
    facHist.pop();const links=s=>BUILD[s.o.type].link?1:0;for(const s of r.removed.slice().sort((a,b)=>links(a)-links(b))){const o=s.o;if(byId.has(o.id)||(links(s)&&!(byId.has(o.a[0])&&byId.has(o.z[0]))))continue;pay(s.back);addB(o)}}
  start=null;snd.remove();note('Undone');hud();return true}

// ---- copy a machine with its recipe and settings
function facCopyFrom(b){if(!b||b.dv)return false;const d=BUILD[b.type];if(d.hidden||!unlocked.has(b.type)){note('You cannot build that');return false}
  const c={type:b.type};for(const k of['rec','oc','hh','dn','f'])if(b[k]!==undefined)c[k]=Array.isArray(b[k])?b[k].slice():b[k];
  facLiftH=0;facLiftDn=false;setTool(b.type);facCopy=c;pl.rot=b.r||0;note('Copied '+d.n.toLowerCase()+(RBY[c.rec]?' making '+RNAME(RBY[c.rec]).toLowerCase():''));return true}
function facCopyAim(){const h=aim(20,true);if(h?.kind==='bld')return facCopyFrom(h.b);return false}

// ---- blueprints: B, click two corners, then click to stamp copies
function facPrintMode(){if(pl.tool!=='@bp'){setTool('@bp');facBP.mode=prints.length?'paste':'select'}else if(facBP.mode==='paste')facBP.mode='select';else return setTool('dig');facBP.c0=null;facBP.i=clamp(facBP.i,0,Math.max(0,prints.length-1));snd.ui()}
function facPrintPlan(){const p=prints[facBP.i],h=aimHit;if(!p||!h||h.kind==='oil')return{ok:false,why:'Aim at the ground',cells:[]};
  const x=Math.round(h.p.x),z=Math.round(h.p.z),y=h.kind==='bld'&&h.b.type==='foundation'?h.b.y+.5:h.p.y;let why='',hit=null;
  const cells=printAt(p,x,y,z,pl.rot).map(o=>{if(o.dv)return{...o,ok:true};if(o.type!=='foundation'&&o.type!=='scaffold'&&Math.abs(o.y-y)<.6)o.y=facFloor(o.x,y,o.z);
    const c=facCheck(o.type,o.x,o.y,o.z,o.r,o.hh,true);if(c.why&&!why){why=BUILD[o.type].n+': '+c.why.toLowerCase();hit=c.hit}return{...o,ok:!c.why}});
  const long=printLens(p,cells).findIndex((n,i)=>n>BUILD[p.l[i].type].max);if(long>=0&&!why)why='A '+BUILD[p.l[long].type].n.toLowerCase()+' would be too long on this ground';
  const total=printCost(p,cells);if(!why)why=costShort(total);
  return{ok:!why,why,cells,hit,x,y,z,total}}
function facPrintGhost(){clearGhost();if(facBP.mode==='select'){const h=aimHit,c=facBP.c0;placing={ok:!!h,why:h?'':'Aim at the ground'};if(!h)return;
    const a=c||h.p,b=h.p,y=Math.max(a.y,b.y)+.3,v=(x,z)=>new THREE.Vector3(x,y,z),x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z),m=c?0:.6;
    facDrawMarks([[v(x0-m,z0-m),v(x1+m,z0-m)],[v(x1+m,z0-m),v(x1+m,z1+m)],[v(x1+m,z1+m),v(x0-m,z1+m)],[v(x0-m,z1+m),v(x0-m,z0-m)]],null,'#ffd23f');return}
  const p=facPrintPlan();placing=p;ghost=new THREE.Group();ghost.own=0;for(const c of p.cells){if(c.dv)continue;const g=facGhostOf(c.type,p.ok?ghostOK:ghostNo);g.position.set(c.x,c.y,c.z);g.rotation.y=-c.r*Math.PI/2;ghost.add(g)}scene.add(ghost);
  const lines=p.cells.length?prints[facBP.i].l.map(l=>[l.a[0],l.z[0]].map(i=>new THREE.Vector3(p.cells[i].x,p.cells[i].y+1,p.cells[i].z))):[];facDrawMarks(lines,p.hit)}
// stamp the chosen blueprint where planned: buildings first, then the lines between them
function facStamp(p,plan){facDo(()=>{let n0=0;const made=plan.cells.map(c=>{const{type,x,y,z,r,ok,dv,n,...ex}=c;if(dv){return addB({type,x,y,z,dv:dv.slice(),n:n.slice()})}return facPut(type,{x,y,z,r,ex:JSON.parse(JSON.stringify(ex))},true,n0++*.07)});
  for(const l of p.l){const link=addB({type:l.type,a:[made[l.a[0]].id,l.a[1]],z:[made[l.z[0]].id,l.z[1]],...(l.via?{via:l.via.slice()}:{})});pay(linkCost(l.type,link.len));facLay(link)}});snd.place();shake=Math.max(shake,.2);hud()}
function facPrintClick(){
  if(facBP.mode==='select'){if(!aimHit)return;if(!facBP.c0){facBP.c0=aimHit.p.clone();snd.ui();return}
    const p=takePrint(facBP.c0.x,facBP.c0.z,aimHit.p.x,aimHit.p.z);facBP.c0=null;if(!p){snd.deny();return note('No machines inside that area')}
    facBP.mode='paste';facBP.i=prints.length-1;snd.unlock();note('Blueprint saved: '+p.b.filter(b=>!b.dv).length+' buildings');return}
  const plan=facPrintPlan();if(!plan.ok){snd.deny();return note(plan.why)}facStamp(prints[facBP.i],plan)}

// ---- hints for the tool in hand
function facHint(){const t=pl.tool,el=$('tool');let h=null;
  if(t==='@bp'){const p=prints[facBP.i];h=facBP.mode==='select'?`<b>New blueprint</b><small>Click two corners around your machines. B or right click to stop</small>`:p?`<b>Blueprint ${facBP.i+1} of ${prints.length}</b><span>${cost(placing?.total||printCost(p))}</span><small>Click to build. R turns it, [ ] picks another, Delete removes it, B makes a new one</small>`:null}
  else if(BUILD[t]?.lift){const hh=placing?.ex?.hh||4;h=`<b>${BUILD[t].n}</b><span>${cost(unitCost(t,hh))}</span><small>${hh} m ${placing?.ex?.dn?'down':'up'}. [ ] sets the height, - flips it, R rotates</small>`}
  if(h!==null&&el.innerHTML!==h)el.innerHTML=h}
hook('late',()=>{if(mode==='title')return;facDragTick();facHint()});

// ---- the factory's own keys and mouse buttons
addEventListener('keydown',e=>{facAlt=e.altKey;if(mode!=='play'||pl.driving)return;const k=e.code;
  if(k==='KeyZ'&&(e.ctrlKey||e.metaKey)){e.preventDefault();facDrag=null;facDropRow();facUndo();return}
  if(e.ctrlKey||e.metaKey)return;
  if(k==='KeyB'&&!e.repeat)facPrintMode();
  else if(k==='KeyY'&&!e.repeat)facCopyAim();
  else if(k==='BracketLeft'||k==='BracketRight'){const s=k==='BracketLeft'?-1:1;
    if(pl.tool==='@bp'){if(prints.length)facBP.i=(facBP.i+s+prints.length)%prints.length}
    else if(BUILD[pl.tool]?.lift)facLiftH=clamp((placing?.ex?.hh||4)+s,3,40);
    else{const b=interactTarget();if(b&&canClock(b)&&stepClock(b,s)){note(BUILD[b.type].n+' at '+Math.round(clockOf(b)*100)+'% speed, '+fmt(Math.round(powerOf(b)*10)/10)+' MW');snd.ui()}}}
  else if(k==='Minus'&&BUILD[pl.tool]?.lift){facLiftDn=!facLiftDn;snd.ui()}
  else if((k==='Delete'||k==='Backspace')&&pl.tool==='@bp'&&facBP.mode==='paste'&&prints[facBP.i]){prints.splice(facBP.i,1);facBP.i=clamp(facBP.i,0,Math.max(0,prints.length-1));if(!prints.length)facBP.mode='select';note('Blueprint deleted');snd.remove()}});
addEventListener('keyup',e=>{facAlt=e.altKey});
document.addEventListener('mousedown',e=>{if(mode!=='play')return;if(e.button===2){facDrag=null;facDropRow();facLinkDrag=null}
  if(e.button===1&&e.target===cvs){e.preventDefault();facCopyAim()}});
// releasing the button finishes a row, or a belt dragged from one machine to another
document.addEventListener('mouseup',e=>{if(e.button!==0)return;const l=facLinkDrag;facLinkDrag=null;if(mode!=='play'){facDrag=null;return facDropRow()}
  if(facDrag)return facDragEnd();
  if(l&&l===start&&BUILD[pl.tool]?.link){updateGhost();const end=placing?.end;if(end&&!end.pole&&end.b&&end.b!==start.b&&placing.ok)clickPlace()}});
