const startup = document.getElementById('startup');
const modes = document.getElementById('modePicker');
const normal = document.getElementById('normalMode');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const bootError=document.getElementById('bootError');
const picker=document.getElementById('picker');
let bootFailed=false;
let introElapsed=false;
function showModesWhenReady(){
  if(bootFailed||!introElapsed||document.documentElement.dataset.simulatorReady!=='true')return;
  startup.classList.add('opening');
  setTimeout(()=>{
    if(bootFailed)return;
    startup.hidden=true;
    modes.hidden=false;
    modes.inert=false;
    normal.focus();
  },reducedMotion?0:850);
}
window.addEventListener('error',event=>{
  const script=event.target instanceof HTMLScriptElement&&event.target.getAttribute('src')?.startsWith('simulator.js');
  if(!script&&!event.filename?.includes('/simulator.js'))return;
  bootError.textContent=event.message?.includes('WebGL')
    ? 'WebGL is unavailable. Open the simulator in a browser with hardware acceleration enabled.'
    : 'The simulator could not load. Reload this page and try again.';
  bootFailed=true;
  bootError.hidden=false;
  startup.hidden=true;
  modes.hidden=true;
  picker.hidden=true;
},true);

for(const button of [normal,document.getElementById('missionMode'),document.getElementById('pcMode')])button.addEventListener('click', () => {
  if(button!==normal){
    location.search=button.id==='pcMode'?'?mode=pc':'?mode=mission';
    return;
  }
  modes.hidden = true;
  picker.hidden = false;
  (picker.querySelector('#vehicles button') ?? picker.querySelector('h1')).focus();
});

const directMode=['mission','pc'].includes(new URLSearchParams(location.search).get('mode'));
if(directMode){
  startup.hidden=true;
}else{
  modes.inert=true;
  document.getElementById('bootUser').textContent='User detected';
  setTimeout(()=>{
    document.getElementById('bootStart').textContent='starting simulator…';
  },550);
  document.addEventListener('simulator-ready',showModesWhenReady);
  setTimeout(()=>{
    introElapsed=true;
    showModesWhenReady();
  },1300);
}
