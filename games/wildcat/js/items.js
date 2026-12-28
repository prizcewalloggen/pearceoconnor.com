// Render Engineer: solid items as real models, near and far (wave 4). Made by foundry/render-engineer/items.py.
//   itemModel(id) (also named itemGeo) / itemFar(id) -> one BufferGeometry each, to be drawn with itemMat (one draw call an item type,
//     whatever it is made of). itemObj(id, far) -> a ready Mesh. Footprint about 0.7 m, standing on y = 0, x along the belt.
//   Fluids give a sample drum (the gas a bottle), for menus.
var itemModel,itemFar,itemMat,itemObj;
(()=>{
// every surface is one of these tiles, held together in three texture arrays
const LAYERS=['metal/painted','metal/steel','metal/galvanized','metal/rust','metal/cast_iron','metal/copper','other/rubber','other/planks','other/canvas','other/concrete',
  'ground/iron_ore','ground/copper_ore','ground/coal','ground/limestone','ground/clay','ground/sandstone','ground/tar_ground','ground/gravel'];
const arr={c:assetArray(LAYERS,'c',256),n:assetArray(LAYERS,'n',256),o:assetArray(LAYERS,'orm',256)};
// the slots the machines do not have: [tile, colour it is multiplied by, roughness, metal, chips, dust, repeats a metre, plain colour]
const paint=(c,rough=1,wear=.3,dirt=.25)=>['metal/painted',new THREE.Color(c).multiplyScalar(1.55),rough,1,wear,dirt,1.4,c];
const tile=(layer,tint,rough,metal,plain,wear=0,dirt=0,rep=2)=>[layer,new THREE.Color(tint),rough,metal,wear,dirt,rep,plain];
const OWN={
  bark:tile('other/planks','#8a6248',1.15,1,'#5a3d27',0,.2,3),endgrain:tile('other/planks','#ffe0b0',1,1,'#c79a66',0,0,5),plank_gap:tile('other/planks','#4a382a',1,1,'#35271c'),
  ore_iron:tile('ground/iron_ore','#b08478',.85,1,'#7c4434',0,.12,3.6),ore_iron_dark:tile('ground/iron_ore','#6a5250',.6,1,'#3e2a28',0,0,3.6),
  ore_glint:tile('metal/cast_iron','#d4d8e4',.55,.9,'#777a86',0,0,4),ore_ochre:tile('ground/iron_ore','#ffd090',1,1,'#9c6a38',0,0,4),
  ore_copper:tile('ground/copper_ore','#d0b49a',.85,1,'#78583e',0,.12,3.6),ore_coal:tile('ground/coal','#9a9aa8',.28,1,'#141418',0,0,1.6),
  ore_lime:tile('ground/limestone','#fff8e8',1,1,'#c9c0a8',0,0,1.6),clay:tile('ground/clay','#e8a080',.7,1,'#8f5238',0,0,1.6),clay_dark:tile('ground/clay','#8a5a48',.6,1,'#5c3424'),
  sand:tile('ground/sandstone','#ffe0a0',1.1,1,'#c9a266',0,0,2.6),petcoke:tile('other/concrete','#5e6472',1.05,1,'#4c4f58',0,0,5),
  asphalt:tile('ground/tar_ground','#5c5e68',.75,1,'#222226',0,0,2.4),gravelbed:tile('ground/gravel','#a0a2a8',1,1,'#68686c',0,0,3),
  mineral_green:paint('#2f9a78',.45,0,0),iron_bar:tile('metal/cast_iron','#c4c0bc',.85,1,'#4a4744',0,.25,2.5),steel_bar:tile('metal/steel','#c9d0d6',.95,1,'#8d949a',.15,.15,1.6),
  heat_blue:tile('metal/steel','#5a6fa0',.8,1,'#4a5878'),copper_bar:tile('metal/copper','#ffe8dc',.9,1,'#c47b58',0,.2,2),copper_wire:tile('metal/copper','#fff0e0',.7,1,'#d08a60',0,0,3),
  paper:tile('other/canvas','#ffedc8',1,1,'#bfa676',0,.3,1.5),paper_dark:tile('other/canvas','#b89468',1,1,'#8a7250'),cement_dust:tile('other/concrete','#c8c8c0',1,1,'#8f8c84'),
  sightglass:tile('metal/painted','#8fd8d8',.12,1,'#7fc0c4',0,0,.5),casing_steel:tile('metal/steel','#9a8478',1.25,1,'#6f625a',.35,.35,1.6),
  bit_steel:tile('metal/steel','#8c969e',.9,1,'#666d74',.3,.3,3),carbide:tile('metal/steel','#e8eef4',.55,1,'#c4cad0'),brass:tile('metal/copper','#ffd070',.85,1,'#b8903e',0,.15,2),
  screen:['metal/painted',new THREE.Color('#14382c'),.15,1,-.5,0,1,'#0f2a21'],screen_line:['metal/painted',new THREE.Color('#5cf0a8'),.4,1,-3,0,1,'#5cf0a8'],
  pellets:paint('#cfe0ea',.55,0,0),pellets_dark:paint('#8fb4cc',.55,0,0),rubber_edge:tile('other/rubber','#d8d8d8',.8,1,'#3a3a39'),
  drum_steel:tile('metal/galvanized','#b8bcbc',1,1,'#8a8e90',.25,.35),mud_brown:paint('#6a4a30',.5,0,0),tar:paint('#0d0b0a',.1,0,0),
  armour:tile('metal/galvanized','#8a9096',.8,1,'#666a6e',0,.2,5),seal_red:paint('#7a2a22',.8,0,.15),seal_lip:paint('#a84a36',.6,0,0),dynamite:paint('#b0342a',.9,.12,.2),
  fuse:tile('other/canvas','#6a5a44',1,1,'#4a4032'),straw:paint('#d8c878',.8),amber:paint('#d8901c',.8),heavy_brown:paint('#4a2a14',.55),gas_green:paint('#7ab488',.8)};
// minerals running through a rock, painted by the material so they cross its facets: [colour, how much is left out], the second one metallic
const VEINS={ore_iron:[['#2c1c1e',.56],['#8d93a3',.63]],ore_iron_dark:[['#1e1416',.55],['#8d93a3',.66]],ore_copper:[['#24705a',.56],['#d88450',.64]]},NONE=[['#000000',9],['#000000',9]];
const slots={},slot=n=>slots[n]||(slots[n]=(()=>{const o=OWN[n];if(o){const[layer,tint,rough,metal,wear,dirt,rep,plain]=o;return{l:LAYERS.indexOf(layer),tint,rough,metal,wear,dirt,rep,plain:new THREE.Color(plain)}}
  const p=pbrSlot(n).userData.pbr||pbrSlot('steel').userData.pbr,u=p.u;
  return{l:Math.max(0,LAYERS.indexOf(p.name)),tint:u.pbrTint.value,rough:u.pbrRough.value,metal:u.pbrMetal.value,wear:u.pbrWear.value,dirt:u.pbrDirt.value,rep:1.6/u.pbrTile.value,plain:u.pbrBase.value}})());
// one item's parts (one a material) into one geometry that carries the material in its vertices
function merge(parts){let nv=0,ni=0;for(const p of parts){nv+=p.geometry.attributes.position.count;ni+=p.geometry.index.count}
  const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),col=new Float32Array(nv*3),tint=new Float32Array(nv*3),mat=new Float32Array(nv*4),fx=new Float32Array(nv*3),v1=new Float32Array(nv*4),v2=new Float32Array(nv*4),ix=new(nv>65535?Uint32Array:Uint16Array)(ni),v=new THREE.Vector3();
  let at=0,i=0;for(const p of parts){const[a1,a2]=(VEINS[p.material]||NONE).map(([c,t])=>[...new THREE.Color(c).toArray(),t]);const g=p.geometry,P=g.attributes.position,N=g.attributes.normal,A=g.attributes.color,s=slot(p.material),n=P.count;
    for(let k=0;k<n;k++){const j=at+k;v.fromBufferAttribute(P,k).applyMatrix4(p.matrix).toArray(pos,j*3);v.fromBufferAttribute(N,k).normalize().toArray(nor,j*3);
      s.plain.toArray(col,j*3);s.tint.toArray(tint,j*3);mat.set([s.l,s.rough,s.metal,A?A.getX(k):1],j*4);fx.set([s.wear,s.dirt,s.rep],j*3);v1.set(a1,j*4);v2.set(a2,j*4)}
    for(let k=0;k<g.index.count;k++)ix[i++]=at+g.index.getX(k);at+=n}
  const g=new THREE.BufferGeometry();for(const[k,a,n]of[['position',pos,3],['normal',nor,3],['color',col,3],['aTint',tint,3],['aMat',mat,4],['aFx',fx,3],['aV1',v1,4],['aV2',v2,4]])g.setAttribute(k,new THREE.BufferAttribute(a,n));
  g.setIndex(new THREE.BufferAttribute(ix,1));g.computeBoundingSphere();g.computeBoundingBox();return g}
// ids of the old chain still in a pocket or on a belt look like what they turn into
const WAS={plate:'tube',rod:'fitting',frame:'girder',circuit:'armcable',steelpipe:'casing',gasket:'seal',hardbit:'bit',rotor:'motor',weave:'valveset',blacktop:'asphalt',cokesteel:'steel',quicklime:'cement',briquette:'coal'};
const made={};let box;
const geo=(id,far)=>{const key=id+(far?'_far':'');let g=made[key];if(g)return g;const m=assetModel('items/items');
  const parts=name=>m?Object.keys(m).filter(k=>k===name||k.startsWith(name+'.')).map(k=>m[k]):[];
  let p=parts(key);if(!p.length)p=parts((WAS[id]||id)+(far?'_far':''));if(!p.length&&far)p=parts(WAS[id]||id);
  if(!p.length)return box||(box=merge([{geometry:new THREE.BoxGeometry(.5,.3,.4).translate(0,.15,0),matrix:new THREE.Matrix4(),material:'planks'}])); // not loaded: a plain crate, and ask again later
  return made[key]=merge(p)};
itemModel=id=>geo(id,false);itemFar=id=>geo(id,true);
// the agreed name, unless the old code-built shapes in models.js still hold it
if(typeof itemGeo==='undefined')window.itemGeo=itemModel;

itemMat=new THREE.MeshStandardMaterial({roughness:1,metalness:0});
itemMat.onBeforeCompile=s=>{Object.assign(s.uniforms,{iC:{value:arr.c},iN:{value:arr.n},iO:{value:arr.o},wet:pbrU.wet});
  s.vertexShader=`attribute vec3 aTint,aFx;attribute vec4 aMat,aV1,aV2;varying vec3 iP,iNn,iTint,iFx;varying vec4 iMat,iV1,iV2;varying mat3 iB;
`+s.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
iP=position;iNn=normal;iTint=aTint;iFx=aFx;iV1=aV1;iV2=aV2;iMat=aMat;iB=normalMatrix;
#ifdef USE_INSTANCING
iB=normalMatrix*mat3(instanceMatrix);
#endif`);
  s.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray iC,iN,iO;uniform float wet;varying vec3 iP,iNn,iTint,iFx;varying vec4 iMat,iV1,iV2;varying mat3 iB;
float iH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float iV(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(iH(i),iH(i+vec3(1,0,0)),f.x),mix(iH(i+vec3(0,1,0)),iH(i+vec3(1,1,0)),f.x),f.y),mix(mix(iH(i+vec3(0,0,1)),iH(i+vec3(1,0,1)),f.x),mix(iH(i+vec3(0,1,1)),iH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`+s.fragmentShader.replace('#include <map_fragment>',`
// the side that faces most squarely takes the tile: one read each of colour, surface and relief
vec3 pn=normalize(iNn),pa=abs(pn),pq=iP*iFx.z,gx=dFdx(pq),gy=dFdy(pq);int side=pa.x>pa.y&&pa.x>pa.z?0:pa.y>pa.z?1:2;
vec3 ps=vec3(pn.x<0.?-1.:1.,pn.y<0.?-1.:1.,pn.z<0.?-1.:1.);
#define IUV(q) (side==0?vec2(-(q).z*ps.x,(q).y):side==1?vec2((q).x,-(q).z*ps.y):vec2((q).x*ps.z,(q).y))
vec2 uv1=IUV(pq),du=IUV(gx),dv=IUV(gy);vec3 at=vec3(uv1,floor(iMat.x+.5));
vec3 alb=textureGrad(iC,at,du,dv).rgb,orm=textureGrad(iO,at,du,dv).rgb;
float met=clamp(orm.b*iMat.z,0.,1.),rgh=clamp(orm.g*iMat.y,.06,1.),occ=mix(1.,orm.r,.6)*iMat.w;
alb*=mix(iTint,vec3(1.),met*step(0.,iFx.x));
if(iV1.w<2.){ // ore: bands of a darker mineral, and seams that catch the light
  float g=clamp(dot(alb,vec3(.3,.6,.1))*5.,.55,1.5);
  float m1=smoothstep(iV1.w,iV1.w+.04,iV(iP*vec3(9.,17.,9.)+3.)*.7+iV(iP*31.)*.3),m2=smoothstep(iV2.w,iV2.w+.03,iV(iP*vec3(13.,8.,13.)+11.)*.7+iV(iP*37.+5.)*.3);
  float grain=iV(iP*64.)*.6+iV(iP*150.)*.4;alb*=.55+.9*grain;rgh=clamp(rgh+(.5-grain)*.5,.1,1.);
  alb=mix(alb,iV1.rgb*g,m1);alb=mix(alb,iV2.rgb*g,m2);met=mix(met,.85,m2);rgh=mix(rgh,.34,m2);}
{ // handled and hauled: paint chipped to steel on edges, dust lying on top, grime low down
  float n1=iV(iP*9.),n2=iV(iP*34.+4.),wear=max(iFx.x,0.);
  float chip=wear>0.?smoothstep(0.,.05,n1*.62+n2*.38-(1.02-wear*.45)):0.;
  alb=mix(alb,vec3(.2,.18,.16),chip);met=mix(met,1.,chip);rgh=mix(rgh,.45,chip);
  float dust=clamp(iFx.y*(smoothstep(.6,.98,pn.y)*(.15+.9*n1)+(1.-smoothstep(0.,.16,iP.y))*(.2+.7*n2)),0.,.75);
  alb=mix(alb,vec3(.27,.165,.092),dust);rgh=mix(rgh,.95,dust);met*=1.-dust;}
alb*=1.-wet*.3*(1.-met);rgh=mix(rgh,.14,wet*.7);
diffuseColor.rgb=alb;`).replace('#include <color_fragment>','').replace('#include <roughnessmap_fragment>','float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>','float metalnessFactor=met;')
    .replace('#include <normal_fragment_maps>',`
{vec3 t=textureGrad(iN,at,du,dv).xyz*2.-1.;
vec3 bump=side==0?vec3(0.,t.y,-t.x*ps.x):side==1?vec3(t.x,0.,-t.y*ps.y):vec3(t.x*ps.z,t.y,0.);
normal=normalize(normal+iB*bump*.8*(1.-smoothstep(6.,14.,length(vViewPosition))));}`)
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nif(iFx.x<0.)totalEmissiveRadiance+=iTint*(-iFx.x-.4);')
    .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=mix(occ,1.,.35);reflectedLight.directDiffuse*=mix(1.,occ,.3);')};
itemObj=(id,far)=>{const o=new THREE.Mesh(far?itemFar(id):itemModel(id),itemMat);o.castShadow=o.receiveShadow=true;return o};
})();
