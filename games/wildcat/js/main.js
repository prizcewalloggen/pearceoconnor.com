// Events, title scene and the main loop. Director only.
function onTrip(n){fire('trip',n);snd.trip();toast('Fuse blown','Your machines need more power than you make. Add a generator, then press E on any generator or pole to reset.')}
function onShip(b){game.ship++;game.shipPaid={};b.launch=.01;fire('ship',b,game.ship);snd.gusher();snd.unlock();if(game.ship>=SHIPS.length)game.done=true;else toast('Shipment '+game.ship+' launched','The next shipment is listed on the terminal.')}

// the ending waits for the last rocket, and for the player to have no panel open; it survives quitting
function endTick(){if(game.done&&!game.ended&&mode==='play'&&!blds.some(b=>b.type==='terminal'&&b.launch>0&&b.launch<9)){game.ended=true;showEnd()}}

// machines standing around on the title screen
let props=[];function titleSet(){for(const[t,x,z,r]of[['hub',0,0,0],['rig',11,-7,0],['refinery',-11,-8,1],['tank',-12,3,0],['pump',9,5,1]]){const M=model(t),g=new THREE.Group();g.add(mesh(M.geo,M.mat||metal));const b={ph:0};for(const p of M.parts||[]){const m=mesh(p.geo,p.mat||metal);m.position.set(...p.pos);g.add(m);props.push(dt=>p.tick(m,T,true,dt,b))}g.position.set(SPAWN.x+x,surf(SPAWN.x+x,SPAWN.z+z)+.1,SPAWN.z+z);g.rotation.y=-r*Math.PI/2;scene.add(g);props.push(g)}}
function clearTitle(){for(const p of props)if(p.isGroup)scene.remove(p);props=[]}
function fresh(){const y=surf(SPAWN.x,SPAWN.z);addB({type:'hub',x:SPAWN.x,y:y+.02,z:SPAWN.z});clearPlants(SPAWN.x,y,SPAWN.z,6);pl.x=SPAWN.x+2.5;pl.z=SPAWN.z+8;pl.y=surf(pl.x,pl.z)+.2;pl.yaw=-.75;pl.pitch=-.04;game.inv={fitting:2,wood:6}}

function resize(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();pU.h.value=h*renderer.getPixelRatio()/(2*Math.tan(camera.fov*Math.PI/360))}
let quality=1.5; // post.js sets this
function step(dt){const paused=mode!=='title'&&panel?.kind==='pause',real=dt;if(paused)dt=0;T+=dt;
  if(mode!=='title'&&!paused){game.played+=dt;if(mode==='play'||mode==='panel')movePlayer(dt);sim(dt);digTick(dt);bombTick(dt);gushTick(dt);fire('tick',dt);endTick()}
  flushChunks(5);if(mode==='title'){for(const p of props)if(!p.isGroup)p(dt);const a=T*.03+2.3,x=SPAWN.x+4+Math.cos(a)*27,z=SPAWN.z-4+Math.sin(a)*27;camera.position.set(x,surf(x,z)+8,z);camera.lookAt(SPAWN.x-Math.sin(a)*-5,surf(SPAWN.x,SPAWN.z)+3.5,SPAWN.z-Math.cos(a)*5);pl.x=SPAWN.x;pl.z=SPAWN.z;pl.y=surf(pl.x,pl.z)+1}
  else cameraTick(dt);
  camera.updateMatrixWorld();lightTick(dt);fire('light',dt);if(!paused){animate(dt);drawItems();partTick(dt)}if(mode==='play')updateGhost();
  toolTick(dt);ringTick(dt);
  fire('late',real);hudTick(real)}
let last=0,saveT=0;
function frame(t){requestAnimationFrame(frame);const raw=(t-last)/1000;last=t;const dt=clamp(raw,.001,.05);step(dt);drawFrame();
  if(mode!=='title'&&(saveT+=raw)>30){saveT=0;save()}}
async function boot(){const pr=(s,p)=>new Promise(r=>{document.getElementById('load').textContent=s;document.getElementById('bar').style.width=p+'%';setTimeout(r,20)});
  await pr('Loading materials',2);await assetsLoad((k,p)=>{document.getElementById('bar').style.width=2+k*28+'%';uiLoading(p)});await pr('Laying down strata',32);genWorld();await pr('Growing the scrub',40);plants();skirt();await pr('Shaping the ground',55);const N=CX*CY*CZ;for(let i=0;i<N;i+=90){for(let k=i;k<Math.min(N,i+90);k++)meshChunk(k);await pr('Shaping the ground',55+35*i/N)}
  await pr('Assembling machines',92);thumbs();titleSet();addEventListener('resize',resize);resize();fire('boot');uiReady();requestAnimationFrame(t=>{last=t;frame(t)})}
