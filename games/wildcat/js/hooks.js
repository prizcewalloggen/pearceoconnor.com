// Lets any file add behaviour without editing another file. Director only.
//   hook('tick', dt => ...)   fire('tick', dt)   A hook that throws is reported once and switched off.
const HOOKS={};
const hook=(name,fn)=>{(HOOKS[name]??=[]).push(fn);return fn};
function fire(name,...a){const l=HOOKS[name];if(!l)return;for(const f of l.slice()){try{f(...a)}catch(e){console.error('hook '+name,e);l.splice(l.indexOf(f),1)}}}
