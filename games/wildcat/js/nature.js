// Trees, grass, rocks, shrubs, wind and the distant land.
// ---- plants and rocks
// trees[] are the choppable ones (t.i is their number in saves); everything else in `bits` is dressing that digging and building clear.
const trees=[],natureG=new THREE.Group();let grass=[],bits=[],kindMesh=[];const _m=new THREE.Matrix4(),_e=new THREE.Euler(),_qt=new THREE.Quaternion(),_s=new THREE.Vector3(),_p=new THREE.Vector3(),ZERO=new THREE.Matrix4().makeScale(0,0,0);scene.add(natureG);
function natureClear(){for(const m of[...natureG.children]){natureG.remove(m);m.geometry.dispose()}trees.length=0;grass=[];bits=[];kindMesh=[];treeDirty=true}
// true where the ground at a point has not been hollowed out or built over by rock
const onGround=(x,z)=>{const y=surf(x,z);return dens(x,y-.7,z)>0&&dens(x,y+.8,z)<0};
// wind: the higher above its root, the further a vertex leans; gusts travel across the land
const windU={value:0};
// asked for now so the loader has them in place before the far cards are photographed
for(const n of['foliage','grass','bark','deadwood'])assetTex('nature/'+n);
// one plant material: wind, and for leaf cards light through from behind and alpha that does not thin out far away
function plantMat(tex,o={}){const t=tex?assetTex(tex):null,leaf=o.cut!==false;
  const m=new THREE.MeshStandardMaterial({vertexColors:true,color:o.color||'#ffffff',roughness:1,metalness:0,side:leaf?THREE.DoubleSide:THREE.FrontSide,alphaTest:leaf?.4:0,envMapIntensity:o.env??.8});
  if(o.map)m.map=o.map;else if(t){m.map=t.map;m.roughnessMap=t.orm;m.aoMap=t.orm;if(!leaf)m.normalMap=t.normalMap}
  const bend=o.bend||0,flutter=o.flutter||0;
  m.onBeforeCompile=s=>{s.uniforms.wt=windU;s.vertexShader='uniform float wt;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
{vec3 ip=instanceMatrix[3].xyz;float h=max(position.y-${(o.base||0).toFixed(2)},0.),g=sin(wt*1.7+ip.x*.21+ip.z*.13)+.5*sin(wt*3.9+ip.x*.57-ip.z*.41)+.35;
vec3 w=vec3(.92,0.,.39)*g*h*h*${bend.toFixed(4)};w+=vec3(sin(wt*5.3+position.y*7.+ip.x),sin(wt*6.1+position.x*9.),sin(wt*4.7+position.z*8.+ip.z))*${flutter.toFixed(4)}*min(h,1.);
transformed+=(w*mat3(instanceMatrix))/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);}`);
    if(leaf)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','normal=normalize(vNormal);')
      // sprigs are finer than a screen pixel from a few steps away: read one mip sharper, or needles melt into broad leaves
      .replace('#include <map_fragment>',o.fill!=null?'#ifdef USE_MAP\ndiffuseColor*=texture2D(map,vMapUv,-1.);\n#endif':'#include <map_fragment>')
      .replace('#include <alphatest_fragment>',`#ifdef USE_MAP
{vec2 tx=vMapUv*1024.;diffuseColor.a*=1.+max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))))*${(o.fill??.28).toFixed(2)};}
#endif
#include <alphatest_fragment>`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
#if NUM_DIR_LIGHTS>0
{vec3 Ls=directionalLights[0].direction;float bk=max(dot(-normal,Ls),0.),fw=pow(max(dot(normalize(vViewPosition),-Ls),0.),4.);
reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.15,.7)*directionalLights[0].color*(bk*.35+fw*.9)*RECIPROCAL_PI;}
#endif`)};
  m.customProgramCacheKey=()=>'plant'+bend+':'+(o.base||0)+':'+flutter+leaf+(o.fill??'');return m}
// thin triangles from a root (ground dressing made in code)
function blades(list){const P=[],N=[],C=[];const col=new THREE.Color();for(const[x0,y0,z0,x1,y1,z1,w,c]of list){const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz)||1,px=-dz/l*w,pz=dx/l*w;P.push(x0-px,y0,z0-pz,x0+px,y0,z0+pz,x1,y1,z1);col.set(c);for(let i=0;i<3;i++){C.push(col.r,col.g,col.b);N.push(0,1,0)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));return g}
// a tuft: crossed cards of the grass pictures (cells of the 2x2 atlas), dark at the root, lit like the ground
function tuftGeo(cells,w,h,lean=.12){const P=[],N=[],C=[],U=[],I=[];cells.forEach((cell,k)=>{const a=k*Math.PI/cells.length+.3,dx=Math.cos(a)*w/2,dz=Math.sin(a)*w/2,ox=-Math.sin(a)*lean*(k-1),oz=Math.cos(a)*lean*(k-1),u=cell%2*.5,v=1-((cell>>1)+1)*.5,n=P.length/3;
    for(const[sx,sy]of[[-1,0],[1,0],[1,1],[-1,1]]){P.push(sx*dx+(sy?ox:0),sy?h:-.05,sx*dz+(sy?oz:0));N.push(sx*Math.cos(a)*.25,1,sx*Math.sin(a)*.25);const c=sy?1:.5;C.push(c,c,c);U.push(u+(sx+1)/4,v+(sy?.497:.004))}I.push(n,n+1,n+2,n,n+2,n+3)});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);return g}
// a Blender-made part, with its texture pictures the right way up; null if the file is missing
const PLANTGEO={};
function plantGeo(name){if(name in PLANTGEO)return PLANTGEO[name];const q=assetModel('nature/plants')?.[name];if(!q)return PLANTGEO[name]=null;const g=q.geometry.clone(),u=g.attributes.uv;
  if(u){const a=new Float32Array(u.count*2);for(let i=0;i<u.count;i++){a[i*2]=u.getX(i);a[i*2+1]=1-u.getY(i)}g.setAttribute('uv',new THREE.BufferAttribute(a,2))}
  const c=g.attributes.color;if(c){const a=new Float32Array(c.count*3);const deep=/^(juniper|pinyon|old|young)(_mid)?_leaf/.test(name)?1.4:1;for(let i=0;i<c.count;i++){const v=Math.pow(c.getX(i),deep),dead=/_bark$/.test(name)&&c.getY(i)<c.getX(i)*.5;a[i*3]=v*(dead?1.5:1);a[i*3+1]=v*(dead?1.65:1);a[i*3+2]=v*(dead?1.95:1)}g.setAttribute('color',new THREE.BufferAttribute(a,3))}
  return PLANTGEO[name]=g}
// stand-in shapes if the model file did not load
const stubGeo=leaf=>{const g=leaf?new THREE.IcosahedronGeometry(1,1).translate(0,2.8,0):new THREE.CylinderGeometry(.1,.25,3,6).translate(0,1.4,0),n=g.attributes.position.count;g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(n*3).fill(leaf?.12:.2),3));return g};
// five kinds of tree (the index is what matters elsewhere): names of the Blender parts
const TREEKINDS=[
  {id:'juniper',tint:'#c6c69e',leaf:'#56603f',wood:'juniper_bark',crown:'juniper_leaf'},
  {id:'pinyon',tint:'#c0ccaa',leaf:'#4d5c40',wood:'pinyon_bark',crown:'pinyon_leaf'},
  {id:'snag',leaf:'#8a8177',wood:'snag_wood'},
  {id:'oldjuniper',tint:'#ccc6a2',leaf:'#6a6750',wood:'old_wood',crown:'old_leaf'},
  {id:'youngpine',tint:'#d0d6b0',leaf:'#56664a',wood:'young_bark',crown:'young_leaf'},
];
// which tree grows here: weights per kind for [home, canyon, lake, tar, scrub]
const TREEMIX=[[.48,.22,.03,.05,.22],[.45,.15,.15,.25,0],[0,0,.65,.35,0],[0,0,.85,.15,0],[.3,.3,.02,.03,.35]];
function treeKind(x,z,i){const h=hash(i,8,5);if(worldGen<2)return h<.5?0:h<.74?1:h<.77?2:4;
  const w=regionW(x,z);let g=0,best=.45;w.forEach((v,k)=>{if(v>best){best=v;g=k+1}});const mix=TREEMIX[g];let a=h;for(let k=0;k<5;k++){a-=mix[k];if(a<=0)return k}return 0}
// near trees are full models, middle ones a third of the sprigs, far ones a view-facing picture of the same tree
// near / mid: how far each model reaches; grass: share of tufts drawn; reach: how far the ground dressing is drawn
const PLANTQ={low:{near:0,mid:14,grass:.3,see:42,reach:.45},medium:{near:18,mid:50,grass:.7,see:80,reach:.8},high:{near:25,mid:60,grass:1,see:105,reach:1},ultra:{near:34,mid:80,grass:1,see:125,reach:1.2}};
const plantQ=()=>PLANTQ[typeof gfx==='object'&&gfx.level]||PLANTQ.high;let plantLevel='';
let treeDirty=true,treeCam=new THREE.Vector3(1e9,0,0);const CARDS=[];
function treeParts(K,mid){const part=n=>mid&&plantGeo(n.replace(/_(bark|wood|leaf)$/,'_mid_$1'))||plantGeo(n),out=[],wood=part(K.wood),dead=K.wood.endsWith('_wood');out.push({geo:wood||stubGeo(false),tex:dead?'nature/deadwood':'nature/bark',cut:false,bend:.004,base:1});
  if(K.crown){const c=part(K.crown);out.push({geo:c||stubGeo(true),tex:c?'nature/foliage':null,cut:!!c,color:c?K.tint:undefined,env:.45,fill:.13,bend:.004,base:1,flutter:.018})}return out}
// photograph one kind of tree from four sides, colour and surface direction apart, for its far card
function treeCard(K,parts){const s=new THREE.Scene(),meshes=[];let R=.1,top=.1;
  for(const p of parts){const t=p.tex&&assetTex(p.tex),m=new THREE.Mesh(p.geo,new THREE.MeshBasicMaterial({vertexColors:true,color:p.color||'#ffffff',map:t?.map,alphaTest:p.cut?.4:0,side:THREE.DoubleSide}));s.add(m);meshes.push([m,p,t]);
    const P=p.geo.attributes.position;for(let i=0;i<P.count;i++){R=Math.max(R,Math.hypot(P.getX(i),P.getZ(i)));top=Math.max(top,P.getY(i))}}
  const w=R*2,h=top+.1,cam=new THREE.OrthographicCamera(-w/2,w/2,h,0,.1,40),S=256;
  const atlas=type=>{const rt=new THREE.WebGLRenderTarget(S*4,S,{type,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});rt.texture.anisotropy=4;return rt};
  const col=atlas(THREE.HalfFloatType),nrm=atlas(THREE.UnsignedByteType);
  const old=renderer.getRenderTarget(),was=renderer.getClearColor(new THREE.Color()),al=renderer.getClearAlpha();
  const shoot=(rt,clear)=>{renderer.setClearColor(clear,0);for(let i=0;i<4;i++){const a=i*Math.PI/2;cam.position.set(Math.sin(a)*20,0,Math.cos(a)*20);cam.lookAt(0,0,0);rt.viewport.set(i*S,0,S,S);rt.scissor.set(i*S,0,S,S);rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.clear();renderer.render(s,cam)}};
  shoot(col,new THREE.Color().setRGB(.028,.03,.014));
  // the same pictures again, each pixel saying which way its sprig faces (the crown's rounded normals)
  for(const[m,p,t]of meshes){m.material.dispose();m.material=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{map:{value:t?.map||null},cut:{value:p.cut&&t?.map?.4:0}},
    vertexShader:'varying vec2 u;varying vec3 n;void main(){u=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform sampler2D map;uniform float cut;varying vec2 u;varying vec3 n;void main(){if(cut>0.&&texture2D(map,u).a<cut)discard;gl_FragColor=vec4(normalize(n)*.5+.5,1.);}'})}
  shoot(nrm,new THREE.Color().setRGB(.5,.5,1));
  renderer.setRenderTarget(old);renderer.setClearColor(was,al);for(const[m]of meshes)m.material.dispose();
  const g=new THREE.PlaneGeometry(w,h);g.translate(0,h/2,0);return{geo:g,map:col.texture,normals:nrm.texture}}
// one upright card that turns to face the eye, showing the side of the tree it would see, lit by the sun like the tree itself
function cardMat(C){const m=new THREE.MeshStandardMaterial({map:C.map,alphaTest:.45,roughness:1,metalness:0,envMapIntensity:.45});m.color.setRGB(.72,.74,.68);
  m.onBeforeCompile=sh=>{sh.uniforms.cardN={value:C.normals};
    sh.vertexShader='varying vec3 cR,cU,cF;varying float cY;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      vec3 ax=normalize(instanceMatrix[0].xyz),az=normalize(instanceMatrix[2].xyz);
      vec3 base=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz;vec2 d=cameraPosition.xz-base.xz;d=length(d)>1e-3?normalize(d):vec2(0.,1.);
      vec3 rt=vec3(d.y,0.,-d.x),fw=vec3(d.x,0.,d.y);
      vec3 transformed=vec3(dot(rt,ax)*position.x,position.y,dot(rt,az)*position.x);
      float side=mod(floor(atan(dot(fw,ax),dot(fw,az))/1.5707963+.5),4.);vMapUv.x=(vMapUv.x+side)*.25;
      cR=mat3(viewMatrix)*rt;cU=mat3(viewMatrix)*vec3(0.,1.,0.);cF=mat3(viewMatrix)*fw;cY=position.y;`);
    sh.fragmentShader='uniform sampler2D cardN;varying vec3 cR,cU,cF;varying float cY;\n'+sh.fragmentShader
      .replace('#include <normal_fragment_maps>',`{vec3 n=texture2D(cardN,vMapUv).xyz*2.-1.;normal=normalize(cR*n.x+cU*n.y+cF*n.z);}`)
      // far off, keep the leaves from thinning to nothing without closing the gaps between them
      .replace('#include <alphatest_fragment>',`{vec2 tx=vMapUv*vec2(1024.,256.);diffuseColor.a*=1.+max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))))*.12;}
#include <alphatest_fragment>`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
#if NUM_DIR_LIGHTS>0
{vec3 Ls=directionalLights[0].direction;float bk=max(dot(-normal,Ls),0.),fww=pow(max(dot(normalize(vViewPosition),-Ls),0.),4.);
reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.15,.7)*directionalLights[0].color*(bk*.3+fww*.5)*RECIPROCAL_PI;}
#endif`)};
  m.customProgramCacheKey=()=>'treecard';return m}
// sort the trees into near, middle and far as the camera moves
// each is drawn a little bigger or smaller than its wood yield says, so a thicket is not one even hedge
const treeSize=t=>{const h=hash(t.i,31,5),k=t.s*(.55+.65*h*h+.1*h);return _s.set(k,k*(.85+.35*hash(t.i,32,5)),k)};
function treeLOD(){treeDirty=false;treeCam.copy(camera.position);const Q=plantQ();for(const K of kindMesh){if(!K)continue;K.n=K.m=K.s=K.f=0}
  for(const t of trees){if(t.gone)continue;const K=kindMesh[t.kind];if(!K)continue;_m.compose(_p.set(t.x,t.y,t.z),_qt.setFromAxisAngle(UP,t.r),treeSize(t));
    const d=Math.hypot(t.x-treeCam.x,t.z-treeCam.z);
    if(d<Q.near){for(const m of K.near)m.setMatrixAt(K.n,_m);K.n++}else if(d<Q.mid){for(const m of K.mid)m.setMatrixAt(K.m,_m);K.m++}else K.far.setMatrixAt(K.f++,_m);
    if(d<Q.mid){for(const m of K.shade)m.setMatrixAt(K.s,_m);K.s++}}
  for(const K of kindMesh){if(!K)continue;for(const[list,n]of[[K.near,K.n],[K.mid,K.m],[K.shade,K.s],[[K.far],K.f]])for(const m of list){m.count=n;m.visible=n>0;m.instanceMatrix.needsUpdate=true}}}
// dressing by region: n tries, region weights [home, canyon, lake, tar, scrub], scale range, clumping
const DRESS=[
  {id:'sage',n:800,w:[.35,.5,.04,.05,.55],s:[.6,1.25],far:80,cast:1,part:'sage_leaf'},
  {id:'saltbush',n:600,color:'#fff2d2',w:[.15,.35,.35,.2,.25],s:[.55,1.1],far:70,cast:1,part:'saltbush_leaf'},
  {id:'rabbit',n:1500,w:[.4,.12,0,0,.5],s:[.55,1.35],far:55,cast:1,clump:.6,part:'rabbit_leaf',color:'#fff6c4'},
  {id:'tuft',n:1800,w:[.12,.6,.35,.3,.15],s:[.8,1.5],far:60,tuft:[[0,2,0],1,.72],color:'#fff6e6'},
  {id:'reed',n:700,w:[0,0,0,.9,.05],s:[.8,1.4],far:70,clump:.62,tuft:[[2,1,2],.9,1.5],color:'#b9a884'},
  {id:'log',n:160,w:[.2,.1,.05,.35,.5],s:[.7,1.2],far:90,cast:1,part:'log_wood',wood:1},
];
const patches=(list)=>{const c=Array.from({length:16},()=>[]);for(const g of list)c[Math.min(3,g.x/48|0)+4*Math.min(3,g.z/48|0)].push(g);return c};
// 0 on the trampled ground round camp, 1 where nobody walks
const unworn=(x,z)=>clamp((Math.hypot(x-SPAWN.x,z-SPAWN.z)-8)/16,0,1);
function plants(){
  const ok=(x,z,r)=>Math.hypot(x-SPAWN.x,z-SPAWN.z)>r+9&&!NODES.some(n=>Math.hypot(x-n.x,z-n.z)<r+3)&&!POCKETS.some(p=>Math.hypot(x-p.x,z-p.z)<r+4);
  const steep=(x,z)=>Math.abs(surf(x+1,z)-surf(x-1,z))+Math.abs(surf(x,z+1)-surf(x,z-1));
  // tree places come first and never change for the old land: saves name felled trees by number
  for(let i=0;i<900&&trees.length<420;i++){const x=8+hash(i,1,5)*(NX-16),z=8+hash(i,2,5)*(NZ-16);if(!ok(x,z,2)||noise(x*.04,z*.04,20)<.42)continue;
    if(worldGen>1){const w=regionW(x,z);if(!onGround(x,z)||findClear(x,z)||steep(x,z)>1.8||hash(i,7,5)<w[1]*.8+w[2]*.6+w[0]*.55)continue}
    trees.push({i:trees.length,kind:treeKind(x,z,i),x,z,y:surf(x,z)-.15,s:.8+hash(i,3,5)*.8,r:hash(i,4,5)*TAU})}
  TREEKINDS.forEach((K,k)=>{const count=Math.max(1,trees.filter(t=>t.kind===k).length),parts=treeParts(K);CARDS[k]??=treeCard(K,parts);
    const make=(geo,mat,shadow)=>{const m=new THREE.InstancedMesh(geo,mat,count);m.count=0;m.castShadow=shadow;m.receiveShadow=true;m.frustumCulled=false;natureG.add(m);return m};
    const mid=treeParts(K,true);
    // shadows come from the middle models only: these draw nothing to the screen and everything to the shadow map
    const shade=mid.map(p=>{const m=make(p.geo.clone(),plantMat(p.tex,p),true);let n=0;m.onBeforeRender=()=>{n=m.count;m.count=0};m.onAfterRender=()=>{m.count=n};return m});
    kindMesh[k]={near:parts.map(p=>make(p.geo.clone(),plantMat(p.tex,p),false)),mid:mid.map(p=>make(p.geo.clone(),plantMat(p.tex,p),false)),shade,far:make(CARDS[k].geo.clone(),cardMat(CARDS[k]),false),n:0,m:0,s:0,f:0}});
  treeDirty=true;plantLevel='';treeLOD();
  // bunchgrass in sixteen patches so that what is behind you or far off is not drawn
  const list=[],gm=plantMat('nature/grass',{bend:.3,env:.45});let n=0;const GN=24000;
  const PALE=new THREE.Color('#fff2d8'),OLIVE=new THREE.Color('#c9cdA2'),RUSSET=new THREE.Color('#e0b488'),DARK=new THREE.Color('#8f8672'),LUSH=new THREE.Color('#b4c690'),GREY=new THREE.Color('#a9a294');
  for(let i=0;i<GN*2.4&&n<GN;i++){let x=5+hash(i,1,9)*(NX-10),z=5+hash(i,2,9)*(NZ-10);
    // most tufts crowd toward a tussock spot in their 3 m square; some squares are left bare
    const gx=x/3|0,gz=z/3|0;if(hash(gx,gz,91)<.08)continue;const pull=hash(i,12,9)*.8;x=lerp(x,(gx+.15+hash(gx,gz,92)*.7)*3,pull);z=lerp(z,(gz+.15+hash(gx,gz,93)*.7)*3,pull);
    if(noise(x*.09,z*.09,31)<.4||hash(i,11,9)>.4+.6*unworn(x,z)||NODES.some(q=>Math.hypot(x-q.x,z-q.z)<4.6)||POCKETS.some(p=>Math.hypot(x-p.x,z-p.z)<6))continue;const y=surf(x,z);if(Math.abs(surf(x+1,z)-y)+Math.abs(surf(x,z+1)-y)>1.1)continue;
    const col=new THREE.Color().copy(OLIVE).lerp(PALE,clamp((noise(x*.05,z*.05,8.3)-.35)*3+hash(i,6,9)*.4,0,1)).lerp(RUSSET,hash(i,9,9)*.35);
    if(worldGen>1){const w=regionW(x,z);if(!onGround(x,z)||findClear(x,z)||hash(i,7,9)<w[1]+w[2]*.9+w[0]*.7)continue;col.lerp(DARK,w[2]).lerp(LUSH,w[3]*hash(i,8,9))}
    const big=noise(x*.3,z*.3,77),own=hash(i,13,9),dead=hash(gx,gz,94);col.multiplyScalar(.68+.5*own);if(dead<.2)col.lerp(GREY,.75);else if(dead>.82)col.lerp(LUSH,.6);
    const s=.34+hash(i,3,9)**2*.85+Math.max(0,big-.55)*1.4;
    // dry ones are low and splayed, a few stand tall
    list.push({x,y,z,s,h:.5+hash(i,14,9)*.75+(hash(i,15,9)>.93?.5:0),w:.7+hash(i,16,9)*.65,a:hash(i,5,9)*6,lx:(hash(i,17,9)-.5)*.3,lz:(hash(i,18,9)-.5)*.3,cell:dead<.2||own<.3?1:0,c:col});n++}
  // half the tufts take the other two grass pictures (the lower row of the atlas), without more draw calls
  const gg=tuftGeo([0,1],.78,.56),was=gm.onBeforeCompile;gm.onBeforeCompile=sh=>{was(sh);sh.vertexShader='attribute float low;\n'+sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
#ifdef USE_MAP
vMapUv.y-=low*.5;vAoMapUv.y-=low*.5;vRoughnessMapUv.y-=low*.5;
#endif`)};gm.customProgramCacheKey=()=>'grasstuft';
  patches(list).forEach((cell,k)=>{if(!cell.length)return;const m=new THREE.InstancedMesh(gg.clone(),gm,cell.length);m.receiveShadow=true;m.userData={x:k%4*48+24,z:(k/4|0)*48+24};
    m.geometry.setAttribute('low',new THREE.InstancedBufferAttribute(Float32Array.from(cell,g=>g.cell),1));
    cell.forEach((g,i)=>{_m.compose(_p.set(g.x,g.y,g.z),_qt.setFromEuler(_e.set(g.lx,g.a,g.lz)),_s.set(g.s*g.w,g.s*g.h,g.s*g.w));m.setMatrixAt(i,_m);m.setColorAt(i,g.c);bits.push({m,i,x:g.x,y:g.y,z:g.z,pad:.3})});m.computeBoundingSphere();grass.push(m);natureG.add(m)});
  DRESS.forEach((D,d)=>{const places=[];for(let i=0;i<D.n;i++){const x=6+hash(i,d,141)*(NX-12),z=6+hash(i,d,142)*(NZ-12),w=worldGen>1?regionW(x,z):[0,0,0,0],home=clamp(1-w[0]-w[1]-w[2]-w[3],0,1);
      const want=home*D.w[0]+w[0]*D.w[1]+w[1]*D.w[2]+w[2]*D.w[3]+w[3]*D.w[4];if(hash(i,d,143)>want||(!D.wood&&hash(i,d,146)>.4+.6*unworn(x,z))||(D.clump&&noise(x*.09,z*.09,150+d)<D.clump-.14))continue;
      if(!ok(x,z,D.cast?1:0)||!onGround(x,z)||findClear(x,z)||steep(x,z)>1.4)continue;places.push({x,z,y:surf(x,z),s:lerp(D.s[0],D.s[1],hash(i,d,144))*(.7+.3*unworn(x,z)),a:hash(i,d,145)*TAU,h:hash(i,d,147),t:hash(i,d,148),p:noise(x*.11,z*.11,160+d)})}
    if(!places.length)return;const made=D.tuft?tuftGeo(...D.tuft):plantGeo(D.part),geo=made||stubGeo(true).scale(.2,.2,.2);
    const mat=D.tuft?plantMat('nature/grass',{bend:.12,color:D.color,env:.45}):!made?plantMat(null,{cut:false}):D.wood?plantMat('nature/deadwood',{cut:false}):plantMat('nature/foliage',{bend:.03,flutter:.012,color:D.color});
    patches(places).forEach((cell,k)=>{if(!cell.length)return;const m=new THREE.InstancedMesh(geo.clone(),mat,cell.length);m.castShadow=!!D.cast;m.receiveShadow=true;m.userData={id:D.id,cast:!!D.cast,x:k%4*48+24,z:(k/4|0)*48+24,far:D.far};
      const tone=new THREE.Color();
      cell.forEach((g,i)=>{_m.compose(_p.set(g.x,g.y-.03,g.z),_qt.setFromAxisAngle(UP,g.a),_s.set(g.s,D.wood?g.s:g.s*(.72+.6*g.h),g.s));m.setMatrixAt(i,_m);
        // neighbours differ: dry and straw-pale, grey, or darker green, in drifts
        if(!D.wood){const v=.82+.32*g.t,w=clamp((g.p-.45)*3,0,1);m.setColorAt(i,tone.setRGB(v*(1+.16*w),v*(1+.04*w),v*(1-.14*w)))}bits.push({m,i,x:g.x,y:g.y,z:g.z,pad:.4})});m.computeBoundingSphere();natureG.add(m)})});}
function setTree(t){treeDirty=true}
function fell(t){t.gone=1;setTree(t);give('wood',2);feed('wood',2);burst(t.x,t.y+3,t.z,30,{c:TREEKINDS[t.kind].leaf,v:3,l:1.2,s:.3,g:4})}
const dropBit=b=>{b.gone=1;b.m.setMatrixAt(b.i,ZERO);b.m.instanceMatrix.needsUpdate=true};
function clearPlants(x,y,z,r){for(const t of trees)if(!t.gone&&Math.hypot(t.x-x,t.z-z)<r&&Math.abs(t.y-y)<r+1)fell(t);
  for(const b of bits)if(!b.gone&&Math.abs(b.x-x)<r+b.pad&&Math.abs(b.z-z)<r+b.pad&&Math.hypot(b.x-x,b.z-z)<r+b.pad&&Math.abs(b.y-y)<r+1)dropBit(b)}
function resettle(){for(const b of bits)if(!b.gone&&dens(b.x,b.y-.5,b.z)<0)dropBit(b)}
hook('late',()=>{windU.value=T;natureFar();const c=camera.position,Q=plantQ();
  // a change of quality, from the settings or the frame watcher, takes effect at once
  if(plantLevel!==gfx.level){plantLevel=gfx.level;treeDirty=true;for(const m of natureG.children){const u=m.userData;if(u.x===undefined)continue;
    u.all??=m.count;m.count=Math.ceil(u.all*(u.id==='log'?1:u.far?Math.min(1,Q.grass+.2):Q.grass));if(u.cast!==undefined)m.castShadow=u.cast&&gfx.level!=='low'}}
  if(treeDirty||Math.hypot(c.x-treeCam.x,c.z-treeCam.z)>3)treeLOD();
  for(const m of natureG.children){const u=m.userData;if(u.x!==undefined)m.visible=Math.hypot(u.x-c.x,u.z-c.z)<(u.far?u.far*Q.reach+30:Q.see)}});
// the land beyond the rim is world.js's: hang pictures of the real trees where it stands its cone trees
function natureFar(){for(const m of[...landG.children])if(m.isInstancedMesh&&!m.userData.cards){const kinds=[0,1,4].map(k=>{const C=CARDS[k],q=new THREE.InstancedMesh(C.geo.clone(),cardMat(C),m.count);q.count=0;q.frustumCulled=false;q.userData.cards=1;landG.add(q);return q});
    for(let i=0;i<m.count;i++){m.getMatrixAt(i,_m);_m.decompose(_p,_qt,_s);const q=kinds[Math.floor(hash(i,7,162)*3)];_qt.setFromAxisAngle(UP,hash(i,8,162)*TAU);_s.multiplyScalar(.8);_m.compose(_p,_qt,_s);q.setMatrixAt(q.count++,_m)}
    landG.remove(m);m.geometry.dispose()}}
// a fresh page grows everything again: take the dressing back off where buildings stand (never fells trees, so gives no wood)
function clearUnderBuildings(){for(const b of blds){const d=BUILD[b.type];if(d.link||b.type==='bpole'||b.type==='ppole')continue;const r=b.type==='hub'?6:Math.max(d.w,d.d)/2+.6;
  for(const q of bits)if(!q.gone&&Math.abs(q.x-b.x)<r+q.pad&&Math.hypot(q.x-b.x,q.z-b.z)<r+q.pad&&Math.abs(q.y-b.y)<r+1)dropBit(q)}}
hook('load',clearUnderBuildings);
