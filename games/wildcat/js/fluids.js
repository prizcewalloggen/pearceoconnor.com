// Oil Engineer: wells, reservoirs, gas caps, pipe lift, valves, leaks and spills.
// Everything goes through hooks. A pumpjack reads POCKETS[].rate, so pressure and lift are applied by setting it.
const OILK={peak:1.5,floor:.5,hold:8,fade:20,head:26,boost:18,range:20,gasTime:480,gasCap:2400,gasIds:[3,4,5,6]};
const OIL={legacy:false,spills:[],nets:null,lift:new Map(),gauges:new Map(),warn:{},clock:0};
ITEMS.gas??={n:'Well gas',c:'#9fd9a0',fluid:1,burn:220}; // data.js normally has it
FM.gas??=new THREE.MeshStandardMaterial({color:ITEMS.gas.c,roughness:.3,metalness:.25});
// ---- buildings
Object.assign(BUILD,{
  injector:{n:'Injection well',cat:'Fluids',w:3,d:3,h:5,mw:10,always:1,cost:{tube:12,fitting:6,wire:12,concrete:6},pw:[-1.1,3,-1.1],ports:[P('fi',-1.5,1.2,0,2)],desc:'Place on the ground above an open pool to push its pressure back up. Feed it heavy oil to work twice as fast.'},
  gastap:{n:'Gas tap',cat:'Fluids',w:3,d:3,h:5,cost:{tube:8,fitting:6,concrete:4},ports:[P('fo',1.5,1.2,0,0)],desc:'Place on the ground above a pool with a gas cap. Pipe the gas to a flare stack or an oil generator.'},
  booster:{n:'Booster pump',cat:'Fluids',w:2,d:2,h:2,mw:6,always:1,cost:{tube:6,fitting:4,wire:8},pw:[0,2.1,0],ports:[P('f',1,1.2,0,0),P('f',-1,1.2,0,2)],desc:'Put it anywhere in a pipe run. Lets a pumpjack lift oil 18 m higher.'},
  valve:{n:'Valve',cat:'Fluids',w:1,d:1,h:1.8,cost:{tube:2,fitting:2},ports:[P('f',.5,1.2,0,0),P('f',-.5,1.2,0,2)],desc:'Sits between two pipes and can shut the run off.'},
  sump:{n:'Sump pump',cat:'Fluids',w:2,d:2,h:2,mw:4,always:1,cost:{tube:6,fitting:4,wire:5},pw:[-.7,2,-.7],ports:[P('fo',1,1.2,0,0)],desc:'Sucks up spilled oil within 5 m and pumps it into a pipe.'},
});
// simple models; a version already in props.js wins
const OIL_MODELS={
  injector(){const m=mb().plinth(3,3).cyl(.7,.5,0,.4,0,COL.dark).cyl(.34,3.2,0,1.9,0,COL.steel).cyl(.5,.18,0,2.4,0,COL.yel).box(1.2,1,1,.55,.7,.5,COL.teal).cyl(.16,1.6,0,3.9,0,COL.red).box(1,.14,.14,0,3.5,0,COL.yel).bar([.55,1.2,.5],[0,3,0],.16,COL.cop).hazard(2.6,0,.2,1.53);
    return{geo:m,light:[.55,1.4,1.05],parts:[{geo:mb().box(1.5,.12,.2,0,0,0,COL.red).box(.2,.12,1.5,0,0,0,COL.red),pos:[0,4.75,0],tick(o,t,on,dt){if(on)o.rotation.y+=dt*4}}]}},
  gastap(){const m=mb().plinth(3,3).cyl(.55,.6,0,.45,0,COL.red).cyl(.3,2.8,0,2,0,COL.cream).box(1.7,.3,.3,0,2.3,0,COL.cream).cyl(.3,.9,0,3.6,0,COL.red,{t:.18}).sph(.3,0,4.1,0,COL.yel).tor(.42,.06,0,1.5,.42,COL.yel).tor(.42,.06,0,2.9,.42,COL.yel).bar([0,2.3,0],[1.3,1.2,0],.22,COL.steel).hazard(2.6,0,.2,1.53).hazard(2.6,0,.2,-1.53);
    return{geo:m,light:[0,4.55,0]}},
  booster(){const m=mb().box(2,.3,2,0,.15,0,COL.conc).box(1.5,.25,1.2,0,.42,0,COL.dark).cyl(.55,1,0,1.2,0,COL.teal,{rz:Math.PI/2}).cyl(.62,.14,-.3,1.2,0,COL.yel,{rz:Math.PI/2}).cyl(.62,.14,.3,1.2,0,COL.yel,{rz:Math.PI/2}).box(.5,.5,.5,0,1.75,0,COL.red);
    return{geo:m,light:[0,2.1,0],parts:[{geo:mb().box(.12,.12,.8,0,0,0,COL.cream).box(.12,.8,.12,0,0,0,COL.cream),pos:[0,1.2,.68],tick(o,t,on,dt){if(on)o.rotation.z+=dt*9}}]}},
  valve(){return{geo:mb().box(.5,.3,.5,0,.15,0,COL.conc).cyl(.14,1,0,.7,0,COL.mid).sph(.42,0,1.2,0,COL.steel).cyl(.08,.6,0,1.75,0,COL.dark),
    parts:[{geo:mb().tor(.4,.07,0,0,0,COL.red,Math.PI/2).box(.8,.06,.08,0,0,0,COL.red).box(.08,.06,.8,0,0,0,COL.red),pos:[0,2.05,0],tick(o,t,on,dt,b){o.rotation.y+=((b.shut?Math.PI*1.5:0)-o.rotation.y)*Math.min(1,dt*6);o.position.y=b.shut?1.88:2.05}}]}},
  sump(){return{geo:mb().box(2,.3,2,0,.15,0,COL.mid).cyl(.55,1.1,-.3,.85,0,COL.red).cyl(.62,.14,-.3,1.4,0,COL.yel).box(.7,.7,.8,.45,.65,0,COL.teal).bar([-.3,1.4,0],[-.3,.2,.9],.2,COL.dark).hazard(2,0,.2,1.03),light:[-.3,1.65,0]}},
};
for(const k in OIL_MODELS)MODELS[k]??=OIL_MODELS[k];
// the small parts as made in Blender (foundry/oil-engineer/fluids.py); the code shapes above stand in if a file is missing
const OIL_FIT={pjunc:{light:[0,1.95,0]},valve:{light:[0,1.7,.3],parts:[['wheel',[0,2.03,0],
    (o,t,on,dt,b)=>{const want=b.shut?Math.PI*2.5:0;o.rotation.y+=(want-o.rotation.y)*Math.min(1,dt*4);o.position.y=2.03-.14*o.rotation.y/(Math.PI*2.5)}]]},
  booster:{light:[-.68,1.02,.78],lamp:.34,parts:[['wheel',[0,1.2,.68],(o,t,on,dt,b)=>{o.userData.v=(o.userData.v||0)+((on?1:0)-(o.userData.v||0))*Math.min(1,dt*(on?2.5:1.2));o.rotation.z+=dt*9*(b.spin??o.userData.v)}]]},
  gastap:{light:[0,3.82,0]},sump:{light:[-.34,1.62,-.1]},ppole:{}};
function oilFit(type){const A=assetModel('fluids/'+type);if(!A)return null;const F=OIL_FIT[type],nodes={};
  for(const n in A){const base=n.replace(/\.\d+$/,''),far=base==='far'||base.startsWith('pf_'),k=base.replace(/^pf_/,'p_').replace(/^far$/,'body');
    const o=nodes[k]??={keys:[],near:[],far:[]};o[far?'far':'near'].push(A[n]);const m=(far?farKey:nearKey)(A[n].material);if(!o.keys.includes(m))o.keys.push(m)}
  if(!nodes.body?.near.length)return null;
  const made=o=>{const geo=joinPieces(o.near,o.keys,nearKey);return{geo,far:o.far.length?joinPieces(o.far,o.keys,farKey):geo,mat:o.keys.map(keyMat)}};
  const body=made(nodes.body),parts=(F.parts||[]).filter(([n])=>nodes['p_'+n]).map(([n,pos,tick])=>({...made(nodes['p_'+n]),pos,tick}));
  return{geo:body.geo,far:body.far,mat:body.mat,light:F.light,lamp:F.lamp,parts,asset:true}}
const oilBaseModel=model;
model=function(type){if(OIL_FIT[type]&&!MC[type]){const m=oilFit(type);if(m)return MC[type]=m}return oilBaseModel(type)};
// unlock alongside related equipment unless data.js already lists them
const OIL_UNLOCK={pump:['gastap','booster','valve','sump'],assembler:['injector']};
for(const k in OIL_UNLOCK){const m=MILES.find(m=>m.un.includes(k));for(const u of OIL_UNLOCK[k])if(m&&!MILES.some(q=>q.un.includes(u)))m.un.push(u)}
// give equipment to saves that already passed its milestone
const oilCatchUp=()=>MILES.slice(0,game.mile).forEach(m=>m.un.forEach(u=>{if(BUILD[u])unlocked.add(u)}));

// ---- reservoirs
for(const p of POCKETS){p.base=p.rate;p.out=0;p.gp=0;p.gas=OILK.gasIds.includes(p.id)?OILK.gasCap:0;p.rate=Math.round(p.base*OILK.peak)}
// share of the reservoir's push that is left, 0..1
const oilPressure=p=>clamp(1-(p.out-p.base*OILK.hold)/(p.base*OILK.fade),0,1);
// m3 a minute the pool gives before pipe lift; old worlds never fall below their old rate
const oilFlow=p=>{const f=OIL.legacy?1:OILK.floor;return p.base*(f+(OILK.peak-f)*oilPressure(p))};
const oilPool=b=>POCKETS.find(p=>Math.hypot(b.x-p.x,b.z-p.z)<p.rx+1);
function oilReset(){for(const k of[...OILV.stains.keys()])oilUnstain(k);OIL.legacy=false;OIL.warn={};for(const s of OIL.spills)oilDrop(s);OIL.spills=[];for(const p of POCKETS){p.out=0;p.gp=0;p.gas=OILK.gasIds.includes(p.id)?OILK.gasCap:0;p.rate=Math.round(p.base*OILK.peak)}}

// ---- pipes: lift, valves, damage
// highest climb of each pumpjack's network and the boosters that help it
function oilSurvey(){OIL.nets=fnets;OIL.lift.clear();
  for(const n of fnets){n.top=-1e9;n.boost=0;for(const m of n.m){if(m.pts){for(const q of m.pts)n.top=Math.max(n.top,q.y)}else{n.top=Math.max(n.top,m.y+1.2);if(m.type==='booster'&&m.pow)n.boost++}}}
  for(const b of blds)if(b.type==='pump'){const n=netAt(b,0);if(!n)continue;const lift=Math.max(0,n.top-b.y-1.2),head=OILK.head+n.boost*OILK.boost;OIL.lift.set(b,{lift,head,k:b.free?1:clamp(1-(lift-head)/OILK.range,.25,1)})}}
// open or close a valve, taking it out of (or back into) the pipe network
function oilValve(b,shut){b.shut=shut?1:0;
  if(shut){const n=b.fn;if(n&&b.cap){const f=n.vol/n.cap;n.m.splice(n.m.indexOf(b),1);n.cap-=b.cap;n.vol=f*n.cap}b.vol=0;delete b.cap;b.fn=null}else{b.vol=0;b.cap=2}netsDirty=true}
function oilLeakMark(b){if(!b.vis||b.mark)return;const M=oilLeakMats(),C=new THREE.CatmullRomCurve3(b.pts),L=Math.max(.1,C.getLength()),half=Math.min(.45,1.7/L),u0=.5-half,pts=[];for(let i=0;i<=24;i++)pts.push(C.getPointAt(u0+half*2*i/24));
  b.vis.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),40,.306,18),M.run));
  const u=Math.min(1,.5+.55/L),q=C.getPointAt(u),ring=new THREE.Mesh(new THREE.TorusGeometry(.318,.028,6,24),M.tie);ring.position.copy(q);ring.lookAt(q.clone().add(C.getTangentAt(u)));b.vis.add(ring);
  const tag=new THREE.Mesh(new THREE.BoxGeometry(.09,.3,.012),M.tie);tag.position.set(q.x,q.y-.45,q.z);tag.rotation.set(0,b.id,.18);b.vis.add(tag);b.mark=1}
function oilDamage(b){if(b.type!=='pipe'||b.leak)return;b.leak=1;oilLeakMark(b)}
// break every pipe that passes within r of a point
function oilShock(x,y,z,r){let n=0;for(const b of blds)if(b.type==='pipe'&&!b.leak&&b.pts.some(q=>Math.hypot(q.x-x,q.y-y,q.z-z)<r)){oilDamage(b);n++}return n}

// ---- what oil looks like: near black, mirror smooth where it stands, a warm thin edge, soaked ground round it
const OILV={env:null,pools:new Map(),stains:new Map(),dirty:true,t:{value:0},drip:null,mats:{}};
const OILGLSL=`varying vec3 vW;uniform float oT;
float oh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float on(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(oh(i),oh(i+vec2(1,0)),f.x),mix(oh(i+vec2(0,1)),oh(i+1.),f.x),f.y);}
float of3(vec2 p){return on(p)*.57+on(p*2.13+7.)*.29+on(p*4.7+19.)*.14;}
vec3 oFilm(float h){return .55+.45*cos(6.2832*(h*vec3(1.,1.23,1.52)+vec3(0.,.04,.1)));}
`;
const oilWorld=sh=>{sh.uniforms.oT=OILV.t;sh.vertexShader='varying vec3 vW;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;')};
// a dim cavern with daylight from the shaft above: what standing oil mirrors underground
function oilEnv(){if(OILV.env)return OILV.env;const s=new THREE.Scene(),put=(x,y,z,r,c)=>{const m=new THREE.Mesh(new THREE.IcosahedronGeometry(r,1),new THREE.MeshBasicMaterial({color:c}));m.position.set(x,y,z);m.scale.set(1,.55,1);m.lookAt(0,0,0);s.add(m)};
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20,16,12),new THREE.MeshBasicMaterial({color:'#0b0807',side:THREE.BackSide})));
  // beds of rock: broken ledges in rows, lit tops over black undercuts
  for(let i=0;i<260;i++){const a=i*2.39996,row=i%7,h=.05+row*.13+.05*((i*.754)%1),r=Math.sqrt(Math.max(0,1-h*h))*11,k=(i*.381)%1;put(Math.cos(a)*r,h*11,Math.sin(a)*r,.6+1.3*((i*.247)%1)**2,new THREE.Color(.13,.07,.038).multiplyScalar(.14+.85*k*k+(row%3===0?.14:0)))}
  put(1.5,12,-1,2.2,new THREE.Color(1.5,1.8,2.2));
  const pm=new THREE.PMREMGenerator(renderer);OILV.env=pm.fromScene(s,.045).texture;pm.dispose();return OILV.env}
// standing oil is a mirror: the cave is drawn once more from under the surface, small and short-sighted
const OILM={rt:null,cam:new THREE.PerspectiveCamera(),mat:new THREE.Matrix4(),on:{value:0},tex:{value:null},busy:false,frame:-1};
// whatever lies past the cavern (gaps in the roof, the land outside) is stopped by a shell of dark rock drawn only for the mirror
function oilShell(p){if(!OILM.shell){const g=new THREE.SphereGeometry(1,48,32),P=g.attributes.position,C=[];
    for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),k=.25+1.5*Math.pow(noise(x*5+y*2,z*5-y*3,61),2);C.push(.012*k,.0072*k,.0044*k)}
    g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));OILM.shell=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false}));OILM.shell.visible=false;OILM.shell.frustumCulled=false;scene.add(OILM.shell)}
  OILM.shell.position.set(p.x,p.y,p.z);OILM.shell.scale.set(p.rx*1.14,p.ry*1.14,p.rx*1.14);OILM.shell.updateMatrixWorld();return OILM.shell}
function oilMirror(rnd,sc,cam,mesh,p){if(OILM.busy||!cam.isPerspectiveCamera)return;const y=mesh.position.y,e=cam.matrixWorld.elements,cx=e[12],cy=e[13],cz=e[14];
  OILM.on.value=0;if(cy<=y+.05||cy>y+9||Math.hypot(cx-mesh.position.x,cz-mesh.position.z)>16||gfx.level==='low')return;
  if(!OILM.rt){OILM.rt=new THREE.WebGLRenderTarget(640,360,{type:THREE.HalfFloatType});OILM.tex.value=OILM.rt.texture}
  const v=OILM.cam,fw=new THREE.Vector3(-e[8],-e[9],-e[10]),up=new THREE.Vector3(e[4],e[5],e[6]);
  v.position.set(cx,2*y-cy,cz);fw.y=-fw.y;up.y=-up.y;v.up.copy(up);v.lookAt(fw.add(v.position));v.layers.mask=cam.layers.mask;
  v.fov=cam.fov;v.aspect=cam.aspect;v.zoom=cam.zoom;v.near=cam.near;v.far=32;v.updateProjectionMatrix();v.updateMatrixWorld();
  OILM.mat.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
  // no near plane bent to the surface (it cut the walls away): the rock below is one-sided, so from underneath it is not drawn anyway
  const was=rnd.getRenderTarget(),sh=rnd.shadowMap.autoUpdate,col=rnd.getClearColor(new THREE.Color()),al=rnd.getClearAlpha();
  // nothing from up top belongs in a cave mirror, even where the roof has gaps
  const hide=[mesh,natureG,typeof landG==='object'?landG:null,typeof sky==='object'?sky:null].filter(o=>o&&o.visible&&(o===mesh||skyAt(cx,cy,cz)<.5));for(const o of sc.children)if(o.visible&&o.material&&o.material.depthTest===false)hide.push(o);
  // hands and tools hang on the camera and would mirror as huge sheets; only meshes go, so the headlamp stays lit
  cam.traverse(o=>{if(o.visible&&(o.isMesh||o.isPoints||o.isLine||o.isSprite))hide.push(o)});
  for(const o of hide)o.visible=false;
  const shell=oilShell(p);shell.visible=true;
  // no sun down there: the shadow maps are cut for the player's own view and leave the cave roof lit
  const suns=skyAt(cx,cy,cz)<.5?sc.children.filter(o=>o.isDirectionalLight&&o.intensity>0).map(o=>[o,o.intensity]):[];for(const[o]of suns)o.intensity=0;
  OILM.busy=true;rnd.shadowMap.autoUpdate=false;rnd.setRenderTarget(OILM.rt);rnd.setClearColor('#050403',1);rnd.clear();rnd.render(sc,v);
  rnd.setRenderTarget(was);rnd.setClearColor(col,al);rnd.shadowMap.autoUpdate=sh;for(const o of hide)o.visible=true;shell.visible=false;for(const[o,i]of suns)o.intensity=i;OILM.busy=false;OILM.on.value=1}
// a pool: a fine grid that knows where the rock is, so the thin oil against it shows warm and colourful
function oilPoolMat(){if(OILV.mats.pool)return OILV.mats.pool;const m=OILV.mats.pool=new THREE.MeshStandardMaterial({color:'#000000',roughness:.03,metalness:0,envMap:oilEnv(),envMapIntensity:.12});m.color.setRGB(.0035,.0028,.0022);
  m.onBeforeCompile=sh=>{oilWorld(sh);sh.uniforms.ssr=pbrU.ssr;sh.uniforms.oM={value:OILM.mat};sh.uniforms.oMon=OILM.on;sh.uniforms.oMt=OILM.tex;
    sh.vertexShader='attribute float rim;uniform mat4 oM;varying float vRim;varying vec4 vM;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRim=rim;vM=oM*modelMatrix*vec4(transformed,1.);');
    sh.fragmentShader=OILGLSL+'uniform float ssr,oMon;uniform sampler2D oMt;varying float vRim;varying vec4 vM;\n'+sh.fragmentShader
     .replace('#include <map_fragment>',`vec2 oG=vec2(0.);float n1=of3(vW.xz*1.7),n2=of3(vW.xz*5.3+11.);
       float thin=smoothstep(.3,1.05,vRim+(n2-.5)*.8+(n1-.5)*.6),scum=smoothstep(.6,.74,of3(vW.xz*.55+3.))*smoothstep(.35,.7,n2);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.022,.006),thin);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.019,.012),scum*.7);
       // brown emulsion drawn out in streaks, grit, and clusters of bubbles
       vec2 fl=vW.xz+vec2(of3(vW.xz*.7),of3(vW.xz*.7+9.))*2.4;float foam=smoothstep(.6,.78,of3(vec2(fl.x*.9,fl.y*3.2)))*smoothstep(.3,.75,of3(vW.xz*6.));
       vec2 gc=floor(vW.xz*30.),gd=fract(vW.xz*30.)-.3-.4*vec2(oh(gc+2.),oh(gc+6.));float grit=step(.9,oh(gc))*(1.-smoothstep(.08,.2,length(gd)))*smoothstep(.5,.72,of3(vW.xz*1.3+21.));
       vec2 bc=floor(vW.xz*9.),bj=vec2(oh(bc+3.),oh(bc+8.)),bd=fract(vW.xz*9.)-.25-bj*.5;float br=.08+.17*oh(bc+5.),bub=step(.72,of3(bc*.11+4.))*step(.45,oh(bc+13.))*(1.-smoothstep(br*.85,br,length(bd)));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.026,.013),foam*.7);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.035,.024),grit);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.016,.007),bub);`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness+scum*.22+thin*.05+foam*.45+grit*.6+bub*.12;')
     .replace('#include <normal_fragment_maps>',`{vec2 p=vW.xz;float t=oT;
       // heavy liquid: long slow swells, hardly any chop; it climbs a little where it meets rock
       vec2 g=vec2(cos(p.x*1.6+t*.7+on(p*.6)*3.),cos(p.y*1.9-t*.55+on(p*.5+4.)*3.))*.017+vec2(cos((p.x+p.y)*4.3-t*1.1),cos((p.x-p.y)*3.7+t*.9))*.006;
       g+=(vec2(on(p*9.+t*.2),on(p*9.+31.-t*.2))-.5)*(.012+.16*thin);
       oG=g;g+=bd/br*bub*.85;normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);}`)
     .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
       {float band=thin*(1.-smoothstep(.8,1.,vRim));vec3 f=mix(vec3(1.),oFilm(n1*2.1+vRim*1.7)*2.1,band*.85);reflectedLight.indirectSpecular*=f;reflectedLight.directSpecular*=f;}`)
     .replace('#include <dithering_fragment>','#include <dithering_fragment>\n{float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.);gl_FragColor.a=1.-ssr*(1.-oMon)*(.75+.25*fr)*(1.-scum*.7);\n if(oMon>.5){vec2 u=vM.xy/vM.w+oG*vec2(.45,.9);vec3 r=texture2D(oMt,u).rgb*.4+(texture2D(oMt,u+vec2(.0016,.003)).rgb+texture2D(oMt,u-vec2(.0016,.003)).rgb)*.3;\n  vec3 f=vec3(.52+.48*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.));f*=mix(vec3(1.),oFilm(n1*2.1+vRim*1.7)*1.8,thin*(1.-smoothstep(.85,1.,vRim))*.6);gl_FragColor.rgb+=r*1.5*f*(1.-scum*.75)*(1.-thin*.35)*(1.-foam*.8)*(1.-grit);}}')};
  return m}
function oilPoolGeo(p){const R=p.rx+.4,S=.35,n=Math.ceil(R*2/S),P=[],N=[],K=[],I=[],y=p.oil+.12,solid=(x,z)=>dens(x,y,z)>0?1:0;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){let x=-R+i*2*R/n,z=-R+j*2*R/n;const d=Math.hypot(x,z);if(d>R){x*=R/d;z*=R/d}P.push(x,0,z);N.push(0,1,0);
    const wx=p.x+x,wz=p.z+z;let k=0;for(let a=0;a<8;a++){const c=Math.cos(a*.785),s=Math.sin(a*.785);k+=solid(wx+c*.35,wz+s*.35)*.085+solid(wx+c*.8,wz+s*.8)*.045}K.push(solid(wx,wz)?1:Math.min(1,k*1.25))}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;I.push(a,b,a+1,a+1,b,b+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('rim',new THREE.Float32BufferAttribute(K,1));g.setIndex(I);g.computeBoundingSphere();return g}
// a stain draped over the ground: standing oil in the middle (liq), soaked sand and thrown drops round it
function oilStainMat(under){const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.5,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6});
  if(under){m.envMap=oilEnv();m.envMapIntensity=1.3}
  const U={oC:{value:new THREE.Vector2()},oR:{value:1},oL:{value:.5},oS:{value:0}};m.userData.U=U;
  m.onBeforeCompile=sh=>{oilWorld(sh);Object.assign(sh.uniforms,U);sh.vertexShader='attribute float k;varying float vK;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvK=k;');
    sh.fragmentShader=OILGLSL+'uniform vec2 oC;uniform float oR,oL,oS;varying float vK;\n'+sh.fragmentShader
     .replace('#include <map_fragment>',`vec2 w=vW.xz;float d=length(w-oC)/oR;
       vec2 ww=w+(vec2(on(w*1.9+oS),on(w*1.9+oS+40.))-.5)*.7;
       float m=1.-d*1.18+(of3(ww*1.15+oS)-.5)*.95+(of3(ww*4.1+oS*3.)-.5)*.22;
       // spatter: thrown drops in two sizes, thickest round the edge of the slick
       float dr=0.;for(int i=0;i<2;i++){float f=i==0?3.1:9.3;vec2 c=floor(w*f),j=vec2(oh(c+oS),oh(c+oS+9.));
         float r=(oh(c+21.+oS)-.5)*.42;dr=max(dr,(1.-smoothstep(r*.6,r+.001,length(fract(w*f)-.25-j*.5)))*step(0.,r)*step(.35,oh(c+5.+oS)));}
       dr*=smoothstep(1.15,.55,d)*smoothstep(.2,.55,d+.3);
       float e=m-(1.-oL)-smoothstep(.7,.86,on(w*11.+5.))*.05-smoothstep(.7,.85,on(w*31.))*.03,wetk=smoothstep(-.012,.012,e),liq=max(wetk,dr),soak=max(smoothstep(-.06,.22,m),dr);
       float grain=of3(w*14.),film=smoothstep(-.14,-.01,e)*(1.-wetk);
       vec3 col=mix(vec3(.05,.026,.012),vec3(.021,.012,.007),smoothstep(.15,.6,m+(grain-.5)*.4));
       col=mix(col,vec3(.075,.033,.008),film*.7);float deep=smoothstep(0.,.16,e);col=mix(col,mix(vec3(.026,.012,.004),vec3(.0045,.0032,.0025),max(deep,dr)),liq);
       float skin=smoothstep(.56,.72,of3(w*2.3+oS*5.))*liq;
       float al=soak*mix(.5,.86,smoothstep(.1,.55,m))*(.75+.5*grain);al=max(al,film*.85);al=max(al,liq*.98)*vK*smoothstep(1.3,1.,d);
       if(al<.01)discard;diffuseColor=vec4(col,clamp(al,0.,1.));`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.82,.3,smoothstep(.2,.65,m+(grain-.5)*.5))-film*.15,.04+skin*.3,liq);')
     .replace('#include <normal_fragment_maps>',`{vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;vec2 g=(vec2(on(w*2.6+oT*.12),on(w*2.6+17.-oT*.1))-.5)*.05+(vec2(on(w*26.),on(w*26.+3.))-.5)*.5*(1.-liq);
       // standing oil lies flat and domes at its edge
       vec2 dm=vec2(dFdx(m),dFdy(m));vec3 rim=vec3(dm/max(length(dm),1e-5),0.)*(1.-smoothstep(0.,.07,e))*wetk;
       normal=normalize(mix(normal,up,liq)+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz-rim*.55);}`)
     .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
       {float band=max(film,wetk*(1.-smoothstep(.01,.09,e)));vec3 f=mix(vec3(1.),oFilm(of3(w*3.+oS)*2.4+e*9.)*1.9,band*.38);reflectedLight.indirectSpecular*=f*mix(vec3(1.),vec3(.78,.66,.55),liq);}`)};
  m.customProgramCacheKey=()=>'oilstain';return m}
// lay (or relay) a stain under key; R metres wide, liq 0..1 how much stands on top
function oilStain(key,x,y,z,R,liq){let s=OILV.stains.get(key);const Rq=Math.ceil(R*4)/4;
  if(!s){s={mesh:null,R:0};OILV.stains.set(key,s)}
  if(!s.mesh){const under=skyAt(x,y+.5,z)<.35;s.mesh=new THREE.Mesh(new THREE.BufferGeometry(),oilStainMat(under));s.mesh.receiveShadow=true;s.mesh.renderOrder=1;s.mesh.material.userData.U.oS.value=Math.abs(x*7.31+z*3.17)%97;scene.add(s.mesh);s.R=0}
  const U=s.mesh.material.userData.U;U.oC.value.set(x,z);U.oR.value=R;U.oL.value=liq;
  if(s.R!==Rq||Math.abs(s.y-y)>.2||s.stale){s.R=Rq;s.y=y;s.stale=false;const H=Rq*1.3,n=Math.min(56,Math.ceil(H*2/.28)),P=[],K=[],I=[];
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const px=x-H+i*2*H/n,pz=z-H+j*2*H/n,f=oilFloor(px,pz,y+1.3,3.2),ok=f!==null&&Math.abs(f-y)<1.5;
      // the floor found to a quarter metre, then closed in on the true surface
      let h=ok?f:y;if(ok){let lo=h-.25,hi=h;for(let k=0;k<5;k++){const c=(lo+hi)/2;if(dens(px,c,pz)>0)lo=c;else hi=c}h=hi}P.push(px,h+.035,pz);K.push(ok?1:0)}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;I.push(a,b,a+1,a+1,b,b+1)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('k',new THREE.Float32BufferAttribute(K,1));g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();s.mesh.geometry.dispose();s.mesh.geometry=g}
  return s}
function oilUnstain(key){const s=OILV.stains.get(key);if(s?.mesh){scene.remove(s.mesh);s.mesh.geometry.dispose();s.mesh.material.dispose()}OILV.stains.delete(key)}
// fallen rock along the waterline, so the edge of a pool is a broken shore and not a compass line
function oilShore(p){if(!OILV.rock){const g=new THREE.IcosahedronGeometry(1,1),P=g.attributes.position;
    for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),k=.55+.75*noise(x*1.7+y,z*1.7-y,71)+.3*noise(x*4+y*3,z*4,72);P.setXYZ(i,x*k,y*k*.62,z*k)}g.computeVertexNormals();OILV.rock=g;
    OILV.rockMat=pbrMat?pbrMat('ground/shale',{tint:'#6e5645',wet:.45,scale:.6}):new THREE.MeshStandardMaterial({color:'#2b1f18',roughness:.4,flatShading:true})}
  const m=new THREE.InstancedMesh(OILV.rock,OILV.rockMat,110),y=p.oil+.12;let n=0;
  for(let i=0;i<110;i++){const a=(i+hash(i,p.id,181)*.9)*TAU/110,c=Math.cos(a),s=Math.sin(a);let r=1;while(r<p.rx+1.2&&dens(p.x+c*r,y,p.z+s*r)<=0)r+=.2;if(r>=p.rx+1.2)continue;
    // bunched: tongues of rubble reach out, with bare wall between them
    const heap=noise(Math.cos(a)*3+p.x,Math.sin(a)*3+p.z,182),h=hash(i,p.id,183),size=.05+h*h*h*.75+Math.max(0,heap-.55)*1.3*hash(i,p.id,184),shape=hash(i,p.id,189),wide=shape<.3?1.8:shape>.88?.7:1,tall=shape<.3?.35:shape>.88?1.9:.6+hash(i,p.id,188)*.7,back=r-hash(i,p.id,185)**2*(.3+Math.max(0,heap-.45)*4);
    _m.compose(_p.set(p.x+c*back,y-size*.12,p.z+s*back),_qt.setFromEuler(_e.set((h-.5)*.7,hash(i,p.id,186)*TAU,(hash(i,p.id,187)-.5)*.7)),_s.set(size*wide,size*tall,size*(.6+hash(i,p.id,190)*.7)));m.setMatrixAt(n,_m);const k=hash(i,p.id,191);m.setColorAt(n++,_oc.setRGB(.45+k*1.1,.45+k*.95+hash(i,p.id,192)*.15,.45+k*.8))}
  m.count=n;m.receiveShadow=true;m.computeBoundingSphere();scene.add(m);return m}
// pools get their own surface, and every struck well keeps a stain round its mouth
function oilLook(){const c=camera.position,dirty=OILV.dirty;OILV.dirty=false;
  for(const p of POCKETS){if(p.mesh){const d=Math.hypot(c.x-p.x,c.z-p.z);let v=OILV.pools.get(p);if(!v)OILV.pools.set(p,v={mesh:null,stale:true});if(dirty)v.stale=true;
      if(p.mesh!==v.mesh||v.stale&&d<40){const g=oilPoolGeo(p);p.mesh.geometry.dispose();p.mesh.geometry=g;if(v.shore){scene.remove(v.shore);v.shore.dispose()}v.shore=oilShore(p);p.mesh.material=oilPoolMat();p.mesh.onBeforeRender=(r,sc,cam)=>oilMirror(r,sc,cam,p.mesh,p);oilShell(p);v.mesh=p.mesh;v.stale=false}p.mesh.position.y=p.oil}
    if(p.open&&p.hole){const[x,z]=p.hole,k='well'+p.id,s=OILV.stains.get(k);if(s&&dirty)s.stale=true;
      if(Math.hypot(c.x-x,c.z-z)<130)oilStain(k,x,p.top??surf(x,z),z,9,p.gush>0?.56:.44)}
    else if(OILV.stains.has('well'+p.id))oilUnstain('well'+p.id)}}
// drops falling from leaking pipes
function oilDrips(){if(!OILV.drip){const m=new THREE.MeshStandardMaterial({roughness:.04,metalness:0});m.color.setRGB(.012,.007,.004);OILV.drip=new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),m,60);OILV.drip.frustumCulled=false;scene.add(OILV.drip)}
  const M=_oilM,c=camera.position;let n=0;
  for(const b of blds){if(n>56)break;if(!b.leak||b.type!=='pipe'||!b.fn||b.fn.vol<.5||b.fn.fl==='gas')continue;const q=b.pts[b.pts.length>>1];if(q.distanceTo(c)>35)continue;
    const fall=b.dripH??=(q.y-.3-(oilFloor(q.x,q.z,q.y-.3,8)??q.y-3));
    for(let i=0;i<4;i++){const t=(OILV.t.value*.9+i*.29+b.id*.13)%1,hang=t<.45,u=hang?0:(t-.45)/.55,dy=Math.min(4.9*u*u*.5,fall),w=hang?.012+.022*t/.45:.02,o=(i-1.5)*.16;
      const nx=b.pts[(b.pts.length>>1)+1]||b.pts[0];_oilD.subVectors(nx,q).setY(0).normalize();
      M.makeScale(w,hang?w*1.3:w*(1+u*2.6),w);M.setPosition(q.x+_oilD.x*o,q.y-.31-dy,q.z+_oilD.z*o);OILV.drip.setMatrixAt(n++,M)}}
  OILV.drip.count=n;OILV.drip.instanceMatrix.needsUpdate=true}
const _oc=new THREE.Color(),_oilM=new THREE.Matrix4(),_oilD=new THREE.Vector3();
// the black run-down on the pipe itself, and a red tie so the leak can still be found
function oilLeakMats(){if(OILV.mats.run)return OILV.mats;const m=new THREE.MeshStandardMaterial({roughness:.05,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  m.onBeforeCompile=sh=>{oilWorld(sh);sh.vertexShader='varying vec2 vQ;varying float vD;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvQ=uv;vD=-normal.y;');
    sh.fragmentShader=OILGLSL+'varying vec2 vQ;varying float vD;\n'+sh.fragmentShader
     .replace('#include <map_fragment>',`float c=1.-abs(vQ.x-.5)*2.,a=vQ.x*44.;
       // wet round the split, fingers running down the sides, everything under it black
       // a wet band wrapped round the split, the underside black either way along, a brown film at every edge
       float ang=vD*2.2,g=on(vec2(a*.45,ang*1.7))-.5,h=on(vec2(a*1.6,ang*3.-oT*.04))-.5;
       float band=smoothstep(.7,.92,c+g*.22+h*.08+max(vD,0.)*.08),under=smoothstep(-.05,.12,vD-(1.02-c*.95)+g*.45+h*.18)*smoothstep(0.,.25,c);
       float wk=max(band,under),halo=max(smoothstep(.55,.85,c+g*.3),smoothstep(-.3,.1,vD-(1.02-c*.95)+g*.5)*smoothstep(0.,.3,c));
       wk=max(wk,halo*(.3+.25*(h+.5)));
       diffuseColor=vec4(mix(vec3(.06,.028,.01),vec3(.006,.004,.003),smoothstep(.4,.9,wk)),smoothstep(0.,.5,wk));if(diffuseColor.a<.02)discard;`)};
  const tie=new THREE.MeshStandardMaterial({color:'#8c1c12',emissive:'#3a0602',roughness:.62,metalness:0});
  return Object.assign(OILV.mats,{run:m,tie})}

// ---- pipe hardware: bolted flanges, weld beads, saddles on posts, a drain cock with its wheel, weeps under joints
const PIPEFIT={mats:null,geo:null};
function fitParts(){if(PIPEFIT.geo)return PIPEFIT.geo;const c=(r,h,n=20,open=false)=>new THREE.CylinderGeometry(r,r,h,n,1,open).toNonIndexed();
  const merge=L=>{const P=[],N=[];for(const[g,m]of L){const q=g.clone();if(m)q.applyMatrix4(m);P.push(...q.attributes.position.array);N.push(...q.attributes.normal.array);q.dispose()}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));return g};
  const at=(x,y,z,rx=0,rz=0)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,0,rz)),new THREE.Vector3(1,1,1));
  // a joint lies along y: two plates with a dark gasket line between, six studs right through them
  const flange=[[c(.43,.055),at(0,.038,0)],[c(.43,.055),at(0,-.038,0)],[c(.355,.13,16,true),at(0,0,0)]],bolt=c(.033,.2,6),nut=c(.052,.032,6);
  for(let i=0;i<8;i++){const a=i*TAU/8,x=Math.cos(a)*.375,z=Math.sin(a)*.375;flange.push([bolt,at(x,0,z)],[nut,at(x,.082,z)],[nut,at(x,-.082,z)])}
  const weld=new THREE.TorusGeometry(.299,.014,4,18).toNonIndexed();weld.rotateX(Math.PI/2);
  // a saddle: strap over the pipe (z along the run), a foot either side
  const strap=new THREE.TorusGeometry(.322,.022,4,12,Math.PI).toNonIndexed(),saddle=merge([[strap,at(0,0,0)],[new THREE.BoxGeometry(.74,.05,.16).toNonIndexed(),at(0,-.335,0)],[c(.026,.07,6),at(-.322,-.29,0)],[c(.026,.07,6),at(.322,-.29,0)]]);
  const post=merge([[c(.068,1,10),at(0,-.5,0)]]),foot=merge([[new THREE.BoxGeometry(.44,.16,.44).toNonIndexed(),at(0,-.04,0)]]),plate=merge([[new THREE.BoxGeometry(.3,.035,.3).toNonIndexed(),at(0,.055,0)],...[[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,z])=>[c(.026,.05,6),at(x*.11,.09,z*.11)])]);
  // a drain cock: stub up, body, spindle, hand wheel
  const cock=merge([[c(.075,.16,10),at(0,.36,0)],[c(.11,.14,10),at(0,.5,0)],[c(.022,.16,6),at(0,.63,0)],[c(.055,.22,8),at(.12,.5,0,0,Math.PI/2)]]);
  const rim=new THREE.TorusGeometry(.15,.022,5,18).toNonIndexed();rim.rotateX(Math.PI/2);const wheel=merge([[rim,at(0,.71,0)],[new THREE.BoxGeometry(.29,.018,.028).toNonIndexed(),at(0,.71,0)],[new THREE.BoxGeometry(.028,.018,.29).toNonIndexed(),at(0,.71,0)]]);
  const weep=new THREE.SphereGeometry(1,10,6).toNonIndexed();weep.scale(.09,.022,.13);
  return PIPEFIT.geo={merge,flange:merge(flange),weld:merge([[weld]]),saddle,post,foot,plate,cock,wheel,weep:merge([[weep]])}}
function fitMats(){if(PIPEFIT.mats)return PIPEFIT.mats;const oil=new THREE.MeshStandardMaterial({roughness:.05,metalness:0});oil.color.setRGB(.01,.006,.004);
  const plain=(color,roughness,metalness)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  return PIPEFIT.mats={weld:slotMat('cast_iron'),steel:slotMat('steel'),rust:slotMat('rust'),dark:slotMat('painted_dark'),conc:slotMat('concrete'),
    red:slotMat('painted_coral'),oil}}
// b.fit holds meshes, so it is hidden from anything that copies a building's data (saves, undo snapshots)
function pipeFit(b){if(b.type!=='pipe'||!b.vis)return;for(const m of b.fit||[])if(m.geometry){b.vis.remove(m);m.geometry.dispose()}
  Object.defineProperty(b,'fit',{value:[],writable:true,enumerable:false,configurable:true});b.fitOld=false;
  const G=fitParts(),M=fitMats(),C=new THREE.CatmullRomCurve3(b.pts),L=C.getLength();if(!(L>.8))return;
  const out={weld:[],steel:[],rust:[],dark:[],conc:[],red:[],oil:[]},q=new THREE.Quaternion(),one=new THREE.Vector3(1,1,1),Z=new THREE.Vector3(0,0,1);
  const along=d=>{const u=clamp(d/L,0,1);return[C.getPointAt(u),C.getTangentAt(u)]};
  const put=(mat,g,p,quat,s=one)=>out[mat].push([g,new THREE.Matrix4().compose(p,quat,s)]);
  const axis=t=>new THREE.Quaternion().setFromUnitVectors(UP,t);
  // bolted joints at both ends and about every six metres, welds between them
  const n=Math.max(1,Math.round(L/6)),joints=[];for(let i=0;i<=n;i++)joints.push(i?i<n?i*L/n:L-.24:.24);
  joints.forEach((d,i)=>{const[p,t]=along(d);put('steel',G.flange,p,axis(t));if((b.id*7+i*13)%3===0&&Math.abs(t.y)<.6)put('oil',G.weep,p.clone().add(new THREE.Vector3(0,-.425,0)),q)});
  for(let d=2;d<L-1;d+=2)if(joints.every(j=>Math.abs(j-d)>.6)){const[p,t]=along(d);put('weld',G.weld,p,axis(t))}
  // posts carry the run wherever the ground is within reach below it
  for(let d=1.3;d<L-1;d+=3.6){const[p,t]=along(d);if(Math.abs(t.y)>.45)continue;const f=oilFloor(p.x,p.z,p.y-.4,3.4);if(f===null)continue;let lo=f-.25,hi=f;for(let k=0;k<5;k++){const c=(lo+hi)/2;if(dens(p.x,c,p.z)>0)lo=c;else hi=c}
    const drop=p.y-.34-hi;if(drop<.06||drop>3.2)continue;const yaw=new THREE.Quaternion().setFromAxisAngle(UP,Math.atan2(t.x,t.z));
    put('dark',G.saddle,p,yaw);put('dark',G.post,new THREE.Vector3(p.x,p.y-.34,p.z),yaw,new THREE.Vector3(1,drop+.06,1));const base=new THREE.Vector3(p.x,hi+.02,p.z);put('conc',G.foot,base,yaw);put('dark',G.plate,base,yaw)}
  if(L>6){const[p,t]=along(1.15);if(Math.abs(t.y)<.4){const yaw=new THREE.Quaternion().setFromAxisAngle(UP,Math.atan2(t.x,t.z));put('steel',G.cock,p,yaw);put('red',G.wheel,p,yaw)}}
  for(const k in out){if(!out[k].length)continue;const m=new THREE.Mesh(G.merge(out[k]),M[k]);m.castShadow=m.receiveShadow=true;b.vis.add(m);b.fit.push(m)}}
// hardware is only worth drawing close to; rebuild where digging took the ground from under a post
function fitTick(){const c=camera.position;let built=0;for(const b of blds){if(b.type!=='pipe'||!b.fit)continue;if(b.fitOld&&built++<2){pipeFit(b);netsDirty=true}
  const p=b.pts[b.pts.length>>1],d=Math.hypot(p.x-c.x,p.z-c.z)-(b.len||0)/2,on=d<(b.fitOn?46:40);if(on!==b.fitOn){b.fitOn=on;for(const m of b.fit)m.visible=on}}}

// ---- spills
const oilFloor=(x,z,from,deep=40)=>{for(let y=from;y>from-deep&&y>3;y-=.25)if(dens(x,y,z)>0)return y+.25;return null};
function oilDrop(s){if(s.key){oilUnstain(s.key);s.key=null}}
// add spilled oil at a floor point, merging with a puddle already there
function oilSpill(x,y,z,v){let s=OIL.spills.find(s=>Math.hypot(s.x-x,s.z-z)<2.4&&Math.abs(s.y-y)<1.5);
  if(!s){if(OIL.spills.length>=40)return;OIL.spills.push(s={x,y,z,v:0})}s.v=Math.min(60,s.v+v)}
// dug holes around a gusher, where the fallout collects
function oilHoles(p){const[hx,hz]=p.hole,o=[];for(let dx=-16;dx<=16;dx+=2)for(let dz=-16;dz<=16;dz+=2){const d=Math.hypot(dx,dz);if(d<3||d>17)continue;const x=hx+dx,z=hz+dz,top=surf(x,z),y=oilFloor(x,z,top+.3);if(y!==null&&top-y>1.2&&y>p.oil+2)o.push({x,y,z,d})}
  return o.sort((a,b)=>(a.y+a.d*.3)-(b.y+b.d*.3)).slice(0,7)}
function oilPuddles(){for(let i=OIL.spills.length;i--;){const s=OIL.spills[i];if(s.v<.2){oilDrop(s);OIL.spills.splice(i,1);continue}
    const y=oilFloor(s.x,s.z,s.y+.3,12);if(y!==null&&Math.abs(y-s.y)>.3)s.y=y;
    const r=.55+Math.sqrt(s.v)*.3;s.key??='spill'+(OILV.n=(OILV.n||0)+1);oilStain(s.key,s.x,s.y,s.z,r,Math.min(.72,.55+s.v*.012))}}

// ---- gas
function oilBurst(p){p.gp=.3;p.gas=Math.max(0,p.gas-400);OIL.warn[p.id]=0;p.hole??=[p.x,p.z];p.top??=surf(p.x,p.z);p.gush=8;p.holes=null;
  for(const b of blds)if(b.type==='pump'&&b.pk===p.id)b.dmg=1;oilShock(p.x,p.oil+3,p.z,11);shake=1.4;snd.boom();snd.gusher();
  burst(p.x,p.top+1,p.z,110,{c:'#ff8a2c',v:7,vy:5,l:1.3,s:1.8,s2:3.4,a:.95,g:-2,rad:1.5});burst(p.x,p.top+2,p.z,60,{c:'#ffd36a',v:5,vy:9,l:.9,s:1.2,s2:.4,g:4});burst(p.x,p.top+3,p.z,90,{c:'#241b19',v:4,vy:8,l:3.4,s:1.6,s2:4.5,a:.85,g:-.6,rad:1});
  const d=Math.hypot(pl.x-p.x,pl.z-p.z);if(d<11){const k=8/Math.max(2,d);pl.vx+=(pl.x-p.x)*k;pl.vz+=(pl.z-p.z)*k;pl.vy+=7}
  toast('Gas burst!','The pumpjack is wrecked and nearby pipes are leaking. Repair them, then tap the gas before it builds again.')}
function oilGasTick(p,dt){if(!p.open||p.gas<=0){p.gp=Math.max(0,p.gp-dt/60);return}if(!unlocked.has('pump'))return;
  p.gp=Math.min(1,p.gp+dt/OILK.gasTime);const w=OIL.warn[p.id]||0;
  const say=(lv,t,s)=>{if(w<lv&&p.gp>=lv/100){OIL.warn[p.id]=lv;toast(t,s)}};
  say(5,'This pool has a gas cap','Put a Gas tap above it and pipe the gas to a flare stack or oil generator, or it will burst.');
  say(50,'Gas is building up','Pressure is half way to bursting. A Gas tap above the pool will draw it off.');
  say(75,'Gas pressure high','About two minutes before it bursts.');
  say(90,'Gas about to burst','Less than a minute. Stand clear, or draw the gas off now.');
  if(p.gp<.4&&w>=50)OIL.warn[p.id]=5;
  if(p.gp>.75&&p.hole!==undefined&&Math.random()<dt*14*p.gp&&Math.hypot(pl.x-p.x,pl.z-p.z)<60)part(p.x+(Math.random()-.5)*5,surf(p.x,p.z)+.2,p.z+(Math.random()-.5)*5,0,2.5,0,1.4,.2,1.2,'#dfe8ea',.45,-.5);
  if(p.gp>=1)oilBurst(p)}

// ---- gauges: a board showing flow and pressure on pumpjacks and gas taps
function oilGauge(b){let g=OIL.gauges.get(b);if(!g){const c=document.createElement('canvas');c.width=256;c.height=160;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const mat=new THREE.MeshBasicMaterial({map:t});
    const G=new THREE.Group(),geo=new THREE.PlaneGeometry(2.56,1.6),post=new THREE.Mesh(new THREE.BoxGeometry(.16,2.6,.16),LM.dark);post.position.y=1.3;const back=new THREE.Mesh(geo,mat),front=new THREE.Mesh(geo,mat);front.position.set(0,3.4,.09);back.position.set(0,3.4,-.09);back.rotation.y=Math.PI;G.add(post,front,back);
    G.position.set(...{pump:[2.6,0,2.5],rig:[-3.3,-.4,2.7]}[b.type]??[-1.7,0,1.7]);b.vis.add(G);OIL.gauges.set(b,g={c,t,G,key:''})}return g}
function oilDraw(b,head,big,frac,col,sub){const g=oilGauge(b),key=head+big+Math.round(frac*50)+col+sub;if(key===g.key)return;g.key=key;const x=g.c.getContext('2d');
  x.fillStyle='#123c3e';x.fillRect(0,0,256,160);x.strokeStyle=col;x.lineWidth=10;x.strokeRect(5,5,246,150);x.textAlign='center';
  const say=(t,y,w,px)=>{x.font=`${w} ${px}px "Barlow Condensed",sans-serif`;x.fillText(t,128,y,226)};
  x.fillStyle='#e9e3d2';say(head,30,600,24);say(big,104,700,big.length>4?58:88);
  x.fillStyle='#0a2223';x.fillRect(18,108,220,18);x.fillStyle=col;x.fillRect(18,108,220*clamp(frac,0,1),18);x.fillStyle='#e9e3d2';say(sub,147,600,22);g.t.needsUpdate=true}

// boards turn to face whoever is looking
function oilFace(){for(const[b,g]of OIL.gauges){const v=b.vis.position,G=g.G.position,a=b.vis.rotation.y,x=v.x+G.x*Math.cos(a)+G.z*Math.sin(a),z=v.z-G.x*Math.sin(a)+G.z*Math.cos(a);g.G.rotation.y=Math.atan2(camera.position.x-x,camera.position.z-z)-a}}

// ---- per step
// why a fluid port is getting nothing
function oilDry(b,i){const l=use.get(pk(b.id,i)),n=l&&l.fn;if(!l)return'No pipe connected';if(n&&n.vol<1){if(n.leak)return'The pipe is leaking: dismantle it (F) and lay it again';if(n.shut)return'A valve is closed';return'The pipe is empty'}return''}
// count my powered machines on their network unless the factory already did
function oilDraws(b,on){const d=BUILD[b.type];if(!b.pow){b.why=b.pn&&b.pn.trip?'Fuse blown':b.pn&&b.pn.cap>0?'No power':'Not connected to power';return false}
  if(on&&!b.busy){const n=b.pn;n.dem+=d.mw;anyDemand+=d.mw;if(n.dem>n.cap&&!n.trip){n.trip=true;onTrip(n)}}return true}
function oilSim(dt){
  if(fnets!==OIL.nets||(OIL.clock+=dt)>1){OIL.clock=0;oilSurvey()}
  for(const n of fnets)n.leak=n.shut=false;
  for(const b of blds){if(b.type==='pipe'){if(b.leak&&b.fn){const n=b.fn;n.leak=true;if(n.vol>0){const q=Math.min(n.vol,1.5*dt),m=b.pts[b.pts.length>>1],fl=n.fl;n.vol-=q;b.drip=(b.drip||0)+q;
          if(m.distanceTo(camera.position)<60)for(let i=0;i<2;i++)part(m.x,m.y+.25,m.z,(Math.random()-.5)*2.6,.6+Math.random()*2.2,(Math.random()-.5)*2.6,.9,fl==='gas'?.32:.025+Math.random()*.04,fl==='gas'?.12:.03,fl==='gas'?'#cfdde2':'#0e0a0b',.95,fl==='gas'?-2:9,fl==='gas'?undefined:3);
          if(b.drip>2&&fl!=='gas'){const y=oilFloor(m.x,m.z,m.y,8);if(y!==null)oilSpill(m.x,y,m.z,b.drip);b.drip=0}}}}
    else if(b.type==='valve'&&b.shut)for(let i=0;i<2;i++){const l=use.get(pk(b.id,i));if(l?.fn)l.fn.shut=true}}
  for(const p of POCKETS){oilGasTick(p,dt);p.rate=Math.round(oilFlow(p))}
  for(const b of blds){const d=BUILD[b.type];if(d.link)continue;
    if(b.type==='pump'){const p=POCKETS[b.pk],L=OIL.lift.get(b),k=L?L.k:1;if(b.dmg){b.busy=b.act=false;p.rate=0;b.why='Wrecked by a gas burst: press E to repair';continue}
      p.rate=Math.round(oilFlow(p)*k);if(b.act)p.out+=p.rate/60*dt;
      const n=netAt(b,0),stuck=n&&(n.vol>=n.cap-.5||n.fl&&n.fl!=='crude'),lost=k<.99?` · pipe climbs ${Math.round(L.lift)} m: add a booster pump`:'';
      if(b.act&&!stuck)b.why=`Pumping ${p.rate} m³ a minute · pressure ${Math.round(oilPressure(p)*100)}%${lost}`;
      else if(n&&(stuck||!b.busy)&&!(b.busy&&!b.pow)){b.why=n.leak?'The pipe is leaking: dismantle it (F) and lay it again':n.shut&&n.vol>=n.cap-.5?'Stopped: a valve is closed':n.fl&&n.fl!=='crude'?`Pipe holds ${ITEMS[n.fl].n.toLowerCase()}: flush it or lay a separate pipe`:'The pipe is full: use the oil, store it or flare it'}}
    else if(b.type==='booster'){const on=oilDraws(b,true);b.act=on&&!!b.fn;if(on)b.why=b.fn?`Boosting: pumpjacks on this pipe can lift ${OILK.head+b.fn.boost*OILK.boost} m`:'Connect it into a pipe run'}
    else if(b.type==='valve'){b.act=!b.shut;b.why=b.shut?'Closed: nothing gets through':'Open'}
    else if(b.type==='injector'){const p=oilPool(b),n=netAt(b,0),want=!!(p&&p.open&&p.out>1),on=oilDraws(b,want);b.act=on&&want;
      if(b.act){let k=1.6;if(n&&n.fl==='residue'&&n.vol>0){const q=Math.min(n.vol,dt);n.vol-=q;k=3.2;b.fed=1}else b.fed=0;p.out=Math.max(0,p.out-p.base*k/60*dt);b.why=`Raising pressure: ${Math.round(oilPressure(p)*100)}%${b.fed?' · fast, using residue':''}`}
      else if(on)b.why=!p?'No oil pool below: scan (V) and move it over one':!p.open?'The pool below is not open yet':'Pool is at full pressure'}
    else if(b.type==='gastap'){const p=oilPool(b),n=netAt(b,0),have=p&&p.open&&p.gas>0;b.out.gas??=0;
      if(have&&b.out.gas<4){const q=Math.min(p.gas,2.2*dt,p.gp*240+2.2*dt);p.gas-=q;p.gp=Math.max(0,p.gp-q/240);b.out.gas+=q;produced('gas',q);b.act=true}else b.act=false;
      b.why=!p?'No oil pool below: scan (V) and move it over one':!p.open?'The pool below is not open yet':p.gas<=0?'The gas cap is empty: safe to dismantle':b.act?`Drawing gas · pressure ${Math.round(p.gp*100)}%`:!use.get(pk(b.id,0))?'No pipe: the gas has nowhere to go':n&&n.fl&&n.fl!=='gas'?`Pipe holds ${ITEMS[n.fl].n.toLowerCase()}: gas needs its own pipe`:n&&n.leak?'The pipe is leaking: dismantle it (F) and lay it again':'Gas has nowhere to go: add a flare stack or oil generator';
      if(p)oilDraw(b,'GAS PRESSURE',Math.round(p.gp*100)+'%',p.gp,p.gp>.74?'#ff4a36':p.gp>.49?'#e8b928':'#57e08d',p.gas>0?Math.round(p.gas)+' m³ left':'vented')}
    else if(b.type==='sump'){const s=OIL.spills.filter(s=>Math.hypot(s.x-b.x,s.z-b.z)<5&&Math.abs(s.y-b.y)<4).sort((a,c)=>c.v-a.v)[0],room=(b.out.crude||0)<10,on=oilDraws(b,!!s&&room);b.act=on&&!!s&&room;
      if(b.act){const q=Math.min(s.v,3*dt);s.v-=q;b.out.crude=(b.out.crude||0)+q;produced('crude',q);b.why='Pumping up the spill'}
      else if(on)b.why=!s?'No spilled oil within 5 m':use.get(pk(b.id,0))?'The pipe is full':'Output full: connect a pipe'}
    else if(b.type==='flare'){const n=netAt(b,0);b.why=b.act?`Burning off ${ITEMS[n?.fl]?.n.toLowerCase()||'fluid'}`:oilDry(b,0)||'Nothing to burn'}
    else if(d.gen&&b.type!=='burner'){if(!b.busy){const w=oilDry(b,0);if(w)b.why=w}}
    else if(b.why?.startsWith('Waiting for ')&&RBY[b.rec]){const i=d.ports.findIndex(q=>q.k==='fi');if(i>=0&&Object.keys(RBY[b.rec].in).some(k=>ITEMS[k].fluid)){const w=oilDry(b,i);if(w)b.why+=': '+w.toLowerCase()}}}
}
// gushers feed the puddles; runs once a second while one is going
function oilFall(dt){OIL.fall=(OIL.fall||0)+dt;if(OIL.fall<.5)return;const t=OIL.fall;OIL.fall=0;
  for(const p of POCKETS)if(p.gush>0&&p.hole){p.holes??=oilHoles(p);p.holes.forEach(h=>oilSpill(h.x,h.y,h.z,9*t/p.holes.length))}else p.holes=null;oilPuddles()}
// pumpjack boards follow their pool
function oilBoards(){for(const b of blds)if(b.type==='pump'){const p=POCKETS[b.pk],f=oilPressure(p),L=OIL.lift.get(b);
    oilDraw(b,b.dmg?'PUMPJACK':'M³ A MINUTE',b.dmg?'WRECKED':''+p.rate,f,f>.5?'#57e08d':f>0?'#e8b928':'#ff8a3c',L&&L.k<.99?'needs a booster':'pressure '+Math.round(f*100)+'%')}}

// ---- panel extras and buttons
function oilPanel(b){let h='';
  if(b.type==='pump'){const p=POCKETS[b.pk],L=OIL.lift.get(b);h=`<section><h3>Reservoir</h3><p>Pressure ${Math.round(oilPressure(p)*100)}%. This pool can give ${Math.round(oilFlow(p))} m³ a minute now, and never less than ${Math.round(p.base*(OIL.legacy?1:OILK.floor))}. An Injection well on the ground above restores pressure.</p>${L?`<p>The pipe climbs ${Math.round(L.lift)} m. This pumpjack lifts ${L.head} m at full flow.</p>`:''}${p.gas>0?`<p><b class="bad">Gas cap ${Math.round(p.gp*100)}% of bursting.</b> Draw it off with a Gas tap.</p>`:''}${b.dmg?'<button data-oil="repair" class="go">Repair pumpjack</button>':''}</section>`}
  if(b.type==='valve')h=`<div class="row"><button data-oil="valve" class="go">${b.shut?'Open the valve':'Close the valve'}</button></div>`;
  return h}
function oilButton(e){const t=e.target.closest?.('[data-oil]'),b=panel?.b;if(!t||!b)return;if(e.type==='click'&&e.detail!==0)return;e.preventDefault();
  if(t.dataset.oil==='valve')oilValve(b,!b.shut);if(t.dataset.oil==='repair')b.dmg=0;snd.place();renderPanel()}
document.addEventListener('pointerdown',oilButton);document.addEventListener('click',oilButton);

// ---- hooks
hook('boot',()=>{const mach=PH.mach;PH.mach=()=>{const h=mach();return h&&h+oilPanel(panel.b)};
  const sc=scan;scan=function(){sc.apply(this,arguments);for(const m of marks)if(m.n==='Oil'){const p=POCKETS.find(p=>p.x===m.x&&p.z===m.z);if(p?.gas>0)m.sub+=' · gas cap'}drawMarks(true)}});
hook('build',b=>{if(b.type==='booster'||b.type==='valve'&&!b.shut){b.vol??=0;b.cap=2;netsDirty=true}if(b.type==='pipe'&&b.leak){b.mark=0;oilLeakMark(b)}});
hook('remove',b=>{const g=OIL.gauges.get(b);if(g){g.t.dispose();OIL.gauges.delete(b)}});
hook('dig',(x,y,z,r)=>{if(r>=4)oilShock(x,y,z,r);OILV.dirty=true;for(const s of OILV.stains.values())if(s.mesh&&Math.hypot(s.mesh.material.userData.U.oC.value.x-x,s.mesh.material.userData.U.oC.value.y-z)<s.R*1.3+r)s.stale=true});
hook('late',()=>{OILV.t.value=T%600;oilLook();oilDrips();fitTick()});
hook('build',b=>{if(b.type==='pipe'){b.fitOn=undefined;pipeFit(b)}});
hook('dig',(x,y,z,r)=>{for(const b of blds)if(b.type==='pipe'&&b.pts.some(q=>Math.abs(q.x-x)<r+1&&Math.abs(q.z-z)<r+1&&q.y-y<r+4&&y-q.y<r))b.fitOld=true});
// stored oil reads as oil too: near black and glossy, fuel clear amber
// thrown blots (fx.js) mirror less sky, so they read as soaked oil, not blue discs
hook('start',()=>{const m=fxSplats.material;m.color.set('#110a06');m.envMapIntensity=.45;m.roughness=.09;m.opacity=.88;
});
hook('breach',p=>{p.holes=null});
hook('sim',oilSim);
hook('tick',oilFall);
hook('late',dt=>{oilFace();if((OIL.board=(OIL.board||0)+dt)>.3){OIL.board=0;oilBoards()}});
hook('start',cont=>{if(!cont)oilReset()});
// pipe skin: painted steel like the machines', in its fluid's colour, so a line can be read from across the yard
const OIL_PAINT={none:'#8b8d86',crude:'#1d1b1a',residue:'#3a231a',fuel:'#b0701c',naphtha:'#cbbd74',gas:'#5d8a5c'};
hook('boot',()=>{for(const k in OIL_PAINT)FM[k]=pbrMat('metal/painted',{color:OIL_PAINT[k],tint:new THREE.Color(OIL_PAINT[k]).multiplyScalar(1.55).getHex(),wear:.45,dirt:.55});for(const b of blds)if(b.vis&&b.type==='pipe')b.vis.children[0].material=FM[b.fn?.fl||'none']})
hook('save',x=>{x.oil={legacy:OIL.legacy,p:POCKETS.map(p=>[+p.out.toFixed(1),+p.gp.toFixed(3),Math.round(p.gas)]),s:OIL.spills.map(s=>[+s.x.toFixed(1),+s.y.toFixed(1),+s.z.toFixed(1),+s.v.toFixed(1)])}});
hook('load',x=>{oilReset();const o=x.oil;
  if(o){OIL.legacy=!!o.legacy;o.p.forEach(([out,gp,gas],i)=>Object.assign(POCKETS[i],{out,gp,gas}));OIL.spills=o.s.map(([x,y,z,v])=>({x,y,z,v}))}
  else{OIL.legacy=true;for(const b of blds)if(b.type==='pump')b.free=1;for(const p of POCKETS)if(p.open)p.gas=0}
  for(const p of POCKETS)p.rate=Math.round(oilFlow(p));oilCatchUp();oilPuddles()});

// ---- wave 4: the refinery splits a barrel and the rig shows what it has swallowed, readable at the machine itself.
// Runtime meshes on b.vis: the k-th fluid outlet carries the k-th fluid of the recipe's out; unused outlets stay capped.
const OIL_DECK={built:new Map(),mat:null,liq:{}};
// what stands in a glass is lit from within a little, so that its colour reads in shade
const OIL_GLASS={none:'#555650',crude:'#070605',residue:'#1c0b04',fuel:'#b45f00',naphtha:'#c9ae22',gas:'#2f8a3c'};
function oilLiquid(fl){const c=OIL_GLASS[fl]||OIL_GLASS.none;return OIL_DECK.liq[fl]??=new THREE.MeshStandardMaterial({color:c,roughness:.35,metalness:0,envMapIntensity:fl==='residue'||fl==='crude'?0:.12,emissive:c,emissiveIntensity:.28})}
function oilDeckMats(){return OIL_DECK.mat||(OIL_DECK.mat={iron:slotMat('cast_iron'),steel:slotMat('steel'),dark:slotMat('painted_dark'),
  glass:new THREE.MeshStandardMaterial({color:'#cfe4e0',roughness:.06,metalness:0,transparent:true,opacity:.1,depthWrite:false,envMapIntensity:.6})})}
function oilRun(pts,r,mat){const parts=[],m=new THREE.Matrix4(),q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1);
  for(let i=0;i<pts.length;i++){const a=new THREE.Vector3(...pts[i]);
    if(i){const p=new THREE.Vector3(...pts[i-1]),d=a.clone().sub(p),L=d.length();q.setFromUnitVectors(Y,d.normalize());
      parts.push(new THREE.CylinderGeometry(r,r,L,12,1,true).applyMatrix4(m.compose(p.add(a).multiplyScalar(.5),q,one)))}
    if(i&&i<pts.length-1)parts.push(new THREE.SphereGeometry(r,12,8).translate(a.x,a.y,a.z))}
  const x=new THREE.Mesh(THREE.BufferGeometryUtils?THREE.BufferGeometryUtils.mergeBufferGeometries(parts):oilMerge(parts),mat);x.castShadow=x.receiveShadow=true;return x}
function oilMerge(list){const out=new THREE.BufferGeometry(),flat=list.map(g=>g.index?g.toNonIndexed():g);
  for(const n of ['position','normal','uv']){const size=flat[0].attributes[n].itemSize,A=new Float32Array(flat.reduce((s,g)=>s+g.attributes[n].count*size,0));let at=0;
    for(const g of flat){A.set(g.attributes[n].array,at);at+=g.attributes[n].count*size}out.setAttribute(n,new THREE.BufferAttribute(A,size))}
  return out}
function oilPiece(geo,mat,x,y,z,G){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;G.add(m);return m}
const oilCyl=(r,h,n=16,open=false)=>new THREE.CylinderGeometry(r,r,h,n,1,open);
// one sight glass: caps, two guard rods, glass tube, and the liquid that stands in it
function oilGlass(G,x,y,z,h,r){const M=oilDeckMats();
  for(const e of[0,h]){oilPiece(oilCyl(r*1.55,.12,14),M.iron,x,y+e,z,G)}
  for(const s of[-1,1])oilPiece(oilCyl(.018,h,6),M.steel,x+r*1.3,y+h/2,z+s*r*.7,G);
  for(let i=1;i<4;i++)oilPiece(new THREE.BoxGeometry(.025,.018,r*.9),M.dark,x+r*1.34,y+h*i/4,z,G);
  const liq=oilPiece(oilCyl(r*.82,1,14).translate(0,.5,0),FM.none,x,y+.06,z,G);liq.castShadow=false;liq.renderOrder=1;
  const gl=oilPiece(oilCyl(r,h-.1,18,true),M.glass,x,y+h/2,z,G);gl.castShadow=false;gl.renderOrder=2;
  return{liq,h:h-.14,lv:0}}
const OIL_REF={ports:[-1.8,0,3],tap:[5.6,3.9,2.3]};
function oilRefineryDeck(b){const M=oilDeckMats(),G=new THREE.Group(),D={G,glass:[],line:[],collar:[],cap:[],rec:null};
  OIL_REF.ports.forEach((z,k)=>{
    if(k){const s=oilPiece(oilCyl(.3,.34,20),M.iron,3.32,1.2,z,G);s.rotation.z=Math.PI/2;oilPiece(new THREE.BoxGeometry(.5,.95,.5),M.dark,3.05,.62,z,G)}
    const col=oilPiece(new THREE.TorusGeometry(.335,.075,10,28),FM.none,3.4,1.2,z,G);col.rotation.y=Math.PI/2;D.collar.push(col);
    const cap=oilPiece(oilCyl(.27,.09,20),M.dark,3.52,1.2,z,G);cap.rotation.z=Math.PI/2;D.cap.push(cap);
    const h=OIL_REF.tap[k],x=2.75+k*.14;const run=oilRun([[1.7,h,1.7],[x,h,z===3?2.7:z],[x,h,z],[x,1.2,z],[3.3,1.2,z]],.13,FM.none);G.add(run);D.line.push(run);
    D.glass.push(oilGlass(G,3.36,1.75,z+(k?0:.02),1.5,.17))});
  return D}
function oilRefineryTick(b,D,dt){const r=RBY[b.rec],outs=r?Object.keys(r.out).filter(k=>ITEMS[k].fluid):[];
  if(D.rec!==b.rec){D.rec=b.rec;D.glass.forEach((g,k)=>{const fl=outs[k],m=FM[fl||'none'];g.liq.material=oilLiquid(fl);D.collar[k].material=m;D.line[k].material=m;D.line[k].visible=!!fl;D.cap[k].visible=!fl})}
  D.glass.forEach((g,k)=>{const fl=outs[k],want=fl?Math.min(1,(b.out?.[fl]||0)/30):0;g.lv+=(want-g.lv)*Math.min(1,dt*2.5);
    const slosh=(b.spin||0)*.014*Math.sin(T*5.3+k*2)*Math.sin(T*1.7+k);g.liq.visible=!!fl;g.liq.scale.y=Math.max(.04,g.lv+slosh)*g.h})}
// the drill string: it runs down the shaft as far as the bit has got, a collar at every joint, and the depth is on a board
function oilRigDeck(b){const M=oilDeckMats(),G=new THREE.Group();
  const pipe=oilPiece(oilCyl(.17,1,12,true).translate(0,-.5,0),M.steel,0,.2,0,G),joints=[];return{G,pipe,joints,y:0}}
function oilRigTick(b,D,dt){const depth=Math.max(0,b.y-(b.dy??b.y)),M=oilDeckMats();D.pipe.visible=depth>.1;D.pipe.scale.y=Math.max(.1,depth+.2);
  while(D.joints.length<Math.floor(depth/2)){oilPiece(oilCyl(.25,.26,14),M.iron,0,-2*D.joints.length-1,0,D.G);D.joints.push(1)}
  // the top drive carries one joint down (2 m), lets go, climbs back fast and takes the next
  const drill=b.an?.[0]?.[0];if(drill){const f=(depth/2)%1,lift=!b.fin&&(b.spin??0)>.01&&f>.8,u=lift?(f-.8)/.2:0,e=u*u*(3-2*u);drill.position.y=6.4-2*Math.min(1,f/.8)+2*(e+.06*Math.sin(Math.PI*u)*e);
    b.an[0][1]=()=>{};drill.rotation.y+=dt*8*(b.spin??0)*(lift?.25:1)}
  oilDraw(b,'DEPTH',Math.round(depth)+' m',Math.min(1,depth/40),b.fin?'#e8b23c':b.busy?'#6fd08c':'#e2604a',b.fin||!b.busy?b.why||'':['casing','mud','bit'].map(k=>k+' '+Math.floor(b.inp?.[k]||0)).join('  '))}
function oilDeck(dt){const c=camera.position;for(const b of blds){if(b.type!=='refinery'&&b.type!=='rig'||!b.vis)continue;
  let D=OIL_DECK.built.get(b);const near=Math.hypot(b.x-c.x,b.z-c.z)<90;
  if(!D||D.G.parent!==b.vis){if(!near)continue;D=b.type==='rig'?oilRigDeck(b):oilRefineryDeck(b);b.vis.add(D.G);OIL_DECK.built.set(b,D)}
  if(near)(b.type==='rig'?oilRigTick:oilRefineryTick)(b,D,dt)}}
hook('late',dt=>oilDeck(dt));
hook('remove',b=>OIL_DECK.built.delete(b));

// ---- wave 4 rules (factory.js calls these). The k-th fluid outlet carries the k-th fluid of the recipe's out.
function oilFluids(b){const r=RBY[b.rec];return Object.keys(r?r.out:b.out).filter(k=>ITEMS[k].fluid)}
// the port index an item leaves by, for messages and for the connected / not connected test
function oilPortOf(b,item){const P=BUILD[b.type].ports,fo=[];P.forEach((p,i)=>{if(p.k==='fo')fo.push(i)});return fo[Math.max(0,oilFluids(b).indexOf(item))]??fo[0]}
function oilOut(b,dt){const fluids=oilFluids(b);let k=0;
  BUILD[b.type].ports.forEach((p,i)=>{if(p.k!=='fo')return;let fl=fluids[k++];
    // what is left of an earlier recipe drains through the first outlet while that is idle
    if(k===1&&!(b.out[fl]>0))fl=Object.keys(b.out).find(x=>ITEMS[x].fluid&&!fluids.includes(x)&&b.out[x]>0);
    const n=netAt(b,i);if(!fl||!n||!(b.out[fl]>0))return;if(n.vol<.05)n.fl=fl;
    if(n.fl===fl){const q=Math.min(b.out[fl],n.cap-n.vol,8*dt);if(q>0){n.vol+=q;b.out[fl]-=q}}})}
// the rig swallows 1 casing and 1 mud each 2 m, and a bit for each rock layer it enters (3 for basalt)
const OIL_BASALT=5;
function oilRigStep(b){b.dy??=b.y;const depth=b.y-b.dy,layer=layerAt(b.x,b.dy,b.z);
  if(b.fed===undefined){b.fed=depth;if(depth>0)b.bitL=layer}      // a well begun before rigs were supplied is not charged for the past
  const bits=b.bitL===layer?0:layer===OIL_BASALT?3:1,pipe=depth+1e-6>=b.fed?1:0,have=k=>b.inp[k]||0,
    need=have('bit')<bits?'bit':pipe&&have('casing')<1?'casing':pipe&&have('mud')<1?'mud':null;
  if(need)return'Waiting for '+ITEMS[need].n.toLowerCase()+(need==='bit'&&bits>1?' ('+bits+' for basalt)':'');
  const take=(k,n)=>{if(n&&(b.inp[k]-=n)<1e-6)delete b.inp[k]};
  if(bits){take('bit',bits);b.bitL=layer}if(pipe){take('casing',1);take('mud',1);b.fed+=2}
  return null}

// ---- wave 4: a rig's strike comes in three beats: the ground rumbles, everything goes still, then she blows.
// Only the rig's strike waits; a pool opened by hand or by a charge opens at once, as before.
const OIL_BEAT={rumble:2.4,still:1.3,rise:.9,rising:new Map()};
let oilBreach=null;   // player.js loads after this file, so its breach is taken over at boot
hook('boot',()=>{oilBreach=breach;breach=function(p,x,z){if(p.open||p.beat)return;
  const rig=blds.find(b=>b.type==='rig'&&b.fin==='Struck oil'&&Math.hypot(b.x-p.x,b.z-p.z)<p.rx);
  if(!rig)return oilBreach(p,x,z);
  p.beat={t:0,x:rig.x,z:rig.z,next:0};snd.at('groan',rig.x,rig.y+1,rig.z,1.6)}});
function oilBeatEnd(p){const B=p.beat;delete p.beat;oilBreach(p,B.x,B.z);OIL_BEAT.rising.set(p,0)}
function oilBeat(dt){for(const p of POCKETS){const B=p.beat;if(!B)continue;const was=B.t;B.t+=dt;const y=surf(B.x,B.z),near=clamp(1.3-Math.hypot(pl.x-B.x,pl.z-B.z)/40,0,1),
    rig=blds.find(b=>b.type==='rig'&&b.x===B.x&&b.z===B.z),drill=rig?.an?.[0]?.[0];
  if(B.t<OIL_BEAT.rumble){const u=B.t/OIL_BEAT.rumble,q=u*u;shake=Math.max(shake,(.06+.42*q)*near);
    if(drill)drill.position.x=(Math.random()-.5)*.14*q,drill.position.z=(Math.random()-.5)*.14*q;
    // dust jumps off the deck and mud is spat up out of the cellar, faster and higher as it comes
    for(B.next-=dt;B.next<=0;B.next+=.16-.11*q){const a=Math.random()*Math.PI*2,r=1.5+Math.random()*(2+5*q);
      burst(B.x+Math.cos(a)*r,y+.3,B.z+Math.sin(a)*r,4,{c:'#c2a078',v:1.2+3*q,vy:1+4*q,l:1.8,s:.7,s2:2.4+2*q,a:.6,g:.6,k:1});
      burst(B.x+Math.cos(a)*.8,y+.3,B.z+Math.sin(a)*.8,3+Math.round(9*q),{c:'#3a2a1e',v:1+3*q,vy:3+9*q,l:1.1,s:.14,a:1,g:14,k:0})}
    // three burps up the derrick, each higher than the last
    for(const[at,h]of[[.7,9],[1.4,14],[2,20]])if(was<at&&B.t>=at){burst(B.x,y+2,B.z,160,{c:'#140c09',v:2,vy:h,l:1.7,s:.42,a:1,g:13,k:3});
      burst(B.x,y+1.5,B.z,14,{c:'#4a3628',v:1.5,vy:h*.45,l:1.6,s:.9,s2:2.6,a:.55,g:2,k:1});snd.at('knock',B.x,y+1,B.z,1.5)}
    if(was<1.3&&B.t>=1.3)snd.at('groan',B.x,y+1,B.z,2)}
  else{ // held breath: the shaking stops dead, and the world with it
    if(was<OIL_BEAT.rumble){shake=0;if(drill)drill.position.x=drill.position.z=0;const R=snd.rig;
      if(R)for(const g of[R.mach,R.amb,R.mus]){const at=g.context.currentTime;g.gain.cancelScheduledValues(at);g.gain.setTargetAtTime(.04,at,.08)}}
    shake=0;if(B.t>=OIL_BEAT.rumble+OIL_BEAT.still)oilBeatEnd(p)}}}
// the column does not appear: it climbs out of the hole, overshoots and settles
function oilRise(dt){for(const[p,t0]of OIL_BEAT.rising){const t=t0+dt,u=Math.min(1,t/OIL_BEAT.rise),g=fxGushers.find(g=>g.p===p);OIL_BEAT.rising.set(p,t);
  if(g){const under=p.top-p.oil,e=1-Math.pow(1-u,3);g.U.H.value=under+(g.U.H.value-under)*Math.max(.04,e+.22*Math.sin(Math.PI*u)*u)}
  if(u>=1||!(p.gush>0))OIL_BEAT.rising.delete(p)}}
hook('tick',oilBeat);
hook('late',dt=>oilRise(dt));
hook('save',x=>{x.oilBeat=POCKETS.map(p=>p.beat?[p.beat.x,p.beat.z]:0)});
hook('load',x=>{OIL_BEAT.rising.clear();POCKETS.forEach((p,i)=>{delete p.beat;const s=x.oilBeat?.[i];if(s&&!p.open)p.beat={t:OIL_BEAT.rumble+OIL_BEAT.still,x:s[0],z:s[1],next:0}})});
