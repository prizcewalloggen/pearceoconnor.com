// Keyboard, mouse, gamepad, pointer lock and the control settings.
// ---- settings (the settings screen draws itself from ctl)
// The code reads keys by their default names (keys.KeyW and so on); rebinding only changes which physical key sets them.
const ACTIONS=[['forward','Move forward','KeyW'],['back','Move back','KeyS'],['left','Move left','KeyA'],['right','Move right','KeyD'],['jump','Jump, climb, jetpack','Space'],['sprint','Run','ShiftLeft'],['crouch','Crouch, slide, climb down','KeyC'],['use','Use, enter the buggy','KeyE'],['build','Build menu','KeyQ'],['inventory','Inventory and crafting','Tab'],['scan','Scan','KeyV'],['target','Change scan target','KeyT'],['rotate','Rotate a building','KeyR'],['dismantle','Dismantle','KeyF'],['lamp','Headlamp and buggy lamps','KeyL'],['charge','Throw a charge','KeyG'],['digger','Take out the digger','KeyX'],['grapple','Grapple','KeyZ'],['view','Buggy camera','KeyN']];
const CTL_KEY='wildcat-input',ALIAS={ShiftRight:'sprint',KeyI:'inventory'};
const ctl={fov:74,shake:1,invertY:false,padSens:1,reduceMotion:!!matchMedia?.('(prefers-reduced-motion: reduce)').matches,binds:{},capturing:null,
  get sens(){return sens},set sens(v){sens=v},
  list:()=>ACTIONS.map(([id,label,def])=>({id,label,code:ctl.binds[id]||def,key:ctl.keyName(ctl.binds[id]||def),def})),
  keyName:c=>({Space:'Space',ShiftLeft:'Shift',ShiftRight:'Right Shift',Tab:'Tab',ControlLeft:'Ctrl',AltLeft:'Alt'})[c]||c.replace(/^Key|^Digit/,'').replace(/^Arrow/,'Arrow '),
  // change a setting: fov 60-100, shake 0-1, sens .3-2.5, padSens .3-2.5, invertY and reduceMotion true or false
  set(k,v){const R={fov:[60,100],shake:[0,1],sens:[.3,2.5],padSens:[.3,2.5]};if(R[k]){v=+v;if(!Number.isFinite(v))return;v=clamp(v,...R[k])}else if(k==='invertY'||k==='reduceMotion')v=!!v;else return;ctl[k]=v;ctl.save()},
  // bind a physical key to an action; whoever had that key takes the old one
  rebind(id,code){const a=ACTIONS.find(a=>a[0]===id);if(!a||!code||code==='Escape'||/^Digit/.test(code)||/^(Key[BHJKMPY]|Bracket|Minus$|Delete$|Backspace$|Alt|Control|Meta)/.test(code))return false;/* taken by other screens */const old=ctl.binds[id]||a[2];for(const[o,,d]of ACTIONS)if(o!==id&&(ctl.binds[o]||d)===code)ctl.binds[o]=old;ctl.binds[id]=code;for(const k in keys)keys[k]=false;ctl.save();return true},
  // the next key pressed goes to done(code), or null on Escape
  capture(done){ctl.capturing=done},
  reset(){ctl.binds={};Object.assign(ctl,{fov:74,shake:1,invertY:false,padSens:1,sens:1});ctl.save()},
  canon(code){for(const[id,,def]of ACTIONS)if((ctl.binds[id]||def)===code)return def;if(ALIAS[code])return ACTIONS.find(a=>a[0]===ALIAS[code])[2];return ACTIONS.some(a=>a[2]===code)?null:code},
  save(){try{localStorage.setItem(CTL_KEY,JSON.stringify({fov:ctl.fov,shake:ctl.shake,invertY:ctl.invertY,padSens:ctl.padSens,reduceMotion:ctl.reduceMotion,sens,binds:ctl.binds}))}catch(e){}},
  load(){try{const o=JSON.parse(localStorage.getItem(CTL_KEY));if(!o)return;for(const k of['fov','shake','invertY','padSens','reduceMotion','sens'])if(o[k]!==undefined&&o[k]!==null)ctl.set(k,o[k]);for(const[id]of ACTIONS)if(typeof o.binds?.[id]==='string')ctl.binds[id]=o.binds[id]}catch(e){}}};
ctl.load();
document.addEventListener('input',e=>{if(e.target.id==='sens')setTimeout(ctl.save)});

// ---- mouse capture, with an edge-turning fallback for frames that refuse it
// Esc belongs to the browser: it always lets the mouse go, and refuses to give it back for about a second. So the game never asks
// for the mouse on Esc, never prompts, and lets the player look round freely until the next key, click or quiet retry takes it.
let hadLock=false,lockFails=0,lockWait=0,escAt=-1e9,escDone=-1e9,lostAt=-1e9;
const locked=()=>document.pointerLockElement===cvs,now_=()=>performance.now();
addEventListener('keydown',e=>{if(e.code==='Escape')escAt=now_()},true);
const lockLater=(n,ms)=>{clearTimeout(lockWait);if(n>0)lockWait=setTimeout(()=>lock(n-1),ms)};
function lockFail(n=0){if(!hadLock&&++lockFails>=16&&!noLock&&mode==='play'){noLock=true;note('Push the pointer to a screen edge to keep turning.');noteT=6;return}lockLater(n,300)}
function lock(n=7){if(noLock||locked()||mode!=='play')return;if(now_()-escAt<350)return lockLater(n,360);if(!cvs.requestPointerLock)return lockFail(n);
  try{const p=cvs.requestPointerLock();if(p?.catch)p.catch(()=>lockFail(n))}catch(e){lockFail(n)}}
document.addEventListener('pointerlockchange',()=>{
  if(locked()){hadLock=true;clearTimeout(lockWait);if(mode!=='play')document.exitPointerLock();return}
  if(mode!=='play'||!hadLock||noLock)return;
  if(now_()-escDone<350)return; // the same Esc has already closed a menu or put a tool away
  lostAt=now_();if(document.hasFocus()&&pl.tool!=='dig')setTool('dig');else openPanel('pause')});
let edge=0;
// the view trails the hand by a few frames' worth (about 18 ms); cameraTick runs it down
const camLag={y:0,p:0};
const look=(dx,dy)=>{const was=pl.pitch;pl.yaw-=dx*.0022*sens;pl.pitch=clamp(pl.pitch-dy*.0022*sens*(ctl.invertY?-1:1),-1.55,1.55);camLag.y=clamp(camLag.y+dx*.0022*sens,-.25,.25);camLag.p=clamp(camLag.p+was-pl.pitch,-.25,.25);pl.looked=T};
document.addEventListener('mousemove',e=>{if(mode!=='play'){edge=0;return}if(!noLock&&!locked()&&!document.hasFocus())return;look(clamp(e.movementX,-160,160),clamp(e.movementY,-160,160));edge=noLock?(e.clientX<40?1:e.clientX>innerWidth-40?-1:0):0});
document.documentElement.addEventListener('mouseleave',()=>{edge=0});
setInterval(()=>{if(mode!=='play')edge=0;else if(noLock&&edge){pl.yaw+=edge*.03;pl.looked=T}},16);
cvs.addEventListener('mousedown',e=>{if(mode!=='play')return;if(!locked())lock();if(e.button===0){mouseL=true;if(typeof vehClick==='function'&&vehClick())return;if(pl.tool!=='dig')clickPlace()}if(e.button===2){if(start)start=null;else setTool('dig');hud()}});
document.addEventListener('mouseup',e=>{if(e.button===0)mouseL=false});document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('wheel',e=>{if(mode!=='play')return;const d=BUILD[pl.tool];if(d&&!d.link){pl.rot=(pl.rot+(e.deltaY>0?1:3))&3;return}},{passive:true});

// ---- keys
// one press of a game key, from the keyboard or the gamepad
function pressKey(k,repeat){
  if(mode==='panel'){if(repeat)return;const dg=/^Digit(\d)$/.exec(k);if(panel.kind==='build'&&hoverB&&dg){const i=(+dg[1]+9)%10-1;if(i>=0){while(game.bar.length<=i)game.bar.push(null);const o=game.bar.indexOf(hoverB);if(o>=0)game.bar[o]=null;game.bar[i]=hoverB;snd.ui();hud()}return}
    if(k==='Escape'||(k==='KeyQ'&&panel.kind==='build')||(k==='Tab'&&(panel.kind==='inv'||panel.kind==='trunk'))||(k==='KeyE'&&(panel.kind==='mach'||panel.kind==='hub'||panel.kind==='trunk')))closePanel();else if(k==='KeyQ'&&panel.kind!=='pause'){openPanel('build')}else if(k==='Tab'&&panel.kind!=='pause')openPanel('inv');return}
  keys[k]=true;if(repeat)return;
  const driving=pl.driving;
  if(k==='Space')pl.jbuf=MV.buffer;
  if(k==='KeyE'&&typeof vehUse==='function'&&vehUse())return;
  if(k==='Tab'&&driving&&typeof vehTrunk==='function')return vehTrunk();
  if(k==='KeyQ')openPanel('build');else if(k==='Tab')openPanel('inv');else if(k==='Escape'){if(pl.tool!=='dig'&&!driving)setTool('dig');else openPanel('pause')}
  else if(k==='KeyV')scan();else if(k==='KeyT'){scanKind=(scanKind+1)%SCAN.length;note('Scanner set to '+(SCAN[scanKind]==='oil'?'oil':ITEMS[SCAN[scanKind]].n.toLowerCase()));snd.ui()}
  else if(k==='KeyL'){pl.lamp=!pl.lamp;snd.ui()}else if(k==='KeyN'){if(typeof vehView==='function')vehView()}
  else if(driving)return;
  else if(k==='KeyE'){const b=interactTarget();if(b?.type==='hub')openPanel('hub');else if(b&&(!b.dv||b.type==='ppole')&&!['scaffold','foundation','splitter','merger'].includes(b.type))openPanel('mach',b)}
  else if(k==='KeyR')pl.rot=(pl.rot+1)&3;else if(k==='KeyF')setTool(pl.tool==='remove'?'dig':'remove');else if(k==='KeyG')throwCharge();else if(k==='KeyX')setTool('dig');else if(k==='KeyZ'){if(typeof grappleFire==='function')grappleFire()}
  else if(/^Digit\d$/.test(k)){const t=['dig',...game.bar][(+k[5]+9)%10];if(t)setTool(t)}}
document.addEventListener('keydown',e=>{
  if(ctl.capturing){e.preventDefault();const done=ctl.capturing;ctl.capturing=null;done(e.code==='Escape'?null:e.code);return}
  if(mode==='title'||e.ctrlKey||e.metaKey)return;
  if(e.code==='Escape'){if(e.repeat||now_()-lostAt<250)return;escDone=now_()}
  else if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&e.target.type!=='range')return;
  const k=ctl.canon(e.code);if(!k)return;if(k==='Tab'||k==='Space'||e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();pressKey(k,e.repeat);if(k!=='Escape'&&!e.repeat&&mode==='play'&&!locked())lock()});
document.addEventListener('keyup',e=>{const k=ctl.canon(e.code);if(k)keys[k]=false});
const dropKeys=()=>{for(const k in keys)keys[k]=false;mouseL=false;edge=0;pl.padF=pl.padS=0;pl.padRun=false};
addEventListener('blur',dropKeys);addEventListener('pagehide',()=>save());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')openPanel('pause')});

// ---- gamepad (standard layout)
const PAD={0:'Space',1:'KeyC',2:'KeyE',3:'Tab',4:'KeyV',5:'KeyQ',6:'KeyZ',8:'KeyN',9:'Escape',11:'KeyL',12:'KeyR',13:'KeyF'};
const padWas=[];
const stick=(x,y)=>{const l=Math.hypot(x,y);if(l<.16)return[0,0];const k=Math.min(1,(l-.16)/.8)/l;return[x*k,y*k]};
function padTick(dt){
  const p=[...(navigator.getGamepads?.()||[])].find(p=>p&&p.connected&&p.mapping==='standard');
  if(!p){if(padWas.length){padWas.length=0;dropKeys()}return}
  const[mx,my]=stick(p.axes[0],p.axes[1]),[lx,ly]=stick(p.axes[2],p.axes[3]),play=mode==='play';
  pl.padF=play?-my:0;pl.padS=play?mx:0;
  if(p.buttons[10]?.pressed)pl.padRun=true;if(!mx&&!my)pl.padRun=false;
  if(play&&(lx||ly)){const k=2.9*ctl.padSens*dt/(.0022*sens);look(lx*Math.abs(lx)*k,ly*Math.abs(ly)*k*.7)}
  p.buttons.forEach((b,i)=>{const on=b.pressed,was=padWas[i];padWas[i]=on;if(on===!!was)return;
    if(i===7){mouseL=on&&play;if(on&&play&&!(typeof vehClick==='function'&&vehClick())&&pl.tool!=='dig')clickPlace();return}
    if((i===14||i===15)&&on&&play){const bar=['dig',...game.bar].filter(Boolean),n=bar.length,at=Math.max(0,bar.indexOf(pl.tool));setTool(bar[(at+(i===15?1:n-1))%n]);return}
    let k=PAD[i];if(!k)return;if(i===1&&mode==='panel')k='Escape';
    if(on){if(i===1&&play&&!pl.driving&&pl.tool!=='dig'){start=null;setTool('dig');return}if(mode!=='title')pressKey(k,false)}else keys[k]=false})}
hook('late',padTick);
