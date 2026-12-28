// Render Engineer: post-processing and quality settings.
// Public: gfx (state), gfxSet('auto'|'low'|'medium'|'high'|'ultra'), gfx.ev (exposure compensation in stops, for photo mode).
// The scene is drawn into a linear HDR target; then ambient occlusion and reflections, temporal anti-aliasing,
// bloom, light shafts and eye adaptation, and one final pass with an AgX film curve.
const gfx={mode:'auto',level:'high',cs:.85,csL:.8,aoP:1.7,grade:[1.12,.2,.08],shimmer:0,haze:0,shafts:0,ms:16,ev:0};
let gfxSet;
(()=>{
// csm: [two cascades, map size, near half-width, far half-width]
const LV={low:{post:false,px:1,msaa:0,cs:0,ao:0,shafts:false,taa:false,ssr:false,csm:[false,1024,48,90]},
  medium:{post:true,px:1,msaa:2,cs:6,ao:0,shafts:false,taa:false,ssr:false,csm:[true,1024,20,80]},
  high:{post:true,px:1.25,msaa:0,cs:8,ao:5,shafts:true,taa:true,ssr:true,csm:[true,2048,24,90]},
  ultra:{post:true,px:2,msaa:4,cs:20,ao:10,shafts:true,taa:true,ssr:true,csm:[true,4096,28,120]}};
const gl=renderer.getContext(),floatOK=!!gl.getExtension('EXT_color_buffer_float');
// a cautious first guess for "auto": integrated or software graphics start one step down
const gpuName=(()=>{const e=gl.getExtension('WEBGL_debug_renderer_info');return e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):''})();
const autoStart=/swiftshader|llvmpipe|software/i.test(gpuName)?'low':/intel|mali|adreno|powervr/i.test(gpuName)?'medium':'high';

const quad=new THREE.Scene(),qcam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),tri=new THREE.BufferGeometry();
tri.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
const qm=new THREE.Mesh(tri);qm.frustumCulled=false;quad.add(qm);
const pass=(frag,u,extra)=>new THREE.ShaderMaterial(Object.assign({uniforms:u,depthTest:false,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;\n'+frag},extra));
const run=(mat,target)=>{qm.material=mat;renderer.setRenderTarget(target);renderer.render(quad,qcam)};
const U=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{value:v}]));
const V2=()=>new THREE.Vector2(),M4=()=>new THREE.Matrix4();

const DEPTH=`uniform highp sampler2D tD;uniform float near,far;uniform vec2 tanF,dpx;
vec2 snap(vec2 p){return (floor(p/dpx)+.5)*dpx;}
float vz(vec2 p){float d=texture2D(tD,snap(p)).x;return near*far/((far-near)*d-far);}
vec3 vpos(vec2 p){p=snap(p);float z=vz(p);return vec3((p*2.-1.)*tanF*-z,z);}
vec3 vnorm(vec2 o,vec3 p){vec3 r=vpos(o+vec2(dpx.x,0.))-p,l=p-vpos(o-vec2(dpx.x,0.)),u=vpos(o+vec2(0.,dpx.y))-p,d=p-vpos(o-vec2(0.,dpx.y));
return normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
const camU=U({tD:null,near:camera.near,far:camera.far,tanF:V2(),dpx:V2()});

// ---- ground-truth ambient occlusion (horizon search) at half size
const aoMat=pass(DEPTH+`uniform float scale,frame,steps;
void main(){vec2 o=snap(v+dpx*.25);if(texture2D(tD,o).x>.99999){gl_FragColor=vec4(1.,1e4,0.,1.);return;}
vec3 p=vpos(o),n=vnorm(o,p),V=normalize(-p);float dist=-p.z;
float R=1.4,rp=clamp(R*scale/dist,6.,110.),noise=ign(gl_FragCoord.xy+frame*5.588),jit=fract(noise*7.31+frame*.618),ao=0.;
for(int s=0;s<2;s++){float phi=(float(s)+noise)*1.5707963;vec3 dir=vec3(cos(phi),sin(phi),0.);
  vec3 ortho=dir-dot(dir,V)*V,axis=normalize(cross(ortho,V)),pn=n-axis*dot(n,axis);float len=length(pn);
  float g=sign(dot(ortho,pn))*acos(clamp(dot(pn,V)/max(len,1e-4),-1.,1.));
  vec2 hc=vec2(-1.);
  for(float i=0.;i<steps;i++){float k=(i+jit)/steps;vec2 off=dir.xy*(k*k*rp+1.5)*dpx;
    vec3 a=vpos(o+off)-p,b=vpos(o-off)-p;float la=length(a),lb=length(b);
    hc.x=max(hc.x,mix(dot(a,V)/la,-1.,smoothstep(R*.5,R*1.6,la)));hc.y=max(hc.y,mix(dot(b,V)/lb,-1.,smoothstep(R*.5,R*1.6,lb)));}
  float h1=-acos(clamp(hc.y,-1.,1.)),h2=acos(clamp(hc.x,-1.,1.));h1=g+max(h1-g,-1.5707963);h2=g+min(h2-g,1.5707963);
  ao+=len*.25*((-cos(2.*h1-g)+cos(g)+2.*h1*sin(g))+(-cos(2.*h2-g)+cos(g)+2.*h2*sin(g)));}
gl_FragColor=vec4(clamp(ao*.5,0.,1.),dist,0.,1.);}`,Object.assign(U({scale:1,frame:0,steps:5}),camU));
const blurMat=pass(`uniform sampler2D t;uniform vec2 px;
void main(){vec2 c=texture2D(t,v).xy;float s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 q=texture2D(t,v+(vec2(x,y)+.5)*px).xy;float k=min(30.,1./(.001+abs(q.y-c.y)/(1.+c.y*.06)));s+=q.x*k;w+=k;}
gl_FragColor=vec4(s/w,c.y,0.,1.);}`,U({t:null,px:V2()}));

// ---- sunlit air at half size: walk the view ray and ask the far shadow map where the sun reaches
const volMat=pass(DEPTH+`uniform highp sampler2D tS;uniform mat4 shadowM,camW;uniform vec3 sunV,sunC;uniform float density,base,frame,g;
void main(){vec3 p=vpos(v);float len=length(p),maxd=min(len,70.);vec3 dir=p/max(len,1e-4);vec3 wo=camW[3].xyz,wd=mat3(camW)*dir;
float mu=dot(dir,sunV),ph=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5)),sum=0.,T=1.,j=ign(gl_FragCoord.xy+frame*5.588),prev=0.;
for(int i=0;i<18;i++){float k=(float(i)+j)/18.,t=maxd*k*k,ds=t-prev;prev=t;vec3 q=wo+wd*t;float dens=density*exp(-max(0.,q.y-base)/14.);
  vec4 s=shadowM*vec4(q,1.);s.xyz/=s.w;float lit=1.;if(all(greaterThan(s.xyz,vec3(0.)))&&all(lessThan(s.xyz,vec3(1.))))lit=step(s.z-.002,dot(texture2D(tS,s.xy),vec4(1./16777216.,1./65536.,1./256.,1.)*(255./256.)));
  sum+=lit*dens*ds*T;T*=exp(-dens*ds);}
gl_FragColor=vec4(sunC*sum*(ph+.015),1.);}`,Object.assign(U({tS:null,shadowM:M4(),camW:M4(),sunV:new THREE.Vector3(),sunC:new THREE.Color(),density:.004,base:0,frame:0,g:.62}),camU));

// ---- occlusion and reflections laid onto the scene. Scene alpha below 1 marks a reflective surface (pbr.js writes it).
const litMat=pass(DEPTH+`uniform sampler2D t,tAO,tV;uniform mat4 proj,camW;uniform vec3 upV,sky,sunW;uniform float aoK,wet,frame,ssr,volK,cloud,time,dust,base,csSun,csLamp,csN,aoP,csL;uniform vec3 sunV,lampV;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float v2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
// contact shadow: a short walk from the surface toward a light, against what is on screen. It catches what the
// shadow map is too coarse for: the foot of a machine, a stone, a tuft. The hand and tool do not cast.
float contact(vec3 p,vec3 L,float len){float j=ign(gl_FragCoord.xy+frame*5.588);
  for(float i=0.;i<csN;i++){float k=(i+j)/csN,t=len*(.04+.96*k*k);vec3 q=p+L*t;if(q.z>-near)break;vec4 h=proj*vec4(q,1.);vec2 u=h.xy/h.w*.5+.5;
    if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float sz=vz(u),gap=sz-q.z;if(gap>-p.z*.0025+.008&&gap<.07+t*.22&&-sz>1.3)return 1.-k*k*.6;}
  return 0.;}
void main(){vec4 s=texture2D(t,v);vec3 c=s.rgb;vec2 o=snap(v);float d=texture2D(tD,o).x,dist=-vz(o);
if(csN>0.&&d<.99999&&dist<30.&&dist>1.3){vec3 p=vpos(o),n=vnorm(o,p);p+=n*(.004+dist*.0012);float fade=(1.-smoothstep(18.,30.,dist))*(1.-smoothstep(1.6,4.,max(c.r,c.g)));
  if(csSun>0.){float f=smoothstep(0.,.3,dot(n,sunV));if(f>0.)c*=1.-csSun*f*fade*contact(p,sunV,csL+dist*.04);}
  if(csLamp>0.&&dist<14.){vec3 L=lampV-p;float l=length(L);L/=l;float f=smoothstep(0.,.3,dot(n,L));if(f>0.)c*=1.-csLamp*f*(1.-smoothstep(8.,14.,dist))*contact(p,L,.55+dist*.14);}}
if(aoK>0.&&d<.99999){float a=texture2D(tAO,v).x;a=pow(a,mix(1.,aoP,smoothstep(1.3,2.2,dist)));a=max(a,((c.r*.08+a*.7-.2)*a+.3)*a);c*=mix(1.,a,aoK*(1.-smoothstep(70.,160.,dist))*(1.-smoothstep(2.5,6.,max(c.r,c.g))));}
if(ssr>0.&&d<.99999&&dist<70.){vec3 p=vpos(o),n=vnorm(o,p);float up=smoothstep(.75,.95,dot(n,upV));
  // wet ground mirrors in shallow patches; polished metal mirrors by what the material says
  float wk=0.,mk=clamp(1.-s.a,0.,1.);
  // water stands in patches, not as one sheet
  if(wet*up>.01){vec2 g=(camW*vec4(p,1.)).xz;wk=wet*up*(.1+.9*smoothstep(.56,.68,v2(g*.33)*.65+v2(g*1.4)*.35));}
  if(wk+mk>.02){vec3 V=normalize(p),r=reflect(V,n);float F=.03+.97*pow(1.-max(dot(-V,n),0.),5.),step_=max(.12,dist*.03),t_=step_*(.5+ign(gl_FragCoord.xy+frame*5.588));vec3 hit=vec3(0.);float found=0.;
    for(int i=0;i<22;i++){vec3 q=p+r*t_;if(q.z>-near)break;vec4 h=proj*vec4(q,1.);vec2 u=h.xy/h.w*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;
      float gap=vz(u)-q.z;if(gap>0.&&gap<step_*2.5+.2&&texture2D(tD,snap(u)).x<.99999){vec2 e=smoothstep(vec2(.0),vec2(.12),u)*smoothstep(vec2(.0),vec2(.12),1.-u);hit=texture2D(t,u).rgb;found=e.x*e.y;break;}
      t_+=step_;step_*=1.17;}
    c=mix(c,mix(sky,hit,found),wk*clamp(F*3.,0.,.6));c+=hit*found*mk*(.35+.65*F)*min(1.,dot(c,vec3(.33))*4.+.25);}}
// shadows of the clouds drifting over the land
if(cloud>0.&&d<.99999){vec3 q=(camW*vec4(vpos(o),1.)).xyz;vec2 g=(q.xz+sunW.xz/max(sunW.y,.25)*(120.-q.y))*.011+vec2(time*.035,time*.012);
  float k=smoothstep(.5,.72,v2(g)*.62+v2(g*2.7)*.26+v2(g*6.1)*.12);c*=1.-cloud*k*.5*smoothstep(3.,14.,dist)*(1.-smoothstep(1.8,4.,max(c.r,c.g)));}
// a dust storm comes in banks: thicker low down, drifting, so near, middle and far separate
if(dust>0.&&d<.99999){vec3 q=(camW*vec4(vpos(o),1.)).xyz,e=camW[3].xyz;float sum=0.;
  for(int i=1;i<=3;i++){float r=float(i)*18.;if(dist<r*.7)break;vec3 s_=e+(q-e)*(r/max(dist,r));vec2 g=s_.xz*.045+vec2(-time*.45,-time*.14)+float(i)*7.3;
    sum+=smoothstep(.42,.75,v2(g)*.65+v2(g*2.6)*.35)*smoothstep(r*.7,r*1.25,dist)*(1.-smoothstep(4.,16.,s_.y-base));}
  c=mix(c,sky*vec3(.98,.9,.78),dust*clamp(sum*.27,0.,.65));
  // the light through a storm is uneven: thicker dust overhead drags dim patches over the ground
  vec2 lg=q.xz*.055+vec2(-time*.3,-time*.1);c*=1.-dust*(.34*smoothstep(.42,.72,v2(lg)*.7+v2(lg*3.1)*.3)*(1.-smoothstep(30.,80.,dist)));
  // gusts close by: low streamers of sand running with the wind, between the eye and what it looks at
  float g_=0.;for(int i=0;i<4;i++){float r=2.5*pow(1.8,float(i));if(r>dist)break;vec3 w=e+(q-e)*(r/max(dist,1e-3));
    vec2 sq=vec2(dot(w.xz,vec2(.95,.31)),dot(w.xz,vec2(-.31,.95))),g=vec2(sq.x*.07-time*1.1,sq.y*1.7-time*.4+sin(sq.x*.35)*.6)+float(i)*3.7;
    g_+=smoothstep(.52,.8,v2(g)*.55+v2(g*vec2(3.,3.3))*.3+v2(g*vec2(9.,11.))*.15)*exp(-max(0.,w.y-base-.1*float(i))/.55)*smoothstep(1.5,3.,r)*smoothstep(0.,1.5,dist-r);}
  c=mix(c,sky*vec3(1.1,1.,.85),dust*clamp(g_*.3,0.,.45));}
if(volK>0.){vec2 h=dpx*1.5;c+=(texture2D(tV,v+h).rgb+texture2D(tV,v-h).rgb+texture2D(tV,v+vec2(h.x,-h.y)).rgb+texture2D(tV,v+vec2(-h.x,h.y)).rgb)*.25*volK;}
gl_FragColor=vec4(c,1.);}`,Object.assign(U({t:null,tAO:null,tV:null,sunW:new THREE.Vector3(),csSun:0,csLamp:0,csN:0,csL:.3,aoP:1,sunV:new THREE.Vector3(),lampV:new THREE.Vector3(),volK:0,cloud:0,time:0,dust:0,base:0,proj:M4(),camW:M4(),upV:new THREE.Vector3(),sky:new THREE.Color(),aoK:0,wet:0,frame:0,ssr:0}),camU));

// a straight copy, so effects can draw over the scene while reading its depth
const copyMat=pass(`uniform sampler2D t;void main(){gl_FragColor=texture2D(t,v);}`,U({t:null}));

// ---- temporal anti-aliasing: last frame reprojected, held to the colours around the new pixel so it cannot smear
const taaMat=pass(DEPTH+`uniform sampler2D t,tH;uniform mat4 camW,prevVP;uniform float blend;uniform vec2 jit;
vec3 to(vec3 c){c/=1.+max(c.r,max(c.g,c.b));return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 back(vec3 y){vec3 c=vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z);return c/max(1e-3,1.-max(c.r,max(c.g,c.b)));}
vec3 hist(vec2 u){vec2 s=u/dpx,p=floor(s-.5)+.5,f=s-p,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=(p+w2/w)*dpx,a=(p-1.)*dpx,b=(p+2.)*dpx;
vec4 r=vec4(texture2D(tH,vec2(m.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture2D(tH,vec2(a.x,m.y)).rgb,1.)*w0.x*w.y+vec4(texture2D(tH,m).rgb,1.)*w.x*w.y+vec4(texture2D(tH,vec2(b.x,m.y)).rgb,1.)*w3.x*w.y+vec4(texture2D(tH,vec2(m.x,b.y)).rgb,1.)*w.x*w3.y;
return max(r.rgb/r.a,0.);}
void main(){vec3 cur=to(texture2D(t,v).rgb),mn=vec3(0.),m2=vec3(0.),lo=cur,hi=cur;
for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 c=to(texture2D(t,v+vec2(x,y)*dpx).rgb);mn+=c;m2+=c*c;lo=min(lo,c);hi=max(hi,c);}
mn/=9.;vec3 sd=sqrt(max(m2/9.-mn*mn,0.));
// closest of the pixel and its corners, so edges carry their own motion
vec2 o=v;float dm=texture2D(tD,v).x;for(int i=0;i<4;i++){vec2 q=v+vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.)*dpx;float d=texture2D(tD,q).x;if(d<dm){dm=d;o=q;}}
vec3 p=vpos(o);vec2 h=v;float k=blend;
if(-p.z>1.25){vec4 w=camW*vec4(p,1.),c=prevVP*w;vec2 was=c.xy/c.w*.5+.5;h=v+(was-(o-jit));}else k=max(k,.3);
if(h.x<0.||h.y<0.||h.x>1.||h.y>1.)k=1.;
vec3 old=to(hist(h));vec3 a=max(lo,mn-sd*1.15),b=min(hi,mn+sd*1.15),mid=(a+b)*.5,e=(b-a)*.5+1e-4,dv=old-mid,u=abs(dv/e);float m=max(u.x,max(u.y,u.z));if(m>1.)old=mid+dv/m;
k=clamp(k+length((h-v)/dpx)*.004,0.,1.);
gl_FragColor=vec4(back(mix(old,cur,k)),1.);}`,Object.assign(U({t:null,tH:null,camW:M4(),prevVP:M4(),blend:.1,jit:V2()}),camU));

// ---- bloom: a small mip chain
const downMat=pass(`uniform sampler2D t;uniform vec2 px;uniform float first;
vec3 s(float x,float y){return min(texture2D(t,v+vec2(x,y)*px).rgb,vec3(60.));}
void main(){vec3 c=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+s(0.,0.)*.5;
if(first>.5){float l=max(c.r,max(c.g,c.b));float k=clamp(l-1.6,0.,1.);c*=max(l-2.1,k*k*.25)/max(l,1e-4);}
gl_FragColor=vec4(c,1.);}`,U({t:null,px:V2(),first:0}));
const upMat=pass(`uniform sampler2D t;uniform vec2 px;
vec3 s(float x,float y){return texture2D(t,v+vec2(x,y)*px).rgb;}
void main(){vec3 c=s(0.,0.)*4.+(s(1.,0.)+s(-1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(1.,1.)+s(-1.,1.)+s(1.,-1.)+s(-1.,-1.);gl_FragColor=vec4(c/16.,1.);}`,U({t:null,px:V2()}),{blending:THREE.AdditiveBlending,transparent:true});

// ---- eye adaptation: average brightness of a small copy of the frame, weighted to the middle, followed slowly
const lumMat=pass(`uniform sampler2D t;void main(){vec3 c=texture2D(t,v).rgb;gl_FragColor=vec4(log(max(1e-4,dot(c,vec3(.2126,.7152,.0722)))),0.,0.,1.);}`,U({t:null}));
const adaptMat=pass(`uniform sampler2D t,tP;uniform float rate,lo,hi,reset;
void main(){float s=0.,w=0.;for(int x=0;x<16;x++)for(int y=0;y<16;y++){vec2 q=(vec2(x,y)+.5)/16.;float k=1.-.7*smoothstep(.15,.7,distance(q,vec2(.5,.45)));s+=texture2D(t,q).r*k;w+=k;}
float avg=exp(s/w),want=clamp(pow(.27/avg,.55),lo,hi),was=texture2D(tP,vec2(.5)).r;
// eyes close down faster than they open up
float r=want<was?min(1.,rate*3.):rate;gl_FragColor=vec4(reset>.5?want:mix(was,want,r),0.,0.,1.);}`,U({t:null,tP:null,rate:.02,lo:.6,hi:2,reset:1}));

// ---- light shafts: smear the bright sky away from the sun
const maskMat=pass(`uniform sampler2D t;uniform highp sampler2D tD;uniform vec2 sp;uniform float aspect;
void main(){float sky=step(.99999,texture2D(tD,v).x);float d=length((v-sp)*vec2(aspect,1.));vec3 c=min(texture2D(t,v).rgb,vec3(4.));gl_FragColor=vec4(c*sky*smoothstep(.75,0.,d),1.);}`,U({t:null,tD:null,sp:V2(),aspect:1}));
const rayMat=pass(`uniform sampler2D t;uniform vec2 sp;
void main(){vec2 d=(sp-v)/28.*.9,p=v;vec3 c=vec3(0.);float w=1.;p+=d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));for(int i=0;i<28;i++){c+=texture2D(t,p).rgb*w;w*=.95;p+=d;}gl_FragColor=vec4(c/15.,1.);}`,U({t:null,sp:V2()}));

// ---- the final picture
const outMat=pass(DEPTH+`uniform sampler2D t,tB,tR,tE;uniform vec2 px;uniform float ev,bloomK,rayK,time,shimmer,haze,sharp;uniform vec3 rayC,hazeC,grade,wb;uniform float lift;
vec3 agx(vec3 c){const mat3 I=mat3(.842479,.0423282,.0423757,.0784336,.878468,.0784336,.0792237,.0791661,.879143),O=mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074);
c=clamp(log2(max(I*c,1e-10)),-12.47393,4.026069);c=(c+12.47393)/16.5;vec3 x2=c*c,x4=x2*x2;
c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
// a gentle look: a little more contrast and colour than the raw curve
c=pow(max(c,0.),vec3(1.22));float l=dot(c,vec3(.2126,.7152,.0722));c=l+(c-l)*grade.x;
return clamp(O*c,0.,1.);}
// grade: leaves and grass toward olive and straw, red rock a little back, so they stop shouting at each other
vec3 photo(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722)),leaf=clamp((c.g-c.b)*5.,0.,1.)*(1.-clamp((c.r-c.g)*5.,0.,1.)),rock=clamp((c.r-c.g)*5.,0.,1.)*clamp((c.g-c.b)*6.,0.,1.);
c=mix(c,vec3(l),clamp(leaf*grade.y+rock*grade.z,0.,.8)*(1.-smoothstep(.75,.95,l)));c.g*=1.-.06*leaf*step(.001,grade.y);return c;}
float cl(vec2 p){float l=dot(texture2D(t,p).rgb,vec3(.3,.55,.15));return l/(1.+l);}
void main(){vec2 uv=v;float dist=-vz(uv);
if(shimmer>0.){float k=shimmer*smoothstep(25.,90.,dist)*smoothstep(.34,.0,abs(uv.y-.5))*step(dist,600.);uv+=vec2(sin(uv.y*260.+time*7.)+sin(uv.y*97.-time*4.3),sin(uv.x*190.+time*5.))*px*1.3*k;}
vec3 c=texture2D(t,uv).rgb;
float l0=cl(uv),l1=cl(uv+vec2(px.x,0.)),l2=cl(uv-vec2(px.x,0.)),l3=cl(uv+vec2(0.,px.y)),l4=cl(uv-vec2(0.,px.y));
float mn=min(l0,min(min(l1,l2),min(l3,l4))),mx=max(l0,max(max(l1,l2),max(l3,l4)));
float ls=clamp(l0+(l0*4.-l1-l2-l3-l4)*sharp,mn,mx);c*=(ls+.002)/(l0+.002);
if(haze>0.)c=mix(c,hazeC,haze*(1.-exp(-min(dist,400.)*.012)));
c+=texture2D(tB,uv).rgb*bloomK;
if(rayK>0.)c+=texture2D(tR,uv).rgb*rayC*rayK;
c*=texture2D(tE,vec2(.5)).r*exp2(ev);
vec2 q=v-.5;c*=1.-.32*smoothstep(.12,.55,dot(q,q));
c=photo(agx(c*wb));c=mix(pow(c,vec3(lift)),c,smoothstep(.0,.8,dot(c,vec3(.33))));
c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*(1./255.+.022*(1.-c.g)*(1.-c.g));
gl_FragColor=vec4(c,1.);}`,Object.assign(U({t:null,tB:null,tR:null,tE:null,px:V2(),ev:0,bloomK:.06,rayK:0,time:0,shimmer:0,haze:0,hazeC:new THREE.Color(),sharp:.22,rayC:new THREE.Color(),wb:new THREE.Vector3(1,1,1),lift:1,grade:new THREE.Vector3(1.22,0,0)}),camU));

// ---- render targets, rebuilt when the canvas or the level changes
let R=null,key='';
const rt=(w,h,o)=>new THREE.WebGLRenderTarget(Math.max(1,w),Math.max(1,h),Object.assign({type:THREE.HalfFloatType,depthBuffer:false},o));
const flat=(w,h)=>rt(w,h,{type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const free=()=>{if(!R)return;for(const t of[R.scene,R.fx,R.lit,R.vol,R.ao,R.ao2,R.mask,R.rays,R.lum,...R.mip,...R.hist,...R.eye])t?.dispose();R=null;key=''};
const targets=(w,h,L)=>{const k=w+'x'+h+gfx.level;if(k===key)return R;free();key=k;
  const scene_=rt(w,h,{depthBuffer:true,samples:L.msaa});scene_.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
  R={scene:scene_,fx:rt(w,h),lit:L.ao||L.ssr||L.cs?rt(w,h):null,vol:L.ao?rt(w>>1,h>>1):null,ao:L.ao?rt(w>>1,h>>1):null,ao2:L.ao?rt(w>>1,h>>1):null,mask:L.shafts?rt(w>>2,h>>2):null,rays:L.shafts?rt(w>>2,h>>2):null,
    hist:L.taa?[rt(w,h),rt(w,h)]:[],mip:[],lum:flat(16,16),eye:[flat(1,1),flat(1,1)],flip:0,eflip:0,fresh:true};
  for(let i=1;i<=5;i++)R.mip.push(rt(w>>i,h>>i));return R};

const size=V2(),sunP=new THREE.Vector3(),fwd=new THREE.Vector3(),prevVP=M4(),vp=M4(),lastPos=new THREE.Vector3();
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=i/b|0}return r};
let frameN=0,lastT=0;
const postDraw=()=>{const L=LV[gfx.level];renderer.getDrawingBufferSize(size);const w=size.x,h=size.y,T_=targets(w,h,L);
  const dt=clamp(T-lastT,0,.1);lastT=T;frameN++;
  // a jump (load, teleport) throws the history and the adapted exposure away
  const cut=T_.fresh||lastPos.distanceToSquared(camera.position)>36;lastPos.copy(camera.position);T_.fresh=false;
  camera.updateMatrixWorld();vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const P=camera.projectionMatrix.elements,p8=P[8],p9=P[9],jx=L.taa?halton(frameN%8+1,2)-.5:0,jy=L.taa?halton(frameN%8+1,3)-.5:0;
  P[8]-=2*jx/w;P[9]-=2*jy/h;
  pbrU.ssr.value=L.ssr?1:0;renderer.setRenderTarget(T_.scene);renderer.render(scene,camera);pbrU.ssr.value=0;
  const th=Math.tan(camera.fov*Math.PI/360)/camera.zoom;camU.tanF.value.set(th*camera.aspect,th);camU.tD.value=T_.scene.depthTexture;camU.dpx.value.set(1/w,1/h);
  let color=T_.scene.texture;
  if(L.ao){const a=aoMat.uniforms;a.scale.value=h/(2*th);a.frame.value=L.taa?frameN%16:0;a.steps.value=L.ao;run(aoMat,T_.ao);blurMat.uniforms.t.value=T_.ao.texture;blurMat.uniforms.px.value.set(2/w,2/h);run(blurMat,T_.ao2)}
  // the far shadow map tells the air where the sun is blocked; underground that makes a beam down an open shaft
  let vol=0;if(T_.vol&&sunFar.shadow.map&&skyU.sunD.value.y>0){const u=volMat.uniforms,under=1-smooth(.1,.5,skyAt(camera.position.x,camera.position.y,camera.position.z));vol=1;
    u.tS.value=sunFar.shadow.map.texture;u.shadowM.value.copy(sunFar.shadow.matrix);u.camW.value.copy(camera.matrixWorld);u.sunV.value.copy(skyU.sunD.value).transformDirection(camera.matrixWorldInverse);
    u.sunC.value.copy(sun.color).multiplyScalar(sun.intensity);u.density.value=lerp(.0022+Math.max(0,1-Math.abs(game.time-.28)/.08)*.006+wxSky.dust*.012+Math.max(0,.3-skyU.sunD.value.y)*.008,.02,under);
    u.base.value=surf(camera.position.x,camera.position.z);u.frame.value=L.taa?frameN%16:0;run(volMat,T_.vol)}
  if(T_.lit){const u=litMat.uniforms;u.tV.value=vol?T_.vol.texture:null;u.volK.value=vol;u.sunW.value.copy(skyU.sunD.value);u.time.value=T%2000;u.dust.value=wxSky.dust*smooth(.3,.7,skyAt(camera.position.x,camera.position.y,camera.position.z));u.base.value=surf(camera.position.x,camera.position.z);
    u.cloud.value=(1-skyU.night.value)*(1-wxSky.rain)*(1-wxSky.dust)*(skyU.sunD.value.y>.05?1:0)*smooth(.3,.7,skyAt(camera.position.x,camera.position.y,camera.position.z));u.t.value=color;u.tAO.value=L.ao?T_.ao2.texture:null;u.aoK.value=L.ao?.95:0;u.ssr.value=L.ssr?1:0;u.proj.value.copy(camera.projectionMatrix);u.camW.value.copy(camera.matrixWorld);
    u.upV.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);u.sky.value.copy(fog.color);
    u.csN.value=L.cs;u.csL.value=gfx.csL;u.aoP.value=gfx.aoP;u.sunV.value.copy(skyU.sunD.value).transformDirection(camera.matrixWorldInverse);u.lampV.value.set(2.2,-.2,-.6);
    u.csSun.value=gfx.cs*.72*(1-skyU.night.value)*(1-.75*Math.max(wxSky.dust,wxSky.rain))*smooth(.02,.12,skyU.sunD.value.y)*smooth(.3,.7,skyAt(camera.position.x,camera.position.y,camera.position.z));
    u.csLamp.value=gfx.cs*1.17*Math.min(1,head.intensity/25);u.wet.value=pbrU.wet.value*smooth(.3,.7,skyAt(camera.position.x,camera.position.y,camera.position.z));u.frame.value=L.taa?frameN%16:0;run(litMat,T_.lit);color=T_.lit.texture}
  // soft particles and heat haze (fx.js): drawn over a copy of the scene, with the scene's depth to read
  // fx.js may say there is nothing to draw, which saves the copy
  if(typeof fxRender==='function'&&(typeof fxBusy!=='function'||fxBusy())){copyMat.uniforms.t.value=color;run(copyMat,T_.fx);const keep=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(T_.fx);
    fxRender({target:T_.fx,depth:T_.scene.depthTexture,color,near:camera.near,far:camera.far});renderer.autoClear=keep;color=T_.fx.texture}
  P[8]=p8;P[9]=p9;
  if(L.taa){const u=taaMat.uniforms,out=T_.hist[T_.flip^=1];u.t.value=color;u.tH.value=T_.hist[T_.flip^1].texture;u.camW.value.copy(camera.matrixWorld);u.prevVP.value.copy(prevVP);u.blend.value=cut?1:.09;u.jit.value.set(jx/w,jy/h);run(taaMat,out);color=out.texture}
  prevVP.copy(vp);
  let src=color;for(let i=0;i<T_.mip.length;i++){downMat.uniforms.t.value=src;downMat.uniforms.px.value.set(1/(i?T_.mip[i-1].width:w),1/(i?T_.mip[i-1].height:h));downMat.uniforms.first.value=0;run(downMat,T_.mip[i]);src=T_.mip[i].texture}
  // exposure from the plain mips, before the bloom threshold is applied
  lumMat.uniforms.t.value=T_.mip[3].texture;run(lumMat,T_.lum);
  {const u=adaptMat.uniforms,out=T_.eye[T_.eflip^=1],night=skyU.night.value;u.t.value=T_.lum.texture;u.tP.value=T_.eye[T_.eflip^1].texture;u.rate.value=1-Math.exp(-dt*1.1);u.reset.value=cut?1:0;u.lo.value=.55;u.hi.value=lerp(2.1,1.25,night);run(adaptMat,out);outMat.uniforms.tE.value=out.texture}
  // the same chain again, keeping only what is brighter than white, for bloom
  src=color;for(let i=0;i<T_.mip.length;i++){downMat.uniforms.t.value=src;downMat.uniforms.px.value.set(1/(i?T_.mip[i-1].width:w),1/(i?T_.mip[i-1].height:h));downMat.uniforms.first.value=i?0:1;run(downMat,T_.mip[i]);src=T_.mip[i].texture}
  const auto=renderer.autoClear;renderer.autoClear=false;for(let i=T_.mip.length-1;i>0;i--){const s=T_.mip[i];upMat.uniforms.t.value=s.texture;upMat.uniforms.px.value.set(1/s.width,1/s.height);run(upMat,T_.mip[i-1])}renderer.autoClear=auto;
  // shafts only when the sun is up and somewhere in front of the camera
  let ray=0;if(L.shafts){const d=skyU.sunD.value;camera.getWorldDirection(fwd);const f=fwd.dot(d);
    if(f>.25&&d.y>.01){sunP.copy(d).multiplyScalar(500).add(camera.position).project(camera);
      ray=Math.min(1,(f-.25)*2.2)*(1-skyU.night.value)*(.35+.65*(1-Math.min(1,d.y*1.3)));
      if(ray>.01){const sp=maskMat.uniforms.sp.value.set(sunP.x*.5+.5,sunP.y*.5+.5);maskMat.uniforms.t.value=color;maskMat.uniforms.tD.value=T_.scene.depthTexture;maskMat.uniforms.aspect.value=w/h;run(maskMat,T_.mask);
        rayMat.uniforms.t.value=T_.mask.texture;rayMat.uniforms.sp.value.copy(sp);run(rayMat,T_.rays)}}}
  gfx.shafts=ray;
  const u=outMat.uniforms;u.t.value=color;u.tB.value=T_.mip[0].texture;u.tR.value=L.shafts?T_.rays.texture:null;u.px.value.set(1/w,1/h);u.ev.value=gfx.ev;
  u.rayK.value=ray>.01?ray*.18:0;u.rayC.value.copy(sun.color);u.time.value=T%100;u.shimmer.value=gfx.shimmer;u.haze.value=gfx.haze;u.hazeC.value.copy(fog.color);u.sharp.value=L.taa?.34:.22;u.grade.value.set(...gfx.grade);u.wb.value.set(1,1,1);u.lift.value=1;if(mode==='title'){u.wb.value.set(.93,.99,1.1);u.lift.value=.7;u.ev.value=gfx.ev+.18}
  run(outMat,null)};

// ---- quality
const apply=level=>{gfx.level=floatOK?level:'low';const L=LV[gfx.level];
  csmSet(...L.csm);envKey=null;pbrCheap(!L.post);
  if(!L.post)free();
  // `quality` is the pixel-ratio cap that main.js resizes with
  if(typeof quality==='number'&&typeof resize==='function'){quality=gfx.mode==='auto'?Math.min(L.px,1.25):L.px;resize()}};
gfxSet=m=>{gfx.mode=LV[m]?m:'auto';try{if(gfx.mode!=='ultra')localStorage.setItem('wildcat-gfx',gfx.mode)}catch(e){}slowT=0;gfx.ms=16;apply(gfx.mode==='auto'?autoStart:gfx.mode)};

// "auto" steps down when frames stay slow; it does not step back up, so it cannot flicker
let last=0,slowT=0,warm=0;
const watch=()=>{const now=performance.now(),d=now-last;last=now;if(gfx.mode!=='auto'||mode!=='play'||d>250||document.hidden){slowT=0;return}
  gfx.ms+=(d-gfx.ms)*.05;if((warm+=d)<4000)return;
  slowT=gfx.ms>24?slowT+d:Math.max(0,slowT-d);
  if(slowT>3000&&gfx.level!=='low'){apply(gfx.level==='high'?'medium':'low');slowT=0;warm=0;gfx.ms=16}};

renderer.info.autoReset=false;
drawFrame=()=>{watch();renderer.info.reset();if(LV[gfx.level].post)postDraw();else renderer.render(scene,camera);renderer.setRenderTarget(null)};

hook('boot',()=>{
  // lamps and status lights are brighter than white, so that they bloom
  for(const[m,k]of[[glowMat,3.5],[lampMat,6],[LM.on,3.5],[LM.idle,3],[LM.off,4]])m?.color.multiplyScalar(k);
  let m='auto';try{m=localStorage.getItem('wildcat-gfx')||'auto'}catch(e){}
  gfx.mode=LV[m]?m:'auto';apply(gfx.mode==='auto'?autoStart:gfx.mode)});
})();
