export function obstacleTop(obstacle, x) {
  const {height, gableBase, width} = obstacle;
  if (gableBase === undefined) return height;
  return height - (height - gableBase) * Math.min(1, Math.abs(x - obstacle.x) / width);
}

function penetration(obstacle, x, y, z) {
  if (y < (obstacle.minY ?? 0) || y >= obstacleTop(obstacle, x)) return 0;
  const dx = Math.abs(x - obstacle.x);
  const dz = Math.abs(z - obstacle.z);
  if (obstacle.radius) return Math.max(0, obstacle.radius + 1 - Math.hypot(dx, dz));
  return Math.max(0, Math.min(obstacle.width + 1 - dx, obstacle.depth + 1 - dz));
}

export function entranceWalls({x,z,width,depth,height}, doorWidth=4.8, doorHeight=3.8) {
  const wall=.22, jamb=(width-doorWidth/2)/2;
  return [
    {x:x-width+wall,z,width:wall,depth,height},
    {x:x+width-wall,z,width:wall,depth,height},
    {x,z:z-depth+wall,width,depth:wall,height},
    {x:x-doorWidth/2-jamb,z:z+depth-wall,width:jamb,depth:wall,height},
    {x:x+doorWidth/2+jamb,z:z+depth-wall,width:jamb,depth:wall,height},
    {x,z:z+depth-wall,width:doorWidth/2,depth:wall,minY:doorHeight,height}
  ];
}

export function crossesDoor(from,to,{x,z,depth},entering){
  const plane=z+depth-.22;
  if(entering?from.z<=plane||to.z>plane:from.z>=plane||to.z<plane)return false;
  const t=(plane-from.z)/(to.z-from.z);
  const doorwayX=from.x+(to.x-from.x)*t;
  const doorwayY=from.y+(to.y-from.y)*t;
  return Math.abs(doorwayX-x)<1.4&&doorwayY<3.5;
}

export function blocksMotion(obstacles, fromX, fromZ, toX, y, toZ) {
  return obstacles.some(obstacle => {
    const next = penetration(obstacle, toX, y, toZ);
    if (next === 0) return false;
    const previous = penetration(obstacle, fromX, y, fromZ);
    // Descending next to a wall can put the vehicle inside its clearance
    // margin. Allow it to slide along that margin or back out of it.
    if (previous > 0 && next <= previous && next <= 1) return false;
    return next >= previous;
  });
}
