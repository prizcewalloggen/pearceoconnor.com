// Particles, gushers, oil surfaces, scan ring.
// ---- particles
// Camera-facing quads in one draw call, sorted far to near, premultiplied. Smoke, steam and dust are filmed-looking flipbooks
// (assets/tex/fx, made by foundry/sound-engineer/smoke.py) lit from six directions by the game's sun and sky.
// Kinds: chips, puffs, sparks and oil drops stretched by their motion, flames, heat haze.
const FXK={chip:0,puff:1,spark:2,oil:3,fire:4,haze:5};
const PN=2400,pd=Array.from({length:PN},()=>({l:0}));let pi=0;
const fxAttr={};const pgeo=new THREE.InstancedBufferGeometry();
pgeo.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));pgeo.setIndex([0,1,2,0,2,3]);
for(const[n,k]of[['aPos',3],['aVel',3],['aCol',4],['aPar',4],['aLit',1]]){fxAttr[n]=new THREE.InstancedBufferAttribute(new Float32Array(PN*k),k).setUsage(THREE.DynamicDrawUsage);pgeo.setAttribute(n,fxAttr[n])}
pgeo.instanceCount=0;
const fxBlank=new THREE.DataTexture(new Uint8Array([128,128,128,0]),1,1);fxBlank.needsUpdate=true;
// shared by every effect material; `h` is kept for main.js's resize
const pU={h:{value:800},tA:{value:fxBlank},tB:{value:fxBlank},hasTex:{value:0},tDepth:{value:null},tColor:{value:null},soft:{value:0},near:{value:.1},far:{value:1000},res:{value:new THREE.Vector2(1,1)},
  sunV:{value:new THREE.Vector3(0,1,0)},sunC:{value:new THREE.Color(2,2,2)},skyC:{value:new THREE.Color(.6,.7,.9)},gndC:{value:new THREE.Color(.3,.22,.16)},lamp:{value:0},time:{value:0}};
hook('assets',()=>{if(!assetHas('assets/tex/fx/puff_a.webp'))return;Promise.all(['a','b'].map(k=>assetImage(`assets/tex/fx/puff_${k}.webp`))).then(im=>{if(im.some(i=>!i))return;
  im.forEach((i,n)=>{const t=new THREE.Texture(i);t.flipY=false;t.needsUpdate=true;pU[n?'tB':'tA'].value=t});pU.hasTex.value=1})});
const FXLIGHT=`uniform vec3 sunV,sunC,skyC,gndC;uniform float lamp;`;
const FXDEPTH=`uniform highp sampler2D tDepth;uniform float soft,near,far;uniform vec2 res;
float fxFade(float dist,float len){if(soft<.5)return 1.;float d=texture2D(tDepth,gl_FragCoord.xy/res).x;return clamp((near*far/(far-d*(far-near))-dist)/len,0.,1.);}`;
const fxMat=(vs,fs,extra)=>{const m=new THREE.ShaderMaterial(Object.assign({uniforms:Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog),pU,extra),fog:true,transparent:true,depthWrite:false,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,side:THREE.DoubleSide,vertexShader:vs,fragmentShader:fs}));return m};
// the billboard maths, shared with the gusher's drops: turn, or stretch along the motion on screen
const FXQUAD=`void fxQuad(inout vec4 mv,vec3 vel,float size,float rot,float stretch,out vec2 q,out mat2 R){
  q=position.xy;vec2 o=q*size;
  if(stretch>0.){vec2 v=(mat3(viewMatrix)*vel).xy;float l=length(v);vec2 d=l>1e-3?v/l:vec2(0.,1.);float len=size+min(l*stretch,size*9.);o=d*q.y*len+vec2(d.y,-d.x)*q.x*size;R=mat2(1.);}
  else{float s=sin(rot),c=cos(rot);R=mat2(c,s,-s,c);o=R*o;}
  mv.xy+=o;}`;
const FXOUT=`#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
`;
const fxPartMat=fxMat(`#include <fog_pars_vertex>
attribute vec3 aPos,aVel;attribute vec4 aCol,aPar;attribute float aLit;${FXLIGHT}
varying vec2 q;varying vec4 c,par;varying vec3 wa,wb,sunL,skyL,gndL;varying float dist,lit;
${FXQUAD}
void main(){float size=aPar.x,kind=aPar.w;vec4 mvPosition=viewMatrix*vec4(aPos,1.);mat2 R;
  fxQuad(mvPosition,aVel,size,aPar.y,kind>1.5&&kind<2.5?.035:kind>2.5&&kind<3.5?.06:0.,q,R);
  dist=-mvPosition.z;c=aCol;par=aPar;lit=aLit;c.a*=clamp((dist-.35)/1.4,0.,1.);
  // sun direction as the turned sprite sees it
  vec3 L=sunV;L.xy=L.xy*R;vec3 p=max(L,0.),n=max(-L,0.);p*=p;n*=n;wa=vec3(p.x,p.y,n.z);wb=vec3(n.x,n.y,p.z);
  float near_=lamp*14./(6.+dist*dist*.35);
  sunL=sunC*aLit*aLit;skyL=skyC*(.06+.94*aLit)+vec3(1.,.88,.66)*near_;gndL=gndC*(.06+.94*aLit)+vec3(1.,.88,.66)*near_*.6;
  #include <fog_vertex>
  gl_Position=projectionMatrix*mvPosition;}`,
`#include <fog_pars_fragment>
uniform sampler2D tA,tB,tColor;uniform float hasTex,time;uniform vec3 sunV;${FXDEPTH}
varying vec2 q;varying vec4 c,par;varying vec3 wa,wb,sunL,skyL,gndL;varying float dist,lit;
void cell(float f,out vec4 a,out vec4 b){vec2 u=clamp(vec2(q.x+.5,.5-q.y),.004,.996),o=vec2(mod(f,8.),floor(f/8.));a=texture2D(tA,(u+o)/8.);b=texture2D(tB,(u+o)/8.);}
void main(){float kind=par.w,al=0.,r=length(q)*2.,fade=fxFade(dist,max(.08,par.x*(kind>.5&&kind<1.5?1.3:.45)));vec3 col=vec3(0.),add=vec3(0.);
  if(kind<.5){ // chip: a jagged bit of rock, shaded like a lump
    float an=atan(q.y,q.x),edge=.8+.07*sin(an*2.+par.y*7.)+.07*sin(an*5.+par.y*3.)+.05*sin(an*9.+par.y*5.);if(r>edge)discard;
    vec3 n=normalize(vec3(q*2.6+.25*sin(q.yx*23.+par.y),sqrt(max(.05,1.-r*r))));al=c.a;
    col=c.rgb*(sunL*max(dot(n,sunV),0.)*.318+mix(gndL,skyL,n.y*.5+.5)*.318);}
  else if(kind<1.5||(kind>3.5&&kind<4.5)){ // smoke, steam, dust, flame
    vec4 A,B;if(hasTex>.5){float f=clamp(par.z,0.,63.),f0=floor(f);vec4 a1,b1;cell(f0,A,B);cell(min(f0+1.,63.),a1,b1);A=mix(A,a1,f-f0);B=mix(B,b1,f-f0);}
    else{float s=smoothstep(1.,.1,r);A=vec4(vec3(.5+q.y*.5),s*.7);B=vec4(vec3(.5-q.y*.5),0.);A.r=.5+q.x*.5;B.r=.5-q.x*.5;}
    al=A.a*c.a;
    float six=dot(A.rgb,wa)+dot(B.rgb,wb),top=A.g,bot=B.g,side=(A.r+B.r)*.5;
    vec3 albedo=c.rgb;
    vec3 light=sunL*six*.42+skyL*(top*.62+side*.38)*.34+gndL*(bot*.6+side*.4)*.28;
    if(kind>3.5){float h=hasTex>.5?B.a:smoothstep(.8,0.,r)*(1.-par.z/63.);albedo=vec3(.045,.035,.03);
      add=mix(vec3(1.,.17,.02),vec3(1.,.66,.2),smoothstep(.25,.85,h))*pow(h,1.35)*9.*c.a*mix(vec3(1.),c.rgb/max(max(c.r,c.g),.001),.35);}
    col=albedo*light;}
  else if(kind<2.5){ // spark: white-hot streak that only adds light
    vec2 u=q*vec2(3.2,2.);add=c.rgb*exp(-dot(u,u)*2.6)*11.*c.a;al=0.;}
  else if(kind<3.5){ // a drop of crude: dark, glossy, thin warm edge against the light
    float k3=par.y*7.,d=length(vec2((q.x*2.+sin(q.y*11.+k3)*.17+sin(q.y*27.+k3*2.)*.09)/(.6+.4*sin(q.y*15.+k3)),q.y*2.));if(d>1.)discard;al=c.a*smoothstep(1.,.2,d);
    vec3 n=normalize(vec3(q.x*2.,q.y*.8,sqrt(max(.03,1.-q.x*q.x*4.))));vec3 rf=reflect(vec3(0.,0.,-1.),n);
    col=c.rgb*(skyL*.2)+mix(gndL,skyL,clamp(rf.y*.5+.5,0.,1.))*(.04+.5*pow(1.-n.z,4.))+sunL*pow(max(dot(rf,sunV),0.),40.)*.7
      +vec3(.42,.17,.04)*sunL*pow(max(-sunV.z,0.),2.)*smoothstep(.35,.95,d)*.22;}
  else{ // heat haze: bend what is behind
    if(soft<.5)discard;al=c.a*smoothstep(1.,.2,r)*fade;if(al<.004)discard;vec2 u=gl_FragCoord.xy/res;
    vec2 off=vec2(sin(q.y*31.+time*11.+par.y)+sin((q.x+q.y)*17.-time*7.),cos(q.x*27.-time*9.+par.y))*(.0045*al);
    gl_FragColor=vec4(texture2D(tColor,u+off).rgb*al,al);return;}
  al*=fade;add*=fade;if(al<.006&&dot(add,add)<1e-5)discard;
  if(al>0.)gl_FragColor.rgb=col+add/al;else gl_FragColor.rgb=add;
  ${FXOUT}
  gl_FragColor=vec4(gl_FragColor.rgb*(al>0.?al:1.),al);}`);
const pts=new THREE.Mesh(pgeo,fxPartMat);pts.frustumCulled=false;pts.renderOrder=5;scene.add(pts);

// ---- soft edges: post.js calls fxRender after the opaque scene with its depth; without it everything draws in `scene`
const fxScene=new THREE.Scene(),fxMoved=[pts];let fxIdle=99,fxSoftOn=false;
const fxSoft=on=>{if(on===fxSoftOn)return;fxSoftOn=on;pU.soft.value=on?1:0;for(const m of fxMoved){(on?fxScene:scene).add(m);m.material.depthTest=!on}};
// o = {target, depth, color, near, far}; target holds the scene colour and has no depth attached
// post.js asks this before it copies the frame for the soft pass; asking keeps soft mode on, or an
// idle spell would drop it and the next burst would be drawn twice for a frame
function fxBusy(){fxIdle=0;fxSoft(true);return pgeo.instanceCount>0||fxGushers.some(g=>g.drops.visible)}
function fxRender(o){fxIdle=0;fxSoft(true);
  // nothing alive and no gusher: leave the target as it is
  if(!fxBusy())return;
  fxScene.fog=scene.fog;pU.tDepth.value=o.depth;pU.tColor.value=o.color;pU.near.value=o.near??camera.near;pU.far.value=o.far??camera.far;pU.res.value.set(o.target.width,o.target.height);
  const auto=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(o.target);renderer.render(fxScene,camera);renderer.autoClear=auto}

const _pc=new THREE.Color();
// what a particle is, when the caller did not say: growing and weightless is smoke, hot orange is flame or spark, black and heavy is oil
function fxGuess(r,g,b,l,s,s2,gr){
  if(r>.7&&g>.15&&g<.8&&b<.25){if(s>=.45)return 4;if(s2<s||s<.3||gr<0)return 2}
  if(gr<1.5&&(s2>s*1.2||s>.6))return 1;
  if(r<.05&&g<.05&&b<.05&&gr>=5)return 3;
  if(r>.4&&g>.35&&b>.2&&s>=.3&&l<1.4)return 1;
  return 0}
let fxLit=1;
// how much daylight reaches a spot (cached for particles born close together)
let _lx=-9,_ly=-9,_lz=-9;
const fxSky=(x,y,z)=>{if(Math.abs(x-_lx)+Math.abs(y-_ly)+Math.abs(z-_lz)>1.5){_lx=x;_ly=y;_lz=z;fxLit=skyAt(x,y,z)}return fxLit};
// size is the caller's diameter in metres; flipbooks leave a margin in their tile, so they are drawn larger
const FXSIZE=[1.05,1.9,.9,1.25,1.9,1];
function part(x,y,z,vx,vy,vz,l,s,s2,c,a=1,g=9,k){const p=pd[pi];pi=(pi+1)%PN;_pc.set(c);k??=fxGuess(_pc.r,_pc.g,_pc.b,l,s,s2,g);
  if(k===1&&g>5){g=1.2;s2=Math.max(s2,s*2.2);a*=.6} // dust thrown by a tool hangs and spreads
  p.wd=1;
  if(k===0&&POCKETS.some(q=>q.gush>0&&Math.abs(x-q.hole[0])<6&&Math.abs(z-q.hole[1])<6)){s*=.4;s2*=.4;l*=.6}
  if(k===1&&g===-.25){l*=2.6*(.8+Math.random()*.4);s2*=2.6;s*=1.15;vy*=1.25;p.wd=5+Math.random()*3;a=Math.min(.75,a*1.5)}
  // a weak computer draws half the drifting puffs, each a little larger
  else if(k===1&&typeof gfx!=='undefined'&&gfx.level==='low'){if(Math.random()<.5)l=0;else{s*=1.2;s2*=1.2}}
  p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;p.l=l;p.L=l;p.s=s*FXSIZE[k];p.s2=s2*FXSIZE[k];p.r=_pc.r;p.g_=_pc.g;p.b=_pc.b;p.a=a;p.g=g;p.k=k;
  p.rot=Math.random()*6.28;p.spin=k===1||k===4?(Math.random()-.5)*.7:k===0?(Math.random()-.5)*9:0;p.lit=fxSky(x,y,z);p.f0=k===4?Math.random()*6:Math.random()*14;
  // flames make the air above them shimmer
  if(k===4&&Math.random()<.18)part(x,y+s,z,vx*.3,Math.max(1,vy*.5),vz*.3,l*1.4,s*1.3,s2*1.5,'#ffffff',.8,0,5);
  return p}
function burst(x,y,z,n,o){for(let i=0;i<n;i++){const r=o.rad||0,a=Math.random()*TAU,q=()=>(Math.random()-.5)*2*o.v;part(x+Math.cos(a)*r,y,z+Math.sin(a)*r,q(),(o.vy||0)+Math.random()*o.v,q(),o.l*(.6+Math.random()*.7),o.s*(.6+Math.random()*.8),o.s2??o.s*.4,o.c,o.a??1,o.g??9,o.k)}}
const fxLive=[];let fxFrame=0;const fxFwd=new THREE.Vector3();
function partTick(dt){const wind=(.35+(typeof wx==='object'?wx.dust*5:0))*dt,drag=Math.max(0,1-1.5*dt),air=Math.max(0,1-.25*dt);
  fxLive.length=0;camera.getWorldDirection(fxFwd);
  for(let i=0;i<PN;i++){const p=pd[i];if(!(p.l>0))continue;p.l-=dt;if(p.l<=0)continue;p.vy-=p.g*dt;
    if(p.k===1||p.k===4||p.k===5){p.vx=p.vx*drag+wind*p.wd;p.vz=p.vz*drag+wind*p.wd*.4;p.vy*=p.g>0?drag:air}
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.rot+=p.spin*dt;
    // heavy things stop where they land; oil leaves a mark
    if((p.k===3||p.k===0)&&p.vy<0&&((i+fxFrame)&1)===0&&dens(p.x,p.y,p.z)>0){if(p.k===3&&Math.random()<.3)fxSplat(p.x,p.y,p.z,.14+Math.random()*.32);p.l=0;continue}
    p.d=(p.x-camera.position.x)*fxFwd.x+(p.y-camera.position.y)*fxFwd.y+(p.z-camera.position.z)*fxFwd.z;fxLive.push(p)}
  fxFrame++;fxLive.sort((a,b)=>b.d-a.d);
  const P=fxAttr.aPos.array,V=fxAttr.aVel.array,C=fxAttr.aCol.array,Q=fxAttr.aPar.array,L=fxAttr.aLit.array;
  for(let n=0;n<fxLive.length;n++){const p=fxLive[n],k=Math.max(0,1-p.l/p.L),j=n*3,m=n*4,soft=p.k===1||p.k===4||p.k===5;
    P[j]=p.x;P[j+1]=p.y;P[j+2]=p.z;V[j]=p.vx;V[j+1]=p.vy;V[j+2]=p.vz;C[m]=p.r;C[m+1]=p.g_;C[m+2]=p.b;
    C[m+3]=p.a*(soft?Math.min(1,k*6)*(1-k)*(1.3-.3*k)*(p.k===4?1.4:1.15):1-k*k*k);
    Q[m]=lerp(p.s,p.s2,soft?Math.sqrt(k):k);Q[m+1]=p.rot;Q[m+2]=p.f0+k*(63-p.f0);Q[m+3]=p.k;L[n]=p.k===2?1:p.lit}
  pgeo.instanceCount=fxLive.length;for(const a of Object.values(fxAttr)){a.updateRanges.length=0;a.addUpdateRange(0,fxLive.length*a.itemSize);a.needsUpdate=true}}

// ---- oil splashed on the ground: ragged glossy blots with satellite drops
const oilMat=new THREE.MeshStandardMaterial({color:'#0c090b',roughness:.09,metalness:.65,envMapIntensity:1.5});
const SPN=420,fxSplats=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=256;const g=cv.getContext('2d');let s=11;const r=()=>(s=(s*16807)%2147483647)/2147483647;g.fillStyle='#000';g.fillRect(0,0,256,256);g.filter='blur(2px)';g.fillStyle='#fff';
  const blob=(x,y,q,rough)=>{g.beginPath();for(let i=0;i<=40;i++){const a=i/40*6.2832,k=q*(1-rough/2+r()*rough);g.lineTo(x+Math.cos(a)*k,y+Math.sin(a)*k)}g.fill()};
  blob(128,128,58,.45);for(let i=0;i<7;i++){const a=r()*6.28;blob(128+Math.cos(a)*44,128+Math.sin(a)*44,16+r()*20,.4)}
  for(let i=0;i<46;i++){const a=r()*6.28,d=66+r()*56;blob(128+Math.cos(a)*d,128+Math.sin(a)*d,1.5+r()**2*8,.5);if(r()<.3){g.strokeStyle='#fff';g.lineWidth=2+r()*3;g.beginPath();g.moveTo(128+Math.cos(a)*50,128+Math.sin(a)*50);g.lineTo(128+Math.cos(a)*d,128+Math.sin(a)*d);g.stroke()}}
  const alpha=new THREE.CanvasTexture(cv),geo=new THREE.PlaneGeometry(3.6,3.6);geo.rotateX(-Math.PI/2);
  const m=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({color:'#0b0807',roughness:.16,metalness:0,alphaMap:alpha,transparent:true,opacity:.93,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),SPN);m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.renderOrder=1;scene.add(m);return m})();
let spI=0;const _sm=new THREE.Matrix4(),_sq=new THREE.Quaternion(),_fxr=new THREE.Quaternion(),_sp=new THREE.Vector3(),_ss=new THREE.Vector3(),_sn=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
function fxSplat(x,y,z,r){normalAt(x,y,z,_sn);if(!(_sn.lengthSq()>.5))_sn.copy(_up);_sn.normalize();
  // climb out to the surface before laying the mark down
  _sp.set(x,y,z);for(let i=0;i<8&&dens(_sp.x,_sp.y,_sp.z)>0;i++)_sp.addScaledVector(_sn,.08);
  _sp.addScaledVector(_sn,.025+Math.random()*.015);_sq.setFromUnitVectors(_up,_sn);_sq.multiply(_fxr.setFromAxisAngle(_up,Math.random()*TAU));_sm.compose(_sp,_sq,_ss.set(r,1,r*(.7+Math.random()*.5)));fxSplats.setMatrixAt(spI,_sm);spI=(spI+1)%SPN;fxSplats.count=Math.min(SPN,fxSplats.count+1);fxSplats.instanceMatrix.needsUpdate=true}

// ---- oil on your goggles
const fxWet=(()=>{const cv=document.createElement('canvas');cv.width=640;cv.height=360;cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;opacity:0';cv.setAttribute('aria-hidden','true');document.getElementById('hud').before(cv);return cv})();
let fxWetness=0,fxDrop=0;
function fxWetTick(dt,spray){const g=fxWet.getContext('2d');
  if(spray>0){fxWetness=Math.min(1,fxWetness+spray*dt*.9);if((fxDrop-=dt*spray)<0){fxDrop=.07;const x=Math.random()*640,y=Math.random()*360;if(Math.hypot((x-320)/320,(y-180)/180)>.45){const r=3+Math.random()**2*20;g.fillStyle='rgba(14,9,10,.86)';g.beginPath();for(let i=0;i<=16;i++){const a=i/16*TAU,q=r*(.65+Math.random()*.6);g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q*.85)}g.fill();for(let i=0;i<5;i++){g.beginPath();g.arc(x+(Math.random()-.5)*r*4,y+(Math.random()-.5)*r*4,r*.16*Math.random()+1,0,TAU);g.fill()}g.beginPath();g.moveTo(x-r*.3,y);g.quadraticCurveTo(x-r*.05,y+r,x,y+r*(1.8+Math.random()*2.4));g.quadraticCurveTo(x+r*.08,y+r,x+r*.3,y);g.fill()}}}
  else if(fxWetness>0){fxWetness=Math.max(0,fxWetness-dt*.22);if(!fxWetness)g.clearRect(0,0,640,360)}
  const o=(mode==='play'?Math.min(.85,fxWetness*1.4):0).toFixed(2);if(fxWet.style.opacity!==o)fxWet.style.opacity=o}

// ---- pools and gushers
function showOil(p){if(p.mesh)return;const g=new THREE.CircleGeometry(p.rx+.4,40);g.rotateX(-Math.PI/2);p.mesh=new THREE.Mesh(g,oilMat);p.mesh.position.set(p.x,p.oil,p.z);p.mesh.receiveShadow=true;scene.add(p.mesh)}
// The gusher costs no particles from the shared pool: a liquid column and its drops are moved by the graphics card.
const FXNOISE=`float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const fxColGeo=(n=>{const c=new THREE.CylinderGeometry(1,1,1,32,72,true);c.translate(0,.5,0);const g=new THREE.InstancedBufferGeometry();g.index=c.index;g.setAttribute('position',c.attributes.position);
  g.setAttribute('strand',new THREE.InstancedBufferAttribute(Float32Array.from({length:n},(_,i)=>i),1));g.instanceCount=n;return g})(22);
const fxDropGeo=(n=>{const g=new THREE.InstancedBufferGeometry(),s=new Float32Array(n*4);for(let i=0;i<n*4;i++)s[i]=Math.random();g.setAttribute('position',pgeo.attributes.position);g.setIndex(pgeo.index);g.setAttribute('seed',new THREE.InstancedBufferAttribute(s,4));g.instanceCount=n;return g})(7000);
function fxGusherMake(){const U={H:{value:20},base:{value:0},top:{value:0},v:{value:1},at:{value:new THREE.Vector3()}};
  // the column: a churning tube of crude that tears apart towards the top
  const col=new THREE.Mesh(fxColGeo,new THREE.ShaderMaterial({uniforms:Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog),pU,U),fog:true,side:THREE.DoubleSide,
    vertexShader:`#include <fog_pars_vertex>
attribute float strand;uniform float H,time,v,base,top;varying vec3 vp,o,nv;varying float y,thin;${FXNOISE}
float hs(float n){return fract(sin(strand*91.7+n*47.3)*43758.5453);}
vec3 sway(float a,float f){return vec3(sin(a*.35-time*3.1)*f*f*1.1,a,cos(a*.29-time*2.3)*f*f*.9);}
vec3 surfAt(float an,float yy){vec2 d=vec2(sin(an),cos(an));
  if(strand<.5){ // the core: boiling, thinning as it gives itself away to the strands
    float a=yy*H,n1=vn(vec3(d*1.6,a*.55-time*7.)),n2=vn(vec3(d*3.2,a*1.15-time*13.)),n3=vn(vec3(d*6.5,a*2.3-time*20.));
    float r=(.5+(n1-.5)*(1.+yy*.9)+(n2-.5)*.7+(n3-.5)*.3)*(1.-.68*smoothstep(.45,.98,yy))*(.55+.45*v)*smoothstep(1.02,.9,yy);
    float g=a-(top-base);r+=(.05+1.1*n2*n2+(n3-.5)*1.5)*exp(-g*g*1.6)*v;
    return sway(a,yy)+vec3(d.x,0.,d.y)*max(r,.02);}
  // a ligament: leaves the core, arcs out, sags, and beads into lumps before it ends
  float mouth=(top-base)/H,rate=.9+.8*hs(3.),turn=floor(hs(2.)+time*rate),life=fract(hs(2.)+time*rate),s0=mouth+(.88-mouth)*fract(hs(1.)+turn*.618),an0=hs(4.)*6.2832+turn*2.4;
  float a0=s0*H,len=(2.+3.*hs(5.))*v,k=yy,out_=(.15+.7*hs(6.))*(.3+life)*v;vec2 dir=vec2(sin(an0),cos(an0));
  float rise=life*len*3.+k*len*(1.-life*.3);
  vec3 c=sway(a0,s0)+vec3(dir.x*(.35+(life+k*.5)*out_),rise-(life+k)*(life+k)*1.3,dir.y*(.35+(life+k*.5)*out_));
  c.x+=sin(k*7.-time*11.+strand)*.3*k;c.z+=cos(k*8.-time*12.+strand)*.3*k;
  float bead=vn(vec3(d*1.7,k*len*1.9-time*14.+strand*7.));
  float r=(.1+.17*hs(7.))*sin(3.1416*clamp(k*.93+.04,0.,1.))*(2.2*smoothstep(.3,.8,bead))*(1.-life*life*.6)*v;
  return c+vec3(d.x,0.,d.y)*max(r,.004);}
void main(){y=position.y;thin=strand<.5?0.:1.;float an=atan(position.x,position.z);vec2 d=vec2(sin(an),cos(an));float a=y*H+strand*13.;
  vec3 p=surfAt(an,y),pa=surfAt(an+.09,y),pb=surfAt(an,y+.008);nv=normalMatrix*cross(pa-p,pb-p);
  o=vec3(d*(1.+y),a-time*13.);vec4 mvPosition=modelViewMatrix*vec4(p,1.);vp=mvPosition.xyz;
  #include <fog_vertex>
  gl_Position=projectionMatrix*mvPosition;}`,
    fragmentShader:`#include <fog_pars_fragment>
${FXLIGHT}uniform float time;varying vec3 vp,o,nv;varying float y,thin;${FXNOISE}
void main(){float tear=vn(o*vec3(3.,3.,1.1))*.65+vn(o*vec3(8.,8.,3.))*.35;// holes drawn out along the flow, more of them higher up and towards a strand's end
  float run=vn(o*vec3(5.,5.,.7))*.6+tear*.4;if(run<(thin>.5?0.:smoothstep(.08,.85,y)*.74))discard;
  if(thin<.5&&vn(o*vec3(4.,4.,.9)+23.)<smoothstep(.06,.34,y)*.95)discard;
  vec3 e=normalize(-vp);vec3 n=normalize(nv);if(dot(n,e)<0.)n=-n;
  vec3 b=vec3(vn(o*5.)-.5,vn(o*5.+9.)-.5,vn(o*5.+17.)-.5);n=normalize(n+b*.45);
  // frayed outline: the skin seen edge-on breaks into ligaments and spray
  if(vn(o*vec3(9.,9.,2.6))*.7+vn(o*vec3(21.,21.,7.))*.3>.2+1.25*abs(dot(n,e))+(fract(sin(dot(gl_FragCoord.xy+fract(time*7.3)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.5)discard;
  vec3 rf=reflect(-e,n);float fr=.045+.955*pow(1.-clamp(dot(n,e),0.,1.),5.);
  vec3 sky=mix(gndC,skyC,smoothstep(-.3,.4,rf.y))*.28;
  vec3 c=vec3(.011,.007,.006)*(skyC*.5+sunC*max(dot(n,sunV),0.)*.318)+sky*fr+sunC*(pow(max(dot(rf,sunV),0.),90.)*.5+pow(max(dot(rf,sunV),0.),12.)*.04);
  c+=vec3(.5,.2,.04)*sunC*pow(clamp(dot(-e,sunV),0.,1.),3.)*smoothstep(.45,.9,tear)*(.08+y*.25);
  float froth=smoothstep(.42,.72,vn(o*vec3(3.6,3.6,1.3)+4.)*.6+vn(o*vec3(13.,13.,5.))*.4)*(.65+.35*smoothstep(.15,.75,max(y,thin*.5)));
  vec3 matte=vec3(.085,.05,.03)*(sunC*(.25+.75*max(dot(n,sunV),0.))*.318+skyC*.3+sunC*pow(clamp(dot(-e,sunV),0.,1.),2.)*.3);
  float low=thin>.5?0.:1.-smoothstep(.04,.2,y);if(low>0.&&vn(o*vec3(8.,8.,5.)+31.)<low*.62)discard;
  c=mix(c,matte*.8,max(froth*.7,low*.55));
  // lumps have a body: mottled, lit round from the sun's side, and sunk in the mist higher up
  float high=smoothstep(.3,.85,max(y,thin*.6)),mot=vn(o*vec3(6.,6.,4.)+11.);
  c+=vec3(.05,.03,.019)*(sunC*.318*pow(clamp(dot(n,sunV)*.5+.5,0.,1.),2.)+skyC*(.12+.18*clamp(n.y,0.,1.)))*(.1+1.8*mot*mot)*(.15+high);
  c=mix(c,vec3(.085,.056,.04)*(skyC*.7+sunC*.2),high*.28*(1.-.6*abs(dot(n,e))));
  gl_FragColor=vec4(c,1.);
  ${FXOUT}}`}));
  col.frustumCulled=false;
  // drops: thrown from the crown and sides, then falling as rain
  const drops=new THREE.Mesh(fxDropGeo,fxMat(`#include <fog_pars_vertex>
attribute vec4 seed;uniform float H,time,v,base,top;uniform vec3 at;${FXLIGHT}
varying vec2 q;varying vec3 sunL,skyL,gndL;varying float al,dist,size_,tint,clot,lng;
${FXQUAD}
float hh(float n){return fract(sin(n*91.345+4.7)*47453.5453);}
void main(){float a=seed.z*6.2832,lo=top-base,rise=max(H-lo,4.),size,age;float st=.085;vec3 p,vel;tint=smoothstep(.45,1.,fract(seed.w*29.+seed.z*3.));clot=0.;
  if(seed.y<.6){ // the jet comes in gobs: one heave throws a clump at its own angle, it slows, spreads and falls back
    float gi=floor(seed.x*30.),ph=(floor(hh(gi)*7.)+hh(gi+.3)*.35)/7.,L=4.,turn=floor(time/L+ph),id=gi+turn*37.;
    age=fract(time/L+ph)*L-fract(seed.w*13.)*fract(seed.w*13.)*.34;
    float born=(turn-ph)*L,heave=.5+.5*sin(born*4.1)*sin(born*1.7+2.),G=14.,v0=sqrt(2.*G*rise*(.45+.45*heave+.2*hh(id+1.)));
    float tilt=.015+.2*hh(id+2.)*hh(id+2.),az=hh(id+3.)*6.2832,vj=v0*(1.+(fract(seed.z*19.)-.5)*.12);
    vec2 hv=vec2(cos(az),sin(az))*v0*tilt+vec2(cos(a),sin(a))*(.15+1.1*seed.w*seed.w*seed.w)+vec2(.5,.2),m=vec2(cos(a),sin(a))*(.1+.55*sqrt(fract(seed.w*7.)));
    p=at+vec3(m.x+hv.x*age,lo+vj*age-.5*G*age*age,m.y+hv.y*age);vel=vec3(hv.x,vj-G*age,hv.y);
    float fall=smoothstep(v0/G*.8,2.*v0/G,age);
    size=(.09+.2*pow(fract(seed.z*7.),2.))*(.8+.7*min(age,2.))*(.6+.4*v);
    al=step(0.,age)*(.96-.62*fall)*v;st=mix(.085,.07,fall);size*=1.-.8*fall;tint=max(tint*.6,fall*.35);
  }
  else if(seed.y<.8){ // the dense stream at the mouth, swelling and pinching as it goes up
    float t=fract(seed.x+time*(20.+8.*seed.w)/rise),h=lo+t*rise*.72,beat=smoothstep(.2,.8,.5+.5*sin(h*1.7-time*19.+sin(h*.61-time*5.)*2.));
    float r=(.15+.55*beat+.45*t+1.1*exp(-t*t*220.))*pow(fract(seed.w*5.3),.65)*v;vec2 d=vec2(cos(a),sin(a));
    p=at+vec3(d.x*r+sin(h*.35-time*3.1)*t*.6,h,d.y*r+cos(h*.29-time*2.3)*t*.5);vel=vec3(d.x*(1.+5.*t),20.,d.y*(1.+5.*t));
    size=(.14+.26*pow(fract(seed.z*7.),2.))*(.75+.6*beat);al=(1.-smoothstep(.6,1.,t))*(.98-.3*t)*v;age=1.;tint*=.35;}
  else if(seed.y<.88){ // splash: what comes down bursts off the ground around the hole
    float life=.55+.6*seed.w,c=time/life+seed.x,turn=floor(c);age=fract(c)*life;
    float q_=1.2+6.*hh(turn+seed.z*57.)*v,az=hh(turn+seed.w*83.)*6.2832;vec2 o=vec2(cos(az),sin(az))*q_,d=vec2(cos(a),sin(a))*(.6+2.4*fract(seed.w*17.));
    float up=1.5+4.*fract(seed.z*23.)*fract(seed.z*23.);
    p=at+vec3(o.x+d.x*age,lo+up*age-4.9*age*age,o.y+d.y*age);vel=vec3(d.x,up-9.8*age,d.y);size=.04+.14*pow(fract(seed.x*31.),3.);al=.95*v*step(lo-.02,p.y)*(1.-.5*age/life);tint*=.4;}
  else{ // fine rain flung wide from the head
    float life=1.6+seed.x*2.2;age=fract(seed.w+time/life)*life;float spread=fract(seed.x*47.),out_=(1.+spread*spread*7.)*v,up=(-1.+fract(seed.z*13.)*8.)*v;
    float y0=lo+rise*(.6+.4*fract(seed.w*7.));
    vel=vec3(cos(a)*out_+.5,up-9.*age,sin(a)*out_+.2);p=at+vec3((cos(a)*out_+.5)*age,y0+up*age-4.5*age*age,(sin(a)*out_+.2)*age);
    st=.05;size=.012+.022*pow(fract(seed.x*31.),4.);al=min(1.,age*6.)*.45*step(lo,p.y);}
  lng=smoothstep(.02,.075,st);
  vec4 mvPosition=viewMatrix*vec4(p,1.);mat2 R;fxQuad(mvPosition,vel,size,0.,clot>0.?st*.4:st,q,R);dist=-mvPosition.z;size_=size;
  al*=clamp((dist-.3)/.8,0.,1.);sunL=sunC;skyL=skyC;gndL=gndC;
  #include <fog_vertex>
  gl_Position=al>0.?projectionMatrix*mvPosition:vec4(2.,2.,2.,1.);}`,
    `#include <fog_pars_fragment>
${FXLIGHT}${FXDEPTH}varying vec2 q;varying vec3 sunL,skyL,gndL;varying float al,dist,size_,tint,clot,lng;
float cn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec2(1.,57.)))*43758.5453);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
void main(){float k=size_*900.,wob=sin(q.y*9.+k)*.13+sin(q.y*23.+k*1.7)*.07,wide=.55+.45*sin(q.y*14.+k*.6);
  float d=length(vec2((q.x*2.+wob)/max(wide,.3),q.y*2.));
  float a=smoothstep(1.,.35,d)*smoothstep(-1.,.3,q.y*2.);
  if(lng<1.){float m=length(q*2.)*(.75+.8*cn(q*5.+size_*900.));a=mix(smoothstep(1.,.65,m),a,lng);d=min(d,m);}
  if(clot>0.){// torn mass: holes and a frayed rim, finer towards the tail
    float m=cn(q*vec2(7.,4.)+clot)*.6+cn(q*vec2(19.,9.)+clot*3.)*.4;d=length(q*2.);a=smoothstep(.0,.16,m-.2-.75*d*d-.18*max(-q.y,0.))*.95;}
  a*=al*fxFade(dist,.25);if(a<.01)discard;
  vec3 n=normalize(vec3(q.x*2.,q.y*.8,sqrt(max(.03,1.-q.x*q.x*4.))));vec3 rf=reflect(vec3(0.,0.,-1.),n);
  gl_FragColor=vec4(vec3(.012,.008,.006)*skyL+mix(gndL,skyL,clamp(rf.y*.5+.5,0.,1.))*(.012+.14*pow(1.-n.z,4.))+sunL*(pow(max(dot(rf,sunV),0.),40.)*.15)+vec3(.42,.17,.04)*sunL*pow(max(-sunV.z,0.),2.)*smoothstep(.3,.95,d)*.25,1.);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.075,.046,.028)*(sunL*.318*(.6+.4*n.z)+skyL*.3),tint);
  ${FXOUT}
  gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`,U));
  drops.frustumCulled=false;drops.renderOrder=6;scene.add(col);(fxSoftOn?fxScene:scene).add(drops);drops.material.depthTest=!fxSoftOn;fxMoved.push(drops);
  return{col,drops,U,p:null}}
const fxGushers=[fxGusherMake(),fxGusherMake()];for(const g of fxGushers)g.col.visible=g.drops.visible=false;
function gushTick(dt){let spray=0;const R=Math.random;
  // fewer drops on a weak computer: they are picked at random, so every part of the gusher thins alike
  const low=typeof gfx!=='undefined'&&gfx.level==='low';fxDropGeo.instanceCount=low?2400:7000;fxColGeo.instanceCount=1;
  for(const g of fxGushers)if(g.p&&!(g.p.gush>0)){g.p=null;g.col.visible=g.drops.visible=false}
  for(const p of POCKETS)if(p.gush>0){p.gush-=dt;const[x,z]=p.hole,v=clamp(p.gush/3,.3,1),H=(p.top-p.oil)+21*v,D=Math.hypot(x-pl.x,z-pl.z);
    let g=fxGushers.find(g=>g.p===p)||fxGushers.find(g=>!g.p);
    if(g&&p.gush>0){g.p=p;g.col.visible=g.drops.visible=D<220;g.col.position.set(x,p.oil,z);g.col.scale.set(1,1,1);g.U.H.value=H;g.U.base.value=p.oil;g.U.top.value=p.top;g.U.v.value=v;g.U.at.value.set(x,p.oil,z)}
    if(D<150){const n=dt*(low?36:60),crest=p.oil+H;
      // oily mist torn off the crown: thrown out, sinking and blown downwind, thin enough to see the sun through
      if(R()<.6*n){const a=R()*TAU,q=2.5+R()*6;part(x+Math.cos(a)*.6,crest-1-R()*4,z+Math.sin(a)*.6,Math.cos(a)*q+2.5,1+R()*4,Math.sin(a)*q+1,3+R()*2,.6,5.2,R()<.5?'#33261f':'#5a4636',.2,1.8,1)}
      // the upper jet dissolves into a brown haze the sun shines into
      if(R()<.5*n){const h=p.top+(.45+R()*.6)*(crest-p.top);part(x+(R()-.5)*2.5,h,z+(R()-.5)*2.5,(R()-.5)*3+1.6,R()*3,(R()-.5)*3+.6,2.4+R()*1.6,.8,4.4,R()<.5?'#4b3b31':'#65534a',.17,1,1)}
      // fine pale spray wrapped round the jet, where the sun gets through it
      if(R()<.3*n){const a=R()*TAU,h=p.top+R()*R()*(crest-p.top)*.7;part(x+Math.cos(a)*1.2,h,z+Math.sin(a)*1.2,Math.cos(a)*1.4+.6,1.5+R()*3,Math.sin(a)*1.4,1.3,.5,2.4,'#8c725a',.17,2,1)}
      if(R()<.8*n){const a=R()*TAU,h=p.top+1+R()*(crest-p.top)*.7;part(x+Math.cos(a)*.8,h,z+Math.sin(a)*.8,Math.cos(a)*.9+.5,2+R()*3,Math.sin(a)*.9,1.4,.7,3.2,R()<.5?'#4b3b31':'#65534a',.32,2,1)}
      if(R()<.6*n){const a=R()*TAU;part(x+Math.cos(a)*.8,p.top+.35,z+Math.sin(a)*.8,Math.cos(a)*2.2,.8+R()*1.6,Math.sin(a)*2.2,1,.35,1.5,R()<.5?'#1c130e':'#2e231b',.34,3,1)}
      if(R()<.5*n){const a=R()*TAU,h=p.top+.5+R()*R()*(crest-p.top)*.6;part(x+Math.cos(a)*.3,h,z+Math.sin(a)*.3,Math.cos(a)*.5+.3,4+R()*4,Math.sin(a)*.5,.9,.7,2.2,R()<.6?'#1f1611':'#3a2b21',.5,0,1)}
      if(R()<.55*n){const a=R()*TAU,q=2+R()*4.5,h=p.top+(.3+R()*.6)*(crest-p.top);part(x+Math.cos(a)*q+1,h,z+Math.sin(a)*q,Math.cos(a)*1.2+.6,-2.5-R()*3,Math.sin(a)*1.2,2.2,.9,3.4,R()<.5?'#4a382c':'#6b584a',.2,1,1)}
      // spray sheeting off the column
      if(R()<.4*n){const a=R()*TAU,h=p.top+R()*(crest-p.top)*.8;part(x+Math.cos(a)*.9,h,z+Math.sin(a)*.9,Math.cos(a)*1.6+.8,1+R()*3,Math.sin(a)*1.6,1.6,.6,2.4,'#1d1512',.34,2.5,1)}
      if(R()<.16*n){const a=R()*TAU;part(x+Math.cos(a)*2.1,p.top+.15,z+Math.sin(a)*2.1,Math.cos(a)*3.4,.2,Math.sin(a)*3.4,1.7,.5,1.9,'#7a5c44',.2,.4,1)}
      for(let i=0;i<n;i++)if(R()<.8){const a=R()*TAU,q=Math.pow(R(),.7)*9*v,sx=x+Math.cos(a)*q,sz=z+Math.sin(a)*q;fxSplat(sx,surf(sx,sz),sz,.12+R()*R()*.6)}}
    if(p.gush>1&&D<20)shake=Math.max(shake,.22);
    if(D<9&&pl.y>p.top-6)spray=Math.max(spray,(1-D/9)*v+.2)}
  else{const g=fxGushers.find(g=>g.p===p);if(g){g.p=null;g.col.visible=g.drops.visible=false}}
  fxWetTick(dt,spray)}
// the moment of the strike: rock, dust and the first black burst
hook('breach',p=>setTimeout(()=>{const h=p.hole;if(!h)return;const[x,z]=h,y=surf(x,z);burst(x,y+.5,z,70,{c:'#4a3326',v:8,vy:9,l:1.8,s:.17,k:0});burst(x,y+.3,z,16,{c:'#a8835f',v:5,l:2.8,s:.9,s2:2.8,a:.34,g:.5,k:1});burst(x,y+1,z,60,{c:'#120c0d',v:7,vy:14,l:2.6,s:.3,k:3});},0));
// digging raises dust the colour of the rock; hard rock and seams throw sparks
hook('dig',(x,y,z,r)=>{if(r>3){burst(x,y,z,22,{c:'#9a8266',v:4,l:2.8,s:1.1,s2:3.2,a:.55,g:.2,k:1});return}const li=layerAt(x,y,z),l=LAYERS[li],pale='#'+_dc.set(l.c).lerp(_dw,.28).getHexString(),up=surf(x,z)-y<1.2;
  burst(x,y+.15,z,5,{c:pale,v:.9,vy:up?.5:0,l:1.9,s:.45,s2:1.9,a:.62,g:.25,k:1});burst(x,y+.1,z,3,{c:l.c,v:1.8,l:1,s:.25,s2:.9,a:.6,g:.8,k:1});
  burst(x,y+.1,z,9,{c:l.c,v:2.1,vy:up?1.6:0,l:.8,s:.045,a:1,g:12,k:0});
  if((li>=5||(li===4&&Math.random()<.35))&&!POCKETS.some(p=>p.gush>0))burst(x,y,z,9,{c:'#ffc061',v:6,l:.35,s:.08,k:2,g:14})});
const _dc=new THREE.Color(),_dw=new THREE.Color('#d9b48a');
// the buggy's wake: a tall tail of dust that hangs well behind, and grit thrown off the back wheels
let fxWake=0;
function fxWakeTick(dt){if(typeof veh!=='object'||!veh.on||!veh.gr)return;const v=Math.hypot(veh.vx,veh.vz);if(v<3.5||Math.hypot(veh.x-camera.position.x,veh.z-camera.position.z)>120)return;
  const wet=typeof wx==='object'?wx.wet||0:0;if(wet>.35)return;const fx=-Math.sin(veh.yaw),fz=-Math.cos(veh.yaw),dir=veh.vx*fx+veh.vz*fz<0?-1:1,R=Math.random;
  for(fxWake+=dt*v*.9*(1-wet*2);fxWake>=1;fxWake--){const side=R()<.5?-1:1,x=veh.x-fx*1.7*dir-fz*side*.9,z=veh.z-fz*1.7*dir+fx*side*.9,y=surf(x,z);if(Math.abs(y-veh.y)>2)continue;
    part(x,y+.35,z,veh.vx*.18+(R()-.5)*1.6,.5+R()*1.1,veh.vz*.18+(R()-.5)*1.6,2.6+R()*1.8,.55,2.6+v*.12,R()<.5?'#c6a47c':'#b08e68',.34*clamp((v-3)/7,0,1),.05,1);
    if(R()<.7)part(x,y+.15,z,veh.vx*.35+(R()-.5)*3,1+R()*v*.22,veh.vz*.35+(R()-.5)*3,.8,.05+R()*.07,.03,'#7a5c42',1,12,0)}}
hook('late',fxWakeTick);

// ---- machine beats: a small effect where the work happens (fire('beat',b,kind), sounds in audio.js)
// The spot is the model's own model.beat[kind] = [x,y,z] if it names one; otherwise a height that suits the kind.
const FXBEAT={press:[0,1,0],hit:[0,.7,0],pour:[0,1.3,0],spark:[0,1.4,0],hiss:[0,1.9,0],clunk:[0,.3,0]};
const fxBeatLast=new Map();
// where each machine does its work, taken from the moving parts in models.js
const FXSPOT={maker:{press:[0,1.6,0]},assembler:{press:[0,1.8,0],spark:[.28,1.8,.2]},miner:{hit:[0,.5,0]},
  smelter:{pour:[1.4,1.4,1.4],clunk:[-1.2,4.3,0]}};
function fxBeat(b,kind){if(!b)return;const D=Math.hypot(b.x-camera.position.x,b.y-camera.position.y,b.z-camera.position.z);if(!(D<40))return;
  // one machine, one puff per tenth of a second whatever fires at it
  const key=b.id+kind,was=fxBeatLast.get(key);if(was!==undefined&&pU.time.value-was<.1&&pU.time.value>=was)return;fxBeatLast.set(key,pU.time.value);
  const own=typeof MC==='object'&&MC[b.type]?.beat?.[kind]||FXSPOT[b.type]?.[kind],o=own||FXBEAT[kind];if(!o)return;
  // without its own spot, on the side of the machine you are looking at: the middle would hide it inside the model
  const d=typeof BUILD==='object'&&BUILD[b.type],half=Math.max(.6,Math.max(d?.w||2,d?.d||2)/2),dx=camera.position.x-b.x,dz=camera.position.z-b.z,k=own?0:(half+.15)/(Math.hypot(dx,dz)||1),
  p=own&&typeof local==='function'?local(b,o):{x:b.x+dx*k,y:b.y+o[1],z:b.z+dz*k},{x,y,z}=p,R=Math.random,
    few=typeof gfx!=='undefined'&&gfx.level==='low'||D>22?.5:1,N=n=>Math.max(1,n*few|0),
    rock=b.type==='miner'||b.type==='rig';
  if(kind==='press'){for(let i=0;i<N(7);i++){const a=i/7*TAU+R();part(x+Math.cos(a)*.7,b.y+.15,z+Math.sin(a)*.7,Math.cos(a)*1.9,.25,Math.sin(a)*1.9,.8,.25,1,'#b9a488',.4,.1,1)}// sparks leave from the rim of the die: from the middle the work itself hides them
    for(let i=0;i<N(12);i++){const a=i/12*TAU+R()*.5,c=Math.cos(a),n=Math.sin(a),v=2.5+R()*2.5;part(x+c*.6,y+.05,z+n*.6,c*v,.4+R()*1.6,n*v,.3+R()*.15,.2,.1,'#ffcf7a',1,12,2)}}
  else if(kind==='hit'){if(rock){burst(x,y,z,N(4),{c:'#a8835f',v:1.1,l:1,s:.3,s2:1.2,a:.45,g:.3,k:1});burst(x,y,z,N(8),{c:'#8a6a4a',v:2.6,vy:1.2,l:.6,s:.05,g:13,k:0})}
    else burst(x,y,z,N(9),{c:'#ffd58a',v:4,vy:1.6,l:.42,s:.19,k:2,g:14})}
  else if(kind==='pour'){const hot=b.type==='smelter';for(let i=0;i<N(8);i++)part(x+(R()-.5)*.12,y-i*.07,z+(R()-.5)*.12,(R()-.5)*.25,-1.4-R(),(R()-.5)*.25,.45,hot?.18:.1,.08,hot?'#ffab3d':'#1a130f',1,6,hot?2:3);
    if(hot)part(x,y-.2,z,0,0,0,.35,.75,.5,'#ff9a30',.85,0,2);
    if(hot)burst(x,y-.7,z,N(4),{c:'#ffd58a',v:1.8,l:.25,s:.04,k:2,g:10})}
  else if(kind==='spark'){burst(x,y,z,N(14),{c:'#bfe0ff',v:3.8,l:.35,s:.17,k:2,g:8});part(x,y,z,0,0,0,.09,.5,.5,'#9fc4ff',1,0,2);part(x,y,z,0,0,0,.14,1.1,1.1,'#6f9cff',.9,0,2)}
  else if(kind==='hiss'){for(let i=0;i<N(6);i++){const a=R()*TAU;part(x,y,z,Math.cos(a)*(.3+R()*.5),.8+R()*1.2,Math.sin(a)*(.3+R()*.5),.7+R()*.4,.15,.9,'#e4e0d8',.4,-.3,1)}}
  else if(kind==='clunk')burst(x,y,z,N(3),{c:'#a89478',v:.7,l:.7,s:.18,s2:.7,a:.35,g:.2,k:1})}
hook('beat',fxBeat);
// a building set down, or taken away, kicks dust out from under its edges
const fxGroundPuff=(b,a)=>{if(!b||b.pts)return;const d=typeof BUILD==='object'&&BUILD[b.type],w=(d?.w||1)/2,h=(d?.d||1)/2,n=clamp(Math.round((w+h)*4),6,22);
  for(let i=0;i<n;i++){const t=i/n*TAU,x=b.x+Math.cos(t)*(w+.1),z=b.z+Math.sin(t)*(h+.1);part(x,b.y+.12,z,Math.cos(t)*(1.2+w*.3),.35,Math.sin(t)*(1.2+h*.3),.9,.3,1.3,'#b9a488',a,.15,1)}};
hook('placed',b=>fxGroundPuff(b,.45));hook('removed',b=>fxGroundPuff(b,.3));
hook('crate',c=>{if(!c)return;burst(c.x,c.y+.4,c.z,14,{c:'#9c7a4e',v:3.4,vy:2,l:1,s:.09,g:11,k:0});burst(c.x,c.y+.2,c.z,10,{c:'#b9a488',v:1.6,l:1.1,s:.5,s2:1.6,a:.4,g:.2,k:1})});

// ---- the light the effects stand in
const _fxv=new THREE.Vector3();
hook('late',dt=>{if(++fxIdle>3)fxSoft(false);pU.time.value=(pU.time.value+dt)%600;pU.lamp.value=pl.lamp?1:0;
  camera.updateMatrixWorld();_fxv.copy(sun.position).sub(sun.target.position).normalize();pU.sunV.value.copy(_fxv).transformDirection(camera.matrixWorldInverse);
  pU.sunC.value.copy(sun.color).multiplyScalar(sun.visible?sun.intensity:0);
  if(typeof hemi!=='undefined'&&hemi.intensity>.02){pU.skyC.value.copy(hemi.color).multiplyScalar(hemi.intensity);pU.gndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity)}
  else{const day=1-skyU.night.value;pU.skyC.value.copy(skyU.top.value).lerp(skyU.hor.value,.5).multiplyScalar(.3+1.3*day);pU.gndC.value.setRGB(.3,.21,.14).multiplyScalar(.15+day)}
  // smoke and steam must not glow in the dark
  const dim=1-.65*skyU.night.value;pU.sunC.value.multiplyScalar(dim);pU.skyC.value.multiplyScalar(dim);pU.gndC.value.multiplyScalar(dim)});

// ---- scan ring
const ring=new THREE.Mesh(new THREE.SphereGeometry(1,40,24),new THREE.MeshBasicMaterial({color:'#7fe8df',transparent:true,opacity:.2,wireframe:true,depthWrite:false}));ring.visible=false;scene.add(ring);
function ringTick(dt){if(ring.visible){ring.t+=dt;ring.scale.setScalar(1+ring.t*70);ring.material.opacity=.22*(1-ring.t/1.6);if(ring.t>1.6)ring.visible=false}}
