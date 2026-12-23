import * as THREE from 'three';
import {setupPcSound} from './pc-sound.js';
import {createTrainingRun,trainingJobs} from './pc-training.js?v=contracts';

const profiles={quiet:{speed:.72,heat:62},balanced:{speed:1,heat:88},boost:{speed:1.65,heat:106}};

export function startPcBuild(){
  const el=id=>document.getElementById(id);
  const hud=el('pcHud'),status=el('pcStatus'),desktop=el('pcDesktop');
  const shop=el('pcStore'),apps=el('pcSoftware'),bundleForm=el('pcBundle');
  const outletControls=el('pcOutlets');
  const sound=setupPcSound(el('pcSound'));
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xcedeeb);
  scene.add(new THREE.HemisphereLight(0xf3f8ff,0xc4ab94,2.35));
  const sun=new THREE.DirectionalLight(0xffead2,2.5);
  sun.position.set(-5,8,4);
  scene.add(sun);
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label','First-person computer room');
  el('world').append(renderer.domElement);
  const camera=new THREE.PerspectiveCamera(62,1,.04,55);
  camera.position.set(0,1.65,3.25);
  camera.rotation.order='YXZ';
  let yaw=0,pitch=-.09,selectedCable=null,bundle=null;
  let credits=4200,caseOpen=true,powered=false,workSeconds=0;
  let heldPart=null,hardwareSpeed=1,hardwareHeat=0,pendingUpgrade=null;
  let partTiers=[];
  const bestAccuracy=new Map();
  let training=null,trainingTime=0,temperature=26,cooling=false;
  const completed=new Set();
  const installed=new Set();
  const componentNames=['Processor','Graphics card','Memory','SSD'];
  const socketNames=['CPU socket','PCIe slot','RAM slot','SSD slot'];
  const installOrder=[0,2,3,1];
  const attached={power:null,network:null};
  const targets=[];
  const cableColors={power:0x222732,network:0x2174aa};
  const labels={power:'Power',network:'Wi‑Fi'};
  const keys=new Set();
  const formOptions=[...bundleForm.querySelectorAll('select')];
  const buy=el('pcBuy'),partShop=el('pcPartShop'),partShopStatus=el('pcPartShopStatus');
  const upgradePrices=[380,720,230,290];
  const tierSpecs=[
    [{speed:0,heat:0},{speed:.15,heat:5},{name:'12-core workstation CPU',cost:1250,speed:.33,heat:11}],
    [{speed:0,heat:0},{speed:.28,heat:7},{name:'24 GB compute GPU',cost:1650,speed:.58,heat:15}],
    [{speed:0,heat:0},{speed:.12,heat:0},{name:'64 GB RAM',cost:850,speed:.26,heat:0}],
    [{speed:0,heat:0},{speed:.06,heat:0},{name:'4 TB SSD',cost:700,speed:.16,heat:0}]
  ];
  for(const [index,select] of formOptions.entries()){
    for(const [tier,option] of [...select.options].entries()){
      tierSpecs[index][tier].name=option.textContent;
      tierSpecs[index][tier].cost=tier*upgradePrices[index];
    }
  }
  const box=(w,h,d,color,x,y,z,parent=scene)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.72}));
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  };
  function label(value,x,y,z,w,h=0.23){
    const surface=document.createElement('canvas');
    surface.width=512;
    surface.height=128;
    const ctx=surface.getContext('2d');
    ctx.fillStyle='#283645';
    ctx.font='600 72px system-ui';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(value,256,64,490);
    const texture=new THREE.CanvasTexture(surface);
    texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
    mesh.position.set(x,y,z);
    scene.add(mesh);
  }

  box(12,.2,11,0xa87b51,0,-.1,0);
  for(let x=-5.7;x<6;x+=.33)box(.012,.002,11,0x775636,x,.001,0);
  box(12,.15,11,0xe7ded3,0,3.4,0);
  box(12,3.4,.17,0xd7c6b4,0,1.7,5.48);
  box(12,3.4,.17,0xd7c6b4,0,1.7,-5.48);
  box(.17,3.4,11,0xc9d1d0,5.98,1.7,0);
  box(.17,3.4,11,0xc9d1d0,-5.98,1.7,0);
  box(3.8,1.62,.03,0x688b9c,-3.45,2.07,-5.37);
  for(const x of [-5.33,-3.45,-1.56])box(.055,1.68,.1,0xe7ddd0,x,2.07,-5.31);
  box(3.88,.07,.23,0xe7ddd0,-3.45,1.26,-5.28);
  box(3.85,.055,.1,0xe7ddd0,-3.45,2.07,-5.32);
  box(4.5,.012,2.85,0x687b79,0,.01,.55);
  box(.66,.14,3.3,0xfff5dc,0,3.3,-.3);
  box(3.5,.12,1.23,0x795538,0,.86,-2.75);
  for(const x of [-1.56,1.56])for(const z of [-3.23,-2.26])box(.11,.82,.11,0x31353a,x,.41,z);
  box(1.02,.037,.31,0x3c414c,-.65,.94,-2.42);
  box(.2,.065,.29,0x424b52,.09,.95,-2.41);
  box(.085,.32,.1,0x353944,-.58,1.07,-3.05);
  box(.5,.05,.3,0x343942,-.58,.945,-3.01);
  const monitor=box(1.44,.82,.09,0x25353f,-.58,1.6,-3.07);
  const screen=box(1.32,.70,.012,0x2b6b86,-.58,1.6,-3.017);
  screen.material.emissive.setHex(0x1f4353);
  label('SHOP  /  PC APPS',-.58,1.6,-3.006,1.22,.29);
  targets.push(monitor,screen);
  monitor.userData.computer=screen.userData.computer=true;
  const tower=new THREE.Group();
  tower.position.set(1.12,.92,-2.84);
  tower.visible=false;
  scene.add(tower);
  const casePart=(w,h,d,color,x,y,z)=>box(w,h,d,color,x,y,z,tower);
  casePart(.69,.08,.84,0x20262d,0,.04,0);
  casePart(.69,.08,.84,0x20262d,0,1.03,0);
  casePart(.055,1,.84,0x262e37,-.32,.52,0);
  casePart(.69,1,.05,0x28313a,0,.52,-.4);
  casePart(.62,.9,.025,0x315a4f,0,.55,-.355);
  casePart(.27,.22,.28,0x39424c,-.15,.15,-.095);
  const cover=casePart(.69,1,.045,0x293541,0,.53,.41);
  cover.material.transparent=true;
  cover.material.opacity=.52;
  cover.material.depthWrite=false;
  cover.visible=false;
  for(const x of [-.32,.32])casePart(.045,1.02,.045,0x323b47,x,.52,.41);
  const components=[
    casePart(.22,.21,.13,0xa8b1bd,-.09,.72,-.24),
    casePart(.53,.14,.31,0x222c3b,0,.40,-.18),
    casePart(.083,.35,.09,0x4b87b4,.16,.73,-.26),
    casePart(.22,.075,.12,0x59a58b,.12,.55,-.26)
  ];
  for(const item of components)item.visible=false;
  const partColors=[0xd4dce5,0x6587ba,0x70b4da,0x68c6a2];
  const tray=new THREE.Group();
  tray.position.set(.36,1.36,-2.98);
  tray.visible=false;
  scene.add(tray);
  box(.53,.61,.05,0x303b45,0,0,0,tray);
  const packages=components.map((part,index)=>{
    const x=(index%2-.5)*.25,y=(.5-Math.floor(index/2))*.27;
    const item=box(.21,.22,.09,partColors[index],x,y,.065,tray);
    box(.14,.045,.008,0xf1efe3,0,0,.048,item);
    item.userData.pickPart=index;
    return item;
  });
  const sockets=components.map((part,index)=>{
    const {x,y,z}=part.position;
    const {width,height,depth}=part.geometry.parameters;
    const socket=casePart(width,height,.025,0x304458,x,y,z+depth/2+.022);
    socket.userData.socket=index;
    return socket;
  });

  const heatsink=casePart(.24,.23,.13,0x71818d,-.09,.72,-.12);
  heatsink.visible=false;
  const fan=new THREE.Group();
  fan.position.set(-.09,.72,-.034);
  tower.add(fan);
  for(let blade=0;blade<5;blade++){
    const vane=box(.035,.097,.011,0x202b36,0,0,0,fan);
    const angle=blade*Math.PI*2/5;
    vane.position.set(Math.cos(angle)*.048,Math.sin(angle)*.048,0);
    vane.rotation.z=angle;
  }
  fan.visible=false;
  const indicator=box(.13,.05,.013,0x5ee1b4,1.12,1.74,-2.424);
  indicator.visible=false;
  box(1.9,.035,.45,0xc3a27b,1.05,2.47,-5.08);
  for(const x of [.42,.62,.82,1.02])box(.13,.29,.28,0x506575,x,2.63,-5.11);
  const creditReadout=el('pcCredits'),assembly=el('pcAssembly'),powerSwitch=el('pcSwitch');
  const jobMenu=el('pcTrainingJob'),trainButton=el('pcTrain'),coolingButton=el('pcCooling');
  const profileMenu=el('pcTrainingProfile'),careerStatus=el('pcTrainingCareer');
  const trainingScore=el('pcTrainingScore'),trainingProgress=el('pcTrainingProgress'),thermalReadout=el('pcThermal');
  for(const [index,job] of trainingJobs.entries()){
    jobMenu.add(new Option(job.name+' · '+job.reward+' credits',index));
  }

  function updateTrainingControls(){
    for(const [index,option] of [...jobMenu.options].entries()){
      const job=trainingJobs[index];
      const required=job.requires??0;
      option.disabled=completed.size<required;
      const suffix=option.disabled?' · complete '+required+' jobs to unlock':completed.has(index)?' · completed':' · '+job.reward+' credits';
      const title=job.name+suffix;
      if(option.textContent!==title)option.textContent=title;
    }
    const best=bestAccuracy.get(Number(jobMenu.value));
    const progress=completed.size+' of '+trainingJobs.length+' jobs completed'+(best===undefined?'':' · Best for this job: '+best+'%');
    if(careerStatus.textContent!==progress)careerStatus.textContent=progress;
    trainButton.disabled=!powered||!attached.network||!!training||jobMenu.selectedOptions[0]?.disabled;
    jobMenu.disabled=!!training;
    coolingButton.disabled=!bundle||cooling||credits<500;
    if(desktop.open&&!apps.hidden)refreshAppStatus();
    if(desktop.open&&!shop.hidden&&!partShop.hidden)refreshPartShop();
  }
  jobMenu.onchange=()=>{
    const job=trainingJobs[Number(jobMenu.value)];
    trainingProgress.value=0;
    trainingProgress.max=job.examples??48;
    trainingScore.textContent=powered&&attached.network?'Ready to start this job.'
      :'Power on and connect the PC to start training.';
    updateTrainingControls();
  };
  trainButton.onclick=()=>{
    if(trainButton.disabled)return;
    const index=Number(jobMenu.value);
    const job=trainingJobs[index];
    training={index,run:createTrainingRun(job),examples:job.examples??48};
    trainingTime=0;
    trainingProgress.value=0;
    trainingProgress.max=training.examples;
    trainingScore.textContent='Training on the selected dataset…';
    updateTrainingControls();
  };
  const caseFan=casePart(.25,.25,.065,0x52778a,.17,.88,-.18);
  caseFan.visible=false;
  coolingButton.onclick=()=>{
    if(!bundle||cooling||credits<500)return;
    credits-=500;
    cooling=true;
    caseFan.visible=true;
    coolingButton.textContent='Cooling upgraded';
    showCredits();
  };

  function showCredits(){
    creditReadout.textContent=credits.toLocaleString()+' credits'+(powered?' · earning 25/sec':'');
    updateTrainingControls();
  }
  const socketControls=el('pcSockets');
  function updateHardware(){
    hardwareSpeed=1;
    hardwareHeat=0;
    const parts=partTiers.map((tier,index)=>{
      const spec=tierSpecs[index][tier];
      const removed=pendingUpgrade?.index===index;
      if(!removed){
        hardwareSpeed+=spec.speed;
        hardwareHeat+=spec.heat;
      }
      const item=document.createElement('li');
      item.textContent=removed?componentNames[index]+' slot empty':spec.name;
      return item;
    });
    el('pcParts').replaceChildren(...parts);
    el('pcCompute').textContent=pendingUpgrade?'Training unavailable until the replacement is fitted.'
      :'Training throughput · '+Math.round(hardwareSpeed*100)+'% of base';
  }
  function updateAssembly(){
    assembly.hidden=!bundle||!caseOpen||installed.size===components.length;
    socketControls.hidden=assembly.hidden||heldPart===null;
    for(const [index,button] of pickupButtons.entries()){
      button.disabled=installed.has(index);
      button.setAttribute('aria-pressed',String(index===heldPart));
      socketButtons[index].disabled=installed.has(index);
      sockets[index].visible=caseOpen&&!installed.has(index);
      const lit=index===heldPart;
      sockets[index].material.color.setHex(lit?partColors[index]:0x304458);
      sockets[index].material.emissive.setHex(lit?0x36545c:0);
      packages[index].visible=!installed.has(index);
      packages[index].material.emissive.setHex(lit?0x415860:0);
    }
  }
  function pickPart(index){
    if(!bundle||!caseOpen||powered||installed.has(index))return;
    heldPart=index===heldPart?null:index;
    sound.play('pickup');
    updateAssembly();
    status.textContent=heldPart===null?'Choose a part from the tray.'
      :componentNames[index]+' selected. Fit it into the '+socketNames[index]+'.';
  }
  function install(index){
    if(!bundle||!caseOpen||powered||installed.has(index))return;
    if(heldPart===null){status.textContent='Pick up a part from the tray first.';return;}
    if(index!==heldPart){
      status.textContent=componentNames[heldPart]+' fits the '+socketNames[heldPart]+'.';
      return;
    }
    const upgraded=pendingUpgrade?.index===index;
    const next=pendingUpgrade?.index??installOrder[installed.size];
    if(index!==next){
      status.textContent='Fit the '+componentNames[next]+' first so you can still reach its slot.';
      return;
    }
    installed.add(index);
    sound.play('part');
    heldPart=null;
    components[index].visible=true;
    if(upgraded){
      partTiers[index]=pendingUpgrade.tier;
      pendingUpgrade=null;
      components[index].material.color.setHex(partTiers[index]===2?0xad8ef5:partColors[index]);
      updateHardware();
    }
    if(index===0){heatsink.visible=true;fan.visible=true;}
    updateAssembly();
    status.textContent=upgraded?'Upgrade installed. Close the case and switch the PC back on.'
      :installed.size===components.length
      ?'All parts installed. Close the case and connect the power cable.'
      :componentNames[index]+' installed. Pick up '+componentNames[installOrder[installed.size]]+' next.';
  }
  function assemblyButton(label,action,parent){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.onclick=action;
    parent.append(button);
    return button;
  }
  const pickupButtons=componentNames.map((name,index)=>assemblyButton('Pick up '+name,()=>pickPart(index),assembly));
  const socketButtons=socketNames.map((name,index)=>assemblyButton(name,()=>install(index),socketControls));
  function approachBench(){
    camera.position.set(.79,1.65,-1.57);
    yaw=0;
    pitch=-.16;
    keys.clear();
  }
  el('pcBench').onclick=approachBench;
  el('pcCase').onclick=()=>{
    if(powered){status.textContent='Power off before opening the case.';return;}
    caseOpen=!caseOpen;
    sound.play('panel');
    cover.visible=!caseOpen;
    heldPart=null;
    updateAssembly();
    el('pcCase').textContent=caseOpen?'Close case':'Open case';
  };
  function switchPower(thermal=false){
    if(!powered){
      if(installed.size<components.length){status.textContent='Install all four components before starting the PC.';return;}
      if(caseOpen){status.textContent='Close the case before powering on.';return;}
      if(!attached.power){status.textContent='Connect the power cable before starting the PC.';return;}
    }
    powered=!powered;
    sound.play(thermal?'thermal':powered?'boot':'off');
    if(!powered&&training){
      training=null;
      trainingScore.textContent='Training stopped when the PC shut down.';
    }else if(powered&&attached.network)trainingScore.textContent='Choose a dataset and start training.';
    workSeconds=0;
    indicator.visible=powered;
    powerSwitch.textContent=powered?'Power off':'Power on';
    status.textContent=powered?'PC running. Workloads earn credits while this mode is open.':'PC shut down.';
    showCredits();
  }
  powerSwitch.onclick=()=>switchPower();
  showCredits();

  function connect(port){
    if(!selectedCable){status.textContent='Select a cable to connect first.';return;}
    if(port.kind!==selectedCable){
      status.textContent='That outlet takes the '+labels[port.kind]+' cable.';
      return;
    }
    if(!attached[port.kind]){
      const start=new THREE.Vector3(port.kind==='power'?1:1.25,1.05,-3.24);
      const end=new THREE.Vector3(port.x,port.y,-5.29);
      const path=new THREE.CatmullRomCurve3([start,new THREE.Vector3(start.x,.08,-3.55),new THREE.Vector3(port.x,.08,-4.9),end]);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(path,24,.023,6,false),new THREE.MeshStandardMaterial({color:cableColors[port.kind]})));
      port.mesh.material.color.setHex(0x3fa687);
      port.button.textContent=labels[port.kind]+' '+port.number+' ✓';
      attached[port.kind]=port;
      sound.play(port.kind==='power'?'powerCable':'networkCable');
    }
    const ready=attached.power&&attached.network;
    selectCable(null);
    updateTrainingControls();
    if(ready&&powered)trainingScore.textContent='Choose a dataset and start training.';
    status.textContent=ready
      ?powered?'Both cables connected. PC Apps can now start training.':'Both cables connected. Finish assembly and use the power switch.'
      :labels[port.kind]+' connected. Select the remaining cable.';
  }
  for(const [row,kind] of ['power','network'].entries()){
    const y=1.67-row*.48;
    label(kind==='power'?'POWER':'WI‑FI / NETWORK',.8,y,-5.32,1.5);
    for(let number=1;number<=5;number++){
      const x=2+number*.55;
      const plate=box(.39,.32,.11,kind==='power'?0xeeece4:0xc4dbe4,x,y,-5.34);
      box(.13,.10,.018,0x303844,x,y,-5.273);
      const button=document.createElement('button');
      button.type='button';
      button.textContent=labels[kind]+' '+number;
      button.dataset.outlet=kind;
      const port={kind,number,x,y,mesh:plate,button};
      button.onclick=()=>connect(port);
      plate.userData.port=port;
      outletControls.append(button);
      targets.push(plate);
    }
  }

  const cableButtons={power:el('pcPower'),network:el('pcNetwork')};
  function selectCable(kind){
    selectedCable=kind;
    outletControls.hidden=!kind;
    for(const button of outletControls.children)button.hidden=button.dataset.outlet!==kind;
    for(const [name,button] of Object.entries(cableButtons)){
      button.setAttribute('aria-pressed',String(name===kind));
      button.disabled=!!attached[name];
    }
    if(kind)status.textContent='Choose a wall outlet for the '+labels[kind]+' cable.';
  }
  for(const [kind,button] of Object.entries(cableButtons))button.onclick=()=>selectCable(kind);
  const upgradeButtons=componentNames.map((name,index)=>assemblyButton('',()=>buyUpgrade(index),el('pcUpgradeButtons')));
  function upgradeBlocker(){
    if(pendingUpgrade)return 'Fit the upgrade waiting on the workbench.';
    if(installed.size!==components.length)return 'Finish assembling your PC to unlock replacement parts.';
    if(powered)return 'Power off your PC before replacing a part.';
    return '';
  }
  function refreshPartShop(){
    const blocker=upgradeBlocker();
    const message=blocker||'Buy a replacement and fit it at the workbench.';
    if(partShopStatus.textContent!==message)partShopStatus.textContent=message;
    for(const [index,button] of upgradeButtons.entries()){
      const spec=tierSpecs[index][partTiers[index]+1];
      const label=spec?spec.name+' · '+spec.cost.toLocaleString()+' credits':componentNames[index]+' fully upgraded';
      if(button.textContent!==label)button.textContent=label;
      button.disabled=!!blocker||!spec||credits<spec.cost;
    }
  }
  function buyUpgrade(index){
    const tier=partTiers[index]+1;
    const spec=tierSpecs[index][tier];
    if(upgradeBlocker()||!spec||credits<spec.cost)return;
    credits-=spec.cost;
    pendingUpgrade={index,tier};
    installed.delete(index);
    components[index].visible=false;
    if(index===0){heatsink.visible=false;fan.visible=false;}
    caseOpen=true;
    cover.visible=false;
    heldPart=null;
    el('pcCase').textContent='Close case';
    desktop.close();
    updateAssembly();
    updateHardware();
    showCredits();
    approachBench();
    status.textContent=spec.name+' delivered. Pick it up and fit it in the '+socketNames[index]+'.';
  }
  function showApps(open){
    shop.hidden=open;
    apps.hidden=!open;
    if(!open&&bundle)refreshPartShop();
    el('pcShop').setAttribute('aria-pressed',String(!open));
    el('pcApps').setAttribute('aria-pressed',String(open));
    if(open)refreshAppStatus();
  }
  function refreshAppStatus(){
    const appStatus=el('pcAppStatus');
    let message='PC powered on and network connected.';
    if(!bundle)message='Buy a PC bundle in Shop first.';
    else if(pendingUpgrade)message='Fit the replacement part before powering on.';
    else if(!powered)message='PC is off. Finish assembly and connect power before switching it on.';
    else if(!attached.network)message='PC powered on. Connect the Wi‑Fi cable to bring it online.';
    if(appStatus.textContent!==message)appStatus.textContent=message;
  }
  function openComputer(){
    keys.clear();
    showApps(!!bundle);
    desktop.showModal();
  }
  el('pcComputer').onclick=openComputer;
  el('pcShop').onclick=()=>showApps(false);
  el('pcApps').onclick=()=>showApps(true);
  el('pcClose').onclick=()=>desktop.close();
  const price=()=>2350+formOptions.reduce((sum,select,index)=>sum+select.selectedIndex*upgradePrices[index],0);
  const updatePrice=()=>{buy.textContent='Buy bundle · '+price()+' credits';};
  bundleForm.onchange=updatePrice;
  updatePrice();
  bundleForm.onsubmit=event=>{
    event.preventDefault();
    if(bundle)return;
    credits-=price();
    bundle=true;
    partTiers=formOptions.map(select=>select.selectedIndex);
    updateHardware();
    bundleForm.hidden=true;
    partShop.hidden=false;
    showCredits();
    tower.visible=tray.visible=true;
    targets.push(...packages,...sockets);
    thermalReadout.hidden=false;
    updateTrainingControls();
    el('pcCaseControls').hidden=false;
    updateAssembly();
    for(const button of Object.values(cableButtons))button.hidden=false;
    desktop.close();
    approachBench();
    status.textContent='Bundle delivered. Pick up the processor and fit it into the CPU socket.';
  };

  const ray=new THREE.Raycaster();
  const pointer=new THREE.Vector2();
  let drag=null;
  const canvas=renderer.domElement;
  canvas.style.touchAction='none';
  canvas.addEventListener('pointerdown',event=>{
    if(desktop.open||drag||event.button!==0)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(Math.abs(dx)+Math.abs(dy)<3&&!drag.moved)return;
    drag.x=event.clientX;
    drag.y=event.clientY;
    drag.moved=true;
    yaw-=dx*.006;
    pitch=THREE.MathUtils.clamp(pitch-dy*.006,-1.3,1.3);
  });
  function cancelDrag(event){
    if(drag?.id===event.pointerId)drag=null;
  }
  canvas.addEventListener('pointercancel',cancelDrag);
  canvas.addEventListener('lostpointercapture',cancelDrag);
  canvas.addEventListener('pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    const moved=drag.moved;
    drag=null;
    if(moved)return;
    const rect=canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(targets.filter(target=>target.visible),false)[0]?.object;
    if(hit?.userData.computer)openComputer();
    else if(hit?.userData.port)connect(hit.userData.port);
    else if(hit?.userData.pickPart!==undefined)pickPart(hit.userData.pickPart);
    else if(hit?.userData.socket!==undefined)install(hit.userData.socket);
  });
  const controls=['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'];
  hud.addEventListener('click',event=>{
    // Preserve keyboard navigation while returning pointer users to movement.
    if(event.detail>0&&event.target instanceof HTMLButtonElement)event.target.blur();
  });
  addEventListener('keydown',event=>{
    if(desktop.open||event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('select,input,a'))return;
    const key=event.key.toLowerCase();
    if(!controls.includes(key))return;
    keys.add(key);
    event.preventDefault();
  });
  addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));
  function clearInput(){
    keys.clear();
    drag=null;
  }
  addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',clearInput);
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
  }
  let last=performance.now();
  renderer.setAnimationLoop(now=>{
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const profile=profiles[profileMenu.value];
    const targetTemperature=!powered?26:training?profile.heat+hardwareHeat-(cooling?27:0):(cooling?36:43);
    temperature+=(targetTemperature-temperature)*Math.min(1,dt*.15);
    const degrees=Math.round(temperature);
    const throttled=degrees>=76;
    const thermalText=degrees+' °C'+(training&&throttled?' · thermal throttling':'');
    if(thermalReadout.textContent!==thermalText)thermalReadout.textContent=thermalText;
    if(training&&degrees>=96){
      switchPower(true);
      trainingScore.textContent='Thermal shutdown. Switch to Quiet or upgrade cooling before retrying.';
      status.textContent=trainingScore.textContent;
    }
    if(training){
      trainingTime+=dt*profile.speed*hardwareSpeed*(throttled?.55:1);
      if(trainingTime>=.27){
        trainingTime-=.27;
        const {index,run,examples}=training;
        run.step();
        trainingProgress.value=run.samples;
        const accuracy=run.score();
        if(run.samples===examples){
          const reward=completed.has(index)?0:trainingJobs[index].reward;
          completed.add(index);
          bestAccuracy.set(index,Math.max(accuracy,bestAccuracy.get(index)??0));
          credits+=reward;
          training=null;
          sound.play('complete');
          trainingScore.textContent='Run complete · '+accuracy+'% validation accuracy'+(reward?' · +'+reward+' credits':' · reward already earned');
          showCredits();
        }else if(accuracy!==null){
          trainingScore.textContent=run.samples+' / '+examples+' examples · '+accuracy+'% validation accuracy';
        }
      }
    }
    sound.updateFan(powered,degrees,caseOpen);
    if(powered){
      fan.rotation.z+=dt*(21+Math.max(0,temperature-33)*.57);
      workSeconds+=dt;
      if(workSeconds>=1){
        workSeconds-=1;
        credits+=25;
        showCredits();
      }
    }
    yaw+=(Number(keys.has('arrowleft'))-Number(keys.has('arrowright')))*dt*1.7;
    pitch=THREE.MathUtils.clamp(pitch+(Number(keys.has('arrowup'))-Number(keys.has('arrowdown')))*dt*1.45,-1.3,1.3);
    const forward=Number(keys.has('w'))-Number(keys.has('s'));
    const side=Number(keys.has('d'))-Number(keys.has('a'));
    const x=THREE.MathUtils.clamp(camera.position.x+(side*Math.cos(yaw)-forward*Math.sin(yaw))*dt*2.6,-5.6,5.6);
    const z=THREE.MathUtils.clamp(camera.position.z-(forward*Math.cos(yaw)+side*Math.sin(yaw))*dt*2.6,-5.1,5.1);
    if(!(Math.abs(x)<2.05&&z>-3.65&&z<-1.85)){
      camera.position.x=x;
      camera.position.z=z;
    }
    camera.rotation.set(pitch,yaw,0,'YXZ');
    renderer.render(scene,camera);
  });
  addEventListener('resize',resize);
  resize();
  el('startup').hidden=true;
  el('world').removeAttribute('aria-hidden');
  hud.hidden=false;
}
