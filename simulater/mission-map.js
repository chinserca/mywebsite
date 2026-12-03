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
