// All machines are built from merged primitives with vertex colours.
const COL={red:'#d9502f',teal:'#1f6b6d',cream:'#e9e3d2',steel:'#7b868c',dark:'#2b3033',mid:'#50595e',yel:'#e8b928',blk:'#17191b',conc:'#a9a69b',cop:'#c4743c'};
// Chamfered box: 6 faces, 12 edge strips and 8 corners, flat shaded so every edge catches the light.
function chamferGeo(w,h,d,b){const H=[w/2,h/2,d/2],P=[];
  const v=(s,axis)=>[0,1,2].map(i=>s[i]*(i===axis?H[i]:H[i]-b));
  const poly=q=>{const A=new THREE.Vector3(...q[0]),n=new THREE.Vector3(...q[1]).sub(A).cross(new THREE.Vector3(...q[2]).sub(A)),c=[0,0,0];for(const p of q)for(let i=0;i<3;i++)c[i]+=p[i]/q.length;if(n.dot(new THREE.Vector3(...c))<0)q.reverse();for(let i=1;i<q.length-1;i++)P.push(...q[0],...q[i],...q[i+1])};
  for(let a=0;a<3;a++){const u=(a+1)%3,w2=(a+2)%3,at=(sa,su,sw)=>{const s=[0,0,0];s[a]=sa;s[u]=su;s[w2]=sw;return s};
    for(const sa of[-1,1])poly([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>v(at(sa,i,j),a)));
    for(const su of[-1,1])for(const sw of[-1,1]){const s0=at(-1,su,sw),s1=at(1,su,sw);poly([v(s0,u),v(s1,u),v(s1,w2),v(s0,w2)])}}
  for(const x of[-1,1])for(const y of[-1,1])for(const z of[-1,1])poly([v([x,y,z],0),v([x,y,z],1),v([x,y,z],2)]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.computeVertexNormals();return g}
const hash3=(x,y,z)=>{const s=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;return s-Math.floor(s)};
// faces: 0:+x 1:+z 2:-x 3:-z. turn() gives the yaw that makes local +z point out of that face.
const turn=f=>[Math.PI/2,0,-Math.PI/2,Math.PI][f];
class MB{
  constructor(){this.p=[];this.n=[];this.c=[];this.sm=[]}
  add(g,x,y,z,c,rx=0,ry=0,rz=0){const G=g.index?g.toNonIndexed():g,m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z);G.applyMatrix4(m);
    const col=new THREE.Color(c),P=G.attributes.position.array,N=G.attributes.normal.array;G.computeBoundingBox();const e=G.boundingBox,small=Math.max(e.max.x-e.min.x,e.max.y-e.min.y,e.max.z-e.min.z)<.55;for(let i=0;i<P.length/9;i++)this.sm.push(small);for(let i=0;i<P.length;i++){this.p.push(P[i]);this.n.push(N[i])}for(let i=0;i<P.length/3;i++)this.c.push(col.r,col.g,col.b);return this}
  box(w,h,d,x,y,z,c,rx,ry,rz){const t=Math.min(w,h,d);return this.add(t>=.2?chamferGeo(w,h,d,Math.min(.09,t*.2)):new THREE.BoxGeometry(w,h,d),x,y,z,c,rx,ry,rz)}
  cyl(r,h,x,y,z,c,o={}){return this.add(new THREE.CylinderGeometry(o.t??r,r,h,o.s??18,1,!!o.open),x,y,z,c,o.rx,o.ry,o.rz)}
  sph(r,x,y,z,c,o={}){return this.add(new THREE.SphereGeometry(r,o.s??14,o.h??(o.half?8:8),0,Math.PI*2,0,o.half?Math.PI/2:Math.PI),x,y,z,c)}
  tor(r,t,x,y,z,c,rx=0,ry=0,rz=0){return this.add(new THREE.TorusGeometry(r,t,r<.4?4:5,r<.4?12:16),x,y,z,c,rx,ry,rz)}
  ico(r,x,y,z,c,d=0){return this.add(new THREE.IcosahedronGeometry(r,d),x,y,z,c)}
  // beam between two points
  bar(a,b,t,c){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),g=new THREE.BoxGeometry(t,A.distanceTo(B),t);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),B.clone().sub(A).normalize()));const m=A.add(B).multiplyScalar(.5);return this.add(g,m.x,m.y,m.z,c)}
  // round strut between two points
  rod(a,b,r,c,s=10){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),g=new THREE.CylinderGeometry(r,r,A.distanceTo(B),s);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),B.clone().sub(A).normalize()));const m=A.add(B).multiplyScalar(.5);return this.add(g,m.x,m.y,m.z,c)}
  // bent hose through points, with a metal collar at each end
  hose(pts,r,c=COL.blk){const V=pts.map(p=>new THREE.Vector3(...p)),cv=new THREE.CatmullRomCurve3(V);this.add(new THREE.TubeGeometry(cv,pts.length*5,r,7),0,0,0,c);
    for(const t of[0,1]){const p=cv.getPoint(t),d=cv.getTangent(t);this.rod([p.x-d.x*.09,p.y-d.y*.09,p.z-d.z*.09],[p.x+d.x*.09,p.y+d.y*.09,p.z+d.z*.09],r*1.45,COL.steel,8)}return this}
  // place a little assembly built around local +z onto a face at (x,y,z)
  on(x,y,z,f,fn){const k=mb();fn(k);const ry=turn(f),m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z),v=new THREE.Vector3(),nm=new THREE.Matrix3().setFromMatrix4(m);
    for(let i=0;i<k.p.length;i+=3){v.set(k.p[i],k.p[i+1],k.p[i+2]).applyMatrix4(m);this.p.push(v.x,v.y,v.z);v.set(k.n[i],k.n[i+1],k.n[i+2]).applyMatrix3(nm);this.n.push(v.x,v.y,v.z)}for(const e of k.c)this.c.push(e);for(const e of k.sm)this.sm.push(e);return this}
  // raised service panel with a bolt in each corner
  panel(w,h,x,y,z,f,c){return this.on(x,y,z,f,k=>{k.box(w,h,.07,0,0,0,c);for(const a of[-1,1])for(const b of[-1,1])k.cyl(.04,.05,a*(w/2-.1),b*(h/2-.1),.05,COL.steel,{rx:Math.PI/2,s:6})})}
  vent(w,h,x,y,z,f,n=4){return this.on(x,y,z,f,k=>{k.box(w+.1,h+.1,.05,0,0,0,COL.mid).box(w,h,.05,0,0,.02,COL.blk);for(let i=0;i<n;i++)k.box(w,h/n*.45,.06,0,-h/2+h*(i+.5)/n,.05,COL.steel,.5)})}
  gauge(r,x,y,z,f,turnTo=.7){return this.on(x,y,z,f,k=>{k.cyl(r*1.25,.09,0,0,0,COL.dark,{rx:Math.PI/2,s:14}).cyl(r,.06,0,0,.05,'#f6f1e4',{rx:Math.PI/2,s:14}).tor(r*1.12,r*.13,0,0,.06,COL.cop).box(r*.13,r*.85,.02,-Math.sin(turnTo)*r*.34,Math.cos(turnTo)*r*.34,.09,COL.red,0,0,turnTo).cyl(r*.14,.05,0,0,.09,COL.blk,{rx:Math.PI/2,s:8})})}
  // warning band: slanted black stripes on yellow, facing face f
  stripes(w,h,x,y,z,f){return this.on(x,y,z,f,k=>{k.box(w,h,.05,0,0,0,COL.yel);const n=Math.max(2,Math.round(w/(h*1.5))),s=w/n;for(let i=0;i<n;i++){const x0=-w/2+s*i,g=new THREE.BufferGeometry(),a=[x0,-h/2,.03],b=[x0+s*.5,-h/2,.03],c=[x0+s,h/2,.03],d=[x0+s*.5,h/2,.03];g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));g.computeVertexNormals();k.add(g,0,0,0,COL.blk)}})}
  hazard(w,x,y,z,d=.06){return this.stripes(w,.22,x,y,z,z<0?3:1)}
  ladder(x,y0,y1,z,f){return this.on(x,0,z,f,k=>{for(const a of[-.22,.22])k.box(.06,y1-y0,.06,a,(y0+y1)/2,.1,COL.yel);for(let y=y0+.2;y<y1;y+=.32)k.box(.44,.045,.05,0,y,.1,COL.steel)})}
  // handrail along a polyline at deck height y
  rail(pts,y,h=.75,c=COL.yel){for(let i=0;i<pts.length;i++){const[x,z]=pts[i];this.box(.08,h,.08,x,y+h/2,z,c);if(i){const[a,b]=pts[i-1];this.bar([a,y+h,b],[x,y+h,z],.08,c).bar([a,y+h*.55,b],[x,y+h*.55,z],.045,c)}}return this}
  // irregular oil stain lying on a flat surface
  stain(x,y,z,r,seed=1){const P=[],n=11;for(let i=0;i<n;i++){const at=j=>{const q=r*(.55+hash3(seed,j%n,3)*.75),t=j/n*Math.PI*2;return[Math.cos(t)*q,0,Math.sin(t)*q]};P.push(0,0,0,...at(i+1),...at(i))}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.computeVertexNormals();this.add(g,x,y+.008*(1+hash3(seed,x,z)),z,'#3b3330');return this.ico(r*.16,x+r*1.1,y-.02,z+r*.4,'#2e2724')}
  // glass that lights up at night, in a frame on face f
  win(w,h,x,y,z,f){(this.w??=mb()).on(x,y,z,f,k=>k.box(w,h,.05,0,0,.04,'#ffffff'));return this.on(x,y,z,f,k=>{k.box(w+.14,h+.14,.06,0,0,0,COL.dark).box(.05,h,.04,0,0,.08,COL.dark).box(w+.24,.07,.14,0,h/2+.11,.05,COL.cream)})}
  // thick corner-footed slab every machine stands on; reaches down into slopes
  plinth(w,d){this.box(w,2.4,d,0,-1.08,0,COL.conc).box(w+.14,.16,d+.14,0,.07,0,'#8d8a80');for(const a of[-1,1])for(const b of[-1,1])this.box(.5,.06,.5,a*(w/2-.3),.16,b*(d/2-.3),COL.mid).cyl(.09,.1,a*(w/2-.3),.2,b*(d/2-.3),COL.steel,{s:6});return this}
  port(p,small){if(small&&p.k[0]!=='f'){const c=p.k==='i'?COL.yel:'#5fb98a';return this.on(p.x,p.y,p.z,p.dir,k=>{k.box(1.12,.12,.34,0,-.08,-.17,COL.mid).box(1.14,.09,.06,0,-.02,.02,c).box(.1,.5,.2,-.55,.18,-.12,c).box(.1,.5,.2,.55,.18,-.12,c);k.add(new THREE.ConeGeometry(.15,.26,3),0,.02,-.13,c,(p.k==='i'?-1:1)*Math.PI/2,0,0)})}
    const vx=[1,0,-1,0][p.dir],vz=[0,1,0,-1][p.dir],x=p.x-vx*.22,z=p.z-vz*.22,rot=vx?{rz:Math.PI/2}:{rx:Math.PI/2};
    if(p.k[0]==='f'){const c=p.k==='fi'?COL.yel:p.k==='fo'?'#5fb98a':'#6fb6d9';this.cyl(.4,.5,x,p.y,z,COL.steel,rot).cyl(.54,.13,x+vx*.17,p.y,z+vz*.17,c,rot).cyl(.3,.06,x+vx*.25,p.y,z+vz*.25,COL.blk,rot).box(vx?.34:.5,Math.max(.1,p.y-.55),vx?.5:.34,x-vx*.08,(p.y-.35)/2,z-vz*.08,COL.dark);
      for(let i=0;i<6;i++){const a=i*Math.PI/3+.52,u=Math.cos(a)*.47,v=Math.sin(a)*.47;this.cyl(.045,.07,x+vx*.25+(vx?0:u),p.y+v,z+vz*.25+(vz?0:u),COL.dark,{...rot,s:6})}}
    else{const c=p.k==='i'?COL.yel:'#5fb98a';this.on(p.x,p.y,p.z,p.dir,k=>{k.box(1.62,.17,.5,0,.8,-.24,COL.mid).box(.17,.98,.5,-.72,.3,-.24,COL.mid).box(.17,.98,.5,.72,.3,-.24,COL.mid).box(1.66,.1,.07,0,.84,.01,c).box(.09,.9,.07,-.76,.34,.01,c).box(.09,.9,.07,.76,.34,.01,c).box(1.26,.66,.08,0,.38,-.46,COL.blk).box(1.3,.16,.5,0,-.08,-.22,COL.dark).box(1.2,Math.max(.2,p.y-.1),.34,0,-(p.y-.1)/2-.12,-.24,COL.mid);
        for(let i=0;i<5;i++)k.box(.2,.2,.04,-.5+i*.25,.63,-.4,COL.mid);
        // arrow on the hood: points in for an input, out for an output
        const s=p.k==='i'?-1:1;k.add(new THREE.ConeGeometry(.2,.32,3),0,.93,-.22,COL.blk,s*Math.PI/2,0,0)})}return this}
  geo(worn){const g=new THREE.BufferGeometry(),P=[],N=[],C=[];let core=0;
    // big parts first: drawing only the first `core` vertices gives the far-away version
    for(const small of[false,true]){for(let t=0;t<this.p.length/9;t++)if(!!this.sm[t]===small)for(let i=t*9;i<t*9+9;i++){P.push(this.p[i]);N.push(this.n[i]);C.push(this.c[i])}if(!small)core=P.length/3}
    // weathering: grime low down, a little unevenness in the paint
    if(worn)for(let i=0;i<P.length;i+=3){const k=lerp(.72,1,smooth(0,1.5,P[i+1]))*(.94+hash3(Math.round(P[i]*3),Math.round(P[i+1]*3),Math.round(P[i+2]*3))*.1);C[i]*=k;C[i+1]*=k*.99;C[i+2]*=k*.97}
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.userData.core=core;return g}
}
// the same buffers, drawn without the small parts
function farGeo(g){const f=new THREE.BufferGeometry();for(const k in g.attributes)f.setAttribute(k,g.attributes[k]);f.setDrawRange(0,g.userData.core);f.computeBoundingSphere();return f}
const mb=()=>new MB(), TAU=Math.PI*2;
const legs=(m,w,h,t,c,top=w)=>{for(const a of[-1,1])for(const b of[-1,1])m.bar([a*w,0,b*w],[a*top,h,b*top],t,c);return m};
const lattice=(m,w0,w1,h,n,t,c)=>{const at=y=>lerp(w0,w1,y/h);for(let i=0;i<n;i++){const a=h*i/n,b=h*(i+1)/n,A=at(a),B=at(b);for(const[s,q]of[[1,0],[0,1],[-1,0],[0,-1]]){const f=(k,W,y)=>s?[s*W,y,k*W]:[k*W,y,q*W];m.bar(f(-1,A,a),f(1,B,b),t,c).bar(f(1,A,a),f(-1,B,b),t,c).bar(f(-1,B,b),f(1,B,b),t,c)}}return m};
// splitter and merger: a low roller deck under a small gantry, with arrows showing which way things go
function junction(c,kind){const m=mb().box(1.6,.5,1.6,0,.27,0,COL.dark).box(1.5,.36,1.5,0,.68,0,c).box(1.62,.1,1.62,0,.9,0,COL.mid);
  for(const x of[-.5,-.17,.17,.5])m.cyl(.11,1.3,x,.94,0,COL.steel,{rx:Math.PI/2,s:8});
  for(const a of[-.72,.72])for(const b of[-.72,.72])m.box(.14,.6,.14,a,1.25,b,COL.steel);
  m.box(1.66,.16,1.66,0,1.6,0,c).box(1.3,.08,1.3,0,1.71,0,COL.cream);
  const arrow=(x,z,yaw)=>m.on(x,1.76,z,1,k=>k.add(new THREE.ConeGeometry(.2,.4,3),0,0,0,COL.blk,0,-yaw,-Math.PI/2));
  if(kind==='split'){arrow(.36,0,0);arrow(0,.36,Math.PI/2);arrow(0,-.36,-Math.PI/2)}else{arrow(.32,0,0);arrow(-.05,.38,-Math.PI/2);arrow(-.05,-.38,Math.PI/2)}
  for(const s of[-1,1])m.stripes(1.4,.16,0,.62,s*.77,s>0?1:3);return m.cyl(.14,.14,0,1.8,0,COL.dark,{s:10})}
// Base camp: a hut and a counter at first, then one new thing for every milestone reached (lv = game.mile).
// Collision stays the slab, the hut and the counter, so extras sit on roofs, along the back and at the corners.
function campModel(lv){const m=mb(),parts=[],lit=()=>m.w??=mb();
  m.box(8,2.4,6,0,-1.04,0,COL.conc).box(8.12,.14,6.12,0,.18,0,COL.mid);for(let i=0;i<8;i++)m.box(.94,.05,5.7,-3.5+i,.25,0,i%2?'#a4784f':'#946b46');
  m.stripes(8,.2,0,.14,3.08,1).stripes(8,.2,0,.14,-3.08,3);
  // the hut
  m.box(4.4,2.7,3.6,-1.6,1.6,-1,COL.cream);for(const x of[-3.76,.56])for(const z of[-2.76,.76])m.box(.2,2.75,.2,x,1.62,z,COL.teal);
  for(let i=0;i<9;i++)m.box(.05,2.6,.03,-3.4+i*.45,1.6,-2.81,'#d3ccba');
  m.box(4.9,.24,4.1,-1.6,3.05,-1,COL.red).box(4.96,.08,4.16,-1.6,2.9,-1,COL.dark);
  m.box(1,1.9,.1,-2.6,1.2,.83,COL.teal).box(.08,.3,.06,-2.25,1.2,.9,COL.yel).box(1.3,.1,.6,-2.6,2.3,1.05,COL.red,.3);
  m.win(1.3,.8,-.7,1.8,.81,1).win(.9,.7,-3.81,1.8,-1,2).win(.9,.7,.61,1.8,-1.9,0);
  m.box(.3,.2,.14,-1.9,2.4,.86,COL.dark);lit().box(.22,.12,.06,-1.9,2.37,.95,'#ffffff');
  // counter where parts are delivered, with its screen
  m.box(2,1,.9,2.4,.75,-1.6,COL.teal).box(2.1,.1,1,2.4,1.3,-1.6,COL.cream).stripes(2,.18,2.4,.55,-1.14,1).box(1.8,.8,.08,2.4,1.75,-1.9,COL.dark).box(1.6,.6,.04,2.4,1.75,-1.85,'#8fe0c0').box(.1,.45,.08,2.4,1.45,-1.96,COL.dark);
  for(let i=0;i<4;i++)m.box(.22+i%2*.2,.05,.03,1.85+i*.34,1.72+i%3*.09,-1.82,'#1f6b6d');
  // posts, barrels, bench and a signpost
  for(const x of[-3.85,3.85])for(const z of[2.85]){m.box(.14,1,.14,x,.75,z,COL.yel).box(.18,.1,.18,x,1.3,z,COL.dark)}
  for(const[x,z,c]of[[3.3,1.9,COL.red],[2.55,2.35,COL.teal]])m.cyl(.34,.85,x,.7,z,c,{s:12}).cyl(.36,.07,x,.5,z,COL.dark,{s:12}).cyl(.36,.07,x,.95,z,COL.dark,{s:12}).cyl(.09,.05,x+.12,1.15,z,COL.steel,{s:6});
  m.box(1.2,.09,.4,-.5,.72,1.15,'#a4784f').box(.09,.46,.36,-1,.48,1.15,COL.dark).box(.09,.46,.36,0,.48,1.15,COL.dark).stain(2.9,.28,1.5,.3,101);
  if(lv>=1){for(const[x,y,z,k]of[[.95,.6,-2.55,.65],[1.62,.55,-2.6,.55],[1.2,1.2,-2.57,.5]])m.box(k,k,k,x,y,z,'#b98550').box(k+.03,.08,k+.03,x,y,z,'#8a5a34');
    m.box(.1,1.6,.1,.75,1.05,.3,COL.mid).box(.06,.06,1.2,.73,1.7,.3,COL.dark);for(const[z,c]of[[-.1,COL.red],[.3,COL.steel],[.7,COL.yel]])m.box(.05,.6,.07,.69,1.4,z,c).box(.07,.14,.22,.69,1.1,z,COL.steel)}
  if(lv>=2){for(const x of[1.25,3.6])m.box(.1,2.6,.1,x,1.55,-1.05,COL.dark).box(.1,2.95,.1,x,1.72,-2.25,COL.dark);for(let i=0;i<6;i++)m.box(.43,.07,1.75,1.34+i*.43,3.02,-1.62,i%2?COL.cream:COL.red,.21)}
  if(lv>=3){for(const x of[2.75,3.75])for(const z of[-2.85,-2.35])m.box(.12,3.7,.12,x,2.1,z,COL.mid);m.bar([2.75,.3,-2.35],[3.75,2.4,-2.35],.07,COL.mid).bar([3.75,.3,-2.35],[2.75,2.4,-2.35],.07,COL.mid).cyl(.72,1.3,3.25,4.55,-2.55,COL.teal,{s:14}).cyl(.76,.1,3.25,4.2,-2.55,COL.steel,{s:14}).cyl(.76,.1,3.25,4.9,-2.55,COL.steel,{s:14}).cyl(.82,.4,3.25,5.4,-2.55,COL.cream,{t:.1,s:14}).hose([[2.7,4.0,-2.3],[1.9,3.4,-2.6],[.7,2.6,-2.7]],.07)}
  if(lv>=4){m.cyl(.07,3.4,.15,4.8,-2.4,COL.steel,{s:8}).bar([.15,4.6,-2.4],[-.5,3.2,-2],.03,COL.dark).bar([.15,4.6,-2.4],[.55,3.2,-1.6],.03,COL.dark).cyl(.5,.16,.15,5.3,-2.2,COL.cream,{rx:1.2,t:.15,s:14}).rod([.15,5.3,-2.1],[.15,5.55,-1.75],.025,COL.dark,6);
    const f=mb().box(1.15,.68,.04,.6,0,0,'#ff6a3d').box(.3,.3,.06,.42,0,0,COL.cream,0,0,Math.PI/4);parts.push({geo:f,pos:[.18,6.15,-2.4],tick(o,t){o.rotation.y=Math.sin(t*2.1)*.35+.3}});m.cyl(.04,1,.15,6.1,-2.4,COL.steel,{s:6})}
  if(lv>=5){for(const x of[-.55,.3])m.box(.75,.06,1.3,x,3.5,-.15,'#1c2f4a',.38).box(.8,.04,.05,x,3.52,-.15,COL.steel,.38).box(.08,.3,.08,x,3.3,-.55,COL.dark)}
  if(lv>=6){m.box(2.5,1.5,2.4,-2.4,3.9,-1.5,COL.teal).box(2.85,.18,2.75,-2.4,4.72,-1.5,COL.cream).win(.7,.6,-2.95,4.0,-.28,1).win(.7,.6,-1.9,4.0,-.28,1).win(.9,.6,-3.67,4.0,-1.5,2).win(.9,.6,-1.13,4.0,-1.5,0).win(1.2,.5,-2.4,4.05,-2.72,3).rail([[.7,.9],[-3.95,.9],[-3.95,-.2]],3.17,.6).ladder(-3.3,.3,3.6,.83,1)}
  if(lv>=7){for(const x of[-3.85,3.85])m.box(.1,2.2,.1,x,2.3,2.85,COL.dark);for(let i=0;i<=16;i++){const x=-3.85+i*7.7/16,y=3.35-Math.sin(i/16*Math.PI)*.45;if(i){const a=-3.85+(i-1)*7.7/16;m.bar([a,3.35-Math.sin((i-1)/16*Math.PI)*.45,2.85],[x,y,2.85],.025,COL.blk)}if(i%2){m.cyl(.04,.08,x,y-.06,2.85,COL.dark,{s:6});lit().ico(.09,x,y-.17,2.85,'#ffffff')}}}
  if(lv>=8){m.cyl(.2,3.4,3.75,1.9,-.3,COL.yel,{s:10}).cyl(.3,.2,3.75,.35,-.3,COL.dark,{s:10}).box(.2,.24,2.4,3.75,3.7,-1.1,COL.yel).bar([3.75,2.7,-.3],[3.75,3.6,-1.5],.1,COL.dark).box(.4,.4,.45,3.75,3.7,.2,COL.dark).rod([3.75,3.6,-2.0],[3.75,2.75,-2.0],.015,COL.blk,6).tor(.11,.03,3.75,2.62,-2.0,COL.steel,0,Math.PI/2)}
  if(lv>=9){m.rail([[-3.7,-.4],[-1.1,-.4],[-1.1,-2.6],[-3.7,-2.6],[-3.7,-.4]],4.82,.6);for(const x of[-3.6,-1.2]){m.box(.36,.26,.24,x,5.55,-.45,COL.dark).box(.07,.5,.07,x,5.25,-.45,COL.dark);lit().box(.28,.18,.06,x,5.55,-.3,'#ffffff')}
    const c=mb().cyl(.16,.2,0,0,0,COL.red,{s:10}).box(.5,.09,.09,0,0,0,COL.yel);parts.push({geo:c,pos:[-2.4,5.0,-1.5],tick(o,t){o.rotation.y=t*4}})}
  if(lv>=10){m.cyl(.11,7.6,-3.75,4,-2.85,COL.cream,{t:.07,s:10}).box(.3,.3,.55,-3.75,7.85,-2.72,COL.red);const f=mb().cyl(.14,.24,0,0,0,COL.dark,{rx:Math.PI/2,s:10});for(let i=0;i<3;i++){const a=i*TAU/3;f.box(.2,1.5,.05,-Math.sin(a)*.78,Math.cos(a)*.78,0,COL.cream,0,0,a)}
    parts.push({geo:f,pos:[-3.75,7.85,-2.36],tick(o,t){o.rotation.z=t*2.4}})}
  if(lv>=11){m.cyl(.34,.3,1.0,.42,2.4,COL.dark,{s:10}).cyl(.17,1.5,1.0,1.35,2.4,COL.cream,{s:12}).cyl(.18,.14,1.0,1.1,2.4,COL.red,{s:12}).cyl(.18,.14,1.0,1.65,2.4,COL.teal,{s:12}).cyl(.17,.45,1.0,2.32,2.4,COL.yel,{t:.02,s:12});for(let i=0;i<3;i++){const a=i*TAU/3;m.box(.05,.45,.26,1+Math.sin(a)*.24,.8,2.4+Math.cos(a)*.24,COL.red,0,a)}
    for(let i=0;i<9;i++)m.on(-3.2+i*.8,3.1,1.06,1,k=>k.add(new THREE.ConeGeometry(.16,.34,3),0,-.2,0,['#ff6a3d',COL.yel,'#2f9a9c'][i%3],Math.PI))}
  return{geo:m,parts,lv}}
const MODELS={
  miner(d){const m=mb().plinth(4,4).stain(.6,.15,1.2,.6,3).stain(-.9,.15,-.9,.5,11);
    for(const a of[-1,1])for(const b of[-1,1])m.rod([a*.85,3,b*.85],[a*1.62,.35,b*1.62],.17,COL.steel).rod([a*.85,3,b*.85],[a*1.2,1.9,b*1.2],.24,COL.dark).cyl(.4,.2,a*1.62,.27,b*1.62,COL.yel,{s:10}).cyl(.24,.45,a*1.62,.55,b*1.62,COL.dark,{s:10});
    m.cyl(1.35,1.3,0,3.4,0,COL.red,{s:8}).cyl(1.46,.2,0,2.75,0,COL.dark,{s:8}).cyl(1.46,.2,0,4.07,0,COL.cream,{s:8}).cyl(1.34,.6,0,4.45,0,COL.teal,{t:.7,s:8}).cyl(.6,.22,0,4.84,0,COL.dark,{s:8}).cyl(.75,.3,0,2.55,0,COL.mid,{s:12});
    for(const a of[-.55,.55])m.cyl(.16,1,a,5.05,-.55,COL.dark,{s:10}).cyl(.23,.14,a,5.55,-.55,COL.yel,{s:10});
    m.win(.8,.45,0,3.5,1.25,1).win(.8,.45,-1.25,3.5,0,2).stripes(1,.24,0,3.0,1.26,1).stripes(1,.24,0,3.0,-1.26,3).stripes(1,.24,1.26,3.0,0,0).vent(.7,.5,0,3.5,-1.25,3).gauge(.2,.9,3.5,.93,1,.4).panel(.7,.6,1.26,3.55,-.1,0,COL.cream);
    // drill collar, spoil heap and the trough that carries ore to the output
    m.tor(.75,.14,0,.28,0,COL.dark,Math.PI/2);for(let i=0;i<11;i++){const a=i*2.4,r=.55+hash3(i,1,2)*.55;m.ico(.14+hash3(i,3,4)*.17,Math.cos(a)*r-.15,.22,Math.sin(a)*r,i%3?'#8d6a55':'#a4785a')}
    m.bar([.35,1.35,0],[1.75,.98,0],.1,COL.dark).box(1.5,.1,.8,1.1,1.02,0,COL.steel,0,0,-.22).box(1.5,.28,.08,1.1,1.14,.42,COL.yel,0,0,-.22).box(1.5,.28,.08,1.1,1.14,-.42,COL.yel,0,0,-.22);
    m.box(.85,.75,.7,-1.15,.55,1.1,COL.teal).vent(.5,.35,-1.15,.6,1.46,1,3).gauge(.13,-.7,.65,1.1,0).hose([[-1.15,.9,1.1],[-1.4,2.2,1.0],[-.8,2.8,.7]],.1).hose([[-.85,.4,.9],[-.5,.3,.5],[-.4,.9,.2]],.09,COL.cop);
    m.hose([[.9,2.9,-.8],[1.6,2.1,-1.2],[1.1,1.3,-1.1],[.3,1.7,-.3]],.09).ladder(0,.2,2.8,-1.25,3);
    m.cyl(.07,.7,1.02,4.35,1.02,COL.steel,{s:8}).cyl(.2,.1,1.02,4.68,1.02,COL.dark,{s:10});
    // work lamps slung under the pod
    for(const a of[-1,1]){m.box(.34,.18,.24,a*.7,2.55,.95,COL.dark);(m.w??=mb()).box(.26,.1,.06,a*.7,2.52,1.08,'#ffffff')}
    const s=mb().cyl(.22,2.6,0,1.1,0,COL.steel,{s:10}).cyl(.03,.6,0,-.45,0,COL.dark,{t:.45,s:10}).cyl(.34,.2,0,2.1,0,COL.yel,{s:10});for(let i=0;i<13;i++)s.box(1.7-i*.04,.13,.42,0,-.1+i*.17,0,i%2?COL.cream:COL.yel,0,i*.62,.24);
    return{geo:m,light:[1.02,4.75,1.02],smoke:[.55,5.7,-.55],parts:[{geo:s,pos:[0,.7,0],tick(o,t,on,dt){if(on){o.rotation.y+=dt*7;o.position.y=.55+Math.abs(Math.sin(t*TAU))*.28}}}]}},
  pump(d){const m=mb().box(4,2.4,4,0,-1.08,0,COL.conc).box(4.06,.18,4.06,0,.1,0,COL.mid).stripes(4,.2,0,.1,2.05,1).stripes(4,.2,0,.1,-2.05,3).stain(-1.5,.19,.5,.6,4).stain(-1.2,.19,-.7,.35,8);
    for(const a of[-1.7,1.7])for(const b of[-1.7,1.7])m.cyl(.22,3,a,-1.3,b,COL.steel);
    // samson post
    for(const s of[-1,1])m.bar([-.75,.2,s*.85],[-.08,3.25,s*.3],.22,COL.red).bar([.75,.2,s*.85],[.08,3.25,s*.3],.22,COL.red).bar([-.48,1.45,s*.63],[.48,1.45,s*.63],.11,COL.cream).bar([-.48,1.45,s*.63],[.3,2.3,s*.46],.08,COL.cream).box(.5,.14,.4,-.75,.24,s*.85,COL.dark).box(.5,.14,.4,.75,.24,s*.85,COL.dark);
    m.box(.55,.22,.9,0,3.28,0,COL.dark).cyl(.14,1,0,3.4,0,COL.steel,{rx:Math.PI/2,s:10}).ladder(0,.2,3.1,.72,1);
    // wellhead: flanged tree with a valve wheel and a gauge
    m.cyl(.34,1.1,-1.75,.7,0,COL.steel,{s:12}).cyl(.48,.14,-1.75,.3,0,COL.dark,{s:12}).cyl(.46,.14,-1.75,1.22,0,COL.yel,{s:12}).cyl(.19,.35,-1.75,1.45,0,COL.dark,{s:10}).cyl(.11,.55,-1.75,1.05,.4,COL.steel,{rx:Math.PI/2,s:8}).tor(.2,.04,-1.75,1.05,.72,COL.red).box(.04,.4,.03,-1.75,1.05,.72,COL.red).box(.4,.04,.03,-1.75,1.05,.72,COL.red).gauge(.2,-1.45,1.5,-.35,1,-.4).hose([[-1.75,.9,-.3],[-1.1,.55,-1.2],[.4,.45,-1.45],[1.4,1.2,-.6],[1.75,1.2,0]],.12,COL.steel);
    // motor, gearbox and belt guard
    m.box(1.15,.95,1,1.05,.7,0,COL.teal).panel(.8,.55,1.05,.7,.51,1,COL.cream).cyl(.42,.35,1.1,1.65,0,COL.dark,{rx:Math.PI/2,s:12}).box(.6,.5,.45,1.1,1.25,0,COL.teal).box(.75,.65,.8,1.35,.6,1.25,COL.cream).vent(.55,.35,1.35,.6,1.66,1,3).cyl(.24,.2,1.35,1.05,1.25,COL.dark,{rz:Math.PI/2}).rod([1.35,1.1,1.25],[1.1,1.65,.3],.05,COL.blk,6).gauge(.14,.45,.85,.45,2).win(.36,.26,1.64,.82,0,0);
    const beam=mb().box(3.4,.38,.36,0,.2,0,COL.red).box(3.0,.09,.5,0,.43,0,COL.cream).box(.5,.55,.6,1.55,.15,0,COL.dark).cyl(.22,.7,0,.05,0,COL.dark,{rx:Math.PI/2,s:10});
    // horsehead: a curved face the bridle hangs from
    {const sh=new THREE.Shape(),N=8;sh.moveTo(-1.35,.42);for(let i=0;i<=N;i++){const t=.34-i/N*.82;sh.lineTo(-Math.cos(t)*1.98,Math.sin(t)*1.98+.05)}sh.lineTo(-1.35,-.05);const g=new THREE.ExtrudeGeometry(sh,{depth:.46,bevelEnabled:false});beam.add(g,0,0,-.23,COL.yel);
      for(let i=1;i<N;i+=2){const t=.34-i/N*.82;beam.box(.06,.16,.48,-Math.cos(t)*1.98,Math.sin(t)*1.98+.05,0,COL.blk,0,0,-t)}}
    const rod=mb().cyl(.05,3.2,0,0,0,COL.steel,{s:8}).box(.16,.14,.5,0,1.55,0,COL.dark);
    const crank=mb().cyl(.16,1.75,0,0,0,COL.steel,{rx:Math.PI/2,s:8});for(const z of[-.72,.72]){crank.box(.85,.26,.16,.28,0,z,COL.dark).box(.55,.9,.22,-.42,0,z,COL.yel).box(.57,.16,.24,-.42,.2,z,COL.blk).box(.57,.16,.24,-.42,-.2,z,COL.blk).cyl(.11,.3,.55,0,z,COL.cream,{rx:Math.PI/2,s:8})}
    const pit=mb();for(const z of[-.86,.86])pit.box(.14,1,.12,0,0,z,COL.cream);pit.box(.1,.04,1.8,0,.5,0,COL.steel);
    const ang=B=>Math.sin(B.ph||0)*.22;
    return{geo:m,light:[.55,1.65,1.55],parts:[{geo:beam,pos:[0,3.4,0],tick(o,t,on,dt,B){if(on)B.ph=(B.ph||0)+dt*TAU/3;o.rotation.z=ang(B)}},{geo:rod,pos:[-1.75,1.9,0],tick(o,t,on,dt,B){o.position.y=1.75-Math.sin(ang(B))*1.9}},{geo:crank,pos:[1.1,1.65,0],tick(o,t,on,dt,B){o.rotation.z=B.ph||0}},
      {geo:pit,pos:[1.3,2.5,0],tick(o,t,on,dt,B){const a=ang(B),p=B.ph||0,ax=1.1+Math.cos(p)*.55,ay=1.65+Math.sin(p)*.55,bx=Math.cos(a)*1.45-Math.sin(a)*.1,by=3.4+Math.sin(a)*1.45+Math.cos(a)*.1;o.position.set((ax+bx)/2,(ay+by)/2,0);o.scale.y=Math.hypot(bx-ax,by-ay);o.rotation.z=Math.atan2(ax-bx,by-ay)}}]}},
  rig(d){const m=mb();legs(m,2.2,12,.28,COL.red,.7);lattice(m,2.2,.7,12,5,.09,COL.cream);for(const a of[-2.2,2.2])for(const b of[-2.2,2.2])m.box(.9,2.4,.9,a,-1,b,COL.conc).box(.6,.12,.6,a,.24,b,COL.dark).cyl(.06,.12,a+.2,.33,b+.2,COL.steel,{s:6}).cyl(.06,.12,a-.2,.33,b-.2,COL.steel,{s:6});
    // crown block and sheaves
    m.box(2,.3,2,0,12.05,0,COL.dark).stripes(2,.26,0,12.05,1.02,1).stripes(2,.26,0,12.05,-1.02,3).stripes(2,.26,1.02,12.05,0,0).stripes(2,.26,-1.02,12.05,0,2).rail([[-.95,-.95],[.95,-.95],[.95,.95],[-.95,.95],[-.95,-.95]],12.2,.6);
    for(const a of[-.28,.28])m.cyl(.45,.14,a,12.75,0,COL.yel,{rz:Math.PI/2,s:14}).cyl(.12,.2,a,12.75,0,COL.dark,{rz:Math.PI/2,s:8});m.bar([-.6,12.2,0],[-.28,12.8,0],.1,COL.dark).bar([.6,12.2,0],[.28,12.8,0],.1,COL.dark).rod([0,13.1,0],[0,13.8,0],.04,COL.steel,6);
    // monkey board, ladder, stacked pipe
    {const k=1.16;m.box(k*2,.1,.6,0,8.3,k-.1,COL.mid).rail([[-k,k+.2],[k,k+.2]],8.35)}
    m.bar([-2.02,.2,0],[-.72,11.9,0],.07,COL.yel).bar([-2.02,.2,.42],[-.72,11.9,.42],.07,COL.yel);for(let y=.6;y<11.8;y+=.45){const x=lerp(-2.02,-.72,(y-.2)/11.7);m.box(.06,.05,.44,x,y,.21,COL.steel)}
    for(let i=0;i<9;i++){const r=Math.floor(i/5);m.cyl(.13,3.4,.3,.3+r*.24,-2.3+(i%5)*.27+r*.13,i%3?COL.steel:'#8b6a58',{rz:Math.PI/2,s:8})}
    // driller's cabin and mud tank
    m.box(1.5,1.6,1.3,2.0,1.45,1.65,COL.teal).box(1.7,.16,1.5,2.0,2.33,1.65,COL.cream).win(.75,.55,2.0,1.65,2.3,1).win(.6,.55,2.75,1.65,1.65,0).stripes(1.5,.2,2.0,.78,2.31,1).box(1.6,.55,1.4,2.0,.4,1.65,COL.dark).cyl(.09,.9,2.5,2.8,1.3,COL.dark,{s:8});
    m.box(1.3,.85,1.5,-1.9,.45,1.75,COL.red).box(1.1,.04,1.3,-1.9,.88,1.75,'#3a2e2a').gauge(.18,-1.9,.55,2.51,1).hose([[-1.9,.9,1.4],[-1.4,2.6,.8],[-.6,2.4,.1],[-.35,3.4,0]],.14).stain(-.4,.02,.6,.9,6);
    for(const s of[-1,1]){m.box(.36,.26,.2,s*.8,4.3,.0+1.75,COL.dark).bar([s*.8,4.3,1.75],[s*1.45,4.3,1.6],.08,COL.dark);(m.w??=mb()).box(.28,.18,.05,s*.8,4.29,1.87,'#ffffff')}
    const s=mb().cyl(.2,10,0,0,0,COL.steel,{s:10}).box(.95,.8,.95,0,3,0,COL.red).stripes(.95,.22,0,3,.5,1).stripes(.95,.22,0,3,-.5,3).cyl(.28,.5,0,3.65,0,COL.dark,{s:10}).tor(.28,.09,0,4.0,0,COL.yel).cyl(.34,.25,0,-4.2,0,COL.yel,{s:10}).cyl(.05,1,0,-5.3,0,COL.dark,{t:.55});for(let i=0;i<5;i++)s.box(1.15,.12,.3,0,-4.95+i*.25,0,i%2?COL.cream:COL.yel,0,i*.9,.2);
    const c=mb().cyl(.035,1,0,0,0,COL.blk,{s:6});
    return{geo:m,light:[2.4,2.75,2.1],smoke:[2.5,3.3,1.3],parts:[{geo:s,pos:[0,5.4,0],tick(o,t,on,dt){if(on){o.rotation.y+=dt*8;o.position.y=5.4-((t*.4)%1)*1.2}}},{geo:c,pos:[0,11,0],tick(o,t,on){const top=12.5,low=(on?5.4-((t*.4)%1)*1.2:o.parent.children[1]?.position.y??5.4)+4;o.scale.y=top-low;o.position.y=(top+low)/2}}]}},
  smelter(d){const m=mb().plinth(4,4).stain(1.3,.15,1.2,.45,12).cyl(1.62,.55,0,.42,0,COL.dark,{s:8}).cyl(1.5,2,0,1.55,0,COL.cream,{t:1.3,s:8});
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;for(const y of[.95,2.3]){const r=lerp(1.5,1.3,(y-.55)/2)+.02;m.box(.13,.13,.13,Math.sin(a)*r,y,Math.cos(a)*r,COL.steel,0,a)}}
    m.cyl(1.47,.2,0,.8,0,COL.cop,{t:1.45,s:8}).cyl(1.4,.3,0,2.62,0,COL.red,{s:8}).cyl(1.3,.85,0,3.15,0,COL.red,{t:.6,s:8}).cyl(.66,.25,0,3.65,0,COL.dark,{s:12}).cyl(.45,1.5,0,4.3,0,COL.dark,{s:12}).cyl(.52,.14,0,4.4,0,COL.cop,{s:12}).cyl(.6,.22,0,5.05,0,COL.yel,{t:.66,s:12});
    // arched furnace mouths on both open sides
    for(const s of[-1,1]){m.box(1.55,1.05,.34,0,1.15,s*1.44,COL.dark).box(1.2,.18,.42,0,1.82,s*1.46,COL.mid).tor(.6,.13,0,1.55,s*1.56,COL.mid,0,0).box(1.3,.12,.42,0,.68,s*1.62,COL.steel).stripes(1.55,.2,0,.42,s*1.84,s>0?1:3).box(1.55,.3,.36,0,.3,s*1.62,COL.mid);
      for(let i=-2;i<=2;i++)m.box(.07,.6,.06,i*.22,1.0,s*1.68,COL.blk)}
    m.gauge(.24,.86,2.15,1.1,1,.9).gauge(.18,-.95,2.15,-1.03,3,-.5);
    // blower and its duct, ore chute in, ingot channel out
    m.box(.7,.8,.9,-1.55,.62,1.15,COL.teal).cyl(.34,.5,-1.55,1.3,1.15,COL.teal,{rz:Math.PI/2,s:12}).hose([[-1.55,1.55,1.1],[-1.6,2.3,.8],[-1.2,2.5,.55]],.16,COL.cop).hose([[1.25,2.6,-.9],[1.7,3.1,-1.3],[1.4,4.0,-.9],[.35,4.3,-.2]],.1,COL.steel).hose([[1.3,.5,-1.2],[1.55,1.6,-1.25],[.8,2.6,-.9]],.11,COL.cop);
    m.box(.7,.12,.85,-1.65,1.45,0,COL.mid,0,0,-.45).box(.6,.14,.7,1.55,.82,0,COL.dark,0,0,-.2);
    const f=mb().tor(.28,.05,0,0,0,COL.yel,0,Math.PI/2).cyl(.07,.16,0,0,0,COL.dark,{rz:Math.PI/2});for(let i=0;i<4;i++)f.box(.05,.5,.1,0,0,0,COL.cream,i*Math.PI/4);
    const g=[];for(const s of[-1,1])g.push({geo:new THREE.BoxGeometry(1.14,.62,.04),pos:[0,1.12,s*1.63]});g.push({geo:new THREE.BoxGeometry(.5,.05,.4),pos:[1.55,.91,0]});
    return{geo:m,light:[-1.3,3.3,-1.0],smoke:[0,5.3,0],glow:g,parts:[{geo:f,pos:[-1.93,1.3,1.15],tick(o,t,on,dt){if(on)o.rotation.x+=dt*9}}]}},
  maker(d){const m=mb().plinth(5,4).stain(.9,.15,1.5,.45,14).box(4.3,.75,3.1,0,.53,0,COL.dark).stripes(3.9,.24,0,.55,1.57,1).stripes(3.9,.24,0,.55,-1.57,3).box(4,.2,2.9,0,1.0,0,COL.mid);
    // press frame: four columns, a heavy crown and the drive on top
    for(const a of[-1.35,1.35])for(const b of[-1.05,1.05])m.box(.42,2.2,.42,a,2.15,b,COL.teal).box(.56,.18,.56,a,1.18,b,COL.dark).cyl(.07,.1,a,3.27,b>0?b+.22:b-.22,COL.steel,{rx:Math.PI/2,s:6});
    m.box(3.3,.8,2.7,0,3.5,0,COL.teal).box(3.45,.14,2.85,0,3.13,0,COL.dark).box(2.6,.24,2.1,0,4.0,0,COL.cream).cyl(.5,.35,-.55,4.28,0,COL.dark,{s:14}).cyl(.2,.5,-.55,4.4,0,COL.steel).box(.8,.35,.9,.65,4.28,0,COL.red).vent(.55,.22,1.06,4.28,0,0,3);
    m.stripes(2.9,.24,0,3.36,1.37,1).stripes(2.9,.24,0,3.36,-1.37,3).win(.55,.26,-.9,3.72,1.36,1).win(.55,.26,0,3.72,1.36,1).win(.55,.26,.9,3.72,1.36,1).gauge(.2,-.6,3.68,-1.37,3).gauge(.2,0,3.68,-1.37,3,-.4).panel(.9,.55,.75,3.68,-1.37,3,COL.cream);
    // anvil bed with rollers, the part being pressed, and a control stand
    m.box(1.9,.3,1.7,0,1.22,0,COL.steel).box(1.2,.1,1.0,0,1.42,0,COL.cop);for(let i=-3;i<=3;i++)m.cyl(.1,1.3,i*.28,1.18,0,COL.cream,{rx:Math.PI/2,s:8});
    m.box(.14,1.0,.14,-1.9,1.55,1.3,COL.mid).box(.55,.4,.22,-1.9,2.15,1.3,COL.cream,-.3).box(.14,.1,.05,-2.02,2.2,1.43,COL.red,-.3).box(.14,.1,.05,-1.82,2.2,1.43,'#3fbf72',-.3);
    m.hose([[-1.55,3.6,-.9],[-2.1,2.8,-1.1],[-2.0,1.6,-1.2],[-1.6,1.0,-1.3]],.11).hose([[1.6,3.6,.7],[2.15,2.9,1.2],[1.9,1.5,1.45],[1.5,1.0,1.4]],.09,COL.cop).rod([0,2.5,-1.05],[0,3.2,-1.05],.14,COL.steel);
    const h=mb().box(1.8,.45,1.5,0,0,0,COL.red).box(1.5,.2,1.2,0,-.3,0,COL.dark).stripes(1.8,.18,0,0,.77,1).stripes(1.8,.18,0,0,-.77,3).cyl(.24,1.5,0,.8,0,COL.steel,{s:10});for(const a of[-.65,.65])h.cyl(.09,1.3,a,.7,0,COL.cream,{s:8});
    const f=mb().tor(.55,.1,0,0,0,COL.yel).cyl(.13,.24,0,0,0,COL.dark,{rx:Math.PI/2});for(let i=0;i<3;i++)f.box(1.05,.11,.08,0,0,0,COL.steel,0,0,i*TAU/6);
    return{geo:m,light:[1.4,4.05,1.0],parts:[{geo:h,pos:[0,2.4,0],tick(o,t,on){o.position.y=on?1.85+Math.pow(Math.abs(Math.sin((t-.66)*Math.PI/1.6)),.6)*.6:2.45}},{geo:f,pos:[-.7,2.3,-1.5],tick(o,t,on,dt){if(on)o.rotation.z+=dt*4}}]}},
  assembler(d){const m=mb().plinth(6,6).stain(1.8,.15,1.9,.6,21).stain(-1.9,.15,-1.2,.4,23).cyl(2.35,.75,0,.55,0,COL.dark,{s:8}).cyl(2.1,.2,0,1.0,0,COL.mid,{s:8}).cyl(1.45,.2,0,1.18,0,COL.steel,{s:24}).tor(1.55,.09,0,1.14,0,COL.yel,Math.PI/2);
    for(const a of[-2.5,2.5])for(const b of[-2.5,2.5])m.box(.52,4.3,.52,a,2.3,b,COL.cream).box(.78,.3,.78,a,.3,b,COL.dark).box(.6,.5,.6,a,4.5,b,COL.teal);
    for(const s of[-1,1])m.box(4.5,.45,.42,0,4.5,s*2.5,COL.teal).box(.42,.45,4.5,s*2.5,4.5,0,COL.teal).bar([-2.3,3.2,s*2.5],[-1.2,4.3,s*2.5],.14,COL.teal).bar([2.3,3.2,s*2.5],[1.2,4.3,s*2.5],.14,COL.teal);
    m.box(4.6,.36,.55,0,4.52,0,COL.dark).box(.55,.36,4.6,0,4.52,0,COL.dark).cyl(.8,.5,0,4.2,0,COL.red,{s:14}).cyl(.45,.4,0,4.85,0,COL.cream,{s:12}).stripes(4.4,.26,0,4.5,2.74,1).stripes(4.4,.26,0,4.5,-2.74,3).stripes(4.4,.26,2.74,4.5,0,0).stripes(4.4,.26,-2.74,4.5,0,2);
    // operator cabin, parts trays and supply hoses
    for(const s of[-1,1])m.box(1.35,1.5,1.0,.4,1.7,s*2.25,COL.teal).box(1.5,.16,1.15,.4,2.52,s*2.25,COL.cream).win(.85,.55,.4,1.95,s*2.76,s>0?1:3).vent(.85,.35,.4,1.28,s*2.76,s>0?1:3,3).gauge(.17,1.25,1.9,s*2.55,s>0?1:3);
    for(const s of[-1,1])m.box(.8,.4,1.0,-1.9,1.05,s*.55,COL.red).box(.62,.14,.82,-1.9,1.3,s*.55,COL.blk).box(.4,.18,.3,-1.9,1.4,s*.45,COL.cop,0,.5).cyl(.14,.3,-1.85,1.45,s*.8,COL.steel,{rz:Math.PI/2,s:8});
    for(const s of[-1,1])m.hose([[s*2.5,4.3,-2.2],[s*1.6,3.5,-1.6],[s*.5,4.3,-.5]],.09,s>0?COL.cop:COL.blk).hose([[-2.5,3.4,s*2.2],[-2.15,2.0,s*1.8],[-2.0,1.05,s*1.3]],.1);
    const a=mb().cyl(.5,.55,0,0,0,COL.red,{s:14}).cyl(.56,.12,0,.2,0,COL.dark,{s:14});for(let i=0;i<3;i++){const t=i*TAU/3,x=Math.cos(t),z=Math.sin(t);a.rod([0,-.1,0],[x*1.3,-.35,z*1.3],.15,COL.cream,8).sph(.22,x*1.3,-.35,z*1.3,COL.dark,{s:8,h:6}).rod([x*1.3,-.35,z*1.3],[x*1.05,-1.55,z*1.05],.1,COL.yel,8).cyl(.14,.3,x*1.05,-1.62,z*1.05,COL.dark,{s:8});for(const k of[-1,1])a.box(.06,.3,.06,x*1.05+Math.cos(t+k*1.57)*.13,-1.85,z*1.05+Math.sin(t+k*1.57)*.13,COL.steel)}
    const w=mb().cyl(.75,.14,0,0,0,COL.cop,{s:20}).box(.6,.3,.6,0,.2,0,COL.steel).cyl(.14,.3,.45,.2,0,COL.dark).box(.3,.2,.7,-.4,.16,0,COL.teal);
    return{geo:m,light:[0,5.2,0],parts:[{geo:a,pos:[0,3.4,0],tick(o,t,on){if(on){const s=t/2.4,f=Math.floor(s);o.rotation.y=(f+smooth(0,.5,s-f))*TAU/3;o.position.y=3.4-Math.max(0,Math.sin((s-f-.5)*TAU))*.45}}},{geo:w,pos:[0,1.35,0],tick(o,t,on,dt){if(on)o.rotation.y-=dt*.8}}]}},
  refinery(d){const m=mb().plinth(7,7).stain(.3,.15,-.2,.8,31).stain(2.6,.15,.4,.45,33);
    const column=(x,z,r,h,cap)=>{m.cyl(r+.18,.5,x,.4,z,COL.dark,{s:13}).cyl(r,h,x,h/2+.4,z,COL.cream,{s:13}).sph(r,x,h+.4,z,cap,{half:1,s:13}).cyl(r+.04,.5,x,h-.6,z,cap,{s:13});for(let y=1.7;y<h-1;y+=2.6)m.cyl(r+.07,.1,x,y,z,COL.steel,{s:13})};
    column(-1.5,1.4,1.15,8.4,COL.red);column(1.25,1.7,.8,6.1,COL.teal);
    // walkways with handrails round the tall column, and its ladder
    for(const y of[3.6,6.4]){m.cyl(1.72,.1,-1.5,y,1.4,COL.mid,{s:12});for(let i=0;i<10;i++){const a=i*TAU/10;m.box(.06,.65,.06,-1.5+Math.cos(a)*1.66,y+.38,1.4+Math.sin(a)*1.66,COL.yel)}m.tor(1.66,.045,-1.5,y+.7,1.4,COL.yel,Math.PI/2)}
    m.ladder(-1.5,.3,6.4,2.75,1).cyl(.24,.9,-1.5,10.1,1.4,COL.dark,{s:10}).cyl(.34,.14,-1.5,10.55,1.4,COL.yel,{s:10});
    // horizontal drum on saddles
    m.cyl(1.05,2.6,1.4,1.55,-1.9,COL.teal,{rz:Math.PI/2,s:13}).sph(1.05,2.7,1.55,-1.9,COL.teal,{s:12,h:6}).sph(1.05,.1,1.55,-1.9,COL.teal,{s:12,h:6});for(const x of[.5,2.3])m.box(.4,.9,1.9,x,.55,-1.9,COL.dark).cyl(1.09,.16,x,1.55,-1.9,COL.cream,{rz:Math.PI/2,s:13});m.gauge(.25,1.4,1.7,-.86,1).gauge(.18,.85,1.6,-.88,1,-.9).stripes(1.5,.24,1.4,.35,-3.0,3);
    // control house with furnace slot
    m.box(2.5,1.9,2.1,-1.75,1.2,-1.8,COL.mid).box(2.7,.22,2.3,-1.75,2.25,-1.8,COL.red).box(2.55,.12,2.15,-1.75,.3,-1.8,COL.dark).win(.6,.5,-2.45,1.55,-.73,1).win(.6,.5,-1.55,1.55,-.73,1).win(.7,.5,-1.75,1.55,-2.87,3).vent(.9,.45,-2.45,.7,-.73,1).stripes(2.3,.24,-1.75,.55,-2.86,3);
    // process piping
    m.rod([-1.5,9.9,1.4],[.1,9.9,1.4],.13,COL.steel).rod([.1,9.9,1.4],[1.25,6.7,1.7],.13,COL.steel).hose([[-.4,6,1.4],[0,5.5,1.5],[.5,5.2,1.7]],.17,COL.cop).rod([1.25,4.6,1.0],[1.25,4.6,-1.6],.14,COL.cop).rod([1.25,4.6,-1.6],[1.25,2.5,-1.9],.14,COL.cop).rod([-1.5,3.0,.3],[-1.7,3.0,-1.2],.16,COL.steel).rod([-1.7,3.0,-1.2],[-1.7,2.3,-1.4],.16,COL.steel).rod([2.0,3.0,1.7],[3.0,3.0,1.8],.1,COL.steel).rod([3.0,3.0,1.8],[3.0,1.4,1.8],.1,COL.steel).rod([2.6,2.4,-1.9],[3.1,1.2,-1.85],.1,COL.cop);
    for(const[x,y,z]of[[1.25,4.6,-.4],[-1.62,3,-.5]])m.tor(.3,.05,x,y+.3,z,COL.red,Math.PI/2).cyl(.05,.3,x,y+.15,z,COL.steel);
    m.cyl(.3,9.2,2.85,4.7,3.0,COL.steel,{s:9});for(const y of[2.5,5,7.5])m.cyl(.36,.12,2.85,y,3.0,COL.dark,{s:9}).rod([2.85,y,3.0],[2.0,y,2.2],.06,COL.dark,6);m.cyl(.36,.6,2.85,9.4,3.0,COL.red,{s:9}).cyl(.4,.12,2.85,9.75,3.0,COL.dark,{s:9});
    for(const[x,y,z]of[[-1.5,6.9,2.62],[1.25,4.4,2.55]]){m.box(.3,.18,.2,x,y,z,COL.dark);(m.w??=mb()).box(.22,.1,.05,x,y-.02,z+.12,'#ffffff')}
    const v=mb().box(1.7,.1,.22,0,0,0,COL.yel).box(.22,.1,1.7,0,0,0,COL.yel).cyl(.22,.22,0,0,0,COL.dark);
    return{geo:m,light:[-1.75,2.75,-1.8],smoke:[2.85,9.9,3.0],glow:[{geo:new THREE.BoxGeometry(.04,.34,1.0),pos:[-3.02,1.0,-1.8]}],parts:[{geo:v,pos:[-1.75,2.48,-1.8],tick(o,t,on,dt){if(on)o.rotation.y+=dt*6}}]}},
  burner(d){const m=mb().plinth(3,3).stain(.9,.15,.9,.35,41).box(2.4,1.75,2.3,0,1.05,0,COL.red).box(2.55,.2,2.45,0,2.0,0,COL.dark).box(2.5,.16,2.4,0,.28,0,COL.dark);
    for(const a of[-1.18,1.18])for(const b of[-1.13,1.13])m.box(.16,1.75,.16,a,1.1,b,COL.steel);
    // boiler drum on top, firebox doors front and back, fuel bin
    m.cyl(.62,1.6,-.15,2.6,0,COL.cream,{rz:Math.PI/2,s:14}).sph(.62,-.95,2.6,0,COL.cream,{s:10,h:6});for(const x of[-.65,.35])m.cyl(.66,.12,x,2.6,0,COL.cop,{rz:Math.PI/2,s:14});
    m.cyl(.28,1.7,.72,3.0,.6,COL.dark,{s:10}).cyl(.34,.12,.72,2.95,.6,COL.cop,{s:10}).cyl(.42,.2,.72,3.9,.6,COL.yel,{t:.46,s:10});
    for(const s of[-1,1]){m.box(1.5,.8,.14,0,.85,s*1.18,COL.dark).box(1.62,.1,.2,0,1.3,s*1.2,COL.mid).stripes(1.5,.2,0,1.62,s*1.16,s>0?1:3);for(let i=-2;i<=2;i++)m.box(.07,.55,.05,i*.24,.83,s*1.27,COL.blk)}
    m.gauge(.22,.75,2.45,.62,1,.8).gauge(.16,-.6,2.55,.62,1,-.6).hose([[.1,2.8,-.55],[.3,3.3,-.8],[1.0,2.6,-.9],[1.15,1.5,-1.0]],.1,COL.cop).box(.6,.12,1.1,-1.3,1.45,0,COL.mid,0,0,-.4).panel(.9,.6,1.21,1.1,0,0,COL.cream).vent(.55,.35,1.25,1.1,0,0,3);
    const f=mb().tor(.3,.06,0,0,0,COL.yel,0,Math.PI/2);for(let i=0;i<3;i++)f.box(.05,.58,.09,0,0,0,COL.steel,i*TAU/6);
    return{geo:m,light:[-.7,3.35,.0],smoke:[.72,4.1,.6],glow:[{geo:new THREE.BoxGeometry(1.34,.56,.04),pos:[0,.82,1.245]},{geo:new THREE.BoxGeometry(1.34,.56,.04),pos:[0,.82,-1.245]}],parts:[{geo:f,pos:[.72,2.6,0],tick(o,t,on,dt){if(on)o.rotation.x+=dt*7}}]}},
  oilgen(d){const m=mb().plinth(7,5).stain(-2.4,.15,1.7,.6,51).stain(.6,.15,-1.9,.4,53).box(5.8,.6,3.6,0,.48,0,COL.dark).stripes(5.6,.24,0,.55,1.82,1).stripes(5.6,.24,0,.55,-1.82,3);
    // finned engine drum on saddles
    m.cyl(1.25,2.9,-1,2.05,0,COL.teal,{rz:Math.PI/2,s:18});for(const x of[-2.2,-1.75,-1.3,-.7,-.25,.2])m.cyl(1.36,.13,x,2.05,0,x<-2||x>0?COL.yel:COL.steel,{rz:Math.PI/2,s:18});for(const x of[-1.9,-.1])m.box(.45,.9,2.3,x,1.1,0,COL.mid);
    m.cyl(.55,.4,-2.65,2.05,0,COL.dark,{rz:Math.PI/2,s:14}).cyl(.45,.5,.65,2.05,0,COL.steel,{rz:Math.PI/2,s:12});
    for(let i=0;i<4;i++){const x=-2+i*.62;m.cyl(.17,.5,x,3.45,0,COL.cream,{s:8}).cyl(.21,.14,x,3.75,0,COL.dark,{s:8}).hose([[x,3.8,0],[x+.1,4.0,-.45],[x+.25,3.2,-1.0],[x+.2,2.4,-1.2]],.07,i%2?COL.cop:COL.blk)}
    // alternator house
    m.box(2,2.3,2.8,1.95,1.9,0,COL.cream).box(2.18,.22,2.98,1.95,3.16,0,COL.red).box(2.08,.16,2.88,1.95,.85,0,COL.dark).win(.55,.5,1.5,2.35,1.4,1).win(.55,.5,2.4,2.35,1.4,1).win(.55,.5,1.5,2.35,-1.4,3).vent(1.4,.6,1.95,1.45,1.4,1).vent(1.6,1,2.96,1.9,0,0,6).gauge(.24,2.5,2.35,-1.4,3).gauge(.18,1.95,1.65,-1.4,3,-.4).panel(.9,.6,2.45,1.55,-1.4,3,COL.teal);
    for(const s of[-.7,.7])m.cyl(.3,1.6,2,4.0,s,COL.dark,{s:12}).cyl(.36,.14,2,3.55,s,COL.cop,{s:12}).cyl(.4,.18,2,4.8,s,COL.yel,{t:.44,s:12});
    m.rail([[-2.7,1.6],[.6,1.6]],.78).rail([[-2.7,-1.6],[.6,-1.6]],.78).hose([[-2.8,1.2,0],[-2.95,1.6,1.1],[-2.2,1.1,1.5],[-1.2,1.6,1.1]],.13,COL.steel);
    const f=mb();for(let i=0;i<7;i++)f.box(.07,.95,.3,0,Math.cos(i*TAU/7)*.55,Math.sin(i*TAU/7)*.55,COL.cream,i*TAU/7,.0,0);f.cyl(.22,.3,0,0,0,COL.red,{rz:Math.PI/2,s:10}).tor(1.12,.08,0,0,0,COL.yel,0,Math.PI/2);
    return{geo:m,light:[.55,3.5,1.1],smoke:[2,5.1,.7],glow:[{geo:new THREE.BoxGeometry(.3,.16,.04),pos:[1.95,2.85,1.43]}],parts:[{geo:f,pos:[-3.0,2.05,0],tick(o,t,on,dt){if(on)o.rotation.x+=dt*12}}]}},
  pole(){const m=mb().box(.75,1.5,.75,0,-.55,0,COL.conc).cyl(.2,.35,0,.35,0,COL.dark,{s:10}).cyl(.14,5.6,0,3,0,COL.steel,{t:.09,s:10});for(const y of[1.2,1.5])m.cyl(.16,.14,0,y,0,y>1.3?COL.blk:COL.yel,{s:10});
    for(let y=2.1;y<4.9;y+=.4)m.box(.36,.045,.05,0,y,0,COL.mid);
    m.box(1.6,.13,.14,0,5.3,0,COL.dark).bar([0,4.8,0],[-.55,5.28,0],.06,COL.mid).bar([0,4.8,0],[.55,5.28,0],.06,COL.mid);for(const x of[-.68,.68])m.cyl(.1,.12,x,5.43,0,COL.teal,{s:8}).cyl(.07,.16,x,5.56,0,COL.cream,{s:8});
    return{geo:m.cyl(.12,.14,0,5.86,0,COL.teal,{s:8}).cyl(.08,.14,0,5.98,0,COL.cream,{s:8}).box(.3,.44,.2,0,1.95,.17,COL.cream).box(.16,.08,.04,0,2.05,.28,COL.red)}},
  splitter(d){return{geo:junction(COL.red,'split')}},
  merger(d){return{geo:junction(COL.teal,'merge')}},
  storage(d){const m=mb().plinth(4,3).box(3.4,2.35,2.7,0,1.5,0,COL.teal);
    for(let i=-3;i<=3;i++)m.box(.2,2.1,2.8,i*.46,1.5,0,'#195658');
    for(const a of[-1.72,1.72])for(const b of[-1.37,1.37])m.box(.24,2.5,.24,a,1.5,b,COL.dark);
    m.box(3.7,.2,3.0,0,2.76,0,COL.cream).box(3.7,.22,3.0,0,.32,0,COL.dark).box(1.2,.12,.9,-.7,2.91,0,COL.steel).box(1.2,.12,.9,.8,2.91,0,COL.steel).cyl(.09,.6,-.7,3.0,0,COL.yel,{rz:Math.PI/2,s:8});
    for(const s of[-1,1]){m.box(1.5,1.55,.1,0,1.35,s*1.43,COL.red).box(.06,1.55,.05,0,1.35,s*1.5,COL.dark).box(.1,.45,.08,-.14,1.35,s*1.52,COL.cream).box(.1,.45,.08,.14,1.35,s*1.52,COL.cream).stripes(1.5,.2,0,2.3,s*1.44,s>0?1:3);for(const x of[-.55,.55])m.box(.3,.08,.04,x,1.9,s*1.5,COL.dark).box(.3,.08,.04,x,.8,s*1.5,COL.dark)}
    m.ladder(1.2,.3,2.7,1.4,1).gauge(.2,-1.15,1.9,1.42,1,.5);
    return{geo:m,light:[1.5,3.05,1.1],level:null}},
  pjunc(){const m=mb().box(.7,.14,.7,0,.07,0,COL.mid).cyl(.17,1.1,0,.6,0,COL.dark,{s:10}).cyl(.24,.12,0,.35,0,COL.yel,{s:10}).sph(.46,0,1.2,0,COL.teal,{s:12,h:8}).cyl(.49,.1,0,1.2,0,COL.steel,{s:14}).cyl(.06,.35,0,1.72,0,COL.steel,{s:6}).tor(.24,.045,0,1.9,0,COL.red,Math.PI/2).box(.46,.04,.05,0,1.9,0,COL.red).box(.05,.04,.46,0,1.9,0,COL.red);return{geo:m}},
  tank(){const m=mb().plinth(5,5).stain(1.9,.15,1.9,.45,61).cyl(2.35,.35,0,.3,0,COL.dark,{s:24}).cyl(2.2,4.5,0,2.7,0,COL.cream,{s:24});
    for(const y of[.75,2.2,3.65])m.cyl(2.25,.12,0,y,0,COL.steel,{s:24});m.cyl(2.28,.55,0,4.55,0,COL.red,{s:24}).cyl(2.34,.1,0,4.9,0,COL.dark,{s:24});
    const n=m.p.length;m.sph(2.22,0,4.95,0,COL.cream,{half:1,s:24});for(let i=n;i<m.p.length;i+=3)m.p[i+1]=4.95+(m.p[i+1]-4.95)*.35;
    // roof hatch, railing, ladder and sight glass
    m.cyl(.45,.22,0,5.76,0,COL.teal,{s:12}).cyl(.09,.3,0,5.95,0,COL.yel,{s:8});const ring=[];for(let i=0;i<=12;i++){const a=i*TAU/12;ring.push([Math.sin(a)*2.12,Math.cos(a)*2.12])}m.rail(ring,4.97,.6);
    m.ladder(0,.3,5.2,-2.28,3);
    m.box(.82,3.75,.14,0,2.5,2.19,COL.dark).box(.6,3.5,.06,0,2.5,2.26,'#efe9da');for(let i=0;i<=4;i++)m.box(.18,.05,.05,.45,.8+i*.85,2.3,COL.blk);m.stripes(1.1,.2,0,.52,2.33,1).gauge(.25,-1.2,1.3,1.86,1,.3);
    m.hose([[1.5,5.5,1.0],[2.35,4.8,1.3],[2.2,2.0,1.5],[1.7,.6,1.7]],.1,COL.steel);
    return{geo:m,level:{geo:new THREE.BoxGeometry(.46,3.4,.06),pos:[0,.8,2.31]}}},
  flare(){const m=mb().plinth(2,2).stain(.4,.15,.5,.3,71);legs(m,.75,6,.12,COL.red,.3);lattice(m,.75,.3,6,4,.055,COL.mid);
    m.cyl(.2,9,0,4.8,0,COL.steel,{s:10});for(const y of[2.5,5,7.5])m.cyl(.27,.14,0,y,0,COL.dark,{s:10});for(let i=0;i<4;i++)m.cyl(.215,.45,0,6.4+i*.55,0,i%2?COL.cream:COL.red,{s:10});
    m.cyl(.3,.55,0,9.4,0,COL.dark,{t:.46,s:12}).tor(.47,.05,0,9.68,0,COL.cop,Math.PI/2).cyl(.05,.5,.42,9.5,0,COL.mid,{s:6});
    m.cyl(.42,.9,-.35,.8,0,COL.teal,{s:12}).cyl(.45,.1,-.35,1.28,0,COL.yel,{s:12}).gauge(.16,-.35,.9,.43,1).hose([[-.35,1.3,0],[-.35,1.9,0],[0,2.2,0]],.1,COL.steel).cyl(.2,.5,-.75,1.2,0,COL.steel,{rz:Math.PI/2,s:10}).tor(.22,.04,-.1,.9,.55,COL.red).cyl(.04,.4,-.1,.9,.42,COL.steel,{rx:Math.PI/2,s:6});
    return{geo:m,flame:[0,9.9,0]}},
  foundation(){const m=mb().box(4,.46,4,0,.23,0,COL.conc);for(const a of[-.99,.99])for(const b of[-.99,.99])m.box(1.9,.06,1.9,a,.47,b,(a>0)===(b>0)?'#bcb8ab':'#b3afa3');
    for(const a of[-1.5,1.5])for(const b of[-1.5,1.5])m.box(.4,3,.4,a,-1.5,b,'#807d74').box(.6,.2,.6,a,-.1,b,COL.mid).cyl(.1,.04,a,.51,b,COL.dark,{s:8});
    for(const f of[0,1,2,3]){const x=[2,0,-2,0][f],z=[0,2,0,-2][f];m.on(x,.25,z,f,k=>k.stripes(.8,.16,-1.55,0,0,1).stripes(.8,.16,1.55,0,0,1).box(1.6,.1,.04,0,0,0,'#8d8a80'))}return{geo:m}},
  scaffold(){const m=mb();for(const a of[-.9,.9])for(const b of[-.9,.9])m.box(.14,4,.14,a,2,b,COL.yel).box(.2,.16,.2,a,.08,b,COL.dark).box(.2,.1,.2,a,3.95,b,COL.dark);
    for(let y=.3;y<4;y+=.4)m.box(1.7,.06,.08,0,y,.86,COL.cream);for(const a of[-.9,.9])m.bar([a,0,-.9],[a,2,.9],.07,COL.mid).bar([a,2,.9],[a,4,-.9],.07,COL.mid).bar([a,3.9,-.9],[a,3.9,.9],.08,COL.mid).bar([a,2,-.9],[a,2,.9],.08,COL.mid);
    m.bar([-.9,0,-.9],[.9,2,-.9],.07,COL.mid).bar([.9,2,-.9],[-.9,4,-.9],.07,COL.mid).bar([-.9,3.9,-.9],[.9,3.9,-.9],.08,COL.mid).bar([-.9,2,-.9],[.9,2,-.9],.08,COL.mid).stripes(1.7,.18,0,3.88,.96,1);return{geo:m}},
  lamp(){const m=mb().box(.8,1.2,.8,0,-.4,0,COL.conc).box(.5,.25,.5,0,.32,0,COL.dark).cyl(.09,3.1,0,1.8,0,COL.steel,{s:8}).cyl(.12,.18,0,.9,0,COL.yel,{s:8}).cyl(.12,.18,0,1.2,0,COL.blk,{s:8}).box(.24,.34,.16,0,1.7,.13,COL.teal).hose([[0,1.85,.18],[.16,2.4,.1],[.08,3.2,.06]],.035);
    m.box(1.05,.28,.62,0,3.55,0,COL.yel).box(.9,.12,.5,0,3.74,0,COL.dark).box(1.12,.07,.74,0,3.44,0,COL.dark);for(const x of[-.57,.57])m.box(.08,.4,.14,x,3.45,0,COL.dark);
    return{geo:m,glow:[{geo:new THREE.BoxGeometry(.82,.07,.46),pos:[0,3.38,0],lamp:1}]}},
  terminal(d){const m=mb().plinth(12,12).stain(3.6,.15,3.8,1.2,81).box(11,1.05,11,0,.62,0,COL.dark).box(10.4,.16,10.4,0,1.2,0,COL.mid).cyl(3.4,1,0,1.8,0,COL.conc,{s:8}).tor(2.5,.18,0,2.32,0,COL.yel,Math.PI/2);
    for(const f of[0,1,2,3])m.on([5.53,0,-5.53,0][f],.62,[0,5.53,0,-5.53][f],f,k=>k.stripes(10.6,.34,0,0,0,1));
    // launch gantry
    for(const a of[-1,1])for(const b of[-1,1])m.bar([a*4.6,1.2,b*4.6],[a*2.4,21,b*2.4],.55,COL.red).box(1.5,2.4,1.5,a*4.6,2.3,b*4.6,COL.cream).box(1.7,.3,1.7,a*4.6,3.6,b*4.6,COL.dark).cyl(.14,1.3,a*2.4,21.6,b*2.4,COL.dark,{s:8});
    const W=y=>lerp(4.6,2.4,(y-1.2)/19.8);for(const y of[7,13,20]){const w=W(y);for(const s of[-1,1])m.box(w*2+.5,.34,.34,0,y,s*w,COL.cream).box(.34,.34,w*2+.5,s*w,y,0,COL.cream)}
    for(const[y0,y1]of[[3.6,7],[7,13],[13,20]]){const a=W(y0),b=W(y1);for(const s of[-1,1])m.bar([-a,y0,s*a],[b,y1,s*b],.14,COL.cream).bar([a,y0,s*a],[-b,y1,s*b],.14,COL.cream).bar([s*a,y0,-a],[s*b,y1,b],.14,COL.cream).bar([s*a,y0,a],[s*b,y1,-b],.14,COL.cream)}
    {const w=W(13);m.rail([[-w,-w-.25],[w,-w-.25]],13.2).rail([[-w,w+.25],[w,w+.25]],13.2).bar([-w,13,0],[-1.8,13,0],.4,COL.dark).bar([w,13,0],[1.8,13,0],.4,COL.dark)}
    // control house, fuel drum and umbilicals
    m.box(3.2,2.5,2.8,-3.6,2.45,0,COL.teal).box(3.45,.24,3.05,-3.6,3.82,0,COL.cream).win(.7,.7,-4.4,2.7,1.4,1).win(.7,.7,-3.4,2.7,1.4,1).win(.7,.7,-4.4,2.7,-1.4,3).win(1.4,.6,-5.2,2.7,0,2).vent(.9,.5,-2.3,1.9,1.4,1).gauge(.3,-2.5,2.9,1.4,1).cyl(.09,2.2,-4.8,5.0,-1,COL.steel,{s:8}).tor(.4,.05,-4.8,6.1,-1,COL.yel,.6);
    m.cyl(.9,3,3.7,2.8,0,COL.cream,{rx:Math.PI/2,s:14}).cyl(.95,.3,3.7,2.8,0,COL.red,{rx:Math.PI/2,s:14}).box(.5,1,.4,3.7,1.7,-1,COL.dark).box(.5,1,.4,3.7,1.7,1,COL.dark).hose([[3.7,3.6,0],[3.4,7,0],[2.4,7.2,0],[1.75,6.5,0]],.24).hose([[-3,4,-.8],[-3.3,9,-.6],[-2.5,10,-.3],[-1.75,9.6,0]],.18,COL.cop);
    for(const a of[-1,1])for(const b of[-1,1]){m.box(.5,.3,.5,a*3,13.2,b*3,COL.dark);(m.w??=mb()).box(.4,.2,.1,a*3,13.18,b*3.26,'#ffffff')}
    const c=mb().cyl(1.7,12,0,6,0,COL.cream,{s:20}).cyl(1.75,.8,0,3,0,COL.red,{s:20}).cyl(1.75,.8,0,9,0,COL.teal,{s:20}).cyl(1.73,.14,0,6,0,COL.steel,{s:20}).cyl(1.73,.14,0,11.2,0,COL.steel,{s:20}).cyl(1.7,3,0,13.5,0,COL.red,{t:.15,s:20}).cyl(.1,1.1,0,15.4,0,COL.steel,{s:8}).cyl(1.5,1,0,-.4,0,COL.dark,{t:1,s:16});
    for(let i=0;i<8;i++){const a=i*TAU/8;c.cyl(.28,.08,Math.sin(a)*1.7,7.6,Math.cos(a)*1.7,COL.dark,{rx:Math.PI/2,ry:a,s:10})}for(let i=0;i<4;i++)c.box(1.9,2.8,.2,Math.cos(i*Math.PI/2)*2.25,1.2,Math.sin(i*Math.PI/2)*2.25,COL.teal,0,-i*Math.PI/2);
    return{geo:m,light:[-3.6,4.1,0],parts:[{geo:c,pos:[0,3.2,0],tick(o,t,on,dt,B){if(B.launch>0){B.launch+=dt;o.position.y=3.2+Math.pow(Math.max(0,B.launch-2.5),2)*3.2;o.visible=o.position.y<400}else o.visible=B.done!==true}}]}},
  hub(){return campModel(game.mile)},
  bpole(){return{geo:mb().cyl(.11,3,0,-1.6,0,COL.steel,{s:8}).cyl(.17,.12,0,-.42,0,COL.dark,{s:8}).box(.34,.12,1.28,0,-.15,0,COL.dark).box(.36,.14,.14,0,-.02,.68,COL.yel).box(.36,.14,.14,0,-.02,-.68,COL.yel)}},
  ppole(){return{geo:mb().cyl(.1,1.1,0,-.55,0,COL.steel,{s:8}).cyl(.19,.14,0,-1,0,COL.dark,{s:8}).tor(.4,.09,0,0,0,COL.yel,0,Math.PI/2).tor(.4,.045,.12,0,0,COL.dark,0,Math.PI/2)}},
};
const shade=(c,k)=>new THREE.Color(c).multiplyScalar(k);
// shapes by family, used for any item without its own entry below
const ITEMGEO={
  ore:c=>mb().ico(.26,0,.2,0,c).ico(.18,.2,.13,.12,shade(c,.75)).ico(.16,-.16,.12,-.17,shade(c,1.2)),
  ingot:c=>mb().add(new THREE.CylinderGeometry(.2,.3,.22,4),0,.12,0,c,0,Math.PI/4),
  plate:c=>mb().box(.6,.06,.5,0,.05,0,c).box(.6,.06,.5,.04,.13,.02,c),
  rod:c=>mb().cyl(.06,.7,0,.08,-.12,c,{rz:Math.PI/2,s:8}).cyl(.06,.7,0,.08,.08,c,{rz:Math.PI/2,s:8}).cyl(.06,.7,0,.2,-.02,c,{rz:Math.PI/2,s:8}),
  coil:c=>mb().tor(.22,.09,0,.1,0,c,Math.PI/2).tor(.22,.09,0,.25,0,c,Math.PI/2),
  bag:c=>mb().box(.55,.22,.4,0,.13,0,c).box(.5,.2,.36,.02,.32,0,shade(c,.88)),
  pipe:c=>mb().cyl(.15,.7,0,.17,0,c,{rz:Math.PI/2,s:12}).cyl(.19,.08,.3,.17,0,COL.yel,{rz:Math.PI/2,s:12}).cyl(.19,.08,-.3,.17,0,COL.yel,{rz:Math.PI/2,s:12}),
  frame:c=>{const m=mb();for(const a of[-.22,.22])for(const b of[-.22,.22])m.box(.08,.5,.08,a,.27,b,c).box(.5,.08,.08,0,.27+a,b,c).box(.08,.08,.5,b,.27+a,0,c);return m},
  motor:c=>mb().cyl(.22,.45,0,.25,0,c,{rz:Math.PI/2,s:12}).cyl(.24,.08,.12,.25,0,COL.yel,{rz:Math.PI/2,s:12}).cyl(.06,.2,.3,.25,0,COL.steel,{rz:Math.PI/2,s:8}).box(.4,.08,.4,0,.04,0,COL.dark),
  log:c=>mb().cyl(.17,.75,0,.18,0,c,{rz:Math.PI/2,s:9}).cyl(.14,.77,0,.18,0,'#d9b07a',{rz:Math.PI/2,s:9}),
};
// one silhouette per item, so a belt can be read without colour
const ITEM1={
  wood:c=>{const m=mb();for(const[y,z]of[[.13,-.14],[.13,.14],[.35,0]])m.cyl(.135,.7,0,y,z,c,{rz:Math.PI/2,s:8}).cyl(.1,.72,0,y,z,'#e4be86',{rz:Math.PI/2,s:8});return m.box(.08,.5,.56,0,.24,0,COL.dark)},
  ironore:c=>{const m=ITEMGEO.ore(c);for(const[x,y,z]of[[.05,.42,.08],[-.14,.28,.1],[.24,.22,-.05]])m.box(.1,.1,.1,x,y,z,'#cfd3d6',.6,.7,.3);return m},
  copperore:c=>{const m=ITEMGEO.ore(c);for(const[x,y,z]of[[.02,.4,.05],[-.2,.2,-.1],[.2,.24,.18],[.05,.25,-.24]])m.ico(.085,x,y,z,'#3fae8c');return m},
  limestone:c=>mb().box(.52,.17,.42,0,.09,0,c).box(.44,.15,.36,.04,.26,-.02,shade(c,.82),0,.3).box(.32,.14,.28,-.02,.41,.02,c,0,-.25),
  coal:c=>{const m=mb();for(let i=0;i<9;i++){const a=i*2.4,r=i?.08+i%3*.08:0;m.add(new THREE.TetrahedronGeometry(.17-i*.006),Math.cos(a)*r,.1+(i<3?.18-i*.06:0),Math.sin(a)*r,i%3?c:'#4d5058',i,i*1.7)}return m},
  petcoke:c=>{const m=mb();for(const[x,y,z]of[[-.18,.1,-.14],[.18,.1,-.14],[-.18,.1,.14],[.18,.1,.14],[0,.1,0],[-.08,.27,-.06],[.11,.27,.07],[.02,.42,0]])m.ico(.12,x,y,z,x>0?c:shade(c,1.5));return m},
  briquette:c=>{const m=mb();for(const[x,y,z]of[[-.17,.1,-.12],[.17,.1,-.12],[-.17,.1,.16],[.17,.1,.16],[0,.29,0]])m.box(.3,.18,.24,x,y,z,c).box(.1,.2,.26,x,y,z,'#8a5a3a');return m},
  // three cast pigs, two below and one askew across the joint. Chamfered, and each band of faces has its own grey:
  // the belt is seen in flat light, where one colour all over reads as a paper cut-out.
  iron:c=>{const m=mb(),oct=(l,w,y,e)=>[[-l+e,-w],[l-e,-w],[l,-w+e],[l,w-e],[l-e,w],[-l+e,w],[-l,w-e],[-l,-w+e]].map(([x,z])=>[x,y,z]);
    const geo=tris=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(tris.flat(2),3));g.computeVertexNormals();return g};
    const band=(a,b)=>geo(a.flatMap((p,i)=>{const j=(i+1)%8;return[[p,b[j],a[j]],[p,b[i],b[j]]]})),cap=r=>geo([1,2,3,4,5,6].map(i=>[r[0],r[i+1],r[i]]));
    const L=[oct(.33,.125,0,.03),oct(.3,.1,.11,.03),oct(.275,.078,.135,.025)];
    for(const[y,z,ry,k]of[[0,-.14,0,1],[0,.14,0,.85],[.137,.01,.16,1.2]])
      m.add(band(L[0],L[1]),0,y,z,shade('#232527',k),0,ry).add(band(L[1],L[2]),0,y,z,shade('#5c6062',k),0,ry).add(cap(L[2]),0,y,z,shade('#383b3e',k),0,ry).add(new THREE.BoxGeometry(.3,.006,.055),0,y+.137,z,'#1d1b1a',0,ry);
    for(const[x,z,w,d]of[[-.15,-.155,.09,.04],[.1,-.12,.05,.03],[.17,.16,.11,.035],[-.06,.12,.04,.05]])m.box(w,.004,d,x,.137,z,'#4a2b1c');
    for(const[x,z]of[[-.13,.03],[.08,-.01],[.19,.035]])m.box(.07,.004,.035,x,.274,z,'#4a2b1c');return m},
  copper:c=>{const m=mb();for(const x of[-.17,.17])m.add(new THREE.CylinderGeometry(.13,.18,.2,6),x,.11,0,c);return m.add(new THREE.CylinderGeometry(.13,.18,.2,6),0,.31,0,shade(c,1.15))},
  steel:c=>{const m=mb();for(const[y,z]of[[.08,-.17],[.08,0],[.08,.17],[.23,-.09],[.23,.09],[.38,0]])m.box(.66,.13,.14,0,y,z,y>.3?shade(c,1.4):y>.2?shade(c,1.15):c);return m},
  cokesteel:c=>mb().box(.66,.14,.18,0,.08,-.16,c).box(.66,.14,.18,0,.08,.16,c).box(.18,.14,.66,-.16,.23,0,c).box(.18,.14,.66,.16,.23,0,c).box(.66,.14,.18,0,.38,0,c).box(.12,.16,.2,0,.38,0,'#ff6a3d'),
  plate:c=>{const m=mb().box(.66,.06,.52,0,.05,0,shade(c,.8)).box(.66,.06,.52,.04,.14,.02,c);for(const x of[-.25,.33])for(const z of[-.19,.23])m.cyl(.04,.04,x,.19,z,COL.dark,{s:6});return m},
  circuit:c=>{const m=mb().box(.64,.07,.5,0,.05,0,c).box(.22,.1,.22,-.08,.13,0,COL.blk).box(.13,.09,.1,.2,.12,-.13,COL.blk).cyl(.055,.2,.2,.18,.13,'#3f8fd0',{s:8}).cyl(.055,.2,.06,.18,.15,'#3f8fd0',{s:8});for(let i=0;i<5;i++)m.box(.06,.02,.09,-.24+i*.12,.095,-.22,'#e8c34a');return m.box(.34,.02,.03,.1,.095,.0,'#e8c34a')},
  blacktop:c=>mb().box(.62,.2,.58,0,.11,0,c).box(.12,.02,.22,0,.22,-.15,COL.yel).box(.12,.02,.22,0,.22,.15,COL.yel),
  concrete:c=>mb().box(.66,.34,.14,0,.17,-.14,c).box(.66,.34,.14,0,.17,.14,c).box(.1,.34,.16,-.28,.17,0,c).box(.1,.34,.16,0,.17,0,c).box(.1,.34,.16,.28,.17,0,c),
  quicklime:c=>mb().cyl(.2,.3,0,.16,0,COL.steel,{t:.26,s:10}).tor(.27,.03,0,.31,0,COL.dark,Math.PI/2).sph(.25,0,.28,0,c,{half:1,s:10,h:6}).ico(.09,.06,.52,.03,c),
  cement:c=>mb().box(.34,.52,.24,0,.27,0,c).box(.38,.07,.14,0,.56,0,shade(c,.8)).box(.36,.2,.26,0,.28,0,COL.cream).box(.37,.07,.27,0,.28,0,COL.red),
  bitumen:c=>mb().cyl(.24,.34,0,.18,0,'#3a3f44',{s:12}).cyl(.26,.05,0,.09,0,COL.steel,{s:12}).cyl(.26,.05,0,.28,0,COL.steel,{s:12}).cyl(.22,.08,0,.37,0,c,{s:12}).ico(.11,.04,.42,0,'#5a3a6e'),
  plastic:c=>{const m=mb().box(.6,.06,.46,0,.04,0,c);for(const y of[.18,.32])m.box(.6,.07,.04,0,y,.22,c).box(.6,.07,.04,0,y,-.22,c).box(.04,.07,.46,.29,y,0,c).box(.04,.07,.46,-.29,y,0,c);for(const x of[-.28,.28])for(const z of[-.2,.2])m.box(.07,.36,.07,x,.2,z,c);for(const[x,z]of[[-.13,-.08],[.12,.07],[.02,-.06]])m.sph(.11,x,.16,z,'#8cc4ee',{s:8,h:6});return m},
  wire:c=>mb().cyl(.3,.07,-.2,.3,0,COL.cream,{rz:Math.PI/2,s:14}).cyl(.3,.07,.2,.3,0,COL.cream,{rz:Math.PI/2,s:14}).cyl(.21,.34,0,.3,0,c,{rz:Math.PI/2,s:14}).cyl(.07,.52,0,.3,0,COL.dark,{rz:Math.PI/2,s:8}),
  rubber:c=>{const m=mb().tor(.23,.12,0,.35,0,c).cyl(.13,.1,0,.35,0,COL.steel,{rx:Math.PI/2,s:10});for(let i=0;i<10;i++){const a=i*TAU/10;m.box(.06,.06,.26,Math.cos(a)*.34,.35+Math.sin(a)*.34,0,'#4a4d52',0,0,a)}return m},
  weave:c=>{const m=mb().cyl(.19,.62,0,.2,0,c,{rz:Math.PI/2,s:12}).cyl(.07,.74,0,.2,0,'#b98550',{rz:Math.PI/2,s:8});for(const x of[-.2,0,.2])m.cyl(.195,.06,x,.2,0,'#7fb8ae',{rz:Math.PI/2,s:12});return m.box(.6,.03,.22,0,.015,.24,c)},
  gasket:c=>{const m=mb().tor(.26,.075,0,.09,0,c,Math.PI/2).tor(.12,.045,0,.09,0,c,Math.PI/2);for(let i=0;i<4;i++){const a=i*TAU/4+.78;m.box(.2,.09,.08,Math.cos(a)*.18,.09,Math.sin(a)*.18,c,0,-a)}return m},
  charge:c=>{const m=mb();for(const[y,z]of[[.09,-.1],[.09,.1],[.25,0]])m.cyl(.095,.6,0,y,z,c,{rz:Math.PI/2,s:8});return m.box(.09,.38,.4,0,.17,0,COL.cream).hose([[.3,.25,0],[.4,.42,.05],[.34,.55,.12]],.02).ico(.06,.34,.57,.12,COL.yel)},
  hardbit:c=>{const m=mb().cyl(.15,.2,-.24,.22,0,COL.dark,{rz:Math.PI/2,s:8}).cyl(.24,.48,.1,.22,0,c,{rz:-Math.PI/2,t:.03,s:8});for(let i=0;i<8;i++){const a=i*1.6,x=-.1+i*.05,r=.23-i*.024;m.box(.09,.09,.09,x,.22+Math.cos(a)*r,Math.sin(a)*r,COL.yel,a)}return m},
  steelpipe:c=>{const m=mb();for(const[y,z]of[[.13,-.15],[.13,.15],[.37,0]])m.cyl(.14,.7,0,y,z,c,{rz:Math.PI/2,s:10}).cyl(.09,.72,0,y,z,COL.blk,{rz:Math.PI/2,s:8});return m},
  canister:c=>mb().cyl(.17,.46,0,.25,0,c,{s:12}).sph(.17,0,.48,0,c,{half:1,s:12,h:6}).cyl(.05,.12,0,.68,0,COL.steel,{s:8}).box(.2,.04,.04,0,.73,0,COL.red).cyl(.18,.07,0,.28,0,COL.blk,{s:12}).cyl(.19,.05,0,.04,0,COL.dark,{s:12}),
  motor:c=>{const m=ITEMGEO.motor(c);for(const x of[-.16,-.08,0])m.cyl(.245,.03,x,.25,0,COL.dark,{rz:Math.PI/2,s:12});return m.box(.16,.1,.16,-.05,.49,0,COL.cream)},
  controller:c=>mb().box(.54,.34,.38,0,.19,0,c).box(.56,.07,.4,0,.05,0,COL.teal).box(.26,.16,.03,-.09,.22,.2,'#8fe0c0').cyl(.05,.05,.17,.26,.2,COL.red,{rx:Math.PI/2,s:8}).cyl(.05,.05,.17,.13,.2,COL.yel,{rx:Math.PI/2,s:8}).cyl(.015,.34,.2,.52,-.1,COL.dark,{s:6}).sph(.05,.2,.7,-.1,COL.red,{s:8,h:6}),
  rotor:c=>{const m=mb().cyl(.12,.2,0,.14,0,COL.dark,{s:10}).cyl(.06,.34,0,.22,0,COL.steel,{s:8});for(let i=0;i<7;i++){const a=i*TAU/7;m.box(.3,.04,.15,Math.cos(a)*.24,.14,-Math.sin(a)*.24,c,.5,a)}return m.tor(.4,.03,0,.14,0,c,Math.PI/2)},
};
let metal,glowMat,lampMat,winLit,winDay,LM,ghostOK,ghostNo,beltMat,FM={};
function makeMats(){
  metal=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.35,envMapIntensity:.7});
  glowMat=new THREE.MeshBasicMaterial({color:'#ff8a3c'});winLit=new THREE.MeshBasicMaterial({color:'#ffd27a'});winLit.color.multiplyScalar(1.7);winDay=new THREE.MeshStandardMaterial({color:'#2f5458',roughness:.12,metalness:.6});lampMat=new THREE.MeshBasicMaterial({color:'#fff1cf'});
  LM={on:new THREE.MeshBasicMaterial({color:'#6dff9c'}),idle:new THREE.MeshBasicMaterial({color:'#ffd34d'}),off:new THREE.MeshBasicMaterial({color:'#ff4433'}),dark:new THREE.MeshBasicMaterial({color:'#2a2422'})};
  const g=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.42,depthWrite:false});ghostOK=g('#6fe9e0');ghostNo=g('#ff4a36');
  // one metre of conveyor rubber: grain, a polished track down the middle, moulded chevrons, road dust at the edges
  const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d');let seed=7;const rnd=()=>(seed=(seed*48271)%2147483647)/2147483647;
  x.fillStyle='#2b2d2e';x.fillRect(0,0,256,256);
  for(let i=0;i<7000;i++){const v=25+rnd()*40|0;x.fillStyle=`rgb(${v},${v},${v})`;x.fillRect(rnd()*256,rnd()*256,1+rnd()*2,1+rnd()*2)}
  const wear=x.createLinearGradient(0,0,256,0);for(const[at,c]of[[0,'rgba(132,96,64,.55)'],[.16,'rgba(132,96,64,.12)'],[.5,'rgba(160,160,155,.16)'],[.84,'rgba(132,96,64,.12)'],[1,'rgba(132,96,64,.55)']])wear.addColorStop(at,c);x.fillStyle=wear;x.fillRect(0,0,256,256);
  for(let i=0;i<90;i++){const v=rnd()<.5?10:120;x.fillStyle=`rgba(${v},${v},${v},.13)`;x.beginPath();x.ellipse(rnd()*256,rnd()*256,6+rnd()*22,4+rnd()*14,rnd()*3,0,7);x.fill()}
  for(let v=40;v<256;v+=64){x.fillStyle='#101112';x.fillRect(14,v,228,11);x.fillStyle='#777c7e';x.fillRect(14,v-4,228,4)} // cross cleats: a lit edge over their shadow
  x.lineCap='round';x.lineJoin='round';for(const[dy,w,c]of[[5,17,'#151617'],[0,13,'#4a4e50'],[-4,3,'#6a6e70']]){x.strokeStyle=c;x.lineWidth=w;x.beginPath();x.moveTo(30,184+dy);x.lineTo(128,92+dy);x.lineTo(226,184+dy);x.stroke()}
  for(let i=0;i<60;i++){x.strokeStyle=`rgba(${rnd()<.5?'170,170,165':'10,10,10'},${.12+rnd()*.2})`;x.lineWidth=1;const u=30+rnd()*196,v=rnd()*256;x.beginPath();x.moveTo(u,v);x.lineTo(u+rnd()*6-3,v+8+rnd()*30);x.stroke()}
  x.fillStyle='#141516';x.fillRect(0,0,256,9);x.fillStyle='#55595b';x.fillRect(0,9,256,3); // the vulcanised splice
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;beltMat=new THREE.MeshStandardMaterial({map:t,roughness:.85,side:THREE.DoubleSide});
  for(const k of['crude','residue','fuel'])FM[k]=new THREE.MeshStandardMaterial({color:ITEMS[k].c,roughness:.28,metalness:.3,envMapIntensity:1.2});
  FM.none=new THREE.MeshStandardMaterial({color:'#9aa3a7',roughness:.4,metalness:.4})}
const MC={};
// ---- machines made in Blender (foundry/model-artist). The code-built model stays as the fallback, and its
// part movements drive the Blender parts: parts[i] is the file's name for the code model's part i.
const ASSET={oilgen:{parts:['fan'],win:true},blender:{parts:['stirrer'],win:true},injector:{parts:['wheel']},flare:{},rig:{anim:'rig',win:true,lamp:.5},pump:{anim:'pump',light:[1.45,1.4,1.42],lamp:.34},refinery:{parts:['fan'],light:[-1.75,2.38,-.9],lamp:.55,noGlow:true},hub:{parts:['flag','beacon','turbine'],win:true},miner:{anim:'miner',win:true,lamp:.5},smelter:{anim:'smelter',lamp:.5},burner:{parts:['wheel'],lamp:.5},
  storage:{lamp:.5},tank:{},maker:{anim:'maker',win:true,lamp:.5},assembler:{anim:'assembler'}};
const SLOT_PLAIN={painted_teal:'#2c5a5c',painted_coral:'#a8503a',painted_cream:'#c9c2b0',painted_yellow:'#c09a32',painted_dark:'#34383a',steel:'#8e9498',galvanized:'#a8adaf',rust:'#774028',corrugated:'#9ea3a5',tread:'#85888a',cast_iron:'#4a4744',copper:'#b87352',concrete:'#9d988d',rubber:'#232322',planks:'#8c6c4b',canvas:'#a09272',leather:'#6d4b31',glass:'#35484c',glow_warm:'#ffd27a',glow_green:'#6dff9c',oil:'#0c0a09'};
const slotPlain={};
function slotMat(n){return(typeof pbrSlot==='function'&&pbrSlot(n))||(slotPlain[n]??=new THREE.MeshStandardMaterial({color:SLOT_PLAIN[n]||'#888',vertexColors:true,roughness:n==='oil'?.12:.6,metalness:/steel|galvanized|iron|copper|corrugated|tread/.test(n)?1:0}))}
// each material group is a draw call per shape, so slots that can share a texture become one material
// with the paint colour and the baked occlusion in the vertex colours. Far meshes use paint alone, plus any lamp glow.
const PAINTS=/^(painted_|rubber|leather|canvas|oil)/,METALS=/^(steel|galvanized|tread|cast_iron|copper)$/;
const nearKey=n=>PAINTS.test(n)?'paint':METALS.test(n)?'metal':n,farKey=n=>/^glow/.test(n)?n:'paint';
function keyMat(k){if(k!=='paint'&&k!=='metal')return slotMat(k);
  if(typeof pbrMat!=='function')return slotPlain[k]??=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:k==='metal'?.9:0});
  return k==='paint'?paintMat():pbrMat('metal/steel',{vertexColors:true,dirt:.5,rough:1.5})}
// the paint colour must not tint the bare metal showing through the chips, or every chip turns into a black speck
let machinePaint;
function paintMat(){if(!machinePaint){const m=machinePaint=pbrMat('metal/painted',{vertexColors:true,wear:.16,dirt:.32,own:'machines'}),was=m.onBeforeCompile;
    m.onBeforeCompile=(sh,r)=>{was(sh,r);sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb*=mix(vColor.rgb,vec3(1.),met);')};m.customProgramCacheKey=()=>'machinePaint'}
  return machinePaint}
const tints={};
function tintOf(n,key){return tints[key+n]??=(()=>{const c=new THREE.Color(SLOT_PLAIN[n]||'#888');if(key!=='paint'&&key!=='metal')return[1,1,1];
  if(key==='paint'){const u=/^painted_/.test(n)&&typeof pbrSlot==='function'&&pbrSlot(n).userData.pbr;if(u)c.copy(u.u.pbrTint.value);else c.multiplyScalar(1.55)}
  else{const s=new THREE.Color('#a8acaf');c.setRGB(c.r/s.r,c.g/s.g,c.b/s.b);if(n==='galvanized'||n==='steel')c.multiplyScalar(.72)} // years outdoors: not chrome
  return[Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b)]})()}
// pieces of one node (one per slot) into one geometry with a group for each material in `keys`
function joinPieces(list,keys,keyOf){let nv=0,ni=0;for(const q of list){nv+=q.geometry.attributes.position.count;ni+=q.geometry.index.count}
  const P=new Float32Array(nv*3),N=new Float32Array(nv*3),C=new Uint16Array(nv*3),I=new(nv>65535?Uint32Array:Uint16Array)(ni),g=new THREE.BufferGeometry(),v=new THREE.Vector3(),nm=new THREE.Matrix3();let at=0,ai=0,last=null;
  const at2=q=>keys.indexOf(keyOf(q.material));
  for(const q of[...list].sort((a,b)=>at2(a)-at2(b))){const A=q.geometry.attributes,id=q.geometry.index,key=keyOf(q.material),t=tintOf(q.material,key);nm.getNormalMatrix(q.matrix);
    for(let i=0;i<A.position.count;i++){v.fromBufferAttribute(A.position,i).applyMatrix4(q.matrix).toArray(P,(at+i)*3);v.fromBufferAttribute(A.normal,i).applyMatrix3(nm).normalize().toArray(N,(at+i)*3);const ao=A.color?A.color.getX(i):1;for(let c=0;c<3;c++)C[(at+i)*3+c]=Math.round(ao*t[c]*65535)}
    for(let i=0;i<id.count;i++)I[ai+i]=id.getX(i)+at;
    if(last&&last.materialIndex===at2(q))last.count+=id.count;else{g.addGroup(ai,id.count,at2(q));last=g.groups[g.groups.length-1]}
    at+=A.position.count;ai+=id.count}
  g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('color',new THREE.BufferAttribute(C,3,true));g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingSphere();return g}
// {body:{geo,far,mat}, p_beam:{...}}: near and far share one material list, so changing detail only swaps geometry
// ---- working cycles. Every machine that animates has one clock per building: how far it is run up
// (b.spin, 0..1) and where it is in its cycle (p, 0..1). p follows the recipe, so a slow recipe is a slow
// machine; machines with no recipe keep their own time. Parts are placed from p, never nudged.
const EASE={io:x=>x*x*(3-2*x),in:x=>x*x,out:x=>1-(1-x)*(1-x),back:x=>1+2.7*Math.pow(x-1,3)+1.7*Math.pow(x-1,2),lin:x=>x};
// keys [p, value, ease into this key]; holds the first and last value outside them
function K(p,keys){let a=keys[0];if(p<=a[0])return a[1];for(let i=1;i<keys.length;i++){const z=keys[i];if(p<=z[0])return a[1]+(z[1]-a[1])*EASE[z[2]||'io']((p-a[0])/(z[0]-a[0]));a=z}return a[1]}
// R: {period (seconds, only for machines with no b.prog), beats:[[p,kind]]}
function cycle(b,t,on,dt,R){const a=b.an$||(b.an$={p:0,v:0});if(a.t===t)return a;a.t=t;
  const v=a.v=b.spin??clamp(a.v+(on?dt/.8:-dt/1.5),0,1),was=a.p;
  a.p=R.period||b.prog===undefined?(was+dt*v/(R.period||4))%1:clamp(b.prog,0,.999);
  if(b.spin!==undefined&&v>.2&&a.p!==was&&R.beats&&Math.hypot(b.x-pl.x,b.y-pl.y,b.z-pl.z)<40)for(const[x,kind]of R.beats)
    if(a.p>was?was<x&&a.p>=x:was-a.p>.5&&(x>was||x<=a.p))fire('beat',b,kind);
  return a}
const rigY=p=>K(p,[[0,0],[.05,.1,'out'],[.1,0,'in'],[.5,-1.25,'lin'],[.6,-1.25],[.63,-1.33],[.68,-1.25],[.86,.12],[.9,-.05,'out'],[.95,0]]);
const pumpPh=p=>TAU*p+.55*Math.sin(TAU*p);
// [node name, resting place, place(o,p,v,dt,a)] -> model parts
const moving=(R,list)=>list.map(([n,pos,f])=>({n,pos,tick(o,t,on,dt,b){const a=cycle(b,t,on,dt,R);f(o,a.p,a.v,dt,a)}}));
const shown=(o,k,x=k,y=k,z=k)=>{if(o.visible=k>.03)o.scale.set(x,y,z)};
const ANIM={
  // drill rig: grind the string down, stop, the wrench breaks the joint, the winch hauls it back up, the wrench makes it, spin up.
  // The first part must stay the drill: fluids.js shakes it at the strike.
  rig:moving({period:6,beats:[[.1,'hit'],[.3,'hit'],[.56,'clunk'],[.64,'clunk'],[.86,'clunk'],[.93,'hiss']]},[
    ['drill',[0,5.4,0],(o,p,v,dt)=>{o.position.y=5.4+rigY(p)+(p>.1&&p<.5?Math.sin(p*230)*.018*v:0);o.rotation.y+=dt*v*K(p,[[0,1.5],[.1,9],[.48,9],[.54,0],[.93,0],[1,1.5]])}],
    ['cable',[0,11,0],(o,p)=>{const low=9.4+rigY(p);o.scale.y=12.5-low;o.position.y=(12.5+low)/2}],
    ['tongs',[1.15,1.4,-.35],(o,p)=>{o.rotation.y=K(p,[[.5,-1.3],[.58,0,'back'],[.6,0],[.65,.28,'out'],[.69,0],[.75,-1.3],[.86,-1.3],[.9,0,'back'],[.94,-.28,'in'],[.995,-1.3]])}],
    ['sheave',[0,12.75,0],(o,p)=>{o.rotation.x=rigY(p)*5}],
    ['drum',[-.55,.72,-1.6],(o,p)=>{o.rotation.x=rigY(p)*7}],
    ['mudwheel',[-.48,.5,1.85],(o,p)=>{o.rotation.x=TAU*7*Math.min(p,.55)}],
    ['piston',[-.75,.86,1.85],(o,p)=>{o.position.x=-.75+Math.sin(TAU*7*Math.min(p,.55))*.2}]]),
  // pumpjack: the counterweights drag up the back and fall through, so the stroke is slow up and quick down
  pump:moving({period:3.2,beats:[[.28,'hiss'],[.75,'clunk']]},[
    ['beam',[0,3.4,0],(o,p)=>{o.rotation.z=Math.sin(pumpPh(p))*.22}],
    ['rod',[-1.75,1.9,0],(o,p)=>{o.position.y=1.75-Math.sin(Math.sin(pumpPh(p))*.22)*1.9}],
    ['crank',[1.1,1.65,0],(o,p)=>{o.rotation.z=pumpPh(p)}],
    ['pit',[1.3,2.5,0],(o,p)=>{const h=pumpPh(p),a=Math.sin(h)*.22,ax=1.1+Math.cos(h)*.55,ay=1.65+Math.sin(h)*.55,bx=Math.cos(a)*1.45-Math.sin(a)*.1,by=3.4+Math.sin(a)*1.45+Math.cos(a)*.1;
      o.position.set((ax+bx)/2,(ay+by)/2,0);o.scale.y=Math.hypot(bx-ax,by-ay);o.rotation.z=Math.atan2(ax-bx,by-ay)}]]),
  // quarry drill: the auger is hauled up, dropped, ground in; the shaft pumps through the roof; a lump is shaken down the chute
  miner:moving({beats:[[.34,'hit'],[.6,'clunk'],[.95,'clunk']]},[
    ['drill',[0,.7,0],(o,p,v,dt)=>{o.position.y=K(p,[[0,.55],[.22,1.18,'io'],[.27,1.2],[.34,.42,'in'],[.39,.58,'out'],[.44,.46,'in'],[.8,.34,'lin'],[1,.55]]);
      o.rotation.y+=dt*v*K(p,[[0,2],[.22,4],[.33,16],[.78,13],[.9,2]])}],
    ['stem',[0,5.12,0],(o,p,v)=>{o.position.y=5.12+.75*K(p,[[0,.2],[.22,1,'io'],[.27,1.04],[.34,0,'in'],[.39,.18,'out'],[.44,.05,'in'],[.8,0],[1,.2]]);
      o.rotation.y=p*TAU*2}],
    ['chute',[1,1,0],(o,p,v)=>{const q=K(p,[[.5,0],[.6,1],[.9,1],[.98,0]])*v;o.position.set(1+Math.sin(p*150)*.035*q,1+Math.abs(Math.sin(p*150))*.035*q,0)}],
    ['lump',[.5,1.15,0],(o,p)=>{const q=K(p,[[.62,0],[.95,1,'in']]),x=.45+1.35*q;o.position.set(x,1.14-(x-1)*.19+.05*Math.abs(Math.sin(q*14)),0);
      o.rotation.z=-q*5;shown(o,K(p,[[.56,0],[.62,1,'back']])*(p<.965?1:0))}]]),
  // fitting shop: the shuttle brings a part, the table indexes, three arms pinch it twice, the welder swings in, it leaves
  assembler:moving({beats:[[.17,'clunk'],[.33,'press'],[.49,'press'],[.62,'spark'],[.72,'spark']]},[
    ['loader',[-1.9,1.62,0],(o,p)=>{o.position.x=K(p,[[0,-1.9],[.15,-.72,'io'],[.19,-.72],[.32,-1.9]])}],
    ['table',[0,1.35,0],(o,p)=>{o.rotation.y=TAU/3*(K(p,[[.1,0],[.24,1,'back']])+K(p,[[.54,0],[.64,1,'back']])+K(p,[[.82,0],[.95,1,'back']]))}],
    ['arms',[0,3.75,0],(o,p)=>{const g=K(p,[[.24,0],[.29,-.25],[.33,1,'in'],[.4,1],[.44,.3],[.49,1,'in'],[.53,1],[.62,0,'back']]);
      o.position.y=3.75-.36*g;o.scale.set(1-.38*g,1,1-.38*g);o.rotation.y=K(p,[[.36,0],[.4,.22,'back'],[.53,.22],[.66,0]])}],
    ['welder',[1.75,2.15,1.3],(o,p,v)=>{o.rotation.y=K(p,[[.5,-1.25],[.6,0,'back'],[.78,0],[.9,-1.25]]);
      o.position.y=2.15+(p>.6&&p<.77?Math.sin(p*190)*.025*v:0)}],
    ['spark',[.28,1.74,.2],(o,p,v)=>{const f=p>.61&&p<.77&&v>.5?.6+.6*Math.abs(Math.sin(p*230)):0;o.rotation.y=p*97;shown(o,f*2.2)}],
    ['gadget',[0,1.43,0],(o,p)=>{const q=K(p,[[.83,0],[.98,1,'in']]);o.position.set(2.5*q,1.43-.2*q+.12*Math.sin(q*Math.PI),0);
      o.rotation.y=K(p,[[.54,0],[.64,Math.PI/2,'back'],[.8,Math.PI/2],[.84,0]]);shown(o,p>=.16&&p<.985?1:0,1.45,1.45*K(p,[[.16,.5],[.33,.6],[.35,1,'back']]),1.45)}]]),
  // machine shop: a hot billet is rammed in, tapped to shape, the head winds up high and slams, the part is pushed on
  maker:moving({beats:[[.3,'press'],[.65,'press']]},[
    ['press',[0,2.5,0],(o,p)=>{o.position.y=K(p,[[.1,2.5],[.22,2.68],[.3,2.05,'in'],[.35,2.2,'out'],[.39,2.12],[.55,2.95,'back'],[.59,2.95],[.65,1.98,'in'],[.69,2.09,'out'],[.73,2.02],[.77,2.02],[.91,2.5]])}],
    ['flywheel',[-.7,2.3,-1.5],(o,p,v,dt)=>{o.rotation.z+=dt*v*(1.5+9*K(p,[[.4,0],[.56,.35],[.65,1,'in'],[.85,0]]))}],
    ['feed',[-1.7,1.6,0],(o,p)=>{o.position.x=K(p,[[0,-1.7],[.17,-.52,'io'],[.2,-.52],[.3,-1.7]])}],
    ['billet',[-1.2,1.5,0],(o,p)=>{o.position.x=K(p,[[0,-1.28],[.17,0,'io']]);const sq=K(p,[[.29,0],[.31,.3,'out'],[.64,.3],[.66,.75,'out']]);
      shown(o,p>.01&&p<.66?1:0,1+sq*.35,1-sq*.6,1+sq*.5)}],
    ['piece',[0,1.5,0],(o,p)=>{o.position.x=1.75*K(p,[[.82,0],[.98,1,'in']]);shown(o,p>=.66&&p<.985?1:0,1,1,1)}]]),
  // furnace: the skip hauls ore up and tips it, the stack lid puffs, the tap gate lifts, metal runs, the ingot leaves
  smelter:moving({beats:[[.4,'clunk'],[.46,'hiss'],[.66,'pour'],[.93,'clunk']]},[
    ['wheel',[-1.93,1.3,1.15],(o,p,v,dt)=>{o.rotation.x+=dt*v*(4+10*K(p,[[.05,0],[.35,1],[.55,1],[.85,0]]))}],
    ['skip',[-2.17,1.72,0],(o,p)=>{const h=K(p,[[0,0],[.04,-.03],[.34,1],[.48,1],[.76,0,'io'],[.8,.035,'out'],[.85,0,'in']]);
      o.position.set(-2.17+.97*h,1.72+2.5*h,0);o.rotation.z=-K(p,[[.33,0],[.42,1.9,'back'],[.48,1.9],[.56,0]])}],
    ['flap',[.56,5.24,0],(o,p)=>{o.rotation.z=-K(p,[[.42,0],[.49,1.15,'out'],[.56,.3,'in'],[.62,.75,'out'],[.72,0,'in'],[.76,.16,'out'],[.8,0,'in']])}],
    ['gate',[1.166,1.5,1.166],(o,p)=>{o.position.y=1.5+.36*K(p,[[.5,0],[.56,-.14],[.66,1,'back'],[.86,1],[.93,0,'in'],[.96,.12,'out'],[.99,0,'in']])}],
    ['pour',[1,1.2,0],(o,p)=>{const w=K(p,[[.63,0],[.68,1.35,'out'],[.73,.8],[.78,1.1],[.86,0]]);o.position.set(1.17,1.36,1.17);shown(o,w,w,1,w)}],
    ['ingot',[1,.9,0],(o,p)=>{const g=K(p,[[.66,0],[.84,1,'out']]);const q=K(p,[[.87,0],[.995,1,'in']]);o.position.set(1.3+.65*q,.8+.15*Math.sin(q*Math.PI),1.3-1.05*q);shown(o,p<.995?g:0,1,g,1)}]])
};
function assetMachine(key,lv=0){const A=assetModel('machines/'+key);if(!A)return null;const nodes={};
  for(const n in A){const base=n.replace(/\.\d+$/,''),far=base==='far'||base.startsWith('pf_');let k=base.replace(/^pf_/,'p_').replace(/^far$/,'body');
    const up=/^p_lv(\d+)$/.exec(k);if(up){if(+up[1]>lv)continue;k='body'} // base camp: what each milestone adds joins the body
    const o=nodes[k]??={keys:[],near:[],far:[]};o[far?'far':'near'].push(A[n]);const m=(far?farKey:nearKey)(A[n].material);if(!o.keys.includes(m))o.keys.push(m)}
  if(!nodes.body?.near.length)return null;const out={};for(const k in nodes){const o=nodes[k],geo=joinPieces(o.near,o.keys,nearKey);out[k]={geo,far:o.far.length?joinPieces(o.far,o.keys,farKey):geo,mat:o.keys.map(keyMat)}}return out}
// yard clutter for the Factory Engineer: clutter(name) -> {geo, far, mat, size:[w,h,d]}, origin at ground centre,
// mat matches geo.groups; null until the assets are in. Shared and cached: do not dispose.
const CLUTTER=['pallet','pallets','drum','drums','drum_down','reel','toolbox','hose','crate','bags','bucket','pipes'];
const clutterKey=n=>METALS.test(n)?'metal':n==='planks'?n:'paint',clutterMade={};
function clutter(name){if(clutterMade[name])return clutterMade[name];const A=assetModel('machines/clutter');if(!A)return null;
  const near=[],far=[],keys=[];for(const n in A){const base=n.replace(/\.\d+$/,''),f=base.startsWith('pf_');if(base.slice(f?3:2)!==name)continue;(f?far:near).push(A[n]);const k=clutterKey(A[n].material);if(!keys.includes(k))keys.push(k)}
  if(!near.length)return null;
  const home=g=>(g.translate(-5*CLUTTER.indexOf(name),0,0),g.computeBoundingSphere(),g); // the file stands them 5 m apart, in CLUTTER order
  const geo=home(joinPieces(near,keys,clutterKey));geo.computeBoundingBox();const b=geo.boundingBox;
  return clutterMade[name]={geo,far:far.length?home(joinPieces(far,keys,clutterKey)):geo,mat:keys.map(keyMat),size:[b.max.x-b.min.x,b.max.y,b.max.z-b.min.z]}}
hook('assets',()=>{for(const k in MC)delete MC[k]});
function model(type){if(MC[type]&&(type!=='hub'||MC.hub.lv===game.mile))return MC[type];const d=BUILD[type],m=MODELS[type](d),F=ASSET[type],A=F&&assetMachine(type,m.lv);
  if(A){if(F.win&&m.geo.w)m.win=m.geo.w.geo();else delete m.win;m.geo=A.body.geo;m.far=A.body.far;m.mat=A.body.mat;m.light=F.light||m.light;m.lamp=F.lamp;if(F.noGlow)delete m.glow;(F.parts||[]).forEach((n,i)=>{const a=A['p_'+n],p=m.parts[i];if(!p)return;if(a){p.geo=a.geo;p.far=a.far;p.mat=a.mat}else p.geo=p.geo.geo()});if(F.anim)m.parts=ANIM[F.anim].flatMap(q=>{const a=A['p_'+q.n];return a?[{pos:q.pos,tick:q.tick,geo:a.geo,far:a.far,mat:a.mat}]:[]});m.asset=true;return MC[type]=m}
  if(d.w>.5&&type!=='pjunc')for(const p of d.ports)m.geo.port(p,d.w<=2);
  if(d.pw&&(d.mw||d.gen)&&type!=='lamp'){const[x,y,z]=d.pw;m.geo.cyl(.055,y-.1,x,(y-.1)/2,z,COL.mid,{s:6}).box(.36,.07,.1,x,y-.14,z,COL.dark).cyl(.07,.14,x,y-.02,z,COL.cream,{s:8})}
  if(type==='pjunc')for(const p of d.ports)m.geo.cyl(.32,.2,p.x*.9,p.y,p.z*.9,COL.steel,p.dir%2?{rx:Math.PI/2}:{rz:Math.PI/2}).cyl(.36,.08,p.x*.96,p.y,p.z*.96,COL.yel,p.dir%2?{rx:Math.PI/2}:{rz:Math.PI/2}).cyl(.2,.04,p.x*1.05,p.y,p.z*1.05,COL.blk,p.dir%2?{rx:Math.PI/2}:{rz:Math.PI/2});
  if(m.geo.w)m.win=m.geo.w.geo();m.geo=m.geo.geo(true);m.far=farGeo(m.geo);for(const p of m.parts||[])p.geo=p.geo.geo();return MC[type]=m}
const IG={};const itemGeo=id=>IG[id]||(IG[id]=(ITEM1[id]||ITEMGEO[ITEMS[id].s])(ITEMS[id].c).geo().scale(1.15,1.15,1.15));
// Hermite curve between two ports
function curve(a,da,b,db,n){const L=a.distanceTo(b),k=L*.9,N=n||Math.max(3,Math.ceil(L/.6)),o=[];for(let i=0;i<=N;i++){const t=i/N,t2=t*t,t3=t2*t,A=2*t3-3*t2+1,B=t3-2*t2+t,C=-2*t3+3*t2,D=t3-t2;
  o.push(new THREE.Vector3(A*a.x+B*k*da.x+C*b.x+D*k*db.x,A*a.y+B*k*da.y+C*b.y+D*k*db.y,A*a.z+B*k*da.z+C*b.z+D*k*db.z))}return o}
function cum(pts){const l=[0];for(let i=1;i<pts.length;i++)l.push(l[i-1]+pts[i].distanceTo(pts[i-1]));return l}
function ribbon(pts,len){const P=[],U=[],I=[],R=[],RC=[];const s=pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],x=b.x-a.x,z=b.z-a.z,l=Math.hypot(x,z)||1;return[-z/l,x/l]});
  pts.forEach((p,i)=>{for(const k of[-.5,.5]){P.push(p.x+s[i][0]*k,p.y,p.z+s[i][1]*k);U.push(k+.5,len[i])}if(i){const j=i*2;I.push(j-2,j-1,j,j-1,j+1,j)}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();
  // the frame: a painted channel each side (yellow lip), bearing caps for the rollers, legs where it stands clear of the ground
  const lin=(c,k=1.55)=>{const o=new THREE.Color(c);return[Math.min(1,o.r*k),Math.min(1,o.g*k),Math.min(1,o.b*k)]},lip=lin('#c89a24'),rail=lin('#79817f'),web=lin('#4b5254'),leg=lin('#3c4244'),cap=lin('#41474a');
  const tri=(c,...v)=>{for(const q of v){R.push(q[0],q[1],q[2]);RC.push(...c)}};
  const prof=k=>[[k*.5,.1],[k*.63,.1],[k*.63,.055],[k*.565,.055],[k*.565,-.17],[k*.63,-.17],[k*.63,-.22],[k*.5,-.22]],tone=[lip,lip,rail,web,rail,rail,leg,leg];
  for(let i=1;i<pts.length;i++)for(const k of[-1,1]){const q=prof(k);for(let e=0;e<8;e++){const f=(e+1)%8,at=(j,v)=>[pts[j].x+s[j][0]*v[0],pts[j].y+v[1],pts[j].z+s[j][1]*v[0]],A=at(i-1,q[e]),B=at(i-1,q[f]),C=at(i,q[f]),D=at(i,q[e]);
    k>0?tri(tone[e],A,D,B,B,D,C):tri(tone[e],A,B,D,B,C,D)}}
  // a box by centre and three half-axes
  const box=(c,o,u,v,w)=>{const P=(i,j,k)=>[o[0]+i*u[0]+j*v[0]+k*w[0],o[1]+i*u[1]+j*v[1]+k*w[1],o[2]+i*u[2]+j*v[2]+k*w[2]];
    for(const[n,a,b]of[[u,v,w],[v,w,u],[w,u,v]])for(const d of[-1,1]){const F=(x,y)=>[0,1,2].map(h=>o[h]+d*n[h]+x*a[h]+y*b[h]),A=F(-1,-1),B=F(1,-1),C=F(1,1),D=F(-1,1);d>0?tri(c,A,B,C,A,C,D):tri(c,A,C,B,A,D,C)}};
  const along=(d,f)=>{let i=1;while(i<pts.length-1&&len[i]<d)i++;const a=pts[i-1],b=pts[i],t=Math.max(0,Math.min(1,(d-len[i-1])/(len[i]-len[i-1]||1))),x=b.x-a.x,z=b.z-a.z,l=Math.hypot(x,z)||1,fw=[x/l,0,z/l];f(a.x+x*t,a.y+(b.y-a.y)*t,a.z+z*t,fw,[fw[2],0,-fw[0]])},total=len[len.length-1];
  for(let d=.4;d<total-.2;d+=.9)along(d,(x,y,z,fw,sd)=>{for(const k of[-1,1])box(cap,[x+sd[0]*k*.6,y-.058,z+sd[2]*k*.6],[sd[0]*.04,0,sd[2]*.04],[0,.04,0],[fw[0]*.04,0,fw[2]*.04])});
  if(typeof surf==='function'){const n=Math.floor(total/2.6);for(let j=1;j<=n;j++)along(total*j/(n+1),(x,y,z,fw,sd)=>{const gap=y-.22-surf(x,z);if(gap<.2||gap>3.5)return;const h=gap/2+.08,my=y-.22-gap/2-.08;
    for(const k of[-1,1]){const X=x+sd[0]*k*.54,Z=z+sd[2]*k*.54;box(leg,[X,my,Z],[sd[0]*.045,0,sd[2]*.045],[0,h,0],[fw[0]*.055,0,fw[2]*.055]);box(rail,[X,y-.22-gap+.02,Z],[sd[0]*.12,0,sd[2]*.12],[0,.025,0],[fw[0]*.14,0,fw[2]*.14])}
    box(leg,[x,y-.3,z],[sd[0]*.54,0,sd[2]*.54],[0,.045,0],[fw[0]*.035,0,fw[2]*.035])})}
  const r=new THREE.BufferGeometry();r.setAttribute('position',new THREE.Float32BufferAttribute(R,3));r.setAttribute('color',new THREE.Float32BufferAttribute(RC,3));r.computeVertexNormals();return[g,r]}
const tube=(pts,r,s=10)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),Math.max(4,pts.length),r,s);
