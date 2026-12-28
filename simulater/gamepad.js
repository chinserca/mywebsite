const deadzone=.16;

function axis(value){
  const magnitude=Math.abs(value??0);
  return magnitude<=deadzone?0:Math.sign(value)*(Math.min(1,magnitude)-deadzone)/(1-deadzone);
}

function button(pad,index){
  return pad.buttons[index]?.value??0;
}

export const noController=Object.freeze({
  forward:0,strafe:0,yaw:0,vertical:0,throttle:0,steer:0,drive:0,pitch:0,roll:0,rudder:0,
  flaps:false,boost:false,action:false,actionPressed:false,cameraPressed:false
});

export function captureAxis(center,current,used){
  let strongest=.42, selection=null;
  for(let index=0;index<center.length;index++){
    if(used.some(axis=>axis.index===index))continue;
    const delta=current[index]-center[index];
    if(Math.abs(delta)<=strongest)continue;
    strongest=Math.abs(delta);
    selection={index,sign:Math.sign(delta),center:center[index]};
  }
  return selection;
}

function calibratedAxis(values,mapping){
  const value=values[mapping.index];
  if(!Number.isFinite(value))return 0;
  const distance=value-mapping.center;
  const range=distance<0?1+mapping.center:1-mapping.center;
  return mapping.sign*axis(distance/Math.max(.2,range));
}

export function createControllerReader(getPads,getCalibration=()=>null){
  let selected=null,heldAction=false,heldCamera=false;
  return ()=>{
    let pad;
    try{
      for(const candidate of getPads()??[]){
        if(!candidate?.connected||(candidate.mapping!=='standard'&&candidate.axes.length<4))continue;
        pad??=candidate;
        if(candidate.index===selected)pad=candidate;
      }
    }catch{
      // An embedded or restricted browser can deny access to the Gamepad API.
    }
    if(!pad){selected=null;heldAction=heldCamera=false;return null;}
    const standard=pad.mapping==='standard';
    const same=pad.index===selected;
    const id=pad.id??String(pad.index);
    const calibration=getCalibration(id);
    const [leftX,leftY,rightX,rightY]=calibration
      ? calibration.map(mapping=>calibratedAxis(pad.axes,mapping))
      : [axis(pad.axes[0]),-axis(pad.axes[1]),axis(pad.axes[2]),-axis(pad.axes[3])];
    const action=standard&&button(pad,0)>.5;
    const camera=standard&&button(pad,2)>.5;
    const bumper=standard&&button(pad,5)>.5;
    const triggers=standard?axis(button(pad,7)-button(pad,6)):0;
    const controls={
      forward:rightY,strafe:rightX,yaw:leftX,vertical:leftY,
      throttle:leftY,steer:leftX,drive:triggers||leftY,
      pitch:-rightY,roll:rightX,rudder:leftX,
      flaps:bumper,boost:bumper,action:action&&same,
      actionPressed:action&&!heldAction&&same,cameraPressed:camera&&!heldCamera&&same
    };
    selected=pad.index;
    heldAction=action;
    heldCamera=camera;
    return {standard,calibrated:!!calibration,id,name:pad.name??pad.id,axes:pad.axes,controls};
  };
}
