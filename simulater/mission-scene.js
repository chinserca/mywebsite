import * as THREE from 'three';
import {advanceMission, missionPads, missionPadRadius, movePilot, pilotDestination, rescueHoldSeconds, signalHoldSeconds, sprintSeconds} from './mission-map.js?v=ai-orders';

const completionMessages={
  survey:'City survey complete.',
  sprint:'Skyline sprint complete.',
  relay:'Signal relayed at both stations.',
  rescue:'Rescue landing complete. The crew is safe.'
};
const headings=['N','NE','E','SE','S','SW','W','NW'];

export function createMissionScene({scene, mesh, box, camera, canvas, createModel, obstacles, blocksMotion, cargoSurface, onStatus}){
  const group=new THREE.Group();
  scene.add(group);
  const cargo=[];
  const fallingCargo=new Map();
  const bots=[];
  let botOrders={},pilotPositions=new Map(),playerId,botMap;
  const ray=new THREE.Raycaster();
  const pointer=new THREE.Vector2();
  let carried=null;
  let objective=null;
  const objectiveMarker=mesh(new THREE.TorusGeometry(3.1,.14,10,36),0xffe083,0,0,0,group);
  objectiveMarker.castShadow=false;
  objectiveMarker.material.emissive.setHex(0x916319);
  objectiveMarker.visible=false;
  const markerLabel=document.createElement('span');
  markerLabel.className='peer-label';
  markerLabel.hidden=true;
  document.body.append(markerLabel);
  const projected=new THREE.Vector3();
  const status=document.getElementById('objectiveStatus');
  let cargoReadoutTime=0;

  function showStatus(message){
    if(status.textContent!==message)status.textContent=message;
  }

  function begin(kind, position, topSpeed){
    const byDistance=[...missionPads].sort(([ax,az],[bx,bz])=>
      Math.hypot(ax-position.x,az-position.z)-Math.hypot(bx-position.x,bz-position.z));
    if(kind==='cargo'){
      cargoReadoutTime=Infinity;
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
    if(isCargo){
      markerLabel.hidden=true;
      cargoReadoutTime+=dt;
      if(cargoReadoutTime<.15)return;
      cargoReadoutTime=0;
      const distance=Math.round(Math.hypot(position.x-x,position.z-z));
      const bearing=headings[(Math.round(Math.atan2(x-position.x,position.z-z)/(Math.PI/4))+8)%8];
      showStatus(collecting?`Pick up marked cargo · ${distance} m ${bearing} · Use Cargo within 14 m`
        :`Land and drop cargo · ${distance} m ${bearing} · Use Cargo after landing`);
      return;
    }
    const step=objective.index+1;
    const labels={
      survey:`Survey ${step}/3`,
      sprint:`Sprint gate ${step}/4`,
      relay:`Relay station ${step}/2`,
      rescue:'Rescue landing pad'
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
      rescue:`Land and hold ${objective.hold.toFixed(1)}/${rescueHoldSeconds} s`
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
    if(cargoBlocked(carried,position))carried.position.copy(carried.userData.home);
    else if(carried.position.y>.7)fallingCargo.set(carried,0);
    if(objective?.kind==='cargo'&&objective.source===carried){
      const [x,z]=objective.target;
      if(position.y<=.7&&Math.hypot(position.x-x,position.z-z)<=5){
        fallingCargo.delete(carried);
        carried.position.set(x+3,.7,z);
        finish('Cargo delivery complete.');
      }
    }
    carried=null;
  }
  function cargoInReach(position){
    return cargo.filter(crate=>position.distanceToSquared(crate.position)<=14*14)
      .sort((a,b)=>position.distanceToSquared(a.position)-position.distanceToSquared(b.position))
      .find(crate=>!cargoBlocked(crate,position));
  }
  function cargoBlocked(crate,position){
    return blocksMotion(obstacles,position.x,position.z,crate.position.x,crate.position.y,crate.position.z);
  }
  function pickup(event,position,yaw){
    if(carried){drop(position,yaw);onStatus('Cargo released.');return;}
    let crate;
    if(event){
      const rect=canvas.getBoundingClientRect();
      pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);
      crate=ray.intersectObjects(cargo,false)[0]?.object;
    }else crate=cargoInReach(position);
    if(!crate||position.distanceToSquared(crate.position)>14*14){
      onStatus('Move within 14 m of a cargo crate.');
      return;
    }
    if(cargoBlocked(crate,position)){onStatus('An obstacle is blocking the cargo.');return;}
    carried=crate;
    fallingCargo.delete(crate);
    onStatus('Cargo attached. Use Cargo again or right-click to release.');
  }
  function setBots(count, config){
    while(bots.length<count){
      const drone=createModel(config,true);
      drone.userData.followName='Beacon '+(bots.length+1);
      const rotors=[];
      drone.traverse(part=>{if(part.userData.propeller)rotors.push(part);});
      const [x,z]=missionPads[bots.length];
      drone.position.set(x,10,z);
      const label=document.createElement('span');
      label.className='peer-label';
      label.hidden=true;
      document.body.append(label);
      bots.push({drone,rotors,label});
    }
    while(bots.length>count){
      const {drone,label}=bots.pop();
      label.remove();
      scene.remove(drone);
      drone.traverse(part=>{if(part.isMesh){part.geometry.dispose();part.material.dispose();}});
    }
  }
  function syncBots(count,config,orders,players,id,map){
    if(botMap!==map)setBots(0,config);
    botMap=map;
    botOrders=orders??{};
    pilotPositions=new Map(players.map(player=>[player.id,player]));
    playerId=id;
    setBots(count,config);
  }
  function update(now,dt,position,yaw,flight){
    for(const [index,{drone,rotors,label}] of bots.entries()){
      const order=botOrders[index+1];
      const leader=order?.pilotId===playerId
        ? {x:position.x,y:position.y,z:position.z,yaw}
        : pilotPositions.get(order?.pilotId);
      const target=pilotDestination(index,order,leader,performance.timeOrigin+now);
      if(target){
        const next=movePilot(drone.position,target,obstacles,dt);
        const dx=next.x-drone.position.x,dz=next.z-drone.position.z;
        if(Math.hypot(dx,dz)>.01){
          const turn=Math.atan2(-dx,-dz)-drone.rotation.y;
          drone.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*6);
        }
        drone.position.set(next.x,next.y,next.z);
      }
      const grounded=drone.position.y<.5;
      for(const rotor of rotors)rotor.rotation.y+=grounded?0:42*dt;
      const activity={follow:leader?'Following':'Patrolling',hold:'Holding',scout:'Scouting',land:grounded?'Landed':'Landing'};
      const name=`Beacon ${index+1} · ${activity[order?.kind]??'Patrolling'}`;
      if(label.textContent!==name)label.textContent=name;
      projected.copy(drone.position).addScaledVector(THREE.Object3D.DEFAULT_UP,1.3).project(camera);
      label.hidden=drone.position.distanceTo(camera.position)>95||projected.z<-1||projected.z>1||Math.abs(projected.x)>1||Math.abs(projected.y)>1;
      if(!label.hidden){
        label.style.left=(projected.x+1)*50+'%';
        label.style.top=(1-projected.y)*50+'%';
      }
    }
    if(carried)carried.position.copy(offset.set(0,-1.2,0).applyAxisAngle(THREE.Object3D.DEFAULT_UP,yaw).add(position)).y=Math.max(.7,position.y-1.2);
    for(const [crate,speed] of fallingCargo){
      const {x,y,z}=crate.position;
      const nextSpeed=speed+18*dt;
      const nextY=y-nextSpeed*dt;
      const floor=cargoSurface(x,z,y);
      crate.position.y=Math.max(floor,nextY);
      if(nextY<=floor)fallingCargo.delete(crate);
      else fallingCargo.set(crate,nextSpeed);
    }
    updateObjective(position,dt,flight);
  }
  function pilotPose(number){
    const drone=bots[number-1]?.drone;
    if(drone)return {x:drone.position.x,y:drone.position.y,z:drone.position.z,yaw:drone.rotation.y};
  }
  function hideMarkers(){
    markerLabel.hidden=true;
    for(const {label} of bots)label.hidden=true;
  }
  return {pickup,drop,setBots,syncBots,update,begin,cancel,pilotPose,hideMarkers};
}
