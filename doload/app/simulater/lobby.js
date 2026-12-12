import * as THREE from 'three';
import {entranceWalls} from './city-collision.js?v=lobby';

export const lobbyBounds={x:0,z:0,width:21,depth:18,height:8};

export function createLobby(box){
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xb6d8e7);
  scene.add(new THREE.HemisphereLight(0xe9f8ff,0x9b806b,2.5));
  const sun=new THREE.DirectionalLight(0xfff5df,2.1);
  sun.position.set(11,16,-7);
  scene.add(sun);

  const {width,depth,height}=lobbyBounds;
  const obstacles=entranceWalls(lobbyBounds);
  const object=(w,h,d,color,x,y,z)=>box(w,h,d,color,x,y,z,scene);
  const solid=(w,h,d,color,x,z)=>{
    object(w,h,d,color,x,h/2,z);
    obstacles.push({x,z,width:w/2,depth:d/2,height:h});
  };
  object(width*2,.24,depth*2,0xcfad89,0,-.12,0);
  object(width*2,.32,depth*2,0xf4eee5,0,height,0);
  for(let x=-20;x<=20;x+=2){
    object(.035,.005,35.6,0x95745a,x,.003,0);
  }
  for(const wall of obstacles){
    const bottom=wall.minY??0;
    if(wall.z<0)continue;
    object(wall.width*2,wall.height-bottom,wall.depth*2,
      wall.x<0?0xa59b8b:0xd6cdbd,wall.x,(wall.height+bottom)/2,wall.z);
  }

  // Tall windows, thin frames, and a city skyline beyond the glass.
  const glazing=object(41.6,7.6,.17,0xaee1ef,0,4,-17.8);
  glazing.material.transparent=true;
  glazing.material.opacity=.24;
  glazing.material.depthWrite=false;
  for(let x=-20;x<=20;x+=4)object(.14,8,.25,0x48545a,x,4,-17.65);
  for(const y of [.18,3.95,7.82])object(42,.1,.26,0x48545a,0,y,-17.65);
  for(let index=0;index<15;index++){
    const tower=6+(index*7)%15;
    object(4,tower,5,[0x819da9,0xadc3c9,0x91a7ac][index%3],index*5.7-40,tower/2-5,-34-(index%2)*8);
  }
  for(const x of [-13,0,13]){
    object(8,.14,.55,0xfff4d8,x,7.68,-3);
    object(8,.14,.55,0xfff4d8,x,7.68,9);
  }
  object(10,.025,8,0xb4a18b,-11,.02,-8);
  object(9,.025,8,0x7e938e,12,.02,-7);
  for(const side of [-1,1]){
    const x=side*12;
    solid(7,1.35,2.2,side<0?0xb8b0a5:0x8c9f97,x,-11);
    object(7,1.05,.4,side<0?0xd8cec2:0x9dad9f,x,1.18,-11.9);
    obstacles.push({x,z:-11.9,width:3.5,depth:.2,height:1.71});
    for(const seat of [-2,0,2]){
      object(1.8,.2,1.75,0xe1d7c8,x+seat,1.43,-10.95);
    }
    solid(4,.8,2.2,0x775d49,x,-6.8);
    solid(1.1,1.25,1.1,0x74685b,x+side*5,-10);
    const plant=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),new THREE.MeshStandardMaterial({color:0x416341}));
    plant.position.set(x+side*5,2,-10);
    plant.scale.set(.8,1.1,.75);
    scene.add(plant);
    obstacles.push({x:plant.position.x,z:-10,radius:.8,height:3.1});
  }
  solid(7,1.35,2.3,0x877463,-12,8);
  object(7.25,.16,2.55,0xdad3c8,-12,1.43,8);
  for(let index=0;index<3;index++){
    solid(2,.9,2,0x9a7d60,12+(index-1)*3.5,8);
    solid(1.1,.8,1.05,0xb6a08a,12+(index-1)*3.5,10.5);
  }
  for(const x of [-2.45,2.45])object(.16,3.8,.2,0x53e0e7,x,1.9,17.55);
  object(5,.16,.2,0x53e0e7,0,3.86,17.55);
  return {scene,obstacles};
}
