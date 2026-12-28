// Loads textures and Blender-made models before the world is built. Director only.
//   assetTex('ground/red_sand') -> {map,normalMap,orm}   usable at once, filled in while the game loads. orm: R occlusion, G roughness, B metalness.
//   assetArray(['ground/red_sand',...],'c') -> THREE.DataArrayTexture (c, n or orm), one layer per name, for terrain blending.
//   assetModel('tree_a') -> {name:{geometry,material:'slot name',matrix}} or null; call it after loading (hook 'assets', or anything later).
// Files: assets/tex/<name>_c.webp, _n.webp (OpenGL normals), _orm.webp; assets/models/<name>.json (made by tools/glb2json.mjs).
// A missing file is never fatal: a texture stays neutral and a model is null, so always have a plain fallback.
const ASSETS={tex:{},arr:[],models:{},files:[],ready:false,failed:[]};
const assetHas=p=>ASSETS.files.some(f=>f.p===p);
function assetTex(name,opt={}){const key=name+(opt.repeat||'');if(ASSETS.tex[key])return ASSETS.tex[key];
  const mk=(k,col)=>{const c=document.createElement('canvas');c.width=c.height=2;const x=c.getContext('2d');x.fillStyle=col;x.fillRect(0,0,2,2);const t=new THREE.Texture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;if(k==='c')t.colorSpace=THREE.SRGBColorSpace;if(opt.repeat)t.repeat.set(opt.repeat,opt.repeat);t.needsUpdate=true;t.userData={file:`assets/tex/${name}_${k}.webp`};return t};
  const o=ASSETS.tex[key]={map:mk('c','#8a8580'),normalMap:mk('n','#8080ff'),orm:mk('orm','#ffb000')};if(ASSETS.ready)for(const t of Object.values(o))assetFill(t);return o}
const assetImg={};
function assetImage(file){return assetImg[file]??=new Promise(r=>{if(!assetHas(file))return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>{ASSETS.failed.push(file);r(null)};i.src=file})}
async function assetFill(t){const i=await assetImage(t.userData.file);if(i){t.dispose();t.image=i;t.needsUpdate=true}}
function assetArray(names,kind,size=1024){const t=new THREE.DataArrayTexture(new Uint8Array(4*names.length).fill(128),1,1,names.length);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;if(kind==='c')t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;t.userData={names,kind,size};ASSETS.arr.push(t);if(ASSETS.ready)assetFillArray(t);return t}
async function assetFillArray(t){const{names,kind,size}=t.userData,d=new Uint8Array(size*size*4*names.length),c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d',{willReadFrequently:true});
  for(let n=0;n<names.length;n++){const i=await assetImage(`assets/tex/${names[n]}_${kind}.webp`);if(i)x.drawImage(i,0,0,size,size);else{x.fillStyle=kind==='c'?'#8a8580':kind==='n'?'#8080ff':'#ffb000';x.fillRect(0,0,size,size)}d.set(x.getImageData(0,0,size,size).data,n*size*size*4)}
  t.dispose();t.image={data:d,width:size,height:size,depth:names.length};t.needsUpdate=true}
// a small reader for what Blender exports: meshes, node transforms, material names
function assetParse(o){const g=o.gltf,s=atob(o.bin),buf=new Uint8Array(s.length);for(let i=0;i<s.length;i++)buf[i]=s.charCodeAt(i);
  const T={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},N={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
  const acc=i=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView],A=T[a.componentType],n=N[a.type],off=(v.byteOffset||0)+(a.byteOffset||0);if(v.byteStride&&v.byteStride!==n*A.BYTES_PER_ELEMENT){const out=new A(a.count*n),d=new DataView(buf.buffer),get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];for(let k=0;k<a.count;k++)for(let j=0;j<n;j++)out[k*n+j]=d[get](off+k*v.byteStride+j*A.BYTES_PER_ELEMENT,true);return new THREE.BufferAttribute(out,n,!!a.normalized)}return new THREE.BufferAttribute(new A(buf.buffer.slice(off,off+a.count*n*A.BYTES_PER_ELEMENT)),n,!!a.normalized)};
  const NM={POSITION:'position',NORMAL:'normal',TANGENT:'tangent',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',COLOR_0:'color'},out={};
  const walk=(i,up)=>{const n=g.nodes[i],m=new THREE.Matrix4();if(n.matrix)m.fromArray(n.matrix);else m.compose(new THREE.Vector3(...(n.translation||[0,0,0])),new THREE.Quaternion(...(n.rotation||[0,0,0,1])),new THREE.Vector3(...(n.scale||[1,1,1])));m.premultiply(up);
    if(n.mesh!==undefined)g.meshes[n.mesh].primitives.forEach((p,j)=>{const q=new THREE.BufferGeometry();for(const k in p.attributes)if(NM[k])q.setAttribute(NM[k],acc(p.attributes[k]));if(p.indices!==undefined)q.setIndex(acc(p.indices));out[n.name+(j?'.'+j:'')]={geometry:q,material:g.materials?.[p.material]?.name||'',matrix:m.clone()}});
    for(const c of n.children||[])walk(c,m)};
  for(const i of g.scenes[g.scene||0].nodes)walk(i,new THREE.Matrix4());return out}
const assetModel=n=>ASSETS.models[n]||null;
async function assetsLoad(progress){let list=[];try{list=await(await fetch('assets/manifest.json')).json()}catch(e){}
  ASSETS.files=list;const total=list.reduce((s,f)=>s+f.b,0)||1;let done=0;const tick=f=>{done+=f.b;progress?.(done/total,f.p)};
  await Promise.all(list.map(async f=>{if(f.p.endsWith('.webp'))await assetImage(f.p);else if(f.p.startsWith('assets/models/'))try{ASSETS.models[f.p.slice(14,-5)]=assetParse(await(await fetch(f.p)).json())}catch(e){ASSETS.failed.push(f.p);console.warn('model',f.p,e)}tick(f)}));
  await Promise.all([...Object.values(ASSETS.tex).flatMap(o=>Object.values(o)).map(assetFill),...ASSETS.arr.map(assetFillArray)]);ASSETS.ready=true;fire('assets');if(ASSETS.failed.length)console.warn('assets that did not load',ASSETS.failed)}
