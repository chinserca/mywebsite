const sampleWindow=1250;
const horizontalRadius=2;
const verticalRadius=.7;

function previousPosition(current,previous){
  const elapsed=current.seen-(previous?.seen??0);
  if(!previous?.canCollide||!current.canCollide||previous.run!==current.run||
     previous.vehicle!==current.vehicle||elapsed<=0||elapsed>sampleWindow)return;
  const {x,y,z,seen}=previous;
  return {x,y,z,seen};
}

function at(previous,current,time){
  const t=(time-previous.seen)/(current.seen-previous.seen);
  return [previous.x+(current.x-previous.x)*t,previous.y+(current.y-previous.y)*t,previous.z+(current.z-previous.z)*t];
}

function difference(a,b,time){
  const currentA=at(a.previousPosition,a,time);
  const currentB=at(b.previousPosition,b,time);
  return currentA.map((value,axis)=>value-currentB[axis]);
}

function dronesOverlap(a,b){
  if(Math.abs(a.y-b.y)<verticalRadius&&Math.hypot(a.x-b.x,a.z-b.z)<horizontalRadius)return true;
  if(!a.previousPosition||!b.previousPosition)return false;
  const start=Math.max(a.previousPosition.seen,b.previousPosition.seen);
  const end=Math.min(a.seen,b.seen);
  if(start>=end||a.seen-end>sampleWindow||b.seen-end>sampleWindow)return false;

  const [x,y,z]=difference(a,b,start);
  const [endX,endY,endZ]=difference(a,b,end);
  const dy=endY-y;
  // Only test horizontal distance while the drones are close enough vertically.
  let entry=0,exit=1;
  if(dy===0){
    if(Math.abs(y)>=verticalRadius)return false;
  }else{
    const lower=(-verticalRadius-y)/dy;
    const upper=(verticalRadius-y)/dy;
    entry=Math.max(0,Math.min(lower,upper));
    exit=Math.min(1,Math.max(lower,upper));
    if(entry>=exit)return false;
  }
  const dx=endX-x,dz=endZ-z;
  const lengthSquared=dx*dx+dz*dz;
  const closest=lengthSquared===0?entry:Math.max(entry,Math.min(exit,-(x*dx+z*dz)/lengthSquared));
  return Math.hypot(x+dx*closest,z+dz*closest)<horizontalRadius;
}

module.exports={previousPosition,dronesOverlap};
