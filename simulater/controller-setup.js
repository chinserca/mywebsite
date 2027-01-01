import {captureAxis,capturePlaneBinding} from './gamepad.js?v=plane-controls';

const instructions=[
  'Hold the left stick to the right.',
  'Hold the left stick up.',
  'Hold the right stick to the right.',
  'Hold the right stick up.'
];

export function setupController(dialog,dji,djiMini,setCalibration,pause,saveBinding){
  const status=dialog.querySelector('[role="status"]');
  const pair=dialog.querySelector('#djiConnect');
  const mini=dialog.querySelector('#djiMiniConnect');
  const stopMini=dialog.querySelector('#djiMiniDisconnect');
  const begin=dialog.querySelector('#controllerBegin');
  const capture=dialog.querySelector('#controllerCapture');
  const bindButtons=[...dialog.querySelectorAll('[data-plane-binding]')];
  let active,initial=null,axes=[],binding=null;
  for(const button of bindButtons)button.onclick=()=>{
    if(!active){
      status.textContent='Connect a controller before assigning buttons or switches.';
      return;
    }
    reset();
    const {id,axes,buttons}=active;
    binding={id,axes:[...axes],buttons:[...buttons],action:button.dataset.planeBinding};
    status.textContent='Press a button or move a spare switch now. Hold your flight sticks still.';
  };
  function reset(){
    initial=null;
    binding=null;
    axes=[];
    capture.hidden=true;
    begin.hidden=false;
    status.textContent='';
  }
  dialog.addEventListener('close',reset);
  for(const button of document.querySelectorAll('[data-controller-setup]'))button.onclick=()=>{
    pause();
    dialog.showModal();
  };
  dialog.querySelector('#controllerDone').onclick=()=>dialog.close();
  function bindConnection(button,connect,pendingMessage){
    button.onclick=async()=>{
      pair.disabled=mini.disabled=true;
      try{
        if(await connect())status.textContent=pendingMessage;
      }catch(error){
        status.textContent=['NotAllowedError','NotFoundError'].includes(error.name)
          ? 'No controller was selected. Check the USB cable and choose the controller in the browser prompt.'
          : error.message;
      }finally{pair.disabled=mini.disabled=false;}
    };
  }
  bindConnection(pair,()=>dji.connect(),'Avata remote opened. Move the sticks, then start calibration.');
  bindConnection(mini,async()=>{
    status.textContent='Select the DJI port. The simulator will check for stick readings before connecting.';
    stopMini.hidden=true;
    const connected=await djiMini.connect();
    if(connected)stopMini.hidden=false;
    return connected;
  },'Mini stick input detected. Center the sticks, then start calibration.');
  stopMini.onclick=async()=>{
    await djiMini.disconnect();
    stopMini.hidden=true;
    status.textContent='Mini USB disconnected.';
  };
  begin.onclick=()=>{
    if(!active){
      status.textContent='No stick input yet. Turn on the controller, move a stick or press a button, then try again.';
      return;
    }
    binding=null;
    initial={id:active.id,axes:[...active.axes]};
    axes=[];
    begin.hidden=true;
    capture.hidden=false;
    status.textContent=instructions[0]+' Click Set axis while holding it.';
  };
  capture.onclick=()=>{
    if(active?.id!==initial?.id){
      reset();
      status.textContent='The controller disconnected. Reconnect it and start calibration again.';
      return;
    }
    const axis=captureAxis(initial.axes,active.axes,axes);
    if(!axis){
      status.textContent=instructions[axes.length]+' Move it farther without moving the other stick.';
      return;
    }
    axes.push(axis);
    if(axes.length<instructions.length){
      status.textContent=instructions[axes.length]+' Return the other stick to its middle position.';
      return;
    }
    setCalibration(initial.id,axes);
    reset();
    status.textContent='Calibration saved. Return both sticks to the middle, then select Done.';
  };
  return pad=>{
    active=pad;
    if(!dialog.open)return;
    const detection=dialog.querySelector('#controllerDetected');
    const label=pad?'Detected · '+(pad.name??'Game controller'):'Waiting for controller input…';
    if(detection.textContent!==label)detection.textContent=label;
    if(!binding)return;
    if(pad?.id!==binding.id){
      binding=null;
      status.textContent='Controller disconnected. Reconnect it to assign controls.';
      return;
    }
    const occupied=Object.entries(pad.bindings).filter(([action])=>action!==binding.action).map(([,value])=>value);
    const selected=capturePlaneBinding(binding,pad,pad.stickAxes,occupied);
    if(!selected)return;
    saveBinding(pad.id,binding.action,selected);
    status.textContent=binding.action[0].toUpperCase()+binding.action.slice(1)+' control saved.';
    binding=null;
  };
}
