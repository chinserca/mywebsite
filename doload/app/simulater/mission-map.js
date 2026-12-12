export const missionLimit = 565;
export const missionPads = [
  [-26,10], [-27,-33.5], [27,29.5], [-81,92.5],
  [81,-96.5], [459,470], [-459,-474], [513,-411], [-513,407]
];
export const missionPadRadius = 5;

export function pilotDestination(index, order, leader, now){
  if(order?.kind==='hold')return null;
  if(order?.kind==='follow'&&leader){
    const trail=8+index*2;
    return {
      x:Math.max(-missionLimit,Math.min(missionLimit,leader.x+Math.sin(leader.yaw)*trail)),
      y:Math.max(6,leader.y+4),
      z:Math.max(-missionLimit,Math.min(missionLimit,leader.z+Math.cos(leader.yaw)*trail))
    };
  }
  if(order?.kind==='land'||order?.kind==='scout'){
    const [x,z]=missionPads[order.pad];
    const angle=index*Math.PI/3;
    return {x:x+Math.cos(angle)*2.6,y:order.kind==='land'?.42:15,z:z+Math.sin(angle)*2.6};
  }
  const [x,z]=missionPads[index];
  const angle=(now%18000)/18000*Math.PI*2+index;
  return {x:x+Math.cos(angle)*4,y:10+Math.sin(angle*2)*1.4,z:z+Math.sin(angle)*4};
}

function clearance(x,z,obstacles){
  let height=.42;
  for(const obstacle of obstacles){
    const dx=Math.abs(x-obstacle.x),dz=Math.abs(z-obstacle.z);
    const overlaps=obstacle.radius
      ? Math.hypot(dx,dz)<=obstacle.radius+1
      : dx<=obstacle.width+1&&dz<=obstacle.depth+1;
    if(overlaps)height=Math.max(height,obstacle.height+2);
  }
  return height;
}

export function movePilot(position,target,obstacles,dt){
  const dx=target.x-position.x,dz=target.z-position.z;
  const distance=Math.hypot(dx,dz);
  const ratio=distance>0?Math.min(1,3*dt,22*dt/distance):0;
  const x=position.x+dx*ratio,z=position.z+dz*ratio;
  const floor=clearance(x,z,obstacles);
  const altitude=Math.max(floor,distance>15?Math.max(22,target.y):target.y);
  const y=position.y+Math.max(-8*dt,Math.min(12*dt,altitude-position.y));
  if(y<floor)return {x:position.x,y,z:position.z};
  return {x,y,z};
}

export function landingCircle({x,y,z,grounded}) {
  if (!grounded || y > .7) return -1;
  return missionPads.findIndex(([px,pz]) => Math.hypot(x-px,z-pz) <= missionPadRadius);
}

export const signalHoldSeconds = 5;
export const rescueHoldSeconds = 3;
export const sprintSeconds = 45;

export function advanceMission(objective, pilot, dt){
  const {kind, checkpoints, index}=objective;
  const [x,y,z]=checkpoints[index];
  const inRing=Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z)<(kind==='survey'?4.2:3.2);

  if(kind==='sprint'&&index>0){
    objective.remaining=Math.max(0,objective.remaining-dt);
    if(objective.remaining===0)return 'expired';
  }
  if(kind==='relay'||kind==='rescue'){
    const holding=kind==='relay'
      ? inRing&&pilot.hovering&&!pilot.grounded
      : landingCircle(pilot)>=0&&Math.hypot(pilot.x-x,pilot.z-z)<=missionPadRadius;
    objective.hold=holding?objective.hold+dt:0;
    if(objective.hold<(kind==='relay'?signalHoldSeconds:rescueHoldSeconds))return;
  }else if(!inRing)return;

  objective.hold=0;
  objective.index++;
  if(objective.index===checkpoints.length)return 'complete';
}
