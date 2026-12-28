// Sound. Everything is synthesised here: each sound is rendered once into a buffer by plain maths (so it can be measured
// offline), then played through: bus -> master (volume) -> limiter. Underground adds a generated cave echo.
let AC,out;

// ---- synthesis: pure functions, no Web Audio
const sndDSP=(()=>{
  const SR=32000,PI2=Math.PI*2;
  const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
  const buf=s=>new Float32Array(Math.round(s*SR));
  // envelope: linear attack, exponential decay (tau), short release
  const env=(u,dur,att,tau)=>Math.min(1,u/att)*(tau?Math.exp(-u/tau):1)*Math.min(1,(dur-u)/.012);
  // a swept tone; writes wrap round so loops stay seamless
  function tone(b,t,dur,f0,amp,o={}){const n=Math.round(dur*SR),s=Math.round(t*SR),f1=o.f1||f0,att=o.att||.003,sh=o.sh;let ph=o.ph||0;
    for(let i=0;i<n;i++){const u=i/SR,f=f0*Math.pow(f1/f0,i/n);ph+=f/SR;const x=ph%1;let v=sh==='saw'?2*x-1:sh==='sq'?(x<.5?.7:-.7):sh==='tri'?4*Math.abs(x-.5)-1:Math.sin(x*PI2);
      if(o.am)v*=o.am(u);b[(s+i)%b.length]+=v*amp*env(u,dur,att,o.tau)}}
  // filtered noise (state variable filter): type 'lp' | 'bp' | 'hp', cutoff swept f0 -> f1
  function noise(b,t,dur,amp,o={}){const n=Math.round(dur*SR),s=Math.round(t*SR),r=rnd(o.seed||(s*7+n*13+11)%2147483646+1),f0=o.f0||1000,f1=o.f1||f0,q=1/(o.q||.8),ty=o.type||'lp',att=o.att||.002;let lo=0,bd=0;
    for(let i=0;i<n;i++){const u=i/SR,f=Math.min(f0*Math.pow(f1/f0,i/n),SR/6.5),k=2*Math.sin(Math.PI*f/SR),w=r()*2-1;lo+=k*bd;const hi=w-lo-Math.min(q,1.6)*bd;bd+=k*hi;
      let v=ty==='lp'?lo:ty==='hp'?hi:bd;if(o.am)v*=o.am(u);b[(s+i)%b.length]+=v*amp*env(u,dur,att,o.tau)}}
  // a sustained noise bed whose ends are cross-faded, for loops
  function bed(b,amp,o){const L=b.length/SR,x=.25,tmp=buf(L+x);noise(tmp,0,L+x,amp,{...o,att:.001});const m=Math.round(x*SR),n=b.length;
    for(let i=0;i<n;i++){let v=tmp[i];if(i<m){const k=i/m;v=tmp[i]*Math.sin(k*Math.PI/2)+tmp[n+i]*Math.cos(k*Math.PI/2)}b[i]+=v*(o.lm?o.lm(i/SR):1)}}
  // a struck piece of metal / stone: several decaying partials
  function ring(b,t,f,amp,tau,ratios=[1,2.76,5.4,8.9]){ratios.forEach((k,i)=>{if(f*k<SR*.45)tone(b,t,Math.min(tau*5,3),f*k,amp/(1+i*.8),{tau:tau/(1+i*.5),att:.001,ph:i*.13})})}
  // a humming motor: whole number of cycles per loop, so no seam
  function hum(b,f,amp,o={}){const L=b.length/SR,ff=Math.round(f*L)/L;tone(b,0,L+.001,ff,amp,{sh:o.sh,am:o.am,att:.0001})}
  // one crunch: many tiny grains
  function grains(b,t,dur,count,amp,f,spread,seed,tau=.006,q=2){const r=rnd(seed);for(let i=0;i<count;i++){const u=Math.pow(r(),1.6)*dur;noise(b,t+u,tau*4,amp*(.4+r()*.8)*(1-u/dur*.6),{type:'bp',f0:f*(1+(r()-.5)*spread),q,tau,seed:seed+i*31+1})}}
  const rms=b=>{let s=0;for(const v of b)s+=v*v;return Math.sqrt(s/b.length)};
  const peak=b=>{let p=0;for(const v of b)p=Math.max(p,Math.abs(v));return p};
  const soft=(b,k)=>{for(let i=0;i<b.length;i++)b[i]=Math.tanh(b[i]*k)/Math.tanh(k)};
  const scale=(b,k)=>{for(let i=0;i<b.length;i++)b[i]*=k;return b};
  const toPeak=(b,p)=>scale(b,p/(peak(b)||1));
  // level a loop by loudness, never above the peak cap
  const toRms=(b,r,cap=.7)=>{scale(b,r/(rms(b)||1));const p=peak(b);if(p>cap){const k=cap*.6;for(let i=0;i<b.length;i++){const a=Math.abs(b[i]);if(a>k)b[i]=Math.sign(b[i])*(k+(cap-k)*Math.tanh((a-k)/(cap-k)))}}return b};

  // ---- machine loops: [seconds, loudness, build]. Each has its own beat.
  const LOOPS={
    // two heavy drill strokes a second, rock crunch after each
    miner:[2,.11,b=>{for(let i=0;i<4;i++){const t=i*.5;tone(b,t,.25,110,.6,{f1:44,sh:'tri',tau:.07});noise(b,t,.06,1.2,{f0:4200,tau:.02});ring(b,t,540+(i%2)*60,.3,.05,[1,1.66,2.9]);grains(b,t+.05,.24,18,.9,1700+i*140,.8,101+i);tone(b,t+.2,.29,290,.13,{f1:520,sh:'saw',att:.08,tau:.3,am:u=>.55+.45*Math.sin(u*PI2*31)})}hum(b,62,.07,{sh:'saw'})}],
    // slow nod: groan up, clunk, sigh down, clunk
    pump:[3,.1,b=>{tone(b,.05,1.35,58,.34,{f1:92,sh:'saw',att:.35,am:u=>.75+.25*Math.sin(u*PI2*9)});tone(b,.05,1.35,232,.2,{f1:368,sh:'saw',att:.4,am:u=>.6+.4*Math.sin(u*PI2*9)});for(let i=0;i<9;i++)ring(b,.15+i*.14,760+i*22,.07,.01,[1,1.7]);ring(b,1.42,210,.5,.09);tone(b,1.42,.18,75,.8,{f1:45,tau:.05});
      noise(b,1.6,1.15,.55,{type:'bp',f0:1400,f1:320,q:1.4,att:.3});tone(b,1.6,1.1,88,.2,{f1:55,sh:'saw',att:.2});ring(b,2.82,150,.45,.08);tone(b,2.82,.16,62,.7,{f1:40,tau:.05});tone(b,.5,.12,900,.07,{f1:700,tau:.03})}],
    // rotary grinding: fast chatter over a deep drone, a pipe clank every turn
    rig:[2.4,.13,b=>{for(let i=0;i<24;i++){const t=i*.1;noise(b,t,.085,.55+(i%3?0:.3),{type:'bp',f0:620+(i%6)*90,q:3,tau:.03,seed:300+i});tone(b,t,.08,70,.35,{f1:50,tau:.03})}ring(b,0,330,.8,.16,[1,1.51,2.33,3.9]);ring(b,1.2,295,.55,.14,[1,1.51,2.33,3.9]);hum(b,41,.14,{sh:'saw'});hum(b,83,.14,{sh:'sq'})}],
    // furnace roar that breathes, crackle, a ladle chime
    smelter:[3.2,.085,b=>{bed(b,.9,{f0:330,q:.7,lm:u=>.72+.28*Math.sin(u/3.2*PI2*2)});bed(b,.12,{type:'bp',f0:1900,q:.9});grains(b,0,3.1,46,.45,2600,1.2,411,.004);ring(b,2.35,880,.16,.14,[1,2.41,3.9]);hum(b,100,.07)}],
    // press: servo wind-up, STAMP, air release
    maker:[1.6,.1,b=>{tone(b,0,.62,240,.22,{f1:640,sh:'saw',att:.08,am:u=>.6+.4*Math.sin(u*PI2*38)});tone(b,.66,.3,130,1,{f1:48,tau:.07});ring(b,.66,520,.55,.07);noise(b,.66,.06,.8,{f0:4200,tau:.02});noise(b,.9,.5,.3,{type:'hp',f0:3200,att:.02,tau:.14});ring(b,1.34,940,.1,.03);ring(b,1.46,840,.08,.03);hum(b,75,.06,{sh:'tri'})}],
    // two arms that answer each other, ratchets and clicks
    assembler:[2.4,.095,b=>{const arm=(t,f,g)=>{tone(b,t,.34,f,g,{f1:f*1.6,sh:'sq',att:.04,am:u=>.55+.45*Math.sin(u*PI2*52)});tone(b,t+.36,.2,f*1.6,g*.7,{f1:f*1.2,sh:'sq',att:.03});ring(b,t+.6,1250,.3,.025)};arm(0,330,.17);arm(1.2,247,.17);
      for(const t of[.76,.83,.9,.97,1.96,2.03,2.1,2.17])ring(b,t,2100,.16,.01,[1,1.7]);tone(b,.6,.15,110,.55,{f1:60,tau:.04});tone(b,1.8,.15,98,.55,{f1:55,tau:.04});hum(b,55,.08,{sh:'tri'})}],
    // column bubbling, low roar, a steam valve lifting
    refinery:[4,.095,b=>{const r=rnd(77);for(let i=0;i<60;i++){const t=r()*3.96,f=150+r()*r()*520;tone(b,t,.09,f,.22+r()*.2,{f1:f*1.9,tau:.028,att:.004})}bed(b,.55,{f0:210,q:.8});noise(b,2.6,1.1,.5,{type:'hp',f0:2400,att:.06,tau:.36});ring(b,2.58,420,.18,.05);hum(b,48,.12)}],
    // firebox crackle and a three-a-second chug
    burner:[2,.085,b=>{for(let i=0;i<6;i++){const t=i/3;noise(b,t,.22,1-(i%2)*.4,{type:'bp',f0:560,f1:250,q:1.3,tau:.065,seed:500+i});tone(b,t,.14,92,.24,{f1:64,tau:.05})}grains(b,0,1.95,26,.7,2100,.8,523,.003);bed(b,.6,{type:'bp',f0:380,q:1.2,lm:u=>.7+.3*Math.sin(u*PI2*3)})}],
    // big diesel: firing strokes and valve tick
    oilgen:[1.6,.125,b=>{for(let i=0;i<16;i++){const t=i*.1,a=[1,.66,.82,.6][i%4];tone(b,t,.1,96,.5*a,{f1:52,sh:'saw',tau:.04});noise(b,t,.075,1.1*a,{type:'bp',f0:520,q:2,tau:.022,seed:600+i});if(i%2)ring(b,t+.05,1700,.14,.008,[1,1.6])}hum(b,39,.14,{sh:'sq'});hum(b,234,.05,{sh:'saw'})}],
    // airship: two big slow propellers beating against each other
    airship:[2,.11,b=>{for(let i=0;i<20;i++){const t=i*.1;tone(b,t,.095,58,.5,{f1:44,sh:'tri',tau:.04});noise(b,t,.08,.45,{type:'bp',f0:260,q:1.3,tau:.025,seed:700+i})}hum(b,41,.25,{sh:'saw'});hum(b,61.5,.12,{sh:'tri'})}],
    // tall open flame: turbulent roar that flutters
    flare:[2.6,.09,b=>{bed(b,1,{f0:760,q:.6,lm:u=>.62+.22*Math.sin(u/2.6*PI2*9)+.16*Math.sin(u/2.6*PI2*23)});bed(b,.18,{type:'bp',f0:2600,q:.7})}],
    // launch hydraulics: a slow deep pulse and a beacon
    terminal:[4,.11,b=>{for(const t of[0,2]){tone(b,t,1.2,62,.45,{f1:44,att:.06,tau:.45});tone(b,t,.9,186,.2,{f1:132,sh:'saw',att:.08,tau:.3});noise(b,t+.1,.9,.55,{type:'bp',f0:500,f1:2400,q:2,att:.4})}tone(b,1,.5,880,.3,{tau:.15});tone(b,1,.5,1320,.1,{tau:.1});tone(b,3,.5,660,.28,{tau:.15});hum(b,45,.08,{sh:'saw'})}],
    // rollers ticking over rubber
    belt:[1.1,.035,b=>{for(let i=0;i<6;i++){const t=i*1.1/6;ring(b,t,i%2?620:540,.35,.012,[1,2.2]);tone(b,t,.04,150,.2,{tau:.012})}bed(b,.3,{type:'bp',f0:420,q:1})}],
    splitter:[1.2,.035,b=>{ring(b,0,700,.5,.025,[1,1.9,3.1]);ring(b,.4,930,.4,.02,[1,1.9]);ring(b,.8,560,.4,.025,[1,1.9]);bed(b,.12,{f0:400})}],
    merger:[1.2,.035,b=>{ring(b,0,480,.5,.03,[1,1.9,3.1]);ring(b,.6,620,.45,.03,[1,1.9]);bed(b,.12,{f0:400})}],
    lamp:[1,.016,b=>{hum(b,100,.25);hum(b,200,.45);hum(b,300,.2);hum(b,600,.05,{sh:'sq'})}],
    // booster: a rising-falling whine
    booster:[1.2,.07,b=>{tone(b,0,.6,180,.3,{f1:300,sh:'saw',att:.05});tone(b,.6,.6,300,.3,{f1:180,sh:'saw',att:.05});bed(b,.5,{f0:420});for(let i=0;i<4;i++)tone(b,i*.3,.12,70,.5,{f1:50,tau:.04})}],
    // water driven down a well: deep double thud and a gurgle
    injector:[2.2,.09,b=>{tone(b,0,.4,82,.7,{f1:44,sh:'tri',tau:.12});ring(b,0,230,.25,.05);tone(b,.34,.35,74,.45,{f1:44,sh:'tri',tau:.1});ring(b,.34,200,.18,.05);noise(b,.45,1.5,1,{type:'bp',f0:1100,f1:320,q:2,att:.2,am:u=>.6+.4*Math.sin(u*PI2*11)});ring(b,1.95,310,.3,.06)}],
    // gas hissing out
    vent:[1.5,.07,b=>{bed(b,1,{type:'hp',f0:2200,lm:u=>.8+.2*Math.sin(u/1.5*PI2*13)});bed(b,.4,{type:'bp',f0:900,q:3})}],
    // blender: paddles slapping thick liquid, gears under them
    blender:[1.8,.095,b=>{for(let i=0;i<3;i++){const t=i*.6;noise(b,t,.4,.8,{type:'bp',f0:420,f1:1300,q:2.2,att:.12,tau:.12,seed:950+i});tone(b,t+.22,.14,150,.3,{f1:380,tau:.04,att:.02});ring(b,t,1100,.12,.02,[1,1.5])}hum(b,66,.14,{sh:'saw'});hum(b,199,.07,{sh:'sq',am:u=>.6+.4*Math.sin(u*PI2*5)})}],
    // sump pump: a wet suck and a gulp
    sump:[1.4,.075,b=>{noise(b,0,.7,.9,{type:'bp',f0:300,f1:1500,q:3,att:.45});tone(b,.72,.18,420,.6,{f1:110,tau:.06});noise(b,.74,.4,.45,{f0:700,tau:.1});tone(b,1.02,.1,260,.25,{f1:600,tau:.03});hum(b,92,.12,{sh:'tri'})}],
    // conveyor lift: chain links climbing
    lift:[1,.04,b=>{for(let i=0;i<8;i++){ring(b,i*.125,880+i*55,.3,.014,[1,1.74]);tone(b,i*.125,.05,170,.2,{tau:.015})}hum(b,120,.08,{sh:'saw'})}],
    // any other powered machine
    generic:[2,.075,b=>{hum(b,58,.14,{sh:'saw'});hum(b,233,.1,{sh:'tri'});for(let i=0;i<4;i++){noise(b,i*.5,.1,.5,{type:'bp',f0:800,q:2,tau:.03,seed:700+i});tone(b,i*.5,.1,120,.4,{f1:70,tau:.03})}}],
    // ---- world loops
    // oil and gas coming out under pressure
    gush:[3,.24,b=>{bed(b,1,{f0:900,q:.6,lm:u=>.8+.2*Math.sin(u/3*PI2*7)});bed(b,.5,{type:'bp',f0:2800,q:.8,lm:u=>.7+.3*Math.sin(u/3*PI2*17)});bed(b,.6,{f0:110});grains(b,0,2.9,70,.7,1200,1.4,811,.008)}],
    // something huge under the rock: a heartbeat of pressure
    pressure:[2,.1,b=>{for(const[t,a]of[[0,1],[.28,.65],[1,.9],[1.28,.55]])tone(b,t,.6,54,a,{f1:33,att:.02,tau:.14});bed(b,.55,{f0:85,q:1.2,lm:u=>.6+.4*Math.sin(u/2*PI2*3)});hum(b,36,.2,{sh:'tri'})}],
    seep:[2,.05,b=>{bed(b,.6,{type:'bp',f0:3400,q:2,lm:u=>.5+.5*Math.sin(u/2*PI2*5)});const r=rnd(91);for(let i=0;i<26;i++){const f=220+r()*500;tone(b,r()*1.95,.06,f,.35,{f1:f*1.7,tau:.02})}}],
    wind:[7,.06,b=>{bed(b,1,{type:'bp',f0:330,q:.9,lm:u=>.55+.3*Math.sin(u/7*PI2)+.15*Math.sin(u/7*PI2*3)});bed(b,.14,{type:'bp',f0:1200,q:1.4,lm:u=>Math.max(0,Math.sin(u/7*PI2*2))})}],
    cave:[8,.035,b=>{bed(b,1,{f0:110,q:1,lm:u=>.7+.3*Math.sin(u/8*PI2*2)});for(const[t,f]of[[1.1,1150],[3.7,880],[4.02,1320],[6.4,990]]){tone(b,t,.16,f,.3,{f1:f*1.5,tau:.035});tone(b,t+.21,.12,f*1.01,.08,{f1:f*1.45,tau:.03})}}],
    // sand driven on a gale: a hiss that gusts
    storm:[6,.09,b=>{bed(b,1,{type:'bp',f0:1700,q:.6,lm:u=>.55+.3*Math.sin(u/6*PI2*2)+.15*Math.sin(u/6*PI2*7)});bed(b,.7,{type:'bp',f0:420,q:2.2,lm:u=>.5+.5*Math.sin(u/6*PI2*3+1)});grains(b,0,5.9,120,.25,4200,.9,861,.002,3)}],
    rain:[5,.07,b=>{bed(b,.55,{type:'hp',f0:1800});bed(b,.4,{f0:600});grains(b,0,4.95,420,.5,2400,1.6,871,.0025,4);const r=rnd(93);for(let i=0;i<40;i++){const f=700+r()*1600;tone(b,r()*4.95,.03,f,.14,{f1:f*1.6,tau:.008})}}],
    crickets:[3,.012,b=>{for(const[t,f,n]of[[0,4300,5],[.9,3900,4],[1.6,4300,5],[2.4,4600,3]])for(let i=0;i<n;i++)tone(b,t+i*.055,.035,f,.5,{att:.008})}],
    engine:[1,.12,b=>{for(let i=0;i<20;i++){const t=i*.05,a=i%4?.6:1;tone(b,t,.05,110,a,{f1:60,sh:'saw',tau:.022});noise(b,t,.03,.35*a,{f0:1300,tau:.01,seed:900+i})}hum(b,58,.3,{sh:'sq'})}],
  };

  // ---- one-off sounds: [seconds, peak, build(b, variant)]
  const thud=(b,t,f,a,tau)=>tone(b,t,tau*5,f,a,{f1:f*.45,tau,att:.002});
  // one bite into each layer: topsoil, clay, sandstone, limestone, oil shale, basalt
  const DIG=[
    [.34,.62,(b,v)=>{thud(b,0,90,.8,.05);noise(b,0,.2,.7,{f0:650,f1:220,tau:.055,seed:11+v});grains(b,.01,.2,18,.4,2300,1,21+v,.004,1.2)}],
    [.4,.66,(b,v)=>{thud(b,0,110,1,.07);noise(b,.01,.26,.7,{type:'bp',f0:850,f1:230,q:3,att:.02,tau:.09,seed:31+v});tone(b,.1,.2,160+v*18,.18,{f1:420,tau:.06,att:.02});noise(b,0,.05,.5,{f0:900,tau:.02,seed:32+v})}],
    [.36,.66,(b,v)=>{thud(b,0,120,.6,.04);noise(b,0,.06,.9,{type:'bp',f0:1800,q:1.2,tau:.02,seed:41+v});grains(b,.02,.28,34,.8,2400+v*200,.7,51+v,.005,2.5)}],
    [.42,.68,(b,v)=>{thud(b,0,140,.6,.035);ring(b,0,1180+v*90,.45,.035,[1,1.47,2.29,3.1]);noise(b,0,.03,1,{type:'hp',f0:2600,tau:.008,seed:61+v});grains(b,.05,.3,12,.6,3600,.5,71+v,.004,5)}],
    [.44,.68,(b,v)=>{thud(b,0,95,.8,.05);for(let i=0;i<5;i++){const t=i*.035+(i&1)*.012;ring(b,t,640+((i*277+v*131)%700),.3-i*.035,.022,[1,1.32,2.05])}noise(b,0,.14,.45,{type:'bp',f0:3100,q:2,tau:.04,seed:81+v});tone(b,.12,.16,200,.12,{f1:380,tau:.05,att:.02})}],
    [.62,.72,(b,v)=>{thud(b,0,75,1,.09);ring(b,0,430+v*35,.55,.13,[1,2.32,3.86,5.7]);noise(b,0,.04,1.1,{f0:5000,tau:.01,seed:91+v});grains(b,.03,.2,10,.5,1700,.6,95+v,.006,3)}],
  ];
  // one footstep on: 0 soil, 1 rock, 2 wet oil, 3 metal or concrete
  const STEP=[
    [.16,.24,(b,v)=>{noise(b,0,.12,.8,{f0:520,tau:.028,seed:111+v});grains(b,.01,.09,8,.5,2600,1,121+v,.003,1);thud(b,0,95,.5,.02)}],
    [.14,.24,(b,v)=>{noise(b,0,.04,.8,{type:'bp',f0:1500+v*150,q:1.5,tau:.01,seed:131+v});grains(b,.012,.07,6,.4,3200,.6,141+v,.002,3);thud(b,0,130,.5,.015)}],
    [.3,.24,(b,v)=>{noise(b,0,.2,.8,{type:'bp',f0:700,f1:240,q:2.5,att:.015,tau:.06,seed:151+v});tone(b,.05,.14,180+v*30,.25,{f1:520,tau:.04,att:.02})}],
    [.22,.24,(b,v)=>{ring(b,0,380+v*40,.5,.035,[1,2.1,3.3]);thud(b,0,110,.7,.025);noise(b,0,.02,.5,{f0:3000,tau:.006,seed:161+v})}],
  ];
  STEP.push(
    [.2,.22,(b,v)=>{noise(b,0,.14,.55,{type:'bp',f0:1900+v*200,q:.7,att:.012,tau:.04,seed:261+v});grains(b,.01,.1,16,.45,3900,.7,271+v,.0018,2);thud(b,0,85,.45,.02)}],
    [.26,.22,(b,v)=>{noise(b,0,.18,.45,{type:'hp',f0:2600,att:.03,tau:.05,seed:281+v});grains(b,.02,.16,24,.4,4800,.9,291+v,.0015,3);thud(b,0,90,.45,.022)}],
    [.14,.22,(b,v)=>{thud(b,0,150+v*14,.8,.018);noise(b,0,.03,.8,{type:'bp',f0:2300,q:1.1,tau:.007,seed:301+v});noise(b,.04,.07,.2,{type:'hp',f0:3000,tau:.02,seed:311+v})}],
    [.3,.24,(b,v)=>{noise(b,0,.12,.8,{type:'bp',f0:1100,f1:420,q:1.4,tau:.035,seed:321+v});grains(b,.01,.07,9,.5,2200,.8,331+v,.003,2);noise(b,.09,.18,.4,{type:'bp',f0:600,f1:1900,q:3,att:.06,tau:.05,seed:341+v});thud(b,0,100,.5,.02)}],
    [.24,.25,(b,v)=>{grains(b,0,.17,38,.75,2300+v*250,1.1,351+v,.003,3);thud(b,0,115,.55,.022);for(let i=0;i<3;i++)ring(b,.02+i*.045,2600+i*420+v*130,.1,.006,[1,1.7])}]);
  const notes=(b,list,step,sh,a,tau)=>list.forEach((f,i)=>{tone(b,i*step,tau*4,f,a,{sh,tau});tone(b,i*step,tau*3,f*2.01,a*.25,{tau:tau*.6})});
  const SFX={
    pick:[.35,.55,(b,v)=>{ring(b,0,1450+v*140,.6,.06,[1,1.58,2.71]);noise(b,0,.05,.8,{type:'bp',f0:2600,q:2,tau:.012,seed:171+v});grains(b,.03,.18,9,.4,2000,.8,175+v)}],
    chop:[.3,.62,(b,v)=>{thud(b,0,170,1,.045);noise(b,0,.14,.8,{type:'bp',f0:950+v*100,q:2,tau:.035,seed:181+v});ring(b,0,300+v*25,.4,.03,[1,1.7,2.6])}],
    place:[.5,.56,b=>{thud(b,0,135,1,.07);noise(b,0,.1,.5,{f0:1800,f1:500,tau:.03});ring(b,.05,610,.28,.06,[1,2.4,4.1]);ring(b,.12,915,.18,.05,[1,2.4]);noise(b,.14,.3,.15,{type:'hp',f0:3000,att:.02,tau:.08})}],
    remove:[.4,.26,b=>{tone(b,0,.3,520,.5,{f1:140,sh:'tri',tau:.1});for(let i=0;i<4;i++)ring(b,i*.05,760-i*110,.28,.025,[1,1.8])}],
    ui:[.07,.17,b=>{tone(b,0,.06,760,.8,{sh:'tri',tau:.02});tone(b,0,.03,1520,.2,{tau:.01})}],
    deny:[.28,.2,b=>{tone(b,0,.1,180,.6,{sh:'sq',tau:.06});tone(b,.1,.16,135,.6,{sh:'sq',tau:.08})}],
    craft:[.5,.34,b=>{for(let i=0;i<3;i++){noise(b,i*.045,.015,.9,{type:'bp',f0:2100+i*350,q:2.5,tau:.004,seed:601+i});thud(b,i*.045,170+i*20,.35,.012)}ring(b,.15,840,.5,.07,[1,1.5,2.76]);thud(b,.15,110,.8,.04);notes(b,[523,784],.065,'tri',.3,.06)}],
    unlock:[1.5,.5,b=>{thud(b,0,95,1.2,.14);noise(b,0,.05,.6,{f0:3000,tau:.012,seed:611});ring(b,0,196,.35,.2,[1,2,3.01,4.2]);notes(b,[392,494,587,784,988],.09,'tri',.45,.22);tone(b,.36,1,196,.3,{att:.05,tau:.45});grains(b,.36,.6,30,.12,6000,.6,191,.01,6)}],
    scan:[1.3,.3,b=>{tone(b,0,1,420,.55,{f1:1500,att:.02,tau:.5});tone(b,.16,.8,840,.2,{f1:2400,tau:.3});for(let i=1;i<4;i++)tone(b,.3*i,.4,1500,.16/i,{f1:1350,tau:.09})}],
    trip:[.9,.46,b=>{tone(b,0,.75,300,.7,{f1:40,sh:'saw',tau:.3});noise(b,0,.18,.9,{type:'hp',f0:3000,tau:.05});thud(b,0,90,.9,.08)}],
    boom:[2,.82,b=>{thud(b,0,95,1.4,.28);noise(b,0,.12,1.2,{f0:5000,f1:900,tau:.05});noise(b,.02,1.8,1.3,{f0:1100,f1:60,tau:.42});grains(b,.25,1.4,44,.35,1100,1.2,201,.01);soft(b,1.6)}],
    // the strike: crack, ground-shaking drop, then the column roaring up and debris falling
    strike:[5.5,.98,b=>{noise(b,0,.09,1.6,{type:'hp',f0:900,tau:.03,seed:211});thud(b,0,120,1.6,.3);tone(b,.02,2.6,52,1.1,{f1:27,att:.02,tau:1});
      noise(b,.05,5.3,1.5,{f0:220,f1:2600,q:.7,att:.45,tau:2.6,am:u=>.82+.18*Math.sin(u*PI2*13),seed:212});noise(b,.25,4.6,.55,{type:'bp',f0:700,f1:3400,q:2.5,att:.7,tau:1.8,seed:213});
      tone(b,.3,2.8,70,.5,{f1:150,sh:'saw',att:.5,tau:1.4,am:u=>.6+.4*Math.sin(u*PI2*19)});ring(b,.04,160,.6,.4,[1,1.47,2.09,2.9]);grains(b,.5,4.4,120,.55,1300,1.5,214,.01);for(const[t,f]of[[.9,84],[1.7,70],[2.9,62]])thud(b,t,f,.6,.12);soft(b,1.8)}],
    // shipment leaving: engines and a long climb
    launch:[6,.8,b=>{thud(b,0,70,1,.3);noise(b,0,6,1.3,{f0:180,f1:1500,att:.8,tau:3.5,am:u=>.85+.15*Math.sin(u*PI2*17),seed:221});tone(b,0,6,38,.6,{f1:95,sh:'saw',att:1,tau:3});noise(b,1,5,.3,{type:'bp',f0:600,f1:3000,q:2,att:2,tau:2});soft(b,1.4)}],
    // rock under pressure
    groan:[2.6,.3,(b,v)=>{const f=[62,48,75][v%3];tone(b,0,2.4,f,.7,{f1:f*(v%2?1.35:.7),sh:'saw',att:.7,am:u=>.55+.45*Math.sin(u*PI2*(7+v*3+u*4))});noise(b,.2,2.1,.5,{type:'bp',f0:240+v*60,f1:140,q:6,att:.6,seed:231+v});tone(b,.5,1.4,f*3.02,.18,{f1:f*2.6,att:.4,am:u=>.5+.5*Math.sin(u*PI2*23)});grains(b,1.2,1.1,7,.4,900,.8,241+v,.008,4)
      const k=Math.round(SR*.3);for(let i=b.length-k;i<b.length;i++)b[i]*=(b.length-i)/k}],
    // hollow knock: there is a space behind this rock
    knock:[.7,.4,(b,v)=>{thud(b,0,150,.7,.06);ring(b,0,118+v*9,.9,.14,[1,1.62,2.41]);tone(b,.09,.3,96,.35,{f1:70,tau:.09})}],
    bird:[.7,.06,(b,v)=>{const f=[2600,3100,2200][v%3];for(let i=0;i<2+v%3;i++)tone(b,i*.13,.09,f*(1+i*.06),.7,{f1:f*(v%2?1.5:.75),att:.012,tau:.05})}],
    clunk:[.3,.16,b=>{ring(b,0,190,.7,.05,[1,2.3,3.7]);thud(b,0,80,.6,.04)}],
    // ---- machine beats (fire('beat',b,kind)): short, sharp at the front, each a different shape so a yard has a rhythm
    // the ram lands: a chest thump, the die ringing, air let out
    b_press:[.55,.78,(b,v)=>{noise(b,0,.035,1.3,{f0:5200,tau:.008,seed:401+v});thud(b,0,150,1.5,.06);ring(b,.004,372+v*19,.55,.07,[1,1.52,2.74,4.1]);noise(b,.09,.3,.22,{type:'hp',f0:3400,att:.015,tau:.08,seed:404+v})}],
    // hammer on work
    b_hit:[.35,.62,(b,v)=>{noise(b,0,.02,1,{type:'hp',f0:2400,tau:.004,seed:411+v});ring(b,0,980+v*75,.8,.055,[1,1.47,2.56,3.9]);thud(b,0,190,.6,.025)}],
    // drill into rock
    b_rock:[.45,.7,(b,v)=>{thud(b,0,115,1.3,.05);noise(b,0,.06,.9,{type:'bp',f0:1300+v*180,q:1.2,tau:.016,seed:421+v});grains(b,.02,.28,26,.6,2000+v*230,.9,424+v,.004,2)}],
    // liquid going into something: rising glug
    b_pour:[.8,.28,(b,v)=>{noise(b,0,.7,.45,{type:'bp',f0:420,f1:1500+v*120,q:2.2,att:.08,tau:.3,seed:431+v});const r=rnd(437+v);for(let i=0;i<14;i++){const t=.04+r()*.55,f=170+r()*260+t*400;tone(b,t,.06,f,.35,{f1:f*1.8,tau:.02,att:.004})}}],
    b_spark:[.3,.34,(b,v)=>{const r=rnd(441+v);for(let i=0;i<16;i++)noise(b,r()*.2,.012,.5+r(),{type:'hp',f0:3800+r()*2600,tau:.003,seed:443+i+v*17});tone(b,0,.16,118,.25,{sh:'sq',tau:.05,am:u=>.5+.5*Math.sin(u*PI2*100)})}],
    b_hiss:[.75,.34,(b,v)=>{noise(b,0,.7,.9,{type:'hp',f0:4300-v*350,f1:2300,att:.012,tau:.2,seed:451+v});noise(b,0,.3,.35,{type:'bp',f0:1200,q:1.4,tau:.08,seed:454+v});thud(b,0,210,.25,.012)}],
    b_clunk:[.35,.58,(b,v)=>{thud(b,0,95,1.1,.045);ring(b,0,236+v*21,.7,.045,[1,2.3,3.7]);noise(b,.055,.02,.45,{type:'bp',f0:1900,tau:.005,seed:461+v});ring(b,.06,540+v*30,.2,.02,[1,1.8])}],
    // a motor taking up speed, and letting it go
    spinup:[1,.3,b=>{tone(b,0,.95,32,.7,{f1:150,sh:'saw',att:.25,am:u=>.7+.3*Math.sin(u*u*PI2*16)});tone(b,.05,.9,96,.25,{f1:450,sh:'tri',att:.35});noise(b,0,.9,.25,{type:'bp',f0:250,f1:1400,q:1.5,att:.5,tau:.6,seed:471});thud(b,0,90,.8,.05)}],
    spindown:[1.6,.26,b=>{tone(b,0,1.4,140,.65,{f1:26,sh:'saw',att:.02,tau:.7,am:u=>.7+.3*Math.sin((2.4*u-u*u*.8)*PI2*9)});tone(b,0,1.2,420,.2,{f1:80,sh:'tri',tau:.45});noise(b,0,1,.2,{type:'bp',f0:1200,f1:200,q:1.5,tau:.4,seed:472});ring(b,1.42,170,.45,.05,[1,2.3]);thud(b,1.42,70,.7,.04)}],
    // ---- hands and happenings
    // picking something up: a small bright pluck; a streak plays it higher each time
    take:[.3,.3,b=>{tone(b,0,.22,587,.8,{sh:'tri',tau:.06,att:.002});tone(b,0,.15,1761,.2,{tau:.03});noise(b,0,.012,.35,{type:'bp',f0:2500,tau:.003,seed:481})}],
    // a building coming to rest: weight, creak, grit settling
    drop:[.8,.7,(b,v)=>{thud(b,0,105,1.7,.11);noise(b,0,.14,.7,{f0:1400,f1:240,tau:.035,seed:491+v});ring(b,.02,190+v*14,.4,.11,[1,2.1,3.4,5.2]);tone(b,.13,.2,260,.14,{f1:200,sh:'saw',att:.04,tau:.07});grains(b,.05,.55,30,.22,2700,1,494+v,.004,2);thud(b,.2,80,.35,.04)}],
    // taking it down: ratchet, then the parts clattering into your pack
    teardown:[.75,.5,(b,v)=>{for(let i=0;i<6;i++){noise(b,i*.035,.014,.8,{type:'bp',f0:2300+i*160,q:3,tau:.004,seed:501+i+v*9})}thud(b,.24,120,1,.05);const r=rnd(507+v);for(let i=0;i<9;i++)ring(b,.26+r()*.3,500+r()*1600,.3*(1-i/14),.02,[1,1.7,2.9])}],
    // pry bar on a crate: a crack of timber and the bar singing
    pry:[.35,.6,(b,v)=>{noise(b,0,.05,1.2,{type:'bp',f0:1500+v*260,q:1.4,tau:.012,seed:511+v});grains(b,.008,.12,16,.7,1900,1.1,514+v,.003,3);thud(b,0,140,.9,.035);ring(b,0,1240+v*90,.18,.05,[1,1.58,2.7])}],
    crate:[1.1,.75,b=>{noise(b,0,.1,1.4,{f0:4200,f1:700,tau:.03,seed:521});thud(b,0,120,1.3,.07);grains(b,.01,.4,60,.8,1500,1.4,522,.005,2.5);for(const[t,f]of[[.3,170],[.46,240],[.55,205]])ring(b,t,f,.45,.04,[1,2.3,3.9]);for(let i=0;i<8;i++)ring(b,.18+i*.06,900+i*170,.16,.04,[1,1.58])}],
    // canvas snapping open overhead
    chute:[1.3,.45,b=>{noise(b,0,.18,1.3,{f0:2600,f1:350,att:.02,tau:.05,seed:531});thud(b,.03,90,1,.07);noise(b,.1,1.15,.5,{type:'bp',f0:620,q:.8,att:.1,tau:.55,seed:532,am:u=>.45+.55*Math.abs(Math.sin(u*PI2*5.5))})}],
    cratethud:[.9,.75,b=>{thud(b,0,80,1.8,.13);noise(b,0,.3,.8,{f0:900,f1:150,tau:.07,seed:541});ring(b,.01,128,.5,.09,[1,1.62,2.4]);grains(b,.04,.6,40,.3,2100,1.2,542,.005,2)}],
    // cargo airship: two-tone horn, and the mooring winch
    horn:[2.4,.5,b=>{for(const[f,a]of[[98,.7],[146.8,.45],[196,.2]])tone(b,0,2.2,f,a,{sh:'saw',att:.18,am:u=>.92+.08*Math.sin(u*PI2*5)});noise(b,0,2.2,.12,{type:'bp',f0:700,att:.2,tau:2,seed:551});const k=Math.round(SR*.5);for(let i=b.length-k;i<b.length;i++)b[i]*=(b.length-i)/k}],
    winch:[1.8,.34,b=>{for(let i=0;i<22;i++){noise(b,i*.075,.02,.7,{type:'bp',f0:1700,q:3,tau:.006,seed:561+i});thud(b,i*.075,160,.25,.01)}tone(b,0,1.75,74,.4,{f1:92,sh:'saw',att:.15});ring(b,1.68,240,.6,.035,[1,2.3,3.7])}],
  };
  const make=(secs,build,v)=>{const b=buf(secs);build(b,v);return b};
  // one loop, levelled by loudness
  function loop(k){const[s,r,f]=LOOPS[k]||LOOPS.generic;return toRms(make(s,f),r)}
  // one sound, levelled by peak; kind is a name, ['dig',layer] or ['step',surface]
  function shot(k,v=0,i=0){const[s,p,f]=k==='dig'?DIG[i]:k==='step'?STEP[i]:SFX[k];return toPeak(make(s,f,v),p)}
  return{SR,LOOPS,SFX,DIG,STEP,loop,shot,tone,noise,bed,ring,hum,grains,rnd,rms,peak}
})();

// ---- the mixer: works on a live or an offline context
function sndRig(c){
  const cache=new Map(),abuf=(key,make)=>{let b=cache.get(key);if(!b){const d=make();b=c.createBuffer(1,d.length,sndDSP.SR);b.getChannelData(0).set(d);cache.set(key,b)}return b};
  const G=(v,to)=>{const g=c.createGain();g.gain.value=v;if(to)g.connect(to);return g};
  const lim=c.createDynamicsCompressor();lim.threshold.value=-7;lim.knee.value=6;lim.ratio.value=14;lim.attack.value=.004;lim.release.value=.22;lim.connect(c.destination);
  const master=G(.5,lim),sfx=G(1,master),loud=G(1,master),mach=G(1,master),amb=G(1,master),mus=G(1,master);
  // cave echo: a generated impulse with a few early slaps and a dark tail
  const verb=c.createConvolver(),ir=c.createBuffer(2,Math.round(c.sampleRate*1.8),c.sampleRate);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch),r=sndDSP.rnd(5+ch*40);let lp=0;for(let i=0;i<d.length;i++){const t=i/c.sampleRate;lp+=(r()*2-1-lp)*(.5*Math.exp(-t*2)+.08);d[i]=t<.012?0:lp*Math.exp(-t/.42)*.5}for(const[t,a]of[[.031,.5],[.067,.36],[.118,.27],[.19,.17]])d[Math.round((t+ch*.006)*c.sampleRate)]+=a}
  verb.buffer=ir;const wet=G(0,master);verb.connect(wet);const send=G(1,verb);sfx.connect(send);mach.connect(send);loud.connect(send);
  // play a buffer once
  function play(b,{t=c.currentTime,gain=1,rate=1,pan=0,lp=0,to=sfx}={}){const s=c.createBufferSource();s.buffer=b;s.playbackRate.value=rate;let n=s;
    if(lp){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=lp;n.connect(f);n=f}
    const g=G(gain);n.connect(g);n=g;if(pan&&c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan;n.connect(p);n=p}n.connect(to);s.start(t);return s}
  const shot=(k,o={},v=0,i=0)=>play(abuf(k+':'+i+':'+v,()=>sndDSP.shot(k,v,i)),o);
  // a looping voice with its own distance filter and pan
  function voice(kind,to=mach){const s=c.createBufferSource();s.buffer=abuf('loop:'+kind,()=>sndDSP.loop(kind));s.loop=true;
    const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=12000;const g=G(0),p=c.createStereoPanner?c.createStereoPanner():G(1);s.connect(f);f.connect(g);g.connect(p);p.connect(to);
    return{kind,s,f,g,p,started:false,
      // move towards a level; spin-up and run-down bend the pitch
      set(gain,pan=0,cut=12000,rate=1,t=c.currentTime,tc=.08){if(!this.started){this.started=true;s.playbackRate.setValueAtTime(rate*.62,t);s.start(t,Math.random()*s.buffer.duration*.999)}g.gain.setTargetAtTime(gain,t,tc);p.pan?.setTargetAtTime(pan,t,.05);f.frequency.setTargetAtTime(cut,t,.08);s.playbackRate.setTargetAtTime(rate,t,.18)},
      stop(t=c.currentTime){g.gain.setTargetAtTime(0,t,.12);s.playbackRate.setTargetAtTime(.45,t,.22);if(this.started)s.stop(t+.8)}}}
  return{c,master,sfx,loud,mach,amb,mus,wet,send,lim,play,shot,voice,abuf}}

// ---- which beats get heard: forty machines must stay a rhythm, not a wash
// Each kind may not repeat within a short gap, only so many beats sound at once, and the busier it is the softer each.
const sndBeatGate=()=>{const last={},live=[];return(t,kind,gain)=>{if(gain<.03)return 0;
  for(let i=live.length;i--;)if(live[i].end<=t)live.splice(i,1);
  if(t-(last[kind]??-9)<.085&&t>=(last[kind]??-9))return 0;
  if(live.length>=(gain>.7?11:8))return 0;
  last[kind]=t;live.push({end:t+.35,g:gain});return gain*Math.min(1,1.7/Math.sqrt(live.length+1))}};
// what a beat sounds like on each machine: [rate (bigger is lower), sound for 'hit']
const SND_BEAT={miner:[.85,'b_rock'],rig:[.68,'b_rock'],pump:[.72],refinery:[.8],smelter:[.9],maker:[1],assembler:[1.28],blender:[.9],oilgen:[.82],burner:[.95],booster:[1.1],injector:[1.05]};

// ---- where a sound is, seen from the listener
const sndPlace=(dx,dy,dz,yaw,occluded)=>{const d=Math.hypot(dx,dy,dz),near=3,far=46;
  let gain=near/(near+Math.max(0,d-near)*.75)*clamp((far-d)/14,0,1),cut=450+13000*Math.exp(-d/17);
  if(occluded){gain*=.4;cut*=.22}
  // at yaw 0 the player faces -z, so right is +x
  const pan=d<.5?0:clamp((dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.hypot(dx,dz,2),-1,1)*.8;return{gain,cut,pan,d}};

const snd=(()=>{
  let R=null,vol=.5,sfxVol=1;const voices=new Map(),world={},placed=new Map();let takeAt=-9,streak=0,tick=0,groanT=6,birdT=3,shipAt=-9,under=0,prox=0,proxD=99;
  const init=()=>{if(AC){AC.resume?.();return}try{AC=new(window.AudioContext||webkitAudioContext)();R=sndRig(AC);out=R.master;out.gain.value=vol;
    // render the sounds a few at a time so the first strike never stutters
    const q=[['strike'],['boom'],['gush'],['launch'],['pressure']];const next=()=>{const k=q.shift();if(!k||!R)return;try{sndDSP.LOOPS[k[0]]?R.abuf('loop:'+k[0],()=>sndDSP.loop(k[0])):R.abuf(k[0]+':0:0',()=>sndDSP.shot(k[0]))}catch(e){console.error(e)}setTimeout(next,120)};setTimeout(next,400)}catch(e){console.error('sound',e);AC=null;R=null}};
  const jit=(a=.08)=>1+(Math.random()-.5)*a, v3=()=>Math.random()*3|0;
  const one=(k,o={},v=0,i=0)=>{if(R)R.shot(k,o,v,i)};
  // distance from a point to the nearest untapped pool wall, in metres
  const poolDist=(x,y,z)=>{let best=99;for(const p of POCKETS){if(p.open)continue;const q=Math.hypot((x-p.x)/p.rx,(y-p.y)/p.ry,(z-p.z)/p.rx);best=Math.min(best,Math.max(0,(q-1)*p.ry))}return best};
  // what the player stands on, for footsteps
  const ground=()=>{if(POCKETS.some(p=>p.open&&Math.hypot(pl.x-p.x,pl.z-p.z)<p.rx&&pl.y<p.oil+.6))return 2;
    const top=surf(pl.x,pl.z),open=top-pl.y<1.2;
    // standing on something built rather than on the land
    if(dens(pl.x,pl.y-.25,pl.z)<0)return blds.some(b=>b.type==='foundation'&&Math.abs(pl.x-b.x)<2.1&&Math.abs(pl.z-b.z)<2.1&&Math.abs(pl.y-b.y-.5)<.5)?6:3;
    if(layerAt(pl.x,pl.y-.4,pl.z)>=2)return 1;if(!open)return 0;if(typeof wx==='object'&&wx.wet>.3)return 7;
    const r=typeof regionAt==='function'?regionAt(pl.x,pl.z).id:'';return r==='lake'?4:r==='canyon'?8:r==='tar'?7:5};
  // strike: everything else makes way
  const duck=(to,secs)=>{if(!R)return;const t=AC.currentTime;for(const g of[R.mach,R.amb,R.mus,R.sfx]){g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime((g===R.sfx?sfxVol:1)*to,t,.02);g.gain.setTargetAtTime(g===R.sfx?sfxVol:1,t+secs,1.2)}};
  const api={init,
    vol:v=>{vol=v;if(out)out.gain.value=v},
    dig:i=>{i=clamp(i|0,0,5);one('dig',{rate:jit(.12)},v3(),i);if(R){const d=poolDist(pl.x,pl.y,pl.z);if(d<7)one('knock',{t:AC.currentTime+.13,gain:clamp(1.2-d/8,.3,1),rate:jit(.06)+(7-d)*.02},v3())}},
    pick:()=>one('pick',{rate:jit()},v3()),chop:()=>one('chop',{rate:jit()},v3()),
    step:()=>{if(R)one('step',{rate:jit(.16),pan:(tick++&1)?.12:-.12},v3(),ground())},
    place:()=>one('place',{rate:jit(.05)}),remove:()=>one('remove'),ui:()=>one('ui'),deny:()=>one('deny'),craft:()=>one('craft'),
    // something went into your pack: each pick-up soon after the last is a step higher (a pentatonic run)
    take:()=>{if(!R)return;const t=performance.now()/1000;if(t-takeAt<.07)return;streak=t-takeAt<1.6?Math.min(streak+1,11):0;takeAt=t;
      one('take',{rate:Math.pow(2,([0,2,4,7,9][streak%5]+12*(streak/5|0))/12),gain:.8+streak*.02})},
    unlock:()=>{one('unlock');fire('fanfare','unlock')},scan:()=>one('scan'),
    // the strike; the same call marks a shipment leaving
    gusher:()=>{if(!R)return;if(AC.currentTime-shipAt<.5)return one('launch',{to:R.loud});duck(.3,2.5);one('strike',{to:R.loud});fire('fanfare','strike')},
    boom:()=>{one('boom',{to:R?.loud,rate:jit()})},trip:()=>one('trip'),hum:()=>{},
    // new calls for other files
    play:(name,o={})=>{if(R&&sndDSP.SFX[name])one(name,o,o.v||0)},
    // register a loop for a new machine: snd.loop('gaslift',[seconds,loudness,buf=>{...using sndDSP.tone/noise/ring}])
    loop:(kind,def)=>{sndDSP.LOOPS[kind]=def},
    // a sound at a place in the world
    at:(name,x,y,z,gain=1)=>{if(!R||!sndDSP.SFX[name])return;const s=sndPlace(x-pl.x,y-pl.y-1.6,z-pl.z,pl.yaw,false);if(s.gain>0)one(name,{gain:gain*Math.min(1,s.gain*1.6),pan:s.pan,lp:s.cut})},
    // a looping sound at a moving place (the airship, say): call every frame while it should be heard
    loopAt:(id,kind,x,y,z,gain=1,rate=1)=>{if(!R||!sndDSP.LOOPS[kind])return;const dx=x-pl.x,dy=y-pl.y-1.6,dz=z-pl.z,d=Math.hypot(dx,dy,dz),g=gain*clamp(14/(14+d),0,1)*clamp((220-d)/60,0,1),s=sndPlace(dx,dy,dz,pl.yaw,false);
      const v=(placed.get(id))??placed.set(id,{voice:R.voice(kind,R.mach)}).get(id);v.until=performance.now()+400;v.voice.set(g,s.pan,500+9000*Math.exp(-d/80),rate,undefined,.2)},
    // vehicle engine: speed 0..1, on true while driving
    engine:(v,on=true)=>{if(!R)return;if(!on){world.engine?.stop();delete world.engine;return}(world.engine??=R.voice('engine')).set(.35+v*.45,0,2500+v*6000,.7+v*.9)},
    sfxVol:v=>{sfxVol=v;if(R)R.sfx.gain.value=v},
    get rig(){return R},
    get state(){return{placed:placed.size,streak,beats:beatCount,under,prox,proxD,engine:!!world.engine,beds:Object.keys(world),ground:ground(),voices:[...voices.values()].map(v=>({kind:v.kind,id:v.id,gain:v.level}))}},
    update};

  // loop-kind of a building, or null when it makes no noise
  const ALIAS={gastap:'vent',sorter:'splitter',pmerger:'merger'},JOIN={splitter:1,merger:1,sorter:1,pmerger:1};
  const kindOf=b=>{const t=b.type;if(t==='belt')return b.items?.length?'belt':null;
    // belt junctions have no motor: they clack while something is on the way out
    if(JOIN[t])return outBelt(b,1)?.items?.length?ALIAS[t]||t:null;
    if(t==='lift')return b.act?'lift':null;if(!(b.spin>.03||(b.spin===undefined&&b.act)))return null;if(ALIAS[t])return ALIAS[t];if(sndDSP.LOOPS[t])return t;const d=BUILD[t];return d&&(d.mw||d.gen)&&t!=='pole'?'generic':null};
  const nearest=b=>{if(!b.pts)return b;let best=b.pts[0],bd=1e9;for(let i=1;i<b.pts.length;i++){const a=b.pts[i-1],z=b.pts[i],dx=z.x-a.x,dy=z.y-a.y,dz=z.z-a.z,k=clamp(((pl.x-a.x)*dx+(pl.y+1-a.y)*dy+(pl.z-a.z)*dz)/(dx*dx+dy*dy+dz*dz||1),0,1),p={x:a.x+dx*k,y:a.y+dy*k,z:a.z+dz*k},q=(p.x-pl.x)**2+(p.y-pl.y)**2+(p.z-pl.z)**2;if(q<bd){bd=q;best=p}}return best};
  const MAXV=14,PERKIND=3;
  // choose the voices that matter: the closest of each kind, fourteen in all
  function machines(deaf){const want=[];
    for(const b of blds){const k=kindOf(b);if(!k)continue;const p=nearest(b),dx=p.x-pl.x,dy=p.y-pl.y,dz=p.z-pl.z;if(dx*dx+dy*dy+dz*dz>2200)continue;
      const top=surf(p.x,p.z),s=sndPlace(dx,dy,dz,pl.yaw,(under>.5)!==(top-p.y>3));if(s.gain>.01)want.push({b,k,s})}
    want.sort((a,b)=>b.s.gain-a.s.gain);const n={},keep=new Map();
    for(const w of want){if(keep.size>=MAXV)break;if((n[w.k]=(n[w.k]||0)+1)>(w.k==='belt'?2:PERKIND))continue;keep.set(w.b.id,w)}
    // several machines together add up: pull the whole group down so the mix stays clear
    let sum=0;for(const w of keep.values())sum+=w.s.gain*w.s.gain;const trim=Math.min(1,1.25/Math.sqrt(sum||1));
    for(const[id,v]of voices)if(!keep.has(id)||keep.get(id).k!==v.kind){v.stop();voices.delete(id);const o=byId.get(id);if(v.level>.12&&!(o&&o.act)&&(!o||BUILD[o.type].mw))one('clunk',{gain:v.level,to:R.mach})}
    for(const[id,w]of keep){let v=voices.get(id);if(!v){v=R.voice(w.k);v.id=id;voices.set(id,v)}
      // start-up and run-down: pitch and level ride b.spin; a beating machine's drone drops back behind its beats
      const sp=w.b.spin===undefined?1:clamp(w.b.spin,0,1),beats=AC.currentTime-(beaten.get(id)??-99)<6?.38:1;
      v.level=w.s.gain*(deaf?0:1)*sp*beats;v.set(v.level*trim,w.s.pan,w.s.cut,(w.k==='belt'&&unlocked.has('@fast')?1.7:1)*(.97+(id*37%7)/100)*(.55+.45*sp))}
    spins(deaf)}
  // the moment a motor starts or stops
  const spun=new Map();
  function spins(deaf){for(const b of blds){if(b.spin===undefined)continue;const was=spun.get(b.id);const now=b.spin,dir=was===undefined?0:now>was.v+.01?1:now<was.v-.01?-1:was.d;
      if(was&&!deaf&&dir!==was.d&&dir!==0){const s=heard(b);if(s.gain>.05)one(dir>0?'spinup':'spindown',{gain:Math.min(1,s.gain*1.3),pan:s.pan,lp:s.cut,rate:(SND_BEAT[b.type]?.[0]||1),to:R.mach})}
      spun.set(b.id,{v:now,d:dir})}}
  const heard=b=>{const dx=b.x-pl.x,dy=b.y+1-pl.y-1.6,dz=b.z-pl.z;return sndPlace(dx,dy,dz,pl.yaw,(under>.5)!==(surf(b.x,b.z)-b.y>3))};
  // machine beats
  const beaten=new Map(),gate=sndBeatGate();let beatCount=0;
  hook('beat',(b,kind)=>{if(!R||!b||mode==='title'||panel?.kind==='pause')return;const t=performance.now()/1000,s=heard(b),cfg=SND_BEAT[b.type]||[1],name=(kind==='hit'&&cfg[1])||'b_'+kind;
    if(!sndDSP.SFX[name])return;beaten.set(b.id,AC.currentTime);const g=gate(t,name,Math.min(1,s.gain*1.5));if(!g)return;beatCount++;
    one(name,{gain:g,pan:s.pan,lp:s.cut,rate:cfg[0]*jit(.05),to:R.mach},v3())});
  // a world loop that exists only while wanted
  const bedSet=(name,kind,gain,pan=0,cut=12000,rate=1,to)=>{let v=world[name];if(gain<.004){if(v){v.stop();delete world[name]}return}if(!v)v=world[name]=R.voice(kind,to||R.amb);v.set(gain,pan,cut,rate,undefined,.25)};
  let acc=0;
  function update(dt){if(!R)return;const playing=mode!=='title'&&panel?.kind!=='pause';
    const depth=surf(pl.x,pl.z)-(pl.y+1.6);under=playing?clamp((depth-.5)/5,0,1):0;
    R.wet.gain.setTargetAtTime(under*.55,AC.currentTime,.4);
    if((acc+=dt)<.08)return;const step=acc;acc=0;
    machines(!playing);
    for(const[id,v]of placed)if(!playing||performance.now()>v.until){v.voice.stop();placed.delete(id)}
    // the buggy, while someone is at the wheel
    if(typeof veh==='object'&&veh.in&&playing)api.engine(clamp(Math.hypot(veh.vx,veh.vz)/VEH.max,0,1));else api.engine(0,false);
    // gushers roar from where they are
    let g=0,gp=0,gc=12000;if(playing)for(const p of POCKETS)if(p.gush>0&&p.hole){const s=sndPlace(p.hole[0]-pl.x,p.top-pl.y,p.hole[1]-pl.z,pl.yaw,false),a=clamp(p.gush/2.5,0,1)*Math.min(1,s.gain*3.5+.04);if(a>g){g=a;gp=s.pan;gc=s.cut+1500}}
    bedSet('gush','gush',g,gp,gc,1,R.loud);
    // build-up: the closer an untapped pool, the louder and faster the pressure
    proxD=playing?poolDist(pl.x,pl.y+.8,pl.z):99;prox=under*clamp(1-proxD/15,0,1);
    bedSet('pressure','pressure',prox*prox*1.5+prox*.25,0,300+prox*3000,.85+prox*.55,R.loud);
    bedSet('seep','seep',under*clamp(1-proxD/5,0,1)*.8,0,9000,1,R.loud);
    const night=game.time<.22||game.time>.8,dust=typeof wx==='object'?wx.dust:0,rain=typeof wx==='object'?wx.rain:0,outdoors=playing?1-under*.92:0;
    // the wind follows the weather: harder, higher and gusting in a dust storm
    bedSet('wind','wind',playing?(1-under)*clamp(.55+(pl.y-surf(SPAWN.x,SPAWN.z))*.03,.4,1)*(night?.7:1)*(1+dust*2.2+rain*.5):mode==='title'?.6:0,0,12000,1+dust*.35);
    bedSet('storm','storm',outdoors*dust,0,2000+10000*(1-under),1);
    bedSet('rain','rain',outdoors*rain,0,12000*(1-under*.85),1);
    bedSet('cave','cave',under);
    bedSet('crickets','crickets',playing&&night?(1-under)*(1-rain)*(1-dust):0);
    if(!playing)return;
    if((birdT-=step)<0){birdT=3+Math.random()*9;if(!night&&under<.2&&dust<.2&&rain<.2)one('bird',{to:R.amb,pan:Math.random()*1.6-.8,rate:jit(.2),gain:.4+Math.random()*.6},v3())}
    if((groanT-=step)<0){groanT=(5+Math.random()*13)*(1-prox*.6);if(depth>7||prox>.45)one('groan',{to:R.amb,pan:Math.random()*1.4-.7,rate:jit(.25),gain:clamp(.4+depth/40+prox*.6,0,1.2)},v3())}}
  hook('late',dt=>api.update(dt));
  // no frames in a hidden tab, so nothing would turn the loops down
  document.addEventListener('visibilitychange',()=>{if(AC)document.hidden?AC.suspend?.():AC.resume?.()});
  hook('ship',()=>{if(AC)shipAt=AC.currentTime});
  // the number that floats up on a pick-up has a voice: hud.js's feed() is where everything gained passes
  hook('boot',()=>{if(typeof feed==='function'){const f=feed;feed=(k,n)=>{f(k,n);if(n>0)api.take()}}});
  const at=(name,b,o={})=>{if(!R||!b)return;const s=heard(b);if(s.gain>.02)one(name,{gain:Math.min(1,s.gain*1.6)*(o.gain??1),pan:s.pan,lp:s.cut,rate:(o.rate??1)*jit(.05)},v3())};
  // bigger buildings land lower and heavier
  const bulk=b=>{const d=BUILD[b.type];return d?.w?clamp(Math.sqrt(d.w*d.d)/3,.4,2):.6};
  hook('placed',b=>{if(b&&!b.pts)at('drop',b,{rate:1.25-bulk(b)*.25,gain:.55+bulk(b)*.3})});
  hook('removed',b=>{if(b)at('teardown',b.pts?b.pts[0]:b)});
  hook('crate',c=>{if(c)at('crate',c)});
  hook('drop',d=>{if(d)at('chute',d)});
  hook('thud',p=>{if(p)at('cratethud',p)});
  hook('pry',p=>{if(p&&p.mat==='wood')at('pry',p)});
  return api})();
