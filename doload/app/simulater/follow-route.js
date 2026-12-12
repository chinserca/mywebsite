const margin=2.5;

function bounds(obstacle){
  return {
    minX:obstacle.x-(obstacle.radius??obstacle.width)-margin,
    maxX:obstacle.x+(obstacle.radius??obstacle.width)+margin,
    minZ:obstacle.z-(obstacle.radius??obstacle.depth)-margin,
    maxZ:obstacle.z+(obstacle.radius??obstacle.depth)+margin
  };
}

function overlap(from,to,box){
  let enter=0,exit=1;
  for(const [axis,min,max] of [['x',box.minX,box.maxX],['z',box.minZ,box.maxZ]]){
    const distance=to[axis]-from[axis];
    if(!distance){
      if(from[axis]<min||from[axis]>max)return null;
      continue;
    }
    const first=(min-from[axis])/distance,last=(max-from[axis])/distance;
    enter=Math.max(enter,Math.min(first,last));
    exit=Math.min(exit,Math.max(first,last));
    if(enter>exit)return null;
  }
  return {enter,exit};
}

export function routeFollow(from,target,obstacles,ceiling){
  const distance=Math.hypot(target.x-from.x,target.z-from.z);
  if(distance<.2)return target;
  const horizon=Math.min(1,34/distance);
  let climb=target.y,blocker=null;
  const tall=[];
  for(const obstacle of obstacles){
    const box=bounds(obstacle);
    const top=obstacle.height+2;
    const crossing=overlap(from,target,box);
    if(top>ceiling){
      tall.push(box);
      if(crossing&&crossing.enter<=horizon&&(!blocker||crossing.enter<blocker.enter)){
        blocker={box,enter:crossing.enter};
      }
    }else if(crossing&&crossing.enter<=horizon){
      climb=Math.max(climb,top);
    }
  }
  if(!blocker)return {...target,y:Math.min(ceiling,climb)};
  const {box}=blocker;
  const corners=[
    {x:box.minX-1,z:box.minZ-1},{x:box.maxX+1,z:box.minZ-1},
    {x:box.minX-1,z:box.maxZ+1},{x:box.maxX+1,z:box.maxZ+1}
  ];
  let best=null,bestCost=Infinity;
  for(const corner of corners){
    const travel=Math.hypot(corner.x-from.x,corner.z-from.z);
    if(travel<1.3||tall.some(wall=>overlap(from,corner,wall)))continue;
    const cost=travel+Math.hypot(corner.x-target.x,corner.z-target.z);
    if(cost<bestCost){best=corner;bestCost=cost;}
  }
  return best?{...best,y:Math.min(ceiling,Math.max(climb,16))}:null;
}
