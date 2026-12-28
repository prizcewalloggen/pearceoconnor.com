// Renderer, sky dome and lights.
let mode='title',shake=0,noLock=false,T=0;
const cvs=document.getElementById('view');
const renderer=new THREE.WebGLRenderer({canvas:cvs,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(74,1,.08,900);scene.add(camera);camera.rotation.order='YXZ';
const fog=scene.fog=new THREE.FogExp2('#e8c9a0',.0052);
// Two shadow cascades from one sun: `sun` covers the ground around the player finely (with contact hardening),
// `sunFar` only lends its wider shadow map (it emits no light). The shader chunks are patched before anything compiles.
THREE.ShaderChunk.shadowmap_pars_fragment+=`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
float csmNear(vec3 c){
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,sum=0.,n=0.;
  for(int i=0;i<8;i++){float r=sqrt((float(i)+.5)/8.)*.0042,t=a+float(i)*2.39996;float d=unpackRGBAToDepth(texture2D(directionalShadowMap[0],c.xy+vec2(cos(t),sin(t))*r));if(d<c.z){sum+=d;n+=1.;}}
  if(n<.5)return 1.;
  float pen=clamp((c.z-sum/n)*219.*.018/48.,.00055,.0045),lit=0.;
  for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.)*pen,t=a+float(i)*2.39996;lit+=step(c.z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],c.xy+vec2(cos(t),sin(t))*r)));}
  return lit/12.;}
float csmShadow(){
  vec3 c=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;c.z-=.00022;
  float edge=max(abs(c.x-.5),abs(c.y-.5)),w=c.z<=1.?1.-smoothstep(.41,.49,edge):0.;
  float far=w<1.?getShadow(directionalShadowMap[1],vec2(2048.),-.0006,1.,vDirectionalShadowCoord[1]):1.;
  return w>0.?mix(far,csmNear(c),w):far;}
#endif
`;
THREE.ShaderChunk.lights_fragment_begin=THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= [^;]*directionalShadowMap\[ i \][^;]*;/,m=>`
		#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color *= ( directLight.visible && receiveShadow ) ? csmShadow() : 1.0;
		#else
		${m}
		#endif`);
const sun=new THREE.DirectionalLight('#fff',3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{near:1,far:220});sun.shadow.bias=-.0003;sun.shadow.normalBias=.035;scene.add(sun,sun.target);
const sunFar=new THREE.DirectionalLight('#000',0);sunFar.castShadow=true;sunFar.shadow.mapSize.set(2048,2048);Object.assign(sunFar.shadow.camera,{near:1,far:320});sunFar.shadow.normalBias=.16;sunFar.shadow.autoUpdate=false;scene.add(sunFar,sunFar.target);
// half-widths of the two shadow boxes; post.js changes them with the quality level
const csm={near:24,far:90,two:true,tick:0};
function csmSet(two,size,near,far){csm.two=two;csm.near=near;csm.far=far;sunFar.castShadow=two;
  for(const[l,h]of[[sun,near],[sunFar,far]]){if(l.shadow.mapSize.x!==size){l.shadow.mapSize.set(size,size);l.shadow.map?.dispose();l.shadow.map=null}Object.assign(l.shadow.camera,{left:-h,right:h,top:h,bottom:-h});l.shadow.camera.updateProjectionMatrix()}
  sunFar.shadow.needsUpdate=true}
const hemi=new THREE.HemisphereLight('#bcd9e6','#a07850',1.7);scene.add(hemi);
const amb=new THREE.AmbientLight('#8a96a8',.1);scene.add(amb);
const head=new THREE.SpotLight('#ffe9c4',0,40,.74,.9,1.5);head.position.set(.75,.1,.85);head.target.position.set(0,-.1,-5);camera.add(head,head.target);
{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),gr=x.createRadialGradient(128,128,0,128,128,128);
  for(const[k,v]of[[0,255],[.16,245],[.24,150],[.42,112],[.5,128],[.56,96],[.8,60],[1,0]])gr.addColorStop(k,`rgb(${v},${v},${v})`);x.fillStyle=gr;x.fillRect(0,0,256,256);const t=new THREE.CanvasTexture(c);head.map=t}
// light thrown back by whatever the headlamp hits: a soft source just in front of that surface
const spill=new THREE.PointLight('#c99a74',0,14,1.7);scene.add(spill);
const lampL=[0,1,2,3].map(()=>{const l=new THREE.PointLight('#ffdca0',0,22,1.5);scene.add(l);return l});
makeMats();makeTerrainMat();
// set by weather.js: how much dust or rain is in the air (0..1)
const wxSky={dust:0,rain:0};
// ---- the atmosphere: single scattering through air (Rayleigh) and dust (Mie), worked out once per sun move
const ATM={Rg:6360e3,Ra:6460e3,bR:[5.8e-6,13.5e-6,33.1e-6],bM:24e-6,hR:8000,hM:1200,g:.76,E:17};
const atmoRT=new THREE.WebGLRenderTarget(192,108,{type:THREE.HalfFloatType,depthBuffer:false});atmoRT.texture.wrapS=atmoRT.texture.wrapT=THREE.ClampToEdgeWrapping;
const atmoMat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{sunE:{value:.5},mie:{value:1}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 v;uniform float sunE,mie;
const float Rg=6360e3,Ra=6460e3,hR=8000.,hM=1200.,PI=3.14159265;const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6);
float far(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
bool ground(vec3 o,vec3 d){float b=dot(o,d),c=dot(o,o)-Rg*Rg,h=b*b-c;return h>0.&&-b-sqrt(h)>0.;}
void main(){float x=v.y*2.-1.,el=sign(x)*x*x*PI*.5,az=v.x*PI,se=asin(clamp(sunE,-1.,1.));
  vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)),s=vec3(cos(se),sin(se),0.),o=vec3(0.,Rg+600.,0.);
  float len=far(o,d,Ra);if(ground(o,d)){float b=dot(o,d),c=dot(o,o)-Rg*Rg;len=-b-sqrt(max(0.,b*b-c));}
  float mu=dot(d,s),pR=3./(16.*PI)*(1.+mu*mu),g=.76,pM=3./(8.*PI)*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)),bM=24e-6*mie;
  vec3 R=vec3(0.),M=vec3(0.),I=vec3(0.);float oR=0.,oM=0.,prev=0.;
  for(int i=1;i<=20;i++){float t=len*pow(float(i)/20.,1.6),ds=t-prev;vec3 q=o+d*(prev+ds*.5);prev=t;float h=length(q)-Rg,dR=exp(-h/hR)*ds,dM=exp(-h/hM)*ds;oR+=dR;oM+=dM;
    if(ground(q,s))continue;float l=far(q,s,Ra),pr=0.,sR=0.,sM=0.;
    for(int j=1;j<=8;j++){float u=l*pow(float(j)/8.,1.6),du=u-pr;float hh=length(q+s*(pr+du*.5))-Rg;pr=u;sR+=exp(-hh/hR)*du;sM+=exp(-hh/hM)*du;}
    vec3 T=exp(-(bR*(oR+sR)+bM*1.1*(oM+sM)));R+=T*dR;M+=T*dM;I+=T*(bR*dR+bM*dM);}
  // the last term stands in for light scattered more than once
  gl_FragColor=vec4(17.*(R*bR*pR+M*bM*pM+I*.022),1.);}`});
const atmoScene=new THREE.Scene(),atmoCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);atmoScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),atmoMat));
// the same model on the processor, for the sun's colour and the colour of haze and fill light
const ray=(oy,dx,dy,r)=>{const b=oy*dy,c=oy*oy-r*r,h=b*b-c;return h<0?-1:-b+Math.sqrt(h)};
function atmoTrans(se,out){const oy=ATM.Rg+600,dy=se,l=ray(oy,0,dy,ATM.Ra),ce=Math.sqrt(Math.max(0,1-se*se));let oR=0,oM=0,pr=0;
  for(let j=1;j<=24;j++){const u=l*Math.pow(j/24,1.6),du=u-pr,t=pr+du*.5,h=Math.hypot(oy+dy*t,ce*t)-ATM.Rg;pr=u;if(h<0)return out.setRGB(0,0,0);oR+=Math.exp(-h/ATM.hR)*du;oM+=Math.exp(-h/ATM.hM)*du}
  return out.setRGB(...ATM.bR.map(b=>Math.exp(-(b*oR+ATM.bM*1.1*oM))))}
const _t=new THREE.Color();
// radiance of the sky towards elevation el, `az` radians round from the sun
function atmoSky(se,el,az,out){const ce=Math.sqrt(Math.max(0,1-se*se)),d=[Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az)],oy=ATM.Rg+600,len=ray(oy,0,d[1],ATM.Ra),mu=d[0]*ce+d[1]*se,g=ATM.g,
    pR=3/(16*Math.PI)*(1+mu*mu),pM=3/(8*Math.PI)*(1-g*g)*(1+mu*mu)/((2+g*g)*Math.pow(1+g*g-2*g*mu,1.5));
  let oR=0,oM=0,prev=0,c=[0,0,0];
  for(let i=1;i<=10;i++){const t=len*Math.pow(i/10,1.6),ds=t-prev,m=prev+ds*.5;prev=t;const qx=d[0]*m,qy=oy+d[1]*m,qz=d[2]*m,r=Math.hypot(qx,qy,qz),h=r-ATM.Rg,dR=Math.exp(-h/ATM.hR)*ds,dM=Math.exp(-h/ATM.hM)*ds;oR+=dR;oM+=dM;
    atmoTrans((qx*ce+qy*se)/r,_t);const T=[_t.r,_t.g,_t.b];for(let k=0;k<3;k++){const v=T[k]*Math.exp(-(ATM.bR[k]*oR+ATM.bM*1.1*oM));c[k]+=v*(ATM.bR[k]*dR*(pR+.022)+ATM.bM*dM*(pM+.022))}}
  return out.setRGB(c[0]*ATM.E,c[1]*ATM.E,c[2]*ATM.E)}

const skyU={lut:{value:atmoRT.texture},sunD:{value:new THREE.Vector3(0,1,0)},sunC:{value:new THREE.Color()},amb:{value:new THREE.Color()},gnd:{value:new THREE.Color()},hz:{value:new THREE.Color()},t:{value:0},night:{value:0},cover:{value:0},dust:{value:0},murk:{value:0},env:{value:0}};
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:skyU,vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;uniform sampler2D lut;uniform vec3 sunD,sunC,amb,gnd,hz;uniform float t,night,cover,murk,env,dust;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 o=i.xy+i.z*vec2(37.,17.);float a=mix(mix(h(o),h(o+vec2(1,0)),f.x),mix(h(o+vec2(0,1)),h(o+1.),f.x),f.y);o+=vec2(37.,17.);return mix(a,mix(mix(h(o),h(o+vec2(1,0)),f.x),mix(h(o+vec2(0,1)),h(o+1.),f.x),f.y),f.z);}
float fb3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=n3(p)*a;p=p*2.03+7.1;a*=.5;}return s*1.07;}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=n(p)*a;p=mat2(1.6,1.2,-1.2,1.6)*p+1.7;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float s=max(dot(v,sunD),0.),day=1.-night;
  float el=asin(clamp(v.y,-1.,1.))/1.5707963,az=acos(clamp(dot(normalize(v.xz+1e-5),normalize(sunD.xz+1e-5)),-1.,1.))/3.14159265;
  vec3 c=texture2D(lut,vec2(az,.5+.5*sign(el)*sqrt(abs(el)))).rgb+vec3(.0035,.0065,.017)*night*(1.-.5*max(v.y,0.));
  c=mix(c,hz,max(murk,0.)*(1.-.45*max(v.y,0.)));
  float clear=1.;
  if(v.y>0.){
    // stars of every brightness, a few bright and most faint, and the band of the galaxy across them
    float dark=smoothstep(.55,.95,night)*smoothstep(.02,.2,v.y);
    if(dark>0.){vec2 sq=v.xz/(v.y+.35);vec3 gn=normalize(vec3(.62,.42,-.66));float off=dot(v,gn),band=exp(-off*off*11.);
      float dust_=fb3(v*11.+3.),glow=band*smoothstep(.3,.8,fb3(v*8.+9.))*(.45+1.1*fb3(v*30.+31.))*(1.-.55*smoothstep(.45,.75,dust_)*exp(-off*off*50.));
      c+=mix(vec3(.55,.66,1.),vec3(1.,.86,.7),dust_)*glow*.03*dark;
      for(int i=0;i<2;i++){float f=i==0?150.:330.;vec2 cell=floor(sq*f),in_=fract(sq*f)-.5-(vec2(h(cell+1.7),h(cell+5.3))-.5)*.5;
        float r=h(cell+9.1),on=step((i==0?.985:.975)-band*.035,h(cell)),tw=.75+.25*sin(t*3.+r*60.),m=r*r*r,d=length(in_);
        // size and brightness both follow the magnitude: faint pinpricks, and a few bright stars with a soft glow round them
        float disc=smoothstep(.12+.3*m,.0,d),glow2=i==0?pow(r,14.)*smoothstep(.5,.0,d)*.5:0.;
        c+=mix(vec3(1.,.74,.52),vec3(.66,.78,1.),h(cell+3.1))*on*((.05+m*m*3.2)*disc+glow2)*tw*(i==0?1.:.4)*dark;}}
    vec2 q=v.xz/(v.y+.12);
    // high thin cirrus
    float hi=smoothstep(.52,.95,fb(vec2(q.x*.55+t*.0015,q.y*2.6)+11.))*smoothstep(.03,.3,v.y);
    c=mix(c,sunC*.11+amb*1.25,hi*.4*(1.-cover)*(1.-night*.9));
    // heaped cloud: denser cores are darker underneath, thin edges light up against the sun
    vec2 p=q*1.05+vec2(t*.004,t*.0013);float a=fb(p+fb(p*2.)*.35),lo=.62-cover*.45,k=smoothstep(lo,lo+.17,a)*smoothstep(.012,.13,v.y);
    if(k>0.){vec2 to=normalize(sunD.xz-v.xz*sunD.y+1e-4);float a2=fb(p+to*.12+fb((p+to*.12)*2.)*.35),lit=clamp(.5+(a-a2)*5.,0.,1.),core=smoothstep(lo+.05,lo+.32,a);
      vec3 cl=amb*(1.15-core*.4)+sunC*(.06+.2*lit*(1.-core*.55))+sunC*pow(s,10.)*(1.-core)*.45;
      cl=mix(cl,hz*.8,cover*.55+(1.-smoothstep(.02,.3,v.y))*.55);c=mix(c,cl,k*(.92-night*.45));clear=1.-k;}
    // blown dust stands in front of the clouds, in drifting banks, thinner overhead
    if(dust>0.){vec2 dq=v.xz/(v.y+.25);float bank=fb(dq*1.3+vec2(t*.06,t*.02));c=mix(c,hz*(.62+.75*bank),dust*clamp(1.05-v.y*.8+(bank-.5)*.7,0.,.95));clear*=1.-dust*.6;}
    c=mix(c,hz,pow(1.-v.y,22.)*.7);
  }
  if(env<.5)c+=sunC*(smoothstep(.99985,.99993,dot(v,sunD))*45.*clear+pow(s,1400.)*1.4*clear+pow(s,90.)*.035)*(1.-cover*.9);
  else if(v.y<0.)c=mix(c,gnd,smoothstep(0.,.16,-v.y));
  vec3 md=normalize(vec3(-.35,.62,.7));float mk=smoothstep(.99985,.99992,dot(v,md));c+=vec3(.6,.68,.85)*(mk*(1.5-fb(v.xz*90.))*1.4+pow(max(dot(v,md),0.),500.)*.05)*smoothstep(.6,.95,night)*clear*(1.-env);
  gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
const sky=new THREE.Mesh(new THREE.SphereGeometry(800,32,20),skyMat);sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);
// ---- the environment map is photographed from that sky, over ground lit by the same sun
const pmrem=new THREE.PMREMGenerator(renderer),envScene=new THREE.Scene();envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20,48,32),skyMat));
let envRT=null,envKey=null;
function skyRefresh(se){
  const was=renderer.getRenderTarget(),tm=renderer.toneMapping;
  atmoMat.uniforms.sunE.value=se;atmoMat.uniforms.mie.value=1+wxSky.dust*5;renderer.setRenderTarget(atmoRT);renderer.render(atmoScene,atmoCam);
  renderer.toneMapping=THREE.NoToneMapping;skyU.env.value=1;const t=pmrem.fromScene(envScene,0,.1,100);skyU.env.value=0;renderer.toneMapping=tm;
  envRT?.dispose();envRT=t;scene.environment=t.texture;renderer.setRenderTarget(was)}

// ---- light and sky by time of day
// how much of a day it is (0 night, 1 full day), by time
const SK=[[0,0],[.21,.05],[.27,.7],[.36,1],[.62,1],[.7,.9],[.76,.6],[.82,.05],[1,0]];
const MOON=new THREE.Color('#9db4e6'),DUST=new THREE.Color('#b98452'),WET=new THREE.Color('#7f8a96'),ROCKDARK=new THREE.Color('#1a120d'),GALB=new THREE.Color(.3,.19,.12),
  _fc=new THREE.Color(),_fa=new THREE.Color(),_sr=new THREE.Vector3(),_su=new THREE.Vector3(),_fw=new THREE.Vector3(),_sd=new THREE.Vector3(),
  SKY={zen:new THREE.Color(),amb:new THREE.Color(),hor:[new THREE.Color(),new THREE.Color(),new THREE.Color()],T:new THREE.Color(),sunI:0};
renderer.toneMappingExposure=1;
let cave=1,adapt=1,bounce=6;
// dust hanging in the lamp beam underground
const motes=(()=>{const n=420,p=new Float32Array(n*3);for(let i=0;i<n*3;i++)p[i]=Math.random()*9;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
  const u={cam:{value:new THREE.Vector3()},fw:{value:new THREE.Vector3()},t:{value:0},k:{value:0}};
  const o=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`uniform vec3 cam,fw;uniform float t,k;varying float a;void main(){vec3 q=position+vec3(sin(t*.21+position.y*3.),-t*.045,cos(t*.17+position.x*2.))*.7;vec3 r=mod(q-cam+4.5,9.)-4.5;float l=length(r);
      a=k*smoothstep(.8,.95,dot(r/max(l,.01),fw))*smoothstep(.5,1.3,l)*(1.-smoothstep(3.,4.5,l));vec4 m=viewMatrix*vec4(cam+r,1.);gl_PointSize=clamp((10.+12.*fract(position.z*5.7))/-m.z,1.5,6.);gl_Position=projectionMatrix*m;}`,
    fragmentShader:'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.86,.62),a*(1.-smoothstep(.15,.5,d))*.8);}'}));
  o.frustumCulled=false;o.visible=false;scene.add(o);return o})();
function motesUpdate(k){motes.visible=k>.02;const u=motes.material.uniforms;u.k.value=k;u.t.value=T%500;u.cam.value.copy(camera.position);camera.getWorldDirection(u.fw.value)}

// lit cones under work lamps, seen where the sky is not
const beams=lampL.map(()=>{const g=new THREE.ConeGeometry(2.3,3.5,20,1,true);g.translate(0,-1.75,0);
  const o=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{k:{value:0}},
    vertexShader:'varying vec3 n,e;varying float h;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;h=-position.y/3.5;gl_Position=projectionMatrix*m;}',
    fragmentShader:'uniform float k;varying vec3 n,e;varying float h;void main(){float f=abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(vec3(1.,.8,.48),k*f*f*(1.-h)*(1.-h)*.2*smoothstep(.5,2.5,length(e)));}'}));
  o.visible=false;scene.add(o);return o});
// runs after visuals.js has put the four lights on the nearest lamps: make them carry further and show their beam
hook('late',()=>{lampL.forEach((l,i)=>{const o=beams[i],on=l.intensity>0;o.visible=false;if(!on)return;
  const open=skyAt(l.position.x,l.position.y,l.position.z),night=skyU.night.value,under=1-smooth(.2,.7,open),k=Math.max(under,night*.55);
  l.intensity=7+9*k;l.distance=24;l.decay=1.55;l.color.set('#ffc877');
  if(k>.05){o.visible=true;o.position.copy(l.position);o.position.y+=.3;o.material.uniforms.k.value=k}})});

// base camp after dark: the lamp over the door and the windows each throw a warm pool, using lights no work lamp has taken
const CAMP=[[-1.9,2.15,1.9,11],[-.6,2.6,3.9,22],[1.9,1.5,-1.9,5]],_cp=new THREE.Vector3();
hook('late',()=>{const night=skyU.night.value,hub=night>.3&&blds.find(b=>b.type==='hub');if(!hub||!hub.vis)return;let n=0;
  for(const l of lampL){if(l.intensity>0||n>=CAMP.length)continue;const[x,y,z,k]=CAMP[n++];hub.vis.updateMatrixWorld();l.position.copy(hub.vis.localToWorld(_cp.set(x,y,z)));
    l.intensity=k*smooth(.3,.8,night);l.distance=14;l.decay=1.7;l.color.set('#ffb765')}});

// oil underground reflects a dim cavern with a few warm and teal highlights, and its surface slowly moves
const oilU={t:{value:0}};
hook('boot',()=>{const s=new THREE.Scene(),blob=(x,y,z,r,c)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,12,8),new THREE.MeshBasicMaterial({color:c}));m.position.set(x,y,z);s.add(m)};
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20,16,12),new THREE.MeshBasicMaterial({color:'#130d0c',side:THREE.BackSide})));
  for(let i=0;i<22;i++){const a=i*2.39996,h=.12+.8*((i*.618)%1),r=Math.sqrt(1-h*h)*11;blob(Math.cos(a)*r,h*11,Math.sin(a)*r,.22+.5*((i*.381)%1),i%5===0?new THREE.Color(.35,1.1,1.25):new THREE.Color(3.2,2,.95))}
  blob(0,13,0,4,'#4a3a30');blob(9,2,-4,3,'#2c1b14');
  const pm=new THREE.PMREMGenerator(renderer);oilMat.envMap=pm.fromScene(s,.02).texture;pm.dispose();oilMat.roughness=.07;
  oilMat.onBeforeCompile=sh=>{sh.uniforms.oilT=oilU.t;
    sh.vertexShader='varying vec3 vO;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvO=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader='varying vec3 vO;uniform float oilT;\n'+sh.fragmentShader.replace('#include <normal_fragment_maps>',`{vec2 p=vO.xz;float t=oilT;
      vec2 g=vec2(cos(p.x*2.3+t*1.1)*.060+cos((p.x+p.y)*4.1-t*1.7)*.038+cos((p.x-p.y*.6)*9.+t*2.3)*.015,cos(p.y*2.7-t*.9)*.060+cos((p.x+p.y)*4.1-t*1.7)*.038-cos((p.x-p.y*.6)*9.+t*2.3)*.01);
      normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);}`)};
  oilMat.needsUpdate=true});
hook('late',()=>{oilU.t.value=T%600});

// colours that only change when the sun moves or the weather turns
function skyState(se){atmoTrans(Math.max(se,.012),SKY.T);
  atmoSky(se,1.35,1.6,SKY.zen);SKY.hor.forEach((c,i)=>atmoSky(se,.05,[.25,1.57,3.05][i],c));
  SKY.amb.setRGB(0,0,0);for(const[el,az,w]of[[1.4,0,.2],[.55,.5,.2],[.55,2.6,.3],[.2,1.6,.3]]){atmoSky(se,el,az,_fa);SKY.amb.r+=_fa.r*w;SKY.amb.g+=_fa.g*w;SKY.amb.b+=_fa.b*w}}
function lightTick(dt){const night=game.time<.22||game.time>.8;game.time=(game.time+dt/(night?300:1000))%1;let i=1;while(SK[i][0]<game.time)i++;const A=SK[i-1],B=SK[i],l=lerp(A[1],B[1],(game.time-A[0])/(B[0]-A[0]));
  // the sun moves in small steps and the shadow maps in whole texels, so shadow edges do not crawl
  const a=Math.round((game.time-.25)*TAU*.98/.003)*.003,dir=_q.set(Math.cos(a)*.8,Math.sin(a)*.82+.05,.56).normalize(),e=dir.y;
  skyU.sunD.value.copy(dir);
  // sky, environment map and fill light are remade only when something has visibly changed
  if(!envKey||Math.abs(e-envKey.e)>.02||Math.abs(wxSky.dust-envKey.d)>.1||Math.abs(wxSky.rain-envKey.r)>.1||envKey.sun.angleTo(dir)>.06){envKey={e,d:wxSky.dust,r:wxSky.rain,sun:dir.clone()};skyState(e);
    skyU.night.value=1-l;skyU.cover.value=Math.max(wxSky.rain,wxSky.dust*.35);const up0=smooth(-.015,.07,e),dim0=1-Math.max(wxSky.rain*.85,wxSky.dust*.5),m=Math.max(SKY.T.r,.001);
    SKY.sunI=up0>0?5.6*Math.pow(m,.55)*up0*dim0:0;
    // overcast and dust flatten the fill towards the colour of the murk
    const lum=SKY.amb.r*.3+SKY.amb.g*.6+SKY.amb.b*.1;
    if(wxSky.rain>0)SKY.amb.lerp(_fa.copy(WET).multiplyScalar(lum*1.5+.01),wxSky.rain*.8);if(wxSky.dust>0)SKY.amb.lerp(_fa.copy(DUST).multiplyScalar(lum*1.6+.02),wxSky.dust*.8);
    for(const h of SKY.hor){if(wxSky.rain>0)h.lerp(_fa.copy(WET).multiplyScalar(lum*1.6+.01),wxSky.rain*.8);if(wxSky.dust>0)h.lerp(_fa.copy(DUST).multiplyScalar(lum*2+.03),wxSky.dust*.85)}
    skyU.sunC.value.copy(SKY.T).multiplyScalar(up0*5);skyU.amb.value.copy(SKY.amb);skyU.hz.value.copy(SKY.hor[1]);skyU.murk.value=Math.max(wxSky.dust*.8,wxSky.rain*.7);skyU.dust.value=wxSky.dust;
    skyU.gnd.value.copy(skyU.sunC.value).multiplyScalar(Math.max(0,e)*.32*dim0).add(_fa.copy(SKY.amb)).multiply(GALB);
    skyRefresh(e)}
  skyU.t.value=T;skyU.night.value=1-l;
  const s=skyAt(pl.x,pl.y+1.4,pl.z);cave+=(s-cave)*Math.min(1,dt*2.5);
  const moon=smooth(0,-.1,e),open=Math.min(1,cave*1.5);
  _sd.copy(dir);
  if(e<0){_sd.set(-.35,.62,.7).normalize();sun.color.copy(MOON);sun.intensity=.55*moon*(1-wxSky.rain*.7)}
  else{const m=Math.max(SKY.T.r,.001);sun.color.copy(SKY.T).multiplyScalar(1/m);sun.intensity=SKY.sunI}
  csmUpdate(_sd);
  // fill from the sky above and sunlit ground below; standard materials also get the environment map
  hemi.color.copy(SKY.amb).add(_fa.setRGB(.012,.02,.042).multiplyScalar(1-l));
  hemi.groundColor.copy(skyU.gnd.value).add(_fa.setRGB(.004,.005,.008).multiplyScalar(1-l));
  hemi.intensity=2.5*lerp(.14,1,open);amb.color.set('#8d8078');amb.intensity=lerp(.05,.015,open);
  const envK=.55*lerp(.06,1,open);metal.envMapIntensity=envK;for(const m of Object.values(FM))m.envMapIntensity=envK*1.4;
  for(const m of PBR_ALL)m.envMapIntensity=envK*(m.transparent?2:1);
  // haze takes the colour of the horizon behind it: bright and warm towards the sun, blue away from it
  camera.getWorldDirection(_fw);const c=(_fw.x*dir.x+_fw.z*dir.z)/(Math.hypot(_fw.x,_fw.z)*Math.hypot(dir.x,dir.z)+1e-4);
  if(c>0)_fc.copy(SKY.hor[1]).lerp(SKY.hor[0],c*c);else _fc.copy(SKY.hor[1]).lerp(SKY.hor[2],-c);
  _fc.add(_fa.setRGB(.004,.007,.016).multiplyScalar(1-l));
  const clear_=mode==='title'?.3:1,region=noise(pl.x*.018,pl.z*.018,41),mist=Math.max(0,1-Math.abs(game.time-.27)/.07),under=1-Math.min(1,cave*2);
  fog.color.copy(_fc).lerp(ROCKDARK,under).multiplyScalar(lerp(1,.25,under));if(wxSky.dust>0)fog.color.multiply(_fa.setRGB(1-.18*wxSky.dust,1-.28*wxSky.dust,1-.4*wxSky.dust));fog.density=lerp((.0026+region*.0012+mist*.0035)+wxSky.dust*.015+wxSky.rain*.006,.012,under)*clear_;
  // the helmet lamp eases off close to a wall, the way eyes adapt, so it never burns to a white disc
  const dark=pl.lamp&&(cave<.55||l<.35)?Math.max(1-cave*1.4,1-l*2.4,.1):0;
  if(dark){camera.getWorldDirection(_fw);const d=Math.min(12,rayTerrain(camera.position,_fw,12));adapt+=(clamp(Math.pow(d/8,1.15),.15,1)-adapt)*Math.min(1,dt*6)}
  head.intensity=lerp(80,125,open)*dark*adapt;head.decay=lerp(1.5,2,open);
  // underground the lamp spreads wider and the rock throws more back, so a cavern is not a hole in the picture
  head.angle=lerp(1.1,.74,open);
  if(dark){camera.getWorldDirection(_fw);const d=Math.min(12,rayTerrain(camera.position,_fw,12));bounce+=(d-bounce)*Math.min(1,dt*5);spill.position.copy(camera.position).addScaledVector(_fw,Math.max(.3,bounce-.9))}
  spill.intensity=dark*Math.max(0,1-cave*1.6)*(1.2+3.2*clamp(1.4-bounce/9,0,1))*lerp(3.2,1,open);
  spill.distance=lerp(30,14,open);
  oilMat.envMapIntensity=lerp(1.1,.1+.6*l,Math.min(1,cave*1.6));motesUpdate(dark*(1-smooth(.15,.45,cave)));sky.position.copy(camera.position)}
// centre a shadow box near the player, rounded to whole shadow texels as seen from the sun
function snapSun(light,dir,texel,ahead){_sr.set(dir.z,0,-dir.x).normalize();_su.crossVectors(dir,_sr);camera.getWorldDirection(_fw);
  _fw.set(pl.x+_fw.x*ahead,pl.y,pl.z+_fw.z*ahead);const x=Math.round(_fw.dot(_sr)/texel)*texel,y=Math.round(_fw.dot(_su)/texel)*texel,z=_fw.dot(dir);
  light.target.position.set(0,0,0).addScaledVector(_sr,x).addScaledVector(_su,y).addScaledVector(dir,z);light.position.copy(light.target.position).addScaledVector(dir,light===sun?110:160);light.target.updateMatrixWorld()}
// shadows are redrawn in turns to spread their cost: the near box every other frame, the far one every fourth,
// on a frame the near one rests. A box only moves when it is redrawn, or its shadows would slide.
function csmUpdate(dir){const n=csm.tick++;sun.shadow.autoUpdate=false;
  if(n%2===0||sun.shadow.needsUpdate||!sun.shadow.map){snapSun(sun,dir,2*csm.near/sun.shadow.mapSize.x,csm.near*.55);sun.shadow.needsUpdate=true}
  if(csm.two&&(n%4===1||sunFar.shadow.needsUpdate||!sunFar.shadow.map)){snapSun(sunFar,dir,2*csm.far/sunFar.shadow.mapSize.x,csm.far*.3);sunFar.shadow.needsUpdate=true}}
csmSet(true,2048,24,90);

// something for thumbnails and panels to reflect before the first frame
skyState(.7);skyU.sunC.value.copy(SKY.T).multiplyScalar(5);skyU.amb.value.copy(SKY.amb);skyU.hz.value.copy(SKY.hor[1]);skyU.gnd.value.set(.3,.2,.12);skyRefresh(.7);

// post.js may replace this to add post-processing
let drawFrame=()=>renderer.render(scene,camera);
