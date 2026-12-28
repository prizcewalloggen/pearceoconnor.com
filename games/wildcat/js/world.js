// Diggable terrain: an int8 density field meshed with surface nets.
const NX=192, NY=80, NZ=192, CS=16, DS=50, SEED=7;
const vox = new Int8Array(NX*NY*NZ);
const H0 = new Float32Array(NX*NZ), topY = new Uint8Array(NX*NZ);
const vi = (x,y,z) => x+NX*(z+NZ*y);
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, smooth=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)};
function hash(x,y,z){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647-SEED*7919);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296}
function noise(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);let u=x-X,v=y-Y,w=z-Z;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
  const a=lerp(lerp(hash(X,Y,Z),hash(X+1,Y,Z),u),lerp(hash(X,Y+1,Z),hash(X+1,Y+1,Z),u),v);
  if(w===0)return a;
  return lerp(a,lerp(lerp(hash(X,Y,Z+1),hash(X+1,Y,Z+1),u),lerp(hash(X,Y+1,Z+1),hash(X+1,Y+1,Z+1),u),v),w)}
const fbm=(x,z,o=3)=>{let s=0,a=.5,t=0;for(let i=0;i<o;i++){s+=a*noise(x,z,i*17);t+=a;a*=.5;x*=2.03;z*=2.03}return s/t};

const SPAWN={x:92,z:96};
const NODES=[['ironore',104,86],['copperore',80,82],['limestone',84,112],['coal',128,122],['ironore',60,60],['copperore',140,70],['limestone',146,112],['ironore',44,120],['coal',56,150],['copperore',110,152],['ironore',150,146],['limestone',52,90],['coal',100,42]]
  .map(([t,x,z],i)=>({id:i,t,x,z,y:0}));
// oil pockets: depth is from the surface to the roof of the cavern
const POCKETS=[[116,102,9,60],[68,100,10,60],[126,50,12,60],[40,72,18,120],[132,142,19,120],[84,150,28,240],[154,92,30,240]]
  .map(([x,z,dep,rate],i)=>({id:i,x,z,dep,rate,rx:7,ry:4.6,y:0,oil:0,open:false,gush:0}));

function rawH(x,z){
  let h=43+fbm(x*.014+9,z*.014+4)*13+fbm(x*.07,z*.07,2)*1.6;
  h+=smooth(.6,.68,fbm(x*.022+40,z*.022+11,2))*8;
  const e=Math.min(x,z,NX-1-x,NZ-1-z); h+=smooth(24,2,e)*(11+fbm(x*.06,z*.06)*7);
  return h}
const flats=[];
// ---- which land: 1 is the original (every save without a mark), 2 is the frontier with regions, cliffs and caves
const GEN_NEW=4;let worldGen=1;
function savedGen(){try{const t=localStorage.getItem('wildcat-save-1');if(!t)return GEN_NEW;return JSON.parse(t).x?.gen||1}catch(e){return GEN_NEW}}
const REGIONS=[{id:'canyon',n:'Redwall Canyon',x:160,z:34,r:72},{id:'lake',n:'The Dry Lake',x:32,z:32,r:66},{id:'tar',n:'Black Tar Flats',x:30,z:164,r:66},{id:'scrub',n:'Scrub Hills',x:166,z:164,r:70}];
// weights 0..1 of the four outer regions at a point (all zero on old land and around base camp)
function regionW(x,z){if(worldGen<2)return[0,0,0,0];const wx=x+(noise(x*.045,z*.045,61)-.5)*18,wz=z+(noise(x*.045,z*.045,67)-.5)*18,far=smooth(20,38,Math.hypot(x-SPAWN.x,z-SPAWN.z));
  return REGIONS.map(g=>smooth(g.r,g.r*.66,Math.hypot(wx-g.x,wz-g.z))*far)}
function regionAt(x,z){const w=regionW(x,z);let b=-1,m=.5;w.forEach((v,i)=>{if(v>m){m=v;b=i}});return b<0?{id:'home',n:'Home Basin'}:REGIONS[b]}
const CANYONS=[[[104,58],[120,62],[136,50],[132,32],[150,20],[176,18],[196,10]],[[136,50],[152,58],[168,52],[176,62],[196,58]]];
const MESAS=[{x:124,z:73,r:6,h:13,ramp:2.5},{x:165,z:35,r:10,h:13},{x:113,z:22,r:8,h:11},{x:178,z:82,r:7,h:10},{x:152,z:72,r:5,h:9},{x:56,z:107,r:5.5,h:9,ramp:-.3},{x:181,z:28,r:6,h:8}];
const ARCHES=[{x:110,z:70,a:.75,R:7,t:1.7},{x:150,z:40,a:1.3,R:8,t:2},{x:64,z:132,a:-.5,R:6,t:1.5}];
const HOODOOS=[[58,26,8],[61,31,6],[55,33,5],[20,58,9],[24,63,6],[17,52,7],[68,20,6]];
function segD(x,z,path){let d=1e9;for(let i=1;i<path.length;i++){const[ax,az]=path[i-1],[bx,bz]=path[i],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);d=Math.min(d,Math.hypot(x-ax-dx*t,z-az-dz*t))}return d}
// ground height of the frontier before flats: base camp keeps the old gentle ground, regions take over further out
function rawH2(x,z){let h=43+fbm(x*.014+9,z*.014+4)*13+fbm(x*.07,z*.07,2)*1.6;
  h+=smooth(.6,.68,fbm(x*.022+40,z*.022+11,2))*8*smooth(22,40,Math.hypot(x-SPAWN.x,z-SPAWN.z));
  const[ca,la,ta,sc]=regionW(x,z),n=fbm(x*.05+3,z*.05+8,3);
  if(ca>0){let top=53+n*4;const d=Math.min(segD(x,z,CANYONS[0]),segD(x,z,CANYONS[1]))+(noise(x*.13,z*.13,71)-.5)*5+(noise(x*.4,z*.4,72)-.5)*1.4;
    const floor=41+n*2,u=smooth(6,14,d),steps=u*3,f=Math.floor(steps),terr=(f+smooth(.5,1,steps-f))/3; // three ledges
    h=lerp(h,lerp(floor,top,terr),ca)}
  if(la>0)h=lerp(h,45.5+noise(x*.05,z*.05,73)*.5,smooth(0,1,la));
  if(ta>0)h=lerp(h,46.5+fbm(x*.09,z*.09,2)*3-smooth(.62,.72,noise(x*.11,z*.11,74))*1.1,smooth(0,1,ta));
  if(sc>0)h=lerp(h,42+fbm(x*.045+2,z*.045+7,3)*22,sc);
  for(const m of MESAS){const dx=x-m.x,dz=z-m.z,d=Math.hypot(dx,dz);if(d>m.r+18)continue;
    let w=1.6;if(m.ramp!==undefined){let a=Math.atan2(dz,dx)-m.ramp;a=Math.atan2(Math.sin(a),Math.cos(a));w=lerp(1.6,15,smooth(.75,.3,Math.abs(a)))}
    const e=d+(noise(x*.18,z*.18,75)-.5)*3.4+(noise(x*.55,z*.55,76)-.5)*1.2,u=smooth(m.r+w,m.r-.6,e);
    const s=w>3?u:u<.45?u*.7:u<.55?lerp(.315,.6,(u-.45)*10):.6+(u-.55)*.89; // cliffs carry a ledge
    const base=m.base??=43+fbm(m.x*.014+9,m.z*.014+4)*13;h=Math.max(h,lerp(h,Math.min(72,base+m.h+noise(x*.1,z*.1,77)),clamp(s,0,1)))}
  const e=Math.min(x,z,NX-1-x,NZ-1-z); h+=smooth(24,2,e)*(11+fbm(x*.06,z*.06)*7);
  return Math.min(h,73)}
function height(x,z){let h=(worldGen>1?rawH2:rawH)(x,z);for(const f of flats){const d=Math.hypot(x-f.x,z-f.z);if(d<f.r*2)h=lerp(f.h,h,smooth(f.r,f.r*2,d))}return h}
// rock that stands above the ground: arches and hoodoos are added to the density field
function addRock(x0,y0,z0,x1,y1,z1,sdf){for(let y=Math.max(1,Math.floor(y0));y<=Math.min(NY-3,Math.ceil(y1));y++)for(let z=Math.max(1,Math.floor(z0));z<=Math.min(NZ-2,Math.ceil(z1));z++)for(let x=Math.max(1,Math.floor(x0));x<=Math.min(NX-2,Math.ceil(x1));x++){const i=vi(x,y,z),v=clamp(sdf(x,y,z)*DS,-127,127);if(v>vox[i])vox[i]=v}}
// generator 4. A real arch is a window worn through a standing fin of rock, not a loop of rope
function finArch(a){const c=Math.cos(a.a),s=Math.sin(a.a),g=surf(a.x,a.z)-1,LA=a.R+3.5,LB=a.R+9,H=a.R*1.18,e=LB+3;a.y=g;
  addRock(a.x-e,g-4,a.z-e,a.x+e,g+H+5,a.z+e,(x,y,z)=>{const dx=x-a.x,dz=z-a.z,u=dx*c+dz*s,n=dz*c-dx*s,v=y-g;
    const bed=noise(5.1,y*.7,a.x)-.5,rough=(noise(x*.55,y*.55,z*.55)-.5)*1.1,au=Math.abs(u),L=u<0?LA:LB,wob=(noise(u*.3,a.z,1.7)-.5)*3;
    // the fin: a long wall of rock, one end running off as a buttress, its skyline broken into blocks
    const top=H*(1-(u<0?.45:.2)*smooth(a.R*.75,L,au+wob))+(noise(u*.42,a.x,4.2)-.5)*3+(noise(u*1.1,a.z,9)-.5)*1,
      half=.9+.9*smooth(a.R*.6,0,v)+bed*1.1+2.4*smooth(a.R*.72,L*.9,au),
      end=smooth(L-4.5,L,au+wob+(noise(x*.3,y*.3,z*.3)-.5)*3),fin=Math.min(half*(1-end*.55)-Math.abs(n+(noise(u*.22,v*.22,8)-.5)*2.4),top*(1-end*.85)-v,L-au+wob*.6+(noise(x*.35,y*.5,z*.35)-.5)*4)+rough*.7;
    // the window: straight-sided below, a flat ragged lintel above, off centre
    const du=Math.abs(u+a.R*.08+(noise(a.x,v*.3,2)-.5)*1.8)/(a.R*.76),dv=Math.max(0,v-a.R*.3)/(a.R*.58),
      hole=(1-Math.pow(Math.pow(du,2.6)+Math.pow(dv,2.6),1/2.6))*a.R*.55+(noise(x*.4,y*.4,z*.4)-.5)*1.5;
    return Math.min(fin,-hole)})}
// a hoodoo: a waisted, ledged spire on a skirt of its own rubble, a flat cap stone and a smaller neighbour
function spire(hx,hz,hh,seed){const g=surf(hx,hz),lx=(hash(seed,1,191)-.5)*.16,lz=(hash(seed,2,191)-.5)*.16;
  addRock(hx-5,g-2,hz-5,hx+5,g+hh+3,hz+5,(x,y,z)=>{const v=y-g,k=clamp(v/hh,0,1.3),dx=x-hx-lx*v,dz=z-hz-lz*v,ang=Math.atan2(dz,dx);
    const lump=1+(noise(Math.cos(ang)*1.6+seed,Math.sin(ang)*1.6,y*.28)-.5)*.75,hard=noise(7.7,y*1.05,seed)-.5;
    let r=(1.75-k*.95+hard*1.15+.9*smooth(.28,0,k))*lump;
    if(k>.86)r=Math.max(r,(1.35+(noise(seed,ang*2,3)-.5)*.7)*(k<1.0?1:0));
    return v>hh*1.02?-1:r-Math.hypot(dx,dz)+(noise(x*.8,y*.8,z*.8)-.5)*.45})}
function landmarks(){
  if(worldGen>3){for(const a of ARCHES)finArch(a);
    HOODOOS.forEach(([hx,hz,hh],i)=>{spire(hx,hz,hh*1.12,i+1);const an=hash(i,3,191)*TAU;spire(hx+Math.cos(an)*2.3,hz+Math.sin(an)*2.3,hh*(.38+hash(i,4,191)*.25),i+40)});return}
  for(const a of ARCHES){const g=surf(a.x,a.z)-1,c=Math.cos(a.a),s=Math.sin(a.a),e=a.R+a.t+2;a.y=g;
    addRock(a.x-e,g-4,a.z-e,a.x+e,g+e+2,a.z+e,(x,y,z)=>{const dx=x-a.x,dz=z-a.z,u=dx*c+dz*s,n=dz*c-dx*s,v=y-g,t=a.t*(1+.35*smooth(a.R*.7,0,v))+(noise(x*.45,y*.45,z*.45)-.5)*1.1+(worldGen>2?(noise(5.1,y*.75,a.x)-.5)*1.5+(noise(x*1.1,y*1.1,z*1.1)-.5)*.6:0);
      if(worldGen<3)return t-Math.hypot(Math.hypot(u,v*1.08)-a.R,n*.8);
      // newer worlds: a squared, lopsided span, thick at one end and worn thin at the other, under a slab of hard caprock
      const g2=Math.atan2(v,u),R=a.R*(1+(noise(g2*1.7,a.x,3.1)-.5)*.3),span=Math.pow(Math.pow(Math.abs(u),3)+Math.pow(Math.abs(v*1.05),3),1/3),th=t*(.85+noise(g2*2.6,a.z,7.7)*.7+(u<0?.25:-.1));
      const arch=th-Math.hypot(span-R,n*(.72+noise(u*.4,v*.4,9)*.5)),cap=Math.min(.9-Math.abs(v-R*.93-t*.55-(noise(u*.3,n*.3,5)-.5)*.8),R*.8-Math.abs(u),t*1.25-Math.abs(n));// whatever the wobble does, there is always a way under
      return Math.min(Math.max(arch,cap),Math.hypot(u,Math.max(0,v-R*.25))-a.R*.5)})}
  for(const[hx,hz,hh]of HOODOOS){const g=surf(hx,hz);addRock(hx-4,g-2,hz-4,hx+4,g+hh+3,hz+4,(x,y,z)=>{const v=y-g,d=Math.hypot(x-hx,z-hz),k=v/hh;
      const r=k>.82&&k<1.08?(worldGen>2?1.5+noise(hx,hz,y*.7)*.35:1.9):1.45-k*.6+(noise(3.7,y*.9,hx)-.5)*.9;return v>hh*1.08?-1:r-d+(worldGen>2?(noise(5.1,y*.85,hx)-.5)*1.1+(noise(x*.9,y*.9,z*.9)-.5)*.7:0)})}}
// erosion (generator 3): cliff faces move in and out by rock layer and are cut by gullies running down them
function erode(){const at=(x,z)=>{x=clamp(x,0,NX-1.001);z=clamp(z,0,NZ-1.001);const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;return lerp(lerp(H0[i+NX*j],H0[i+1+NX*j],u),lerp(H0[i+NX*(j+1)],H0[i+1+NX*(j+1)],u),v)};
  for(let z=3;z<NZ-3;z++)for(let x=3;x<NX-3;x++){
    let gx=at(x+2,z)-at(x-2,z),gz=at(x,z+2)-at(x,z-2);const sl=Math.hypot(gx,gz)/4;if(sl<.75)continue;gx/=sl*4;gz/=sl*4;
    const w=smooth(.75,1.7,sl),gully=smooth(.56,.76,noise(x*.23,z*.23,91))*2.2+smooth(.6,.8,noise(x*.55,z*.55,92))*.8,h0=H0[x+NX*z];
    let lo=h0,hi=h0;for(let d=-3;d<=3;d++){const h=at(x+gx*d,z+gz*d);lo=Math.min(lo,h);hi=Math.max(hi,h)}
    const k=DS/Math.sqrt(1+sl*sl);
    for(let y=Math.max(1,Math.floor(lo)-1);y<=Math.min(NY-3,Math.ceil(hi)+1);y++){
      const yy=y+(noise(x*.05,z*.05,93)-.5)*2.5,hard=noise(7.3,yy*.62,2.9),off=((hard-.5)*4.2-gully+(noise(x*.3,y*.45,z*.3)-.5)*1.1)*w;
      vox[vi(x,y,z)]=clamp((at(x+gx*off,z+gz*off)-y)*k,-127,127)}}}
function genWorld(gen=savedGen()){
  worldGen=gen;flats.length=0;edited.clear();dirty.clear();
  for(let i=NODES.length;i--;)if(NODES[i].late)NODES.splice(i,1); // outcrops added after the land and plants were made
  flats.push({x:SPAWN.x,z:SPAWN.z,r:11,h:rawH(SPAWN.x,SPAWN.z)});
  for(const n of NODES)flats.push({x:n.x,z:n.z,r:5,h:height(n.x,n.z)});
  for(const p of POCKETS)flats.push({x:p.x,z:p.z,r:5,h:height(p.x,p.z)});
  for(let z=0;z<NZ;z++)for(let x=0;x<NX;x++)H0[x+NX*z]=height(x,z);
  for(const n of NODES)n.y=H0[n.x+NX*n.z];
  for(const p of POCKETS){p.y=H0[p.x+NX*p.z]-p.dep-p.ry;p.oil=p.y-1.4}
  for(let z=0;z<NZ;z++)for(let x=0;x<NX;x++){
    const h=H0[x+NX*z],gx=H0[Math.min(x+1,NX-1)+NX*z]-H0[Math.max(x-1,0)+NX*z],gz=H0[x+NX*Math.min(z+1,NZ-1)]-H0[x+NX*Math.max(z-1,0)];
    const k=DS/Math.sqrt(1+(gx*gx+gz*gz)/4);topY[x+NX*z]=Math.floor(h);
    for(let y=0;y<NY;y++)vox[vi(x,y,z)]=clamp((h-y)*k,-127,127)}
  if(gen>2)erode();
  if(gen>1){landmarks();genCaves()}
  for(const p of POCKETS){carve(p.x,p.y,p.z,p.rx,p.ry,true);p.open=false;p.gush=0}
  if(gen>1)tops(0,0,NX-1,NZ-1);
  vox0=vox.slice();
}
let vox0=null;
// was this point inside rock when the land was made? then what we see here has been dug
const dugAt=(x,y,z)=>{if(!vox0)return false;const X=clamp(Math.floor(x),0,NX-2),Y=clamp(Math.floor(y),0,NY-2),Z=clamp(Math.floor(z),0,NZ-2),u=x-X,v=y-Y,w=z-Z,q=(i,j,k)=>vox0[vi(X+i,Y+j,Z+k)];
  return lerp(lerp(lerp(q(0,0,0),q(1,0,0),u),lerp(q(0,1,0),q(1,1,0),u),v),lerp(lerp(q(0,0,1),q(1,0,1),u),lerp(q(0,1,1),q(1,1,1),u),v),w)>25};
// highest solid voxel of each column, used by sky light
function tops(x0,z0,x1,z1){for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){let y=NY-1;while(y>0&&vox[vi(x,y,z)]<=0)y--;topY[x+NX*z]=y}}
// throw the land away and make the other kind (a new world started from a title screen showing an old save)
function worldRemake(gen){
  for(const[,m]of[...chunks,...groups]){scene.remove(m);m.geometry.dispose()}chunks.clear();groups.clear();groupDirty.clear();
  for(const p of POCKETS)if(p.mesh){scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh=null}
  genWorld(gen);natureClear();plants();skirt();meshAll();fire('world',gen)}
hook('save',x=>{x.gen=worldGen});
hook('boot',()=>{const b=begin;begin=cont=>{if(!cont&&worldGen!==GEN_NEW)worldRemake(GEN_NEW);b(cont)}});
// remove an ellipsoid (r horizontal, ry vertical); returns bounds touched
function carve(cx,cy,cz,r,ry=r,quiet){
  const x0=Math.max(0,Math.floor(cx-r-3)),x1=Math.min(NX-1,Math.ceil(cx+r+3)),z0=Math.max(0,Math.floor(cz-r-3)),z1=Math.min(NZ-1,Math.ceil(cz+r+3)),y0=Math.max(1,Math.floor(cy-ry-3)),y1=Math.min(NY-1,Math.ceil(cy+ry+3));
  for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    if(y<3)continue;
    const dx=(x-cx)/r,dy=(y-cy)/ry,dz=(z-cz)/r,q=Math.sqrt(dx*dx+dy*dy+dz*dz);
    let f=(q-1)*(r===ry?r:Math.min(r,ry));
    if(!quiet)for(const n of NODES){if(Math.abs(x-n.x)<5&&Math.abs(z-n.z)<5){const nd=3.4-Math.hypot(x-n.x,(y-n.y+2.2)*.9,z-n.z);if(nd>f&&y<n.y+1)f=Math.max(f,Math.min(nd,2.5))}}
    const i=vi(x,y,z),v=clamp(f*DS,-127,127);if(v<vox[i])vox[i]=v}
  if(!quiet)touched(x0,y0,z0,x1,y1,z1)}
function carveBox(ax,ay,az,bx,by,bz){
  const x0=Math.max(0,Math.floor(ax-2)),x1=Math.min(NX-1,Math.ceil(bx+2)),z0=Math.max(0,Math.floor(az-2)),z1=Math.min(NZ-1,Math.ceil(bz+2)),y0=Math.max(3,Math.floor(ay-1)),y1=Math.min(NY-1,Math.ceil(by+2));
  for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const f=Math.max(ax-x,x-bx,ay-y,y-by,az-z,z-bz),i=vi(x,y,z),v=clamp(f*DS,-127,127);if(v<vox[i])vox[i]=v}
  touched(x0,y0,z0,x1,y1,z1)}
const dirty=new Set(), edited=new Set();
const CX=NX/CS,CY=NY/CS,CZ=NZ/CS,ck=(x,y,z)=>x+CX*(z+CZ*y);
function touched(x0,y0,z0,x1,y1,z1){
  tops(x0,z0,x1,z1);
  for(let c=Math.floor(y0/CS);c<=Math.min(CY-1,Math.floor(y1/CS));c++)for(let b=Math.floor(z0/CS);b<=Math.min(CZ-1,Math.floor(z1/CS));b++)for(let a=Math.floor(x0/CS);a<=Math.min(CX-1,Math.floor(x1/CS));a++)edited.add(ck(a,c,b));
  for(let c=Math.max(0,Math.floor((y0-2)/CS));c<=Math.min(CY-1,Math.floor((y1+1)/CS));c++)for(let b=Math.max(0,Math.floor((z0-2)/CS));b<=Math.min(CZ-1,Math.floor((z1+1)/CS));b++)for(let a=Math.max(0,Math.floor((x0-2)/CS));a<=Math.min(CX-1,Math.floor((x1+1)/CS));a++)dirty.add(ck(a,c,b))}
const V=(x,y,z)=>y>=NY?-127:y<0?127:vox[vi(x<0?0:x>=NX?NX-1:x,y,z<0?0:z>=NZ?NZ-1:z)];
// density in metres, positive inside rock
function dens(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),u=x-X,v=y-Y,w=z-Z;
  return lerp(lerp(lerp(V(X,Y,Z),V(X+1,Y,Z),u),lerp(V(X,Y+1,Z),V(X+1,Y+1,Z),u),v),lerp(lerp(V(X,Y,Z+1),V(X+1,Y,Z+1),u),lerp(V(X,Y+1,Z+1),V(X+1,Y+1,Z+1),u),v),w)/DS}
function normalAt(x,y,z,out){const e=.6;out.set(dens(x-e,y,z)-dens(x+e,y,z),dens(x,y-e,z)-dens(x,y+e,z),dens(x,y,z-e)-dens(x,y,z+e));const l=out.length();return l>1e-5?out.multiplyScalar(1/l):out.set(0,1,0)}
const surf=(x,z)=>{x=clamp(x,0,NX-1.01);z=clamp(z,0,NZ-1.01);const X=Math.floor(x),Z=Math.floor(z),u=x-X,w=z-Z;return lerp(lerp(H0[X+NX*Z],H0[X+1+NX*Z],u),lerp(H0[X+NX*(Z+1)],H0[X+1+NX*(Z+1)],u),w)};
function layerAt(x,y,z){const dep=surf(x,z)-y,w=dep<1.4?0:(noise(x*.06,z*.06,3.5)-.5)*3;let i=0;while(i<5&&dep+w>LAYERS[i].d)i++;return i}
const isSeam=(x,y,z)=>{const d=surf(x,z)-y;return d>12&&d<30&&noise(x*.09,y*.35,z*.09)>.76};
const nodeAt=(x,y,z)=>NODES.find(n=>Math.hypot(x-n.x,z-n.z)<3.5&&Math.abs(y-n.y)<2.2);
const pocketAt=(x,z)=>POCKETS.find(p=>Math.hypot(x-p.x,z-p.z)<p.rx-.6);
function skyAt(x,y,z){let s=0;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const X=clamp(Math.round(x+a*1.7),0,NX-1),Z=clamp(Math.round(z+b*1.7),0,NZ-1);if(topY[X+NX*Z]<=y+1.2)s++}
  return Math.max(.035,(s/9)*Math.exp(-Math.max(0,surf(x,z)-y-3)/13))}
function rayTerrain(o,d,max){let t=0,pt=0;while(t<max){const x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t,v=dens(x,y,z);
    if(v>0){let a=pt,b=t;for(let i=0;i<7;i++){const m=(a+b)/2;dens(o.x+d.x*m,o.y+d.y*m,o.z+d.z*m)>0?b=m:a=m}return b}
    pt=t;t+=clamp(-v*.7,.12,1.2)}return Infinity}

let terrainMat; const chunks=new Map(), L=new Int8Array(18*18*18), cellV=new Int32Array(17*17*17), _n=new THREE.Vector3(), _c=new THREE.Color();
const LCOL=LAYERS.map(l=>new THREE.Color(l.c)),GOLD=new THREE.Color('#c0a350'),MOSS=new THREE.Color('#5f8446'),CLIFF=new THREE.Color('#c07a4c'),STAIN=new THREE.Color('#17120f'),COALC=new THREE.Color('#16161a'),NCOL=Object.fromEntries(ORES.map(o=>[o,new THREE.Color(ITEMS[o].c)]));NCOL.clay=new THREE.Color('#b4502a');NCOL.sand=new THREE.Color('#e2c383');
// exposed rock: horizontal bands by height, so a cliff reads from across the map
const BANDS=['#a5533a','#c9774a','#d99a62','#b4603e','#e2b583','#9c4a3c','#c4694a','#d6a875','#8f4636'].map(c=>new THREE.Color(c));
const rockCol=(x,y,z,out)=>{const v=(y+noise(x*.05,z*.05,81)*3+noise(x*.3,z*.3,82)*.7)*.55+(noise(4.4,y*.31,8.8)-.5)*2.4,i=Math.floor(v),a=BANDS[Math.floor(hash(i,3,83)*BANDS.length)];
  return out.copy(a).multiplyScalar((.9+noise(x*.2,v*3,z*.2)*.2)*(1-smooth(.56,.78,noise(x*.33,y*.05,z*.33))*.34))};
const RC={sand:'#c9784a',sand2:'#d99d68',salt:'#ded3bb',salt2:'#c9b691',tar:'#57483c',tar2:'#372e28',pool:'#0f0c0d',olive:'#8d8c46',green:'#5d7a41',dirt:'#a97a4c'};for(const k in RC)RC[k]=new THREE.Color(RC[k]);
const _g=new THREE.Color(),_r=new THREE.Color();
const RUST=new THREE.Color('#a8512f'),SHELL=new THREE.Color('#f1ead4'),VIOLET=new THREE.Color('#4a3a5c'),SWEET=new THREE.Color('#5a3d22');let _wet=0,_dep=0,_seam=0;const _ore=[0,0,0,0];
// the look of open ground in each region, mixed over the basin's grass
function regionCol(x,y,z,_ny,c){const w=regionW(x,z),[ca,la,ta,sc]=w,n=noise(x*.09,z*.09,84),m=noise(x*.3,z*.3,85);
  if(ca>0)c.lerp(_g.copy(RC.sand).lerp(RC.sand2,smooth(.35,.65,n)),ca);
  if(sc>0)c.lerp(_g.copy(RC.green).lerp(RC.olive,smooth(.3,.6,n)).lerp(RC.dirt,smooth(.6,.75,m)),sc);
  if(ta>0){_g.copy(RC.tar).lerp(RC.tar2,smooth(.4,.6,n)).lerp(RC.pool,smooth(.6,.67,noise(x*.11,z*.11,74))*smooth(.86,.95,_ny));c.lerp(_g,ta)}
  if(la>0)c.lerp(_g.copy(RC.salt).lerp(RC.salt2,smooth(.45,.7,n*.6+m*.4)),smooth(.15,.75,la));
  return c}
function vcol(x,y,z,ny){
  const nd=NODES.find(n=>Math.abs(x-n.x)<5&&Math.abs(z-n.z)<5&&Math.abs(y-n.y)<3);
  const l=layerAt(x,y,z),dep=surf(x,z)-y;_c.copy(LCOL[l]);
  if(l===0){const g=noise(x*.05,z*.05,8.3);_c.lerp(g>.5?GOLD:MOSS,Math.min(1,Math.abs(g-.5)*3.2));
    if(worldGen>1){regionCol(x,y,z,ny,_c);const lw=regionW(x,z)[1];if(lw>0&&ny<.975)_c.lerp(rockCol(x,y*1.6,z,_r),smooth(.975,.84,ny)*lw*.65);const rk=Math.max(smooth(.79,.6,ny),smooth(1.2,2.4,-dep));if(rk>0)_c.lerp(rockCol(x,y,z,_r),rk)}else if(ny<.8)_c.lerp(CLIFF,smooth(.8,.62,ny))}
  else{const yw=y+noise(x*.1,z*.1,1)*1.6,b=noise(3.1,yw*1.7,.5);_c.multiplyScalar(.78+b*.42);
    if(l===1&&noise(x*.5,y*.8,z*.5)>.66)_c.multiplyScalar(1.18); // clay: pale lenses
    else if(l===2)_c.lerp(RUST,smooth(.55,.7,noise(x*.06,yw*.55,z*.06))*.75); // sandstone: rust beds
    else if(l===3&&noise(x*1.3,y*1.3,z*1.3)>.7)_c.lerp(SHELL,.8); // limestone: shell flecks
    else if(l===4)_c.lerp(VIOLET,smooth(.5,.62,noise(1.7,yw*.9,4.2))*.7);
    else if(l===5)_c.multiplyScalar(.7+smooth(.3,.7,noise(x*.8,y*.08,z*.8))*.7)} // basalt: standing columns
  _wet=0;_seam=0;_ore.fill(0);_dep=dep+(dep<1.4?0:(noise(x*.06,z*.06,3.5)-.5)*3);
  if(isSeam(x,y,z)){_c.copy(COALC);_seam=1;_wet=.2}
  if(dep<2.5)for(const p of POCKETS){const d=Math.hypot(x-p.x,z-p.z)+noise(x*.5,z*.5,2)*4;if(d<7){_c.lerp(STAIN,smooth(7,3,d)*.9);_wet=Math.max(_wet,smooth(7,2,d)*.85)}}
  // oil has crept out of every pool: a brown tide mark far off, black wet rock and drips close by
  for(const p of POCKETS){const q=Math.hypot((x-p.x)/p.rx,(y-p.y)/p.ry,(z-p.z)/p.rx);if(q>3.2)continue;
    const m=(q-1)*p.ry+(noise(x*.35,y*.35,z*.35)-.5)*3.5-(noise(x*1.1,y*.18,z*1.1)-.5)*4*(y<p.y+p.ry+5); // metres from the pool, pulled into streaks
    if(m<8){_c.lerp(SWEET,smooth(8,3.5,m)*.6);const w=smooth(4.4,.6,m);_c.lerp(STAIN,w*.68);_wet=Math.max(_wet,w)}}
  if(nd){const d=Math.hypot(x-nd.x,z-nd.z)+noise(x*.8,z*.8,4)*1.6;_c.lerp(NCOL[nd.t],smooth(4.6,3,d)*.95);_ore[['ironore','copperore','limestone','coal'].indexOf(nd.t)]=smooth(4.6,2.8,d)}
  // standing oil in the hollows of the tar flats
  if(dep>1.5&&caveAt(x,y,z))_wet=Math.max(_wet,smooth(.46,.68,noise(x*.55,y*.14,z*.55))*.85);
  if(worldGen>1&&dep<1.5&&ny>.85){const t=regionW(x,z)[2];if(t>.5){const q=smooth(.6,.68,noise(x*.11,z*.11,74))*smooth(.85,.95,ny);_wet=Math.max(_wet,q*.95);_c.lerp(RC.pool,q*.8)}}
  return _c}
// shading normal: the slope of the density over a wide stencil, which irons out the voxel steps (collision still uses normalAt)
function smoothN(x,y,z,n){const e=1.1,q=.6;n.set(0,0,0);
  for(let i=0;i<4;i++){const a=i&1?q:-q,b=i&2?q:-q,c=(i===1||i===2)?q:-q;n.x+=dens(x+a-e,y+b,z+c)-dens(x+a+e,y+b,z+c);n.y+=dens(x+a,y+b-e,z+c)-dens(x+a,y+b+e,z+c);n.z+=dens(x+a,y+b,z+c-e)-dens(x+a,y+b,z+c+e)}
  if(n.lengthSq()<1e-6)return normalAt(x,y,z,n);return n.normalize()}
function meshChunk(k){
  const a=k%CX,b=Math.floor(k/CX)%CZ,c=Math.floor(k/(CX*CZ)),ox=a*CS,oy=c*CS,oz=b*CS;let pos=0,neg=0,q=0;
  for(let y=-1;y<=CS;y++)for(let z=-1;z<=CS;z++)for(let x=-1;x<=CS;x++){const v=V(ox+x,oy+y,oz+z);L[q++]=v;v>0?pos++:neg++}
  let m=chunks.get(k);
  if(!pos||!neg){if(m){scene.remove(m);m.geometry.dispose();chunks.delete(k);groupDirty.add(groupOf(k))}return}
  const P=[],N=[],C=[],S=[],F=[],R=[],O=[],I=[];const li=(x,y,z)=>x+18*(z+18*y);cellV.fill(-1);
  for(let y=0;y<17;y++)for(let z=0;z<17;z++)for(let x=0;x<17;x++){
    let sx=0,sy=0,sz=0,n=0,mask=0;const i=li(x,y,z);
    const g=[L[i],L[i+1],L[i+324],L[i+325],L[i+18],L[i+19],L[i+342],L[i+343]]; // bit0 x, bit1 y, bit2 z
    for(let j=0;j<8;j++)if(g[j]>0)mask|=1<<j;if(mask===0||mask===255)continue;
    for(let j=0;j<8;j++)for(let e=1;e<8;e<<=1)if(!(j&e)){const u=g[j],v=g[j|e];if((u>0)!==(v>0)){const t=u/(u-v);sx+=(j&1)+(e===1?t:0);sy+=((j>>1)&1)+(e===2?t:0);sz+=((j>>2)&1)+(e===4?t:0);n++}}
    const X=ox+x-1+sx/n,Y=oy+y-1+sy/n,Z=oz+z-1+sz/n;cellV[x+17*(z+17*y)]=P.length/3;P.push(X,Y,Z);
    smoothN(X,Y,Z,_n);N.push(_n.x,_n.y,_n.z);const cc=vcol(X,Y,Z,_n.y);C.push(cc.r,cc.g,cc.b);const sk=skyAt(X+_n.x*.8,Y+_n.y*.8,Z+_n.z*.8);
    // weathered faces lie below the old ground line but are not dug: no parting lines or deep layers on them
    F.push(_wet,0,dugAt(X,Y,Z)||caveAt(X,Y,Z)?_dep:Math.min(_dep,.5),_seam);R.push(...panW(X,Z,regionW(X,Z)));O.push(_ore[0],_ore[1],_ore[2],_ore[3]);S.push(sk)}
  const cv=(x,y,z)=>cellV[x+17*(z+17*y)];
  for(let y=1;y<17;y++)for(let z=1;z<17;z++)for(let x=1;x<17;x++){const i=li(x,y,z),s=L[i]>0;
    const quad=(a,b,c,d)=>s?I.push(a,b,c,a,c,d):I.push(a,c,b,a,d,c);
    if(s!==(L[i+1]>0))quad(cv(x,y-1,z-1),cv(x,y,z-1),cv(x,y,z),cv(x,y-1,z));
    if(s!==(L[i+324]>0))quad(cv(x-1,y,z-1),cv(x-1,y,z),cv(x,y,z),cv(x,y,z-1));
    if(s!==(L[i+18]>0))quad(cv(x-1,y-1,z),cv(x,y-1,z),cv(x,y,z),cv(x-1,y,z))}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));geo.setAttribute('sky',new THREE.Float32BufferAttribute(S,1));geo.setAttribute('fx',new THREE.Float32BufferAttribute(F,4));geo.setAttribute('reg',new THREE.Float32BufferAttribute(R,4));geo.setAttribute('ore',new THREE.Float32BufferAttribute(O,4));geo.setIndex(I);
  if(m){m.geometry.dispose();m.geometry=geo}else{m=new THREE.Mesh(geo,terrainMat);m.castShadow=m.receiveShadow=true;m.matrixAutoUpdate=false;chunks.set(k,m)}
  geo.computeBoundingSphere();
  // hollows wholly under ground (caves, oil caverns) that nobody has dug into: drawn only from close by, and they cast no sun shadow
  geo.computeBoundingBox();let low=NY;for(let z=oz;z<=Math.min(NZ-1,oz+CS);z+=2)for(let x=ox;x<=Math.min(NX-1,ox+CS);x+=2)low=Math.min(low,H0[x+NX*z]);
  m.userData.buried=!edited.has(k)&&geo.boundingBox.max.y<low-2;m.castShadow=!m.userData.buried;
  // buried hollows are drawn (and culled) one by one; everything else is drawn as part of its block of chunks
  if(m.userData.buried)scene.add(m);else{scene.remove(m);m.visible=true}groupDirty.add(groupOf(k))}
// the land is drawn in blocks of 3x3 chunk columns: one call each instead of one per chunk
const GROUP=3,groups=new Map(),groupDirty=new Set(),groupOf=k=>Math.floor(k%CX/GROUP)+64*Math.floor(Math.floor(k/CX)%CZ/GROUP);
function mergeGroups(){for(const g of groupDirty){const parts=[];let nv=0,ni=0;for(const[k,m]of chunks)if(!m.userData.buried&&groupOf(k)===g){parts.push(m.geometry);nv+=m.geometry.attributes.position.count;ni+=m.geometry.index.count}
    let mesh=groups.get(g);if(!ni){if(mesh){scene.remove(mesh);mesh.geometry.dispose();groups.delete(g)}continue}
    const geo=new THREE.BufferGeometry();
    for(const name in parts[0].attributes){const size=parts[0].attributes[name].itemSize,a=new Float32Array(nv*size);let o=0;for(const q of parts){a.set(q.attributes[name].array,o);o+=q.attributes[name].array.length}geo.setAttribute(name,new THREE.BufferAttribute(a,size))}
    const I=new Uint32Array(ni);let oi=0,base=0;for(const q of parts){const x=q.index.array;for(let i=0;i<x.length;i++)I[oi+i]=x[i]+base;oi+=x.length;base+=q.attributes.position.count}
    geo.setIndex(new THREE.BufferAttribute(I,1));geo.computeBoundingSphere();
    if(mesh){mesh.geometry.dispose();mesh.geometry=geo}else{mesh=new THREE.Mesh(geo,terrainMat);mesh.castShadow=mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;scene.add(mesh);groups.set(g,mesh)}}
  groupDirty.clear()}
hook('boot',mergeGroups);hook('late',mergeGroups);
hook('late',()=>{const p=camera.position;for(const m of chunks.values())if(m.userData.buried){const q=m.geometry.boundingSphere;m.visible=q.center.distanceTo(p)<q.radius+30}});
function flushChunks(limit=99){const done=[];for(const k of dirty){dirty.delete(k);meshChunk(k);done.push(k);if(--limit<=0)break}mergeGroups();if(done.length)rockSettle(done)}
function rockSettle(done){const set=new Set(done);rockClear(it=>set.has(Math.floor(it.x/CS)+CX*(Math.floor(it.z/CS)+CZ*Math.floor(it.y/CS)))&&dens(it.x,it.y-.25,it.z)<-.3)}
// ---- ground material: physically based, photographed surfaces chosen per pixel from depth, slope, region, ore and wetness
const GTEX=['red_sand','red_earth','dry_mud','clay','sandstone','limestone','shale','basalt','cliff','dry_grass','gravel','tar_ground','coal','iron_ore','copper_ore'];
const GSIZE=[2,2,2,2,3,3,2,2,4,2,1.5,2,1,1,1]; // metres one tile covers
const GTINT=[.3,.3,.35,.45,.55,.4,.4,.4,.62,.3,.3,.25,.15,.1,.1]; // how far the vertex colour (bands, seams) recolours the texture
const gU={gC:{value:null},gN:{value:null},gO:{value:null},gHas:{value:GTEX.map(()=>0)},gRain:{value:0},gLow:{value:0},gMed:{value:0},gPath:{value:[]}};
function makeTerrainMat(){
  const names=GTEX.map(n=>'ground/'+n);gU.gC.value=assetArray(names,'c',1024);gU.gN.value=assetArray(names,'n',1024);gU.gO.value=assetArray(names,'orm',512);
  terrainMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:0});
  terrainMat.shadowSide=THREE.DoubleSide; // the ground itself must stop the sun, or it leaks into caverns and oil hollows
  terrainMat.onBeforeCompile=s=>{Object.assign(s.uniforms,gU);
    s.vertexShader='attribute float sky;attribute vec4 fx,reg,ore;varying vec4 vFx,vReg,vOre;varying float vSky;varying vec3 vW,vWN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSky=sky;vFx=fx;vReg=reg;vOre=ore;vW=position;vWN=normal;');
    s.fragmentShader=`precision highp sampler2DArray;
varying vec4 vFx,vReg,vOre;varying float vSky;varying vec3 vW,vWN;
uniform sampler2DArray gC,gN,gO;uniform float gHas[${GTEX.length}],gRain,gLow,gMed;uniform vec4 gPath[4];
const float gSize[${GTEX.length}]=float[](${GSIZE.map(v=>v.toFixed(2))});const float gTint[${GTEX.length}]=float[](${GTINT.map(v=>v.toFixed(2))});
vec3 gCol,gNormal;float gRough,gAO,gMetal;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// one surface, projected along the three axes. N: geometry normal, B: blend weights
// break the repeat: each patch takes the picture from its own offset, and neighbouring patches melt into each other
vec2 gOa,gOb;float gOw;
vec4 gTex(sampler2DArray S,vec2 u,float L,vec2 a,vec2 b){vec4 r=textureGrad(S,vec3(u+gOa,L),a,b);if(gOw>0.)r=mix(r,textureGrad(S,vec3(u+gOb,L),a,b),gOw);return r;}
void gSample(int i,vec3 N,vec3 B,vec3 dx,vec3 dy,vec3 base,out vec3 col,out vec3 bump,out vec3 orm,out float hgt){
  float k=1./gSize[i],L=float(i);col=vec3(0.);bump=vec3(0.);orm=vec3(0.);
  if(gHas[i]<.5){float a=n3(vW*5.)*.5+n3(vW*17.)*.3+n3(vW*49.)*.2;col=base*(.72+a*.56);
    bump=(vec3(n3(vW*9.+3.),n3(vW*9.+11.),n3(vW*9.+19.))-.5)*.5;orm=vec3(.75+a*.3,.92,0.);hgt=a;return;}
  vec3 avg=textureLod(gC,vec3(.5,.5,L),20.).rgb;
  gOa=vec2(0.);gOb=vec2(0.);gOw=0.;
  if(gLow<.5){float l=n3(vW*.42+17.)*7.,ia=floor(l);gOa=sin(vec2(3.,7.)*ia);gOb=sin(vec2(3.,7.)*(ia+1.));gOw=gMed>.5?smoothstep(.44,.56,fract(l)):smoothstep(.35,.65,fract(l));
    if(i>=4&&i<=8){gOa.y=0.;gOb.y=0.;} // beds stay level
    if(gOw>=1.){gOa=gOb;gOw=0.;}}
  if(B.x>0.){vec2 u=vec2(vW.z,-vW.y)*k,a=vec2(dx.z,-dx.y)*k,b=vec2(dy.z,-dy.y)*k;vec3 t=gTex(gN,u,L,a,b).xyz*2.-1.;
    col+=gTex(gC,u,L,a,b).rgb*B.x;orm+=gTex(gO,u,L,a,b).rgb*B.x;bump+=vec3(0.,t.y,t.x)*B.x;}
  if(B.y>0.){vec2 u=vW.xz*k,a=dx.xz*k,b=dy.xz*k;vec3 t=gTex(gN,u,L,a,b).xyz*2.-1.;
    col+=gTex(gC,u,L,a,b).rgb*B.y;orm+=gTex(gO,u,L,a,b).rgb*B.y;bump+=vec3(t.x,0.,-t.y)*B.y;}
  if(B.z>0.){vec2 u=vec2(vW.x,-vW.y)*k,a=vec2(dx.x,-dx.y)*k,b=vec2(dy.x,-dy.y)*k;vec3 t=gTex(gN,u,L,a,b).xyz*2.-1.;
    col+=gTex(gC,u,L,a,b).rgb*B.z;orm+=gTex(gO,u,L,a,b).rgb*B.z;bump+=vec3(t.x,t.y,0.)*B.z;}
  hgt=clamp(lum(col)/max(lum(avg),.01)*.5,0.,1.)*.6+orm.r*.4;
  col=mix(col,base*clamp(lum(col)/max(lum(avg),.01),.25,2.2),gTint[i]);}
void ground(vec3 base){
  vec3 N=normalize(vWN),dx=dFdx(vW),dy=dFdy(vW),B=pow(abs(N),vec3(5.));B/=B.x+B.y+B.z;B=max(B-(gLow+gMed>.5?.15:.05),0.);B/=B.x+B.y+B.z;
  float dist=length(vW-cameraPosition),dep=vFx.z,ny=N.y;
  float n1=n3(vW*.085),n2=n3(vW*.31+3.),n4=n3(vW*1.3+7.);
  float under=smoothstep(.75,1.5,dep+(n4-.5)*.5),steep=1.-smoothstep(.6,.8,ny+(n2-.5)*.18);
  float cliff=max(steep,smoothstep(1.,2.2,-dep))*max(1.-under,smoothstep(.45,.8,vSky)*(1.-smoothstep(3.5,5.5,dep)));
  float flt=(1.-under)*(1.-cliff);under*=1.-cliff;
  float home=clamp(1.-vReg.x-vReg.y-vReg.z-vReg.w,0.,1.),n6=n3(vW*3.7+21.),campD=length(vW.xz-gPath[0].xy)+(n2-.5)*9.,
    // litter in ragged patches, worn away round camp
    grass=smoothstep(.45,.62,n1*.5+n2*.3+n4*.12+n6*.2-.05)*smoothstep(7.,19.,campD);
  float W[${GTEX.length}];for(int i=0;i<${GTEX.length};i++)W[i]=0.;
  W[9]=flt*(home*grass+vReg.w*smoothstep(.3,.55,n2));
  W[1]=flt*(home*(1.-grass)+vReg.w*(1.-smoothstep(.3,.55,n2))+vReg.x*smoothstep(.5,.68,n2));
  W[0]=flt*vReg.x*(1.-smoothstep(.5,.68,n2));W[2]=flt*vReg.y;W[11]=flt*vReg.z;
  // loose stone: scree on the slopes under cliffs, and patches on open ground
  W[10]=flt*(smoothstep(.6,.72,ny)*(1.-smoothstep(.8,.93,ny))*1.3+smoothstep(.66,.76,n3(vW*.19+9.))*.75+smoothstep(.56,.72,n3(vW*.62+4.)*.7+n6*.3)*(1.-grass)*.85);
  W[0]+=flt*home*smoothstep(.6,.74,n3(vW*.11+31.)*.75+n2*.25)*1.15; // drifts of sand on the home ground
  float band=smoothstep(.45,.6,n3(vec3(vW.y*.42+n2*.5,4.5,1.5)));
  W[8]=cliff*(1.-band*.8);W[4]=cliff*band*.8;
  float d=dep+(n2-.5)*1.1;
  W[1]+=under*(1.-smoothstep(1.,1.3,d));W[3]+=under*smoothstep(1.,1.3,d)*(1.-smoothstep(4.8,5.2,d));
  W[4]+=under*smoothstep(4.8,5.2,d)*(1.-smoothstep(12.8,13.2,d));W[5]+=under*smoothstep(12.8,13.2,d)*(1.-smoothstep(19.8,20.2,d));
  W[6]+=under*smoothstep(19.8,20.2,d)*(1.-smoothstep(28.8,29.2,d));W[7]+=under*smoothstep(28.8,29.2,d);
  // trodden paths from camp to the first workings, with wheel ruts
  float path=0.,rut=0.;if(flt>.01){vec2 wob=vW.xz+vec2(n3(vW*.16)-.5,n3(vW*.16+5.)-.5)*3.2;for(int i=0;i<4;i++){vec2 a=gPath[i].xy,b=gPath[i].zw,q=wob-a,e=b-a;float t=clamp(dot(q,e)/max(dot(e,e),.01),0.,1.),l=length(q-e*t);
    float fade=flt*(1.-smoothstep(.55,1.,t));path=max(path,(1.-smoothstep(.9,2.3,l+(n4-.5)*.8))*fade);rut=max(rut,(1.-smoothstep(.1,.34,abs(l-.75)))*fade);}}
  if(path>0.){for(int i=0;i<${GTEX.length};i++)W[i]*=1.-path*.85;W[1]+=path*.55*flt;W[10]+=path*.3*flt;}
  float coal=max(vOre.w,vFx.w),ores=clamp(vOre.x+vOre.y+vOre.z+coal,0.,1.);
  if(ores>0.){for(int i=0;i<${GTEX.length};i++)W[i]*=1.-ores;W[13]+=vOre.x;W[14]+=vOre.y;float lb=smoothstep(.3,.62,n3(vW*1.3+4.));W[5]+=vOre.z*lb*.4;W[1]+=vOre.z*(.65-lb*.25);W[10]+=vOre.z*.35;W[12]+=coal;}
  int a=0,b=1;if(W[1]>W[0]){a=1;b=0;}for(int i=2;i<${GTEX.length};i++){if(W[i]>W[a]){b=a;a=i;}else if(W[i]>W[b])b=i;}
  vec3 c,bp,o;float h;gSample(a,N,B,dx,dy,base,c,bp,o,h);
  float wa=W[a]/(W[a]+W[b]+1e-4);
  if(gLow<.5&&W[b]>.03&&1.61-wa>wa+h*.45){vec3 c2,bp2,o2;float h2;gSample(b,N,B,dx,dy,base,c2,bp2,o2,h2);
    // the taller grains of each surface win where they meet, so edges break up like real ground
    float u=wa+h*.45,v=1.-wa+h2*.45,m=max(u,v)-.16,p=max(u-m,0.),q=max(v-m,0.),t=q/(p+q);c=mix(c,c2,t);bp=mix(bp,bp2,t);o=mix(o,o2,t);}
  float near=1.-smoothstep(3.,8.,dist);
  if(gLow<.5&&near>0.&&gHas[10]>.5){vec2 u=B.y>.5?vW.xz:vec2(vW.x+vW.z,-vW.y);const mat2 R=mat2(.8,.6,-.6,.8);
    vec2 t=texture(gN,vec3(R*u*1.13,10.)).xy*2.-1.;
    if(gMed<.5){t+=(texture(gN,vec3(u.yx*2.9+n3(vW*.8)*.6,10.)).xy*2.-1.)*.6;
      float g=lum(texture(gC,vec3(R*u*1.13,10.)).rgb)/max(lum(textureLod(gC,vec3(.5,.5,10.),20.).rgb),.01);c*=mix(1.,clamp(g,.6,1.45),near*.32);}
    bp+=(B.y>.5?vec3(t.x,0.,-t.y):vec3(t.x,t.y,0.))*near*.34;}
  // bare rock near the eye: deeper relief, and the cliff picture again, smaller and turned, so it has cracks at hand's size
  if(a>=4&&a<=8){bp*=1.+(1.-B.y)*.6;
    if(gLow<.5&&near>0.&&gHas[8]>.5){const mat2 R=mat2(.8,.6,-.6,.8);vec2 u=B.y>.5?vW.xz:vec2(vW.x+vW.z,-vW.y),q=R*u*.93+vec2(n3(vW*.9),n3(vW*.9+7.))*.22;
      vec2 t=texture(gN,vec3(q,8.)).xy*2.-1.;t=vec2(.8*t.x+.6*t.y,-.6*t.x+.8*t.y);bp+=(B.y>.5?vec3(t.x,0.,-t.y):vec3(t.x,t.y,0.))*near*.7;
      if(gMed<.5){float g=lum(texture(gC,vec3(q,8.)).rgb)/max(lum(textureLod(gC,vec3(.5,.5,8.),20.).rgb),.01);c*=mix(1.,clamp(g,.62,1.35),near*.4);}}}
  // broad patches of colour and damp so no tile shows from a distance
  float m1=n3(vW*.047+11.),m2=n3(vW*.19+2.);c*=(.7+m1*.42)*(.88+m2*.22);c=mix(c,c*vec3(1.08,.98,.9),smoothstep(.4,.7,n3(vW*.021)));
  c*=1.+path*.1-rut*.26;bp*=1.-rut*.5;
  c=mix(c,c*vec3(.82,.64,.44),vOre.z); // pale ore reads blue-grey under the sky unless its ground is warm
  // layer partings in dug faces
  if(dep>.75){float e0=dep+(n3(vW*1.7)-.5)*.45,ln=0.,lip=0.;
${LAYERS.slice(0,-1).map(l=>`{float e=e0-${l.d.toFixed(2)};ln=max(ln,1.-smoothstep(.07,.19,abs(e)));lip=max(lip,1.-smoothstep(.06,.15,abs(e-.3)));}`).join('')}
    c=mix(c*(1.-ln*.65),c*1.7+.04,lip*.5);}
  // open tar is a matte crust, not water; it only shines where oil has really come up
  float rough=clamp(o.g,.05,1.);if(a==11)rough=max(rough,.62+n4*.2);rough=mix(rough,.97,vOre.z);
  // oil seeped through the rock: near black, smooth in patches
  float wet=clamp(vFx.x*(.75+n4*.5),0.,1.);
  if(wet>0.){float slick=smoothstep(.4,.72,n3(vW*vec3(.75,.42,.75)+n3(vW*.6)*2.)*.65+n3(vW*2.3)*.35)*.75+.25;c=mix(c,c*vec3(.2,.16,.13),wet);rough=mix(rough,.14,wet*slick);}
  // rain
  c*=1.-gRain*.35;rough=mix(rough,.25,gRain*smoothstep(.55,.95,ny)*.8);
  gCol=c;gRough=rough;gAO=mix(1.,o.r,.8);gMetal=o.b;
  gNormal=normalize(N+bp*(1.-smoothstep(40.,110.,dist)*.7));}
`+s.fragmentShader
      .replace("#include <color_fragment>","ground(vColor.rgb*.68);diffuseColor.rgb*=gCol;")
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=gRough;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=gMetal;')
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gNormal,0.)).xyz);')
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vSky*gAO;reflectedLight.indirectSpecular*=vSky*vSky*gAO;reflectedLight.directDiffuse*=mix(1.,gAO,.35);')};
  terrainMat.customProgramCacheKey=()=>'ground'}
// paths run from camp to the first ore and oil
hook('boot',()=>{gU.gPath.value=[NODES[0],NODES[1],NODES[2],POCKETS[0]].map(t=>new THREE.Vector4(SPAWN.x,SPAWN.z,t.x,t.z))});
hook('assets',()=>{GTEX.forEach((n,i)=>gU.gHas.value[i]=assetHas(`assets/tex/ground/${n}_c.webp`)?1:0)});
hook('late',()=>{gU.gRain.value=typeof wx!=='undefined'?wx.wet:0;gU.gLow.value=typeof gfx!=='undefined'&&gfx.level==='low'?1:0;gU.gMed.value=typeof gfx!=='undefined'&&gfx.level==='medium'?1:0});
function meshAll(){for(let k=0;k<CX*CY*CZ;k++)meshChunk(k)}
// save format: run-length encoded chunks that were dug into
function packEdits(){const o={};for(const k of edited){const a=k%CX,b=Math.floor(k/CX)%CZ,c=Math.floor(k/(CX*CZ));let s='',p=null,n=0;const out=()=>{while(n>0){const m=Math.min(n,255);s+=String.fromCharCode(p+128,m);n-=m}};
    for(let y=0;y<CS;y++)for(let z=0;z<CS;z++)for(let x=0;x<CS;x++){const v=vox[vi(a*CS+x,c*CS+y,b*CS+z)];if(v!==p){out();p=v;n=0}n++}out();o[k]=btoa(s)}return o}
function unpackEdits(o){for(const k in o){const a=k%CX,b=Math.floor(k/CX)%CZ,c=Math.floor(k/(CX*CZ)),s=atob(o[k]);let i=0;
    for(let j=0;j<s.length;j+=2){const v=s.charCodeAt(j)-128;for(let n=s.charCodeAt(j+1);n--;i++)vox[vi(a*CS+i%CS,c*CS+Math.floor(i/256),b*CS+Math.floor(i/CS)%CS)]=v}edited.add(+k)}
  tops(0,0,NX-1,NZ-1)}

// ---- the land beyond the play area: banded hills, buttes and a far scatter of trees
const FARDUST=new THREE.Color('#9a8468'),landG=new THREE.Group(),UPY=new THREE.Vector3(0,1,0);
// far land's own material: beds, gullies and scree drawn per pixel so they hold up in haze, lit on one side and shaded on the other
let farM=null;
function farMat(){if(farM)return farM;farM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0});
  farM.onBeforeCompile=s=>{Object.assign(s.uniforms,{gC:gU.gC,gHas:gU.gHas});
    s.vertexShader='varying vec3 fW,fN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfW=position;fN=normal;');
    s.fragmentShader=`precision highp sampler2DArray;
varying vec3 fW,fN;uniform sampler2DArray gC;uniform float gHas[${GTEX.length}];
float fh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float fn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float gully(vec3 p){return fn(vec3(p.x*.16,p.y*.018,p.z*.16))*.7+fn(vec3(p.x*.47,p.y*.05,p.z*.47))*.3;}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float steep=smoothstep(.22,.62,1.-abs(normalize(fN).y)),v=fW.y+fn(fW*.035)*5.+fn(fW*.2)*.8,gu=gully(fW);
      float bed=smoothstep(.34,.66,fn(vec3(v*.13,3.1,7.7))*.62+fn(vec3(v*.37,8.1,2.7))*.38),thin=fn(vec3(v*1.25,9.3,1.2)),cap=smoothstep(.62,.7,fn(vec3(v*.16,5.5,2.5)));
      vec3 rock=diffuseColor.rgb*mix(.4,1.4,bed)*(.8+thin*.4);rock=mix(rock,rock*vec3(1.35,1.2,1.02),cap);
      rock*=1.-smoothstep(.56,.34,gu)*.55; // shade down in the gullies
      vec3 scree=diffuseColor.rgb*vec3(1.02,.98,.92)*(.78+fn(fW*.55)*.3+fn(fW*.09)*.25);
      diffuseColor.rgb=mix(scree,rock,steep);
      if(gHas[8]>.5){vec3 an=abs(normalize(fN));vec2 u=an.x>an.z?vec2(fW.z,-fW.y):vec2(fW.x,-fW.y);if(an.y>.8)u=fW.xz;
        const vec3 LU=vec3(.2126,.7152,.0722);float d=dot(texture(gC,vec3(u*.055,8.)).rgb,LU)/max(dot(textureLod(gC,vec3(.5,.5,8.),20.).rgb,LU),.01);diffuseColor.rgb*=mix(1.,clamp(d,.55,1.6),.65);}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {float e=1.6,dx=gully(fW+vec3(e,0,0))-gully(fW-vec3(e,0,0)),dz=gully(fW+vec3(0,0,e))-gully(fW-vec3(0,0,e));
        normal=normalize(normal+(viewMatrix*vec4(vec3(-dx,0.,-dz)*steep*3.2,0.)).xyz);}`)
    // the haze is the sky's own, but thinned: distance should fade the land, not erase it
    .replace('#include <fog_fragment>','vec3 clearCol=gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb=mix(clearCol,gl_FragColor.rgb,.62);')};
  farM.customProgramCacheKey=()=>'farland';return farM}
let landLow=false;
function skirt(){landLow=typeof gfx!=='undefined'&&gfx.level==='low';if(!landG.parent)scene.add(landG);for(const m of[...landG.children]){landG.remove(m);m.geometry.dispose()}
  const _m=new THREE.Matrix4(),_p=new THREE.Vector3(),_qt=new THREE.Quaternion(),_s=new THREE.Vector3(),col=new THREE.Color();
  const mat=farMat();
  const solid=(P,C,I)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setIndex(I);g.computeVertexNormals();const m=new THREE.Mesh(g,mat);landG.add(m);return m};
  const P=[],C=[],I=[],R=landLow?13:34,D=landLow?5:2.5,E=[];const lo=1,hi=NX-2;for(let i=lo;i<hi;i+=D)E.push([i,lo]);for(let i=lo;i<hi;i+=D)E.push([hi,i]);for(let i=hi;i>lo;i-=D)E.push([i,hi]);for(let i=hi;i>lo;i-=D)E.push([lo,i]);const c=NX/2,n=E.length;
  for(let r=0;r<R;r++)E.forEach(([x,z])=>{const t=r/(R-1),k=r===0?1:1+Math.pow(t,1.8)*4.6+.34*t,X=c+(x-c)*k,Z=c+(z-c)*k,e=surf(x,z),u=smooth(0,.4,t);
    // ridges with flat-topped steps, like the near mesas
    let h=(fbm(X*.012+5,Z*.012,4)-.38)*(55+t*75)+(fbm(X*.06,Z*.06,7)-.5)*6;h=Math.min(h*1.7,12+noise(X*.011,Z*.011,13)*36); // flat-topped: this is mesa country, not the Alps
    const step=h/15,f=Math.floor(step),r1=step-f;h=lerp(h,(f+.28*r1+.72*smooth(.62,.82,r1))*15,.92);
    const y=r===0?e-.5:Math.max(37+noise(X*.03,Z*.03,5)*4,e-4+h*u-t*5);P.push(X,y,Z);
    col.set('#a8603c').lerp(GOLD,noise(X*.03,Z*.03,2)*.45);if(r>1)col.lerp(rockCol(X,y,Z,_r),smooth(40,54,y)*.7);col.lerp(FARDUST,noise(X*.02,Z*.02,9)*.3);C.push(col.r,col.g,col.b)});
  for(let r=0;r<R-1;r++)for(let i=0;i<n;i++){const a=r*n+i,b=r*n+(i+1)%n;I.push(a,b,b+n,a,b+n,a+n)}
  solid(P,C,I);
  // buttes on the horizon: rock layers standing proud or worn back, scree skirts, broken rims
  const BP=[],BC=[],BI=[];
  for(let i=0;i<16;i++){const a=i*TAU/16+hash(i,1,161)*.3,d=150+hash(i,2,161)*190,x=c+Math.cos(a)*d,z=c+Math.sin(a)*d,rad=9+hash(i,3,161)*16,top=66+hash(i,4,161)*44;
    const S=landLow?18:36,H=landLow?12:24,off=BP.length/3;
    for(let j=0;j<=H+2;j++){const v=Math.min(1,j/H),y=j<=H?v*top:top+(j-H)*.6,hard=noise(7.3,y*.22,i*3.7);
      for(let q=0;q<S;q++){const g=q*TAU/S,cg=Math.cos(g),sg=Math.sin(g);
        // deep gullies down the face, so it is not a flat cut-out from across the basin
        const gully=smooth(.52,.75,noise(cg*5+i*3,sg*5,y*.02));
        let w=rad*(.74+Math.pow(1-v,3)*1.1+(hard-.5)*.42+(noise(cg*2.1+i*5,sg*2.1,y*.05)-.5)*.75+(noise(cg*7+i,sg*7,y*.2)-.5)*.2-gully*.22*(1-v*.4));if(j>H)w*=j===H+1?.6:0;
        BP.push(x+cg*w,y+(j===H?(noise(cg*3,sg*3,i)-.5)*5:0),z+sg*w);rockCol(x+cg*w,y*.55,z+sg*w,col).multiplyScalar(1-gully*.25);BC.push(col.r,col.g,col.b)}}
    for(let j=0;j<H+2;j++)for(let q=0;q<S;q++){const p=off+j*S+q,r=off+j*S+(q+1)%S;BI.push(p,r+S,r,p,p+S,r+S)}}
  solid(BP,BC,BI);
  // juniper and scrub just past the rim, so the land does not stop bare: ragged clumps
  const FAR=landLow?350:900,cg=new THREE.IcosahedronGeometry(1,landLow?0:1);{const p=cg.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.6+noise(x*2.3+4,y*2.3,z*2.3)*.95;p.setXYZ(i,x*k,y*k*1.15+.9,z*k)}cg.computeVertexNormals()}
  const far=new THREE.InstancedMesh(cg,new THREE.MeshLambertMaterial({color:'#ffffff',flatShading:true}),FAR);far.frustumCulled=false;const at=(r,i)=>_p.fromArray(P,(r*n+(i%n))*3);const va=new THREE.Vector3();
  for(let i=0;i<FAR;i++){const k=Math.floor(hash(i,1,162)*n),r=Math.floor(Math.pow(hash(i,2,162),1.4)*7),u=hash(i,3,162),v=hash(i,4,162);const q=at(r,k).clone().lerp(at(r,k+1),u),b=at(r+1,k).clone().lerp(at(r+1,k+1),u);va.copy(q).lerp(b,v);const sz=.35+hash(i,5,162)*.55;
    _m.compose(va.setY(va.y-.2),_qt.setFromAxisAngle(UPY,hash(i,8,162)*TAU),_s.set(sz,sz*(.7+hash(i,6,162)*.8),sz));far.setMatrixAt(i,_m);far.setColorAt(i,col.set(['#47533a','#3b4a33','#6a5a38','#70704e'][Math.floor(hash(i,7,162)*4)]))}landG.add(far)}

// ---- rocks, pebbles and ore outcrops: Blender models scattered in their thousands, sat into the ground, with levels of detail
const rockG=new THREE.Group();let rockSets=[],rockAll=[],rockEye=null;
// name of the model, its levels, the material, how far each level is drawn
// levels: [model, drawn up to (high), drawn up to (low), casts shadow on high]; low also keeps only some of the small ones
function rockSet(levels,mat,thin=5){const lods=levels.map(([name,d,low,shadow])=>({d,low,shadow,g:assetModel('world/rocks')?.[name]?.geometry||new THREE.IcosahedronGeometry(1,0)}));
  const s={mat,lods,items:[],thin};rockSets.push(s);return s}
function rockPut(s,x,y,z,sx,sy,sz,yaw,tilt,tint){const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0],yaw,tilt[1],'YXZ'));
  const it={x,y,z,r:Math.max(sx,sz),m:new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(sx,sy,sz)),c:tint,gone:false};s.items.push(it);rockAll.push(it)}
// the colour of loose stone here: red rock at home, pale round the lake, dark on the tar (texture is red sandstone)
function rockTint(x,z,v){const w=regionW(x,z),c=new THREE.Color(1,1,1);c.lerp(new THREE.Color(1.25,1.85,2.7),w[1]);c.lerp(new THREE.Color(.3,.42,.6),w[2]);c.lerp(new THREE.Color(.78,.98,1.2),w[3]);
  return c.multiplyScalar(.85+v*.5)}
function worldRocks(){
  for(const m of[...rockG.children]){rockG.remove(m);m.dispose()}rockSets=[];rockAll=[];rockEye=null;if(!rockG.parent)scene.add(rockG);
  const stone=pbrMat('ground/cliff',{space:'world',scale:.45});
  // the farthest boulders are drawn with the pebble model: the same lumpy shape in 24 triangles
  const big=['boulder_a','boulder_b','boulder_c','slab_a'].map(n=>rockSet([[n+'_0',18,8,true],[n+'_1',55,22,false],['pebble_a_0',170,70,false]],stone));
  const small=rockSet([['stone_a_0',9,5,true],['stone_a_1',24,10,false],['pebble_a_0',50,22,false]],stone,2),
    chipB=rockSet([['boulder_b_1',20,9,false],['pebble_a_0',45,20,false]],stone,2),chipC=rockSet([['slab_a_1',20,9,false],['pebble_a_0',45,20,false]],stone,2),peb=rockSet([['pebble_a_0',18,10,false]],stone,2);
  const slope=(x,z)=>Math.hypot(surf(x+1,z)-surf(x-1,z),surf(x,z+1)-surf(x,z-1))/2;
  const free=(x,z,r)=>Math.hypot(x-SPAWN.x,z-SPAWN.z)>(r<.2?2.5:8+r)&&!NODES.some(n=>Math.hypot(x-n.x,z-n.z)<3.8+r)&&!POCKETS.some(p=>Math.hypot(x-p.x,z-p.z)<4+r)&&!(typeof findClear==='function'&&findClear(x,z));
  const solid=(x,y,z)=>dens(x,y-.6,z)>0&&dens(x,y+.7,z)<0;
  // one scatter: n tries, at least a share of them on the slopes under cliffs where stone collects
  const scatter=(n,seed,size,sets,keepFlat,sink,tries)=>{for(let i=0;i<n;i++){let x=4+hash(i,seed,171)*(NX-8),z=4+hash(i,seed,172)*(NZ-8);
      const sl=slope(x,z),scree=sl>.3&&sl<1.5;if(sl>1.9||(!scree&&(hash(i,seed,173)>keepFlat||noise(x*.07,z*.07,seed)<.46)))continue;
      const s=lerp(size[0],size[1],Math.pow(hash(i,seed,174),tries)),y=surf(x,z);if(!free(x,z,s)||!solid(x,y,z))continue;
      const gx=(surf(x+1,z)-surf(x-1,z))/2,gz=(surf(x,z+1)-surf(x,z-1))/2,set=sets[Math.floor(hash(i,seed,175)*sets.length)],sy=s*(.45+hash(i,seed,176)*.85);
      rockPut(set,x,y-sy*sink,z,s*(.85+hash(i,seed,177)*.3),sy,s*(.85+hash(i,seed,178)*.3),hash(i,seed,179)*TAU,[Math.atan(gz)*.7+(hash(i,seed,180)-.5)*.35,-Math.atan(gx)*.7+(hash(i,seed,181)-.5)*.35],rockTint(x,z,hash(i,seed,182)))}};
  scatter(1500,201,[.45,2.1],big,.12,.16,3);
  scatter(9000,202,[.1,.42],[small,small,chipB,chipC],.2,.1,2);
  scatter(48000,203,[.045,.17],[peb],.6,0,1.8);
  // ore breaks the surface as knuckles of the ore itself
  const om={ironore:'iron_ore',copperore:'copper_ore',coal:'coal',limestone:'limestone',clay:'clay',sand:'sandstone'},os={};
  for(const k in om)os[k]=rockSet([['outcrop_a_0',22,10,true],['outcrop_a_1',200,120,false]],pbrMat('ground/'+om[k],{space:'world',scale:.9}));
  NODES.forEach((o,j)=>{for(let i=0;i<16;i++){const ring=i<8,a=i*TAU/8+hash(i,j,3),d=ring?2.8+hash(i,j,4)*.9:.5+hash(i,j,4)*2.4,s=ring?.45+hash(i,j,5)*.75:.12+hash(i,j,5)*.16,x=o.x+Math.cos(a)*d,z=o.z+Math.sin(a)*d,y=surf(x,z);
      if(typeof FINDS!=='undefined'&&FINDS.some(f=>!f.d&&!f.cave&&Math.hypot(x-f.x,z-f.z)<s+1.3))continue; // a gap in the ring for whatever lies there
      const flat=o.t==='clay'?.3:o.t==='sand'?.45:1,size=o.t==='sand'?.6:1;
      rockPut(os[o.t],x,y+(ring?.02:-.02)-(o.t==='limestone'?s*.32:0)-(1-flat)*s*.3,z,s*size,s*size*flat*(.8+hash(i,j,6)*.5),s*size,a*3,[(hash(i,j,7)-.5)*.6,(hash(i,j,8)-.5)*.6],o.t==='limestone'?new THREE.Color(.5,.38,.27):o.t==='clay'?new THREE.Color(1.15,.85,.7):new THREE.Color(1,1,1))}});
  const chips={};for(const k in om)chips[k]=rockSet([['stone_a_1',26,12,false],['pebble_a_0',60,24,false]],os[k].mat);
  NODES.forEach((o,j)=>{for(let i=0;i<34;i++){const a=hash(i,j,131)*TAU,d=Math.sqrt(hash(i,j,132))*2.9,s=.07+Math.pow(hash(i,j,133),2)*.2,x=o.x+Math.cos(a)*d,z=o.z+Math.sin(a)*d;
      rockPut(chips[o.t],x,surf(x,z),z,s,s*.8,s,a*5,[(hash(i,j,134)-.5),(hash(i,j,135)-.5)],o.t==='limestone'?new THREE.Color(.55,.43,.3):new THREE.Color(.9,.9,.9))}});
  const ledges=['slab_a','boulder_b'].map(n=>{const l=rockSet([[n+'_0',13,7,false],[n+'_1',48,20,false]],stone,2);
    for(const d of l.lods){d.g=d.g.clone();const c=d.g.attributes.color;if(c)for(let i=0;i<c.array.length;i++){const one=c.array instanceof Float32Array?1:c.array instanceof Uint16Array?65535:255;if(c.itemSize<4||i%4<3)c.array[i]=one-(one-c.array[i])*.25}}return l});
  const onLandmark=(x,z)=>ARCHES.some(a=>Math.hypot(x-a.x,z-a.z)<a.R+11)||HOODOOS.some(o=>Math.hypot(x-o[0],z-o[1])<6);
  const seen=new Set();
  for(const m of chunks.values()){const P=m.geometry.attributes.position,N=m.geometry.attributes.normal,S=m.geometry.attributes.sky;
    for(let i=0;i<P.count;i++){const ny=N.getY(i);if(ny>.45||ny<-.25||S.getX(i)<.25||onLandmark(P.getX(i),P.getZ(i)))continue;const x=P.getX(i),y=P.getY(i),z=P.getZ(i),h=k=>hash(Math.round(x*7)+k,Math.round(y*7),Math.round(z*7));
      const hardBed=noise(7.3,(y+(noise(x*.05,z*.05,93)-.5)*2.5)*.62,2.9)>.55,key=Math.round(x*4)+','+Math.round(y*4)+','+Math.round(z*4);if(seen.has(key)||(seen.add(key),h(1)>(hardBed?.34:.11))||!free(x,z,.3)||x<3||z<3||x>NX-3||z>NZ-3)continue;
      const nx=N.getX(i),nz=N.getZ(i),len=Math.hypot(nx,nz)||1,w=.45+Math.pow(h(2),2)*1.1,th=.13+h(3)*.2,dp=.4+h(4)*.3;
      rockPut(ledges[h(8)<.5?0:1],x-nx/len*dp*.55,y-th*.3,z-nz/len*dp*.55,w,th,dp,Math.atan2(nx,nz),[(h(5)-.5)*.2,(h(6)-.5)*.25],rockTint(x,z,h(7)))}}
  for(const s of rockSets)for(const l of s.lods){const m=new THREE.InstancedMesh(l.g,s.mat,Math.max(1,s.items.length));m.count=0;m.frustumCulled=false;m.castShadow=l.shadow;m.receiveShadow=true;m.setColorAt(0,new THREE.Color(1,1,1));l.mesh=m;rockG.add(m)}}
// put every stone that is near enough into the mesh of the right level
let rockLow=false;const lowGfx=()=>typeof gfx!=='undefined'&&gfx.level==='low';
function rockSort(p){rockEye={x:p.x,y:p.y,z:p.z};rockLow=lowGfx();
  for(const s of rockSets){for(const l of s.lods){l.n=0;l.mesh.castShadow=l.shadow&&!rockLow}
    for(let i=0;i<s.items.length;i++){const it=s.items[i];if(it.gone||rockLow&&s.thin<5&&i%s.thin)continue;const d=Math.hypot(it.x-p.x,it.y-p.y,it.z-p.z)-it.r*4;
      for(const l of s.lods)if(d<(rockLow?l.low:l.d)){l.mesh.setMatrixAt(l.n,it.m);l.mesh.setColorAt(l.n,it.c);l.n++;break}}
    for(const l of s.lods){l.mesh.count=l.n;l.mesh.visible=l.n>0;l.mesh.instanceMatrix.needsUpdate=l.mesh.instanceColor.needsUpdate=true}}}
function rockClear(test){let n=0;for(const it of rockAll)if(!it.gone&&test(it)){it.gone=true;n++}if(n)rockEye=null}
// ---- clay pans and sand drifts for the quarry drill. Added once the land and plants stand, so nothing that
// was there before moves; a save remembers where they lay, an older one gets them clear of its buildings.
const LATE=[['clay',74,108],['sand',108,74],['clay',128,140],['sand',62,132]];
function panSpot(sx,sz,clear){for(let i=0;i<900;i++){const r=Math.sqrt(i)*1.1,a=i*2.39996,x=Math.round(sx+Math.cos(a)*r),z=Math.round(sz+Math.sin(a)*r);if(x<8||z<8||x>NX-9||z>NZ-9)continue;
    const y=surf(x,z);let flat=dens(x,y-3,z)>0;for(let k=0;k<8&&flat;k++)flat=Math.abs(surf(x+Math.cos(k*.785)*3.5,z+Math.sin(k*.785)*3.5)-y)<(i<600?.9:1.8);
    if(flat&&Math.hypot(x-SPAWN.x,z-SPAWN.z)>18&&!NODES.some(n=>Math.hypot(x-n.x,z-n.z)<10)&&!POCKETS.some(p=>Math.hypot(x-p.x,z-p.z)<8)&&!(typeof FINDS!=='undefined'&&FINDS.some(f=>!f.d&&!f.cave&&Math.hypot(x-f.x,z-f.z)<8))&&!trees.some(t=>!t.gone&&Math.hypot(x-t.x,z-t.z)<(i<600?6:3))&&clear(x,z))return{x,z}}
  return null}
function outcrops(saved,built=[]){for(let i=NODES.length;i--;)if(NODES[i].late)NODES.splice(i,1);
  const covered=(x,z)=>built.some(b=>{const d=BUILD[b.type];return d&&!d.link&&Math.abs(b.x-x)<d.w/2+3&&Math.abs(b.z-z)<d.d/2+3});
  LATE.forEach(([t,sx,sz],i)=>{if(!ITEMS[t])return;const id=NODES.length,drill=built.find(b=>b.type==='miner'&&b.nd===id&&b.ore===t),s=saved?.[i],
    p=drill?{x:drill.x,z:drill.z}:s?{x:s[0],z:s[1]}:panSpot(sx,sz,(x,z)=>!covered(x,z));
    if(p)NODES.push({id,t,x:p.x,z:p.z,y:surf(p.x,p.z),late:true})});
  for(const n of NODES)if(n.late)for(let z=(n.z-7)>>4;z<=(n.z+7)>>4;z++)for(let x=(n.x-7)>>4;x<=(n.x+7)>>4;x++){const y=Math.floor(n.y)>>4;for(let k=y-1;k<=y+1;k++)if(x>=0&&z>=0&&k>=0&&x<CX&&z<CZ&&k<CY)dirty.add(x+CX*(z+CZ*k))}}
// inside a pan the ground takes the look of a sand flat or cracked mud, ragged at the edge
function panW(x,z,w){for(const n of NODES)if(n.late&&Math.abs(x-n.x)<8&&Math.abs(z-n.z)<8){const q=smooth(5.5,3.2,Math.hypot(x-n.x,z-n.z)+(noise(x*.6,z*.6,97)-.5)*2.4);if(q>0){const k=n.t==='sand'?0:1;return w.map((v,i)=>i===k?Math.max(v,q):v*(1-q))}}return w}
hook('boot',()=>outcrops());hook('world',()=>outcrops());
hook('save',x=>{x.outcrops=NODES.filter(n=>n.late).map(n=>[n.x,n.z])});
hook('load',x=>{const at=()=>JSON.stringify(NODES.filter(n=>n.late).map(n=>[n.x,n.z])),was=at();outcrops(x.outcrops,blds);if(at()===was)return;
  flushChunks(999);worldRocks();for(const b of blds)rockUnder(b)});
hook('boot',worldRocks);hook('world',worldRocks);
hook('late',()=>{const p=camera.position;
  if(landG.children.length&&lowGfx()!==landLow)skirt();
  if(rockSets.length&&(!rockEye||lowGfx()!==rockLow||Math.hypot(p.x-rockEye.x,p.y-rockEye.y,p.z-rockEye.z)>2.5))rockSort(p)});
hook('dig',(x,y,z,r)=>rockClear(it=>Math.hypot(it.x-x,it.y-y,it.z-z)<r+it.r*.8));
function rockUnder(b){const d=BUILD[b.type];if(d.link||b.type==='bpole'||b.type==='ppole')return;const r=b.type==='hub'?7:Math.max(d.w,d.d)/2+.3;rockClear(it=>Math.abs(it.x-b.x)<r+it.r&&Math.abs(it.z-b.z)<r+it.r&&Math.abs(it.y-b.y)<d.h+1)}
hook('build',rockUnder);
// after a load: nothing is left hanging over a hole that was dug before
hook('load',()=>rockClear(it=>dens(it.x,it.y-.25,it.z)<-.3));
