export function hasTreeClearance(x, z, radius, obstacles) {
  return obstacles.every(obstacle => {
    const dx = Math.abs(x - obstacle.x);
    const dz = Math.abs(z - obstacle.z);
    if (obstacle.radius) return Math.hypot(dx, dz) >= obstacle.radius + radius;
    const edgeX = Math.max(0, dx - obstacle.width);
    const edgeZ = Math.max(0, dz - obstacle.depth);
    return Math.hypot(edgeX, edgeZ) >= radius;
  });
}
