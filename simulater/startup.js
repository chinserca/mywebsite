const startup = document.getElementById('startup');
const modes = document.getElementById('modePicker');
const normal = document.getElementById('normalMode');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

normal.addEventListener('click', () => {
  modes.hidden = true;
  const picker = document.getElementById('picker');
  picker.hidden = false;
  (picker.querySelector('#vehicles button') ?? picker.querySelector('h1')).focus();
});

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
