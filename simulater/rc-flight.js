import {CylinderGeometry, Euler, Group, Quaternion, SphereGeometry, Vector3, MathUtils} from 'three';

export const rcCeiling=120;
export const rcClearance=.52;
export const runway={x:405,z:-285,length:134,spawnZ:-227};
export const rcPlanes=[
  {id:15,name:'RC Sport Trainer',kind:'plane',paint:0xf0bc48,health:110,speed:28,
    stallSpeed:8.5,rollRate:2.2,pitchRate:1.35,span:3.4,highWing:true,
    description:'Fixed-wing RC · forgiving takeoffs and landings'},
  {id:16,name:'RC Aerobat',kind:'plane',paint:0xe24a48,health:100,speed:36,
    stallSpeed:10,rollRate:3.8,pitchRate:1.95,span:3.05,
    description:'Fixed-wing RC · fast rolls, loops and inverted flight'}
];

const forwardAxis=new Vector3(0,0,-1);
const worldUp=new Vector3(0,1,0);
const controlRotation=new Quaternion();
const controlEuler=new Euler(0,0,0,'YXZ');
const forward=new Vector3();
const right=new Vector3();
const relativeAir=new Vector3();
const target=new Vector3();

export function newPlaneFlight(){
  return {throttle:0,airSpeed:0,pitch:0,roll:0,rudder:0,flaps:0,stalled:false,grounded:true,supportY:0,
    attitude:new Quaternion(),gearDown:true,gear:1,lights:false,bombs:3,missiles:3};
}

export function flyPlane(plane,config,input,velocity,wind,dt,alive){
  const {clamp}=MathUtils;
  plane.throttle=alive?clamp(plane.throttle+input.throttle*dt*.55,0,1):0;
  // Each surface returns to neutral independently. The aircraft keeps its attitude.
  const servo=1-Math.exp(-dt*18);
  plane.pitch+=((alive?input.pitch:0)-plane.pitch)*servo;
  plane.roll+=((alive?input.roll:0)-plane.roll)*servo;
  plane.rudder+=((alive?input.rudder:0)-plane.rudder)*servo;
  plane.flaps+=(Number(input.flaps&&alive)-plane.flaps)*servo;
  plane.gear+=clamp(Number(plane.gearDown)-plane.gear,-dt*1.9,dt*1.9);
  const attitude=plane.attitude;
  if(plane.grounded){
    plane.stalled=false;
    plane.airSpeed=Math.max(0,plane.airSpeed+(plane.throttle*13*Number(plane.gear>.95)-2-plane.airSpeed*.38)*dt);
    attitude.multiply(controlRotation.setFromAxisAngle(worldUp,-plane.rudder*dt*Math.min(1.35,plane.airSpeed/4)));
    forward.copy(forwardAxis).applyQuaternion(attitude);
    velocity.copy(forward).multiplyScalar(plane.airSpeed);
    if(alive&&plane.airSpeed>=config.stallSpeed&&plane.pitch>.15){
      plane.grounded=false;
      attitude.multiply(controlRotation.setFromEuler(controlEuler.set(.13,0,0)));
      velocity.y=1.5;
    }
    return;
  }
  const airspeed=relativeAir.copy(velocity).sub(wind).length();
  const stallSpeed=config.stallSpeed*(1-plane.flaps*.18);
  plane.stalled=airspeed<stallSpeed;
  const effectiveness=clamp(airspeed/stallSpeed,.25,1);
  controlEuler.set(
    (alive?plane.pitch*config.pitchRate:-.55)*dt*effectiveness,
    -plane.rudder*.85*dt*effectiveness,
    -plane.roll*config.rollRate*dt*effectiveness
  );
  attitude.multiply(controlRotation.setFromEuler(controlEuler)).normalize();
  forward.copy(forwardAxis).applyQuaternion(attitude);
  const bank=right.set(1,0,0).applyQuaternion(attitude).y;
  if(Math.abs(forward.y)<.92){
    attitude.premultiply(controlRotation.setFromAxisAngle(worldUp,bank*dt*.8*effectiveness));
    forward.copy(forwardAxis).applyQuaternion(attitude);
  }
  const desiredSpeed=config.speed*(.4+plane.throttle*.6)-forward.y*12-plane.flaps*4-plane.gear*1.25;
  plane.airSpeed=Math.max(0,plane.airSpeed+(alive?desiredSpeed-plane.airSpeed:-plane.airSpeed)*dt*.82);
  if(plane.stalled)plane.airSpeed=Math.max(plane.airSpeed,airspeed*.45);
  // Pilots can hold an inverted attitude. Without back pressure correction it sinks.
  const inverted=worldUp.dot(target.copy(worldUp).applyQuaternion(attitude))<0;
  const sink=!alive?14:plane.stalled?7:inverted?2.1:plane.throttle<.15?1.4:.12;
  target.copy(forward).multiplyScalar(plane.airSpeed).addScaledVector(wind,.72);
  target.y-=sink;
  velocity.lerp(target,1-Math.exp(-dt*(plane.stalled?1.65:3.5)));
}

export function followPlaneSurface(plane,proposed,velocity,surface,clearance){
  const supportY=surface-clearance;
  if(plane.supportY-supportY>.3){
    // The next lower roof or street is below the wheels, not holding them up.
    plane.grounded=false;
    velocity.y=Math.min(velocity.y,-.65);
    return;
  }
  plane.supportY=supportY;
  proposed.y=surface;
  velocity.y=0;
}

export function groundPlane(plane,velocity,supportY=0){
  const upright=worldUp.dot(target.copy(worldUp).applyQuaternion(plane.attitude));
  const impact=Math.max(0,-velocity.y-2)*12+Math.max(0,.82-upright)*68+(plane.gear<.95?22:0);
  plane.grounded=true;
  plane.supportY=supportY;
  plane.stalled=false;
  plane.airSpeed=impact>0?0:Math.hypot(velocity.x,velocity.z)*.83;
  if(impact>0)plane.throttle=0;
  forward.copy(forwardAxis).applyQuaternion(plane.attitude);
  plane.attitude.setFromAxisAngle(worldUp,Math.atan2(-forward.x,-forward.z));
  velocity.y=0;
  if(impact>0)velocity.set(0,0,0);
  return impact;
}

export function buildPlane(config,{group,mesh,box}){
  const high=config.highWing;
  const trim=high?0xf5f1da:0xf4f5f9;
  const fuselage=mesh(new SphereGeometry(1,24,16),config.paint,0,0,0,group);
  fuselage.scale.set(.23,.25,1.16);
  const canopy=mesh(new SphereGeometry(1,20,12),0x1c3448,0,.18,-.22,group);
  canopy.scale.set(.195,.16,.47);
  canopy.material.roughness=.22;
  const wingY=high?.2:-.09;
  const ailerons=[],flaps=[],wheels=[],lights=[];
  function addLight(x,y,z,color,kind){
    const light=mesh(new SphereGeometry(.066,12,8),color,x,y,z,group);
    light.material.emissive.setHex(color);
    light.material.emissiveIntensity=0;
    light.castShadow=false;
    lights.push({light,kind});
  }
  function wheelAt(x,y,z,radius){
    const gear=new Group();
    gear.position.set(x,y+.24,z);
    group.add(gear);
    const tire=mesh(new CylinderGeometry(radius,radius,.075,16),0x222830,0,-.24,0,gear);
    tire.rotation.z=Math.PI/2;
    box(.045,.23,.043,0x64727d,0,-.115,0,gear);
    wheels.push(gear);
  }
  for(const side of [-1,1]){
    const half=config.span/2;
    box(half,.10,.67,config.paint,side*half/2,wingY,.01,group);
    box(half*.19,.11,.66,trim,side*half*.88,wingY,.01,group);
    const aileron=new Group();
    aileron.position.z=.34;
    box(half*.42,.05,.18,trim,side*half*.74,wingY,.09,aileron);
    group.add(aileron);
    ailerons.push(aileron);
    const flap=new Group();
    flap.position.z=.34;
    box(half*.39,.05,.19,config.paint,side*half*.28,wingY,.09,flap);
    group.add(flap);
    flaps.push(flap);
    wheelAt(side*.43,-.40,.12,.12);
    addLight(side*half,wingY,-.08,side<0?0xff322f:0x2cff6b,'navigation');
  }
  wheelAt(0,-.42,-.77,.10);
  addLight(0,.42,.9,0xff3e33,'beacon');
  addLight(-.29,-.10,-.4,0xfff2c1,'landing');
  addLight(.29,-.10,-.4,0xfff2c1,'landing');
  box(.98,.055,.34,trim,0,.10,.92,group);
  box(.064,.41,.32,config.paint,0,.29,.93,group);
  const elevator=new Group();
  elevator.position.set(0,.10,1.09);
  box(.96,.045,.15,config.paint,0,0,.065,elevator);
  group.add(elevator);
  const rudder=new Group();
  rudder.position.set(0,.29,1.09);
  box(.055,.39,.14,trim,0,0,.065,rudder);
  group.add(rudder);
  const propeller=new Group();
  propeller.position.z=-1.18;
  box(.91,.055,.045,0x222831,0,0,0,propeller).rotation.z=.14;
  const spinner=mesh(new SphereGeometry(.115,16,10),trim,0,0,-.035,propeller);
  spinner.scale.z=1.3;
  group.add(propeller);
  return {ailerons,flaps,elevator,rudder,propeller,wheels,lights};
}

export function animatePlane(parts,flight,dt,now){
  for(const group of parts.wheels){
    group.scale.y=Math.max(.01,flight.gear);
    group.visible=flight.gear>.05;
  }
  for(const {light,kind} of parts.lights){
    const on=flight.lights&&(kind==='navigation'||(kind==='landing'?flight.gear>.75:now%1050<150));
    light.material.emissiveIntensity=on?(kind==='landing'?3:2):0;
    light.scale.setScalar(on?1.22:1);
  }
  parts.elevator.rotation.x=-flight.pitch*.44;
  parts.rudder.rotation.y=-flight.rudder*.48;
  parts.ailerons[0].rotation.x=flight.roll*.44;
  parts.ailerons[1].rotation.x=-flight.roll*.44;
  for(const flap of parts.flaps)flap.rotation.x=flight.flaps*.53;
  parts.propeller.rotation.z+=dt*flight.throttle*100;
}
