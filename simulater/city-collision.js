export function obstacleTop(obstacle, x) {
  const {height, gableBase, width} = obstacle;
  if (gableBase === undefined) return height;
  return height - (height - gableBase) * Math.min(1, Math.abs(x - obstacle.x) / width);
}

function penetration(obstacle, x, y, z) {
  if (y >= obstacleTop(obstacle, x)) return 0;
  const dx = Math.abs(x - obstacle.x);
  const dz = Math.abs(z - obstacle.z);
  if (obstacle.radius) return Math.max(0, obstacle.radius + 1 - Math.hypot(dx, dz));
  return Math.max(0, Math.min(obstacle.width + 1 - dx, obstacle.depth + 1 - dz));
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
