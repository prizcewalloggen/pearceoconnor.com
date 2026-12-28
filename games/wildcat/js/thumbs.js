// Pictures for menus, rendered from the real models.
// ---- thumbnails rendered from the real models
const TH={};
function thumbs(){const s=new THREE.Scene(),c=new THREE.OrthographicCamera(-1,1,1,-1,.1,200),l=new THREE.DirectionalLight('#fff',3);l.position.set(3,6,4);s.add(l,new THREE.HemisphereLight('#fff','#987',1.6));s.environment=scene.environment;renderer.setPixelRatio(1);renderer.setSize(160,160,false);renderer.setClearColor(0,0);
  const go=(id,geos)=>{const g=new THREE.Group();for(const[q,p,m]of geos){const o=new THREE.Mesh(q,m||metal);if(p)o.position.set(...p);g.add(o)}s.add(g);const b=new THREE.Box3().setFromObject(g);const solid=BUILD[id]&&!BUILD[id].link; // footings that reach underground stay out of the picture
    renderer.clippingPlanes=solid?[new THREE.Plane(new THREE.Vector3(0,1,0),.12)]:[];if(solid)b.min.y=Math.max(b.min.y,-.12);const r=b.getBoundingSphere(new THREE.Sphere());c.left=c.bottom=-r.radius*.86;c.right=c.top=r.radius*.86;c.position.copy(r.center).add(new THREE.Vector3(5,4.2,7).normalize().multiplyScalar(60));c.lookAt(r.center);c.updateProjectionMatrix();renderer.render(s,c);TH[id]=cvs.toDataURL();s.remove(g)};
  // goods: every one by the same light, from the same angle, in the same frame, so their sizes can be compared
  const frame=(id)=>{const o=itemObj(id);s.add(o);const h=o.geometry.boundingBox;c.left=c.bottom=-.47;c.right=c.top=.47;c.position.set(0,(h.max.y+h.min.y)*.5,0).addScaledVector(new THREE.Vector3(4,6.2,6).normalize(),60);c.lookAt(0,(h.max.y+h.min.y)*.5,0);c.updateProjectionMatrix();renderer.clippingPlanes=[];renderer.render(s,c);TH[id]=cvs.toDataURL();s.remove(o)};
  for(const k in ITEMS)frame(k);
  for(const k in BUILD){const d=BUILD[k];if(d.hidden)continue;if(k==='belt'){const a=curve(new THREE.Vector3(-2,0,1),new THREE.Vector3(1,0,0),new THREE.Vector3(2,.4,-1),new THREE.Vector3(1,0,0)),[g,r]=ribbon(a,cum(a));go(k,[[g,null,beltMat],[r,null,paintMat()]])}
    else if(k==='pipe'||k==='cable'){const a=k==='pipe'?curve(new THREE.Vector3(-1.5,0,1),new THREE.Vector3(1,0,0),new THREE.Vector3(1.5,1,-1),new THREE.Vector3(1,0,0)):sag(new THREE.Vector3(-1.5,0,0),new THREE.Vector3(1.5,.5,0)).map((p,i)=>(p.y-=Math.sin(i/10*3.14)*.7,p));go(k,[[tube(a,k==='pipe'?.32:.09,14),null,k==='pipe'?FM.none:FM.fuel]])}
    else{const M=model(k);go(k,[[M.geo,null,M.mat],...(M.parts||[]).map(p=>[p.geo,p.pos,p.mat])])}}
  renderer.setClearColor(0,1);renderer.clippingPlanes=[]}

