const margin=2.8;
const ceiling=48;

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function boxFor(obstacle){
  const width=(obstacle.radius??obstacle.width)+margin;
  const depth=(obstacle.radius??obstacle.depth)+margin;
  return {left:obstacle.x-width,right:obstacle.x+width,front:obstacle.z-depth,back:obstacle.z+depth,
    altitude:obstacle.height+3};
}

function intersects(from,to,box){
  let start=0,end=1;
  for(const [axis,low,high] of [['x',box.left,box.right],['z',box.front,box.back]]){
    const delta=to[axis]-from[axis];
    if(Math.abs(delta)<1e-7){
      if(from[axis]<low||from[axis]>high)return false;
    }else{
      const a=(low-from[axis])/delta,b=(high-from[axis])/delta;
      start=Math.max(start,Math.min(a,b));
      end=Math.min(end,Math.max(a,b));
      if(start>end)return false;
    }
  }
  return true;
}

function shortestPath(from,to,blocked,limit){
  const clear=(a,b)=>!blocked.some(box=>intersects(a,b,box));
  if(clear(from,to))return [to];
  const inset=.3;
  const corners=blocked.flatMap(box=>[
    {x:box.left-inset,z:box.front-inset},{x:box.left-inset,z:box.back+inset},
    {x:box.right+inset,z:box.front-inset},{x:box.right+inset,z:box.back+inset}
  ]).filter(point=>Math.abs(point.x)<=limit&&Math.abs(point.z)<=limit&&clear(point,point));
  const points=[from,to,...corners];
  const costs=points.map(()=>Infinity);
  const parents=points.map(()=>-1);
  const visited=new Set();
  costs[0]=0;
  for(;;){
    let current=-1,best=Infinity;
    for(let i=0;i<points.length;i++){
      if(!visited.has(i)&&costs[i]<best){current=i;best=costs[i];}
    }
    if(current<0)return null;
    if(current===1){
      const route=[];
      for(let i=1;i!==0;i=parents[i])route.unshift(points[i]);
      return route;
    }
    visited.add(current);
    for(let i=1;i<points.length;i++){
      if(visited.has(i))continue;
      const cost=best+distance(points[current],points[i]);
      if(cost<costs[i]&&clear(points[current],points[i])){
        costs[i]=cost;
        parents[i]=current;
      }
    }
  }
}

export function destinationAltitude(point,obstacles){
  let height=7;
  for(const obstacle of obstacles){
    const box=boxFor(obstacle);
    if(intersects(point,point,box))height=Math.max(height,box.altitude+.5);
  }
  return height;
}

export function planDestinationFlight(from,to,obstacles,limit){
  if(to.y>ceiling)return null;
  const boxes=obstacles.map(boxFor);
  let cruise=Math.max(to.y,Math.min(from.y,ceiling),distance(from,to)>35?18:8);
  for(const box of boxes)if(intersects(from,to,box))cruise=Math.max(cruise,Math.min(box.altitude,ceiling));
  const path=shortestPath(from,to,boxes.filter(box=>box.altitude>cruise),limit);
  if(!path)return null;
  const points=[
    {x:from.x,y:cruise,z:from.z,phase:'Climbing to cruise altitude'},
    ...path.map(point=>({...point,y:cruise,phase:'Flying to the selected spot'})),
    {...to,phase:'Descending to the selected spot'}
  ];
  return {points,index:0,bestDistance:Infinity,progressAt:null};
}

export function guideDestinationFlight(route,position,velocity,speed,climb,now){
  let waypoint=route.points[route.index];
  let remaining=Math.hypot(waypoint.x-position.x,waypoint.y-position.y,waypoint.z-position.z);
  const slow=Math.hypot(velocity.x,velocity.y,velocity.z)<1.7;
  while(remaining<.75&&slow){
    if(route.index===route.points.length-1)return {arrived:true};
    waypoint=route.points[++route.index];
    remaining=Math.hypot(waypoint.x-position.x,waypoint.y-position.y,waypoint.z-position.z);
    route.bestDistance=Infinity;
  }
  if(remaining<route.bestDistance-.35){
    route.bestDistance=remaining;
    route.progressAt=now;
  }else if(now-route.progressAt>6200){
    return {blocked:true};
  }
  const dx=waypoint.x-position.x,dz=waypoint.z-position.z,dy=waypoint.y-position.y;
  const horizontal=Math.hypot(dx,dz);
  const cruiseSpeed=Math.min(speed*.6,13);
  // Ease into each corner so existing flight inertia cannot cut across a wall.
  const pace=horizontal?Math.min(cruiseSpeed,horizontal*1.55,Math.sqrt(horizontal*8))/horizontal:0;
  return {x:dx*pace,y:Math.max(-Math.min(climb,4.5),Math.min(climb*.8,dy*1.8)),z:dz*pace,phase:waypoint.phase};
}
