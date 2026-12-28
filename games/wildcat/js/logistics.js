// Factory Engineer: lifts, sorting splitter, priority merger, wall outlet, clock speed and blueprints.
// ---- new buildings. The production planner wires their unlocks; the model artist may replace the models in props.js.
BUILD.lift={n:'Conveyor lift',cat:'Logistics',lift:1,w:2,d:2,h:2,cost:{tube:3,fitting:3},ports:[P('i',-1,1,0,2),P('o',1,1,0,0)],desc:'Carries items straight up a shaft. [ and ] set the height, - sends them down instead.'};
BUILD.sorter={n:'Sorting splitter',cat:'Logistics',filters:1,w:2,d:2,h:1.8,cost:{tube:3,fitting:3,wire:3},ports:[P('i',-1,1,0,2),P('o',1,1,0,0),P('o',0,1,1,1),P('o',0,1,-1,3)],desc:'Choose what leaves by each side. Press E to set it.'};
BUILD.pmerger={n:'Priority merger',cat:'Logistics',w:2,d:2,h:1.8,cost:{tube:3,fitting:3},ports:[P('i',-1,1,0,2),P('o',1,1,0,0),P('i',0,1,1,1),P('i',0,1,-1,3)],desc:'Joins three belts. The back one goes first; the sides only fill its gaps.'};
BUILD.outlet={n:'Wall outlet',cat:'Power',node:1,wall:1,w:.6,d:.6,h:.6,cost:{tube:1,wire:2},pw:[0,0,0],ports:[],desc:'A power point for shaft walls and floors. Run power lines to and from it.'};
EXTRA['@clock']='Machine tuning: press [ and ] on a machine to change its speed';
// The models are made in Blender (foundry/factory-engineer/logistics.py): one file of parts, each stood apart along x
// in FAC_PARTS order. Transfer stations are a shared deck plus a small top, with a gate turned to each belt opening.
const FAC_PARTS=['deck','boards','gate','tab_in','tab_out','roof','top_splitter','top_merger','top_sorter','top_pmerger','top_lift','trunk','outlet','pole','lamp','bpole','foundation','scaffold','road'];
const facPartX=n=>{const i=FAC_PARTS.indexOf(n);return(i-(FAC_PARTS.length>>1))*3.2+(i>FAC_PARTS.indexOf('pole')?3:0)};
// list: names, or [name, quarter turn] -> {geo, far, mat}; null until the assets are in
function facKit(list){const A=assetModel('logistics/kit');if(!A)return null;const near=[],far=[],keys=[],M=new THREE.Matrix4(),T=new THREE.Matrix4();
  for(const e of list){const[name,d]=Array.isArray(e)?e:[e,0];M.makeRotationY(-d*Math.PI/2).multiply(T.makeTranslation(-facPartX(name),0,0));
    for(const n in A){const base=n.replace(/\.\d+$/,''),f=base.startsWith('pf_');if(base.slice(f?3:2)!==name)continue;
      (f?far:near).push({geometry:A[n].geometry,material:A[n].material,matrix:M.clone().multiply(A[n].matrix)});const k=(f?farKey:nearKey)(A[n].material);if(!keys.includes(k))keys.push(k)}}
  if(!near.length)return null;const geo=joinPieces(near,keys,nearKey);return{geo,far:far.length?joinPieces(far,keys,farKey):geo,mat:keys.map(keyMat)}}
const facStation=t=>()=>['deck','boards',...(t==='lift'?[]:['roof']),'top_'+t,...BUILD[t].ports.flatMap(p=>[['gate',p.dir],[p.k==='i'?'tab_in':'tab_out',p.dir]])];
const FAC_KIT={outlet:()=>['outlet'],pole:()=>['pole'],lamp:()=>['lamp'],bpole:()=>['bpole'],foundation:()=>['foundation'],scaffold:()=>['scaffold'],road:()=>['road']};
for(const t of['splitter','merger','sorter','pmerger','lift']){FAC_KIT[t]=facStation(t);MODELS[t]=()=>({geo:mb().box(1.7,.9,1.7,0,.45,0,'#4a5052')})}
MODELS.outlet??=()=>({geo:mb().box(.6,.6,.14,0,0,-.2,COL.teal)});
MODELS.road??=()=>({geo:mb().box(4,.6,4,0,-.1,0,'#3a3a3c')});
{const base=model;model=type=>{const m=base(type);if(FAC_KIT[type]&&!m.facKit){const k=facKit(FAC_KIT[type]());if(k){m.geo=k.geo;m.far=k.far;m.mat=k.mat;m.facKit=true}}return m}}

// lift: items ride an internal track b.q as long as the lift is high
BUILD.lift.accept=(b,port,t)=>{if(b.q.length&&b.q[b.q.length-1].p<GAP)return false;b.q.push({t,p:0});return true};
function liftTick(b,dt){let lim=b.hh;const q=b.q,sp=bspeed()*dt;for(let i=0;i<q.length;i++){q[i].p=Math.min(q[i].p+sp,Math.max(q[i].p,lim));lim=q[i].p-GAP}
  if(q.length&&q[0].p>=b.hh-.001){const l=outBelt(b,1);if(canPush(l)){push(l,q[0].t);q.shift()}}
  b.why=!use.has(pk(b.id,1))?'Run a belt from the other end':q.length&&q[0].p>=b.hh-.001?'Backed up':q.length?'Lifting':'Waiting for items';b.act=q.length>0}
// sorter: an output set to the item wins, then 'any', then 'over' catches what is left
BUILD.sorter.accept=(b,port,t)=>{const tryAll=want=>{for(let i=0;i<3;i++){const j=((b.rr||0)+i)%3;if(b.f[j]!==want)continue;const l=outBelt(b,1+j);if(canPush(l)){push(l,t);b.rr=j+1;return true}}return false};
  if(b.f.includes(t))return tryAll(t)||tryAll('over');return tryAll('any')||tryAll('over')};
// priority merger: a side belt waits while the back belt has something close
BUILD.pmerger.accept=(b,port,t)=>{const out=outBelt(b,1);if(!canPush(out))return false;
  if(port!==0){const m=use.get(pk(b.id,0));if(m&&m.items.length&&m.items[0].p>=m.len-GAP*1.5)return false}push(out,t);return true};
hook('sim',dt=>{for(const b of blds)if(b.type==='lift')liftTick(b,dt)});

// ---- how lifts and wall outlets look: stretch the column, turn the outlet to face out of its wall
// a lift's trunk is one metre of shaft stretched to its height, with a second station on top
let facTrunk=null;
hook('assets',()=>facTrunk=null);
const facCol=new THREE.BoxGeometry(.9,1,.9); // the preview's stand-in for the trunk
hook('build',b=>{
  if(b.type==='lift'){const add=(M,y,sy=1)=>{const o=mesh(M.geo,M.mat||metal);o.position.y=y;o.scale.y=sy;b.vis.add(o)};add(facTrunk??=facKit(['trunk'])||{geo:facCol},1+b.hh/2,b.hh);add(model('lift'),b.hh)}
  if(b.type==='outlet'&&b.n)b.vis.children[0].quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(...b.n))});

// ---- clock speed
const CLOCKS=[.5,.75,1,1.25,1.5,2,2.5];
const clockUnlocked=()=>unlocked.has('@clock')||unlocked.has('@fast');
function setClock(b,v){if(!canClock(b))return false;if(!clockUnlocked()){note('Machine tuning is not unlocked yet');return false}b.oc=clamp(v,CLOCKS[0],CLOCKS[CLOCKS.length-1]);if(b.oc===1)delete b.oc;return true}
function stepClock(b,d){const i=CLOCKS.indexOf(clockOf(b));return setClock(b,CLOCKS[clamp((i<0?2:i)+d,0,CLOCKS.length-1)])}

// ---- machine panel extras: sorter filters, clock and rates. The UI designer may restyle these.
const facOpts=cur=>[['any','Anything else'],['over','Overflow only'],['none','Nothing'],...Object.entries(ITEMS).filter(([,v])=>!v.fluid).map(([k,v])=>[k,v.n])].map(([k,n])=>`<option value="${k}" ${k===cur?'selected':''}>${n}</option>`).join('');
function facPanel(b){let h='';
  if(b.type==='rig'&&!b.fin)h+=`<section><h3>Supplies down the hole</h3><p>${Object.keys(RIG_HOLD).map(k=>ITEMS[k].n+' '+(b.inp[k]||0)+' of '+RIG_HOLD[k]).join(', ')}. A belt into the rig feeds it too.</p><div class="row">${Object.keys(RIG_HOLD).map(loadBtn).join('')}</div></section>`;
  if(b.f)h+=`<section><h3>What leaves by each side</h3>${['Front','Right','Left'].map((n,i)=>`<p><label>${n} <select data-fac="filter" data-v="${i}" style="font:inherit;font-size:14px;padding:6px 10px;border-radius:6px;background:#1c4a4d;color:#fff;border:1px solid #4d8083">${facOpts(b.f[i])}</select></label></p>`).join('')}</section>`;
  if(b.st&&BUILD[b.type].mw&&b.type!=='lamp')h+=`<p>Busy ${Math.round(b.st.util*100)}% of the time${b.st.ipm?', '+fmt(Math.round(b.st.ipm*10)/10)+' made a minute':''}.</p>`;
  if(canClock(b)&&clockUnlocked())h+=`<section><h3>Speed</h3><p>${Math.round(clockOf(b)*100)}% speed, ${fmt(Math.round(powerOf(b)*10)/10)} MW.</p><div class="row"><button data-fac="clock" data-v="-1">Slower <kbd>[</kbd></button><button data-fac="clock" data-v="1">Faster <kbd>]</kbd></button></div></section>`;
  return h}
hook('boot',()=>{const base=PH.mach;PH.mach=()=>{const h=base();return h&&h+facPanel(panel.b)}});
document.addEventListener('pointerdown',e=>{const t=e.target.closest?.('[data-fac=clock]');if(!t||!panel?.b)return;e.preventDefault();stepClock(panel.b,+t.dataset.v);snd.ui();renderPanel()});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset?.fac!=='filter'||!panel?.b?.f)return;panel.b.f[+t.dataset.v]=t.value;snd.ui();renderPanel()});

// ---- blueprints: a saved group of buildings and the lines between them, placed again for its cost
const prints=[];
const printable=b=>{const d=BUILD[b.type];return!d.link&&!['hub','terminal','miner','pump','rig'].includes(b.type)&&!d.wall};
// remember every printable building inside a rectangle, positions measured from its middle
function takePrint(x0,z0,x1,z1){const ax=Math.min(x0,x1),bx=Math.max(x0,x1),az=Math.min(z0,z1),bz=Math.max(z0,z1),list=blds.filter(b=>printable(b)&&b.x>=ax-.6&&b.x<=bx+.6&&b.z>=az-.6&&b.z<=bz+.6);
  if(!list.some(b=>!b.dv))return null;const cx=Math.round(list.reduce((a,b)=>a+b.x,0)/list.length),cz=Math.round(list.reduce((a,b)=>a+b.z,0)/list.length),cy=Math.min(...list.map(b=>b.y)),ix=new Map(list.map((b,i)=>[b.id,i]));
  const p={b:list.map(b=>{const o={type:b.type,x:b.x-cx,y:b.y-cy,z:b.z-cz,r:b.r};for(const k of['rec','oc','hh','dn','f','dv','n'])if(b[k]!==undefined)o[k]=Array.isArray(b[k])?b[k].slice():b[k];return o}),
    l:blds.filter(l=>BUILD[l.type].link&&ix.has(l.a[0])&&ix.has(l.z[0])).map(l=>({type:l.type,a:[ix.get(l.a[0]),l.a[1]],z:[ix.get(l.z[0]),l.z[1]],via:l.via,len:l.len}))};
  prints.push(p);return p}
// where each building of a print lands when its middle is at x,y,z turned r quarter turns
const printAt=(p,x,y,z,r)=>p.b.map(o=>{const[a,c]=rot(o.x,o.z,r);const n={...o,x:x+a,y:y+o.y,z:z+c,r:(o.r+r)&3};for(const k of['dv','n'])if(o[k]){const[u,w]=rot(o[k][0],o[k][2],r);n[k]=[u,o[k][1],w]}return n});
// how long each line of a print comes out with its buildings at these spots (the same shape addB will draw)
const printLens=(p,cells)=>p.l.map(l=>{const A=cells[l.a[0]],Z=cells[l.z[0]],c=cum(l.type==='cable'?sag(local(A,BUILD[A.type].pw),local(Z,BUILD[Z.type].pw)):linkPts(portW(A,l.a[1]),portW(Z,l.z[1]),l.via));return c[c.length-1]});
function printCost(p,cells=p.b){const c={},add=o=>{for(const k in o)c[k]=(c[k]||0)+o[k]};for(const b of p.b)add(unitCost(b.type,b.hh));printLens(p,cells).forEach((n,i)=>add(linkCost(p.l[i].type,n)));return c}
const costShort=c=>{const k=Object.keys(c).filter(k=>(game.inv[k]||0)<c[k]);return k.length?'Missing '+k.map(k=>(c[k]-(game.inv[k]||0))+' '+ITEMS[k].n.toLowerCase()).join(', '):''};
hook('save',x=>{if(prints.length)x.prints=prints});
hook('load',x=>{prints.length=0;prints.push(...(x.prints||[]))});
