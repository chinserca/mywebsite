import {captureAxis} from './gamepad.js';

const instructions=[
  'Hold the left stick to the right.',
  'Hold the left stick up.',
  'Hold the right stick to the right.',
  'Hold the right stick up.'
];

export function setupController(dialog,connect,setCalibration,pause){
  const status=dialog.querySelector('[role="status"]');
  const pair=dialog.querySelector('#djiConnect');
  const begin=dialog.querySelector('#controllerBegin');
  const capture=dialog.querySelector('#controllerCapture');
  let active,initial=null,axes=[];
  function reset(){
    initial=null;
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
  pair.onclick=async()=>{
    pair.disabled=true;
    try{
      if(await connect())status.textContent='USB device opened. Move both sticks until the controller is detected.';
    }catch(error){
      status.textContent=error.name==='NotAllowedError'?'The browser didn’t grant access to the controller.':error.message;
    }finally{pair.disabled=false;}
  };
  begin.onclick=()=>{
    if(!active){
      status.textContent='No stick input yet. Turn on the controller, move a stick or press a button, then try again.';
      return;
    }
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
    if(dialog.open)dialog.querySelector('#controllerDetected').textContent=pad
      ? 'Detected · '+(pad.name??'Game controller'):'Waiting for controller input…';
  };
}
