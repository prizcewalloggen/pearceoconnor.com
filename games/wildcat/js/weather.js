// Render Engineer: weather. A mood, never a nuisance: an occasional dust storm, rarer rain that leaves the rock wet,
// and heat shimmer at midday. Public: wx.dust, wx.rain, wx.wet (0..1, for sound), wx.force(kind, seconds),
// wx.calm=true switches the shimmer off (reduce motion).
const wx={kind:'clear',t:420,dust:0,rain:0,wet:0,calm:false};
(()=>{
const FIRST=420,GAP=[420,780],LAST={dust:75,rain:60};
wx.force=(kind,sec)=>{wx.kind=kind;wx.t=sec??LAST[kind]??GAP[0]};
// a box of specks that follows the camera; all motion is done in the shader
function field(count,w,h,size,verts,vertex,frag,lines){
  const g=new THREE.BufferGeometry(),p=new Float32Array(count*verts*3),end=new Float32Array(count*verts);
  for(let i=0;i<count;i++){const x=Math.random()*w,y=Math.random()*h,z=Math.random()*w;for(let v=0;v<verts;v++){p.set([x,y,z],(i*verts+v)*3);end[i*verts+v]=v}}
  g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('end',new THREE.BufferAttribute(end,1));
  const u={cam:{value:new THREE.Vector3()},t:{value:0},k:{value:0},col:{value:new THREE.Color()},box:{value:new THREE.Vector3(w,h,w)},px:{value:size}};
  const m=new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:'attribute float end;uniform vec3 cam,box;uniform float t,k,px;varying float a;\n'+vertex,fragmentShader:'uniform vec3 col;uniform float k;varying float a;\n'+frag});
  const o=verts===6?new THREE.Mesh(g,m):lines?new THREE.LineSegments(g,m):new THREE.Points(g,m);if(verts===6)m.side=THREE.DoubleSide;o.frustumCulled=false;o.visible=false;scene.add(o);return o}
const dustPts=field(3200,40,14,6,1,`void main(){vec3 q=position+vec3(t*11.,sin(t*1.7+position.x)*.6,t*3.5);vec3 r=mod(q-cam+box*.5,box)-box*.5;
vec4 m=viewMatrix*vec4(cam+r,1.);a=clamp((-m.z-1.)/3.,0.,1.)*(1.-smoothstep(14.,22.,length(r)));gl_PointSize=clamp(px*(.5+fract(position.x*7.3))/-m.z*6.,1.,11.);gl_Position=projectionMatrix*m;}`,
  `void main(){vec2 d=gl_PointCoord-.5;float f=1.-smoothstep(.1,.5,length(d*vec2(.55,2.6)));gl_FragColor=vec4(col,f*a*k*.6);}`);
const rainLines=field(1100,34,20,0,2,`void main(){vec3 q=position+vec3(t*1.6,-t*17.,0.);vec3 r=mod(q-cam+box*.5,box)-box*.5;r+=vec3(-.05,.55,0.)*end;
vec4 m=viewMatrix*vec4(cam+r,1.);a=clamp((-m.z-1.)/3.,0.,1.)*(1.-end*.8);gl_Position=projectionMatrix*m;}`,
  `void main(){gl_FragColor=vec4(col,a*k*.42);}`,true);

// sand running along the ground: short bright dashes that hug the surface and all go the same way
const sand=field(9000,20,.6,0,6,`varying vec2 q2;void main(){float run=t*(7.+3.*fract(position.z*3.7));vec3 q=position+vec3(run,0.,run*.32);
vec3 r=vec3(mod(q.x-cam.x+box.x*.5,box.x)-box.x*.5,0.,mod(q.z-cam.z+box.z*.5,box.z)-box.z*.5);float h=pow(position.y/box.y,3.)*box.y+.02+sin(run*1.3+position.x*7.)*.025;
// grains in flight, each a short smear turned to face the eye; corner gives its end (0 tail, 1 head) and side
float tip=(end==1.||end==2.||end==4.)?1.:0.,side=(end==0.||end==1.||end==3.)?-1.:1.;vec3 dir=vec3(.95,0.,.31);
vec3 w=vec3(cam.x+r.x,cam.y-1.62+h,cam.z+r.z);
// they travel in tongues: thick where a gust is passing, nearly nothing between
vec2 g=vec2(dot(w.xz,dir.xz)*.28-t*1.9,dot(w.xz,vec2(-.31,.95))*1.1);float tongue=smoothstep(-.3,1.,sin(g.x+sin(g.y*1.7)*1.6)+sin(g.y*2.3+g.x*.4));
w-=dir*(.08+.2*fract(position.x*5.3))*(1.-tip);w+=normalize(cross(dir,cam-w))*side*(.004+.008*fract(position.z*9.1));q2=vec2(tip*2.-1.,side);
vec4 m=viewMatrix*vec4(w,1.);a=clamp((-m.z-1.2)/2.,0.,1.)*(1.-smoothstep(6.,10.,length(r)))*(1.-h/box.y*.6)*tongue*(.4+.6*tip);gl_Position=projectionMatrix*m;}`,
  `varying vec2 q2;void main(){gl_FragColor=vec4(col,a*k*.55*(1.-q2.y*q2.y)*(1.-q2.x*q2.x));}`);

let open=1,time=0;
const ease=(v,to,rate,dt)=>v+clamp(to-v,-rate*dt,rate*dt);
hook('tick',dt=>{wx.t-=dt;if(wx.t>0)return;
  if(wx.kind==='clear')wx.force(Math.random()<.25?'rain':'dust');else wx.force('clear',lerp(GAP[0],GAP[1],Math.random()))});
hook('start',()=>{wx.force('clear',FIRST);wx.dust=wx.rain=wx.wet=0});
hook('late',dt=>{time=(time+dt)%600;
  wx.dust=ease(wx.dust,wx.kind==='dust'?1:0,1/12,dt);wx.rain=ease(wx.rain,wx.kind==='rain'?1:0,1/10,dt);
  // rock darkens quickly in rain and takes two minutes to dry
  wx.wet=wx.rain>.05?ease(wx.wet,1,.12,dt):ease(wx.wet,0,1/120,dt);
  wxSky.dust=wx.dust;wxSky.rain=wx.rain;
  open+=(skyAt(camera.position.x,camera.position.y,camera.position.z)-open)*Math.min(1,dt*3);
  const out=smooth(.35,.8,open),day=1-skyU.night.value;
  for(const[o,k]of[[dustPts,wx.dust*out],[sand,wx.dust*out],[rainLines,wx.rain*out]]){o.visible=k>.01;const u=o.material.uniforms;u.k.value=k;u.t.value=time;u.cam.value.copy(camera.position)}
  if(dustPts.visible)dustPts.material.uniforms.col.value.set('#e0a468').multiplyScalar(.15+.85*day);
  if(sand.visible)sand.material.uniforms.col.value.set('#c89660').multiplyScalar(.12+.88*day);
  if(rainLines.visible)rainLines.material.uniforms.col.value.set('#cfe0ee').multiplyScalar(.2+.9*day);
  terrainMat.color.setScalar(1-.4*wx.wet);pbrU.wet.value=wx.wet;metal.roughness=.5-.24*wx.wet;
  const noonHeat=Math.max(0,1-Math.abs(game.time-.52)/.14);
  gfx.shimmer=wx.calm?0:noonHeat*out*(1-wx.rain)*(1-wx.dust)*(1-wx.wet)});
})();
