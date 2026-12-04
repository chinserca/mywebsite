const installButton=document.getElementById('installApp');
const unlockForm=document.getElementById('installUnlock');
const passwordInput=document.getElementById('installPassword');
const unlockButton=unlockForm.querySelector('button');
const status=document.getElementById('installStatus');
const endpoint='/api/ac-install';
let installPrompt,unlocked=false;

window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();
 installPrompt=event;
});

installButton.onclick=async()=>{
 if(!unlocked){
  unlockForm.hidden=!unlockForm.hidden;
  installButton.setAttribute('aria-expanded',String(!unlockForm.hidden));
  if(!unlockForm.hidden)passwordInput.focus();
  return;
 }
 if(!installPrompt){
  status.textContent='Open your browser menu and choose Install app or Add to Dock.';
  return;
 }
 const prompt=installPrompt;
 installPrompt=null;
 installButton.disabled=true;
 try{
  await prompt.prompt();
  const choice=await prompt.userChoice;
  if(choice.outcome==='accepted')installButton.hidden=true;
  else status.textContent='Installation canceled. You can still install from your browser menu.';
 }catch{
  status.textContent='Use the Install app or Add to Dock option in your browser menu.';
 }finally{installButton.disabled=false;}
};

unlockForm.onsubmit=async event=>{
 event.preventDefault();
 if(unlocked||unlockButton.disabled)return;
 unlockButton.disabled=true;
 status.textContent='Checking password…';
 try{
  const response=await fetch(endpoint,{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({password:passwordInput.value})
  });
  passwordInput.value='';
  if(!response.ok){
   status.textContent=response.status===401?'Incorrect install password.':'App installation is unavailable. Try again.';
   passwordInput.focus();
   return;
  }
  unlocked=true;
  unlockForm.hidden=true;
  installButton.textContent='Install now';
  installButton.setAttribute('aria-expanded','false');
  const manifest=document.createElement('link');
  manifest.rel='manifest';
  manifest.href=endpoint;
  manifest.crossOrigin='use-credentials';
  document.head.append(manifest);
  status.textContent='Unlocked. Select Install now to continue.';
  if('serviceWorker' in navigator){
   navigator.serviceWorker.register('/doload/sw.js').catch(()=>{
    status.textContent='Offline setup is unavailable. You can still download the ZIP.';
   });
  }
 }catch{
  status.textContent='Could not check the password. Connect to the internet and try again.';
 }finally{unlockButton.disabled=false;}
};

window.addEventListener('appinstalled',()=>{
 installButton.hidden=true;
 status.textContent='AC is installed. Keep this page open while its offline files finish downloading.';
});
