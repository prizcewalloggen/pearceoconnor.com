// Everything tunable: items, recipes, buildings, milestones.
const ITEMS = {
  wood:     {n:'Timber', c:'#8a5a34', s:'log', burn:300},
  ironore:  {n:'Iron ore', c:'#a8553a', s:'ore'},
  copperore:{n:'Copper ore', c:'#d08a4e', s:'ore'},
  limestone:{n:'Limestone', c:'#d9d2bd', s:'ore'},
  coal:     {n:'Coal', c:'#2b2b30', s:'ore', burn:900},
  clay:     {n:'Clay', c:'#b0704a', s:'ore'},
  sand:     {n:'Sand', c:'#d9b878', s:'ore'},
  iron:     {n:'Iron bar', c:'#a9b0b5', s:'ingot'},
  copper:   {n:'Copper bar', c:'#d9824a', s:'ingot'},
  steel:    {n:'Steel billet', c:'#6f7f8c', s:'ingot'},
  cement:   {n:'Cement', c:'#8f9a8a', s:'bag'},
  glass:    {n:'Sight glass', c:'#bfe0e4', s:'plate'},
  tube:     {n:'Pipe', c:'#8d99a1', s:'pipe'},
  fitting:  {n:'Fittings', c:'#98a0a6', s:'coil'},
  wire:     {n:'Copper wire', c:'#e08b4c', s:'coil'},
  girder:   {n:'Girder', c:'#c4573a', s:'frame'},
  casing:   {n:'Well casing', c:'#5f7484', s:'pipe'},
  gauge:    {n:'Pressure gauge', c:'#d9c27a', s:'motor'},
  motor:    {n:'Electric motor', c:'#2f7f80', s:'motor'},
  concrete: {n:'Concrete', c:'#b5b2a8', s:'bag'},
  plastic:  {n:'Plastic pellets', c:'#3f8fd0', s:'bag'},
  rubber:   {n:'Rubber', c:'#33363a', s:'coil'},
  mud:      {n:'Drilling mud', c:'#8a5f3c', s:'bag'},
  asphalt:  {n:'Asphalt', c:'#55505c', s:'plate'},
  canister: {n:'Gas bottle', c:'#c9b23a', s:'pipe'},
  petcoke:  {n:'Petroleum coke', c:'#3d3440', s:'ore', burn:600},
  bitumen:  {n:'Tar block', c:'#2e2430', s:'bag', burn:450},
  armcable: {n:'Armoured cable', c:'#2f9a63', s:'coil'},
  seal:     {n:'Seals', c:'#8a3d5c', s:'coil'},
  valveset: {n:'Valve assembly', c:'#c4432e', s:'frame'},
  bit:      {n:'Drill bit', c:'#c7d4dd', s:'rod'},
  controller:{n:'Control panel', c:'#efe9da', s:'motor'},
  charge:   {n:'Blasting charge', c:'#e8432e', s:'rod'},
  gas:      {n:'Well gas', c:'#9fd9a0', fluid:1, burn:220},
  crude:    {n:'Crude oil', c:'#2a2028', fluid:1, burn:90},
  naphtha:  {n:'Naphtha', c:'#e8dc9a', fluid:1},
  residue:  {n:'Heavy oil', c:'#4a2c22', fluid:1},
  fuel:     {n:'Diesel', c:'#f0a02c', fluid:1, burn:400},
};
const HANDT = .14; // seconds of hand crafting per second of machine time: short, nobody should stand and watch a bar fill
const R = (id,m,t,i,o,hand) => ({id,m,t,in:i,out:o,hand});
// A recipe's fluid outputs leave by the machine's fluid outlets in the order they are listed here.
const RECIPES = [
  R('iron','smelter',2,{ironore:1},{iron:1},1),
  R('copper','smelter',2,{copperore:1},{copper:1},1),
  R('steel','smelter',4,{iron:2,coal:1},{steel:2}),
  {...R('cokesteel','smelter',4,{iron:2,petcoke:1},{steel:2}),n:'Steel with petcoke'},
  R('cement','smelter',3,{limestone:2,clay:1},{cement:2},1),
  R('glass','smelter',3,{sand:2},{glass:1}),
  R('tube','maker',2,{iron:1},{tube:1},1),
  R('fitting','maker',2,{iron:1},{fitting:2},1),
  R('wire','maker',2,{copper:1},{wire:2},1),
  R('girder','maker',5,{steel:3},{girder:1}),
  R('casing','maker',4,{steel:2},{casing:1}),
  R('charge','maker',4,{coal:2,wood:1},{charge:1},1),
  R('gauge','assembler',5,{glass:1,fitting:2},{gauge:1}),
  R('motor','assembler',7,{fitting:3,wire:8},{motor:1}),
  R('armcable','assembler',5,{wire:4,plastic:2},{armcable:1}),
  R('seal','assembler',4,{rubber:2,fitting:1},{seal:2}),
  R('valveset','assembler',6,{seal:2,tube:2},{valveset:1}),
  R('bit','assembler',6,{steel:2,fitting:2},{bit:1}),
  R('controller','assembler',10,{gauge:2,armcable:2},{controller:1}),
  R('concrete','blender',3,{cement:1,sand:2},{concrete:2},1),
  R('plastic','blender',4,{naphtha:3},{plastic:2}),
  R('rubber','blender',5,{naphtha:3,petcoke:1},{rubber:2}),
  R('mud','blender',5,{clay:2,fuel:2},{mud:1}),
  // drillers weight their mud with crushed iron ore
  {...R('heavymud','blender',6,{clay:2,ironore:1,fuel:2},{mud:2}),n:'Haematite-weighted mud'},
  R('asphalt','blender',4,{bitumen:2,limestone:2},{asphalt:3}),
  R('canister','blender',5,{tube:1,gas:4},{canister:1}),
  // the refinery splits a barrel: every outlet needs somewhere to go
  {...R('distil','refinery',6,{crude:6},{naphtha:2,fuel:3,residue:2}),n:'Distil crude'},
  {...R('coke','refinery',6,{residue:4},{petcoke:3,naphtha:1}),n:'Coke heavy oil'},
  {...R('bitumen','refinery',6,{residue:4},{bitumen:2}),n:'Tar blocks'},
  {...R('crack','refinery',6,{residue:4},{naphtha:2,gas:3}),n:'Crack heavy oil'},
  {...R('reform','refinery',6,{naphtha:4},{fuel:3}),n:'Reform naphtha'},
  // alternative recipes, won from orders (contracts.js lists them once earned)
  {...R('richmix','blender',3,{cement:2,sand:2},{concrete:5}),n:'Lean concrete',alt:'@r-richmix'},
  {...R('seamless','maker',4,{steel:1},{tube:3}),n:'Seamless pipe',alt:'@r-seamless'},
  {...R('gasplastic','blender',5,{coal:1,gas:4},{plastic:3}),n:'Plastic from gas',alt:'@r-gasplastic'},
  {...R('resrubber','blender',5,{coal:1,residue:4},{rubber:3}),n:'Rubber from heavy oil',alt:'@r-resrubber'},
];
const RNAME = r => r.n ? r.n : ITEMS[r.id].n;
const RBY = Object.fromEntries(RECIPES.map(r=>[r.id,r]));

// ports: k = i/o solid in/out, fi/fo/f fluid. dir 0:+x 1:+z 2:-x 3:-z
const P = (k,x,y,z,dir) => ({k,x,y,z,dir});
const BUILD = {
  miner:{n:'Quarry drill',cat:'Extraction',w:4,d:4,h:5,mw:5,cost:{tube:6,fitting:6,wire:4},pw:[-1.6,4.6,-1.6],
    ports:[P('o',2,1,0,0)],desc:'Place on an outcrop. Digs 60 a minute.'},
  pump:{n:'Pumpjack',cat:'Extraction',w:4,d:4,h:5,mw:20,cost:{tube:12,fitting:10,wire:16,cement:6},pw:[-1.6,2.6,-1.6],
    ports:[P('fo',2,1.2,0,0)],desc:'Place on an exposed oil pool. You have to dig down to one first.'},
  rig:{n:'Drill rig',cat:'Extraction',w:5,d:5,h:12,mw:30,cost:{motor:4,girder:6,controller:2,armcable:4,concrete:16},pw:[2.2,3,2.2],
    ports:[P('i',-2.5,1,0,2)],desc:'Drills a shaft down to oil. Feed it well casing, mud and drill bits.'},
  smelter:{n:'Furnace',cat:'Production',w:4,d:4,h:5,mw:4,cost:{tube:3,wire:5},pw:[-1.5,4.2,-1.5],
    ports:[P('i',-2,1,0,2),P('o',2,1,0,0),P('i',-2,1,1,2)],desc:'Melts ore into bars, burns limestone and clay into cement.'},
  maker:{n:'Machine shop',cat:'Production',w:5,d:4,h:4,mw:4,cost:{tube:4,fitting:2,wire:5},pw:[-2,3.7,-1.5],
    ports:[P('i',-2.5,1,0,2),P('o',2.5,1,0,0)],desc:'Turns bars into pipe, fittings, wire, girders and casing.'},
  assembler:{n:'Fitting shop',cat:'Production',w:6,d:6,h:5,mw:12,cost:{tube:12,fitting:12,wire:16,concrete:6},pw:[-2.5,4,-2.5],
    ports:[P('i',-3,1,-1.5,2),P('i',-3,1,1.5,2),P('o',3,1,0,0)],desc:'Fits two parts together: gauges, motors, valves, bits.'},
  refinery:{n:'Refinery',cat:'Production',w:7,d:7,h:11,mw:20,cost:{girder:3,tube:12,gauge:1,concrete:8},pw:[-3,4,3],
    ports:[P('fi',-3.5,1.2,-1.8,2),P('o',3.5,1,1.8,0),P('fo',3.5,1.2,-1.8,0),P('fo',3.5,1.2,0,0),P('fo',3.5,1.2,3,0)],desc:'Splits crude into naphtha, diesel and heavy oil. Every outlet needs somewhere to go.'},
  blender:{n:'Process plant',cat:'Production',w:5,d:4,h:5,mw:10,cost:{tube:10,fitting:8,wire:12,cement:6},pw:[-2,4.2,-1.5],
    ports:[P('i',-2.5,1,1,2),P('fi',-2.5,1.2,-1,2),P('o',2.5,1,0,0),P('i',-2.5,1,0,2)],desc:'Mixes solids with each other or with a piped fluid.'},
  burner:{n:'Burner generator',cat:'Power',w:3,d:3,h:4,gen:30,cost:{tube:4,fitting:4,wire:6},pw:[-1.1,3.2,-1.1],
    ports:[P('i',-1.5,1,0,2)],desc:'30 MW from wood, coal or petroleum coke. Load by hand or by belt.'},
  oilgen:{n:'Diesel generator',cat:'Power',w:7,d:5,h:5,gen:120,cost:{tube:12,fitting:12,wire:24,concrete:8},pw:[-3,3.6,-2],
    ports:[P('fi',-3.5,1.2,0,2)],desc:'120 MW. Burns crude badly and diesel well.'},
  pole:{n:'Power pole',cat:'Power',w:1,d:1,h:6,cost:{tube:1,wire:1},pw:[0,5.8,0],ports:[],desc:'Carries power lines.'},
  cable:{n:'Power line',cat:'Power',link:1,cost:{wire:1},per:4,max:36,desc:'Click two buildings to connect them.'},
  belt:{n:'Conveyor belt',cat:'Logistics',link:1,cost:{fitting:1},per:3,max:40,desc:'Click an output, then an input. Click the ground to add a support.'},
  splitter:{n:'Splitter',cat:'Logistics',w:2,d:2,h:1.6,cost:{tube:2,fitting:2},ports:[P('i',-1,1,0,2),P('o',1,1,0,0),P('o',0,1,1,1),P('o',0,1,-1,3)],desc:'Shares one belt between three.'},
  merger:{n:'Merger',cat:'Logistics',w:2,d:2,h:1.6,cost:{tube:2,fitting:2},ports:[P('i',-1,1,0,2),P('o',1,1,0,0),P('i',0,1,1,1),P('i',0,1,-1,3)],desc:'Joins three belts into one.'},
  storage:{n:'Storage container',cat:'Logistics',w:4,d:3,h:3,cost:{tube:6,fitting:4},ports:[P('i',-2,1,0,2),P('o',2,1,0,0)],desc:'Holds 600 items.'},
  pipe:{n:'Pipe',cat:'Fluids',link:1,cost:{tube:1},per:3,max:40,desc:'Click a fluid port, then another. Click walls or ground to add supports.'},
  pjunc:{n:'Pipe junction',cat:'Fluids',w:1,d:1,h:1.6,cost:{tube:2,fitting:1},ports:[P('f',.5,1.2,0,0),P('f',0,1.2,.5,1),P('f',-.5,1.2,0,2),P('f',0,1.2,-.5,3)],desc:'Joins up to four pipes.'},
  tank:{n:'Fluid tank',cat:'Fluids',w:5,d:5,h:6,cost:{tube:8,fitting:8},cap:400,ports:[P('f',-2.5,1.2,0,2),P('f',2.5,1.2,0,0)],desc:'Stores 400 m³.'},
  flare:{n:'Flare stack',cat:'Fluids',w:2,d:2,h:10,cost:{tube:6,fitting:4},ports:[P('fi',-1,1.2,0,2)],desc:'Burns off any fluid you cannot use.'},
  foundation:{n:'Foundation',cat:'Structures',w:4,d:4,h:.5,cost:{concrete:2},ports:[],desc:'Flat 4 m slab. Snaps to its neighbours.'},
  scaffold:{n:'Ladder tower',cat:'Structures',w:2,d:2,h:4,cost:{tube:2},ports:[],desc:'Climb inside with W or Space. Stacks, so you can get out of deep shafts.'},
  lamp:{n:'Work lamp',cat:'Structures',w:1,d:1,h:4,mw:1,cost:{tube:1,glass:1,copper:1,wire:1},pw:[0,3.4,0],ports:[],desc:'Lights dark shafts. Needs power.'},
  terminal:{n:'Mooring mast',cat:'Structures',w:12,d:12,h:24,cost:{girder:10,concrete:24,casing:10,controller:2,valveset:4},
    ports:[P('i',-6,1,-3,2),P('i',-6,1,3,2),P('fi',-6,1.2,0,2)],desc:'Moors the cargo airship. Load it by belt and pipe.'},
  road:{n:'Road slab',cat:'Structures',w:4,d:4,h:.2,cost:{asphalt:2},ports:[],desc:'Running and driving on it is clearly faster.'},
  hub:{n:'Base camp',w:8,d:6,h:4,cost:{},ports:[],hidden:1,desc:'Deliver parts here to unlock new equipment.'},
  bpole:{n:'Belt support',w:.5,d:.5,h:1,cost:{},ports:[P('i'),P('o')],hidden:1},
  ppole:{n:'Pipe support',w:.5,d:.5,h:1,cost:{},ports:[P('f'),P('f')],hidden:1},
};
const CATS = ['Extraction','Production','Power','Logistics','Fluids','Structures'];

// the names 'Black gold' and 'Assembly line' are looked up by vehicle.js
const MILES = [
  {n:'First pipe',tier:0,cost:{tube:6,fitting:6},un:['smelter','maker','burner','pole','cable'],
    tip:'Mine the rust-red outcrop, then press Tab: iron bars, then pipe and fittings. Press E at base camp to deliver.'},
  {n:'Run a line',tier:0,cost:{tube:10,wire:16,cement:4},un:['miner','belt','splitter','merger','storage'],
    tip:'Cement is limestone and clay. Dig for the clay. Fuel a generator with timber and run a furnace.'},
  {n:'Break ground',tier:1,cost:{tube:16,fitting:12,wire:12},un:['scaffold','lamp','foundation','@auger'],
    tip:'Put a quarry drill on an outcrop and belt the ore through a furnace.'},
  {n:'Black gold',tier:1,cost:{tube:24,fitting:20,wire:30,cement:10},un:['pump','pipe','pjunc','tank','flare','oilgen'],
    tip:'Press V to scan for oil and dig where the ground is stained black.'},
  {n:'Assembly line',tier:2,cost:{tube:40,steel:10,cement:20},un:['assembler'],
    tip:'Pipe the crude up and burn it. Steel is iron bar and coal in a furnace.'},
  {n:'Split the barrel',tier:2,cost:{girder:4,wire:30,concrete:10},un:['refinery','blender'],
    tip:'Girders are steel from the machine shop. Concrete is cement and sand.'},
  {n:'Paved road',tier:2,cost:{asphalt:6},un:['road'],
    tip:'Tar blocks come from heavy oil in the refinery. A process plant mixes them with limestone.'},
  {n:'Blasting licence',tier:2,cost:{petcoke:8,plastic:8},un:['@charge'],
    tip:'The refinery stops if any outlet has nowhere to go. Coke or tar the heavy oil.'},
  {n:'Jetpack',tier:3,cost:{canister:4,seal:6,motor:2},un:['@jet'],
    tip:'Gas bottles are pipe filled with well gas. Seals are rubber and fittings.'},
  {n:'Fast lines',tier:3,cost:{rubber:20,steel:20,asphalt:15},un:['@fast'],
    tip:'Asphalt is tar blocks and limestone in a process plant.'},
  {n:'Deep drilling',tier:3,cost:{motor:4,casing:10,bit:3,controller:2,charge:4},un:['rig'],
    tip:'A control panel is two gauges and two lengths of armoured cable.'},
  {n:'Open the sky route',tier:4,cost:{controller:6,girder:16,valveset:8,concrete:40},un:['terminal'],
    tip:'The deepest pools give the most crude. Drill for them.'},
];
const EXTRA = {'@auger':'Power auger: digs faster and through shale and basalt','@charge':'Blasting charges: throw with G','@jet':'Jetpack: hold Space in the air','@fast':'Belts run twice as fast'};
// what the airship takes: a fuel run, a chemical run, and the drilling kit for the next field
const SHIPS = [
  {fuel:700,asphalt:140},
  {plastic:180,rubber:140,fuel:500},
  {controller:16,valveset:16,casing:40,mud:16,fuel:600},
];
// version 3: old items become the new ones everywhere. Buildings stay; only what moved asks for a new recipe.
const OLD_ITEMS={plate:'tube',rod:'fitting',frame:'girder',circuit:'armcable',steelpipe:'casing',gasket:'seal',hardbit:'bit',rotor:'motor',weave:'valveset',blacktop:'asphalt',cokesteel:'steel',quicklime:'cement',briquette:'coal'};
function migrateItems(o){
  const nk=k=>OLD_ITEMS[k]||k;
  const bag=m=>{if(!m)return m;const out={};for(const k in m){const n=nk(k);if(ITEMS[n])out[n]=(out[n]||0)+m[k]}return out};
  const list=a=>(a||[]).map(it=>({...it,t:nk(it.t)})).filter(it=>ITEMS[it.t]);
  const g=o.game||{};g.inv=bag(g.inv)||{};g.made=bag(g.made)||{};g.shipPaid=bag(g.shipPaid)||{};
  // parts already handed in come back to the pockets, and the milestone count follows what is unlocked
  for(const k in bag(g.paid))g.inv[k]=(g.inv[k]||0)+bag(g.paid)[k];g.paid={};
  const un=new Set(o.un||[]);let done=0;MILES.forEach((m,i)=>{if(m.un.some(u=>un.has(u)))done=i+1});g.mile=done;
  g.bar=(g.bar||[]).map(k=>typeof k==='string'?nk(k):k);
  for(const b of o.b||[]){for(const f of['inp','out','store'])if(b[f])b[f]=bag(b[f]);if(b.items)b.items=list(b.items);if(b.q)b.q=list(b.q);
    if(b.f)b.f=b.f.map(v=>OLD_ITEMS[v]||v);
    if(b.rec!==undefined){const was=b.rec,id={plate:'tube',rod:'fitting',frame:'girder',circuit:'armcable',steelpipe:'casing',gasket:'seal',hardbit:'bit',blacktop:'asphalt'}[was]||was;
      const r=RBY[id];if(r&&r.m===b.type)b.rec=id;else{b.rec=null;for(const k in b.inp||{})g.inv[k]=(g.inv[k]||0)+Math.floor(b.inp[k]);b.inp={};b.run=false;b.prog=0}}}
  const x=o.x||{};if(x.buggy&&x.buggy.store)x.buggy.store=bag(x.buggy.store);
  const c=x.ct;if(c){const ok=q=>q&&ITEMS[nk(q.k)]&&{...q,k:nk(q.k)};c.active=ok(c.active)||null;c.offers=(c.offers||[]).map(ok).filter(Boolean);for(const id in c.proj||{})c.proj[id]=bag(c.proj[id])}
  o.un=(o.un||[]).map(u=>({'@r-kilncrete':'@r-richmix','@r-briqsteel':'@r-seamless'}[u]||u));
  return o}
const ORES = ['ironore','copperore','limestone','coal','clay','sand'];
const LAYERS = [ // to depth, name, colour, seconds per bite, needs auger, yields
  {d:1.1,n:'Topsoil',c:'#7d8a3f',t:0.8},
  {d:5,n:'Clay',c:'#a8683f',t:1.04,y:'clay'},
  {d:13,n:'Sandstone',c:'#d19a5b',t:1.36,y:'sand'},
  {d:20,n:'Limestone',c:'#cfc4a4',t:1.6,y:'limestone'},
  {d:29,n:'Oil shale',c:'#5b5560',t:1.92,a:1},
  {d:99,n:'Basalt',c:'#3b4048',t:2.4,a:1},
];
