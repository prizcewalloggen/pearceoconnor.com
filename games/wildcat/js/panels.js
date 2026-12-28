// Panels: build menu, inventory, machines, base camp, pause.
function openPanel(kind,b){if(kind==='inv'&&panel?.kind!=='inv'){BN.sel=null;BN.back=[]}wipe=0;pauseView='main';PREF.binding=null;panelHtml='';photoEnd();panel={kind,b};mode='panel';mouseL=false;for(const k in keys)keys[k]=false;clearGhost();document.exitPointerLock?.();$('panel').className='on '+kind;panelHtml='';renderPanel();snd.ui();showPorts()}
function closePanel(){WON=null;holdStop();photoEnd();if(PREF.binding&&uiCtl()){ctl.capturing=null;PREF.binding=null}panel=null;$('panel').className='';mode='play';hoverB=null;lock();hud()}
const phead=(t,s,k)=>`<header>${k?img(k):''}<div><h1>${t}</h1>${s?`<p>${s}</p>`:''}</div><button data-act="close" class="x" aria-label="Close">Close <kbd>Esc</kbd></button></header>`;
function slotsHtml(b,o,which,title){const e=Object.entries(o).filter(([,v])=>v>.05);return`<section><h3>${title}</h3><div class="slots">${e.length?e.map(([k,v])=>`<button data-act="take" data-w="${which}" data-v="${k}" ${ITEMS[k].fluid?'disabled':''}>${img(k)}<b>${fmt(ITEMS[k].fluid?+v.toFixed(1):v)}${ITEMS[k].fluid?' m³':''}</b><span>${ITEMS[k].n}</span></button>`).join(''):'<p class="none">Empty</p>'}</div></section>`}
const BM={cat:'All',q:'',sel:null};
const buildCats=()=>[...new Set([...CATS,...Object.values(BUILD).filter(d=>!d.hidden&&d.cat).map(d=>d.cat)])];
const oneLength=d=>({[Object.keys(d.cost)[0]]:d.cost[Object.keys(d.cost)[0]]});
const mainOut=q=>q.out[q.id]!==undefined?q.id:Object.keys(q.out)[0];
const perMin=(o,t)=>Object.entries(o).map(([k,v])=>fmt(v*60/t)+' '+ITEMS[k].n.toLowerCase()).join(' + ');
const loadBtn=k=>`<button data-act="load" data-v="${k}" ${game.inv[k]?'':'disabled'}>Load ${ITEMS[k].n.toLowerCase()} (${game.inv[k]||0})</button>`;
// How much of the last minute each machine spent working.
const uiUptimes=new WeakMap();let upT=0;
hook('tick',dt=>{if((upT+=dt)<1)return;upT=0;for(const b of blds){if(BUILD[b.type].link)continue;let a=uiUptimes.get(b);if(!a)uiUptimes.set(b,a=[]);a.push(b.act?1:0);if(a.length>60)a.shift()}});
const uptime=b=>{const a=uiUptimes.get(b);return a&&a.length>4?a.reduce((x,y)=>x+y,0)/a.length:null};
// Why a machine is or is not working, and what to do about it.
function explain(b){const d=BUILD[b.type],w=b.why||'',S=(head,fix)=>({ok:false,head,fix});
  if(b.type==='storage'){const n=Object.values(b.store).reduce((a,c)=>a+c,0);return{ok:n<600,head:n<600?'Holding '+Math.floor(n)+' of 600':'Full',fix:n<600?'':'Take some out or add a belt from the output.'}}
  if(b.act)return{ok:true,head:w&&w!=='Working'?w:'Working',fix:''};
  let m;if(m=/^Waiting for (.+)/i.exec(w)){const fl=Object.keys(ITEMS).find(k=>ITEMS[k].fluid&&ITEMS[k].n.toLowerCase()===m[1].toLowerCase());return S('Stopped: no '+m[1],fl?'Run a pipe carrying '+m[1]+' to its pipe inlet.':'Belt some into its input, or load it by hand below.')}
  if(/output full/i.test(w))return S('Stopped: output is full',b.type==='pump'?'Connect a pipe from it to a tank or a generator.':'Add a belt or pipe from the output, or take it out below.');
  if(w==='Choose a recipe')return S('Stopped: nothing chosen','Pick a recipe below.');
  if(w==='Not connected to power')return S('Stopped: no power line','Run a power line to it from a generator or power pole.');
  if(w==='Fuse blown')return S('Stopped: fuse blown','Your machines want more than you make. Add a generator, then reset the fuse.');
  if(w==='No power')return S('Stopped: no power','The generators on this line have nothing to burn.');
  if(w==='Needs fuel')return S('Stopped: no fuel',b.type==='oilgen'?'Pipe crude oil or fuel into it.':'Load wood or coal below, or belt it in.');
  if(!d.mw&&!d.gen&&!w)return{ok:true,head:'Ready',fix:''};
  return S(w||'Idle','')}
// Inputs, machine and outputs with what goes through each a minute.
function flow(b){const d=BUILD[b.type],r=RBY[b.rec],up=uptime(b),ins=[],outs=[];
  const node=(k,label,sub,bad,pic)=>`<div class="fnode ${bad?'bad':''}">${pic||(k&&TH[k]?img(k):'<i class="blank"></i>')}<b>${label}</b><span>${sub}</span></div>`;
  if(r){for(const[k,v]of Object.entries(r.in))ins.push(node(k,ITEMS[k].n,fmt(v*60/r.t)+' a minute',(b.inp[k]||0)<v&&!b.run));for(const[k,v]of Object.entries(r.out))outs.push(node(k,ITEMS[k].n,fmt(v*60/r.t)+' a minute'))}
  else if(b.type==='miner'){const n=60*(unlocked.has('@drills')?1.5:1);ins.push(node(b.ore,'Outcrop',ITEMS[b.ore].n.toLowerCase()));outs.push(node(b.ore,ITEMS[b.ore].n,fmt(n)+' a minute'))}
  else if(b.type==='pump'){const n=(b.flow??POCKETS[b.pk].rate)*(unlocked.has('@wells')?1.5:1);ins.push(node('crude','Oil pool','below'));outs.push(node('crude','Crude oil',fmt(Math.round(n))+' m³ a minute'))}
  else if(d.gen){const k=b.type==='burner'?Object.keys(b.inp)[0]||b.ff:netAt(b,0)?.fl;ins.push(node(k,k?ITEMS[k].n:'Fuel',k?(b.type==='burner'?Math.floor(b.inp[k]||0)+' loaded':'from the pipe'):'none',!b.act));outs.push(node(null,'Power','up to '+d.gen+' MW',false,'<i class="bolt"></i>'))}
  else return'';
  const prog=r?(b.run?b.prog:0):d.gen?(b.em?clamp(b.e/b.em,0,1):0):b.act?(b.prog||0):0;
  const rate=b.st||up===null||!r&&b.type!=='miner'?'':`<p class="rate">Worked ${Math.round(up*100)}% of the last minute${r?`: about ${fmt(Math.round(Object.values(r.out)[0]*60/r.t*up*10)/10)} ${ITEMS[Object.keys(r.out)[0]].n.toLowerCase()} a minute`:''}.</p>`;
  return`<div class="flow ${b.act?'run':''}"><div class="fcol">${ins.join('')}</div><em class="arrow"></em><div class="fnode fm">${TH[b.type]?img(b.type):''}<b>${d.n}</b><div class="prog ${d.gen?'hot':''}"><i style="width:${clamp(prog,0,1)*100}%"></i></div></div><em class="arrow"></em><div class="fcol">${outs.join('')||node(null,'Nothing yet','pick a recipe')}</div></div>${rate}`}
// The right-hand side of the build menu, and the search filter.
function buildDetail(){const o=$('bdetail');if(!o)return;const k=BM.sel,d=BUILD[k];if(!d){o.innerHTML='';return}
  const open=unlocked.has(k),mile=MILES.find(m=>m.un.includes(k)),recs=RECIPES.filter(q=>q.m===k),cost=d.link?oneLength(d):d.cost;
  const made=recs.length?recs.map(q=>`<li>${img(mainOut(q))}<span><b>${RNAME(q)}</b>${perMin(q.out,q.t)} a minute from ${perMin(q.in,q.t)}</span></li>`).join(''):k==='miner'?'<li><span><b>Ore</b>60 a minute from an outcrop</span></li>':k==='pump'?'<li><span><b>Crude oil</b>60 to 240 m³ a minute from an open pool</span></li>':d.gen?`<li><span><b>Power</b>up to ${d.gen} MW</span></li>`:'';
  o.innerHTML=`<div class="bpic"><img alt="" src="${bigPic(k)}"></div><h2>${d.n}</h2><p>${d.desc}</p>
    <h3>Needs${d.link?' for each '+d.per+' m':''}</h3><ul class="bneed">${Object.entries(cost).map(([i,v])=>`<li class="${haveOf(i)<v?'no':''}"><button data-act="bench" data-v="${i}" aria-label="${ITEMS[i].n}, ${haveOf(i)} of ${v}. Show how to get it">${img(i)}<span>${ITEMS[i].n}${haveOf(i)<v?`<small>${handFor(i)?'make it':gathered(i)?'where to get it':'see what makes it'} →</small>`:''}</span><b>${haveOf(i)}/${v}</b></button></li>`).join('')}${d.mw?`<li><i class="bolt"></i><span>Power while working</span><b>${d.mw} MW</b></li>`:''}</ul>
    ${made?`<h3>Makes</h3><ul class="bmake">${made}</ul>`:''}${open?`<button data-act="pick" data-v="${k}" class="go">Build this</button>`:`<p class="st">Unlock it with "${mile?mile.n:'a later project'}" at base camp.</p>`}`}
function buildFilter(){const q=BM.q.trim().toLowerCase();let first=null,any=false,selOn=false;
  for(const s of document.querySelectorAll('.blist section')){let n=0;for(const c of s.querySelectorAll('.card')){const k=c.dataset.k,d=BUILD[k],text=[d.n,d.desc,d.cat,...RECIPES.filter(r=>r.m===k).flatMap(r=>Object.keys(r.out).map(i=>ITEMS[i].n)),...Object.keys(d.cost).map(i=>ITEMS[i].n)].join(' ').toLowerCase();
      const on=(BM.cat==='All'||BM.cat===d.cat)&&q.split(/\s+/).every(w=>text.includes(w));c.hidden=!on;if(on){n++;any=true;first??=k;if(c.classList.contains('hint'))first=k;if(k===BM.sel)selOn=true}}s.hidden=!n}
  $('bnone').hidden=any;if(!selOn)BM.sel=globalThis.guide?.view?.pick&&first?guide.view.pick:first;if(BM.sel&&document.querySelector(`.card[data-k="${BM.sel}"]`)?.hidden)BM.sel=first;buildDetail()}
const peek=k=>{if(BUILD[k]&&BM.sel!==k){BM.sel=k;buildDetail()}};
// A large picture of a building, rendered from its real model the first time it is asked for.
const BIG={};
function bigPic(k){if(BIG[k])return BIG[k];const d=BUILD[k];if(d.link)return TH[k];
  try{const M=model(k),s=new THREE.Scene(),c=new THREE.OrthographicCamera(-1,1,1,-1,.1,200),l=new THREE.DirectionalLight('#fff',3);l.position.set(3,6,4);s.add(l,new THREE.HemisphereLight('#fff','#987',1.6));s.environment=scene.environment;
    const g=new THREE.Group();g.add(new THREE.Mesh(M.geo,M.mat||metal));for(const p of M.parts||[]){const m=new THREE.Mesh(p.geo,p.mat||metal);m.position.set(...p.pos);g.add(m)}s.add(g);
    const box=new THREE.Box3().setFromObject(g);box.min.y=Math.max(box.min.y,-.3);const R=box.getBoundingSphere(new THREE.Sphere());c.left=c.bottom=-R.radius*.82;c.right=c.top=R.radius*.82;c.position.copy(R.center).add(new THREE.Vector3(5,4.2,7).normalize().multiplyScalar(60));c.lookAt(R.center);c.updateProjectionMatrix();
    const old=renderer.getRenderTarget(),col=new THREE.Color(),a=renderer.getClearAlpha();renderer.getClearColor(col);renderer.setRenderTarget(null);renderer.setPixelRatio(1);renderer.setSize(320,320,false);renderer.setClearColor(0,0);renderer.render(s,c);BIG[k]=cvs.toDataURL();
    renderer.setClearColor(col,a);renderer.setRenderTarget(old);resize()}catch(e){console.warn('picture',k,e);return TH[k]}return BIG[k]}
// Changes only what differs, so focus, hover, scroll and animations survive a refresh.
function morph(a,b){if(a.nodeType!==b.nodeType||a.nodeName!==b.nodeName){a.replaceWith(b.cloneNode(true));return}
  if(a.nodeType===3){if(a.data!==b.data)a.data=b.data;return}
  for(const{name}of[...a.attributes])if(!b.hasAttribute(name))a.removeAttribute(name);for(const{name,value}of b.attributes)if(a.getAttribute(name)!==value)a.setAttribute(name,value);
  const A=[...a.childNodes],B=[...b.childNodes];B.forEach((n,i)=>A[i]?morph(A[i],n):a.append(n.cloneNode(true)));for(let i=B.length;i<A.length;i++)A[i].remove()}
// Settings that belong to the screen itself, kept in this browser.
let pauseView='main';
const PREF={big:false,binding:null};
const PREF_KEY='wildcat-ui';
try{const o=JSON.parse(localStorage.getItem(PREF_KEY));if(o){PREF.big=!!o.big;PREF.ev=clamp(+o.ev||0,-1,1);if(typeof o.vol==='number')vol=clamp(o.vol,0,1)}}catch(e){}
const prefSave=()=>{try{localStorage.setItem(PREF_KEY,JSON.stringify({big:PREF.big,vol,ev:PREF.ev||0}))}catch(e){}};
document.body.classList.toggle('big',PREF.big);
const slider=(id,label,min,max,step,v,show)=>`<label for="${id}">${label}<output>${show}</output></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${v}">`;
const check=(id,label,on)=>`<label class="tick"><input id="${id}" type="checkbox" ${on?'checked':''}> ${label}</label>`;
function settingsHTML(){const c=uiCtl()||{},m=(typeof music==='object'?music:null),g=typeof gfx==='object'?gfx:null,pc=v=>Math.round(v*100)+'%';
  return phead('Settings','Changes apply at once and are kept in this browser.')+`<div class="row"><button data-act="view" data-v="main">Back to pause menu</button></div><div class="two"><section><h3>Looking</h3>
  ${slider('sens','Look speed',.3,2.5,.1,sens,pc(sens))}${c.fov?slider('set-fov','Field of view',60,100,1,c.fov,Math.round(c.fov)+'°'):''}${c.padSens?slider('set-pad','Gamepad look speed',.3,2.5,.1,c.padSens,pc(c.padSens)):''}${'invertY' in c?check('set-invert','Invert up and down',c.invertY):''}
  <h3>Sound</h3>${slider('vol','Sound volume',0,1,.05,vol,pc(vol))}${m?slider('musvol','Music volume',0,1,.05,m.level,pc(m.level)):''}
  <h3>Picture</h3>${g?`<p>Quality</p><div class="chips">${['auto','low','medium','high','ultra'].map(q=>`<button data-act="gfx" data-v="${q}" aria-pressed="${g.mode===q}">${q[0].toUpperCase()+q.slice(1)}</button>`).join('')}</div>${g.level!=='low'?slider('set-ev','Brightness',-1,1,.1,g.ev,(g.ev>0?'+':'')+(+g.ev).toFixed(1)):''}<p class="none">Ultra is for pictures and fast computers. It is not remembered.</p>`:''}${'shake' in c?slider('set-shake','Screen shake',0,1,.1,c.shake,pc(c.shake)):''}${'reduceMotion' in c?check('set-motion','Reduce motion',c.reduceMotion):''}${check('set-big','Larger text',PREF.big)}
  <h3>Help</h3>${check('set-tips','Show the first-hour lessons',!!globalThis.guide?.on)}</section>
  <section><h3>Keys</h3><p class="none">Click one, then press the new key. Esc keeps the old one.</p>${c.list?`<div class="binds">${c.list().map(a=>`<span>${a.label}</span><button data-act="bind" data-v="${a.id}" class="${PREF.binding===a.id?'on':''}">${PREF.binding===a.id?'Press a key':a.key}</button>`).join('')}</div><div class="row"><button data-act="unbind">Put all back to normal</button></div>`:keyList()}</section></div>`}
// Photo mode: time stands still, the screen is cleared and the camera flies free.
let photo=null;
const APERTURES=[['off',0],['f/8',.02],['f/4',.045],['f/2.8',.07],['f/1.4',.14]],SAMPLES=48;
const clock=t=>{const m=Math.round(t*1440)%1440;return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const toFocus=v=>Math.pow(80,v),fromFocus=d=>Math.log(d)/Math.log(80),hasGfx=()=>typeof gfx==='object';
function photoStart(){if(mode==='play')openPanel('pause');else{pauseView='main'}if(panel?.kind!=='pause'){closePanel();openPanel('pause')}
  photo={x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw:pl.yaw,pitch:pl.pitch,fov:camera.fov,was:camera.fov,keys:{},bar:true,
    time:game.time,t:game.time,ev:hasGfx()?gfx.ev:0,gfxMode:hasGfx()?gfx.mode:null,ap:0,focus:8,n:0,sig:'',hide:[]};for(const o of[typeof tool==='object'&&tool,typeof hands==='object'&&hands.G])if(o)photo.hide.push([o,o.visible]);document.body.classList.add('photo');photoBar(true)}
// everything photo mode changed goes back: time of day, exposure, quality, lens
function photoEnd(){if(!photo)return;const P=photo;photo=null;for(const[o,v]of P.hide)o.visible=v;camera.fov=P.was;camera.updateProjectionMatrix();game.time=P.time;lightTick(0);if(hasGfx()){gfx.ev=P.ev;if(gfx.mode!==P.gfxMode)gfxSet(P.gfxMode)}
  document.body.classList.remove('photo');$('photobar').hidden=true;const o=$('photodof');if(o)o.hidden=true}
function photoBar(fresh){const P=photo;let e=$('photobar');if(!e){e=document.createElement('div');e.id='photobar';document.body.append(e);
    e.addEventListener('input',ev=>{const q=photo,i=ev.target.id,v=+ev.target.value;if(!q)return;if(i==='pf')q.focus=toFocus(v);else if(i==='pa')q.ap=v;else if(i==='pe')gfx.ev=v;else if(i==='pt')q.t=v;else if(i==='pu')gfxSet(ev.target.checked?'ultra':q.gfxMode==='ultra'?'high':q.gfxMode);photoRead()});
    e.addEventListener('click',ev=>{if(ev.target.id==='psave')photoShot();else if(ev.target.id==='phide'){photo.bar=false;photoBar()}})}
  e.hidden=!P.bar;if(!fresh)return;const s=(id,label,min,max,step,v)=>`<label for="${id}">${label}<output></output><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${v}"></label>`,post=hasGfx()&&gfx.level!=='low';
  e.innerHTML=`<div class="prow">${s('pa','Aperture',0,APERTURES.length-1,1,P.ap)}${s('pf','Focus',0,1,.005,fromFocus(P.focus))}${post?s('pe','Exposure',-2,2,.1,gfx.ev):''}${s('pt','Time of day',0,.999,.001,P.t)}</div>
    <div class="prow">${hasGfx()?`<label class="tick"><input id="pu" type="checkbox" ${gfx.mode==='ultra'?'checked':''}> Ultra quality</label>`:''}<button id="psave" class="go">Save picture</button><button id="phide">Hide</button></div>
    <small>Drag to look · click to focus · <kbd>W A S D</kbd> fly, <kbd>Q</kbd><kbd>E</kbd> down and up · wheel zooms · <kbd>Enter</kbd> saves · <kbd>H</kbd> hides · <kbd>Esc</kbd> leaves</small>`;photoRead()}
function photoRead(){const P=photo,set=(id,v,show)=>{const i=$(id);if(!i)return;if(document.activeElement!==i)i.value=v;i.parentNode.querySelector('output').textContent=show};if(!P)return;
  set('pa',P.ap,APERTURES[P.ap][0]);set('pf',fromFocus(P.focus),(P.focus<10?P.focus.toFixed(1):Math.round(P.focus))+' m');if(hasGfx())set('pe',gfx.ev,(gfx.ev>0?'+':'')+(+gfx.ev).toFixed(1));set('pt',P.t,clock(P.t))}
// a real lens, built up over frames: each one looks through a different point of the aperture, all aimed at the focus plane
function photoLens(){const P=photo,R=APERTURES[P.ap][1];const sig=[P.x,P.y,P.z,P.yaw,P.pitch,camera.fov,P.ap,P.focus,P.t,hasGfx()?gfx.ev+gfx.level:'',cvs.width,cvs.height].join();
  if(sig!==P.sig){P.sig=sig;P.n=0}if(!R||P.n>=SAMPLES)return;const a=P.n*2.39996,r=R*Math.sqrt((P.n*.618+.5)%1),ox=Math.cos(a)*r,oy=Math.sin(a)*r;
  camera.translateX(ox);camera.translateY(oy);camera.updateProjectionMatrix();const m=camera.projectionMatrix.elements;m[8]=-ox*m[0]/P.focus;m[9]=-oy*m[5]/P.focus;camera.updateMatrixWorld()}
function photoDevelop(){const P=photo;let o=$('photodof');if(!P||!APERTURES[P.ap][1]){if(o)o.hidden=true;return}
  if(!o){o=document.createElement('canvas');o.id='photodof';o.setAttribute('aria-hidden','true');cvs.after(o)}
  if(o.width!==cvs.width||o.height!==cvs.height){o.width=cvs.width;o.height=cvs.height;P.n=0}if(P.n>=SAMPLES)return;
  const x=o.getContext('2d');x.globalAlpha=1/(P.n+1);x.drawImage(cvs,0,0);P.n++;o.hidden=false}
function photoFocus(px,py){const ray=new THREE.Raycaster(),b=cvs.getBoundingClientRect();camera.updateProjectionMatrix();camera.updateMatrixWorld();ray.setFromCamera(new THREE.Vector2((px-b.left)/b.width*2-1,1-(py-b.top)/b.height*2),camera);ray.far=80;
  const seen=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true},hit=ray.intersectObjects(scene.children,true).find(h=>h.distance>.4&&h.object.isMesh&&seen(h.object));
  photo.focus=clamp(hit?hit.distance*-ray.ray.direction.clone().negate().dot(camera.getWorldDirection(new THREE.Vector3())):80,1,80);if(!photo.ap)photo.ap=2;photoRead()}
function photoShot(){const o=$('photodof');let from=cvs;if(APERTURES[photo?.ap||0][1]&&o&&photo.n)from=o;else drawFrame();const a=document.createElement('a');a.href=from.toDataURL('image/png');a.download='wildcat-'+Date.now()+'.png';a.click()}
hook('boot',()=>{const draw=drawFrame;drawFrame=()=>{draw();if(photo)photoDevelop()};if(hasGfx()&&PREF.ev)gfx.ev=PREF.ev});
// a save made while posing keeps the real time of day
hook('save',()=>{if(photo)game.time=photo.time});
{let down=null;document.addEventListener('pointerdown',e=>{down=photo&&e.target===cvs?[e.clientX,e.clientY]:null});
  document.addEventListener('pointerup',e=>{if(photo&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5)photoFocus(e.clientX,e.clientY);down=null})}
hook('late',dt=>{if(!photo)return;const P=photo,k=P.keys,sp=(k.ShiftLeft?24:8)*Math.min(dt,.1),f=(k.KeyW?1:0)-(k.KeyS?1:0),r=(k.KeyD?1:0)-(k.KeyA?1:0),cp=Math.cos(P.pitch);
  P.x=clamp(P.x+(-Math.sin(P.yaw)*cp*f+Math.cos(P.yaw)*r)*sp,0,NX);P.z=clamp(P.z+(-Math.cos(P.yaw)*cp*f-Math.sin(P.yaw)*r)*sp,0,NZ);P.y=clamp(P.y+(Math.sin(P.pitch)*f+(k.KeyE?1:0)-(k.KeyQ?1:0))*sp,0,NY+30);
  const t=(k.Period?1:0)-(k.Comma?1:0);if(t){P.t=(P.t+t*dt*.08+1)%1;photoRead()}const relight=game.time!==P.t;game.time=P.t;
  camera.position.set(P.x,P.y,P.z);camera.rotation.set(P.pitch,P.yaw,0);if(camera.fov!==P.fov){camera.fov=P.fov;camera.updateProjectionMatrix()}camera.updateMatrixWorld();for(const[o]of P.hide)o.visible=false;if(relight)lightTick(0);photoLens()});
document.addEventListener('keydown',e=>{if(uiCtl()?.capturing)return;
  if(!photo){if(e.code==='KeyP'&&!e.repeat&&(mode==='play'||panel?.kind==='pause')){e.stopImmediatePropagation();photoStart()}return}
  e.preventDefault();e.stopImmediatePropagation();photo.keys[e.code]=true;if(e.repeat)return;
  if(e.code==='Escape'||e.code==='KeyP')closePanel();else if(e.code==='KeyH'){photo.bar=!photo.bar;photoBar()}else if(e.code==='Enter')photoShot()},true);
document.addEventListener('keyup',e=>{if(photo)photo.keys[e.code]=false});
document.addEventListener('pointermove',e=>{if(photo&&e.buttons&&e.target===cvs){photo.yaw-=e.movementX*.003*sens;photo.pitch=clamp(photo.pitch-e.movementY*.003*sens,-1.55,1.55)}});
document.addEventListener('wheel',e=>{if(photo)photo.fov=clamp(photo.fov+Math.sign(e.deltaY)*3,20,100)},{passive:true});
document.addEventListener('change',e=>{const i=e.target.id,on=e.target.checked;if(i==='set-invert')ctl.set('invertY',on);else if(i==='set-motion')ctl.set('reduceMotion',on);else if(i==='set-big'){PREF.big=on;document.body.classList.toggle('big',on);prefSave()}else if(i==='set-tips'){guide.on=on;guide.think();guide.draw()}else return;renderPanel()});
const PH={
  build(){return phead('Build','Point at one to see what it needs. Click to pick it; press 2 to 0 to keep it on your hotbar.')
    +`<div class="btools"><input id="bq" type="search" placeholder="Search: try wire, power, oil" autocomplete="off" aria-label="Search buildings"><div class="chips">${['All',...buildCats()].map(c=>`<button data-act="cat" data-v="${c}" aria-pressed="${BM.cat===c}">${c}</button>`).join('')}</div></div>
    <div class="bwrap"><div class="blist">${buildCats().map(c=>`<section data-cat="${c}"><h3>${c}</h3><div class="grid">${Object.entries(BUILD).filter(([,d])=>d.cat===c&&!d.hidden).map(([k,d])=>{const open=unlocked.has(k),can=open&&has(d.link?oneLength(d):d.cost);
      return`<button data-act="${open?'pick':'peek'}" data-v="${k}" data-k="${k}" class="card ${open?'':'lock'} ${can?'can':''} ${globalThis.guide?.on&&guide.view?.pick===k?'hint':''}">${img(k)}<b>${d.n}</b>${open?`<span class="cost">${Object.entries(d.link?oneLength(d):d.cost).map(([i,v])=>`<em class="${haveOf(i)<v?'no':''}">${img(i)}${v}</em>`).join('')}</span>`:'<span>Locked</span>'}</button>`}).join('')}</div></section>`).join('')}<p class="none" id="bnone" hidden>Nothing matches. Try another word.</p></div><aside id="bdetail" aria-live="polite"></aside></div>`},
  inv(){return benchHTML()},
  hub(){return phead('Base camp','Deliver parts to unlock equipment. Refunds are full, so rebuild freely.')+wonHTML()+`<div class="miles">${MILES.map((m,i)=>{const st=i<game.mile?'done':i===game.mile?'now':'later';return`<section class="${st}"><h3>${m.n}<em>${st==='done'?'Unlocked':st==='now'?'In progress':'Tier '+m.tier}</em></h3><div class="un">${m.un.map(u=>EXTRA[u]?`<span class="ex">${EXTRA[u]}</span>`:`<span>${img(u)}${BUILD[u].n}</span>`).join('')}</div>${st==='now'?Object.entries(m.cost).map(([k,v])=>{const p=game.paid[k]||0;return`<div class="need">${img(k)}<span>${ITEMS[k].n}<small> ${game.inv[k]||0} carried</small></span><b>${p}/${v}</b><u><i style="width:${p/v*100}%"></i></u></div>`}).join('')+`<button data-act="deliver" class="go" ${Object.keys(m.cost).some(k=>game.inv[k]&&(game.paid[k]||0)<m.cost[k])?'':'disabled'}>Deliver parts</button>`:st==='later'?`<div class="cl">${cost(m.cost,false)}</div>`:''}</section>`}).join('')}</div>`},
  mach(){const b=panel.b;if(!byId.has(b.id)){setTimeout(closePanel);return''}const d=BUILD[b.type],r=RBY[b.rec],w=explain(b),recs=RECIPES.filter(q=>q.m===b.type&&(q.id!=='charge'||unlocked.has('@charge')));
    let h=phead(d.n,d.desc,TH[b.type]?b.type:null)+`<div class="state ${w.ok?'ok':'stop'}" role="status"><b>${w.head}</b><span>${w.fix}</span></div>`+flow(b);
    if(recs.length){h+=`<section><h3>Recipe</h3><div class="recs">${recs.map(q=>`<button data-act="rec" data-v="${q.id}" class="${b.rec===q.id?'on':''}">${img(mainOut(q))}<b>${RNAME(q)}</b><span>${perMin(q.in,q.t)} a minute</span><span>makes ${perMin(q.out,q.t)}</span></button>`).join('')}</div></section>`;
      if(r)h+=`<div class="two">${slotsHtml(b,b.inp,'inp','In the machine')}${slotsHtml(b,b.out,'out','Ready to take')}</div><div class="row">${Object.keys(r.in).filter(k=>!ITEMS[k].fluid).map(k=>loadBtn(k)).join('')}</div>`}
    if(b.type==='burner')h+=slotsHtml(b,b.inp,'inp','Fuel')+`<div class="row">${Object.keys(ITEMS).filter(k=>ITEMS[k].burn&&!ITEMS[k].fluid).filter(k=>game.inv[k]||['wood','coal'].includes(k)).map(k=>loadBtn(k)).join('')}</div>`;
    if(b.type==='oilgen'){const n=netAt(b,0);h+=`<p>${n?`Pipe holds ${n.vol.toFixed(0)} of ${n.cap.toFixed(0)} m³ ${n.fl?ITEMS[n.fl].n.toLowerCase():''}.`:'Connect a pipe carrying crude oil or fuel.'}</p>`}
    if(b.type==='miner'||b.type==='pump')h+=slotsHtml(b,b.out,'out','Ready to take');
    if(b.type==='storage')h+=slotsHtml(b,b.store,'store','Stored')+`<div class="row"><button data-act="takeall">Take everything</button>${Object.keys(game.inv).map(k=>`<button data-act="stash" data-v="${k}">Store ${ITEMS[k].n.toLowerCase()} (${game.inv[k]})</button>`).join('')}</div>`;
    if(b.type==='terminal'){const s=SHIPS[game.ship];h+=s?`<section><h3>Cargo ${game.ship+1} of ${SHIPS.length}</h3>${Object.entries(s).map(([k,v])=>{const q=game.shipPaid[k]||0;return`<div class="need">${img(k)}<span>${ITEMS[k].n}</span><b>${Math.floor(q)}/${v}</b><u><i style="width:${q/v*100}%"></i></u></div>`}).join('')}</section><p>Two belts bring in parts. The pipe takes fuel.</p>`:'<p>Every cargo has flown.</p>'}
    if(b.fn){const n=b.fn;h+=`<p>${n.fl?`${n.vol.toFixed(0)} of ${n.cap.toFixed(0)} m³ ${ITEMS[n.fl].n.toLowerCase()} in this network.`:'This network is empty.'}</p><div class="row"><button data-act="flush" ${n.fl?'':'disabled'}>Flush the network</button></div>`}
    if(b.pn){const n=b.pn;h+=`<section class="pw"><h3>Power</h3><div class="meter ${n.trip||n.dem>n.cap?'over':''}"><i style="width:${n.cap?clamp(n.dem/n.cap,0,1)*100:0}%"></i></div><p>${n.trip?'<b class="bad">Fuse blown.</b> ':''}${Math.round(n.dem)} MW needed of ${Math.round(n.cap)} MW made${d.mw?`. This machine uses ${d.mw} MW`:d.gen?`. This generator makes up to ${d.gen} MW`:''}.</p>${n.trip?'<button data-act="fuse" class="go">Reset fuse</button>':''}</section>`}
    else if(d.pw&&(d.mw||d.gen))h+='<p>Not wired up. Use a power line to connect it.</p>';return h},
  pause(){if(pauseView==='settings')return settingsHTML();return phead('Paused')+`<div class="two"><section><div class="row col"><button data-act="close" class="go">Resume</button><button data-act="view" data-v="settings">Settings and controls</button><button data-act="open" data-v="map">Map <kbd>M</kbd></button><button data-act="open" data-v="stats">Statistics <kbd>K</kbd></button><button data-act="photo">Photo mode <kbd>P</kbd></button><button data-act="save">Save now</button><button data-act="home">Return to base camp</button><button data-act="new">${wipe?'Click again to erase this world':'Start a new world'}</button></div></section><section><h3>Controls</h3>${keyList()}</section></div>`},
  end(){const m=game.played/60|0;return phead('Sky route open','All three cargoes have flown.')+`<p>You turned a patch of stained dirt into a working oil field in ${m} minutes.</p><div class="slots">${['crude','fuel','plastic','rubber','controller'].map(k=>`<div>${img(k)}<b>${Math.round(game.made[k]||0)}</b><span>${ITEMS[k].n} made</span></div>`).join('')}</div><div class="row"><button data-act="close" class="go">Keep building</button></div>`},
};
// Handing in the last part is a moment: what you just got, in pictures, and how to use it in one line.
let WON=null;
const HOW={'@auger':'Just dig. It is faster, and cuts shale and basalt.','@charge':'Press G to throw one.','@jet':'Hold Space in the air.','@fast':'Your belts already run faster.'};
function wonHTML(){if(!WON)return'';return`<section class="won" role="status"><h2>${WON.n}: done</h2><div>${WON.un.map((u,i)=>{const d=BUILD[u];return`<article style="animation-delay:${.12+i*.1}s">${d?`<img alt="" src="${bigPic(u)}">`:'<i class="bolt"></i>'}<h3>${d?d.n:EXTRA[u].split(':')[0]}</h3><p>${d?d.desc.split(/(?<=\.) /)[0]:HOW[u]||''}</p>${d?`<button data-act="benchb" data-v="${u}">Build it</button>`:''}</article>`}).join('')}</div></section>`}
// ---- The craft bench: every item as a picture, what it takes, where it goes. Hold to make; one click to what is missing.
const BN={sel:null,back:[]};
const recipeOpen=r=>(!r.alt||unlocked.has(r.alt))&&(r.id!=='charge'||unlocked.has('@charge'));
const makers=k=>RECIPES.filter(r=>r.out[k]&&recipeOpen(r)).sort((a,b)=>(b.hand||0)-(a.hand||0)||(mainOut(b)===k)-(mainOut(a)===k));
const handFor=k=>RECIPES.find(r=>r.hand&&r.out[k]&&recipeOpen(r));
const gathered=k=>!RECIPES.some(r=>r.out[k]);
const canMake=r=>r?Math.max(0,Math.min(...Object.entries(r.in).map(([k,v])=>Math.floor((game.inv[k]||0)/v)))):0;
const haveOf=k=>Math.floor(game.inv[k]||0);
// Only what is within reach is on the shelf; anything else is found by following the chain to it.
function shelf(){const need=cur()?.cost||{};const seen=k=>haveOf(k)||need[k]||handFor(k)||(gathered(k)&&!ITEMS[k].fluid)||makers(k).some(r=>unlocked.has(r.m));
  const ids=Object.keys(ITEMS).filter(seen);return[['Make by hand',ids.filter(handFor)],['Made in machines',ids.filter(k=>!handFor(k)&&!gathered(k))],['Gathered',ids.filter(gathered)]].filter(g=>g[1].length)}
function benchPick(){const want=globalThis.guide?.on&&guide.view?.craft;if(want&&RBY[want])return mainOut(RBY[want]);const hand=shelf()[0]?.[1]||[];return hand.find(k=>canMake(handFor(k)))||hand[0]||Object.keys(ITEMS)[0]}
// Where a gathered thing is, and how far.
function spotFor(k){const list=k==='wood'?trees.filter(t=>!t.gone):NODES.filter(n=>n.t===k);return list.reduce((a,b)=>!a||Math.hypot(b.x-pl.x,b.z-pl.z)<Math.hypot(a.x-pl.x,a.z-pl.z)?b:a,null)}
const chip=(k,n,sel=BN.sel)=>{const have=haveOf(k),short=n&&!ITEMS[k].fluid&&have<n;return`<button class="ing ${short?'short':''}" data-act="bench" data-v="${k}" aria-label="${ITEMS[k].n}${n?', '+(ITEMS[k].fluid?n+' cubic metres':have+' of '+n):''}">${img(k)}<b>${n?(ITEMS[k].fluid?n+' m³':'×'+n):''}</b><span>${ITEMS[k].n}</span>${n&&!ITEMS[k].fluid?`<small>you have ${have}</small>`:''}</button>`};
const bchip=k=>`<button class="ing" data-act="benchb" data-v="${k}">${img(k)}<b></b><span>${BUILD[k].n}</span></button>`;
// The one thing to do next about an item that is short.
function sourceHTML(k){if(gathered(k)){const at=!ITEMS[k].fluid&&spotFor(k);if(at)return`<p class="src">${k==='wood'?'Chop a tree':'Mine the outcrop'}, ${Math.round(Math.hypot(at.x-pl.x,at.z-pl.z))} m away.</p><button data-act="flag" data-v="${k}">Put a flag on it</button>`;
    return`<p class="src">${ITEMS[k].fluid?'Comes up from the ground.':'Dig for it.'}</p>`}
  const r=makers(k)[0];if(!r)return'';if(r.hand)return'';const d=BUILD[r.m],have=blds.some(b=>b.type===r.m);
  return`<p class="src">${have?'Your '+d.n.toLowerCase()+' makes it. Press E on it.':unlocked.has(r.m)?'A '+d.n.toLowerCase()+' makes it.':'A '+d.n.toLowerCase()+' makes it. Not unlocked yet.'}</p>${have||!unlocked.has(r.m)?'':`<button data-act="benchb" data-v="${r.m}">Build a ${d.n.toLowerCase()}</button>`}`}
function benchHTML(){if(!ITEMS[BN.sel])BN.sel=benchPick();const k=BN.sel,it=ITEMS[k],r=makers(k)[0],hand=handFor(k),n=canMake(hand),use=hand||r;
  const tile=i=>{const h=handFor(i),m=canMake(h),have=haveOf(i),hint=globalThis.guide?.on&&h&&guide.view?.craft===h.id;return`<button class="tile ${i===k?'on':''} ${h&&!m?'cant':''} ${hint?'hint':''}" data-act="bench" data-v="${i}">${img(i)}<b>${it&&ITEMS[i].n}</b>${have?`<em>${have}</em>`:''}${h&&m?`<i aria-label="can make ${m*h.out[i]}">+${m*h.out[i]}</i>`:''}</button>`};
  const into=[...new Set(RECIPES.filter(q=>q.in[k]&&recipeOpen(q)).map(mainOut))],builds=Object.keys(BUILD).filter(b=>BUILD[b].cost[k]&&!BUILD[b].hidden);
  const short=use?Object.entries(use.in).find(([i,v])=>!ITEMS[i].fluid&&haveOf(i)<v)?.[0]:gathered(k)?k:null;
  return phead('Craft','Hold the button to make. Click any picture to see how.')+`<div class="bench"><div class="shelf">${shelf().map(([t,ids])=>`<section><h3>${t}</h3><div class="tiles">${ids.map(tile).join('')}</div></section>`).join('')}</div>
  <aside class="work">${BN.back.length?`<button class="backb" data-act="benchback">← ${ITEMS[BN.back.at(-1)].n}</button>`:''}<div class="hero">${img(k)}<div><h2>${it.n}</h2><p>You have <b>${haveOf(k)}</b>${r&&r.out[k]>1?` · makes ${r.out[k]} at a time`:''}</p></div></div>
    ${use?`<div class="ings">${Object.entries(use.in).map(([i,v])=>chip(i,v)).join('<em>+</em>')}</div>`:''}
    ${hand?`<button id="hold" class="go" data-hold="${hand.id}" aria-disabled="${n<1}"><u></u><span>${n?'Hold to craft':'Not enough '+ITEMS[short]?.n.toLowerCase()}</span></button>
      <div class="row"><button data-act="craft" data-v="${hand.id}" data-n="5" ${n<1?'disabled':''}>Queue 5</button><button data-act="craft" data-v="${hand.id}" data-n="999" ${n<1?'disabled':''}>Queue all (${n})</button></div>`:''}
    ${short&&(!hand||short!==k)?`<div class="fix">${handFor(short)?`<button class="go" data-act="bench" data-v="${short}">Make ${ITEMS[short].n.toLowerCase()} first</button>`:sourceHTML(short)}</div>`:!hand&&!gathered(k)?`<div class="fix">${sourceHTML(k)}</div>`:''}
    ${into.length||builds.length?`<h3>Goes into</h3><div class="ings uses">${into.map(i=>chip(i)).join('')}${builds.map(bchip).join('')}</div>`:''}</aside></div>`}
function benchGo(k){if(k===BN.sel||!ITEMS[k])return;if(BN.sel)BN.back.push(BN.sel);if(BN.back.length>8)BN.back.shift();BN.sel=k;renderPanel()}
// Holding: one after another, a little quicker each time, until you let go. A quick tap still makes one.
let holding=null;
function holdStart(id){const r=RBY[id];if(holding||!r||!canMake(r))return;const q={r:id,n:1,held:true,made:0};craftQ.unshift(q);holding={q,at:performance.now()};$('hold')?.classList.add('down');snd.ui()}
function holdStop(){if(!holding)return;const{q,at}=holding;holding=null;$('hold')?.classList.remove('down');q.held=false;
  if(!craftQ.includes(q))return;if(!q.made&&performance.now()-at<220){q.n=1;return}
  if(q.go){const r=RBY[q.r];for(const k in r.in)give(k,r.in[k])}craftQ.splice(craftQ.indexOf(q),1);if(panel?.kind==='inv')renderPanel();hud()}
// Each thing made jumps out of the bench.
function benchPop(r){if(panel?.kind!=='inv')return;const k=mainOut(r),to=document.querySelector('.work .hero img');if(!to||BN.sel!==k)return;
  to.animate([{transform:'scale(1)'},{transform:'scale(.82) rotate(-6deg)'},{transform:'scale(1.18) rotate(3deg)'},{transform:'scale(1)'}],{duration:260,easing:'ease-out'});
  const b=to.getBoundingClientRect(),e=document.createElement('em');e.className='pop';e.textContent='+'+r.out[k];e.style.left=b.right-18+'px';e.style.top=b.top+'px';document.body.append(e);
  e.animate([{transform:'translateY(8px) scale(.7)',opacity:0},{transform:'translateY(-10px) scale(1.15)',opacity:1,offset:.3},{transform:'translateY(-46px) scale(1)',opacity:0}],{duration:700,easing:'ease-out'}).onfinish=()=>e.remove()}
document.addEventListener('pointerdown',e=>{const t=e.target.closest?.('[data-hold]');if(t&&!e.button){e.preventDefault();holdStart(t.dataset.hold)}});
for(const n of['pointerup','pointercancel'])document.addEventListener(n,holdStop);addEventListener('blur',holdStop);
document.addEventListener('keydown',e=>{const t=e.target;if(t?.id==='hold'&&(e.code==='Space'||e.code==='Enter')){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)holdStart(t.dataset.hold)}},true);
document.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter')holdStop()});
hook('late',()=>{if(panel?.kind!=='inv')return;const q=craftQ[0];$('panelin').style.setProperty('--craft',q?.go&&mainOut(RBY[q.r])===BN.sel?q.p:0)});
// The control settings, once input.js has loaded.
function uiCtl(){return typeof ctl==='object'?ctl:null}
// The controls as they are bound now.
function keyList(){const c=uiCtl(),k=id=>c?c.list().find(a=>a.id===id)?.key:null,n=(id,d)=>k(id)||d;
  return'<dl>'+[[['forward','left','back','right'].map((id,i)=>n(id,'WASD'[i])).join(' '),'Move, '+n('sprint','Shift')+' to run'],[n('jump','Space'),'Jump, climb, jetpack'],['Hold click','Dig, mine, chop'],[n('build','Q'),'Build menu'],[n('inventory','Tab'),'Inventory and crafting'],[n('use','E'),'Use a machine'],[n('scan','V'),'Scan. '+n('target','T')+' changes the target'],[n('rotate','R'),'Rotate a building'],[n('dismantle','F'),'Dismantle'],[n('crouch','C'),'Crouch, climb down'],[n('lamp','L'),'Headlamp'],[n('charge','G'),'Throw a charge'],['Z','Grapple'],['N','Buggy camera'],['1 to 0','Hotbar. 1 is the digger'],['Drag','Build a row. Alt: no snapping'],['Ctrl Z','Undo'],['Y','Copy a machine, or middle click'],['B','Blueprints'],['[ ]','Machine speed or lift height. - lift down'],['M','Map'],['K','Statistics'],['J','Orders'],['P','Photo mode'],['H','Hide the lessons'],['Esc','Pause']].map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')+'</dl>'}
let KEYS=keyList();hook('boot',()=>{KEYS=keyList();$('help').innerHTML='<kbd>Q</kbd> Build <kbd>Tab</kbd> Craft <kbd>V</kbd> Scan <kbd>M</kbd> Map <kbd>K</kbd> Stats <kbd>F</kbd> Dismantle'});
function renderPanel(){if(!panel)return;const h=PH[panel.kind]();if(h===panelHtml)return;const fresh=!panelHtml||panelKind!==panel.kind;panelHtml=h;panelKind=panel.kind;const p=$('panelin');
  if(fresh)p.innerHTML=h;else{const t=p.cloneNode(false);t.innerHTML=h;morph(p,t)}
  if(panel.kind==='build'){$('bq').value=BM.q;buildFilter()}}
let panelKind='';
// Arrow keys step between the buttons of a panel.
function arrowFocus(code){const all=[...$('panelin').querySelectorAll('button:not(:disabled),input,select,canvas[tabindex]')].filter(e=>e.offsetParent!==null&&!e.closest('[hidden]')),cur=document.activeElement;
  if(!all.includes(cur))return(all.find(e=>!e.classList.contains('x'))||all[0])?.focus();
  const a=cur.getBoundingClientRect(),dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[code];let best,bs=1e9;
  for(const e of all){if(e===cur)continue;const r=e.getBoundingClientRect(),dx=r.x+r.width/2-a.x-a.width/2,dy=r.y+r.height/2-a.y-a.height/2,along=dx*dir[0]+dy*dir[1],off=Math.abs(dx*dir[1])+Math.abs(dy*dir[0]);if(along<4)continue;const score=along+off*2.5;if(score<bs){bs=score;best=e}}
  best?.focus()}
// Runs before input.js, so typing, Tab, Space and arrows work inside panels.
document.addEventListener('keydown',e=>{if(mode!=='panel'||!panel||photo||uiCtl()?.capturing)return;const k=e.code,t=e.target,typing=t.tagName==='INPUT';
  if(k==='Escape')return;
  if(typing&&t.type!=='range'&&t.type!=='checkbox'){if(k==='ArrowDown'){e.preventDefault();arrowFocus(k)}else if(k==='Enter'&&t.id==='bq'&&unlocked.has(BM.sel)){setTool(BM.sel);closePanel()}if(k!=='Tab')e.stopImmediatePropagation();return}
  if(typing&&k!=='Tab'){if(t.type==='checkbox'&&/^Arrow/.test(k)){e.preventDefault();arrowFocus(k)}else if(t.type==='range'&&(k==='ArrowUp'||k==='ArrowDown')){e.preventDefault();arrowFocus(k)}e.stopImmediatePropagation();return}
  if(k==='Tab'&&panel.kind!=='inv'){e.stopImmediatePropagation();return}
  if(t.tagName==='SELECT'&&(k==='ArrowUp'||k==='ArrowDown'||k==='Space'||k==='Enter')){e.stopImmediatePropagation();return}
  if(/^Arrow/.test(k)&&panel.kind!=='map'){e.preventDefault();e.stopImmediatePropagation();arrowFocus(k);return}
  if((k==='Enter'||k==='Space')&&t.tagName==='BUTTON')e.stopImmediatePropagation();
  if(k==='Slash'&&panel.kind==='build'){e.preventDefault();e.stopImmediatePropagation();$('bq').focus()}});
function showEnd(){openPanel('end')}

function unlock(m){fire('unlock',m);for(const u of m.un){unlocked.add(u);if(BUILD[u]&&game.bar.length<9)game.bar.push(u)}snd.unlock();toast(m.n+' complete','You can now use: '+m.un.map(u=>EXTRA[u]?EXTRA[u].split(':')[0].toLowerCase():BUILD[u].n.toLowerCase()).join(', ')+'.')}
// Untouched, unbuilt ground beside base camp, so "return to base camp" never drops you in a hole.
function homeSpot(){const sound=(x,z)=>{for(const[a,c]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]])if(dens(x+a,surf(x+a,z+c)-.8,z+c)<=0)return false;return!blds.some(b=>b.boxes?.some(q=>x>q[0]-.8&&x<q[3]+.8&&z>q[2]-.8&&z<q[5]+.8))};
  for(let r=0;r<50;r+=2)for(let a=0;a<6.28;a+=r?2/r:7){const x=SPAWN.x+2.5+Math.cos(a)*r,z=SPAWN.z+8+Math.sin(a)*r;if(sound(x,z))return[x,z]}return[SPAWN.x+2.5,SPAWN.z+8]}
function act(e){const a=e.dataset.act,v=e.dataset.v,b=panel?.b;if(e.disabled)return;
  if(a==='close')return closePanel();if(a==='slot'){const t=['dig',...game.bar][v];if(t)setTool(t);return}
  if(a==='view'){pauseView=v;panelHtml='';renderPanel();$('panelin').scrollTop=0;return}
  if(a==='open'){if(v==='map')return wmap.open();return openPanel(v)}
  if(a==='photo')return photoStart();
  if(a==='gfx'){gfxSet(v);return renderPanel()}
  if(a==='bind'){PREF.binding=v;ctl.capture(code=>{PREF.binding=null;if(code&&!ctl.rebind(v,code))note('That key is already spoken for');KEYS=keyList();renderPanel()});return renderPanel()}
  if(a==='unbind'){ctl.reset();vol=.5;snd.vol(vol);prefSave();KEYS=keyList();return renderPanel()}
  if(a==='pick'){setTool(v);return closePanel()}
  if(a==='peek')return peek(v);
  if(a==='bench'){if(panel.kind!=='inv'){openPanel('inv');BN.sel=v;return renderPanel()}return benchGo(v)}
  if(a==='benchback'){BN.sel=BN.back.pop()||BN.sel;return renderPanel()}
  if(a==='benchb'){BM.cat='All';BM.q='';BM.sel=v;openPanel('build');return peek(v)}
  if(a==='flag'){const at=spotFor(v);if(at){if(!wmap.ways.some(w=>Math.hypot(w.x-at.x,w.z-at.z)<5))wmap.toggle(at.x,at.z);note('Flag on the '+(v==='wood'?'tree':ITEMS[v].n.toLowerCase()+' outcrop')+'. Follow the compass.')}return closePanel()}if(a==='cat'){BM.cat=v;panelHtml='';renderPanel();return}
  if(a==='craft'){const r=RBY[v],m=Math.min(...Object.entries(r.in).map(([k,n])=>Math.floor((game.inv[k]||0)/n))),n=Math.min(+e.dataset.n,m),q=craftQ.find(q=>q.r===v);if(n>0){if(q)q.n+=n;else craftQ.push({r:v,n})}snd.ui()}
  if(a==='deliver'){const m=cur();for(const k in m.cost){const n=Math.min(game.inv[k]||0,m.cost[k]-(game.paid[k]||0));if(n>0){give(k,-n);game.paid[k]=(game.paid[k]||0)+n}}snd.place();if(Object.keys(m.cost).every(k=>game.paid[k]>=m.cost[k])){game.mile++;game.paid={};unlock(m);save();WON=m;$('panelin').scrollTop=0}}
  if(a==='rec'&&b.rec!==v){const cr=RBY[b.rec];if(b.run&&cr)for(const k in cr.in)if(!ITEMS[k].fluid)give(k,cr.in[k]);for(const s of[b.inp,b.out])for(const k in s)if(!ITEMS[k].fluid)give(k,Math.floor(s[k]));b.inp={};b.out={};b.run=false;b.prog=0;b.rec=v;snd.ui()}
  if(a==='load'){const n=Math.min(game.inv[v]||0,b.type==='burner'?room(b,v):Math.max(0,room(b,v)));if(n>0){give(v,-n);b.inp[v]=(b.inp[v]||0)+n;snd.place()}else note('No room for more')}
  if(a==='take'){const s=b[e.dataset.w],n=Math.floor(s[v]||0);if(n){give(v,n);s[v]-=n;if(s[v]<=0)delete s[v];snd.craft()}}
  if(a==='takeall'){for(const k in b.store)give(k,b.store[k]);b.store={};snd.craft()}
  if(a==='stash'){const n=Math.min(game.inv[v]||0,room(b,v));if(n>0){give(v,-n);b.store[v]=(b.store[v]||0)+n;snd.place()}}
  if(a==='flush'){b.fn.vol=0;b.fn.fl=null;for(const m of b.fn.m){m.vol=0;m.fl=null}snd.ui()}
  if(a==='fuse'){b.pn.trip=false;snd.place()}
  if(a==='save')note(save()?'Saved in this browser':'This browser would not let the game save');
  if(a==='home'){const[x,z]=homeSpot();pl.x=x;pl.z=z;pl.y=surf(x,z)+1;pl.vx=pl.vy=pl.vz=0;return closePanel()}
  if(a==='new'){if(!wipe)wipe=1;else{mode='title';try{localStorage.removeItem(KEY)}catch(x){}location.reload();return}}
  hud();renderPanel()}
document.addEventListener('pointerdown',e=>{const t=e.target.closest?.('[data-act]');if(t){e.preventDefault();act(t)}});
document.addEventListener('click',e=>{const t=e.target.closest?.('[data-act]');if(t&&e.detail===0)act(t)});
document.addEventListener('mouseover',e=>{const c=e.target.closest?.('.card');hoverB=c?.dataset.act==='pick'?c.dataset.v:e.target.closest?.('#bdetail')&&unlocked.has(BM.sel)?BM.sel:null;if(c)peek(c.dataset.k)});
document.addEventListener('focusin',e=>{const c=e.target.closest?.('.card');if(c){hoverB=c.dataset.act==='pick'?c.dataset.v:null;peek(c.dataset.k)}});
document.addEventListener('input',e=>{if(e.target.id==='bq'){BM.q=e.target.value;buildFilter()}});
document.addEventListener('input',e=>{const i=e.target.id,v=+e.target.value;if(i==='sens')sens=v;else if(i==='vol'){vol=v;snd.vol(vol);prefSave()}else if(i==='set-fov')ctl.set('fov',v);else if(i==='set-pad')ctl.set('padSens',v);else if(i==='set-shake')ctl.set('shake',v);else if(i==='set-ev'){gfx.ev=PREF.ev=v;prefSave()}else if(i!=='musvol')return;
  const o=e.target.previousElementSibling?.querySelector('output');if(o)o.textContent=i==='set-fov'?v+'°':Math.round(v*100)+'%'});


// ---- statistics: made and used a minute, power over time, and what is holding things up
const STAT={b:Array.from({length:60},()=>({m:{},u:{}})),i:0,n:1,t:0,pw:[],pt:0};
const statAdd=(side,k,v)=>{const o=STAT.b[STAT.i][side];o[k]=(o[k]||0)+v};
const statRun=new WeakMap(),statFire=new WeakMap();let statCraft=null;
hook('made',(k,n)=>statAdd('m',k,n));
// Ingredients count as used when a machine starts a batch or a generator takes fuel.
hook('sim',()=>{for(const b of blds){if(BUILD[b.type].gen){const was=statFire.get(b)??b.e;if(b.e>was+1e-6){const k=b.type==='burner'?Object.keys(ITEMS).find(k=>ITEMS[k].burn===b.em):b.ff;if(k)statAdd('u',k,b.type==='burner'?1:.5)}statFire.set(b,b.e);continue}
  if(b.rec===undefined)continue;const was=statRun.get(b);if(b.run&&was===false){const r=RBY[b.rec];if(r)for(const k in r.in)statAdd('u',k,r.in[k])}statRun.set(b,!!b.run)}});
hook('late',()=>{const q=craftQ[0];if(q?.go&&statCraft!==q){statCraft=q;for(const k in RBY[q.r].in)statAdd('u',k,RBY[q.r].in[k])}if(!q?.go)statCraft=null});
hook('tick',dt=>{if((STAT.t+=dt)>=1){STAT.t-=1;STAT.i=(STAT.i+1)%60;STAT.b[STAT.i]={m:{},u:{}};STAT.n=Math.min(60,STAT.n+1)}
  if((STAT.pt+=dt)>=2){STAT.pt=0;STAT.pw.push([Math.round(anySupply),Math.round(anyDemand)]);if(STAT.pw.length>150)STAT.pw.shift()}});
// Totals over the last minute, scaled up while less than a minute has passed.
function statRates(){const m={},u={};for(const s of STAT.b){for(const k in s.m)m[k]=(m[k]||0)+s.m[k];for(const k in s.u)u[k]=(u[k]||0)+s.u[k]}
  const f=60/Math.max(10,STAT.n);return Object.keys({...m,...u}).map(k=>({k,made:(m[k]||0)*f,used:(u[k]||0)*f})).sort((a,b)=>b.made+b.used-a.made-a.used)}
// The things slowing the factory, worst first, each as a sentence.
function bottlenecks(){const g={},out=[];
  for(const b of blds){const d=BUILD[b.type];if(d.link||d.hidden||b.type==='storage'||(!d.mw&&!d.gen))continue;const w=explain(b);if(w.ok)continue;const id=b.type+'|'+w.head;(g[id]??={n:0,d,w,b}).n++}
  for(const o of Object.values(g).sort((a,b)=>b.n-a.n))out.push({t:`${o.n} ${o.d.n.toLowerCase()}${o.n>1?'s':''} ${o.n>1?'are':'is'} ${o.w.head.replace(/^Stopped: /,'stopped: ')}`,fix:o.w.fix.replace(' below',' in its panel (E)'),id:o.b.id});
  for(const n of pnets)if(n.trip)out.unshift({t:'A fuse has blown',fix:'Add a generator to that line, then reset the fuse on any machine on it.'});else if(n.cap>0&&n.dem>n.cap*.85)out.push({t:'Power is nearly at its limit: '+Math.round(n.dem)+' of '+Math.round(n.cap)+' MW',fix:'Add a generator before you build more.'});
  for(const r of statRates())if(r.used>r.made*1.15+1&&ITEMS[r.k])out.push({t:`${ITEMS[r.k].n} is used faster than it is made`,fix:`${fmt(Math.round(r.used))} used and ${fmt(Math.round(r.made))} made a minute. Stock will run out.`});
  return out.slice(0,8)}
function powerChart(){const p=STAT.pw;if(p.length<2||!p.some(v=>v[0]||v[1]))return'<p class="none">No power yet. Build a generator and the line appears here.</p>';
  const W=1060,H=160,max=Math.max(10,...p.flat())*1.1,x=i=>40+i*(W-110)/(p.length-1),y=v=>H-18-v/max*(H-30),line=j=>p.map((v,i)=>`${i?'L':'M'}${x(i).toFixed(1)} ${y(v[j]).toFixed(1)}`).join(''),last=p[p.length-1],step=max>200?100:max>80?50:max>30?20:10;
  let grid='';for(let v=0;v<=max;v+=step)grid+=`<line x1="40" x2="${W-70}" y1="${y(v)}" y2="${y(v)}" stroke="#ffffff1f"/><text x="34" y="${y(v)+4}" text-anchor="end">${v}</text>`;
  const gap=Math.abs(y(last[0])-y(last[1]))<14,hover=p.map((v,i)=>`<rect x="${x(i)-3}" y="0" width="${Math.max(3,(W-110)/p.length)}" height="${H-18}" fill="transparent"><title>${(p.length-1-i)*2} s ago: ${v[1]} MW used of ${v[0]} MW made</title></rect>`).join('');
  return`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Power over time: ${last[1]} MW used of ${last[0]} MW made">${grid}<path d="${line(0)}" stroke="#2f9fd0"/><path d="${line(1)}" stroke="#eb5a2d"/><text x="${W-64}" y="${y(last[0])+(gap?-4:4)}">Made ${last[0]}</text><text x="${W-64}" y="${y(last[1])+(gap?12:4)}">Used ${last[1]}</text><text x="40" y="${H-3}">${Math.round(p.length*2/60*10)/10} min ago</text><text x="${W-70}" y="${H-3}" text-anchor="end">now</text>${hover}</svg>
  <p class="key"><i style="background:#2f9fd0"></i>Power made<i style="background:#eb5a2d"></i>Power used (MW)</p>`}
PH.stats=()=>{const rows=statRates(),max=Math.max(1,...rows.map(r=>Math.max(r.made,r.used))),bn=bottlenecks(),r1=v=>v>0&&v<9.95?v.toFixed(1):Math.round(v);
  return phead('Statistics','What your field did in the last minute.')+`<section><h3>Holding you back</h3>${bn.length?`<ul class="necks">${bn.map(b=>`<li><b>${b.t}</b><span>${b.fix}</span></li>`).join('')}</ul>`:`<p class="none">${blds.length>1?'Nothing is stopped right now.':'Build a machine and problems are listed here.'}</p>`}</section>
  <section><h3>Power</h3>${powerChart()}</section>
  <section><h3>A minute</h3>${rows.length?`<table class="rates"><thead><tr><th>Item</th><th>Made</th><th>Used</th><th>Change</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${TH[r.k]?img(r.k):''}${ITEMS[r.k].n}</th><td><b>${r1(r.made)}</b><u><i style="width:${r.made/max*100}%;background:#2f9fd0"></i></u></td><td><b>${r1(r.used)}</b><u><i style="width:${r.used/max*100}%;background:#eb5a2d"></i></u></td><td class="${r.made-r.used<-.5?'bad':''}">${r.made-r.used>0?'+':''}${Math.round(r.made-r.used)}</td></tr>`).join('')}</tbody></table>`:'<p class="none">Nothing made yet.</p>'}</section>`};
document.addEventListener('keydown',e=>{if(e.code!=='KeyK'||e.repeat)return;if(mode==='play'){e.stopImmediatePropagation();openPanel('stats')}else if(panel?.kind==='stats'){e.stopImmediatePropagation();closePanel()}});

// title: a slow live shot of the field at golden hour, and a loading line that says what is coming in.
// main.js may pass the file name as the second argument of assetsLoad's progress; uiLoading shows it.
const hero={t:.745,a:2.35,fov:36,was:null};
function uiLoading(path){const e=$('loadwhat');if(!e||!path)return;const m=path.match(/assets\/(tex|models)\/(.+?)(_c|_n|_orm)?\.(webp|json)$/);if(!m)return;
  const name=m[2].split('/').pop().replace(/[_-]+/g,' ');e.textContent=(m[1]==='models'?'Model: ':{_c:'Colour: ',_n:'Relief: ',_orm:'Surface: '}[m[3]]||'Picture: ')+name}
{const box=$('loading'),bar=$('bar');if(box&&bar){box.insertAdjacentHTML('beforeend','<small><span id="loadwhat"></span><b id="loadpct">0%</b></small>');
  new MutationObserver(()=>{$('loadpct').textContent=Math.round(parseFloat(bar.style.width)||0)+'%'}).observe(bar,{attributes:true,attributeFilter:['style']})}}
hook('boot',()=>{hero.was={time:game.time,fov:camera.fov};$('btns').insertAdjacentHTML('beforeend','<button id="showkeys" aria-expanded="false" aria-controls="keys">Controls</button>');
  $('showkeys').onclick=()=>$('showkeys').setAttribute('aria-expanded',document.body.classList.toggle('showkeys'))});
hook('late',()=>{if(mode!=='title'||!hero.was)return;game.time=hero.t;const a=hero.a+Math.sin(T*.05)*.16,x=SPAWN.x+Math.cos(a)*34,z=SPAWN.z+Math.sin(a)*34;
  camera.position.set(x,surf(x,z)+9,z);camera.lookAt(SPAWN.x-Math.sin(a)*7,surf(SPAWN.x,SPAWN.z)+2,SPAWN.z+Math.cos(a)*7);
  if(camera.fov!==hero.fov){camera.fov=hero.fov;camera.updateProjectionMatrix()}camera.updateMatrixWorld()});
hook('start',cont=>{if(!hero.was)return;if(!cont)game.time=hero.was.time;camera.fov=hero.was.fov;camera.updateProjectionMatrix();hero.was=null});
