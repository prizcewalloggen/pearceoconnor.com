// First-person movement, aiming, digging and placing.
const pl={x:SPAWN.x,y:60,z:SPAWN.z+9,vx:0,vy:0,vz:0,yaw:0,pitch:-.05,gr:false,air:0,jet:1,tool:'dig',rot:0,lamp:true,bite:0,swing:0,kick:0};
const keys={}; let mouseL=false, start=null, aimHit=null, ghost=null, ghostKey='', placing=null, scanT=0, scanKind=0, marks=[];
const _d=new THREE.Vector3(),_o=new THREE.Vector3(),_q=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
const REACH=5.5, BREACH=34;
const inScaf=()=>{for(const b of blds)if(b.type==='scaffold'&&Math.abs(pl.x-b.x)<.95&&Math.abs(pl.z-b.z)<.95&&pl.y>=b.y-.4&&pl.y<b.y+4)return b;return null};
const scafAt=(x,z,y)=>blds.find(b=>b.type==='scaffold'&&Math.abs(b.x-x)<.1&&Math.abs(b.z-z)<.1&&Math.abs(b.y-y)<.2);
// movement numbers: metres, seconds
const MV={walk:5.6,sprint:9.2,crouch:2.8,acc:14,air:4,jump:7.6,coyote:.12,buffer:.12,slide:11.5,snap:.35,tall:1.75,short:1.1};
const solid=(x,y,z)=>dens(x,y,z)>0||blds.some(b=>b.boxes&&Math.abs(b.x-x)<9&&Math.abs(b.z-z)<9&&b.boxes.some(q=>x>q[0]&&x<q[3]&&y>q[1]&&y<q[4]&&z>q[2]&&z<q[5]));
const headFree=(x,y,z)=>!solid(x,y+1.2,z)&&!solid(x,y+1.45,z)&&dens(x,y+1.42,z)<-.3;
// a lip in front that hands can reach: returns where the feet end up, or null
function ledgeAhead(){const dx=-Math.sin(pl.yaw),dz=-Math.cos(pl.yaw);for(const d of[.55,.8]){const x=pl.x+dx*d,z=pl.z+dz*d;if(solid(x,pl.y+1.6,z))continue;
    let top=null;for(let h=pl.y+1.5;h>pl.y+.4;h-=.1)if(solid(x,h,z)){top=h+.1;break}
    if(top===null||solid(x,top+.45,z)||solid(x,top+.95,z)||solid(pl.x,top+.6,pl.z)||solid(pl.x,pl.y+1.7,pl.z))continue;
    return{x:x+dx*.12,y:top+.02,z:z+dz*.12,dx,dz}}return null}
// pulled into rock by a cave-in, a building or a bug: move to the nearest free spot
function unstick(){const free=(x,y,z)=>y>3&&dens(x,y+.5,z)<-.2&&dens(x,y+1.2,z)<-.2;for(const r of[.3,.6,1,1.5,2,3,4,6])for(let i=0;i<10;i++){const a=i*Math.PI/4,x=pl.x+(i<8?Math.cos(a)*r:0),z=pl.z+(i<8?Math.sin(a)*r:0),y=pl.y+(i===8?r:i===9?-r:r*.25);if(free(x,y,z)){pl.x=x;pl.y=y;pl.z=z;pl.vx=pl.vy=pl.vz=0;return true}}
  pl.y=surf(pl.x,pl.z)+1;pl.vx=pl.vy=pl.vz=0;return false}
function movePlayer(dt){
  if(typeof vehDrive==='function'&&vehDrive(dt))return;
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)+(pl.padF||0),s=(keys.KeyD?1:0)-(keys.KeyA?1:0)+(pl.padS||0);
  f=clamp(f,-1,1);s=clamp(s,-1,1);
  const space=!!keys.Space;if(space&&!pl.sp)pl.jbuf=MV.buffer;else pl.jbuf=Math.max(0,(pl.jbuf||0)-dt);pl.sp=space;
  if(pl.mantle){const m=pl.mantle;m.t+=dt/.34;const u=smooth(0,.65,m.t),v=smooth(.35,1,m.t);pl.x=lerp(m.x0,m.x1,v);pl.y=lerp(m.y0,m.y1,u);pl.z=lerp(m.z0,m.z1,v);
    if(m.t>=1){pl.mantle=null;pl.vx=m.dx*3;pl.vz=m.dz*3;pl.vy=0;pl.gr=true;pl.coy=MV.coyote}pl.bob=(pl.bob||0)+dt;return}
  if(typeof grappleMove==='function'&&grappleMove(dt))return;
  const under=deckUnder(); // a belt, pipe or road underfoot
  const oil=POCKETS.find(p=>p.open&&Math.hypot(pl.x-p.x,pl.z-p.z)<p.rx&&pl.y<p.oil-.3&&pl.y>p.y-p.ry-1);
  const sc=inScaf();let climb=false;
  // crouch and slide
  const wantLow=!!keys.KeyC&&!sc&&!oil,hs=Math.hypot(pl.vx,pl.vz);
  if(wantLow){if(!pl.low&&pl.gr&&hs>7.5&&!(pl.slideCd>0)){const k=MV.slide/hs;pl.vx*=k;pl.vz*=k;pl.slide=.9;pl.slideCd=1.6;snd.step()}pl.low=true}else if(pl.low&&headFree(pl.x,pl.y,pl.z))pl.low=false;
  if(!pl.low||hs<4)pl.slide=0;pl.slideCd=Math.max(0,(pl.slideCd||0)-dt);
  let sp=(pl.low?MV.crouch:keys.ShiftLeft||pl.padRun?MV.sprint:MV.walk)*(oil?.5:1)*(pl.gr&&under?.boost||1);
  if(sc){const top=sc.y+4,above=scafAt(sc.x,sc.z,top),atTop=!above&&pl.y>top-.3;const down=keys.KeyC||(keys.KeyW&&pl.pitch<-.7&&!atTop),up=keys.Space||(keys.KeyW&&!down);
    if(!atTop||down||pl.vy>0){climb=true;const cs=keys.ShiftLeft?8.2:5.4,to=down?-cs:up?cs:0;pl.vy+=(to-pl.vy)*Math.min(1,16*dt);if(to&&(pl.rung=(pl.rung||0)+Math.abs(pl.vy)*dt)>.9){pl.rung=0;pl.dipV=(pl.dipV||0)-.16;snd.step()}if(!atTop){if(f>0)f=0;f*=.6;s*=.6}}
    if(atTop&&!down&&!keys.Space&&pl.vy<=0){pl.y=Math.max(pl.y,top-.02)}}
  const sy=Math.sin(pl.yaw),cy=Math.cos(pl.yaw),L=Math.max(1,Math.hypot(f,s)),wx=(-sy*f+cy*s)/L*sp,wz=(-cy*f-sy*s)/L*sp,push=f||s;
  if(pl.slide>0){pl.slide-=dt;const k=Math.exp(-.9*dt);pl.vx=pl.vx*k+wx*dt*.6;pl.vz=pl.vz*k+wz*dt*.6;
    if(pl.gr){normalAt(pl.x,pl.y-.05,pl.z,_d);if(_d.y>.4&&_d.y<.98){pl.vx+=_d.x*22*dt;pl.vz+=_d.z*22*dt;if(_d.x*pl.vx+_d.z*pl.vz>0)pl.slide=Math.max(pl.slide,.3)}}}
  else if(pl.gr||climb){ // speed already earned (a slide, a belt, a jetpack run) bleeds off gently while you keep running with it
    const now=Math.hypot(pl.vx,pl.vz),keep=push&&now>sp+.3&&pl.vx*wx+pl.vz*wz>.7*now*sp,k=Math.min(1,(keep?1.6:MV.acc)*dt);pl.vx+=(wx-pl.vx)*k;pl.vz+=(wz-pl.vz)*k}
  else if(push){ // steer in the air without bleeding off speed already earned
    const was=Math.hypot(pl.vx,pl.vz),k=Math.min(1,MV.air*dt);pl.vx+=(wx-pl.vx)*k;pl.vz+=(wz-pl.vz)*k;const now=Math.hypot(pl.vx,pl.vz);if(was>sp&&now<was&&now>0&&pl.vx*wx+pl.vz*wz>0){pl.vx*=was/now;pl.vz*=was/now}}
  else{const k=Math.exp(-.8*dt);pl.vx*=k;pl.vz*=k}
  pl.coy=pl.gr?MV.coyote:Math.max(0,(pl.coy||0)-dt);
  if(!climb){pl.vy-=20*dt;
    if(oil){pl.vy+=clamp((oil.oil-.25-pl.y)*30,-5,32)*dt;pl.vy*=1-3*dt;if(keys.Space&&pl.y>oil.oil-1.2)pl.vy=6.5}
    else if((space||pl.jbuf>0)&&pl.coy>0&&pl.vy<=1&&!(pl.low&&!headFree(pl.x,pl.y,pl.z))){pl.vy=MV.jump;pl.gr=false;pl.air=0;pl.coy=0;pl.jbuf=0;pl.jumped=true;pl.slide=0}
    else if(space&&unlocked.has('@jet')&&pl.air>.22&&pl.jet>0){if(!pl.jetting){pl.jetting=true;pl.vy=Math.max(pl.vy,2.5);shake=Math.max(shake,.18)}pl.vy=Math.min(8,pl.vy+36*dt);if(push){pl.vx+=(wx*1.35-pl.vx)*Math.min(1,3*dt);pl.vz+=(wz*1.35-pl.vz)*Math.min(1,3*dt)}pl.jet-=dt/4;pl.jumped=false;burst(pl.x,pl.y+.4,pl.z,2,{c:'#ffb35c',v:1.2,vy:-5,l:.35,s:.22,s2:.05})}
    if(pl.jumped&&!space&&pl.vy>3){pl.vy*=.55;pl.jumped=false}} // let go early for a short hop
  for(const p of POCKETS)if(p.gush>0&&p.hole&&Math.hypot(pl.x-p.hole[0],pl.z-p.hole[1])<2.4&&pl.y<p.top+7)pl.vy=lerp(pl.vy,17,Math.min(1,5*dt));
  pl.vy=clamp(pl.vy,-38,24);
  const was=pl.gr,y0=pl.y,fall=pl.vy;
  const st=Math.ceil(dt*Math.max(6,Math.hypot(pl.vx,pl.vy,pl.vz))/.25),h=dt/st;pl.gr=false;
  for(let i=0;i<st;i++){pl.x+=pl.vx*h;pl.y+=pl.vy*h;pl.z+=pl.vz*h;collide()}
  if(sc&&!climb&&pl.vy<=0&&pl.y>=sc.y+3.9){pl.gr=true;pl.vy=0;pl.y=sc.y+4}
  if(!sc){const u=blds.find(b=>b.type==='scaffold'&&Math.abs(pl.x-b.x)<.95&&Math.abs(pl.z-b.z)<.95&&Math.abs(pl.y-b.y-4)<.25);if(u&&pl.vy<=0&&!keys.KeyC&&!scafAt(u.x,u.z,u.y+4)){pl.y=u.y+4;pl.vy=0;pl.gr=true}}
  if(was&&!pl.gr&&pl.vy<=0&&!climb&&!oil)for(let d=.05;d<=MV.snap;d+=.05)if(dens(pl.x,pl.y+.38-d,pl.z)>-.38){normalAt(pl.x,pl.y+.38-d,pl.z,_d);if(_d.y>.6){pl.y-=d;pl.vy=0;pl.gr=true}break} // stay on the ground going down
  if(pl.gr||!space)pl.jetting=false;
  // land on a belt or a pipe; C drops through
  if(!climb&&!keys.KeyC&&pl.vy<=0){const u=deckUnder(Math.max(.2,-pl.vy*dt+.12));if(u?.y!=null){pl.y=u.y;pl.vy=0;pl.gr=true}}
  // coming down with C held and speed to spend goes straight into a slide and keeps it
  const roll=pl.gr&&!was&&!!keys.KeyC&&Math.hypot(pl.vx,pl.vz)>5&&!oil;
  if(roll){pl.low=true;pl.slide=.75;pl.slideCd=1.2;const h=Math.hypot(pl.vx,pl.vz),k=Math.min(MV.slide+3,h+Math.min(3,Math.max(0,-fall-6)*.3))/h;pl.vx*=k;pl.vz*=k}
  if(pl.gr&&!was&&fall<-7&&!oil){const k=clamp((-fall-7)/18,0,1),lose=roll?0:.45*k;pl.vx*=1-lose;pl.vz*=1-lose;pl.dipV=(pl.dipV||0)-.8-2.6*k;shake=Math.max(shake,k*.55);snd.step();if(k>.15)burst(pl.x,pl.y+.1,pl.z,6+20*k|0,{c:'#c9b48c',v:1.5+3*k,l:.5,s:.3,s2:.8,a:.6})}
  if((pl.gr||climb||oil)&&fall<=0)pl.jumped=false;
  if(pl.gr){pl.air=0;pl.jet=Math.min(1,pl.jet+dt/2.2);const d=pl.y-y0;if(was&&Math.abs(d)>.02&&Math.abs(d)<.7)pl.eyeOff=clamp((pl.eyeOff||0)-d,-.6,.6)}else pl.air+=dt;
  if(!pl.gr&&!climb&&!oil&&f>0&&(space||pl.jbuf>0)&&pl.vy<3.5&&pl.air>.06){const t=ledgeAhead();if(t){pl.mantle={...t,x1:t.x,y1:t.y,z1:t.z,x0:pl.x,y0:pl.y,z0:pl.z,t:0};pl.low=!headFree(t.x,t.y,t.z);pl.jbuf=0;pl.jumped=false;snd.step()}}
  // a belt carries you; step or jump off and you keep what it gave you
  const ride=pl.gr&&deckUnder();
  if(ride?.vx!=null){pl.x+=ride.vx*dt;pl.z+=ride.vz*dt;pl.carry=[ride.vx,ride.vz]}else if(pl.carry){pl.vx+=pl.carry[0];pl.vz+=pl.carry[1];pl.carry=null}
  pl.x=clamp(pl.x,3,NX-4);pl.z=clamp(pl.z,3,NZ-4);if(pl.y<3){pl.y=surf(pl.x,pl.z)+2;pl.vy=0}
  pl.bad=dens(pl.x,pl.y+(pl.low?.6:.95),pl.z)>.15?(pl.bad||0)+dt:0;if(pl.bad>.1){pl.bad=0;unstick()}
  const v=Math.hypot(pl.vx,pl.vz);if(pl.gr&&v>1&&!pl.slide){const len=pl.low?1.7:2.4;pl.step=(pl.step||0)+v*dt;if(pl.step>len){pl.step=0;pl.foot=((pl.foot||0)+1)%4;pl.dipV=(pl.dipV||0)-(v>7?.34:.18);snd.step()}pl.bob=(pl.foot||0)*Math.PI/1.9+Math.min(1,pl.step/len)*Math.PI/1.9}}
// what special footing is under the feet: belts carry, pipes and roads are quicker. reach is how far below to look when landing
function deckUnder(reach=.12){
  let best=null;
  for(const b of blds){
    if(b.type==='road'){if(b.boxes&&Math.abs(b.x-pl.x)<4&&Math.abs(b.z-pl.z)<4&&b.boxes.some(q=>pl.x>q[0]&&pl.x<q[3]&&pl.z>q[2]&&pl.z<q[5]&&Math.abs(pl.y-q[4])<.25))best??={boost:1.45};continue}
    if((b.type!=='belt'&&b.type!=='pipe')||!b.pts)continue;
    const a=b.pts[0];if(Math.abs(a.x-pl.x)>b.len+1||Math.abs(a.z-pl.z)>b.len+1)continue;
    const lift=b.type==='pipe'?.3:.1,wide=b.type==='pipe'?.45:.62;
    for(let i=1;i<b.pts.length;i++){const p=b.pts[i-1],q=b.pts[i],dx=q.x-p.x,dz=q.z-p.z,l2=dx*dx+dz*dz;if(l2<1e-4)continue;
      const t=clamp(((pl.x-p.x)*dx+(pl.z-p.z)*dz)/l2,0,1);if(Math.hypot(pl.x-p.x-dx*t,pl.z-p.z-dz*t)>wide)continue;
      const y=p.y+(q.y-p.y)*t+lift;if(pl.y>y+.12||pl.y<y-reach)continue;
      if(b.type==='pipe')return{y,boost:1.3};
      const l=Math.sqrt(l2),v=bspeed();return{y,vx:dx/l*v,vz:dz/l*v}}}
  return best}
function collide(){const R=.38,tall=pl.low?MV.short:MV.tall;
  for(const h of pl.low?[.38,.75]:[.38,.95,1.42]){const r=h===.75?.3:R,d=dens(pl.x,pl.y+h,pl.z);if(d>-r){normalAt(pl.x,pl.y+h,pl.z,_d);const pen=Math.min(.5,d+r);
      if(h<.5&&_d.y>.5){pl.y+=pen/_d.y;if(pl.vy<=0){pl.gr=true;pl.vy=Math.max(pl.vy,-1.5)}}
      else{pl.x+=_d.x*pen;pl.y+=_d.y*pen;pl.z+=_d.z*pen;const k=pl.vx*_d.x+pl.vy*_d.y+pl.vz*_d.z;if(k<0){pl.vx-=k*_d.x;pl.vy-=k*_d.y;pl.vz-=k*_d.z}}}}
  const r=R;for(const b of blds){if(!b.boxes||Math.abs(b.x-pl.x)>9||Math.abs(b.z-pl.z)>9)continue;for(const q of b.boxes){
    if(pl.x+r<q[0]||pl.x-r>q[3]||pl.z+r<q[2]||pl.z-r>q[5]||pl.y>=q[4]||pl.y+tall<=q[1])continue;
    if(q[4]-pl.y<.62&&pl.vy<=.1){pl.y=q[4];pl.vy=0;pl.gr=true;continue}
    if(pl.y+tall-.35<q[1]&&pl.vy>0){pl.vy=0;pl.y=q[1]-tall-.01;continue}
    const a=[pl.x+r-q[0],q[3]-pl.x+r,pl.z+r-q[2],q[5]-pl.z+r],m=Math.min(...a);
    if(m===a[0]){pl.x-=m;pl.vx=Math.min(0,pl.vx)}else if(m===a[1]){pl.x+=m;pl.vx=Math.max(0,pl.vx)}else if(m===a[2]){pl.z-=m;pl.vz=Math.min(0,pl.vz)}else{pl.z+=m;pl.vz=Math.max(0,pl.vz)}}
    for(const q of b.boxes)if(pl.vy<=0&&Math.abs(pl.y-q[4])<.03&&pl.x+r>q[0]&&pl.x-r<q[3]&&pl.z+r>q[2]&&pl.z-r<q[5]){pl.gr=true}}
  for(const t of trees)if(!t.gone){const x=pl.x-t.x,z=pl.z-t.z,d=x*x+z*z;if(d<.36&&d>1e-4&&Math.abs(pl.y-t.y)<4){const l=Math.sqrt(d);pl.x=t.x+x/l*.6;pl.z=t.z+z/l*.6}}}

function rayBox(o,d,q){let a=0,b=1e9,ax=-1,sg=1;const O=[o.x,o.y,o.z],D=[d.x,d.y,d.z];for(let i=0;i<3;i++){if(Math.abs(D[i])<1e-7){if(O[i]<q[i]||O[i]>q[i+3])return null;continue}let u=(q[i]-O[i])/D[i],v=(q[i+3]-O[i])/D[i],s=-1;if(u>v){[u,v]=[v,u];s=1}if(u>a){a=u;ax=i;sg=s}b=Math.min(b,v);if(a>b)return null}return ax<0?null:{t:a,n:new THREE.Vector3(ax===0?sg:0,ax===1?sg:0,ax===2?sg:0)}}
function aim(max=BREACH,links){
  camera.getWorldDirection(_d);_o.copy(camera.position);let h={t:rayTerrain(_o,_d,max),kind:'ground'};
  for(const p of POCKETS)if(p.open&&_d.y<0){const t=(p.oil-_o.y)/_d.y;if(t>0&&t<h.t&&Math.hypot(_o.x+_d.x*t-p.x,_o.z+_d.z*t-p.z)<p.rx)h={t,kind:'oil',pocket:p,n:UP.clone()}}
  for(const b of blds){if(BUILD[b.type].link)continue;const r=rayBox(_o,_d,pickBox(b));if(r&&r.t<h.t)h={t:r.t,n:r.n,kind:'bld',b}}
  // standing inside a machine's footprint (the camp deck) the ray never enters its box, so it is what you are looking at unless you look at your feet
  if(_d.y>-.85)for(const b of blds){const d=BUILD[b.type];if(d.link||['scaffold','foundation','road','splitter','merger'].includes(b.type))continue;const q=pickBox(b);if(_o.x>q[0]&&_o.x<q[3]&&_o.y>q[1]&&_o.y<q[4]&&_o.z>q[2]&&_o.z<q[5]){h={t:0,n:UP.clone(),kind:'bld',b};break}}
  for(const t of trees)if(!t.gone){const x=t.x-_o.x,z=t.z-_o.z,l=Math.hypot(_d.x,_d.z);if(l<.05)continue;const u=(x*_d.x+z*_d.z)/(l*l);if(u>0&&u<h.t&&u<REACH+1&&Math.hypot(_d.x*u-x,_d.z*u-z)<.55){const y=_o.y+_d.y*u;if(y>t.y-.3&&y<t.y+6)h={t:u,kind:'tree',tree:t,n:UP.clone()}}}
  if(links){let best=.45;for(const b of blds)if(b.pts){if(b.pts[0].distanceToSquared(_o)>(b.len+20)**2)continue;for(const p of b.pts){_q.copy(p).sub(_o);const t=_q.dot(_d);if(t<0||t>h.t+.4||t>max)continue;const e=Math.sqrt(Math.max(0,_q.lengthSq()-t*t));if(e<best){best=e;h={t,kind:'bld',b,n:UP.clone()}}}}}
  if(h.t>max)return null;h.p=_o.clone().addScaledVector(_d,h.t);if(h.kind==='ground')h.n=normalAt(h.p.x,h.p.y,h.p.z,new THREE.Vector3());return h}

// ---- hand tool
// seconds of work before the first blow of a fresh click lands; the bar starts part filled so a click answers at once
const HEAD_START=.3;
function digTick(dt){
  const h=aim(REACH);pl.lay=null;if(pl.driving||!mouseL||pl.tool!=='dig'||mode!=='play'||!h){pl.bite=0;pl.held=false;return}
  pl.swing+=dt;const aug=unlocked.has('@auger');
  // one blow: T seconds from wind-up to contact; true on the frame it lands
  const work=(T,kind)=>{if(!pl.held&&!pl.bite)pl.bite=HEAD_START;pl.held=true;pl.bite+=dt/T;const hit=pl.bite>=1;if(hit){pl.bite=0;pl.kick=1}handsSwing(kind,pl.bite,T,hit,h);return hit};
  if(h.kind==='tree'){if(work(.56,'wood')){h.tree.hp=(h.tree.hp??3)-1;give('wood',2);feed('wood',2);snd.chop();pl.punch=1;burst(h.p.x,h.p.y,h.p.z,10,{c:'#b98550',v:2.8,l:.5,s:.12});if(h.tree.hp<=0)fell(h.tree)}return}
  if(h.kind!=='ground')return;
  const nd=nodeAt(h.p.x,h.p.y,h.p.z),ix=h.p.x-h.n.x*.3,iy=h.p.y-h.n.y*.3,iz=h.p.z-h.n.z*.3;
  if(nd){if(work(aug?.3:.52,'ore')){give(nd.t,1);feed(nd.t,1);snd.pick();pl.punch=1.1;burst(h.p.x,h.p.y,h.p.z,9,{c:ITEMS[nd.t].c,v:3.4,l:.5,s:.13});burst(h.p.x,h.p.y,h.p.z,4,{c:'#ffd9a0',v:4.5,l:.16,s:.05,g:.6})}return}
  const li=layerAt(ix,iy,iz),l=LAYERS[li];if(l.a&&!aug){pl.lay=l.n+' is too hard. Unlock the power auger.';pl.bite=0;return}
  if(iy<4){pl.lay='Bedrock';return}
  if(!work(l.t*(aug?.5:1),l.a||l.t>.75?'rock':'soil'))return;pl.punch=1.2;
  const seam=isSeam(ix,iy,iz),r=aug?1.6:1.2;dig(h.p.x+_d.x*.4,h.p.y+_d.y*.4,h.p.z+_d.z*.4,r);snd.dig(li);
  burst(h.p.x,h.p.y,h.p.z,12,{c:seam?'#1a1a1f':l.c,v:3,l:.7,s:.2});const y=seam?'coal':l.y;if(y){const n=aug?2:1;give(y,n);feed(y,n)}}
function dig(x,y,z,r){carve(x,y,z,r);fire('dig',x,y,z,r);clearPlants(x,y,z,r);for(const p of POCKETS)if(!p.open){const q=Math.hypot((x-p.x)/p.rx,(y-p.y)/p.ry,(z-p.z)/p.rx);if((q-1)*p.ry<r+.1)breach(p,x,z)}}
function breach(p,x=p.x,z=p.z){if(p.open)return;p.open=true;p.gush=8;fire('breach',p);p.hole=[x,z];p.top=surf(p.x,p.z);const d=Math.max(1e-3,Math.hypot(x-p.x,z-p.z)),k=Math.min(1,(p.rx-1.5)/d);
  showOil(p);toast('You struck oil','A '+(p.rate>200?'rich':p.rate>100?'steady':'modest')+' pool: '+p.rate+' m³ a minute.');snd.gusher();shake=1}

// ---- blasting charges
const bombs=[];
function throwCharge(){if(!unlocked.has('@charge'))return note('Unlock blasting charges first');if(!game.inv.charge)return note('No blasting charges. Craft them from coal.');give('charge',-1);camera.getWorldDirection(_d);const m=new THREE.Mesh(itemGeo('charge'),metal);m.position.copy(camera.position);scene.add(m);bombs.push({m,v:_d.clone().multiplyScalar(13).add(new THREE.Vector3(0,3,0)),t:1.8});snd.place();hud()}
function bombTick(dt){for(let i=bombs.length;i--;){const b=bombs[i],p=b.m.position;b.t-=dt;b.v.y-=18*dt;p.addScaledVector(b.v,dt);b.m.rotation.x+=dt*7;if(dens(p.x,p.y,p.z)>-.2){normalAt(p.x,p.y,p.z,_q);const k=b.v.dot(_q);if(k<0)b.v.addScaledVector(_q,-1.3*k).multiplyScalar(.6);p.addScaledVector(_q,.1)}
    if(b.t<0){scene.remove(b.m);bombs.splice(i,1);dig(p.x,p.y,p.z,4.2);snd.boom();const D=Math.hypot(pl.x-p.x,pl.y-p.y,pl.z-p.z);shake=Math.max(shake,clamp(2-D/12,0,1.4));if(D<7){const k=9/Math.max(1,D);pl.vx+=(pl.x-p.x)*k*.6;pl.vz+=(pl.z-p.z)*k*.6;pl.vy+=6}
      burst(p.x,p.y,p.z,50,{c:'#ffb25c',v:9,l:.5,s:.9,s2:.2});burst(p.x,p.y,p.z,50,{c:'#6b5c4c',v:6,l:1.8,s:.8,s2:2.4,a:.7})}}}

// ---- scanner
const SCAN=['oil',...ORES];
function scan(){const k=SCAN[scanKind];scanT=0;snd.scan();const L=k==='oil'?POCKETS.map(p=>({x:p.x,y:p.open?p.oil:p.y,z:p.z,n:'Oil',sub:p.open?p.rate+' m³/min':p.dep+' m deep, '+p.rate+' m³/min',c:'#ff7a52'})):NODES.filter(n=>n.t===k).map(n=>({x:n.x,y:n.y+1,z:n.z,n:ITEMS[k].n,sub:'',c:ITEMS[k].c}));
  L.sort((a,b)=>Math.hypot(a.x-pl.x,a.z-pl.z)-Math.hypot(b.x-pl.x,b.z-pl.z));marks=L.slice(0,4).map((m,i)=>({...m,t:-i*.25}));ring.visible=true;ring.t=0;ring.position.set(pl.x,pl.y+.5,pl.z);drawMarks(true)}

// ---- first-person camera
function cameraTick(dt){
  shake=Math.max(0,shake-dt*1.6);pl.punch=(pl.punch||0)*Math.exp(-14*dt);
  const calm=ctl.reduceMotion,amt=calm?0:ctl.shake,hs=Math.hypot(pl.vx,pl.vz);
  // landing dip is a damped spring; steps are eased out of the eye height
  for(let t=dt;t>0;t-=1/120){const h=Math.min(t,1/120);pl.dipV=(pl.dipV||0)+(-150*(pl.dip||0)-17*(pl.dipV||0))*h;pl.dip=(pl.dip||0)+pl.dipV*h}
  pl.eye=lerp(pl.eye??1.6,pl.low?.98:1.6,Math.min(1,dt*14));pl.eyeOff=(pl.eyeOff||0)*Math.exp(-13*dt);
  let fov=ctl.fov;if(!calm)fov+=pl.slide>0?11:pl.hook?10:hs>7?Math.min(1,(hs-7)/2)*7:pl.vy<-14?Math.min(9,(-pl.vy-14)*.5):0;
  setFov(lerp(camera.fov,fov,Math.min(1,dt*7)));
  // the helmet lamp is on a loose strap: it swings in behind the view
  const turn=Math.atan2(Math.sin(pl.yaw-(pl.wasYaw??pl.yaw)),Math.cos(pl.yaw-(pl.wasYaw??pl.yaw))),nod=pl.pitch-(pl.wasPitch??pl.pitch),slack=Math.exp(-11*dt);pl.wasYaw=pl.yaw;pl.wasPitch=pl.pitch;
  pl.lampY=calm?0:clamp((pl.lampY||0)+turn,-.3,.3)*slack;pl.lampP=calm?0:clamp((pl.lampP||0)+nod,-.3,.3)*slack;
  if(typeof head!=='undefined')head.target.position.set(Math.sin(pl.lampY)*5,-.1-Math.sin(pl.lampP)*5,-5);
  const catchUp=Math.exp(-55*dt);camLag.y*=catchUp;camLag.p*=catchUp;
  if(typeof vehCamera==='function'&&vehCamera(dt))return;
  const n=(a,b)=>(Math.sin(T*a)+Math.sin(T*b+1.7))*.5,k=shake*shake*amt,
    dip=calm?0:clamp(pl.dip||0,-.4,.2);
  // gait comes in with speed; breathing quickens after a run and shows most standing still
  pl.gait=lerp(pl.gait||0,pl.gr&&!pl.slide?Math.min(1,hs/4.5):0,Math.min(1,dt*7));
  pl.puff=clamp((pl.puff||0)+(hs>7?dt/5:-dt/8),0,1);pl.breath=((pl.breath||0)+dt*(1.6+2.6*pl.puff))%TAU;
  const g=calm?0:pl.gait,foot=(pl.bob||0)*1.9,br=calm?0:Math.sin(pl.breath)*(1-g*.6),
    bob=g*(Math.abs(Math.sin(foot))-.64)*(hs>7?.085:.055)+br*(.006+.016*pl.puff),lx=calm?0:camLag.y,ly=calm?0:camLag.p;
  pl.roll=lerp(pl.roll||0,calm?0:pl.slide>0?.05:0,Math.min(1,dt*8));
  camera.position.set(pl.x+n(31,53)*k*.13,pl.y+pl.eye+bob+dip+(calm?0:pl.eyeOff)+n(43,67)*k*.13,pl.z+n(37,59)*k*.13);
  camera.rotation.set(pl.pitch+ly+br*(.001+.003*pl.puff)+n(41,71)*k*.03+(pl.punch*.016+dip*.12)*amt,pl.yaw+lx+n(29,47)*k*.022,pl.roll+g*Math.sin(foot)*(hs>7?.006:.0035)+n(23,61)*k*.035)}
function setFov(f){if(Math.abs(f-camera.fov)<.05)return;camera.fov=f;camera.updateProjectionMatrix();if(typeof pU!=='undefined')pU.h.value=innerHeight*renderer.getPixelRatio()/(2*Math.tan(f*Math.PI/360))}

// ---- hands and tools in first person (models from foundry/player-engineer/hands.py; replaces toolTick)
const HK={dirt:{value:0},oil:{value:0}};
// small tiling surface detail, used until the shared texture files are there: returns {map,normalMap,orm}
function handsDetail(kind){
  const N=256,h=new Float32Array(N*N),col=new Float32Array(N*N),rough=new Float32Array(N*N);let seed=kind.length*977+7;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const G=[];for(let i=0;i<4096;i++)G.push(r());const vn=(x,y,f)=>{x=x*f/N;y=y*f/N;const X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y,a=(i,j)=>G[((i%f+f)%f*61+(j%f+f)%f*17+f*7)&4095],s=t=>t*t*(3-2*t);return lerp(lerp(a(X,Y),a(X+1,Y),s(u)),lerp(a(X,Y+1),a(X+1,Y+1),s(u)),s(v))};
  const cells=(x,y,f)=>{const s=N/f,X=Math.floor(x/s),Y=Math.floor(y/s);let a=9,b=9;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const k=(((X+i+f)%f)*31+((Y+j+f)%f)*131)&4095,d=Math.hypot(x/s-(X+i+G[k]),y/s-(Y+j+G[(k+57)&4095]));if(d<a){b=a;a=d}else if(d<b)b=d}return b-a};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=x+N*y;let H=0,c=1,R=.6;
    if(kind==='leather'){const e=smooth(0,.3,cells(x+vn(x,y,24)*4,y+vn(y,x,24)*4,72)),m=vn(x,y,4),f=vn(x,y,128),k=smooth(.6,.8,vn(x,y*4,20));H=e*.22+f*.18+vn(x,y,14)*.6;c=.78+e*.03+m*.42-.16+(f-.5)*.07+k*.08;R=.58+m*.3-k*.12}
    else if(kind==='canvas'){const a=Math.sin(x*Math.PI*96/N),b=Math.sin(y*Math.PI*96/N),w=((Math.floor(x*96/N)+Math.floor(y*96/N))&1)?Math.abs(a):Math.abs(b),m=vn(x,y,6);H=w*.6+vn(x,y,90)*.2;c=.8+w*.2+(m-.5)*.3+(vn(x,y,128)-.5)*.12;R=.97}
    else if(kind==='knit'){const a=Math.abs(Math.sin(x*Math.PI*40/N+Math.sin(y*Math.PI*80/N)*.9));H=a*.8;c=.72+a*.3+(vn(x,y,100)-.5)*.15;R=.95}
    else if(kind==='wood'){const g=vn(x*1,y*.06,40)+vn(x,y*.2,90)*.5,l=smooth(.55,.95,Math.abs(Math.sin(g*9))),m=vn(x,y*.3,7);H=l*.25+vn(x,y*.08,120)*.2;c=.74+l*-.2+m*.42;R=.42+m*.25+l*.2}
    else if(kind==='rubber'){const e=cells(x,y,70),m=vn(x,y,6);H=smooth(0,.5,e)*.4+vn(x,y,110)*.3;c=.9+(m-.5)*.3;R=.78+m*.15}
    else if(kind==='paint'){const m=vn(x,y,6),o=vn(x,y,90),chip=smooth(.74,.78,vn(x,y,24)*.65+vn(x,y,70)*.35);H=o*.12-chip*.4;c=.9+(m-.5)*.22+(o-.5)*.06;R=.36+m*.22;col[i]=c;rough[i]=chip>.5?-1:R;h[i]=H;continue}
    else{const s=vn(x*.04,y,120)*.6+vn(x,y,100)*.4,m=vn(x,y,5),p=smooth(.7,.95,vn(x,y,40));H=s*.18-p*.2;c=.84+m*.3+(s-.5)*.18-p*.2;R=.28+m*.3+p*.3}
    h[i]=H;col[i]=c;rough[i]=R}
  const tex=(fill,srgb)=>{const c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),d=x.createImageData(N,N);for(let i=0;i<N*N;i++){const p=fill(i);d.data[i*4]=p[0];d.data[i*4+1]=p[1];d.data[i*4+2]=p[2];d.data[i*4+3]=255}x.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t};
  const at=(x,y)=>h[((x+N)%N)+N*((y+N)%N)],K={leather:2.2,canvas:2,knit:2.6,wood:1.4,rubber:1.8,paint:2,metal:1.5}[kind];
  return{map:tex(i=>{const v=clamp(col[i]*200,0,255);return[v,v,v]}),
    normalMap:tex(i=>{const x=i%N,y=i/N|0,nx=(at(x-1,y)-at(x+1,y))*K,ny=(at(x,y-1)-at(x,y+1))*K,l=Math.hypot(nx,ny,1);return[(nx/l*.5+.5)*255,(ny/l*.5+.5)*255,(1/l*.5+.5)*255]}),
    orm:tex(i=>[255,rough[i]<0?110:rough[i]*255,rough[i]<0?255:0])}}
const handsTex={};
// a shared albedo is used for its light and dark only, so the slot keeps its own colour: gain that brings its average to .8
function handsMean(t){const i=t.image;if(!i?.width)return 2.2;const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(i,0,0,32,32);const d=x.getImageData(0,0,32,32).data;let s=0;for(let k=0;k<d.length;k+=4)s+=Math.pow((d[k]*.21+d[k+1]*.72+d[k+2]*.07)/255,2.2);return .8/Math.max(.02,s/1024)}
// one material per Blender slot: texture mapped from three sides in the object's own space, with wear, dirt and oil from the vertex mask
function handsMat(slot){
  const S={jacket_patch:['#33373a','canvas','other/canvas',.13,1.1,0],band:['#8f9089','canvas','other/canvas',.06,.62,.35],strap:['#4a3522','leather','own/glove',.1,.85,0],thread:['#7d6b4a','knit','own/thread',.05,.9,0],glove:['#8d7150','leather','own/glove',.15,.95,0],knit:['#77705f','knit','other/canvas',.14,1,0],jacket:['#424a4e','canvas','other/canvas',.09,1.15,0],
    wood:['#b08552','wood','other/planks',.3,.8,0],wood_dark:['#6b4a2c','wood','other/planks',.3,.8,0],paint_coral:['#b0452c','paint','metal/painted',.34,1,0],paint_teal:['#1f5557','paint','metal/painted',.34,1,0],paint_cream:['#b9b19b','paint','metal/painted',.34,1,0],paint_yellow:['#c99a1e','paint','metal/painted',.3,1,0],paint_dark:['#2a2d2e','paint','metal/painted',.3,1,0],
    steel:['#a9adaf','metal','metal/steel',.3,1,1],steel_dark:['#53575a','metal','metal/steel',.3,1.1,1],blade:['#b4b3ae','metal','metal/steel',.28,1.35,.8],cast:['#3c3e40','metal','metal/cast_iron',.2,1.5,.7],rubber:['#1b1c1d','rubber','other/rubber',.16,1,0],glass_dark:['#0b1416','metal','other/glass',.3,.25,0]};
  const[tint,kind,file,size,rough,metal_]=S[slot]||S.steel,shared=typeof assetHas==='function'&&assetHas(`assets/tex/${file}_c.webp`)&&!/paint|blade|steel/.test(slot);
  const T_=shared?assetTex(file):(handsTex[kind]??=handsDetail(kind));
  const m=new THREE.MeshStandardMaterial({color:tint,roughness:1,metalness:0});
  const U={uAlb:{value:T_.map},uNrm:{value:T_.normalMap},uOrm:{value:T_.orm},uScale:{value:1/(shared?size*2:size)},uRough:{value:rough},uMetal:{value:metal_},uGain:{value:shared?handsMean(T_.map):1.27},uGray:{value:shared?1:0},dirt:HK.dirt,oil:HK.oil,uPalm:{value:slot==='glove'?1:0},uPaint:{value:kind==='paint'?1:0},uBare:{value:/glove|knit|jacket|wood|rubber|glass|band|strap|thread/.test(slot)?0:1},uDust:{value:/jacket|band|strap|thread/.test(slot)?1:0}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader='attribute vec4 aMask;varying vec4 vMask;varying vec3 vObj;varying vec3 vObjN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMask=aMask;vObj=position;vObjN=normal;');
    s.fragmentShader=`varying vec4 vMask;varying vec3 vObj;varying vec3 vObjN;uniform sampler2D uAlb,uNrm,uOrm;uniform float uScale,uRough,uMetal,uGain,uGray,uPaint,uBare,uPalm,uDust,dirt,oil;uniform mat3 normalMatrix;
float hkN(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 a=fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec3(1.,57.,113.)))*43758.5453),b=fract(sin(vec4(113.,114.,170.,171.)+dot(i,vec3(1.,57.,113.)))*43758.5453);return mix(mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y),mix(mix(b.x,b.y,f.x),mix(b.z,b.w,f.x),f.y),f.z);}
vec3 hkW(){vec3 w=pow(abs(normalize(vObjN)),vec3(5.));return w/(w.x+w.y+w.z);}
vec4 hk3(sampler2D t){vec3 w=hkW(),p=vObj*uScale;return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}
float hkDirt,hkOil,hkWear,hkBare,hkPalm;\n`+s.fragmentShader
      .replace('#include <map_fragment>',`vec3 hkA=hk3(uAlb).rgb,hkO=hk3(uOrm).rgb;float nz=hkN(vObj*95.)*.6+hkN(vObj*260.)*.4,big=hkN(vObj*23.);
hkA=mix(hkA,vec3(dot(hkA,vec3(.21,.72,.07))),uGray);
hkWear=smoothstep(.28,.75,vMask.b*.9+(nz-.5)*.9);hkBare=uBare*max(hkWear,uPaint*step(.9,hkO.b)*step(.35,big));
diffuseColor.rgb*=hkA*uGain;hkPalm=uPalm*smoothstep(.35,.65,vMask.a+(nz-.5)*.15);diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.47,.42),hkPalm);diffuseColor.rgb*=1.+(big-.5)*.28*(1.-uDust*.6);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.55+.025,hkWear*(1.-uBare)*.8*(1.-uDust*.92));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.32,.30)*hkA.r*1.3,hkBare);
hkDirt=smoothstep(.5,.85,vMask.g*(.2+dirt*.9)+(big-.5)*.5+(nz-.5)*.35+(1.-vMask.r)*.2);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.115,.065)*(.6+nz*.8),hkDirt*(.25+.6*dirt));
float hkD=uDust*smoothstep(.3,.95,vMask.g*.75+(hkN(vObj*38.)-.5)*.9+(hkN(vObj*140.)-.5)*.5-.1+dirt*.25);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.125,.085)*(.8+nz*.4),hkD*.26);
diffuseColor.rgb*=1.-uDust*.2*smoothstep(.60,.78,hkN(vObj*31.+7.)*.7+hkN(vObj*90.)*.3);
hkOil=smoothstep(.66,.74,oil*.45+vMask.g*oil*.4+(big-.5)*.8+(nz-.5)*.4)*step(.02,oil);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.01,.009),hkOil*.93);
diffuseColor.rgb*=mix(.35,1.,vMask.r);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(hk3(uOrm).g*uRough,.08,1.);roughnessFactor=mix(roughnessFactor,.34,hkBare);roughnessFactor*=1.-hkPalm*.18;roughnessFactor=mix(roughnessFactor,.95,hkDirt*.8);roughnessFactor=mix(roughnessFactor,.12,hkOil);roughnessFactor=max(roughnessFactor,uDust*.86*(1.-hkOil));')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=max(uMetal,hkBare)*(1.-hkDirt)*(1.-hkOil);')
      .replace('#include <normal_fragment_maps>',`{vec3 w=hkW(),p=vObj*uScale,n=normalize(vObjN);vec2 a=texture2D(uNrm,p.zy).xy*2.-1.,b=texture2D(uNrm,p.xz).xy*2.-1.,c=texture2D(uNrm,p.xy).xy*2.-1.;
vec3 d=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z;normal=normalize(normalMatrix*(n+d*(1.-hkOil*.7)));}`)
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vMask.r;reflectedLight.indirectSpecular*=vMask.r;reflectedLight.directSpecular*=1.-uDust*.72;reflectedLight.indirectSpecular*=1.-uDust*.7;')};
  m.customProgramCacheKey=()=>'hands';return m}
const hands={G:null,parts:{},mats:{},cur:'',up:0,scan:0,click:0,was:false,yaw:0,pitch:0,sx:0,sy:0,t:0,rec:0,recV:0,lastKick:0,scr:null,scrT:0};
// meshes of one named object in the kit (one per material slot)
function handsPiece(kit,name){const G=new THREE.Group();for(const k in kit)if(k===name||k.startsWith(name+'.')){const{geometry:g,material:s,matrix}=kit[k];if(g.attributes.color&&!g.attributes.aMask){g.setAttribute('aMask',g.attributes.color);g.deleteAttribute('color')}
    const m=new THREE.Mesh(g,hands.mats[s]??=handsMat(s));m.applyMatrix4(matrix);m.receiveShadow=true;m.frustumCulled=false;G.add(m)}return G}
const hv=a=>new THREE.Vector3(...a);
// a hand closed round a bar at `at`, thumb towards `dir`, with the sleeve running back to `elbow`
function handsGrip(kit,G,at,dir,elbow,left,roll=0){const sd=left?-1:1,A=hv(at),D=hv(dir).normalize(),E=hv(elbow),to=E.clone().sub(A),side=to.addScaledVector(D,-to.dot(D)).normalize().multiplyScalar(sd).applyAxisAngle(D,roll),front=new THREE.Vector3().crossVectors(side,D);
  const holder=new THREE.Group(),h=handsPiece(kit,'hand');h.scale.x=sd;holder.add(h);holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,D,front));holder.position.copy(A);G.add(holder);
  const W=hv([sd*.062,-.004,.048]).applyQuaternion(holder.quaternion).add(A),axis=hv([sd*.022,-.001,.016]).normalize().applyQuaternion(holder.quaternion);G.add(handsArm(kit,W,axis,E.sub(W).normalize()));return holder}
// the sleeve leaves the glove along the wrist and turns towards the elbow over the first 11 cm; its underside stays down
function handsArm(kit,from,wrist,elbow){const N=160,y0=-.03,y1=.64,ds=(y1-y0)/N,first=wrist.clone().lerp(elbow,.12).normalize(),turn=new THREE.Quaternion().setFromUnitVectors(first,elbow),none=new THREE.Quaternion();
  const down=hv([0,-1,0]);down.addScaledVector(first,-down.dot(first)).normalize();const q0=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(down,first,new THREE.Vector3().crossVectors(down,first)));
  const P=[],Q=[],p=from.clone().addScaledVector(first,y0);
  for(let i=0;i<=N;i++){const y=y0+i*ds,d=none.clone().slerp(turn,smooth(0,.11,y));P.push(p.clone());Q.push(d.clone().multiply(q0));p.addScaledVector(first.clone().applyQuaternion(d),ds)}
  const arm=new THREE.Group(),v=new THREE.Vector3();
  for(const m of[...handsPiece(kit,'arm').children,...handsPiece(kit,'arm_trim').children]){m.updateMatrix();const g=m.geometry.clone().applyMatrix4(m.matrix),a=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<a.count;i++){const y=a.getY(i),k=clamp((y-y0)/ds,0,N-1e-3),j=k|0,f=k-j;v.set(a.getX(i),0,a.getZ(i)).applyQuaternion(Q[f<.5?j:j+1]).add(P[j]).addScaledVector(v.clone().set(0,0,0).subVectors(P[j+1],P[j]),f);
      const nn=new THREE.Vector3().fromBufferAttribute(n,i).applyQuaternion(Q[f<.5?j:j+1]);a.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,nn.x,nn.y,nn.z)}
    const M=new THREE.Mesh(g,m.material);M.receiveShadow=true;M.frustumCulled=false;arm.add(M)}
  return arm}
function handsScreen(w,h){const c=document.createElement('canvas');c.width=384;c.height=Math.round(384*h/w);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({color:'#05090a',roughness:.55,metalness:0,emissive:'#fff',emissiveMap:t,emissiveIntensity:.85}));m.position.z=.0178;m.userData={c,x:c.getContext('2d'),t};return m}
// what the slate and the scanner show
function handsDraw(kind,S){const{c,x,t}=S.userData,W=c.width,H=c.height;x.fillStyle='#04100f';x.fillRect(0,0,W,H);x.strokeStyle='rgba(90,220,190,.16)';x.lineWidth=1;for(let i=0;i<W;i+=24){x.beginPath();x.moveTo(i,0);x.lineTo(i,H);x.stroke()}for(let j=0;j<H;j+=24){x.beginPath();x.moveTo(0,j);x.lineTo(W,j);x.stroke()}
  x.font='600 30px "Barlow Condensed",sans-serif';x.textBaseline='top';
  if(kind==='scan'){const cx=W/2,cy=H/2+8,R=H/2-14;x.strokeStyle='#2f9c80';x.lineWidth=2;for(const k of[1,.66,.33]){x.beginPath();x.arc(cx,cy,R*k,0,TAU);x.stroke()}
    const a=hands.t*4.2;const gr=x.createConicGradient?.(a-1.1,cx,cy);if(gr){gr.addColorStop(0,'rgba(120,255,200,0)');gr.addColorStop(.175,'rgba(120,255,200,.45)');gr.addColorStop(.176,'rgba(120,255,200,0)');x.fillStyle=gr;x.beginPath();x.arc(cx,cy,R,0,TAU);x.fill()}
    for(const m of marks){const dx=m.x-pl.x,dz=m.z-pl.z,d=Math.hypot(dx,dz),an=Math.atan2(dx,-dz)+pl.yaw,rr=R*Math.min(1,d/90);x.fillStyle=m.c;x.beginPath();x.arc(cx+Math.sin(an)*rr,cy-Math.cos(an)*rr,7,0,TAU);x.fill()}
    x.fillStyle='#bff5e2';x.fillText(SCAN[scanKind]==='oil'?'OIL':ITEMS[SCAN[scanKind]].n.toUpperCase(),30,20);x.textAlign='right';x.fillText(marks.length?Math.round(Math.hypot(marks[0].x-pl.x,marks[0].z-pl.z))+' m':'--',W-30,20);x.textAlign='left'}
  else{const d=BUILD[pl.tool];x.fillStyle='#bff5e2';x.fillText(d?d.n.toUpperCase():'BUILD',30,20);if(d){const w=d.w||1,dp=d.d||1,k=Math.min((W-90)/Math.max(w,4),(H-110)/Math.max(dp,4)),bx=W/2-w*k/2,by=H/2-dp*k/2+4;x.strokeStyle='#8fe0c9';x.lineWidth=3;x.strokeRect(bx,by,w*k,dp*k);x.lineWidth=1;x.strokeRect(bx+8,by+8,w*k-16,dp*k-16);
      x.fillStyle='#ff8a5c';for(const p of d.ports||[])x.fillRect(W/2+p.x*k-6,H/2+4+p.z*k-6,12,12);x.fillStyle='#7fb8aa';x.font='500 22px "Barlow",sans-serif';x.fillText(w+' × '+dp+' m'+(d.mw?'   '+d.mw+' MW':''),30,H-44)}}
  t.needsUpdate=true}
function handsBuild(kit){
  const root=hands.G=new THREE.Group();root.scale.setScalar(.62);camera.add(root);
  const tool_=name=>{const G=new THREE.Group();G.visible=false;root.add(G);hands.parts[name]=G;return G},put=(G,piece,pos,q)=>{const p=handsPiece(kit,piece);p.position.copy(pos);if(q)p.quaternion.copy(q);G.add(p);return p};
  { const G=tool_('shovel'),K=1.2,a=hv([.33,-.29,-.47]),d=hv([.13,-.215,-.95]).sub(a).normalize(),q=new THREE.Quaternion().setFromUnitVectors(hv([0,0,-1]),d),at=(x,y,z)=>hv([x,y,z]).applyQuaternion(q).add(a).toArray();
    q.multiply(new THREE.Quaternion().setFromAxisAngle(hv([0,0,1]),-.16));put(G,'shovel',a,q).scale.setScalar(K);
    G.userData.r=handsGrip(kit,G,at(.004,0,0),hv([-1,0,0]).applyQuaternion(q).toArray(),[.6,-.52,-.2],false,1.2);handsGrip(kit,G,at(0,0,-.25*K),d.toArray(),[-.24,-.7,-.3],true,-.5) }
  { const G=tool_('auger'),c=hv([.27,-.31,-.66]),yaw=new THREE.Quaternion().setFromAxisAngle(UP,.66),at=a=>hv(a).applyQuaternion(yaw).add(c).toArray(),dv=a=>hv(a).applyQuaternion(yaw).toArray();
    put(G,'auger',c,yaw);const spin=new THREE.Group();spin.position.copy(c).add(hv([0,0,-.21]).applyQuaternion(yaw));spin.quaternion.copy(yaw);const b=handsPiece(kit,'bit');spin.add(b);G.add(spin);G.userData.spin=b;
    handsGrip(kit,G,at([.022,-.112,.136]),dv([-.2,.92,-.36]),[.52,-.6,-.12],false);handsGrip(kit,G,at([-.1,.15,.012]),dv([0,0,-1]),[-.3,-.72,-.42],true,-.35) }
  for(const[name,piece,w,h,c,tilt,yaw]of[['build','tablet',.244,.154,[.2,-.27,-.58],-.32,-.2],['scan','scanner',.204,.154,[.06,-.22,-.52],-.26,-.05]]){
    const G=tool_(name),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt,yaw,0,'YXZ')),C=hv(c),at=a=>hv(a).applyQuaternion(q).add(C).toArray();put(G,piece,C,q);const s=handsScreen(w-.016,h-.04);s.position.applyQuaternion(q).add(C);s.quaternion.copy(q);G.add(s);G.userData.screen=s;
    const x=(piece==='tablet'?.26:.22)/2+.014;handsGrip(kit,G,at([x,-.025,0]),hv([0,1,0]).applyQuaternion(q).toArray(),[c[0]+.34,-.62,-.16],false,.35);handsGrip(kit,G,at([-x,-.025,0]),hv([0,1,0]).applyQuaternion(q).toArray(),[c[0]-.4,-.62,-.18],true,-.35) }
  // long-handled tools: held at `a`, leaning along `to`, head turned by `roll`; `two` puts the other hand further up
  for(const[name,piece,a,to,roll,two,K]of[['pick','pick',[.34,-.4,-.5],[.14,-.06,-.82],-.18,0,1],['axe','axe',[.34,-.36,-.5],[.18,-.07,-.76],-1.05,0,1.15],['prybar','prybar',[.3,-.36,-.46],[.1,-.1,-.8],.1,.22,1],['hammer','hammer',[.3,-.35,-.5],[.2,-.14,-.68],-.2,0,1.15]]){
    const G=tool_(name),A=hv(a),d=hv(to).sub(A).normalize(),q=new THREE.Quaternion().setFromUnitVectors(UP,d);q.multiply(new THREE.Quaternion().setFromAxisAngle(UP,roll));put(G,piece,A,q).scale.setScalar(K);
    handsGrip(kit,G,a,d.toArray(),[.62,-.56,-.16],false,.3);if(two)handsGrip(kit,G,A.clone().addScaledVector(d,two).toArray(),d.toArray(),[-.22,-.72,-.3],true,-.4) }
  { const G=tool_('strip'),a=hv([.33,-.33,-.46]),d=hv([.2,-.15,-.66]).sub(a).normalize(),q=new THREE.Quaternion().setFromUnitVectors(UP,d);q.multiply(new THREE.Quaternion().setFromAxisAngle(UP,-.5));put(G,'wrench',a,q);
    handsGrip(kit,G,a.clone().addScaledVector(d,.006).toArray(),d.toArray(),[.58,-.6,-.14],false,.2) }
  // the working end of each tool, so the blow can be aimed at the crosshair
  for(const[n,i,t]of[['shovel',0,[0,-.008,-.7]],['pick',0,[0,.445,-.215]],['axe',0,[0,.374,-.135]],['prybar',0,[0,.51,-.095]]]){const m=hands.parts[n].children[i];hands.parts[n].userData.tip=hv(t).multiply(m.scale).applyQuaternion(m.quaternion).add(m.position)}
  // each tool turns about its main grip
  for(const[n,c]of[['shovel',[.33,-.29,-.47]],['pick',[.34,-.4,-.5]],['axe',[.34,-.36,-.5]],['prybar',[.3,-.36,-.46]],['hammer',[.3,-.35,-.5]],['strip',[.33,-.33,-.46]],['build',[.2,-.27,-.58]]]){const G=hands.parts[n];G.userData.pivot=hv(c);
    for(const k in HA)if(HA[k].tool===n&&G.userData.tip)handsAim(HA[k],G,HREST[n]||[0,0])}}
// ---- motion: every action is a wind-up, a strike that lands on the frame the work is done, a hit pause and a follow-through.
// Poses are offsets [x,y,z, pitch,yaw,roll] about the tool's grip.
const HA={
  // soft ground: draw back, stab in, sit, lever the load up and flick it off to the left
  soil:{tool:'shovel',wind:[.025,.06,.12,.2,-.08,.08],hit:[-.04,-.1,-.17,-.4,.1,-.08],pause:.085,dur:.34,after:[[.3,[-.05,-.07,-.12,-.12,.16,.1]],[.62,[-.1,.05,-.02,.3,.34,.75]]]},
  // hard ground: the edge skids and rings
  rock:{tool:'shovel',wind:[.02,.07,.13,.24,-.08,.08],hit:[-.04,-.07,-.15,-.32,.08,-.1],pause:.05,dur:.3,ring:1,after:[[.25,[.03,.04,.06,.2,-.06,.12]],[.6,[.01,0,.01,.03,0,.02]]]},
  // ore: the pick goes right up and over, bites, and jars back
  ore:{tool:'pick',wind:[.03,.04,.08,.34,-.14,-.1],hit:[-.06,-.05,-.12,-.62,.1,.08],pause:.075,dur:.3,ring:.8,after:[[.28,[-.02,.02,-.02,-.28,.03,0]],[.62,[.01,.04,.02,.14,-.02,-.02]]]},
  // timber: swung across from the right, stuck, worked loose
  wood:{tool:'axe',wind:[.09,.03,.05,.14,-.24,-.34],hit:[-.14,-.03,-.11,-.36,.45,.34],pause:.13,dur:.34,stick:1,after:[[.3,[-.1,-.02,-.07,-.27,.34,.22]],[.65,[.02,.02,.01,.08,-.09,-.1]]]},
  // a crate: claw under the lid, then the weight goes on the bar
  pry:{tool:'prybar',wind:[.03,.08,.1,.45,-.1,-.1],hit:[-.04,-.02,-.17,-.55,.06,0],pause:.06,dur:.42,after:[[.4,[-.02,-.12,-.04,.34,.04,.12]],[.7,[-.02,-.1,-.02,.28,.03,.1]]]},
  // setting something down: the slate is punched forward and settles
  place:{tool:'build',wind:[0,.02,.05,.14,0,0],hit:[0,-.05,-.13,-.3,0,0],pause:.04,dur:.3,ring:.7,after:[[.35,[0,.025,.01,.1,0,0]],[.65,[0,-.008,0,-.03,0,0]]]},
  // taking down: fit the jaws and crank them over
  take:{tool:'strip',wind:[.05,.03,.07,.1,-.2,.45],hit:[-.04,-.02,-.14,-.3,.1,.2],pause:.05,dur:.34,after:[[.4,[-.06,-.03,-.1,-.2,.14,-.95]],[.62,[-.05,-.02,-.08,-.16,.1,-.85]]]},
  // by hand at the bench: quick blows
  craft:{tool:'hammer',wind:[.02,.05,.06,.5,-.05,-.08],hit:[-.02,-.06,-.08,-.55,.04,.04],pause:.05,dur:.22,ring:.6,after:[[.35,[0,.02,0,.16,0,0]]]}};
// overall feel: how far the wind-up goes, how long a hit is held, how long the follow-through takes, how much it rings
const HFEEL={wind:1.08,pause:1.25,dur:1,ring:1.1};
const Z6=[0,0,0,0,0,0];
const mix6=(a,b,t,out=[])=>{for(let i=0;i<6;i++)out[i]=a[i]+(b[i]-a[i])*t;return out};
// the wind-up and strike, u from 0 (rest) to 1 (contact): out fast, a moment at the top, then accelerating down
function handsReach(A,u,out){const W=A.wind.map(v=>v*HFEEL.wind);
  if(u<.5){const t=u/.5;return mix6(Z6,W,1-(1-t)*(1-t),out)}
  if(u<.72){const t=(u-.5)/.22;mix6(Z6,W,1+.08*Math.sin(t*Math.PI/2),out);return out}
  const t=(u-.72)/.28;return mix6(W.map(v=>v*1.08),A.hit,t*t*t,out)}
// after contact, t seconds on. Returns null when the follow-through is over
function handsFollow(A,t,out){const P=A.pause*HFEEL.pause,D=A.dur*HFEEL.dur;
  if(t<P){mix6(A.hit,A.hit,0,out);const k=(1-t/P)*(A.stick?.018:.008);out[3]+=Math.sin(t*190)*k;out[1]+=Math.sin(t*140)*k*.3;return out}
  const u=(t-P)/D;if(u>=1)return null;let a=[0,A.hit];for(const k of[...A.after,[1,Z6]]){if(u<=k[0]){mix6(a[1],k[1],smooth(0,1,(u-a[0])/(k[0]-a[0]||1)),out);break}a=k}
  if(A.stick&&u<.3)out[5]+=Math.sin(u*70)*.09*(1-u/.3);
  if(A.ring){const k=A.ring*HFEEL.ring*Math.exp(-7*u)*Math.sin(u*34);out[3]+=k*.09;out[1]+=k*.012}
  return out}
const hmo={swing:null,shot:null,hit:null,pose:[0,0,0,0,0,0],show:'',hold:0};
// called by digTick every frame of work
function handsSwing(kind,bite,T,hit,h){const s=hmo.swing??={n:0};const tool=unlocked.has('@auger')&&kind!=='wood'&&kind!=='pry'?'auger':HA[kind].tool;
  // long jobs are several blows; only the last one moves the ground
  const n=Math.max(1,Math.round(T/.55)),part=hit?n-1:Math.floor(bite*n),u=hit?1:bite*n-part;
  if(!hit&&part>s.n&&s.kind===kind){hmo.hit={kind,t:0};if(typeof burst==='function'&&h)burst(h.p.x,h.p.y,h.p.z,4,{c:'#c9b48c',v:1.8,l:.3,s:.1})}
  if(hit){hmo.hit={kind,t:0};s.n=0}else s.n=part;
  Object.assign(s,{kind,tool,u,live:2})}
// one action on demand: handsAct('pry',{hit(){...}}) plays it and calls hit at contact. False while the hands are busy
function handsAct(kind,o={}){const A=HA[kind];if(!A||hmo.shot&&!hmo.shot.done)return false;
  if(typeof hands==='undefined'||!hands.G){o.hit?.();return true}
  hmo.shot={kind,t:0,len:o.len??(kind==='place'?.1:.22),hit:o.hit,done:false};hmo.hit=null;return true}

// turn a strike about the grip so its working end meets the aim point (just under the crosshair) at contact, moving the
// hands only for what turning cannot reach, so the arms stay at the edge of the view; the follow-through leaves from there
function handsAim(A,G,rest){const P=A.hit,c=G.userData.pivot.clone().add(new THREE.Vector3(P[0]+rest[0],P[1]+rest[1],P[2])),
    q=new THREE.Quaternion().setFromEuler(new THREE.Euler(P[3],P[4],P[5])),v=G.userData.tip.clone().sub(G.userData.pivot).applyQuaternion(q),
    z=c.z-v.length()*.75,T=new THREE.Vector3(0,.03*z,z),to=T.clone().sub(c);
  q.premultiply(new THREE.Quaternion().setFromUnitVectors(v.clone().normalize(),to.clone().normalize()));
  const e=new THREE.Euler().setFromQuaternion(q),d=to.setLength(to.length()-v.length()),was=P.slice();
  P[0]+=d.x;P[1]+=d.y;P[2]+=d.z;P[3]=e.x;P[4]=e.y;P[5]=e.z;
  if(A.after[0])for(let i=0;i<6;i++)A.after[0][1][i]+=(P[i]-was[i])*.7}
// pushed out of the middle so the ground under the crosshair stays in view
const HREST={shovel:[.11,-.018],auger:[.08,-.05],scan:[.06,-.05],pick:[.1,-.03],axe:[.09,-.03],prybar:[.09,-.02],hammer:[.08,0]},_hEuler=new THREE.Euler();
function handsTick(dt){
  pl.kick=Math.max(0,(pl.kick||0)-dt*5);hands.scan=Math.max(0,hands.scan-dt);hands.t+=dt;
  // breaking a crate or a find open (supply.js times the blows): the bar is in the hands while you look at one
  if(pl.prying&&mouseL&&mode==='play')handsSwing('pry',pl.bite||0,.42,pl.kick>.5&&hands.lastKick<=.5);
  // what the hands are doing: an action on demand, else the work under the button, else crafting
  const sw=hmo.swing&&hmo.swing.live-->0?hmo.swing:null,shot=hmo.shot,cq=mode==='play'&&!sw&&!shot&&craftQ[0]?.go?craftQ[0]:null;
  const act=shot?shot.kind:sw?sw.kind:cq?'craft':null;
  if(sw){hmo.show=sw.tool;hmo.hold=1.2}else if(shot){hmo.show=HA[shot.kind].tool;hmo.hold=Math.max(hmo.hold,.1)}else if(cq){hmo.show='hammer';hmo.hold=.3}else hmo.hold-=dt;
  const idle=pl.tool==='dig'?pl.prying?'prybar':unlocked.has('@auger')?'auger':'shovel':pl.tool==='remove'?'strip':'build';
  const want=shot?hmo.show:hands.scan>0?'scan':hmo.hold>0&&(pl.tool==='dig'||cq)?hmo.show:idle;
  // a tool wanted for a blow is in the hand at once, rising from below; idle changes go down and up
  if(hands.cur!==want){const now=sw||shot||want==='scan';hands.up=now?0:Math.max(0,hands.up-dt*9);if(now||!hands.up||!hands.cur){if(hands.parts[hands.cur])hands.parts[hands.cur].visible=false;hands.cur=want;hands.parts[want].visible=true;hands.scrT=0;if(now)hands.up=.55}}else hands.up=Math.min(1,hands.up+dt*(sw||shot?9:5.5));
  const dim=1/(1+head.intensity/6),env=(typeof metal!=='undefined'?metal.envMapIntensity:.5);for(const k in hands.mats){const m=hands.mats[k];m.envMapIntensity=env;m.userData.base??=m.color.clone();m.color.copy(m.userData.base).multiplyScalar(dim)}
  const G=hands.parts[hands.cur],play=mode==='play',held=mouseL&&play;hands.G.visible=mode!=='title'&&!pl.driving;if(!hands.G.visible)return;
  if(held&&!hands.was)hands.click=1;hands.was=held;hands.click=Math.max(0,hands.click-dt*5);
  // dirt builds with digging and wears off slowly; oil from a gusher or a swim in it
  if(pl.kick>.5&&hands.lastKick<=.5&&pl.tool==='dig'&&!pl.prying)HK.dirt.value=Math.min(1,HK.dirt.value+.012);hands.lastKick=pl.kick;
  const wet=POCKETS.some(p=>(p.gush>0&&p.hole&&Math.hypot(pl.x-p.hole[0],pl.z-p.hole[1])<7)||(p.open&&pl.y<p.oil-.2&&Math.hypot(pl.x-p.x,pl.z-p.z)<p.rx));
  HK.oil.value=clamp(HK.oil.value+(wet?dt*.5:-dt*.006),0,1);HK.dirt.value=Math.max(0,HK.dirt.value-dt*.0015);
  const calm=ctl.reduceMotion,dy=Math.atan2(Math.sin(pl.yaw-hands.yaw),Math.cos(pl.yaw-hands.yaw)),dp=pl.pitch-hands.pitch;hands.yaw=pl.yaw;hands.pitch=pl.pitch;const ease=Math.min(1,dt*11);
  hands.sx+=((calm?0:clamp(dy*1.1,-.06,.06))-hands.sx)*ease;hands.sy+=((calm?0:clamp(-dp*1.1,-.06,.06))-hands.sy)*ease;
  const bob=pl.bob||0,low=1-hands.up,hang=pl.mantle?1:0,sway=calm?0:1,land=calm?0:clamp(pl.dip||0,-.3,.15);
  let x=hands.sx+sway*(Math.cos(bob*1.9)*.008+Math.sin(hands.t*.9)*.002),y=hands.sy+sway*(Math.sin(bob*1.9)*.01+Math.sin(hands.t*1.6)*.0045)-low*.42-hang*.3+land*.45,z=0,rx=-low*.7-hang*.5+land*.6,ry=hands.sx*.6,rz=hands.sx*.5;
  // the pose of the action in hand
  const P=hmo.pose;mix6(Z6,Z6,0,P);
  if(shot){const A=HA[shot.kind];shot.t+=dt;
    if(!shot.done){handsReach(A,Math.min(1,.3+.7*shot.t/shot.len),P);if(shot.t>=shot.len){shot.done=true;shot.t=0;pl.punch=Math.max(pl.punch||0,shot.kind==='place'?.9:.7);shot.hit?.();mix6(A.hit,A.hit,0,P)}}
    else if(!handsFollow(A,shot.t,P)){hmo.shot=null;mix6(Z6,Z6,0,P)}}
  else{const u=sw?sw.u:cq?(cq.p*Math.max(1,Math.round(RBY[cq.r].t*.28/.34)))%1:0,name=act||hmo.hit?.kind;
    if(cq){if(hmo.wasU>u+.4){hmo.hit={kind:'craft',t:0};pl.punch=Math.max(pl.punch||0,.35)}hmo.wasU=u}
    if(hmo.hit){const h=hmo.hit;if(!handsFollow(HA[h.kind],h.t,P)){hmo.hit=null;mix6(Z6,Z6,0,P)}else{h.t+=dt;
      // the next wind-up takes over from the tail of the follow-through
      if(act&&u>0){const A=HA[h.kind],w=smooth(A.pause,A.pause+A.dur*.7,h.t);if(w>0)mix6(P,handsReach(HA[act],u,[]),w,P)}}}
    else if(act)handsReach(HA[name],u,P)}
  if(calm)for(let i=0;i<6;i++)P[i]*=.45;
  if(hands.cur==='auger'){const on=held&&pl.tool==='dig';hands.spool=clamp((hands.spool||0)+(on?dt*5:-dt*1.6),0,1);const k=hands.spool*(calm?.3:1);x+=(Math.random()-.5)*.007*k;y+=(Math.random()-.5)*.007*k;rz+=(Math.random()-.5)*.024*k;
    // the bit leans in as the bore goes and jumps back as it breaks through
    const h=hmo.hit,back=h?Math.exp(-h.t*11)*Math.sin(Math.min(1,h.t*9)*Math.PI/2):0;z+=-.07*hands.spool-.05*(sw?sw.u:0)+back*.14;rx+=back*.16;G.userData.spin.rotation.z+=dt*(8+30*hands.spool)*hands.spool}
  else{if(hands.cur==='strip'&&!shot&&held){rz+=Math.sin(hands.t*9)*.12}
    // turn about the grip, not about the eye
    const c=G.userData.pivot;if(c){_q.copy(c).applyEuler(_hEuler.set(P[3],P[4],P[5]));x+=c.x-_q.x;y+=c.y-_q.y;z+=c.z-_q.z}
    x+=P[0];y+=P[1];z+=P[2];rx+=P[3];ry+=P[4];rz+=P[5];if(hands.cur==='scan')y+=.012}
  if(G.userData.screen&&(hands.scrT-=dt)<=0){hands.scrT=hands.cur==='scan'?.05:.2;handsDraw(hands.cur,G.userData.screen)}
  const rest=HREST[hands.cur];if(rest){x+=rest[0];y+=rest[1]}
  G.position.set(x,y,z);G.rotation.set(rx,ry,rz)}
// stands on its own so the old block hands in visuals.js can go; boot swaps the real ones in
function toolTick(dt){pl.kick=Math.max(0,(pl.kick||0)-dt*5)}
hook('boot',()=>{const kit=assetModel('hands/kit');if(!kit)return;handsBuild(kit);toolTick=handsTick;
  // setting down and taking away, by the player's own hand
  const mine=()=>mode==='play'&&!loading;
  hook('build',b=>{if(mine()&&b.type!=='buggy'&&(!hmo.shot||hmo.shot.done)){hmo.shot=null;handsAct('place')}});
  hook('remove',(b,refund)=>{if(mine()&&refund&&(!hmo.shot||hmo.shot.done)){hmo.shot=null;handsAct('take',{len:.14})}});
  const was=scan;scan=function(){hands.scan=2.4;return was.apply(this,arguments)}});
