// UI Designer: map screen. Shaded relief from the ground as it is now, dug shafts, buildings, ore, oil, finds and waypoints.
{
const SIZE=NX*4; // canvas pixels, four to the metre
const M={ways:[],known:{},cur:{x:SPAWN.x,z:SPAWN.z},base:null,stale:true,zoom:1};
const CAT={Extraction:'#ff6a3d',Production:'#ffc247',Power:'#ffe96b',Logistics:'#e8f1ef',Fluids:'#2b2430',Structures:'#9fb8b6'};
const LCOLS=[[146,150,82],[170,106,64],[205,152,92],[205,196,166],[96,90,102],[60,66,74]];
// The height of the ground as it is now: the highest rock in the column.
function topAt(x,z){let y=Math.min(NY-1,topY[x+NX*z]);while(y>0&&vox[vi(x,y,z)]<=0)y--;const a=vox[vi(x,y,z)],b=y<NY-1?vox[vi(x,y+1,z)]:-127;return y+(a>0?a/(a-b):0)}
// An aerial photograph of the claim as it is now: the real scene, seen straight down, in morning light, with no haze.
// The drawn relief below stays as the fallback where the graphics card cannot take it.
function aerial(){
  const W=SIZE,H=Math.round(SIZE*NZ/NX),cam=new THREE.OrthographicCamera(-NX/2,NX/2,NZ/2,-NZ/2,1,600);cam.position.set(NX/2,NY+200,NZ/2);cam.up.set(0,0,-1);cam.lookAt(NX/2,0,NZ/2);cam.updateMatrixWorld();
  const rt=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType,samples:4}),hide=[typeof sky==='object'&&sky,typeof tool==='object'&&tool,typeof hands==='object'&&hands.G].filter(o=>o&&o.visible),time=game.time,dens=scene.fog?.density;
  try{for(const o of hide)o.visible=false;game.time=.36;lightTick(0);if(scene.fog)scene.fog.density=0;renderer.setRenderTarget(rt);renderer.render(scene,cam);
    const px=new Uint16Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,px);
    const half=v=>{const e=v>>10&31,m=v&1023;return v&32768?0:e===31?64:e?(1+m/1024)*Math.pow(2,e-15):m*Math.pow(2,-24)},lut=new Float32Array(65536);for(let i=0;i<65536;i++)lut[i]=half(i);
    let sum=0,n=0;for(let i=0;i<px.length;i+=4*97){sum+=Math.log(1e-4+.21*lut[px[i]]+.72*lut[px[i+1]]+.07*lut[px[i+2]]);n++}
    const k=.19/Math.exp(sum/n);if(!(k>0&&k<1e3))return false;
    const c=M.base??=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),img=g.createImageData(W,H),d=img.data;
    const tone=v=>{v*=k;v=Math.min(1,v*(2.51*v+.03)/(v*(2.43*v+.59)+.14));return 255*Math.pow(v,1/2.2)};
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(x+W*(H-1-y))*4,o=(x+W*y)*4;for(let j=0;j<3;j++)d[o+j]=tone(lut[px[i+j]]);d[o+3]=255}
    g.putImageData(img,0,0);M.stale=false;M.photo=true;return true}
  catch(e){console.warn('map photograph',e);return false}
  finally{renderer.setRenderTarget(null);rt.dispose();if(scene.fog)scene.fog.density=dens;game.time=time;lightTick(0);for(const o of hide)o.visible=true}}
function relief(){
  M.photo=false;
  const c=M.base??=document.createElement('canvas');c.width=NX;c.height=NZ;const g=c.getContext('2d'),img=g.createImageData(NX,NZ),h=new Float32Array(NX*NZ);let lo=1e9,hi=-1e9;
  for(let z=0;z<NZ;z++)for(let x=0;x<NX;x++){const v=topAt(x,z);h[x+NX*z]=v;lo=Math.min(lo,H0[x+NX*z]);hi=Math.max(hi,H0[x+NX*z])}
  for(let z=0;z<NZ;z++)for(let x=0;x<NX;x++){const i=x+NX*z,at=(a,b)=>h[clamp(a,0,NX-1)+NX*clamp(b,0,NZ-1)],dug=H0[i]-h[i];
    const gx=at(x+1,z)-at(x-1,z),gz=at(x,z+1)-at(x,z-1),light=clamp(1+(gx+gz)*.2,.5,1.35),t=(H0[i]-lo)/(hi-lo||1);
    let col=LCOLS[0],r,gg,b;
    if(dug>1.2){col=LCOLS[layerAt(x,h[i]-.2,z)];const d=clamp(1-dug/26,.25,.8);r=col[0]*d;gg=col[1]*d;b=col[2]*d}
    else{const steep=clamp((Math.hypot(gx,gz)-.9)/1.6,0,1);r=lerp(lerp(112,224,t),188,steep);gg=lerp(lerp(128,190,t),108,steep);b=lerp(lerp(74,124,t),70,steep)}
    const edge=dug<=1.2&&Math.floor(h[i]/4)!==Math.floor(at(x+1,z)/4)||Math.floor(h[i]/4)!==Math.floor(at(x,z+1)/4)?.86:1;
    let k=(dug>1.2?1:light)*edge;
    if(dug<1.2)for(const p of POCKETS){const d=Math.hypot(x-p.x,z-p.z);if(d<6){const s=smooth(6,2,d)*.75;r=lerp(r,30,s);gg=lerp(gg,22,s);b=lerp(b,28,s)}}
    img.data.set([r*k,gg*k,b*k,255],i*4)}
  g.putImageData(img,0,0);M.stale=false}
const known=p=>p.open||M.known[p.id];
// Derricks are landmarks, listed before they are searched; other finds only once taken.
const finds=()=>typeof mapFinds==='function'?mapFinds():[];
function paint(){
  const cv=$('mapcv');if(!cv)return;if(M.stale&&!aerial())relief();
  const g=cv.getContext('2d'),S=SIZE/NX;g.setTransform(1,0,0,1,0,0);g.imageSmoothingEnabled=true;g.drawImage(M.base,0,0,SIZE,SIZE);
  const text=(s,x,y,col='#fff',size=19)=>{g.font=`600 ${size}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.lineWidth=4;g.lineJoin='round';g.strokeStyle='#04181acc';g.strokeText(s,x,y);g.fillStyle=col;g.fillText(s,x,y)};
  const dot=(x,z,r,col,shape)=>{const X=x*S,Y=z*S;g.beginPath();if(shape==='dia'){g.moveTo(X,Y-r);g.lineTo(X+r,Y);g.lineTo(X,Y+r);g.lineTo(X-r,Y);g.closePath()}else if(shape==='sq')g.rect(X-r,Y-r,r*2,r*2);else g.arc(X,Y,r,0,7);g.fillStyle=col;g.fill();g.lineWidth=2;g.strokeStyle='#fff';g.stroke()};
  for(const b of blds)if(BUILD[b.type].link&&b.pts){g.beginPath();b.pts.forEach((p,i)=>i?g.lineTo(p.x*S,p.z*S):g.moveTo(p.x*S,p.z*S));g.strokeStyle=b.type==='belt'?'#f4f4ee':b.type==='pipe'?'#1c141a':'#ffe96b';g.lineWidth=b.type==='cable'?1.5:b.type==='pipe'?5:4;g.stroke()}
  for(const b of blds){const d=BUILD[b.type];if(d.link||d.hidden&&b.type!=='hub')continue;const w=Math.max(2,b.r&1?d.d:d.w),h=Math.max(2,b.r&1?d.w:d.d);const col=b.type==='hub'?'#0d8f7f':CAT[d.cat]||'#ddd',box=[(b.x-w/2)*S,(b.z-h/2)*S,w*S,h*S];if(!M.photo){g.fillStyle=col;g.fillRect(...box)}g.lineWidth=M.photo?4:1.5;g.strokeStyle='#04181acc';g.strokeRect(...box);if(M.photo){g.lineWidth=2;g.strokeStyle=col;g.strokeRect(...box)}}
  const hub=blds.find(b=>b.type==='hub');if(hub)text('Base camp',hub.x*S,(hub.z+7)*S);
  for(const n of NODES){dot(n.x,n.z,9,ITEMS[n.t].c,'dia');text(ITEMS[n.t].n.replace(' ore',''),n.x*S,n.z*S+29,'#fff',19)}
  for(const p of POCKETS)if(known(p)){dot(p.x,p.z,11,'#2a2028');g.beginPath();g.arc(p.x*S,p.z*S,p.rx*S,0,7);g.setLineDash([6,5]);g.strokeStyle='#ff6a3d';g.lineWidth=3;g.stroke();g.setLineDash([]);text(p.open?p.rate+' m³/min':p.dep+' m down',p.x*S,p.z*S-p.rx*S-7,'#ffb193')}
  for(const f of finds()){dot(f.x,f.z,7,f.found?'#8fe8b8':'#0a2a2c','sq');text(f.name,f.x*S,f.z*S+25,'#c9f7dc',19)}
  M.ways.forEach((w,i)=>{const X=w.x*S,Y=w.z*S;g.beginPath();g.moveTo(X,Y);g.lineTo(X,Y-30);g.lineTo(X+20,Y-23);g.lineTo(X,Y-16);g.strokeStyle='#fff';g.lineWidth=3;g.stroke();g.fillStyle='#38c6ff';g.fill();text(String(i+1),X-9,Y-18,'#fff',20)});
  g.save();g.translate(pl.x*S,pl.z*S);g.rotate(-pl.yaw);g.beginPath();g.moveTo(0,-16);g.lineTo(11,12);g.lineTo(0,6);g.lineTo(-11,12);g.closePath();g.fillStyle='#ff6a3d';g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke();g.restore();
  const c=M.cur,X=c.x*S,Y=c.z*S;g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(X,Y,13,0,7);for(const[a,b]of[[1,0],[0,1],[-1,0],[0,-1]]){g.moveTo(X+a*8,Y+b*8);g.lineTo(X+a*20,Y+b*20)}g.stroke();
  const o=$('mapat');if(o){const t=describe(c.x,c.z);if(o.textContent!==t)o.textContent=t}}
// What is under the map cursor, in words.
function describe(x,z){const d=Math.round(Math.hypot(x-pl.x,z-pl.z)),near=(l,r)=>l.find(o=>Math.hypot(o.x-x,o.z-z)<r);
  const w=M.ways.findIndex(w=>Math.hypot(w.x-x,w.z-z)<4),b=blds.find(b=>!BUILD[b.type].link&&!BUILD[b.type].hidden&&Math.hypot(b.x-x,b.z-z)<BUILD[b.type].w/2+1),n=near(NODES,5),p=near(POCKETS.filter(known),7),f=near(finds(),4);
  const what=w>=0?'Waypoint '+(w+1):b?BUILD[b.type].n:f?f.name:p?(p.open?'Open oil pool':'Oil, '+p.dep+' m down')+', '+p.rate+' m³ a minute':n?ITEMS[n.t].n+' outcrop':Math.round(surf(x,z)-topAt(Math.round(x),Math.round(z)))>2?'Dug ground':'Open ground';
  return what+(typeof regionAt==='function'?' · '+regionAt(x,z).n:'')+' · '+d+' m away'}
function toggleWay(x,z){const i=M.ways.findIndex(w=>Math.hypot(w.x-x,w.z-z)<5);if(i>=0)M.ways.splice(i,1);else{if(M.ways.length>=8)M.ways.shift();M.ways.push({x,z})}snd.ui();paint();list()}
function list(){const o=$('mapways');if(o)o.innerHTML=M.ways.length?M.ways.map((w,i)=>`<button data-act="unway" data-v="${i}"><b>${i+1}</b> ${Math.round(Math.hypot(w.x-pl.x,w.z-pl.z))} m <span>Remove</span></button>`).join(''):'<p class="none">None yet. Click the map to plant one.</p>'}
const KEYROW=(c,t,s='')=>`<li><i style="background:${c}" class="${s}"></i>${t}</li>`;
PH.map=()=>{const open=POCKETS.filter(p=>p.open).length,seen=POCKETS.filter(known).length;
  return phead('Map','Click to plant or remove a waypoint. Arrows move the cursor, Enter plants.')+`<div class="mapwrap"><canvas id="mapcv" width="${SIZE}" height="${SIZE}" tabindex="0" aria-label="Map of the claim. Arrow keys move the cursor, Enter plants a waypoint."></canvas><aside><output id="mapat" aria-live="polite"></output>
  <h3>Waypoints</h3><div id="mapways"></div><h3>Key</h3><ul class="legend">${KEYROW('#ff6a3d','You')}${KEYROW('#0d8f7f','Base camp')}${KEYROW(CAT.Production,'Machines')}${KEYROW(ITEMS.ironore.c,'Ore outcrop','dia')}${KEYROW('#2a2028','Oil, found','ring')}${KEYROW('#8fe8b8','Finds')}${KEYROW('#38c6ff','Waypoint')}</ul>
  <p class="none">${seen?seen+' oil pool'+(seen>1?'s':'')+' known, '+open+' open.':'Press V out in the field to scan for oil and mark it here.'}</p></aside></div>`};
function openMap(){if(!M.photo||M.built!==blds.length)M.stale=true;M.built=blds.length;M.cur={x:pl.x,z:pl.z};openPanel('map');paint();list();$('mapcv').focus({preventScroll:true})}
const toMap=e=>{const r=$('mapcv').getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*NX,z:(e.clientY-r.top)/r.height*NZ}};
document.addEventListener('pointerdown',e=>{if(panel?.kind==='map'&&e.target.id==='mapcv'){e.preventDefault();const p=toMap(e);M.cur=p;toggleWay(p.x,p.z)}
  const u=e.target.closest?.('[data-act=unway]');if(u){M.ways.splice(+u.dataset.v,1);list();paint()}});
document.addEventListener('click',e=>{const u=e.target.closest?.('[data-act=unway]');if(u&&e.detail===0){M.ways.splice(+u.dataset.v,1);list();paint()}});
document.addEventListener('pointermove',e=>{if(panel?.kind==='map'&&e.target.id==='mapcv'){M.cur=toMap(e);paint()}});
document.addEventListener('keydown',e=>{const k=e.code;if(mode==='play'&&k==='KeyM'&&!e.repeat){e.stopImmediatePropagation();return openMap()}
  if(panel?.kind!=='map')return;if(k==='KeyM'&&!e.repeat){e.stopImmediatePropagation();return closePanel()}
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k],s=e.shiftKey?12:3;
  if(d){e.preventDefault();e.stopImmediatePropagation();M.cur={x:clamp(M.cur.x+d[0]*s,0,NX-1),z:clamp(M.cur.z+d[1]*s,0,NZ-1)};paint()}
  else if((k==='Enter'||k==='Space')&&e.target.id==='mapcv'&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();toggleWay(M.cur.x,M.cur.z)}},true);
// A scan that looks for oil writes the pools it marks onto the map.
let seenMarks=null;
hook('late',()=>{if(marks!==seenMarks){seenMarks=marks;for(const m of marks)if(m.n==='Oil')for(const p of POCKETS)if(p.x===m.x&&p.z===m.z)M.known[p.id]=1}});
hook('dig',()=>M.stale=true);hook('world',()=>M.stale=true);
hook('save',x=>{x.map={ways:M.ways,known:M.known}});
hook('load',x=>{M.stale=true;if(x.map){M.ways=x.map.ways||[];M.known=x.map.known||{}}});
globalThis.wmap={get photo(){return M.photo},open:openMap,paint,toggle:toggleWay,describe,topAt,get ways(){return M.ways},get known(){return M.known},get cursor(){return M.cur},invalidate(){M.stale=true}};
}
