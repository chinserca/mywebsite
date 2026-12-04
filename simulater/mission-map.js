export const missionLimit = 565;
export const missionPads = [
  [-26,10], [-27,-33.5], [27,29.5], [-81,92.5],
  [81,-96.5], [459,470], [-459,-474], [513,-411], [-513,407]
];
export const missionPadRadius = 5;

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
