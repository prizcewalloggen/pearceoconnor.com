// Production Planner: the Blender, alternative recipes, the order board (J), research and the endless field.
{
// ---- the Blender and well gas. Set up while loading, so menu pictures find them.
FM.gas??=new THREE.MeshStandardMaterial({color:ITEMS.gas.c,roughness:.3,metalness:.3}); // fluids.js usually has it already
// unlock the factory engineer's buildings, each as soon as it is useful (skipped if a building is not there)
for(const[at,list]of[['scaffold',['lift','outlet']],['assembler',['sorter','pmerger']]]){const m=MILES.find(m=>m.un.includes(at));
  for(const u of list)if(BUILD[u]&&m&&!MILES.some(q=>q.un.includes(u)))m.un.push(u)}
OUTP.blender=2;
MODELS.blender??=()=>{const m=mb().plinth(5,4).cyl(1.3,2.6,0,1.7,0,COL.teal).cyl(1.4,.2,0,2.4,0,COL.yel).cyl(1.3,.7,0,3.35,0,COL.cream,{t:.5}).cyl(.2,1,0,4,0,COL.steel)
    .box(1.3,1.5,1.3,-1.6,1,1,COL.red).box(1.2,1,1.1,1.8,.8,0,COL.mid).cyl(.18,2.2,-1.5,1.6,-1,COL.cop).hazard(4,0,.2,2.03).hazard(4,0,.2,-2.03);
  const a=mb().box(1.5,.14,.22,0,0,0,COL.red).box(.22,.14,1.5,0,0,0,COL.red);
  return{geo:m,light:[1.8,1.6,0],parts:[{geo:a,pos:[0,4.55,0],tick(o,t,on,dt){if(on)o.rotation.y+=dt*5}}]}};

FM.naphtha??=new THREE.MeshStandardMaterial({color:ITEMS.naphtha.c,roughness:.2,metalness:.2});
// a plain slab until the factory engineer's road model is in
MODELS.road??=()=>({geo:mb().box(4,.2,4,0,.1,0,'#3b393d').box(.16,.02,1.4,0,.21,-1,COL.yel).box(.16,.02,1.4,0,.21,1,COL.yel)});

// ---- research: each project buys a recipe or a lasting boost
const PROJECTS=[
  {id:'@r-richmix',n:'Lean concrete',what:'Process plant recipe: more concrete from the same cement',cost:{concrete:80,asphalt:20}},
  {id:'@r-seamless',n:'Seamless pipe',what:'Machine shop recipe: three pipes from one steel billet',cost:{steel:60,casing:20}},
  {id:'@drills',n:'Sharper drills',what:'Quarry drills dig 50% faster',cost:{steel:40,bit:10}},
  {id:'@r-gasplastic',n:'Plastic from gas',what:'Process plant recipe: plastic without naphtha',cost:{canister:25,seal:20}},
  {id:'@turbine',n:'High compression',what:'Generators make 50% more power',cost:{canister:30,motor:15}},
  {id:'@r-resrubber',n:'Rubber from heavy oil',what:'Process plant recipe: rubber from what the refinery leaves',cost:{bitumen:80,asphalt:80}},
  {id:'@wells',n:'Pressure wells',what:'Pumpjacks lift 50% more crude',cost:{casing:60,valveset:30}},
  {id:'@overclock',n:'Overclock',what:'Every crafting machine runs 25% faster',cost:{motor:40,valveset:50,controller:20}},
];
const ALL=Object.values(RBY),GEN={burner:BUILD.burner.gen,oilgen:BUILD.oilgen.gen};
const fresh=()=>({credits:0,done:0,n:0,offers:[],active:null,proj:{},told:0});
let S=fresh();

// can the player make this item with what is unlocked?
const RAW=k=>ORES.includes(k)||k==='wood';
const can=(k,seen=new Set())=>{if(RAW(k))return true;if(k==='crude')return unlocked.has('pump');if(seen.has(k))return false;seen.add(k);
  const ok=ALL.some(r=>r.out[k]&&!r.alt&&(r.hand||unlocked.has(r.m))&&(r.id!=='charge'||unlocked.has('@charge'))&&Object.keys(r.in).every(i=>can(i,new Set(seen))));return ok};
// how much raw material goes into one of an item
const work=(k,d=0)=>{const r=ALL.find(r=>r.out[k]&&!r.alt);if(!r||d>8||RAW(k))return 1;let s=0;for(const i in r.in)s+=r.in[i]*(ITEMS[i].fluid?.4:work(i,d+1));return s/r.out[k]};

// show only the recipes that have been earned, and apply boosts
const sync=()=>{for(let i=RECIPES.length;i--;)if(RECIPES[i].alt)RECIPES.splice(i,1);
  for(const r of ALL)if(r.alt&&unlocked.has(r.alt))RECIPES.push(r);
  for(const k in GEN)BUILD[k].gen=GEN[k]*(unlocked.has('@turbine')?1.5:1)};
// saves made before the Blender existed still get what their finished milestones now give
const catchUp=()=>{for(let i=0;i<game.mile;i++)for(const u of MILES[i].un)unlocked.add(u)};

// ---- orders
const rnd=i=>hash(S.n,i,91);
const makeOrder=taken=>{S.n++;const pool=Object.keys(ITEMS).filter(k=>!ITEMS[k].fluid&&!RAW(k)&&!taken.has(k)&&can(k));
  const best=pool.sort((a,b)=>work(b)-work(a)),deep=Math.ceil(best.length*.6); // lean towards the newer, harder parts
  const k=best[Math.floor(rnd(1)*(rnd(2)<.65?deep:best.length))];
  const size=60+50*game.mile+30*S.done,qty=Math.max(5,Math.round(size/work(k)/5)*5),rush=rnd(3)<.4;
  return{k,qty,got:0,credits:Math.round(qty*work(k)/4)+10,rush:rush?Math.round(240+size/2):0,left:rush?Math.round(240+size/2):0}};
const refill=()=>{const taken=new Set([...S.offers,S.active].filter(Boolean).map(o=>o.k));while(S.offers.length<3){const o=makeOrder(taken);if(!o.k)break;taken.add(o.k);S.offers.push(o)}};
const openProjects=()=>PROJECTS.filter(p=>!unlocked.has(p.id)&&Object.keys(p.cost).every(k=>can(k))).slice(0,2);
const boardOpen=()=>game.mile>=2;

const takeFor=(k,need)=>{const n=Math.min(Math.floor(game.inv[k]||0),need);if(n>0)give(k,-n);return Math.max(0,n)};
const handIn=()=>{const o=S.active;if(!o)return;o.got+=takeFor(o.k,o.qty-o.got);if(o.got<o.qty)return snd.place();
  const bonus=o.rush&&o.left>0,c=o.credits*(bonus?2:1);S.credits+=c;S.done++;S.active=null;refill();snd.unlock();
  toast('Order filled',c+' credits'+(bonus?', doubled for speed':'')+'.'+(game.done?' Field rank '+S.done+'.':''));save()};
const fund=id=>{const p=PROJECTS.find(p=>p.id===id);if(!p||unlocked.has(id))return;const got=S.proj[id]??={};
  for(const k in p.cost){const n=takeFor(k,p.cost[k]-(got[k]||0));if(n)got[k]=(got[k]||0)+n}
  if(Object.keys(p.cost).every(k=>(got[k]||0)>=p.cost[k])){unlocked.add(id);delete S.proj[id];sync();snd.unlock();toast(p.n+' researched',p.what+'.');save()}else snd.place()};
// supply drops: what credits are for. The crate comes down on a parachute near camp.
const CRATES=[['coal',40],['tube',30],['fitting',30],['wire',50],['concrete',20],['casing',20],['armcable',10],['motor',5]];
const price=(k,n)=>Math.ceil(n*work(k)/2.5);
const buy=k=>{const c=CRATES.find(c=>c[0]===k);if(!c||!can(k))return;const p=price(...c);if(S.credits<p)return snd.deny();S.credits-=p;
  if(typeof supplyDrop==='function'){supplyDrop({[k]:c[1]});toast('Supply drop on its way','Look up near base camp, then break the crate open.')}else{give(k,c[1]);feed(k,c[1])}
  snd.craft();save()};

// ---- the panel
const need=(k,got,qty)=>`<div class="need">${img(k)}<span>${ITEMS[k].n}<small> ${Math.floor(game.inv[k]||0)} carried</small></span><b>${got}/${qty}</b><u><i style="width:${got/qty*100}%"></i></u></div>`;
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const terms=o=>`${o.credits} credits${o.rush?`. Rush: ${o.credits*2} if filled within ${clock(o.left)}`:''}`;
const panelHTML=()=>{if(!boardOpen())return phead('Orders')+'<p>Buyers will post orders here once your workshop is running. Finish two base camp upgrades.</p>';refill();const a=S.active;
  return phead(game.done?'Endless field, rank '+S.done:'Orders and research',S.credits+' credits. Orders are optional and never expire; rush ones only lose the bonus.')
  +`<section><h3>Your order</h3>${a?need(a.k,a.got,a.qty)+`<p>${terms(a)}</p><div class="row"><button data-act="ct-in" class="go" ${game.inv[a.k]>=1?'':'disabled'}>Hand in</button><button data-act="ct-drop">Drop order</button></div>`:'<p class="none">Pick one below.</p>'}</section>`
  +`<section><h3>On the board</h3>${S.offers.map((o,i)=>`<div class="need">${img(o.k)}<span>${o.qty} ${ITEMS[o.k].n.toLowerCase()}<small> ${terms(o)}</small></span><button data-act="ct-take" data-v="${i}">Take</button></div>`).join('')}</section>`
  +`<section><h3>Research</h3>${openProjects().map(p=>{const got=S.proj[p.id]||{};return`<p><b>${p.n}.</b> ${p.what}</p>${Object.entries(p.cost).map(([k,v])=>need(k,got[k]||0,v)).join('')}<div class="row"><button data-act="ct-fund" data-v="${p.id}" ${Object.keys(p.cost).some(k=>game.inv[k]>=1&&(got[k]||0)<p.cost[k])?'':'disabled'}>Deliver parts</button></div>`}).join('')||'<p class="none">Nothing to study yet. Unlock more machines.</p>'}</section>`
  +`<section><h3>Supply drops</h3><div class="row">${CRATES.filter(([k])=>can(k)).map(([k,n])=>`<button data-act="ct-buy" data-v="${k}" ${S.credits>=price(k,n)?'':'disabled'}>${img(k)}${n} ${ITEMS[k].n.toLowerCase()}, ${price(k,n)} cr</button>`).join('')}</div></section>`};

const press=e=>{const a=e.dataset.act,v=e.dataset.v;if(e.disabled)return;if(a==='ct-open')return openPanel('orders');
  if(a==='ct-in')handIn();if(a==='ct-fund')fund(v);if(a==='ct-buy')buy(v);
  if(a==='ct-take'&&S.offers[v]){S.active=S.offers.splice(+v,1)[0];refill();snd.ui()}if(a==='ct-drop'){S.active=null;snd.ui()}
  hud();renderPanel()};
for(const ev of['pointerdown','click'])document.addEventListener(ev,e=>{const t=e.target.closest?.('[data-act^="ct-"]');if(t&&(ev==='pointerdown'||e.detail===0)){e.preventDefault();press(t)}});
// runs before input.js adds its own listener, so J closes what J opened
document.addEventListener('keydown',e=>{if(e.code!=='KeyJ'||e.repeat)return;if(mode==='play')openPanel('orders');else if(mode==='panel'&&panel.kind==='orders')closePanel()});

// ---- the line under the objective
let line,lt=0;
hook('boot',()=>{
  for(const r of ALL)if(r.alt||!ITEMS[r.id])TH[r.id]??=TH[Object.keys(r.out)[0]];
  PH.orders=panelHTML;const h=PH.hub;PH.hub=()=>h()+(boardOpen()?'<div class="row"><button data-act="ct-open">Orders and research <kbd>J</kbd></button></div>':'');
  line=document.createElement('div');line.style.cssText='position:absolute;right:16px;width:min(270px,38vw);background:#0d3436c9;padding:8px 16px;border-radius:6px;font-size:15px;display:none';document.getElementById('hud').append(line)});
hook('late',dt=>{if(!line||(lt+=dt)<.25)return;lt=0;const a=S.active,on=mode!=='title'&&boardOpen()&&a;line.style.display=on?'':'none';if(!on)return;
  const g=document.getElementById('goal');line.style.top=(g.offsetTop+g.offsetHeight+8)+'px';
  const s=`Order: ${a.got+Math.min(a.qty-a.got,Math.floor(game.inv[a.k]||0))}/${a.qty} ${ITEMS[a.k].n.toLowerCase()}${a.left>0?' · '+clock(a.left):''} · <kbd>J</kbd>`;if(line.innerHTML!==s)line.innerHTML=s});
hook('tick',dt=>{const a=S.active;if(a&&a.left>0)a.left=Math.max(0,a.left-dt);
  if(!S.told&&boardOpen()){S.told=1;refill();toast('Buyers are calling','Press J for orders and research.')}});

// ---- boosts
hook('sim',dt=>{const dr=unlocked.has('@drills'),we=unlocked.has('@wells'),oc=unlocked.has('@overclock');if(!dr&&!we&&!oc)return;
  for(const b of blds){if(!b.act)continue;
    if(dr&&b.type==='miner')b.prog+=dt*.5;
    else if(we&&b.type==='pump'){const q=POCKETS[b.pk].rate/60*.5*dt;b.out.crude=(b.out.crude||0)+q;produced('crude',q)}
    else if(oc&&b.run&&RBY[b.rec])b.prog+=dt/RBY[b.rec].t*.25}});

// ---- saves
hook('save',x=>{x.ct=S});
// costs can drop between versions: a milestone already paid for completes (and returns the excess), or Deliver would stay grey for ever
const settle=()=>{const m=cur();if(!m||!Object.keys(m.cost).every(k=>(game.paid[k]||0)>=m.cost[k]))return;
  for(const k in game.paid){const x=game.paid[k]-(m.cost[k]||0);if(x>0)give(k,x)}game.mile++;game.paid={};unlock(m)};
hook('load',x=>{S=Object.assign(fresh(),x.ct);catchUp();settle();sync();hud()});
hook('start',cont=>{if(!cont)S=fresh();sync()});
sync();
globalThis.orders={get state(){return S},PROJECTS,can,work,refill,handIn,fund,buy,press,sync,catchUp,reset:()=>{S=fresh()}};
}
