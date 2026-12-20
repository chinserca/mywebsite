const startup = document.getElementById('startup');
const modes = document.getElementById('modePicker');
const normal = document.getElementById('normalMode');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const bootError=document.getElementById('bootError');
window.addEventListener('error',event=>{
  const script=event.target instanceof HTMLScriptElement&&event.target.getAttribute('src')?.startsWith('simulator.js');
  if(!script&&!event.filename?.includes('/simulator.js'))return;
  bootError.textContent=event.message?.includes('WebGL')
    ? 'WebGL is unavailable. Open the simulator in a browser with hardware acceleration enabled.'
    : 'The simulator could not load. Reload this page and try again.';
  bootError.hidden=false;
  startup.hidden=true;
},true);

for(const button of [normal,document.getElementById('missionMode'),document.getElementById('pcMode')])button.addEventListener('click', () => {
  if(button!==normal){
    location.search=button.id==='pcMode'?'?mode=pc':'?mode=mission';
    return;
  }
  modes.hidden = true;
  const picker = document.getElementById('picker');
  picker.hidden = false;
  (picker.querySelector('#vehicles button') ?? picker.querySelector('h1')).focus();
});

const inMission=['mission','pc'].includes(new URLSearchParams(location.search).get('mode'));
if(inMission){
  startup.hidden=true;
}else{
document.getElementById('bootUser').textContent = 'User detected';
setTimeout(() => {
  document.getElementById('bootStart').textContent = 'starting simulator…';
}, 550);

setTimeout(() => {
  startup.classList.add('opening');
  modes.hidden = false;
  setTimeout(() => {
    startup.hidden = true;
    modes.inert = false;
    normal.focus();
  }, reducedMotion ? 0 : 850);
}, 1300);
modes.inert = true;
}
