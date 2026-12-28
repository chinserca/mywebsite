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

export function createControllerReader(getPads){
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
    const leftX=axis(pad.axes[0]), leftY=-axis(pad.axes[1]);
    const rightX=axis(pad.axes[2]), rightY=-axis(pad.axes[3]);
    const action=button(pad,0)>.5;
    const camera=button(pad,2)>.5;
    const bumper=button(pad,5)>.5;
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
    return {standard,controls};
  };
}
