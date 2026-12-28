// Sound Engineer: adaptive music. Own themes, played by a small synth, one bar at a time.
// Sparse by day, slower at night, low underground; a swell for a strike, a call for a milestone.
// Other files: music.vol(0..1), music.level; a range input with id "musvol" drives it by itself.
const music=(()=>{
  const hz=m=>440*Math.pow(2,(m-69)/12);
  // one note on any context. inst: pad | pluck | bell | bass | horn
  function note(c,to,t,midi,dur,vel,inst){
    const g=c.createGain(),f=c.createBiquadFilter(),end=t+dur;f.type='lowpass';f.connect(g);g.connect(to);
    const osc=(type,mult,amp,det=0)=>{const o=c.createOscillator(),a=c.createGain();o.type=type;o.frequency.value=hz(midi)*mult;o.detune.value=det;a.gain.value=amp;o.connect(a);a.connect(f);o.start(t);o.stop(end+.05)};
    g.gain.setValueAtTime(0,t);
    const fade=(att,hold)=>{g.gain.linearRampToValueAtTime(vel,t+att);g.gain.setValueAtTime(vel,t+Math.max(att,dur*hold));g.gain.linearRampToValueAtTime(0,end)};
    const die=(att)=>{g.gain.linearRampToValueAtTime(vel,t+att);g.gain.exponentialRampToValueAtTime(.0008,end)};
    if(inst==='pad'){f.frequency.value=900;osc('sawtooth',1,.3,-7);osc('sawtooth',1,.3,7);osc('sine',.5,.4);fade(dur*.35,.6)}
    else if(inst==='pluck'){f.frequency.setValueAtTime(3200,t);f.frequency.exponentialRampToValueAtTime(500,end);osc('triangle',1,.8);osc('sawtooth',1,.18,4);osc('sine',2,.2);die(.006)}
    else if(inst==='bell'){f.frequency.value=6000;osc('sine',1,.7);osc('sine',2.76,.18);osc('sine',5.4,.06);die(.004)}
    else if(inst==='bass'){f.frequency.value=420;osc('sine',1,.7);osc('triangle',2,.3);fade(Math.min(.6,dur*.2),.5)}
    else{f.frequency.setValueAtTime(350,t);f.frequency.linearRampToValueAtTime(2600,t+dur*.6);osc('sawtooth',1,.32,-5);osc('sawtooth',1,.32,6);osc('square',.5,.14);fade(Math.min(.5,dur*.3),.75)}
  }
  // ---- the themes. D is home. "Long Road" by day, "Banked Fire" at night, "Under the Rock" below.
  const DAY={bpm:66,chords:[[50,57,64,66],[55,59,62,69],[47,54,62,66],[45,52,59,64]],
    // melody cells as [beat, midi, beats]; most bars are left empty on purpose
    cells:[[[0,74,1],[1.5,76,.5],[2,81,2]],[[.5,78,.5],[1,76,.5],[1.5,71,2]],[[0,69,1.5],[2,74,.5],[2.5,76,1.5]],[[1,83,1],[2,81,.5],[2.5,78,1.5]]]};
  const NIGHT={bpm:52,chords:[[47,54,61,62],[43,50,57,59],[45,52,59,62]],cells:[[[0,78,2],[2.5,73,1.5]],[[1,74,1],[2,71,2]]]};
  const DEEP={bpm:46,roots:[26,26,29,24],cells:[[[1,57,1.5],[3,58,1]],[[0,53,3]],[[2,50,.5],[2.5,52,1.5]]]};
  const STRIKE=[[0,38,8,.2,'bass'],[0,50,6,.09,'horn'],[.8,57,5.4,.12,'horn'],[1.7,62,5,.16,'horn'],[2.6,66,4.8,.2,'horn'],[3.4,69,4.6,.24,'horn'],[4,74,4,.28,'horn'],[4,50,3.8,.2,'horn'],[4,81,2.5,.16,'bell'],[4.6,85,2,.13,'bell'],[5.2,86,2.6,.16,'bell']];
  const CALL=[[0,62,.3,.25,'horn'],[.22,66,.3,.25,'horn'],[.44,69,.3,.25,'horn'],[.66,76,.9,.28,'horn'],[1.2,74,1.8,.3,'horn'],[.66,50,2.3,.3,'bass'],[1.2,86,2,.14,'bell'],[1.5,81,2,.1,'bell']];
  // the notes of one bar in a mood: [time in seconds, midi, seconds, level, instrument]
  function bar(mood,i,seed=0){const r=sndDSP.rnd(1+((i+1)*7919+seed*104729)%2147483000),out=[];r();r();
    const T=mood==='deep'?DEEP:mood==='night'?NIGHT:DAY,b=60/T.bpm,len=b*4;
    if(mood==='deep'){const root=T.roots[(i>>1)%T.roots.length];if(!(i&1))out.push([0,root+12,len*2.1,.17,'bass'],[0,root+19,len*2.1,.045,'pad']);
      if(i%3===2)for(const[at,m,d]of T.cells[r()*T.cells.length|0])out.push([at*b,m,d*b*1.6,.1,'bell'])}
    else{const ch=T.chords[(i>>1)%T.chords.length];
      // eight bars of music, then four of quiet
      if(mood!=='title'&&i%12>=8)return{len,notes:i%12===9?[[b,ch[2]+12,3,.07,'bell']]:out};
      if(!(i&1)){for(const m of ch)out.push([0,m,len*2.2,.055,'pad']);out.push([0,ch[0]-12,len*1.6,.15,'bass'])}
      if(mood!=='night'&&i&1)[0,1,2].forEach(k=>out.push([(k*1.5+.5)*b,ch[1+k%3]+12,1.6,.08,'pluck']));
      if(i%4===2||(i%4===3&&r()<.5))for(const[at,m,d]of T.cells[r()*T.cells.length|0])out.push([at*b,m,d*b*1.5,mood==='night'?.1:.15,mood==='night'?'bell':'pluck'])}
    return{len,notes:out}}
  let level=.6;try{const v=localStorage.getItem('wildcat-music');if(v!==null&&v!=='')level=clamp(+v||0,0,1)}catch(e){}
  let gain=null,sting=null,rig=null,nextT=0,barN=0,cur='',seed=Math.random()*1000|0,quietTill=0;
  const wire=()=>{const R=snd.rig;if(!R)return false;if(rig!==R){rig=R;gain=R.c.createGain();gain.gain.value=level;gain.connect(R.mus);sting=R.c.createGain();sting.gain.value=level;sting.connect(R.master);nextT=0}return true};
  const stinger=(list,hush)=>{if(!wire()||!level)return;const t=rig.c.currentTime+.05;for(const[at,m,d,v,ins]of list)note(rig.c,sting,t+at,m,d,v,ins);quietTill=t+hush};
  // which music fits where the player is
  const mood=()=>mode==='title'?'title':snd.state.under>.5?'deep':game.time<.22||game.time>.8?'night':'day';
  function update(){if(!wire()||!level)return;const now=rig.c.currentTime,m=mood();
    if(m!==cur){cur=m;barN=0;nextT=Math.max(nextT,now+.3)}
    if(nextT<now)nextT=now+.3;
    if(nextT-now>.8)return;
    const b=bar(m,barN++,seed);if(now>=quietTill)for(const[at,midi,d,v,ins]of b.notes)note(rig.c,gain,nextT+at,midi,d,v,ins);nextT+=b.len}
  hook('late',update);
  hook('fanfare',k=>{if(k==='strike')stinger(STRIKE,12);else stinger(CALL,5)});
  document.addEventListener('input',e=>{if(e.target.id==='musvol')api.vol(+e.target.value)});
  const api={note,bar,STRIKE,CALL,update,mood,
    get level(){return level},
    vol:v=>{level=clamp(v,0,1);try{localStorage.setItem('wildcat-music',level)}catch(e){}if(rig){gain.gain.setTargetAtTime(level,rig.c.currentTime,.1);sting.gain.setTargetAtTime(level,rig.c.currentTime,.1)}}};
  return api})();
