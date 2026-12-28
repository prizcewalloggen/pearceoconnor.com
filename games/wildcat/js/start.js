// Starting a game. Director only.
function begin(cont){let bad=false;if(cont){try{load()}catch(e){console.warn(e);bad=true;
    // half-restored: do not play on top of it
    if(!e.clean){$('load').textContent='That save could not be opened. A copy has been kept. Reload the page to start a new world.';document.body.classList.remove('ready');return}}}
  clearTitle();snd.init();snd.vol(vol);if(!blds.some(b=>b.type==='hub'))fresh();flushChunks(9999);document.body.className='play';mode='play';fire('start',cont);lock();hud();if(bad)toast('Your save could not be read','A copy has been set aside, and this is a new world.');if(!cont)toast('Welcome to the claim','There is oil under this ground. Mine the rust-red iron outcrop first, then dig for it.')}
function uiReady(){document.body.classList.add('ready');const c=hasSave();$('cont').hidden=!c;$('play').textContent=c?'New world':'Start digging';$('play').className=c?'':'go';$('play').onclick=()=>{if(c&&!wipe){wipe=1;$('play').textContent='Click again to replace your save';return}wipe=0;begin(false)};$('cont').onclick=()=>begin(true);$('keys').innerHTML=KEYS}
boot().catch(e=>{console.error(e);$('load').textContent='The game could not start. Reload the page. If that does not help, try a current desktop browser with WebGL turned on.'});
