// Render Engineer: shared photoreal materials, built on assets.js.
//   pbrMat('metal/painted',{tint,rough,metal,scale,space:'object'|'world',vertexColors,wear,dirt,wet,color})
//     -> a shared MeshStandardMaterial that wraps the texture round the mesh from three sides: no UVs needed.
//     tint   multiplies the albedo (bare metal chips in the texture keep their own colour)
//     rough, metal  multiply what the texture says (default 1)     scale  multiplies the real tile size
//     space  'object' (default, sticks to moving and instanced parts) or 'world' (ground, pads, concrete)
//     vertexColors  multiply by the geometry's colours. Without it, a colour attribute is read as baked
//                   occlusion from its red channel (Blender vertex bake); no attribute means no occlusion.
//     wear, dirt, wet  0..1: chipped patches / dust on top and grime near the object's feet / always wet
//   pbrSet(['painted_teal',...]) -> {slot:material}; pbrSet() gives every slot. pbrSlot(name) gives one.
// Everything gets wetter in the rain through pbrU.wet (weather.js).
const pbrU={wet:{value:0},ssr:{value:0}};
let pbrMat,pbrSet,pbrSlot,pbrCheap;const PBR_ALL=[];
(()=>{
const TILE={'ground/red_sand':2,'ground/red_earth':2,'ground/dry_mud':2,'ground/clay':2,'ground/sandstone':3,'ground/limestone':3,'ground/shale':2,'ground/basalt':2,'ground/cliff':4,'ground/dry_grass':2,'ground/gravel':1.5,'ground/tar_ground':2,'ground/coal':1,'ground/iron_ore':1,'ground/copper_ore':1,
  'metal/painted':1.5,'metal/steel':1,'metal/galvanized':1.5,'metal/rust':1.5,'metal/corrugated':2,'metal/tread':1,'metal/cast_iron':1,'metal/copper':1,
  'other/concrete':3,'other/rubber':.6,'other/planks':2,'other/canvas':.5,'other/leather':.3,'other/glass':1};
// what each texture looks like on average, used while its files do not exist: [colour, roughness, metalness]
const PLAIN={'ground/red_sand':['#b9835c',.95,0],'ground/red_earth':['#8e5a3d',.95,0],'ground/sandstone':['#a9704c',.85,0],'ground/cliff':['#93593d',.85,0],'ground/dry_grass':['#9a8a58',.95,0],'ground/gravel':['#8d8072',.9,0],
  'metal/painted':['#c9c7c0',.45,0],'metal/steel':['#a8acaf',.38,1],'metal/galvanized':['#b5bbbd',.48,1],'metal/rust':['#774028',.82,0],'metal/corrugated':['#9ea3a5',.5,1],'metal/tread':['#85888a',.45,1],'metal/cast_iron':['#4a4744',.62,1],'metal/copper':['#c47b58',.36,1],
  'other/concrete':['#9d988d',.86,0],'other/rubber':['#232322',.82,0],'other/planks':['#8c6c4b',.76,0],'other/canvas':['#a09272',.92,0],'other/leather':['#6d4b31',.6,0],'other/glass':['#9fb4b8',.06,0]};
for(const k in PLAIN)assetTex(k);assetTex('ground/tar_ground');

const VERT=`
varying vec3 pbrP,pbrN;varying mat3 pbrB;varying float pbrAO;
#ifndef USE_COLOR
attribute vec3 color;
#endif
`,VERT_END=`
{
#ifdef PBR_WORLD
  vec4 w=vec4(transformed,1.);vec3 wn=objectNormal;
  #ifdef USE_INSTANCING
    w=instanceMatrix*w;wn=mat3(instanceMatrix)*wn;
  #endif
  pbrP=(modelMatrix*w).xyz;pbrN=normalize(mat3(modelMatrix)*wn);pbrB=mat3(viewMatrix);
#else
  pbrP=transformed;pbrN=objectNormal;pbrB=normalMatrix;
  #ifdef USE_INSTANCING
    pbrB=normalMatrix*mat3(instanceMatrix);
  #endif
#endif
#ifdef USE_COLOR
  pbrAO=1.;
#else
  pbrAO=color.r>.004?color.r:1.;
#endif
}`,FRAG=`
varying vec3 pbrP,pbrN;varying mat3 pbrB;varying float pbrAO;
uniform sampler2D pbrC,pbrNm,pbrO;uniform float pbrHas,pbrTile,pbrRough,pbrMetal,pbrWear,pbrDirt,pbrWet,wet;uniform vec3 pbrTint,pbrBase;uniform vec2 pbrFb;uniform float ssr;
float pbrH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float pbrV(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(pbrH(i),pbrH(i+vec3(1,0,0)),f.x),mix(pbrH(i+vec3(0,1,0)),pbrH(i+vec3(1,1,0)),f.x),f.y),mix(mix(pbrH(i+vec3(0,0,1)),pbrH(i+vec3(1,0,1)),f.x),mix(pbrH(i+vec3(0,1,1)),pbrH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`,FRAG_MAP=`
vec3 pn=normalize(pbrN),pw=pow(abs(pn),vec3(5.));pw/=pw.x+pw.y+pw.z;
vec3 ps=vec3(pn.x<0.?-1.:1.,pn.y<0.?-1.:1.,pn.z<0.?-1.:1.),pq=pbrP/pbrTile;
#ifdef PBR_CHEAP
// low quality: the side that faces most squarely, one read each of colour and surface; gradients keep the joins clean
vec3 pa=abs(pn),gx=dFdx(pq),gy=dFdy(pq);int side=pa.x>pa.y&&pa.x>pa.z?0:pa.y>pa.z?1:2;
#define PBR_UV(q) (side==0?vec2(-(q).z*ps.x,(q).y):side==1?vec2((q).x,-(q).z*ps.y):vec2((q).x*ps.z,(q).y))
vec2 uv1=PBR_UV(pq),du=PBR_UV(gx),dv=PBR_UV(gy);
vec3 alb=textureGrad(pbrC,uv1,du,dv).rgb,orm=textureGrad(pbrO,uv1,du,dv).rgb;
#else
vec2 ux=vec2(-pq.z*ps.x,pq.y),uy=vec2(pq.x,-pq.z*ps.y),uz=vec2(pq.x*ps.z,pq.y);
vec3 alb=texture2D(pbrC,ux).rgb*pw.x+texture2D(pbrC,uy).rgb*pw.y+texture2D(pbrC,uz).rgb*pw.z;
vec3 orm=texture2D(pbrO,ux).rgb*pw.x+texture2D(pbrO,uy).rgb*pw.y+texture2D(pbrO,uz).rgb*pw.z;
#endif
alb=mix(pbrBase,alb,pbrHas);orm=mix(vec3(1.,pbrFb),orm,pbrHas);
float met=clamp(orm.b*pbrMetal,0.,1.),rgh=clamp(orm.g*pbrRough,.045,1.),occ=orm.r*pbrAO;
alb*=mix(pbrTint,vec3(1.),pbrHas*met);
#if defined(PBR_FX) && !defined(PBR_CHEAP)
  float n1=pbrV(pbrP*2.3),n2=pbrV(pbrP*9.+4.),n3=pbrV(pbrP*31.);
  // chips: paint gone down to dull steel, with a rust rim round each
  float chip=smoothstep(.0,.05,n1*.55+n2*.3+n3*.15-(1.02-pbrWear*.42)),rim=smoothstep(-.05,.01,n1*.55+n2*.3+n3*.15-(1.02-pbrWear*.42))-chip;
  alb=mix(alb,vec3(.16,.07,.035),rim*.85);alb=mix(alb,vec3(.23,.22,.2),chip);met=mix(met,1.,chip);rgh=mix(rgh,.5,chip);
  // dust settles on top, grime climbs up from the ground
  float up=smoothstep(.55,.98,pn.y),foot=1.-smoothstep(.0,.8,pbrP.y+(n2-.5)*.6);
  float dust=clamp(pbrDirt*(up*(.2+.7*n1)+foot*(.25+.7*n2))*(.6+.6*n3),0.,.85);
  alb=mix(alb,vec3(.27,.165,.092),dust);rgh=mix(rgh,.95,dust);met*=1.-dust;
#endif
float soak=clamp(max(pbrWet,wet*(.45+.55*smoothstep(-.3,.8,pn.y))),0.,1.);
alb*=1.-soak*.42*(1.-met);rgh=mix(rgh,.12,soak*.8);
diffuseColor.rgb*=alb;
`,FRAG_NORMAL=`
#ifndef PBR_CHEAP
{vec3 tx=texture2D(pbrNm,ux).xyz*2.-1.,ty=texture2D(pbrNm,uy).xyz*2.-1.,tz=texture2D(pbrNm,uz).xyz*2.-1.;
tx.x*=-ps.x;ty.y*=-ps.y;tz.x*=ps.z;
tx=vec3(tx.xy*pbrHas+pn.zy,abs(tx.z)*pn.x);ty=vec3(ty.xy*pbrHas+pn.xz,abs(ty.z)*pn.y);tz=vec3(tz.xy*pbrHas+pn.xy,abs(tz.z)*pn.z);
normal=normalize(pbrB*(tx.zyx*pw.x+ty.xzy*pw.y+tz.xyz*pw.z))*(gl_FrontFacing?1.:-1.);}
#endif
`;
const cache=new Map();let cheap=false;
const make=(name,o,Kind=THREE.MeshStandardMaterial)=>{
  const t=assetTex(name),plain=PLAIN[name]||['#8a8580',.8,0],m=new Kind({color:0xffffff,roughness:1,metalness:0,vertexColors:!!o.vertexColors});
  const tint=new THREE.Color(o.tint??0xffffff);
  const u={pbrC:{value:t.map},pbrNm:{value:t.normalMap},pbrO:{value:t.orm},pbrHas:{value:assetHas(`assets/tex/${name}_c.webp`)?1:0},pbrTile:{value:(TILE[name]||1)*(o.scale||1)},
    pbrRough:{value:o.rough??1},pbrMetal:{value:o.metal??1},pbrWear:{value:o.wear||0},pbrDirt:{value:o.dirt||0},pbrWet:{value:o.wet||0},wet:pbrU.wet,ssr:pbrU.ssr,
    pbrTint:{value:tint},pbrBase:{value:new THREE.Color(o.color??plain[0])},pbrFb:{value:new THREE.Vector2(plain[1],plain[2])}};
  // without its texture, a tinted material still has to show its own colour
  if(o.tint!==undefined&&o.color===undefined)u.pbrBase.value.multiply(tint);
  m.defines={...m.defines,...(o.space==='world'?{PBR_WORLD:''}:{}),...(o.wear||o.dirt?{PBR_FX:''}:{}),...(cheap?{PBR_CHEAP:''}:{})};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader=VERT+s.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\n'+VERT_END);
    s.fragmentShader=FRAG+s.fragmentShader.replace('#include <map_fragment>',FRAG_MAP).replace('#include <roughnessmap_fragment>','float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>','float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>',FRAG_NORMAL).replace('#include <dithering_fragment>','#include <dithering_fragment>\n#ifdef OPAQUE\ngl_FragColor.a=1.-ssr*met*(1.-smoothstep(.12,.5,rgh))*.9;\n#endif').replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=mix(occ,1.,.35);')};
  m.userData.pbr={name,u};return m};
pbrMat=(name,o={})=>{const key=name+JSON.stringify(o,Object.keys(o).sort());let m=cache.get(key);if(!m){m=make(name,o);cache.set(key,m);PBR_ALL.push(m)}return m};

// low quality swaps every shared material to the cheap path (post.js calls this)
pbrCheap=on=>{if(on===cheap)return;cheap=on;for(const m of PBR_ALL)if(m.userData.pbr){if(on)m.defines.PBR_CHEAP='';else delete m.defines.PBR_CHEAP;m.needsUpdate=true}};

// Blender material slot names. Paint colours are what the paint is; the painted texture is neutral grey.
const paint=(color,extra)=>['metal/painted',{color,tint:new THREE.Color(color).multiplyScalar(1.55).getHex(),wear:.3,dirt:.3,...extra}];
const SLOTS={painted_teal:paint('#2c6a66'),painted_coral:paint('#a94a38'),painted_cream:paint('#cfc4a8',{dirt:.35}),painted_yellow:paint('#c89a24'),painted_dark:paint('#34393b',{dirt:.4}),
  steel:['metal/steel',{dirt:.2}],galvanized:['metal/galvanized',{dirt:.25}],rust:['metal/rust',{}],corrugated:['metal/corrugated',{dirt:.4}],tread:['metal/tread',{dirt:.5}],cast_iron:['metal/cast_iron',{dirt:.3}],copper:['metal/copper',{}],
  concrete:['other/concrete',{dirt:.5}],rubber:['other/rubber',{dirt:.4}],planks:['other/planks',{dirt:.3}],canvas:['other/canvas',{dirt:.3}],leather:['other/leather',{}]};
const lit=(c,k)=>new THREE.MeshStandardMaterial({color:'#0c0a08',emissive:c,emissiveIntensity:k,roughness:.3});
const made={};
pbrSlot=n=>{if(made[n])return made[n];let m;
  if(n==='glass'){m=new THREE.MeshPhysicalMaterial({color:'#9fb8bd',roughness:.06,metalness:0,transparent:true,opacity:.32,depthWrite:false,envMapIntensity:1.6,clearcoat:1,clearcoatRoughness:.04});PBR_ALL.push(m)}
  else if(n==='oil'){m=new THREE.MeshPhysicalMaterial({color:'#0b0807',roughness:.07,metalness:0,clearcoat:1,clearcoatRoughness:.03,specularColor:new THREE.Color('#ffd9a8')});PBR_ALL.push(m)}
  else if(n==='glow_warm')m=lit('#ffb055',4.5);
  else if(n==='glow_green')m=lit('#4dff94',2.6);
  else{const[tex,o]=SLOTS[n]||paint('#8a8d8c');m=pbrMat(tex,o)}
  m.name=n;return made[n]=m};
pbrSet=list=>Object.fromEntries((list||[...Object.keys(SLOTS),'glass','glow_warm','glow_green','oil']).map(n=>[n,pbrSlot(n)]));
// once the file list is known, switch each material to its real texture if it exists
hook('assets',()=>{for(const m of PBR_ALL){const p=m.userData.pbr;if(p)p.u.pbrHas.value=assetHas(`assets/tex/${p.name}_c.webp`)?1:0}});
})();
