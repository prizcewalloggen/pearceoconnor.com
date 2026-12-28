// Heads-up display, panels and input.
const $=i=>document.getElementById(i), esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
let panel=null,panelHtml='',panelT=0,hoverB=null,craftQ=[],feedM={},noteT=0,sens=1,vol=.5,wipe=0;
const fmt=n=>n>=100?Math.round(n):n%1?(+n).toFixed(1):n;
const img=(k,c='')=>`<img src="${TH[k]}" alt="" class="${c}">`;
const cost=(c,own=true)=>Object.entries(c).map(([k,v])=>`<span class="ct ${own&&(game.inv[k]||0)<v?'no':''}">${img(k)}${v} ${ITEMS[k].n}</span>`).join('');
const cur=()=>MILES[game.mile];

function toast(t,s){if(t==='Welcome to the claim'&&globalThis.guide?.on)return;const e=document.createElement('div');e.className='toast';const a=document.createElement('b'),b=document.createElement('span');a.textContent=t;b.textContent=s||'';e.append(a,b);$('toasts').append(e);setTimeout(()=>e.classList.add('bye'),6500);setTimeout(()=>e.remove(),7100);while($('toasts').children.length>3)$('toasts').firstChild.remove()}
function note(s){$('note').textContent=s;$('note').className='on';noteT=2.2}
function feed(k,n){const f=feedM[k]||(feedM[k]={n:0});f.n+=n;f.t=2.6;drawFeed()}
function drawFeed(){$('feed').innerHTML=Object.entries(feedM).map(([k,f])=>`<div>${img(k)}+${f.n} ${ITEMS[k].n}<i>${game.inv[k]||0}</i></div>`).join('')}

function hud(){
  const slots=['dig',...game.bar];$('hot').innerHTML=Array.from({length:10},(_,i)=>{const t=slots[i],k=(i+1)%10;return`<button data-act="slot" data-v="${i}" class="${t&&pl.tool===t?'on':''}" ${t?'':'disabled'} aria-label="${t?t==='dig'?'Digging tool':esc(BUILD[t].n):'Empty slot'}"><i>${k}</i>${t==='dig'?'<svg viewBox="0 0 40 40"><path d="M29 6l5 5M31 9L17 23" stroke="currentColor" stroke-width="3" fill="none"/><path d="M19 17l5 5-8 11-9-1-1-8z" fill="currentColor"/></svg>':t?img(t):''}</button>`}).join('');
  const t=pl.tool,d=BUILD[t];$('tool').innerHTML=d?`<b>${esc(d.n)}</b><span>${cost(d.link?{[Object.keys(d.cost)[0]]:1}:d.cost)}${d.link?' per '+d.per+' m':''}</span><small>${d.link?'Click both ends. Right click to finish':'R to rotate. Right click to cancel'}</small>`:t==='remove'?'<b>Dismantle</b><small>Click to remove for a full refund. Right click to stop</small>':'';
  objective()}
function objective(){const m=cur();let h='';
  if(m){const rows=Object.entries(m.cost).map(([k,v])=>{const p=game.paid[k]||0,q=Math.min(v,p+(game.inv[k]||0));return`<div class="need">${img(k)}<span>${ITEMS[k].n}</span><b>${q}/${v}</b><u><i style="width:${q/v*100}%"></i></u></div>`}).join('');
    const ready=Object.entries(m.cost).every(([k,v])=>(game.paid[k]||0)+(game.inv[k]||0)>=v);const tot=Object.entries(m.cost).reduce((a,[k,v])=>a+Math.min(1,((game.paid[k]||0)+(game.inv[k]||0))/v),0)/Object.keys(m.cost).length;h=`<h2>${esc(m.n)}</h2><u class="all"><i style="width:${tot*100}%"></i></u>${rows}<p>${ready?'Ready. Take these to base camp and press E.':esc(m.tip)}</p>`}
  else{const s=SHIPS[game.ship];h=s?`<h2>Shipment ${game.ship+1} of ${SHIPS.length}</h2>${Object.entries(s).map(([k,v])=>{const q=Math.floor(game.shipPaid[k]||0);return`<div class="need">${img(k)}<span>${ITEMS[k].n}</span><b>${q}/${v}</b><u><i style="width:${q/v*100}%"></i></u></div>`}).join('')}<p>${blds.some(b=>b.type==='terminal')?'Feed the export terminal by belt and pipe.':'Build the export terminal, then feed it by belt and pipe.'}</p>`:'<h2>All shipments sent</h2><p>Keep building as long as you like.</p>'}
  if($('goal').innerHTML!==h){$('goal').innerHTML=h;quiet.goal=T}
  rest()}
// Things fold away when nothing about them has changed for a while, and come back when it does.
const quiet={goal:0,hot:0,sig:''};
function rest(){const m=cur(),ready=m&&Object.entries(m.cost).every(([k,v])=>(game.paid[k]||0)+(game.inv[k]||0)>=v),sig=pl.tool+game.bar.join();if(sig!==quiet.sig){quiet.sig=sig;quiet.hot=T}
  $('goal').classList.toggle('rest',!ready&&T-quiet.goal>9);$('hot').classList.toggle('idle',pl.tool==='dig'&&T-quiet.hot>6);$('help').classList.toggle('gone',game.played>100)}

const cc=$('compass'),cx=cc.getContext('2d');
function drawCompass(){const w=cc.width,h=cc.height;cx.clearRect(0,0,w,h);const hd=-pl.yaw*180/Math.PI;cx.textAlign='center';cx.font='600 32px "Barlow Condensed",sans-serif';const X=a=>{let d=((a-hd)%360+540)%360-180;return Math.abs(d)<70?w/2+d/70*w/2:null};
  for(let a=0;a<360;a+=15){const x=X(a);if(x===null)continue;cx.globalAlpha=1-Math.abs(x/w-.5)*1.9;const l={0:'N',90:'E',180:'S',270:'W'}[a];cx.fillStyle='#fff';cx.shadowColor='#000c';cx.shadowBlur=7;if(l)cx.fillText(l,x,28);else cx.fillRect(x-1.5,8,3,a%45?10:18);cx.shadowBlur=0}
  const mk=(x0,z0,c,t)=>{const x=X(Math.atan2(x0-pl.x,-(z0-pl.z))*180/Math.PI);if(x===null)return;cx.globalAlpha=1;cx.fillStyle=c;cx.beginPath();cx.moveTo(x-10,36);cx.lineTo(x+10,36);cx.lineTo(x,50);cx.fill();if(t){cx.font='600 28px "Barlow",sans-serif';cx.fillText(t,x,78)}};
  mk(SPAWN.x,SPAWN.z,'#8fe0c9','');const ga=globalThis.guide?.on&&guide.view?.at;if(ga)mk(ga.x,ga.z,'#ff6a3d','');(globalThis.wmap?.ways||[]).forEach((w,i)=>mk(w.x,w.z,'#38c6ff',(i+1)+': '+Math.round(Math.hypot(w.x-pl.x,w.z-pl.z))+' m'));for(const m of marks)if(m.t>0&&m.t<24)mk(m.x,m.z,m.c,Math.round(Math.hypot(m.x-pl.x,m.z-pl.z))+' m');cx.globalAlpha=1}
const _w=new THREE.Vector3();
function drawMarks(re){if(re)$('marks').innerHTML=marks.map(m=>`<div><b>${esc(m.n)}</b><span></span></div>`).join('');[...$('marks').children].forEach((e,i)=>{const m=marks[i];_w.set(m.x,m.y+1,m.z).project(camera);const on=m.t>0&&m.t<24&&_w.z<1&&Math.abs(_w.x)<1.05&&mode==='play';e.style.display=on?'':'none';if(!on)return;e.style.transform=`translate(${(_w.x*.5+.5)*innerWidth}px,${clamp((-_w.y*.5+.5)*innerHeight,90,innerHeight-150)}px)`;e.style.setProperty('--c',m.c);e.style.opacity=m.t>21?(24-m.t)/3:1;e.lastChild.textContent=Math.round(Math.hypot(m.x-pl.x,m.y-pl.y,m.z-pl.z))+' m away'+(m.sub?', '+m.sub:'')})}

// Half-made hand crafting is part of the save, so quitting never eats its materials.
hook('save',()=>game.craft=craftQ.map(q=>q.held?{r:q.r,n:1,go:q.go,p:q.p}:q));hook('load',()=>{craftQ=Array.isArray(game.craft)?game.craft.filter(q=>RBY[q.r]):[]});
let hT=0;
function hudTick(dt){
  if(mode==='title')return;for(const m of marks)m.t+=dt;drawMarks();drawCompass();
  if(noteT>0&&(noteT-=dt)<=0)$('note').className='';
  let ch=false;for(const k in feedM)if((feedM[k].t-=dt)<=0){delete feedM[k];ch=true}if(ch)drawFeed();
  if(craftQ.length&&panel?.kind!=='pause'){const q=craftQ[0],r=RBY[q.r];if(!q.go){if(has(r.in)){pay(r.in);q.go=true;q.p=0}else{craftQ=craftQ.filter(z=>z.r!==q.r);note('Ran out of materials')}}
    if(q.go){q.p+=dt/(r.t*(typeof HANDT==='number'?HANDT:.28))*(q.held?Math.min(2.2,1+q.made*.18):1);if(q.p>=1){for(const k in r.out){give(k,r.out[k]);produced(k,r.out[k]);if(mode==='play')feed(k,r.out[k])}snd.craft();q.go=false;q.p=0;globalThis.benchPop?.(r);if(q.held)q.made++;else if(--q.n<=0)craftQ.shift();if(panel?.kind==='inv')renderPanel();hud()}}}
  $('craft').style.display=craftQ.length?'':'none';if(craftQ.length){const q=craftQ[0];$('craft').firstChild.textContent='Crafting '+RNAME(RBY[q.r]).toLowerCase()+(q.held?'':', '+q.n+' left');$('craft').lastChild.firstChild.style.width=(q.p||0)*100+'%'}
  $('jet').style.display=unlocked.has('@jet')&&pl.jet<.99?'':'none';$('jet').firstChild.style.height=Math.max(0,pl.jet)*100+'%';
  const wet=POCKETS.some(p=>p.open&&Math.hypot(pl.x-p.x,pl.z-p.z)<p.rx&&pl.y+1.6<p.oil+.05);$('wet').style.opacity=wet?.93:0;
  if((panelT+=dt)>.25&&panel){panelT=0;if(panel.kind==='mach'||panel.kind==='stats')renderPanel()}
  if((hT+=dt)<.1)return;hT=0;objective();
  const dep=surf(pl.x,pl.z)-pl.y,l=LAYERS[layerAt(pl.x,pl.y-.4,pl.z)];$('depth').innerHTML=dep>1?`<b>${dep.toFixed(0)} m</b> below ground, ${l.n.toLowerCase()}`:'';
  $('mw').innerHTML=anySupply||anyDemand?`<b class="${pnets.some(n=>n.trip)?'bad':''}">${Math.round(anyDemand)} / ${Math.round(anySupply)} MW</b> ${pnets.some(n=>n.trip)?'fuse blown':'power in use'}`:'';
  const P=$('prompt');let s='';const bite=pl.bite>0;$('cross').style.setProperty('--p',bite?pl.bite:0);$('cross').className=pl.tool==='dig'?'':placing?.ok||pl.tool==='remove'?'ok':'bad';
  if(mode==='play'){if(pl.tool==='dig'){const b=interactTarget();if(b&&!b.dv){const d=BUILD[b.type];s=b.type==='scaffold'?'W to climb, C to go down':`<kbd>E</kbd> ${b.type==='hub'?'Open base camp':esc(d.n)}${b.why?` <em class="${b.act?'g':''}">${esc(b.why)}</em>`:''}`}else if(pl.lay)s=esc(pl.lay);else{const h=aim(REACH);if(h?.kind==='ground'){const n=nodeAt(h.p.x,h.p.y,h.p.z);s=n?'Hold click to mine '+ITEMS[n.t].n.toLowerCase():LAYERS[layerAt(h.p.x-h.n.x*.3,h.p.y-h.n.y*.3,h.p.z-h.n.z*.3)].n}else if(h?.kind==='tree')s='Hold click to chop'}}
    else if(pl.tool==='remove'){if(aimHit?.kind==='bld'&&aimHit.t<14&&aimHit.b.type!=='hub')s='Remove '+BUILD[aimHit.b.type].n.toLowerCase()}
    else if(placing&&!placing.ok)s=esc(placing.why||'');else if(placing?.len)s=placing.len.toFixed(1)+' m, '+cost(placing.cost);else if(BUILD[pl.tool]?.link&&!start)s=pl.tool==='cable'?'Click the first machine or pole':'Click where it starts'}
  if(P.innerHTML!==s)P.innerHTML=s}

// ---- panels
