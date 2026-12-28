// UI Designer: onboarding. One step at a time, learnt by doing, with a marker in the world. Never blocks; H hides it.
{
const G={done:{},off:false,view:null,t:0,style:'card'};
const nearest=(list,x=pl.x,z=pl.z)=>list.reduce((a,b)=>!a||Math.hypot(b.x-x,b.z-z)<Math.hypot(a.x-x,a.z-z)?b:a,null);
const onSurf=(x,z,name)=>({x,y:surf(x,z),z,name});
const atHub=()=>{const h=blds.find(b=>b.type==='hub');return h&&{x:h.x+2.4,y:h.y+1.6,z:h.z-1.6,name:'Base camp'}};
const atOre=t=>{if(t==='wood'){const r=nearest(trees.filter(z=>!z.gone));return r&&{x:r.x,y:r.y+1.5,z:r.z,name:'Tree'}}const n=nearest(NODES.filter(n=>n.t===t));return n&&onSurf(n.x,n.z,ITEMS[t].n)};
const atB=(b,name)=>b&&{x:b.x,y:b.y+BUILD[b.type].h*.6,z:b.z,name:name||BUILD[b.type].n};
const have=k=>game.inv[k]||0, low=k=>ITEMS[k].n.toLowerCase();
const many=k=>low(k)+(/(bar|billet|pipe|girder|motor|gauge|bit|bottle|assembly|panel|block|charge)$/.test(low(k))?'s':'');
const paidFor=(m,k)=>m===cur()?game.paid[k]||0:0;
const ready=m=>!!m&&Object.entries(m.cost).every(([k,v])=>paidFor(m,k)+have(k)>=v);
const depth=()=>surf(pl.x,pl.z)-pl.y;
const first=t=>blds.find(b=>b.type===t);
const open=()=>POCKETS.find(p=>p.open);

// The next thing to do to own n of item k: mine it, make it, or build the thing that makes it.
const an=w=>(/^[aeiou]/i.test(w)?'an ':'a ')+w, nm=t=>BUILD[t].n.toLowerCase();
const handRecipe=k=>RECIPES.find(r=>r.hand&&r.out[k]&&!r.alt), anyRecipe=k=>handRecipe(k)||RECIPES.find(r=>r.out[k]&&!r.alt);
function source(k,n,deep=0){
  const amount={n:have(k),of:n},r=anyRecipe(k);
  if(!r){if(k==='wood')return{title:'Chop '+low(k),line:'Hold click on a tree.',at:atOre('wood'),...amount};
    const at=atOre(k),L=LAYERS.find(l=>l.y===k);
    return at?{title:'Mine '+low(k),line:'Hold click on the outcrop.',at,...amount}:{title:'Dig '+low(k),line:L?'Dig down into the '+L.n.toLowerCase()+'.':'Dig for it.',key:'Click',...amount}}
  if(deep<6){const times=Math.ceil((n-have(k))/r.out[k]);for(const i in r.in)if(!ITEMS[i].fluid&&have(i)<r.in[i]*times)return source(i,r.in[i]*times,deep+1)}
  if(r.hand)return{title:'Make '+low(k),line:'Press Tab, then hold Craft.',key:'Tab',craft:r.id,...amount};
  const b=first(r.m);
  if(b)return{title:'Make '+low(k),line:'Press E on your '+nm(r.m)+'.',key:'E',at:atB(b),...amount};
  if(!unlocked.has(r.m)||deep>3)return{title:'Make '+low(k),line:'It needs '+an(nm(r.m))+'.',key:'Q',...amount};
  return{...buildStep(r.m,'Build '+an(nm(r.m)),'Q, pick it, click flat ground.',null,deep+1),why:'To make '+low(k)}
}
// What is missing from a list of costs, or null when the player has it all.
function missing(cost,paid=0,deep=0){for(const k in cost){const want=cost[k]-(paid?game.paid[k]||0:0);if(want>0&&have(k)<want)return source(k,want,deep)}return null}
// While a lesson is still locked, point at the milestone that unlocks it.
function towards(){const m=cur();if(!m)return null;const s=missing(m.cost,1);
  if(!s)return{title:'Hand it in',line:'E at base camp, then Deliver.',key:'E',at:atHub(),why:'Unlocks: '+m.n};
  return{...s,why:'For base camp: '+m.n}}
// Build a thing: first gather what it costs, then say how to place it.
function buildStep(type,title,line,at,deep=0){const s=missing(BUILD[type].cost,0,deep);
  return s?{...s,why:'For '+an(nm(type))}:{title,line,key:'Q',at,pick:type}}

const oreNeed=()=>{const m=MILES[0];let bars=0;for(const k in m.cost){const left=Math.max(0,m.cost[k]-paidFor(m,k)-have(k)),r=handRecipe(k);if(r?.in.iron)bars+=Math.ceil(left/r.out[k])*r.in.iron}return Math.max(0,bars-have('iron')-have('ironore'))};
const STEPS=[
  {id:'mine',name:'Mine',done:()=>game.mile>0||oreNeed()<=0,show:()=>{const n=have('ironore');return{title:'Mine '+low('ironore'),line:'Hold click on the red rock.',at:atOre('ironore'),n,of:n+oreNeed()}}},
  {id:'craft',name:'Craft',done:()=>game.mile>0||ready(MILES[0]),show:()=>{const s=missing(MILES[0].cost,1);return s&&{...s,why:'Base camp wants '+Object.entries(MILES[0].cost).map(([k,v])=>v+' '+low(k)).join(' and ')}}},
  {id:'deliver',name:'Deliver',done:()=>game.mile>0,show:towards},
  {id:'power',name:'Power',can:()=>unlocked.has('burner'),done:()=>blds.some(b=>BUILD[b.type].mw&&b.pow),show:()=>{
    const gen=blds.find(b=>BUILD[b.type].gen),use=first('smelter')||first('maker');
    if(!gen)return buildStep('burner','Build '+an(nm('burner')),'Q, pick it, click flat ground.');
    if(gen.type==='burner'&&gen.e<=0&&!Object.keys(gen.inp).length)return have('wood')?{title:'Fuel it',line:'E on it, then load '+low('wood')+'.',key:'E',at:atB(gen)}:source('wood',6);
    if(!use)return buildStep('smelter','Build '+an(nm('smelter')),'Q, pick it, click flat ground.');
    if(!have('wire'))return{...source('wire',2),why:'A power line costs '+low('wire')};
    return{pick:'cable',title:'Wire it up',line:'Q, '+BUILD.cable.n+'. Click generator, then '+nm(use.type)+'.',key:'Q',at:atB(use)}}},
  {id:'belt',name:'Belts',can:()=>unlocked.has('belt'),done:()=>blds.some(b=>b.type==='belt'),show:()=>{
    if(!first('miner'))return buildStep('miner','Put '+an(nm('miner'))+' on the iron','Q, pick it, click the outcrop.',atOre('ironore'));
    const s=missing(BUILD.belt.cost);return s?{...s,why:'For a belt'}:{pick:'belt',title:'Lay a belt',line:'Click the drill\'s output, then a '+nm('smelter')+'.',key:'Q',at:atB(first('miner'))}}},
  {id:'dig',name:'Dig',done:()=>!!open()||depth()>4,show:()=>{const p=nearest(POCKETS);return{title:'Dig for oil',line:'On the black stain, dig straight down.',at:onSurf(p.x,p.z,'Dig here'),n:Math.floor(Math.max(0,depth())),of:p.dep,unit:' m'}}},
  {id:'strike',name:'Strike',done:()=>!!open(),show:()=>{const p=nearest(POCKETS),d=Math.max(0,depth()),off=Math.hypot(pl.x-p.x,pl.z-p.z)>p.rx;
    return{title:'Keep digging',line:off?'Go back to the marker.':'Oil about '+Math.max(1,Math.round(p.dep-d))+' m down.',at:onSurf(p.x,p.z,'Oil below'),n:Math.floor(d),of:p.dep,unit:' m'}}},
  {id:'climb',name:'Climb out',done:()=>!!open()&&depth()<1,show:()=>{const p=open();
    return{title:'Climb out',line:unlocked.has('scaffold')?'Stack ladder towers (Q). Space climbs.':'Dig a slope up. Stuck? Esc, then Return to base camp.',at:p&&onSurf(p.x+p.rx+1,p.z,'Surface')}}},
  {id:'pump',name:'Pump',can:()=>unlocked.has('pump'),done:()=>!!first('pump'),show:()=>{const p=open()||nearest(POCKETS);
    return buildStep('pump','Set '+an(nm('pump')),'Q, pick it, click the black pool.',{x:p.x,y:p.open?p.oil+1:surf(p.x,p.z),z:p.z,name:'Oil pool'})}},
  {id:'pipe',name:'Pipe',can:()=>unlocked.has('pipe'),done:()=>blds.some(b=>b.type==='pipe'&&[b.a,b.z].some(e=>byId.get(e[0])?.type==='pump')),show:()=>{const pu=first('pump');
    if(!first('tank')&&!first('oilgen'))return buildStep('tank','Build '+an(nm('tank')),'Q, pick it. Put it up top.',atB(pu));
    return{pick:'pipe',title:'Pipe it up',line:'Q, '+BUILD.pipe.n+'. Pumpjack port, then tank.',key:'Q',at:atB(pu)}}},
  {id:'burn',name:'Burn it',can:()=>unlocked.has('oilgen'),done:()=>blds.some(b=>b.type==='oilgen'&&(b.act||b.e>0)),show:()=>{const g=first('oilgen');
    return g?{pick:'pipe',title:'Feed the generator',line:'Pipe crude from the tank into it.',key:'Q',at:atB(g)}:buildStep('oilgen','Build '+an(nm('oilgen')),'It makes power from crude.')}},
  {id:'refine',name:'Refine',can:()=>unlocked.has('refinery'),done:()=>!!first('refinery'),show:()=>buildStep('refinery','Build the '+nm('refinery'),'It splits crude into three.')},
];

let card,mark,beam,curId='';
const P3=new THREE.Vector3();
// Latches finished lessons and works out what to show now.
function think(){
  if(G.off)return G.view=null;
  for(const s of STEPS)if(!G.done[s.id]&&(!s.can||s.can())&&s.done()&&(s.id!=='climb'||G.done.strike)){G.done[s.id]=1;if(G.seen===s.id){G.said=s.name;G.saidT=T+4;snd.ui()}}
  const i=STEPS.findIndex(s=>!G.done[s.id]);
  if(i<0){G.off=true;toast('You know the ropes','Base camp on the right shows what to do next.');return G.view=null}
  const s=STEPS[i],v=s.can&&!s.can()?towards():s.show();
  if(!v)return G.view=null;
  G.seen=s.id;return G.view={...v,id:s.id,i,step:s.name}}
// Redraws the card only when its words change.
function draw(){
  const v=G.view,on=!!v&&!G.hidden;document.body.classList.toggle('guiding',on);card.hidden=!on;if(!on)return;
  const words=v.id+v.title+v.line;if(words!==G.words){G.words=words;G.since=T}
  const age=T-G.since;card.classList.toggle('rest',age>14&&age%75>8&&!(T<G.saidT));
  if(curId!==v.id){curId=v.id;card.classList.remove('new');void card.offsetWidth;card.classList.add('new')}
  const bar=v.of?`<div class="gbar"><u><i style="width:${clamp(v.n/v.of,0,1)*100}%"></i></u><b>${Math.min(v.n,v.of)} / ${v.of}${v.unit||''}</b></div>`:'';
  const h=`${T<G.saidT?`<em class="gdone">✓ ${G.said} done</em>`:''}<small>Step ${v.i+1} of ${STEPS.length}: ${v.step}<span><kbd>H</kbd> hide</span></small><h2>${v.title}</h2><p>${v.line}</p>${v.why?`<p class="gwhy">${v.why}</p>`:''}${bar}<ol>${STEPS.map((s,i)=>`<li class="${G.done[s.id]?'done':i===v.i?'now':''}"></li>`).join('')}</ol>`;
  if(card.dataset.h!==h){card.dataset.h=h;card.innerHTML=h}}
// Marker over the target, or an arrow at the screen edge pointing to it; plus a light column in the world.
function point(){
  const at=!G.hidden&&mode==='play'&&G.view?.at;mark.hidden=!at;if(beam)beam.visible=!!at;if(!at)return;
  const dist=Math.hypot(at.x-pl.x,at.y-pl.y,at.z-pl.z);
  beam.position.set(at.x,at.y,at.z);const k=clamp((dist-3)/6,0,1);beam.children[0].material.opacity=.34*k;beam.children[1].material.opacity=.8*clamp((dist-1.5)/3,0,1);beam.children[1].scale.setScalar(1+Math.sin(T*3)*.08);
  P3.set(at.x,at.y+1.3,at.z).applyMatrix4(camera.matrixWorldInverse);const behind=P3.z>0;P3.applyMatrix4(camera.projectionMatrix);
  let x=P3.x,y=P3.y;if(behind){x=-x;y=-y;if(Math.hypot(x,y)<.01)y=-1}
  const off=behind||Math.abs(x)>.86||y>.66||y<-.56;
  if(off){const s=Math.min(.86/Math.max(1e-4,Math.abs(x)),(y>0?.66:.56)/Math.max(1e-4,Math.abs(y)));x*=s;y*=s}
  mark.classList.toggle('off',off);mark.style.transform=`translate(${(x*.5+.5)*innerWidth}px,${(-y*.5+.5)*innerHeight}px)`;
  mark.firstChild.style.rotate=off?Math.atan2(-y*innerHeight,x*innerWidth)+'rad':'90deg';
  const label=at.name+' · '+Math.round(dist)+' m';if(mark.lastChild.textContent!==label)mark.lastChild.textContent=label}

hook('boot',()=>{
  card=document.createElement('aside');card.id='guide';card.hidden=true;card.setAttribute('aria-live','polite');
  mark=document.createElement('div');mark.id='gmark';mark.hidden=true;mark.innerHTML='<i></i><span></span>';$('hud').append(card,mark);
  const mat=o=>new THREE.MeshBasicMaterial({color:'#ff6a3d',transparent:true,opacity:o,depthWrite:false,blending:THREE.NormalBlending,side:THREE.DoubleSide,fog:false,toneMapped:false});
  beam=new THREE.Group();const col=new THREE.Mesh(new THREE.CylinderGeometry(.14,.3,26,10,1,true),mat(.34));col.position.y=14;
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.15,1.45,40),mat(.8));ring.rotation.x=-Math.PI/2;ring.position.y=.25;beam.add(col,ring);beam.visible=false;scene.add(beam)});
hook('tick',dt=>{if((G.t-=dt)>0)return;G.t=.2;think();draw()});
hook('late',()=>{if(mode==='title'||!mark)return;point()});
hook('save',x=>{x.guide={done:G.done,off:G.off,hidden:!!G.hidden}});
hook('load',x=>{if(x.guide){G.done={...x.guide.done};G.off=x.guide.off;G.hidden=x.guide.hidden}else if(game.mile>=4)G.off=true});
document.addEventListener('keydown',e=>{if(e.code!=='KeyH'||e.repeat||mode!=='play'||G.off)return;G.hidden=!G.hidden;draw();note(G.hidden?'Tips hidden. Press H to bring them back.':'Tips on')});
globalThis.guide={get view(){return G.view},get done(){return G.done},get on(){return!G.hidden&&!G.off},set on(v){G.hidden=!v;if(v&&G.off){G.off=false;G.done={}}},think,draw,steps:STEPS.map(s=>s.id),state:G};
}
