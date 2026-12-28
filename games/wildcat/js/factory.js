// Buildings, belts, pipes, power: state and simulation.
let blds=[], byId=new Map(), nextId=1, use=new Map(), netsDirty=true, pnets=[], fnets=[];
const DX=[1,0,-1,0],DZ=[0,1,0,-1];
const unlocked=new Set(), game={mile:0,paid:{},ship:0,shipPaid:{},inv:{},time:.37,played:0,done:false,bar:[],made:{}};
const has=c=>Object.entries(c).every(([k,v])=>(game.inv[k]||0)>=v);
const give=(k,n)=>{game.inv[k]=(game.inv[k]||0)+n;if(game.inv[k]<=0)delete game.inv[k]};
const pay=(c,s=-1)=>{for(const k in c)give(k,c[k]*s)};
const bspeed=()=>unlocked.has('@fast')?4.4:2.2, GAP=1.1;
function rot(x,z,r){for(let i=0;i<(r&3);i++)[x,z]=[-z,x];return[x,z]}
function portW(b,i){const p=BUILD[b.type].ports[i];
  if(b.dv){const s=i===0?-1:1;return{p:new THREE.Vector3(b.x,b.y,b.z),d:new THREE.Vector3(...b.dv).multiplyScalar(s),k:p.k}}
  const[x,z]=rot(p.x,p.z,b.r),d=(p.dir+b.r)&3,up=b.hh&&(p.k==='o')!==!!b.dn?b.hh:0;return{p:new THREE.Vector3(b.x+x,b.y+p.y+up,b.z+z),d:new THREE.Vector3(DX[d],0,DZ[d]),k:p.k}}
const pk=(id,i)=>id+':'+i;
const local=(b,v)=>{const[x,z]=rot(v[0],v[2],b.r);return new THREE.Vector3(b.x+x,b.y+v[1],b.z+z)};
function boxesOf(type,x,y,z,r,hh){const d=BUILD[type],o=[];const push=(w,h,dd,cx,cy,cz)=>{const[a,c]=rot(cx,cz,r),W=r&1?dd:w,D=r&1?w:dd;o.push([x+a-W/2,y+cy,z+c-D/2,x+a+W/2,y+cy+h,z+c+D/2])};
  if(type==='rig'){for(const a of[-2.2,2.2])for(const b of[-2.2,2.2])push(.6,11,.6,a,0,b)}
  else if(type==='hub'){push(8,.25,6,0,0,0);push(4.4,3,3.6,-1.6,.25,-1);push(2,1.2,.9,2.4,.25,-1.6)}
  else if(type==='pole'||type==='lamp')push(.35,d.h,.35,0,0,0);
  else if(type==='scaffold'||type==='bpole'||type==='ppole'||type==='outlet');
  else push(d.w,(hh||0)+d.h,d.d,0,type==='foundation'||d.lift?0:-1,0);return o}
const pickBox=b=>{const d=BUILD[b.type],w=b.r&1?d.d:d.w,q=b.r&1?d.w:d.d;return b.dv?[b.x-.45,b.y-.6,b.z-.45,b.x+.45,b.y+.45,b.z+.45]:[b.x-w/2,b.y-.3,b.z-q/2,b.x+w/2,b.y+d.h+(b.hh||0),b.z+q/2]};
// cost of one building; a lift costs its price again for every 8 m of height
const unitCost=(type,hh)=>{const c=BUILD[type].cost;if(!BUILD[type].lift)return c;const n=Math.max(1,Math.ceil((hh||4)/8)),o={};for(const k in c)o[k]=c[k]*n;return o};
// belt and pipe shape: the plain curve, plus an optional detour [up, sideways] that eases in and out
function linkPts(p,q,via){const pts=curve(p.p,p.d,q.p,q.d.clone().negate());if(!via)return pts;const[up,side]=via,n=pts.length-1,x=q.p.x-p.p.x,z=q.p.z-p.p.z,l=Math.hypot(x,z)||1,ease=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u)};
  return pts.map((v,i)=>{const w=ease(i/n/.35)*ease((1-i/n)/.35);return new THREE.Vector3(v.x-z/l*side*w,v.y+up*w,v.z+x/l*side*w)})}
// machine statistics, kept off the save: b.st = {util 0..1, idle 0..1, ipm items a minute}
function addStats(b){const s={util:0,idle:1,ipm:0,t:0,q:[0],qt:0};Object.defineProperty(b,'st',{value:s,writable:true,configurable:true,enumerable:false})}
function statTick(b,dt){const s=b.st;if(!s)return;s.t+=dt;s.util+=((b.act?1:0)-s.util)*Math.min(1,dt/Math.min(30,s.t));s.idle=1-s.util;
  if((s.qt+=dt)>=5){s.qt-=5;s.ipm=s.q.reduce((a,v)=>a+v,0)*60/(s.q.length*5);s.q.push(0);if(s.q.length>12)s.q.shift()}}
const made1=(b,k,n)=>{if(b.st)b.st.q[b.st.q.length-1]+=n;produced(k,n)};
const clockOf=b=>b.oc||1, powerOf=b=>BUILD[b.type].mw*Math.pow(clockOf(b),1.6);
const canClock=b=>b.type==='miner'||BUILD[b.type].cat==='Production';

function addB(o,quiet){const d=BUILD[o.type];const b=Object.assign({id:nextId++,r:0},o);if(b.id>=nextId)nextId=b.id+1;blds.push(b);byId.set(b.id,b);netsDirty=true;
  // b.spin 0..1: how far a machine is run up (moving parts multiply by it); not saved
  if(!d.link)Object.defineProperty(b,'spin',{value:0,writable:true,configurable:true,enumerable:false});
  if(d.link){use.set(pk(b.a[0],b.a[1]),b);use.set(pk(b.z[0],b.z[1]),b);if(b.type==='cable'){use.delete(pk(b.a[0],b.a[1]));use.delete(pk(b.z[0],b.z[1]))}
    const A=byId.get(b.a[0]),Z=byId.get(b.z[0]);
    if(b.type==='cable'){const p=local(A,BUILD[A.type].pw),q=local(Z,BUILD[Z.type].pw);b.pts=sag(p,q)}
    else{const p=portW(A,b.a[1]),q=portW(Z,b.z[1]);b.pts=linkPts(p,q,b.via)}
    b.cl=cum(b.pts);b.len=b.cl[b.cl.length-1];if(b.type==='belt')b.items??=[];if(b.type==='pipe'){b.vol??=0;b.cap=Math.max(2,b.len*1.2)}
  }else{b.boxes=boxesOf(b.type,b.x,b.y,b.z,b.r,b.hh);if(d.lift){b.hh??=4;b.q??=[]}if(d.filters)b.f??=['any','any','any'];if(d.mw||d.gen)addStats(b);b.inp??={};b.out??={};b.prog??=0;
    if(d.gen)b.e??=0;if(b.type==='tank'||b.type==='pjunc'||b.type==='ppole'){b.vol??=0;b.cap=d.cap||2}
    if(b.type==='storage')b.store??={}}
  visual(b);fire('build',b);return b}
const sag=(p,q)=>{const o=[],s=p.distanceTo(q)*.05;for(let i=0;i<=10;i++){const t=i/10,v=p.clone().lerp(q,t);v.y-=Math.sin(t*Math.PI)*s;o.push(v)}return o};
function refundOf(b){const d=BUILD[b.type],r={};if(d.link){for(const k in d.cost)r[k]=linkCost(b.type,b.len)[k];for(const it of b.items||[])r[it.t]=(r[it.t]||0)+1}
  else{Object.assign(r,unitCost(b.type,b.hh));for(const it of b.q||[])r[it.t]=(r[it.t]||0)+1;
    if(b.run&&RBY[b.rec])for(const k in RBY[b.rec].in)if(!ITEMS[k].fluid)r[k]=(r[k]||0)+RBY[b.rec].in[k];for(const s of[b.inp,b.out,b.store])for(const k in s||{})if(!ITEMS[k].fluid)r[k]=(r[k]||0)+Math.floor(s[k])}return r}
const linkCost=(t,len)=>{const d=BUILD[t],o={};for(const k in d.cost)o[k]=d.cost[k]*Math.max(1,Math.ceil(len/d.per));return o};
function removeB(b,refund=true){if(!byId.has(b.id)||b.type==='hub')return;const d=BUILD[b.type];
  if(!d.link)for(const l of blds.filter(l=>BUILD[l.type].link&&(l.a[0]===b.id||l.z[0]===b.id)))removeB(l,refund);
  if(!byId.has(b.id))return; // a support goes with its last link, so it may be gone already
  if(refund)pay(refundOf(b),1);
  if(d.link){for(const e of[b.a,b.z]){if(use.get(pk(...e))===b)use.delete(pk(...e))}}
  byId.delete(b.id);blds.splice(blds.indexOf(b),1);unvisual(b);netsDirty=true;fire('remove',b,refund);
  if(d.link&&b.type!=='cable')for(const e of[b.a,b.z]){const p=byId.get(e[0]);if(p&&p.dv&&!use.has(pk(p.id,0))&&!use.has(pk(p.id,1)))removeB(p,false)}}

// ---- networks
function rebuildNets(){netsDirty=false;
  for(const n of fnets)for(const m of n.m){m.vol=n.cap?n.vol*m.cap/n.cap:0;m.fl=n.fl}
  const par=new Map(),f=x=>{while(par.get(x)!==x)x=par.get(x);return x},J=(a,b)=>par.set(f(a),f(b));
  const el=blds.filter(b=>BUILD[b.type].pw&&(BUILD[b.type].mw||BUILD[b.type].gen||BUILD[b.type].node||b.type==='pole'));for(const b of el){par.set(b.id,b.id);b.pn=null}
  for(const w of blds)if(w.type==='cable'&&par.has(w.a[0])&&par.has(w.z[0]))J(w.a[0],w.z[0]);
  const old=new Set(pnets.filter(n=>n.trip).flatMap(n=>n.m.map(b=>b.id)));const g=new Map();
  for(const b of el){const r=f(b.id);if(!g.has(r))g.set(r,{m:[],cap:0,dem:0,trip:false,hist:[]});const n=g.get(r);n.m.push(b);b.pn=n;if(old.has(b.id))n.trip=true}pnets=[...g.values()];
  par.clear();const fl=blds.filter(b=>b.cap);for(const b of fl)par.set(b.id,b.id);
  for(const p of blds)if(p.type==='pipe')for(const e of[p.a,p.z])if(par.has(e[0]))J(p.id,e[0]);
  const h=new Map();for(const b of fl){const r=f(b.id);if(!h.has(r))h.set(r,{m:[],cap:0,vol:0,fl:null});const n=h.get(r);n.m.push(b);n.cap+=b.cap;b.fn=n}fnets=[...h.values()];
  for(const n of fnets){const v={};for(const m of n.m)if(m.fl&&m.vol>0)v[m.fl]=(v[m.fl]||0)+m.vol;const top=Object.entries(v).sort((a,b)=>b[1]-a[1])[0];if(top){n.fl=top[0];n.vol=top[1]}paintNet(n)}}
const netAt=(b,i)=>use.get(pk(b.id,i))?.fn;
function paintNet(n){if(n.pf===n.fl&&n.pn===n.m.length)return;n.pf=n.fl;n.pn=n.m.length;for(const m of n.m)if(m.type==='pipe'&&m.vis)m.vis.children[0].material=FM[n.fl||'none']}

// ---- solids
function room(b,item){ // how many of item this building will take
  if(b.type==='storage'){let s=0;for(const k in b.store)s+=b.store[k];return 600-s}
  if(b.type==='burner')return ITEMS[item].burn&&!ITEMS[item].fluid&&(!Object.keys(b.inp)[0]||Object.keys(b.inp)[0]===item)?40-(b.inp[item]||0):0;
  if(b.type==='terminal'){const s=SHIPS[game.ship];return s&&s[item]&&!ITEMS[item].fluid?s[item]-(game.shipPaid[item]||0):0}
  if(b.type==='rig')return RIG_HOLD[item]?RIG_HOLD[item]-(b.inp[item]||0):0;
  const r=RBY[b.rec];if(!r||!r.in[item]||ITEMS[item].fluid)return 0;return Math.max(20,r.in[item]*4)-(b.inp[item]||0)}
function outBelt(b,i){const l=use.get(pk(b.id,i));return l&&l.type==='belt'?l:null}
const canPush=l=>l&&(!l.items.length||l.items[l.items.length-1].p>=GAP);
const push=(l,t)=>l.items.push({t,p:0});
function accept(b,port,t){
  const d=BUILD[b.type];if(d.accept)return d.accept(b,port,t);
  if(b.type==='bpole'){const l=outBelt(b,1);if(!canPush(l))return false;push(l,t);return true}
  if(b.type==='splitter'){for(let i=0;i<3;i++){const j=((b.rr||0)+i)%3,l=outBelt(b,1+j);if(canPush(l)){push(l,t);b.rr=j+1;return true}}return false}
  if(b.type==='merger'){const l=outBelt(b,1);if(!canPush(l))return false;push(l,t);return true}
  if(room(b,t)<1)return false;
  if(b.type==='storage')b.store[t]=(b.store[t]||0)+1;else if(b.type==='terminal')game.shipPaid[t]=(game.shipPaid[t]||0)+1;else b.inp[t]=(b.inp[t]||0)+1;return true}
const OUTP={miner:0,smelter:1,maker:1,assembler:2,refinery:1,storage:1};
const SPIN_UP=.8, SPIN_DOWN=1.5, RIG_HOLD={casing:10,mud:10,bit:6};
let anySupply=0,anyDemand=0;
const produced=(k,n)=>{game.made[k]=(game.made[k]||0)+n;fire('made',k,n)};
function sim(dt){
  if(netsDirty)rebuildNets();
  const sp=bspeed()*dt;
  for(const l of blds)if(l.type==='belt'){let lim=l.len;const it=l.items;
    for(let i=0;i<it.length;i++){it[i].p=Math.min(it[i].p+sp,Math.max(it[i].p,lim));lim=it[i].p-GAP}
    if(it.length&&it[0].p>=l.len-.001){const t=byId.get(l.z[0]);if(t&&accept(t,l.z[1],it[0].t))it.shift()}}
  for(const n of pnets){n.cap=n.dem=0}
  for(const b of blds){const d=BUILD[b.type];b.busy=false;
    if(d.gen){if(b.e<=0){if(b.type==='burner'){const k=Object.keys(b.inp)[0];if(k){b.e=b.em=ITEMS[k].burn;if(--b.inp[k]<=0)delete b.inp[k]}}
        else{const n=netAt(b,0);if(n&&n.fl&&ITEMS[n.fl].burn&&n.vol>=.5){n.vol-=.5;b.e=b.em=ITEMS[n.fl].burn*.5;b.ff=n.fl}}}
      if(b.e>0&&b.pn)b.pn.cap+=d.gen;b.busy=b.e>0;b.why=b.e>0?'Running':'Needs fuel';continue}
    if(b.type==='miner'){b.busy=(b.out[b.ore]||0)<40;b.why=b.busy?'Mining':use.has(pk(b.id,0))?'Output full: the belt is backed up':'Output full: run a belt from it'}
    else if(b.type==='pump'){b.busy=(b.out.crude||0)<20;b.why=b.busy?'Pumping':'Output full: connect a pipe'}
    else if(b.type==='rig'){const need=!b.fin&&oilRigStep(b);b.busy=!b.fin&&!need;b.why=b.fin||need||'Drilling'}
    else if(b.type==='lamp')b.busy=true;
    else if(d.always)b.busy=true;
    else if(b.rec!==undefined||d.cat==='Production'){const r=RBY[b.rec];if(!r){b.why='Choose a recipe'}
      else{for(const k in r.in)if(ITEMS[k].fluid){const i=d.ports.findIndex(p=>p.k==='fi'),n=netAt(b,i);if(n&&n.fl===k){const q=Math.min(n.vol,6*clockOf(b)*dt,Math.max(0,r.in[k]*3-(b.inp[k]||0)));n.vol-=q;b.inp[k]=(b.inp[k]||0)+q}}
        if(!b.run){const need=Object.keys(r.in).find(k=>(b.inp[k]||0)<r.in[k]-1e-6),full=Object.keys(r.out).find(k=>(b.out[k]||0)>(ITEMS[k].fluid?12:30));
          if(need)b.why='Waiting for '+ITEMS[need].n.toLowerCase();else if(full){const f=ITEMS[full].fluid,i=f?oilPortOf(b,full):d.ports.findIndex(p=>p.k==='o');b.why=ITEMS[full].n+' output full: '+(use.has(pk(b.id,i))?(f?'the pipe is full':'the belt is backed up'):f?'pipe it away':'run a belt from it')}
          else{for(const k in r.in){b.inp[k]-=r.in[k];if(b.inp[k]<1e-6)delete b.inp[k]}b.run=true;b.prog=0}}
        if(b.run){b.busy=true;b.why='Working'}}}
    if(b.busy&&d.mw&&b.pn)b.pn.dem+=powerOf(b)}
  anySupply=anyDemand=0;
  for(const n of pnets){if(n.cap>0&&n.dem>n.cap&&!n.trip){n.trip=true;onTrip(n)}n.on=n.cap>0&&!n.trip;if(n.cap>0){anySupply+=n.cap;anyDemand+=n.dem}
    const load=n.on?n.dem/n.cap:0;for(const b of n.m)if(BUILD[b.type].gen&&b.e>0)b.e-=BUILD[b.type].gen*load*dt}
  for(const b of blds){const d=BUILD[b.type];if(d.link)continue;
    if(d.mw){b.pow=!!(b.pn&&b.pn.on);b.act=b.busy&&b.pow;if(!b.pow&&b.busy)b.why=b.pn&&b.pn.trip?'Fuse blown':b.pn&&b.pn.cap>0?'No power':'Not connected to power'}else b.act=b.busy;
    if(b.act){
      if(b.type==='miner'){b.prog+=dt*clockOf(b);if(b.prog>=1){b.prog-=1;b.out[b.ore]=(b.out[b.ore]||0)+1;made1(b,b.ore,1)}}
      else if(b.type==='pump'){const q=POCKETS[b.pk].rate/60*dt;b.out.crude=(b.out.crude||0)+q;made1(b,'crude',q)}
      else if(b.type==='rig')rigTick(b,dt);
      else if(b.run){const r=RBY[b.rec];b.prog+=dt*clockOf(b)/r.t;if(b.prog>=1){b.run=false;b.prog=0;for(const k in r.out){b.out[k]=(b.out[k]||0)+r.out[k];made1(b,k,r.out[k])}}}}
    if(b.st)statTick(b,dt);
    const oi=OUTP[b.type];if(oi!==undefined){const l=outBelt(b,oi);if(canPush(l)){const s=b.type==='storage'?b.store:b.out,k=Object.keys(s).find(k=>!ITEMS[k].fluid&&s[k]>=1);if(k){push(l,k);if(--s[k]<=0)delete s[k]}}}
    if(d.ports?.some(p=>p.k==='fo'))oilOut(b,dt);
    if(b.type==='flare'){const n=netAt(b,0);b.act=!!(n&&n.vol>.2);if(b.act)n.vol-=Math.min(n.vol,3*dt)}
    if(b.type==='terminal'&&!b.launch){const s=SHIPS[game.ship],n=netAt(b,2);b.act=!!s;
      if(s){if(n&&n.fl==='fuel'){const q=Math.min(n.vol,6*dt,s.fuel-(game.shipPaid.fuel||0));n.vol-=q;game.shipPaid.fuel=(game.shipPaid.fuel||0)+q}
        if(Object.keys(s).every(k=>(game.shipPaid[k]||0)>=s[k]-1e-6))onShip(b)}}
    b.spin=b.act?Math.min(1,b.spin+dt/SPIN_UP):Math.max(0,b.spin-dt/SPIN_DOWN);
    if(b.launch>16){b.launch=0;if(game.ship>=SHIPS.length)b.done=true}}
  fire('sim',dt);
  for(const n of fnets){if(n.vol<.02&&n.fl&&n.vol>=0){n.vol=0;n.fl=null}if(n.pf!==n.fl)paintNet(n)}}
function rigTick(b,dt){b.dy??=b.y;b.dy-=dt*.8;b.acc=(b.acc||0)+dt;if(b.acc>.6){b.acc=0;carve(b.x,b.dy,b.z,1.9);const p=POCKETS.find(p=>Math.hypot(b.x-p.x,b.z-p.z)<p.rx-1&&b.dy-1.9<p.y+p.ry-.3);if(p){b.fin='Struck oil';breach(p)}else if(b.dy<6)b.fin='Hit bedrock: no oil here'}}
