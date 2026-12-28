// Model Artist: models for buildings other roles add.
// ---- Factory Engineer's buildings
MODELS.lift=()=>{const m=mb().box(1.6,.3,1.6,0,.15,0,COL.dark).box(1.5,.16,1.5,0,1.9,0,COL.cream);for(const a of[-.68,.68])for(const b of[-.68,.68])m.box(.15,1.7,.15,a,1.05,b,COL.yel);
  for(const s of[-1,1])m.box(1.2,1.2,.08,0,1.05,s*.66,COL.teal).stripes(1.2,.18,0,.55,s*.72,s>0?1:3).vent(.6,.3,0,1.3,s*.71,s>0?1:3,3);return{geo:m.cyl(.24,1.0,0,2.1,0,COL.dark,{rx:Math.PI/2,s:10}).cyl(.28,.1,0,2.1,.5,COL.red,{rx:Math.PI/2,s:10}).cyl(.28,.1,0,2.1,-.5,COL.red,{rx:Math.PI/2,s:10})}};
MODELS.sorter=()=>{const m=junction('#1f6b6d','split');for(const[x,z,c]of[[.6,0,'#ffb13d'],[0,.6,'#57e08d'],[0,-.6,'#6fd3ff']])m.cyl(.13,.22,x,1.83,z,c,{s:8});return{geo:m.box(.5,.28,.34,0,1.98,0,COL.yel).cyl(.05,.25,0,2.2,0,COL.dark,{s:6}).sph(.11,0,2.35,0,COL.red,{s:8,h:6})}};
MODELS.pmerger=()=>({geo:junction('#d9502f','merge').box(.9,.12,.22,-.3,1.82,0,COL.yel).box(.22,.3,.22,-.62,1.9,0,COL.yel).cyl(.1,.2,-.62,2.15,0,COL.red,{s:8})});
MODELS.outlet=()=>({geo:mb().box(.62,.62,.12,0,0,-.22,COL.teal).box(.46,.46,.08,0,0,-.13,COL.cream).cyl(.15,.22,0,0,0,COL.dark,{rx:Math.PI/2,s:10}).cyl(.1,.12,0,0,.12,COL.cop,{rx:Math.PI/2,s:8}).tor(.19,.035,0,0,-.06,COL.yel).stripes(.5,.09,0,-.27,-.15,1)});
// the lift's stretched column has no vertex colours of its own: paint it
hook('boot',()=>{if(typeof facCol==='undefined')return;const P=facCol.attributes.position,c=[],a=new THREE.Color(COL.steel),b=new THREE.Color(COL.mid);for(let i=0;i<P.count;i++){const k=Math.atan2(P.getZ(i),P.getX(i))%1.2>.5?b:a;c.push(k.r,k.g,k.b)}facCol.setAttribute('color',new THREE.Float32BufferAttribute(c,3))});
// ---- Oil Engineer's buildings (ports stay where fluids.js puts them)
const propWheel=r=>{const w=mb().tor(r,.06,0,0,0,COL.red,Math.PI/2).cyl(.08,.12,0,0,0,COL.dark,{s:8});for(let i=0;i<3;i++)w.box(r*2,.05,.07,0,0,0,COL.red,0,i*Math.PI/3);return w};
MODELS.injector=()=>{const m=mb().plinth(3,3).stain(.7,.15,-.8,.3,91).cyl(.75,.4,0,.35,0,COL.dark,{s:12}).cyl(.34,3.1,0,1.9,0,COL.steel,{s:12});for(const y of[.9,2.2,3.4])m.cyl(.46,.14,0,y,0,y===2.2?COL.yel:COL.dark,{s:12});
  for(const a of[-.62,.62])m.bar([a*1.6,.15,-a],[a*.4,3.3,0],.12,COL.red);m.box(1.15,.95,.95,.6,.68,.75,COL.teal).panel(.75,.55,.6,.68,1.25,1,COL.cream).vent(.55,.4,1.2,.68,.75,0,3).gauge(.2,.6,1.45,1.2,1).hose([[.6,1.15,.75],[.7,2.4,.6],[.15,2.8,.3]],.11,COL.cop).hose([[-1.2,1.2,0],[-.9,1.9,.3],[-.3,1.6,.1]],.13,COL.steel);
  return{geo:m.cyl(.14,1.4,0,4.1,0,COL.red,{s:8}).stripes(2.6,.22,0,.3,1.54,1),light:[.6,1.3,.3],parts:[{geo:propWheel(.6),pos:[0,4.8,0],tick(o,t,on,dt){if(on)o.rotation.y+=dt*4}}]}};
MODELS.gastap=()=>{const m=mb().plinth(3,3).cyl(.65,.55,0,.45,0,COL.red,{s:12}).cyl(.72,.12,0,.75,0,COL.dark,{s:12}).cyl(.3,2.9,0,2.2,0,COL.cream,{s:12});for(const y of[1.3,2.4,3.3])m.cyl(.44,.13,0,y,0,COL.steel,{s:12});
  m.box(1.9,.3,.3,0,2.4,0,COL.cream);for(const x of[-.95,.95])m.cyl(.24,.4,x,2.4,0,COL.yel,{rz:Math.PI/2,s:10});m.cyl(.3,.8,0,4.0,0,COL.red,{t:.2,s:10}).sph(.28,0,4.45,0,COL.yel,{s:10,h:6}).tor(.34,.05,0,1.75,.42,COL.red).box(.68,.05,.05,0,1.75,.42,COL.red).box(.05,.68,.05,0,1.75,.42,COL.red).tor(.34,.05,0,2.85,.42,COL.red).box(.68,.05,.05,0,2.85,.42,COL.red).box(.05,.68,.05,0,2.85,.42,COL.red).gauge(.24,.45,3.3,.4,1,1.1).hose([[0,2.3,0],[.8,2.1,0],[1.0,1.2,0],[1.5,1.2,0]],.17,COL.steel).stripes(2.6,.22,0,.3,1.54,1).stripes(2.6,.22,0,.3,-1.54,3);
  for(const a of[-1,1])m.bar([a*1.2,.15,-1.1],[a*.25,2.2,-.2],.1,COL.mid);return{geo:m,light:[0,4.75,0]}};
MODELS.booster=()=>{const m=mb().box(2,.3,2,0,.15,0,COL.conc).box(1.6,.22,1.3,0,.42,0,COL.dark).box(.3,.5,.9,-.4,.72,0,COL.mid).box(.3,.5,.9,.4,.72,0,COL.mid).cyl(.55,1.1,0,1.2,0,COL.teal,{rz:Math.PI/2,s:14});for(const x of[-.33,0,.33])m.cyl(.62,.1,x,1.2,0,x?COL.yel:COL.steel,{rz:Math.PI/2,s:14});
  m.box(.55,.42,.55,-.1,1.78,0,COL.red).gauge(.14,-.1,1.8,.29,1).hose([[.15,1.85,-.2],[.5,2.0,-.5],[.45,1.3,-.6]],.07).stripes(1.9,.18,0,.16,1.02,1).stripes(1.9,.18,0,.16,-1.02,3);
  const f=mb().cyl(.3,.08,0,0,0,COL.dark,{rx:Math.PI/2,s:12});for(let i=0;i<3;i++)f.box(.08,.72,.07,0,0,.04,COL.cream,0,0,i*Math.PI/3);
  return{geo:m,light:[0,2.1,0],parts:[{geo:f,pos:[0,1.2,.66],tick(o,t,on,dt){if(on)o.rotation.z+=dt*9}}]}};
MODELS.valve=()=>({geo:mb().box(.6,.3,.6,0,.15,0,COL.conc).cyl(.16,.9,0,.7,0,COL.mid,{s:10}).sph(.4,0,1.2,0,COL.teal,{s:12,h:8}).cyl(.43,.12,0,1.2,0,COL.steel,{s:12}).cyl(.14,.25,0,1.62,0,COL.yel,{s:8}).cyl(.06,.5,0,1.8,0,COL.steel,{s:6}),
  parts:[{geo:propWheel(.42),pos:[0,2.05,0],tick(o,t,on,dt,b){o.rotation.y+=((b.shut?Math.PI*1.5:0)-o.rotation.y)*Math.min(1,dt*6);o.position.y=b.shut?1.88:2.05}}]});
MODELS.sump=()=>{const m=mb().box(2,.3,2,0,.15,0,COL.mid).stain(-.2,.31,.5,.45,93).cyl(.55,1.15,-.3,.87,0,COL.red,{s:14}).cyl(.6,.12,-.3,.45,0,COL.dark,{s:14}).cyl(.62,.14,-.3,1.48,0,COL.yel,{s:14}).cyl(.3,.25,-.3,1.65,0,COL.dark,{s:10}).box(.75,.7,.85,.48,.65,0,COL.teal).vent(.55,.4,.87,.68,0,0,3).gauge(.15,-.3,1.0,.57,1).hose([[-.3,1.7,0],[-.6,2.0,.5],[-.7,1.1,.95],[-.7,.25,.95]],.13,COL.blk).hose([[.0,1.4,0],[.6,1.6,.1],[.9,1.2,0]],.13,COL.steel).stripes(1.9,.18,0,.16,1.02,1);
  return{geo:m,light:[.48,1.12,.2],parts:[{geo:mb().box(.5,.07,.1,0,0,0,COL.cream).box(.1,.07,.5,0,0,0,COL.cream),pos:[-.3,1.83,0],tick(o,t,on,dt){if(on)o.rotation.y+=dt*10}}]}};
// ---- Production Planner's blender
MODELS.blender=d=>{const m=mb().plinth(5,4).stain(1.4,.15,1.4,.45,95).cyl(1.5,.35,0,.35,0,COL.dark,{s:16});for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;m.bar([Math.sin(a)*1.55,.2,Math.cos(a)*1.55],[Math.sin(a)*1.15,1.7,Math.cos(a)*1.15],.2,COL.mid)}
  // mixing vat, cream lid, feed hopper and drive
  m.cyl(1.3,2.2,0,2.0,0,COL.teal,{s:16});for(const y of[1.05,2.0,2.95])m.cyl(1.36,.13,0,y,0,COL.steel,{s:16});m.cyl(1.42,.18,0,3.15,0,COL.dark,{s:16}).cyl(1.3,.6,0,3.5,0,COL.cream,{t:.55,s:16}).cyl(.42,.55,0,4.0,0,COL.red,{s:12}).cyl(.5,.12,0,4.3,0,COL.yel,{s:12});
  m.cyl(.3,.7,.85,3.8,-.6,COL.steel,{t:.55,s:10}).rod([.85,3.5,-.6],[.6,3.1,-.45],.16,COL.steel);
  m.box(.9,1.2,1.1,-1.75,.8,1.2,COL.red).panel(.7,.6,-1.75,.85,1.76,1,COL.cream).vent(.6,.4,-2.2,.9,1.2,2).gauge(.2,0,2.4,1.33,1,.6).gauge(.16,.55,2.35,1.24,1,-.7).win(.5,.4,-.6,2.35,1.22,1).win(.7,.4,0,2.35,-1.3,3).stripes(1.4,.22,0,1.5,1.32,1).stripes(1.4,.22,0,1.5,-1.32,3);
  m.hose([[-1.75,1.4,1.2],[-1.8,2.8,.9],[-1.1,3.3,.4]],.12,COL.cop).hose([[1.25,2.6,.3],[1.9,2.3,.7],[1.85,1.0,1.1],[1.2,.45,1.2]],.13,COL.steel).ladder(0,.2,3.1,-1.45,3);
  const s=mb().cyl(.09,.9,0,0,0,COL.steel,{s:8}).tor(.55,.06,0,.35,0,COL.yel,Math.PI/2);for(let i=0;i<3;i++)s.box(1.15,.06,.09,0,.35,0,COL.cream,0,i*Math.PI/3);
  return{geo:m,light:[1.2,3.55,1.0],smoke:[.85,4.3,-.6],parts:[{geo:s,pos:[0,4.45,0],tick(o,t,on,dt){if(on)o.rotation.y+=dt*3}}]}};
