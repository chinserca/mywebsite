import * as THREE from 'three';
import {advanceMission, missionPads, missionPadRadius, rescueHoldSeconds, signalHoldSeconds, sprintSeconds} from './mission-map.js?v=city-missions';

const completionMessages={
  survey:'City survey complete.',
  sprint:'Skyline sprint complete.',
  relay:'Signal relayed at both stations.',
  rescue:'Rescue landing complete. The crew is safe.'
};
const headings=['N','NE','E','SE','S','SW','W','NW'];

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
  const status=document.getElementById('objectiveStatus');

  function showStatus(message){
    if(status.textContent!==message)status.textContent=message;
  }

  function begin(kind, position, topSpeed){
    const byDistance=[...missionPads].sort(([ax,az],[bx,bz])=>
      Math.hypot(ax-position.x,az-position.z)-Math.hypot(bx-position.x,bz-position.z));
    if(kind==='cargo'){
      const source=cargo.reduce((nearest,crate)=>!nearest||crate.position.distanceTo(position)<nearest.position.distanceTo(position)?crate:nearest,null);
      objective={kind,source,target:byDistance[1]};
      return;
    }
    const routes={
      survey:byDistance.slice(0,3).map(([x,z])=>[x,13,z]),
      sprint:byDistance.slice(0,4).map(([x,z],index)=>[x,[12,22,16,30][index],z]),
      relay:byDistance.slice(0,2).map(([x,z],index)=>[x,16+index*9,z]),
      rescue:[[byDistance[1][0],.2,byDistance[1][1]]]
    };
    const checkpoints=routes[kind];
    const distance=kind==='sprint'?checkpoints.slice(1).reduce((total,[x,y,z],index)=>{
      const [px,py,pz]=checkpoints[index];
      return total+Math.hypot(x-px,y-py,z-pz);
    },0):0;
    const remaining=Math.max(sprintSeconds,Math.ceil(distance/topSpeed*1.45+10));
    objective={kind,checkpoints,index:0,hold:0,remaining};
  }

  function updateObjective(position,dt,flight){
    if(!objective)return;
    if(!flight.flyable)return;
    const {kind}=objective;
    const isCargo=kind==='cargo';
    const result=isCargo?null:advanceMission(objective,{x:position.x,y:position.y,z:position.z,...flight},dt);
    if(result==='complete'){finish(completionMessages[kind]);return;}
    if(result==='expired'){finish('Time expired. Start the sprint again to retry.');return;}

    const collecting=isCargo&&carried!==objective.source;
    const [x,y,z]=!isCargo?objective.checkpoints[objective.index]:collecting
      ? [objective.source.position.x,objective.source.position.y+2,objective.source.position.z]
      : [objective.target[0],.2,objective.target[1]];
    const horizontal=isCargo||kind==='rescue';
    objectiveMarker.position.set(x,y,z);
    objectiveMarker.rotation.x=horizontal?-Math.PI/2:0;
    objectiveMarker.visible=true;
    const step=objective.index+1;
    const labels={
      survey:`Survey ${step}/3`,
      sprint:`Sprint gate ${step}/4`,
      relay:`Relay station ${step}/2`,
      rescue:'Rescue landing pad',
      cargo:collecting?'Pick up marked cargo':'Land and drop cargo'
    };
    markerLabel.textContent=labels[kind];
    projected.copy(objectiveMarker.position).project(camera);
    markerLabel.hidden=projected.z<-1||projected.z>1||Math.abs(projected.x)>1||Math.abs(projected.y)>1;
    markerLabel.style.left=(projected.x+1)*50+'%';
    markerLabel.style.top=(1-projected.y)*50+'%';
    const angle=Math.atan2(x-position.x,position.z-z);
    const distance=Math.round(Math.hypot(position.x-x,position.z-z));
    const bearing=distance?' '+headings[(Math.round(angle/(Math.PI/4))+8)%8]:'';
    const details={
      survey:`${y} m altitude`,
      sprint:`${y} m altitude · ${objective.index?`${Math.ceil(objective.remaining)} s left`:'timer starts at gate 1'}`,
      relay:`${y} m altitude · Hover ${objective.hold.toFixed(1)}/${signalHoldSeconds} s`,
      rescue:`Land and hold ${objective.hold.toFixed(1)}/${rescueHoldSeconds} s`,
      cargo:collecting?'Right-click within 14 m':'Right-click to drop after landing'
    };
    showStatus(`${labels[kind]} · ${distance} m${bearing} · ${details[kind]}`);
  }

  function finish(message){
    objective=null;
    objectiveMarker.visible=false;
    markerLabel.hidden=true;
    showStatus(message);
  }

  function cancel(){
    if(objective)finish('Mission ended. Choose a mission to start again.');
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
  function update(now,dt,position,yaw,flight){
    for(const [index,{drone,rotors}] of bots.entries()){
      const [x,z]=missionPads[index];
      const angle=now*.00035+index;
      drone.position.set(x+Math.cos(angle)*4,10+Math.sin(angle*2)*1.4,z+Math.sin(angle)*4);
      drone.rotation.y=-angle;
      for(const rotor of rotors)rotor.rotation.y+=42*dt;
    }
    if(carried)carried.position.copy(offset.set(0,-1.2,0).applyAxisAngle(THREE.Object3D.DEFAULT_UP,yaw).add(position)).y=Math.max(.7,position.y-1.2);
    updateObjective(position,dt,flight);
  }
  return {pickup,drop,setBots,update,begin,cancel};
}
