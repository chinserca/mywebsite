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
  flaps:false,gearChange:null,lightChange:null,boost:false,action:false,actionPressed:false,cameraPressed:false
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

const defaultPlaneBindings={
  flaps:{type:'button',index:5},
  gear:{type:'button',index:3},
  lights:{type:'button',index:1}
};

export function capturePlaneBinding(initial,current,stickAxes,bound){
  const available=(type,index)=>!bound.some(binding=>binding.type===type&&binding.index===index);
  const pressed=current.buttons.findIndex((value,index)=>value>.65&&initial.buttons[index]<.4&&available('button',index));
  if(pressed>=0)return {type:'button',index:pressed};
  const ignored=current.axes.flatMap((_,index)=>
    stickAxes.includes(index)||!available('axis',index)?[{index}]:[]);
  const axis=captureAxis(initial.axes,current.axes,ignored);
  return axis?{type:'axis',...axis,threshold:(axis.center+current.axes[axis.index])/2}:null;
}

function pressedBinding(pad,binding){
  if(!binding)return false;
  if(binding.type==='button')return button(pad,binding.index)>.5;
  return (pad.axes[binding.index]-binding.threshold)*binding.sign>0;
}

export function createControllerReader(getPads,getCalibration=()=>null,getBindings=()=>({})){
  let selected=null,heldAction=false,heldCamera=false,previousGear,previousLights;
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
    const id=pad.id??String(pad.index);
    const same=id===selected;
    const calibration=getCalibration(id);
    const [leftX,leftY,rightX,rightY]=calibration
      ? calibration.map(mapping=>calibratedAxis(pad.axes,mapping))
      : [axis(pad.axes[0]),-axis(pad.axes[1]),axis(pad.axes[2]),-axis(pad.axes[3])];
    const action=standard&&button(pad,0)>.5;
    const camera=standard&&button(pad,2)>.5;
    const bumper=standard&&button(pad,5)>.5;
    const triggers=standard?axis(button(pad,7)-button(pad,6)):0;
    const bindings={...(standard?defaultPlaneBindings:{}),...getBindings(id)};
    const gear=pressedBinding(pad,bindings.gear);
    const lights=pressedBinding(pad,bindings.lights);
    const change=(binding,pressed,previous)=>{
      if(binding?.type==='axis')return pressed;
      return same&&pressed&&!previous?'toggle':null;
    };
    const controls={
      forward:rightY,strafe:rightX,yaw:leftX,vertical:leftY,
      throttle:leftY,steer:leftX,drive:triggers||leftY,
      pitch:-rightY,roll:rightX,rudder:leftX,
      flaps:pressedBinding(pad,bindings.flaps),boost:bumper,action:action&&same,
      gearChange:change(bindings.gear,gear,previousGear),
      lightChange:change(bindings.lights,lights,previousLights),
      actionPressed:action&&!heldAction&&same,cameraPressed:camera&&!heldCamera&&same
    };
    selected=id;
    previousGear=gear;
    previousLights=lights;
    heldAction=action;
    heldCamera=camera;
    return {standard,calibrated:!!calibration,id,name:pad.name??pad.id,axes:pad.axes,buttons:Array.from(pad.buttons,value=>value.value),
      stickAxes:calibration?.map(axis=>axis.index)??[0,1,2,3],bindings,controls};
  };
}
