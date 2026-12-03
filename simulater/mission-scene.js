import * as THREE from 'three';
import {missionPads, missionPadRadius} from './mission-map.js';

export function createMissionScene({scene, mesh, box, camera, canvas, createModel, obstacles, blocksMotion, onStatus}){
  const group=new THREE.Group();
  scene.add(group);
  const cargo=[];
  const bots=[];
  const ray=new THREE.Raycaster();
  const pointer=new THREE.Vector2();
  let carried=null;
  let objective=null;
  const objectiveMarker=mesh(new THREE.TorusGeometry(3.1,.14,10,36),0xffe083,0,0,0,group);
  objectiveMarker.material.emissive.setHex(0x916319);
  objectiveMarker.visible=false;
  const markerLabel=document.createElement('span');
  markerLabel.className='peer-label';
  markerLabel.hidden=true;
  document.body.append(markerLabel);
  const projected=new THREE.Vector3();

  function begin(kind, position){
    const byDistance=[...missionPads].sort(([ax,az],[bx,bz])=>
      Math.hypot(ax-position.x,az-position.z)-Math.hypot(bx-position.x,bz-position.z));
    if(kind==='survey'){
      objective={kind,checkpoints:byDistance.slice(0,3),index:0};
    }else{
      const source=cargo.reduce((nearest,crate)=>!nearest||crate.position.distanceTo(position)<nearest.position.distanceTo(position)?crate:nearest,null);
      objective={kind,source,target:byDistance[1]};
    }
  }

  function updateObjective(position){
    if(!objective)return;
    const survey=objective.kind==='survey';
    const collecting=!survey&&carried!==objective.source;
    const [x,z]=survey?objective.checkpoints[objective.index]:collecting?[objective.source.position.x,objective.source.position.z]:objective.target;
    const y=survey?13:collecting?objective.source.position.y+2:.2;
    objectiveMarker.position.set(x,y,z);
    objectiveMarker.rotation.x=survey?0:-Math.PI/2;
    objectiveMarker.visible=true;
    markerLabel.textContent=survey?'Survey '+(objective.index+1)+'/3':collecting?'Pick up marked cargo':'Land and drop cargo';
    projected.copy(objectiveMarker.position).project(camera);
    markerLabel.hidden=projected.z<-1||projected.z>1||Math.abs(projected.x)>1||Math.abs(projected.y)>1;
    markerLabel.style.left=(projected.x+1)*50+'%';
    markerLabel.style.top=(1-projected.y)*50+'%';
    if(survey&&Math.hypot(position.x-x,position.y-y,position.z-z)<4.2){
      objective.index++;
      if(objective.index===objective.checkpoints.length)finish('City survey complete.');
    }
    const status=document.getElementById('objectiveStatus');
    if(objective)status.textContent=markerLabel.textContent+' · '+Math.round(Math.hypot(position.x-x,position.z-z))+' m away';
  }

  function finish(message){
    objective=null;
    objectiveMarker.visible=false;
    markerLabel.hidden=true;
    document.getElementById('objectiveStatus').textContent=message;
  }
  const offset=new THREE.Vector3();
  for(const [index,[x,z]] of missionPads.entries()){
    mesh(new THREE.CircleGeometry(missionPadRadius,48),0x23486a,x,.13,z,group).rotation.x=-Math.PI/2;
    const ring=mesh(new THREE.RingGeometry(4.65,5,48),0x50dbff,x,.145,z,group);
    ring.rotation.x=-Math.PI/2;
    ring.material.emissive.setHex(0x166888);
    const crate=box(1.25,1.25,1.25,0xe5a557,x+7,.7,z,group);
    crate.userData.home=crate.position.clone();
    crate.userData.pad=index;
    cargo.push(crate);
  }
  function drop(position, yaw){
    if(!carried)return;
    offset.set(0,0,-2).applyAxisAngle(THREE.Object3D.DEFAULT_UP,yaw).add(position);
    carried.position.set(offset.x,Math.max(.7,position.y-1.2),offset.z);
    if(blocksMotion(obstacles,position.x,position.z,offset.x,carried.position.y,offset.z)){
      carried.position.copy(carried.userData.home);
    }
    if(objective?.kind==='cargo'&&objective.source===carried){
      const [x,z]=objective.target;
      if(position.y<=.7&&Math.hypot(position.x-x,position.z-z)<=5){
        carried.position.set(x+3,.7,z);
        finish('Cargo delivery complete.');
      }
    }
    carried=null;
  }
  function pickup(event, position, yaw){
    if(carried){drop(position,yaw);onStatus('Cargo released.');return;}
    const rect=canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camera);
    const crate=ray.intersectObjects(cargo,false)[0]?.object;
    if(!crate||position.distanceTo(crate.position)>14){onStatus('Move within 14 m and right-click a cargo crate.');return;}
    if(blocksMotion(obstacles,position.x,position.z,crate.position.x,crate.position.y,crate.position.z)){
      onStatus('An obstacle is blocking the cargo.');return;
    }
    carried=crate;
    onStatus('Cargo attached. Right-click again to release.');
  }
  function setBots(count, config){
    while(bots.length<count){
      const drone=createModel(config,true);
      const rotors=[];
      drone.traverse(part=>{if(part.userData.propeller)rotors.push(part);});
      bots.push({drone,rotors});
    }
    while(bots.length>count){
      const {drone}=bots.pop();
      scene.remove(drone);
      drone.traverse(part=>{if(part.isMesh){part.geometry.dispose();part.material.dispose();}});
    }
  }
  function update(now,dt,position,yaw){
    for(const [index,{drone,rotors}] of bots.entries()){
      const [x,z]=missionPads[index];
      const angle=now*.00035+index;
      drone.position.set(x+Math.cos(angle)*4,10+Math.sin(angle*2)*1.4,z+Math.sin(angle)*4);
      drone.rotation.y=-angle;
      for(const rotor of rotors)rotor.rotation.y+=42*dt;
    }
    if(carried)carried.position.copy(offset.set(0,-1.2,0).applyAxisAngle(THREE.Object3D.DEFAULT_UP,yaw).add(position)).y=Math.max(.7,position.y-1.2);
    updateObjective(position);
  }
  return {pickup,drop,setBots,update,begin};
}
