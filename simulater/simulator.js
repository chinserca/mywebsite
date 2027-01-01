import {createFlightMap} from './flight-map.js?v=expanded';
import * as THREE from 'three';
import {startPcBuild} from './pc-build.js?v=pc-upgrades';
import {createCityTraffic} from './city-traffic.js';
import {setupChat} from './chat.js?v=commands';
import {missionLimit,missionPads,landingCircle,movePilot} from './mission-map.js?v=ai-orders';
import {createMissionScene} from './mission-scene.js?v=cargo-fall';
import {blocksMotion, cameraClearance, crossesDoor, entranceWalls, obstacleTop} from './city-collision.js?v=camera-clearance';
import {createLobby,lobbyBounds} from './lobby.js';
import {routeFollow} from './follow-route.js';
import {destinationAltitude,guideDestinationFlight,planDestinationFlight} from './destination-flight.js';
import {hasTreeClearance} from './tree-placement.js';
import {setupWorkshop} from './workshop.js?v=drag-source';
import {setupSound} from './sound.js?v=spoken-alerts';
import {buildDrone} from './drone-model.js?v=city-refresh';
import {animatePlane,buildPlane,flyPlane,followPlaneSurface,groundPlane,newPlaneFlight,rcCeiling,rcClearance,rcPlanes,runway} from './rc-flight.js?v=roof-contact';
import {applyWeatherCommand,createFlightWeather} from './flight-weather.js';
import {createFlightAlertMonitor,flightAlert} from './flight-alerts.js';
import {createRcLights} from './rc-lights.js';
import {createRcPayloads} from './rc-payloads.js';
import {createFlightSky,lawnTexture} from './flight-scenery.js?v=weather';
import {createControllerReader,noController} from './gamepad.js?v=plane-controls';
import {createDjiInput} from './dji-controller.js?v=mini';
import {createMiniInput} from './dji-mini-input.js?v=rc-n1c';
import {setupController} from './controller-setup.js?v=plane-controls';
import {addCityDetails,cityWindowTexture} from './city-details.js';
import {backyard,createBackyard,inBackyard,inBackyardScenery} from './backyard.js?v=woods';
import {isNewerSnapshot,receiveSnapshot,sampleMotion} from './peer-motion.js?v=rc-flight';

if(new URLSearchParams(location.search).get('mode')==='pc'){
  startPcBuild();
}else{
  startFlight();
}
document.documentElement.dataset.simulatorReady='true';
document.dispatchEvent(new Event('simulator-ready'));

function startFlight(){
const el = id => document.getElementById(id);
const missionMode=new URLSearchParams(location.search).get('mode')==='mission';
const sound=setupSound(el('sound'));
const updateFlightAlert=createFlightAlertMonitor(text=>{
  const banner=el('flightAlert');
  banner.textContent=text;
  banner.hidden=!text;
},type=>sound.alert(type),()=>sound.stopAlert());
const vehicleSlots = [
  {name:'Tesla Roadster', kind:'car', paint:0xef4b46, health:160, thrusters:true, speed:35, response:3, description:'Electric sports car · fast on the road'},
  {name:'DJI Avata 2', kind:'drone', batterySeconds:240, paint:0x39485e, health:120, fpv:true, bladeGuards:true, speed:26, climb:13, response:4.5, description:'FPV drone · quick and agile'},
  {name:'DJI Mini 4K', kind:'drone', batterySeconds:360, paint:0xc5cad2, health:75, speed:16, climb:8, response:5.5, description:'Camera drone · gentle handling'},
  {name:'DJI Air 3', kind:'drone', batterySeconds:480, paint:0x88978d, health:95, speed:21, climb:10, response:4, description:'Camera drone · balanced flight'},
  {name:'Rally Buggy', kind:'car', paint:0xffb53a, health:140, speed:24, response:5, description:'Practice car · tight turns'},
  {name:'DJI Mavic 3 Pro', kind:'drone', batterySeconds:420, paint:0x566170, health:110, speed:22, climb:9, response:3.5, description:'Camera drone · steady handling'},
  {name:'DJI Neo', kind:'drone', batterySeconds:210, paint:0xd6dee5, health:65, bladeGuards:true, speed:14, climb:7, response:6, description:'Compact drone · guarded propellers'},
  {name:'FPV Racer', fpv:true, kind:'drone', batterySeconds:210, paint:0xee613f, health:90, speed:34, climb:16, response:5, description:'Racing drone · high speed'},
  null, // Retired network ID 8.
  {name:'Micro Whoop', fpv:true, kind:'drone', batterySeconds:180, paint:0x8f70d8, health:55, bladeGuards:true, speed:12, climb:9, response:8, description:'Compact FPV drone · quick turns and blade guards'},
  {name:'Sky Courier', kind:'drone', batterySeconds:420, paint:0x42a7a3, health:130, speed:24, climb:12, response:4, description:'Cargo drone · balanced speed and durability'},
  {name:'Cinewhoop', kind:'drone', batterySeconds:240, fpv:true, bladeGuards:true, paint:0x295d89, health:105, speed:19, climb:10, response:5, description:'Guarded FPV drone · smooth handling'},
  {name:'Horizon Explorer', kind:'drone', batterySeconds:480, paint:0xe3e0cf, health:100, speed:20, climb:9, response:4, description:'Camera drone · stabilized view'},
  null // Retired network ID 13.
];
const missionDrones=[
  {id:8,name:'Sapphire',kind:'drone',modelName:'Sapphire',paint:0x2366d5,health:500,batterySeconds:540,bladeGuards:true,speed:22,climb:11,response:5,cargo:true,avoidance:true,description:'Cargo grapple · obstacle avoidance'},
  {id:13,name:'Kestrel',kind:'drone',modelName:'Kestrel',paint:0x933b47,health:160,batterySeconds:300,fpv:true,speed:33,climb:16,response:6,description:'Fast FPV interceptor'},
  {id:14,name:'Beacon',kind:'drone',modelName:'Beacon',paint:0xe6a849,health:225,batterySeconds:720,windStabilizer:true,speed:18,climb:9,response:4,description:'Long endurance · wind stabilization'}
];
for(const config of missionMode?missionDrones:rcPlanes)vehicleSlots[config.id]=config;
const vehicles=missionMode?missionDrones:vehicleSlots.filter(Boolean);
if(!missionMode)el('pickerGuide').textContent='Drones start in the backyard. Start a course to fly the city checkpoints.';
const pilotId=crypto.randomUUID();
const chat=setupChat(pilotId,()=>keys.clear(),runFlightCommand);
let mission,spawnPad,mapNumber,myTeam=null;
let missionPlayers=[];
const missionActions=[];
function queueMissionAction(action){
  missionActions.push({...action,id:crypto.randomUUID()});
}
let botCount=0,missionOnline=false,avoidanceOn=true,teamMenuSignature='';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9d7f1);
scene.fog = new THREE.FogExp2(0xb8c8cf,.0019);
const updateSky=createFlightSky(scene);
const updateRcLights=createRcLights(scene);
let environment={time:'Day',weather:'Clear'};
const updateWeather=createFlightWeather(scene,matchMedia('(prefers-reduced-motion: reduce)').matches,()=>sound.thunder());
const daytimeFog=new THREE.Color(0xb8c8cf);
const rainFog=new THREE.Color(0x73828f);
const nightFog=new THREE.Color(0x28354c);
const camera = new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.08,650);
const previewCamera=new THREE.PerspectiveCamera(53,1,.1,580);
const previewOffset=new THREE.Vector3(25,30,35);
let currentWeather={night:0,wet:0,storm:0,flash:0};
let renderer;
try {
  renderer = new THREE.WebGLRenderer({antialias:true});
} catch {
  el('error').textContent = 'This simulator needs a browser with WebGL enabled.';
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;
el('world').append(renderer.domElement);
const ambient=new THREE.HemisphereLight(0xd8e6f4,0x93908b,2.1);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffebd2,2.7);
sun.position.set(38,65,28);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-52,right:52,top:52,bottom:-52,far:180});
sun.shadow.normalBias=.045;
scene.add(sun.target);
const sunOffset=sun.position.clone();
const eveningSunOffset=new THREE.Vector3(36,39,-51);
let yardLighting=0;
scene.add(sun);
const material = color => new THREE.MeshStandardMaterial({color,roughness:.72});
function mesh(geometry,color,x,y,z,parent=scene) {
  const object = new THREE.Mesh(geometry,material(color));
  object.position.set(x,y,z);
  object.castShadow=true;
  object.receiveShadow=true;
  parent.add(object);
  return object;
}
function box(w,h,d,color,x,y,z,parent) {
  return mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,parent);
}
const cityLimit=missionMode?missionLimit:460;
const roadLength=cityLimit*2;
const ground=box(roadLength+140,.4,roadLength+140,0x687179,0,-.25,0);
ground.castShadow=false;
const obstacles=[];
const roofs=[];
const entrances=[];
const streetscapeBlocks=[];
const avenueRadius=missionMode?10:8;
const avenueXs=Array.from({length:avenueRadius*2+1},(_,index)=>(index-avenueRadius)*54);
const streetRadius=missionMode?9:7;
const streetZs=Array.from({length:streetRadius*2+1},(_,index)=>(index-streetRadius)*63-2);

const asphalt=material(0x343c46);
const concrete=material(0xaeb4b8);
function surfaceTexture(base,spread){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ink=canvas.getContext('2d');
  const pixels=ink.createImageData(128,128);
  for(let i=0;i<pixels.data.length;i+=4){
    const value=base+((i*31+(i%127)*73)%spread)-spread/2;
    pixels.data.set([value,value,value,255],i);
  }
  ink.putImageData(pixels,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(4,80);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  return texture;
}
asphalt.map=surfaceTexture(175,40);
concrete.map=surfaceTexture(235,16);
concrete.map.repeat.set(12,12);
const lineMaterial=material(0xf2e7c4);
const laneMarks=[];
for(const x of avenueXs){
  const avenue=new THREE.Mesh(new THREE.BoxGeometry(11,.045,roadLength),asphalt);
  avenue.position.set(x,.015,0);
  avenue.receiveShadow=true;
  scene.add(avenue);
  for(let z=-cityLimit+8;z<=cityLimit-8;z+=8){
    if(streetZs.some(street=>Math.abs(street-z)<7))continue;
    laneMarks.push([x,z,false]);
  }
}
for(const z of streetZs){
  const street=new THREE.Mesh(new THREE.BoxGeometry(roadLength,.045,11),asphalt);
  street.position.set(0,.017,z);
  street.receiveShadow=true;
  scene.add(street);
  for(let x=-cityLimit+8;x<=cityLimit-8;x+=8){
    if(avenueXs.some(avenue=>Math.abs(avenue-x)<7))continue;
    laneMarks.push([x,z,true]);
  }
}
const marks=new THREE.InstancedMesh(new THREE.BoxGeometry(.15,.012,3.1),lineMaterial,laneMarks.length);
const markerTransform=new THREE.Object3D();
laneMarks.forEach(([x,z,horizontal],i)=>{
  markerTransform.position.set(x,.045,z);
  markerTransform.rotation.y=horizontal?Math.PI/2:0;
  markerTransform.updateMatrix();
  marks.setMatrixAt(i,markerTransform.matrix);
});
scene.add(marks);

const facades=[0,1,2,3].map(cityWindowTexture);
const roofMaterial=material(0x656c72);
const parks=[{x:27,z:29.5},{x:-81,z:92.5},{x:81,z:-96.5}];
const lawn=material(0xffffff);
lawn.map=lawnTexture();
lawn.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
const shoppingBlocks=[{x:27,z:-33.5},{x:-81,z:-33.5}];
function storefront(x,z,name,color){
  const width=11, depth=10, height=5;
  box(width,height,depth,0xd3c3aa,x,height/2,z);
  box(width+.4,.25,depth+.4,0x4a545a,x,height,z);
  const frontage=z+depth/2+.06;
  box(8.8,2.5,.12,0x355467,x,1.55,frontage);
  box(.9,2.4,.15,0x647984,x,.08+1.2,frontage+.04);
  box(width,.12,1.5,color,x,3.0,frontage+.7).rotation.x=-.14;
  const sign=document.createElement('canvas');
  sign.width=256;
  sign.height=48;
  const ink=sign.getContext('2d');
  ink.fillStyle='#20313b';
  ink.fillRect(0,0,256,48);
  ink.fillStyle='#fff4d3';
  ink.font='bold 27px sans-serif';
  ink.textAlign='center';
  ink.textBaseline='middle';
  ink.fillText(name,128,24,245);
  const texture=new THREE.CanvasTexture(sign);
  texture.colorSpace=THREE.SRGBColorSpace;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(8,1.5),new THREE.MeshBasicMaterial({map:texture}));
  plaque.position.set(x,4.05,frontage+.04);
  scene.add(plaque);
  const bounds={x,z,width:width/2,depth:depth/2,height:height+.13};
  obstacles.push(bounds);
  roofs.push(bounds);
}

for(let column=0;column<avenueXs.length-1;column++){
  for(let row=0;row<streetZs.length-1;row++){
    const x=(avenueXs[column]+avenueXs[column+1])/2;
    const z=(streetZs[row]+streetZs[row+1])/2;
    if(!missionMode&&(inBackyardScenery(x,z)||Math.abs(x-runway.x)<29&&Math.abs(z-runway.z)<105))continue;
    streetscapeBlocks.push({x,z});
    const block=new THREE.Mesh(new THREE.BoxGeometry(42,.12,51),concrete);
    block.position.set(x,.02,z);
    block.receiveShadow=true;
    scene.add(block);
    const plaza=x===-27&&z===29.5;
    if(missionMode&&missionPads.some(([px,pz])=>Math.abs(px-x)<23&&Math.abs(pz-z)<26))continue;
    const flightCorridor=z===-33.5&&Math.abs(x)<35;
    if(shoppingBlocks.some(block=>block.x===x&&block.z===z)){
      storefront(x-12,z+8,x>0?'Corner Grocery':'Bike Shop',0x772a34);
      storefront(x+12,z+8,x>0?'Park Cafe':'Bookshop',0x226755);
      continue;
    }
    if(plaza||flightCorridor||parks.some(park=>park.x===x&&park.z===z))continue;
    const center=1-Math.min(1,Math.hypot(x,z)/cityLimit);
    for(const offset of [-12,12]){
      const tower=(column*7+row*3+(offset>0?1:0))%9===0;
      const style=(column*3+row+(offset>0?1:0))%facades.length;
      const district=Math.min(1,Math.hypot(x*.8,z+35)/390);
      const height=style===3&&!tower?5+(row+column)%4
        :6+Math.round((1-district)*(tower?45:23))+(column*13+row*7+offset+12)%12;
      const width=16+(column+row)%4;
      const depth=19+(column*3+row)%7;
      const side=material(0xffffff);
      side.map=facades[style].clone();
      side.map.repeat.set(Math.max(.75,width/17),Math.max(.18,height/24));
      side.roughness=style===2?.23:.67;
      const building=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),[side,side,roofMaterial,roofMaterial,side,side]);
      building.position.set(x+offset,height/2,z+(offset>0?9:-9));
      building.castShadow=building.receiveShadow=true;
      const hasEntrance=Math.abs(x)<90&&Math.abs(z)<140;
      const buildingBounds={x:building.position.x,z:building.position.z,width:width/2,depth:depth/2,height};
      if(hasEntrance){
        entrances.push(buildingBounds);
        const front=building.position.z+depth/2+.04;
        buildingBounds.walls=entranceWalls(buildingBounds);
        for(const part of buildingBounds.walls){
          const bottom=part.minY??0;
          const wall=box(part.width*2,part.height-bottom,part.depth*2,0xffffff,part.x,(part.height+bottom)/2,part.z);
          wall.material.dispose();
          wall.material=side;
        }
        building.geometry.dispose();
        box(width,.24,depth,0x727a7f,building.position.x,height-.12,building.position.z);
        for(const offset of [-2.45,2.45])box(.15,3.8,.16,0x53e0e7,building.position.x+offset,1.9,front);
        box(5,.16,.18,0x53e0e7,building.position.x,3.86,front);
        box(5,.06,2,0x455b64,building.position.x,.08,front+.8);
        const roofUnit=box(2.2,1,1.6,0x959e9f,building.position.x+width*.24,height+.5,building.position.z);
        roofUnit.material.metalness=.35;
        const unitBounds={x:roofUnit.position.x,z:roofUnit.position.z,width:1.1,depth:.8,height:height+1};
        obstacles.push(unitBounds);
        roofs.push(unitBounds);
      }else scene.add(building);
      if(style===3&&!tower){
        const roofRise=2.7, roofX=building.position.x, roofZ=building.position.z;
        const gable=new THREE.Shape();
        gable.moveTo(-width/2,0);
        gable.lineTo(0,roofRise);
        gable.lineTo(width/2,0);
        gable.closePath();
        mesh(new THREE.ExtrudeGeometry(gable,{depth,bevelEnabled:false}),0x553f3a,roofX,height,roofZ-depth/2);
        const gabledRoof={x:roofX,z:roofZ,width:width/2,depth:depth/2,height:height+roofRise,gableBase:height};
        obstacles.push(gabledRoof);
        roofs.push(gabledRoof);
      }else if(style===2&&!tower){
        const crown={x:building.position.x,z:building.position.z,width:width*.36,depth:depth*.38,height:height+4};
        box(crown.width*2,4,crown.depth*2,0x698491,crown.x,height+2,crown.z);
        obstacles.push(crown);
        roofs.push(crown);
      }
      if(tower){
        const towerX=building.position.x,towerZ=building.position.z;
        const terrace=style===2&&Math.hypot(x,z)<165;
        if(terrace){
          box(width*.89,.30,depth*.9,0x757e79,towerX,height+.15,towerZ);
          box(width*.78,.14,depth*.78,0x677952,towerX,height+.38,towerZ);
          for(const sign of [-1,1]){
            const rail=box(width*.87,.64,.065,0x8bafb3,towerX,height+.59,towerZ+sign*depth*.433);
            rail.material.metalness=.24;
            rail.material.roughness=.31;
          }
          const terraceBounds={x:towerX,z:towerZ,width:width*.445,depth:depth*.45,minY:height,height:height+.49};
          obstacles.push(terraceBounds);
          roofs.push(terraceBounds);
        }
        const capHeight=terrace?4.55:2;
        box(width*.56,capHeight,depth*.55,terrace?0x6a8d93:0x58656c,towerX,height+capHeight/2,towerZ);
        const roofCap={x:towerX,z:towerZ,width:width*.28,depth:depth*.275,minY:height,height:height+capHeight};
        obstacles.push(roofCap);
        roofs.push(roofCap);
      }
      if(!tower&&style!==2&&style!==3&&(column+row+offset)%3===0){
        const x=buildingBounds.x-width*.27,z=buildingBounds.z-depth*.22;
        const chimney=(row+column)%2===0;
        const assetHeight=chimney?2.6:1.05;
        const size=chimney?1.15:2.4;
        box(size,assetHeight,size,chimney?0x85594b:0x8d9ca0,x,height+assetHeight/2,z);
        box(size+.26,.15,size+.26,chimney?0x514742:0x5d6d73,x,height+assetHeight+.075,z);
        const fixture={x,z,width:(size+.26)/2,depth:(size+.26)/2,minY:height,height:height+assetHeight+.15};
        obstacles.push(fixture);
        roofs.push(fixture);
      }
      obstacles.push(buildingBounds);
      roofs.push(buildingBounds);
    }
  }
}
box(15,.05,15,0x334f65,-26,.105,10);
mesh(new THREE.RingGeometry(4.8,5.05,48),0xa9ebf7,-26,.14,10).rotation.x=-Math.PI/2;
function lawnAt(width,depth,x,y,z){
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),lawn);
  patch.rotation.x=-Math.PI/2;
  patch.position.set(x,y,z);
  patch.receiveShadow=true;
  scene.add(patch);
}
lawnAt(39,31,-27,.098,39);
if(!missionMode){
  lawnAt(47,174,runway.x,.075,runway.z);
  const strip=new THREE.Mesh(new THREE.BoxGeometry(12,.045,runway.length),asphalt);
  strip.position.set(runway.x,.075,runway.z);
  strip.receiveShadow=true;
  scene.add(strip);
  for(const side of [-1,1]){
    box(.12,.012,runway.length-.8,0xf5efdb,runway.x+side*5.5,.105,runway.z);
    for(const offset of [-3.6,-2.5,-1.4,1.4,2.5,3.6]){
      box(.3,.012,3.6,0xf5efdb,runway.x+offset,.105,runway.z+side*(runway.length/2-4));
    }
  }
  for(let offset=-52;offset<=52;offset+=8)box(.17,.012,3.7,0xf5efdb,runway.x,.105,runway.z+offset);
}

box(3,.025,22,0xbcb8a4,-27,.14,38);
const trees=[[-42,18],[-12,18],[-42,40],[-12,40],[-35,46],[-18,46],[-42,-14],[39,-14]];
if(!missionMode)createBackyard(scene,obstacles,roofs);

for(const {x,z} of missionMode?[]:parks){
  lawnAt(39,48,x,.141,z);
  box(2.5,.02,47,0xc9bba2,x,.15,z);
  box(38,.02,2.5,0xc9bba2,x,.15,z);
  const basin=mesh(new THREE.CylinderGeometry(2.6,2.7,.45,32),0x879393,x,.32,z);
  basin.castShadow=false;
  mesh(new THREE.CylinderGeometry(2.35,2.35,.025,32),0x58acc1,x,.56,z);
  obstacles.push({x,z,radius:2.6,height:.56});
  for(const offset of [-12,12]){
    trees.push([x+offset,z-15],[x+offset,z+15]);
    box(2.1,.14,.55,0x996b43,x+offset,.55,z+3);
    box(2.1,.45,.12,0x996b43,x+offset,.84,z+3.24);
    for(const leg of [-.8,.8])box(.1,.45,.42,0x343e3e,x+offset+leg,.28,z+3);
  }
}
for(const x of avenueXs.filter(x=>Math.abs(x)<=162)){
  for(const z of [87,149,212,-101,-164])trees.push([x+8.3,z]);
}
// Reserve room for both crowns, including the smaller crown's offset.
const plantedTrees=[];
for(const [index,[x,z]] of trees.entries()){
  const scale=.78+(index%5)*.12;
  const radius=2.2*scale;
  if(missionMode&&missionPads.some(([px,pz])=>Math.hypot(x-px,z-pz)<10))continue;
  if(hasTreeClearance(x,z,radius+.35,obstacles)){
    plantedTrees.push({x,z,scale,index});
    obstacles.push({x,z,radius,height:7.35*scale});
  }
}
const treeTransform=new THREE.Object3D();
const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.24,.38,3,14),material(0x736052),plantedTrees.length);
const crowns=new THREE.InstancedMesh(new THREE.SphereGeometry(1,24,16),material(0xffffff),plantedTrees.length*2);
for(let i=0;i<plantedTrees.length;i++){
  const {x,z,scale,index}=plantedTrees[i];
  treeTransform.position.set(x,1.5*scale,z);
  treeTransform.scale.set(scale,scale,scale);
  treeTransform.updateMatrix();
  trunks.setMatrixAt(i,treeTransform.matrix);
  for(let crown=0;crown<2;crown++){
    treeTransform.position.set(x+(crown?.74:0)*scale,(crown?3.55:4.8)*scale,z);
    treeTransform.scale.set((crown?1.45:2.1)*scale,(crown?1.6:2.55)*scale,(crown?1.38:2.05)*scale);
    treeTransform.updateMatrix();
    crowns.setMatrixAt(i*2+crown,treeTransform.matrix);
    crowns.setColorAt(i*2+crown,new THREE.Color([0x44784e,0x5f8547,0x386856][(index+crown)%3]));
  }
}
trunks.castShadow=crowns.castShadow=true;
trunks.receiveShadow=crowns.receiveShadow=true;
scene.add(trunks,crowns);
const junctions=[[0,-65],[54,-65],[0,-2],[54,-2],[-54,-2],[-54,61],[0,61],[54,61],[108,61],[108,-2],[0,124],[-108,-65]];
for(const [x,z] of junctions){
  for(const sign of [-1,1]){
    const poleX=x+sign*7.2,poleZ=z+sign*7.2;
    const arm=new THREE.QuadraticBezierCurve3(new THREE.Vector3(poleX,5.1,poleZ),new THREE.Vector3(poleX,6.6,poleZ),new THREE.Vector3(poleX-sign*2.6,6.6,poleZ));
    mesh(new THREE.CylinderGeometry(.085,.12,5.3,12),0x56606a,poleX,2.65,poleZ);
    mesh(new THREE.TubeGeometry(arm,12,.052,8,false),0x56606a,0,0,0);
    const lamp=mesh(new THREE.SphereGeometry(1,16,8),0xfff0c9,poleX-sign*2.6,6.55,poleZ);
    lamp.scale.set(.38,.11,.18);
    lamp.material.emissive.setHex(0xe2bc74);
    lamp.material.emissiveIntensity=.8;
    obstacles.push({x:poleX,z:poleZ,radius:.12,height:6.6});
  }
}
addCityDetails(scene,avenueXs,streetZs,streetscapeBlocks,junctions);
const minimap=el('openFlightMap');
const flightMapDialog=el('flightMapDialog');
const updateMinimap=createFlightMap(el('flightMap'),{
  limit:cityLimit,avenues:avenueXs,streets:streetZs,roofs,
  parks:missionMode?[]:parks,runway:missionMode?null:runway,backyard:missionMode?null:backyard,
  pads:missionMode?missionPads:[[-26,10]]
},{
  open:()=>{keys.clear();setPicking(false);returnToNeutral=true;},
  preview:previewMapPoint,unavailable:mapFlightUnavailable,fly:flyToMapPoint
});
const updateTraffic=createCityTraffic(scene,box);
const routes = {
  plane:[[405,6,-274],[405,15,-338],[365,28,-365],[310,32,-330],[260,34,-283]],
  drone:[[-26,8,-13],[-48,17,-35],[-15,24,-63],[21,13,-40],[-26,3,10]],
  car:[[0,.85,-29],[0,.85,-64],[54,.85,-64],[54,.85,-2],[0,.85,-2]]
};
const flightObstacles=obstacles.flatMap(obstacle=>obstacle.walls??[obstacle]);
const gates = new THREE.Group();
scene.add(gates);
const marker = mesh(new THREE.TorusGeometry(3.8,.16,10,52),0x55f9ce,0,0,0,gates);
marker.material.emissive.setHex(0x1cb991);
gates.visible=false;
let vehicle, model, yaw=0, speed=0, firstPerson=false, nextGate=0, raceStart=null, best={};
let rotors=[],wheels=[],liftFlames=[],boostFlames=[];
let planeFlight;
const displayOrigin=new THREE.Vector3();
const fpvMount=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-.065);
const fpvGimbal=new THREE.Quaternion();
const fpvInfo=el('fpvInfo');
let health=0, lastImpact=-Infinity, spinRemaining=0;
let landed=false;
let hovering=false;
let followTarget=null;
const pickFollow=el('pickFollow');
const pickRay=new THREE.Raycaster(),pickPoint=new THREE.Vector2();
let lobby,indoors=null;
const followHelp='Use /follow lobby, /follow beacon 1, /follow pilot ABCD, /follow pad 3, or /unfollow.';
function enterLobby(entrance){
  lobby??=createLobby(box);
  indoors=entrance;
  stopFollowing('Lobby reached · fly out through the cyan doorway.');
  mission.drop(position,yaw);
  mission.hideMarkers();
  lobby.scene.add(model);
  position.set(position.x-entrance.x,position.y,lobbyBounds.depth-1.8);
  velocity.multiplyScalar(.3);
  el('interiorStatus').textContent='City lobby · fly back through the cyan doorway to exit';
  model.position.copy(position);
  placeCamera(0);
}
function leaveLobby(){
  if(!indoors)return;
  position.set(indoors.x+position.x,position.y,indoors.z+indoors.depth+1.8);
  indoors=null;
  scene.add(model);
  el('interiorStatus').textContent='';
  model.position.copy(position);
  placeCamera(0);
}
function mapFlightUnavailable(point){
  if(vehicle?.kind!=='drone')return 'Choose a drone to fly to this location.';
  if(indoors)return 'Fly out of the lobby before using Fly.';
  if(!health||collisionFall||emergencyLanding)return 'Fly is unavailable until your drone is ready.';
  if(destinationAltitude(point,obstacles)>48)return 'This location is above the drone’s flight ceiling. Select a lower spot.';
  return '';
}

function flyToMapPoint(point){
  const unavailable=mapFlightUnavailable(point);
  if(unavailable)return unavailable;
  const destination={...point,y:destinationAltitude(point,obstacles)};
  const flight=planDestinationFlight(position,destination,obstacles,cityLimit);
  if(!flight)return 'No clear route from here. Move into open air or choose another spot.';
  beginFollowing({name:'map destination',pose:()=>destination,destinationFlight:flight});
  el('followStatus').textContent='Climbing to cruise altitude · move manually to cancel';
  return '';
}

function previewMapPoint(point,target){
  const y=roofSurface(point.x,point.z,Infinity,0);
  previewCamera.aspect=camera.aspect;
  previewCamera.updateProjectionMatrix();
  previewCamera.position.set(point.x,y,point.z).add(previewOffset);
  previewCamera.lookAt(point.x,y,point.z);
  const positionBefore=sun.position.clone();
  const targetBefore=sun.target.position.clone();
  sun.position.sub(targetBefore).add(new THREE.Vector3(point.x,y,point.z));
  sun.target.position.set(point.x,y,point.z);
  const localDusk=!missionMode&&inBackyard(point.x,point.z)?1:0;
  updateSky(previewCamera,localDusk,currentWeather);
  renderer.render(scene,previewCamera);
  const source=renderer.domElement;
  const aspect=target.width/target.height;
  const w=Math.min(source.width,source.height*aspect);
  const h=Math.min(source.height,source.width/aspect);
  target.getContext('2d').drawImage(source,(source.width-w)/2,(source.height-h)/2,w,h,0,0,target.width,target.height);
  sun.position.copy(positionBefore);
  sun.target.position.copy(targetBefore);
  updateSky(camera,yardLighting,currentWeather);
  renderer.render(indoors?lobby.scene:scene,camera);
}

function networkPosition(){
  return indoors?{x:indoors.x,y:2,z:indoors.z+indoors.depth+2}:position;
}
function stopFollowing(message='Follow mode off.'){
  setPicking(false);
  if(!followTarget)return;
  followTarget=null;
  el('followStatus').textContent=message;
}
function setPicking(active){
  pickFollow.setAttribute('aria-pressed',String(active));
  pickFollow.textContent=active?'Cancel target selection':'Pick follow target';
  renderer.domElement.style.cursor=active?'crosshair':'';
}
function beginFollowing(target){
  setPicking(false);
  releaseHover();
  keys.clear();
  followTarget=target;
  el('followStatus').textContent='Following '+target.name+' · move manually to stop';
}
pickFollow.onclick=()=>{
  if(indoors||!health||collisionFall||emergencyLanding){el('followStatus').textContent='Use a working drone outside to pick a target.';return;}
  if(pickFollow.getAttribute('aria-pressed')==='true'){
    setPicking(false);
    el('followStatus').textContent=followTarget?'Following '+followTarget.name:'Target selection canceled.';
  }else{
    stopFollowing();
    setPicking(true);
    el('followStatus').textContent='Select a person, vehicle, building, or point on the map.';
  }
};
renderer.domElement.addEventListener('click',event=>{
  if(pickFollow.getAttribute('aria-pressed')!=='true'||indoors)return;
  const rect=renderer.domElement.getBoundingClientRect();
  pickPoint.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  pickRay.setFromCamera(pickPoint,camera);
  const hit=pickRay.intersectObjects(scene.children,true).find(({object})=>{
    for(let node=object;node;node=node.parent)if(node===model||!node.visible)return false;
    return true;
  });
  if(!hit){el('followStatus').textContent='Select an object or a surface on the map.';return;}
  for(let node=hit.object;node;node=node.parent){
    if(!node.userData.followName)continue;
    beginFollowing({name:node.userData.followName,pose:()=>node.parent?{x:node.position.x,y:node.position.y,z:node.position.z,yaw:node.rotation.y}:null});
    return;
  }
  const point=hit.point.clone();
  if(hit.face){
    const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    point.addScaledVector(normal,4);
  }
  point.y=Math.max(4,point.y+2);
  beginFollowing({name:'map point',pose:()=>({x:point.x,y:point.y,z:point.z})});
});
function runFlightCommand(text){
  const command=text.trim().toLowerCase();
  const updated=applyWeatherCommand(environment,command);
  if(updated){
    environment=updated;
    el('flightEnvironment').textContent=environment.time+' · '+environment.weather;
    return;
  }
  const status=el('followStatus');
  if(command==='/unfollow'||command==='/stop'){
    if(followTarget)stopFollowing();
    else status.textContent='Follow mode is off.';
    return;
  }
  if(!command.startsWith('/follow ')){status.textContent=followHelp;return;}
  if(vehicle?.kind!=='drone'||!health||collisionFall||emergencyLanding){status.textContent='Choose a working drone to use follow mode.';return;}
  if(indoors){status.textContent='Fly out of the lobby before starting follow mode.';return;}
  const destination=command.slice(8).trim();
  const pad=/^pad\s+(\d+)$/.exec(destination);
  const beacon=/^(?:beacon|ai)\s*(\d+)$/.exec(destination);
  let target;
  if(destination==='lobby'&&missionMode&&entrances.length){
    const door=entrances.reduce((nearest,candidate)=>
      Math.hypot(candidate.x-position.x,candidate.z+candidate.depth+5-position.z)<
      Math.hypot(nearest.x-position.x,nearest.z+nearest.depth+5-position.z)?candidate:nearest);
    const z=door.z+door.depth;
    target={name:'lobby entrance',door,pose:()=>({x:door.x,y:2,z:z+4})};
  }else if(pad&&missionMode&&missionPads[Number(pad[1])-1]){
    const [x,z]=missionPads[Number(pad[1])-1];
    target={name:'Pad '+pad[1],pose:()=>({x,y:6,z})};
  }else if(beacon&&mission?.pilotPose(Number(beacon[1]))){
    const number=Number(beacon[1]);
    target={name:'Beacon '+number,pose:()=>mission.pilotPose(number)};
  }else if(!pad&&!beacon){
    const suffix=destination.replace(/^pilot\s+/,'');
    const matches=[...peers].filter(([id,peer])=>id.endsWith(suffix)||peer.name.toLowerCase()===destination);
    if(matches.length===1){
      const [id,peer]=matches[0];
      target={name:peer.name,pose:()=>{
        const model=peers.get(id)?.model;
        return model?{x:model.position.x,y:model.position.y,z:model.position.z,yaw:model.rotation.y}:null;
      }};
    }
  }
  if(!target){status.textContent='Target unavailable. '+followHelp;return;}
  beginFollowing(target);
}
function releaseHover(){
  hovering=false;
  el('hover').setAttribute('aria-pressed','false');
}
function toggleHover(){
  if(vehicle?.kind!=='drone'||!health||collisionFall||emergencyLanding)return;
  stopFollowing();
  hovering=!hovering;
  if(hovering){
    spinRemaining=0;
    model.rotation.x=0;
    model.rotation.z=0;
    stabilizedHeading=yaw;
  }
  velocity.set(0,0,0);
  keys.clear();
  el('hover').setAttribute('aria-pressed',String(hovering));
}
el('hover').onclick=toggleHover;
let battery=100, emergencyLanding=false;
let collisionFall=false, lastDroneCrash=-Infinity;
let vehicleRun=0;
const landingHeight=.42;
const velocity = new THREE.Vector3();
const position = new THREE.Vector3();
const keys=new Set();
const cameraOffset=new THREE.Vector3();
const look=new THREE.Vector3();
const up=new THREE.Vector3(0,1,0);

function createModel(config,remote=false){
  const group=new THREE.Group();
  group.rotation.order='YXZ';
  if(!remote){rotors=[];wheels=[];liftFlames=[];boostFlames=[];}
  if(config.kind==='car'){
    const roadster=config.name==='Tesla Roadster';
    const profile=new THREE.Shape();
    profile.moveTo(-2.32,.26);
    profile.lineTo(2.28,.26);
    profile.lineTo(2.23,.68);
    profile.quadraticCurveTo(1.86,.82,.8,.79);
    profile.lineTo(.47,.96);
    profile.lineTo(-.68,.9);
    profile.quadraticCurveTo(-1.65,.76,-2.32,.52);
    profile.closePath();
    const shell=mesh(new THREE.ExtrudeGeometry(profile,{depth:1.86,bevelSize:.12,bevelThickness:.1,bevelSegments:3,steps:1}),
      config.paint,.93,0,0,group);
    shell.rotation.y=-Math.PI/2;
    shell.material.roughness=.28;
    shell.material.metalness=.25;
    const roofProfile=new THREE.Shape();
    roofProfile.moveTo(-.85,0);
    roofProfile.lineTo(.86,0);
    roofProfile.lineTo(.43,roadster?.42:.65);
    roofProfile.lineTo(-.38,roadster?.42:.65);
    roofProfile.closePath();
    const glass=mesh(new THREE.ExtrudeGeometry(roofProfile,{depth:1.5,bevelEnabled:false}),0x243443,.75,.78,.16,group);
    glass.rotation.y=-Math.PI/2;
    glass.material.roughness=.13;
    glass.material.metalness=.55;
    box(1.45,.045,.76,roadster?0x252b30:config.paint,0,roadster?1.21:1.44,.14,group);
    box(1.35,.14,.1,0x17222a,0,.3,-2.46,group);
    box(1.7,.09,.12,0x252a2d,0,.27,2.46,group);
    for(const sign of [-1,1]){
      box(.03,.025,1.35,0x3e464c,sign*.99,.66,.25,group);
      box(.04,.035,.23,0x74797c,sign*1.01,.76,.52,group);
      const headlight=box(.47,.07,.04,0xd5e7ec,sign*.68,.62,-2.46,group);
      headlight.material.emissive.setHex(0x4b565a);
    }
    for(const x of [-.78,.78]){
      box(.46,.09,.09,0xe5f7ff,x,.52,-2.44,group);
      box(.49,.09,.09,0xff3437,x,.55,2.42,group);
      box(.26,.14,.32,config.paint,x*1.37,.88,-.27,group);
    }
    for(const x of [-1.03,1.03])for(const z of [-1.42,1.42]){
      const wheel=new THREE.Group();
      wheel.position.set(x,.41,z);
      group.add(wheel);
      mesh(new THREE.CylinderGeometry(.43,.43,.34,24),0x202532,0,0,0,wheel).rotation.z=Math.PI/2;
      mesh(new THREE.CylinderGeometry(.26,.26,.36,20),0x8c9ca9,0,0,0,wheel).rotation.z=Math.PI/2;
      for(const angle of [0,Math.PI/3,2*Math.PI/3]){
        const spoke=box(.37,.045,.46,0x485862,0,0,0,wheel);
        spoke.rotation.x=angle;
      }
      if(!remote)wheels.push(wheel);
    }
    if(config.thrusters&&!remote){
      for(const x of [-.65,.65]){
        mesh(new THREE.CylinderGeometry(.22,.28,.16,16),0x253244,x,.19,0,group);
        const lift=mesh(new THREE.ConeGeometry(.23,.94,16),0x62dfff,x,-.31,0,group);
        lift.rotation.z=Math.PI;
        liftFlames.push(lift);
        const exhaust=mesh(new THREE.CylinderGeometry(.19,.23,.21,16),0x253244,x,.4,2.43,group);
        exhaust.rotation.x=Math.PI/2;
        const boost=mesh(new THREE.ConeGeometry(.21,1.25,16),0x76d9ff,x,.4,3.05,group);
        boost.rotation.x=Math.PI/2;
        boostFlames.push(boost);
      }
      for(const flame of [...liftFlames,...boostFlames]){
        flame.material.emissive.setHex(0x2692d9);
        flame.material.emissiveIntensity=1.7;
        flame.castShadow=false;
        flame.visible=false;
      }
    }
  }else if(config.kind==='plane'){
    group.userData.plane=buildPlane(config,{group,mesh,box});
  }else{
    buildDrone(config,{group,mesh,box,rotors,remote});
  }
  scene.add(group);
  return group;
}
let stabilizedHeading=0;
function placeCamera(dt){
  camera.up.copy(up);
  if(!vehicle){
    camera.position.set(42,48,64);
    camera.lookAt(4,0,-22);
    return;
  }
  const drone=vehicle.kind==='drone';
  const plane=vehicle.kind==='plane';
  const fov=firstPerson?(vehicle.fpv?74:drone?61:65):62;
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
  if(firstPerson&&(vehicle.fpv||plane)){
    cameraOffset.set(0,plane?.28:.13,plane?-.54:-.37).applyQuaternion(model.quaternion).add(position);
    const clearance=cameraClearance(indoors?lobby.obstacles:drone?flightObstacles:obstacles,position,cameraOffset);
    camera.position.copy(position).lerp(cameraOffset,clearance);
    camera.quaternion.copy(model.quaternion);
    if(drone)camera.quaternion.multiply(fpvMount);
    return;
  }
  if(firstPerson&&drone){
    fpvGimbal.setFromAxisAngle(up,stabilizedHeading);
    fpvGimbal.multiply(fpvMount);
    cameraOffset.set(0,.13,-.37).applyAxisAngle(up,stabilizedHeading).add(position);
    const clearance=cameraClearance(indoors?lobby.obstacles:flightObstacles,position,cameraOffset);
    camera.position.copy(position).lerp(cameraOffset,clearance);
    if(dt)camera.quaternion.slerp(fpvGimbal,1-Math.exp(-dt*15));
    else camera.quaternion.copy(fpvGimbal);
    return;
  }
  const heading=yaw;
  cameraOffset.set(0,firstPerson?1.15:indoors?1.7:plane?3.1:drone?4.4:3.6,firstPerson?-.9:indoors?4:plane?6.8:drone?9:10).applyAxisAngle(up,heading).add(position);
  if(indoors){
    cameraOffset.clamp(new THREE.Vector3(-20.5,.6,-17.5),new THREE.Vector3(20.5,7.65,17.5));
  }
  cameraOffset.lerpVectors(camera.position,cameraOffset,dt?1-Math.exp(-dt*10):1);
  const cameraColliders=indoors?lobby.obstacles:drone?flightObstacles:obstacles;
  const clearance=cameraClearance(cameraColliders,position,cameraOffset);
  camera.position.copy(position).lerp(cameraOffset,clearance);
  look.set(0,firstPerson?(drone?.17:1.12):.2,firstPerson?-24:-4).applyAxisAngle(up,heading).add(position);
  camera.lookAt(look);
}
function clearCourse(){
  raceStart=null;
  gates.visible=false;
  el('course').textContent='Start course';
  el('course').setAttribute('aria-pressed','false');
}
function resetVehicle({course=false}={}){
  sound.stopLanding();
  updateFlightAlert('',performance.now());
  rcPayloads.clear();
  leaveLobby();
  stopFollowing();
  hovering=false;
  el('hover').setAttribute('aria-pressed','false');
  el('hover').hidden=vehicle.kind!=='drone';
  vehicleRun++;
  keys.clear();
  yaw=0;
  stabilizedHeading=0;
  health=vehicle.health;
  lastImpact=-Infinity;
  lastFlightReadout=-Infinity;
  spinRemaining=0;
  landed=vehicle.kind!=='car';
  planeFlight=vehicle.kind==='plane'?newPlaneFlight():null;
  if(planeFlight)showPlaneSystems();
  battery=100;
  emergencyLanding=false;
  collisionFall=false;
  el("batteryMeter").hidden=vehicle.kind!=="drone";
  el("battery").value=100;
  el("batteryValue").textContent="100%";
  el('health').max=vehicle.health;
  updateHealth();
  speed=0;
  velocity.set(0,0,0);
  mission?.cancel();
  mission?.drop(position,yaw);
  if(missionMode){
    spawnPad=missionPads[Math.floor(Math.random()*missionPads.length)];
    position.set(spawnPad[0],landingHeight,spawnPad[1]);
    el('missionStatus').textContent='Spawned on landing pad '+(missionPads.indexOf(spawnPad)+1)+'.';
  }else if(planeFlight)position.set(runway.x,rcClearance,runway.spawnZ);
  else if(landed&&!course){
    position.set(backyard.spawnX,landingHeight,backyard.spawnZ);
    stabilizedHeading=yaw=-.15;
  }else position.set(landed?-26:0,landed?landingHeight:0,landed?10:6);
  displayOrigin.copy(position);
  model.position.copy(position);
  model.rotation.set(0,yaw,0);
  clearCourse();
  el('raceStatus').textContent=planeFlight?'Runway ready. Hold W to build speed, then pull back with ↓.':'';
  placeCamera(0);
}
function choose(config){
  void sound.startup(config.modelName??config.name);
  leaveLobby();
  if(model){
    scene.remove(model);
    model.traverse(part=>{if(part.isMesh){part.geometry.dispose();part.material.dispose();}});
  }
  vehicle=config;
  pickFollow.hidden=config.kind!=='drone';
  model=createModel(config);
  firstPerson=false;
  fpvInfo.hidden=true;
  el('camera').textContent='View · Chase';
  el('picker').hidden=true;
  el('garage').hidden=el('hud').hidden=el('touch').hidden=minimap.hidden=false;
  el('touch').querySelector('.altitude').hidden=false;
  el('touch').querySelector('.turning').hidden=config.kind!=='drone';
  const plane=config.kind==='plane';
  const steering=el('touch').querySelector('.steering');
  const steeringLabels=plane?['Nose down','Bank left','Nose up','Bank right']:['Forward','Left','Reverse','Right'];
  const steeringKeys=plane?['arrowup','arrowleft','arrowdown','arrowright']:['w','a','s','d'];
  [...steering.children].forEach((button,index)=>{
    button.dataset.key=steeringKeys[index];
    button.setAttribute('aria-label',steeringLabels[index]);
  });
  el('touchFlaps').hidden=!plane;
  const boostButton=el('descend');
  const climbButton=el('climb');
  climbButton.dataset.key=plane?'w':config.kind==='car'?' ':'arrowup';
  climbButton.textContent=plane?'Throttle +':config.thrusters?'Lift':config.kind==='car'?'Brake':'+';
  climbButton.setAttribute('aria-label',plane?'Increase throttle':config.thrusters?'Lift thrusters':config.kind==='car'?'Brake':'Climb');
  boostButton.hidden=config.kind==='car'&&!config.thrusters;
  boostButton.dataset.key=plane?'s':config.thrusters?'shift':'arrowdown';
  boostButton.textContent=plane?'Throttle −':config.thrusters?'Boost':'−';
  boostButton.setAttribute('aria-label',plane?'Decrease throttle':config.thrusters?'Forward boost':'Descend');
  el('vehicleName').textContent=config.name;
  el('flightPower').hidden=!plane;
  el('fixedWingSystems').hidden=!plane;
  el('controls').textContent=config.kind==='drone'
    ? 'WASD move · ↑ take off or climb · ↓ descend or land · ←/→ turn · Space hover · C change view'
    : plane?'W/S throttle · ↑ nose down · ↓ nose up · ←/→ bank · A/D rudder · F flaps · C cockpit'
    : config.thrusters
      ? 'W/S accelerate or reverse · A/D steer · Space lift thrusters · Shift forward boost · C change view'
      : 'W/S accelerate or reverse · A/D steer · Space brake · C change view';
  el('missionControls').hidden=!missionMode;
  el('course').hidden=missionMode;
  el('avoidance').hidden=!config.avoidance;
  el('cargoAction').hidden=!missionMode||!config.cargo;
  if(missionMode&&config.cargo)el('controls').textContent+=' · Cargo button or right-click to pick up or drop';
  resetVehicle();
}
for(const config of vehicles){
  const button=document.createElement('button');
  button.textContent=config.name;
  button.style.setProperty('--paint','#'+config.paint.toString(16).padStart(6,'0'));
  const description=document.createElement('span');
  description.textContent=config.description;
  if(config.batterySeconds)description.append(' · '+config.batterySeconds/60+' min active flight');
  button.append(description);
  button.onclick=()=>choose(config);
  el('vehicles').append(button);
}
const createButton=document.createElement('button');
createButton.id='createDrone';
createButton.textContent='Create';
el('vehicles').append(createButton);
setupWorkshop(vehicles,choose,config=>vehicleSlots.indexOf(config),missionMode);
el('garage').onclick=()=>{
  sound.stopStartup();
  sound.stopLanding();
  keys.clear();
  clearCourse();
  stopFollowing();
  releaseHover();
  leaveLobby();
  model.visible=false;
  rcPayloads.clear();
  mission?.cancel();
  mission?.drop(position,yaw);
  mission?.hideMarkers();
  chat.hide();
  vehicle=null;
  updateFlightAlert('',performance.now());
  fpvInfo.hidden=true;
  el('picker').hidden=false;
  el('garage').hidden=el('hud').hidden=el('touch').hidden=minimap.hidden=true;
};
function toggleCamera(){
  firstPerson=!firstPerson;
  fpvInfo.hidden=!firstPerson||vehicle.kind==='car';
  el('camera').textContent=firstPerson?(vehicle.kind==='plane'?'View · Cockpit':vehicle.fpv?'View · FPV':vehicle.kind==='drone'?'View · Stabilized':'View · First person'):'View · Chase';
  placeCamera(0);
}
el('camera').onclick=toggleCamera;
el('reset').onclick=()=>resetVehicle();
function updateHealth(){
  el('health').value=health;
  el('healthValue').textContent=health+' / '+vehicle.health;
}
function damage(amount,now){
  if(amount<=0||now-lastImpact<450)return;
  sound.impact(amount);
  health=Math.max(0,health-Math.ceil(amount));
  lastImpact=now;
  updateHealth();
  if(!health){
    stopFollowing('Follow mode ended · vehicle wrecked.');
    keys.clear();
    speed=0;
    clearCourse();
    mission?.cancel();
    mission?.drop(position,yaw);
    el('raceStatus').textContent='Vehicle wrecked. Select Reset vehicle to repair it.';
  }else{
    el('raceStatus').textContent='Impact · '+Math.ceil(amount)+' damage';
  }
}
function showGate(){
  marker.position.set(...routes[vehicle.kind][nextGate]);
  marker.rotation.y=vehicle.kind==='car'&&[2,4].includes(nextGate)?Math.PI/2:0;
  el('raceStatus').textContent='Checkpoint '+(nextGate+1)+' / '+routes[vehicle.kind].length;
}
el('course').onclick=()=>{
  if(!health)return;
  if(raceStart!==null){
    clearCourse();
    el('raceStatus').textContent='Course ended.';
    return;
  }
  resetVehicle({course:true});
  nextGate=0;
  raceStart=performance.now();
  gates.visible=true;
  el('course').textContent='End course';
  el('course').setAttribute('aria-pressed','true');
  showGate();
};
const movement=['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown',' ','shift','f'];
const planeActions={g:'gear',l:'lights',b:'bomb',m:'missile'};
function showPlaneSystems(){
  el('gearSwitch').textContent=planeFlight.gearDown?'Gear down · G':'Gear up · G';
  el('gearSwitch').setAttribute('aria-pressed',String(planeFlight.gearDown));
  el('lightSwitch').textContent=planeFlight.lights?'Lights on · L':'Lights off · L';
  el('lightSwitch').setAttribute('aria-pressed',String(planeFlight.lights));
  const bombs=planeFlight.bombs,missiles=planeFlight.missiles;
  el('dropBomb').textContent='Drop bomb · B · '+bombs;
  el('dropMissile').textContent='Drop missile · M · '+missiles;
  el('dropBomb').disabled=bombs===0;
  el('dropMissile').disabled=missiles===0;
}
function usePlaneSystem(action,requested){
  if(vehicle?.kind!=='plane'||!health)return;
  if(action==='gear'){
    const down=requested??!planeFlight.gearDown;
    if(down===planeFlight.gearDown)return;
    if(planeFlight.grounded&&!down){
      if(requested===undefined)el('raceStatus').textContent='Take off before retracting the landing gear.';
      return;
    }
    planeFlight.gearDown=down;
  }else if(action==='lights'){
    const on=requested??!planeFlight.lights;
    if(on===planeFlight.lights)return;
    planeFlight.lights=on;
  }else{
    const stores=action==='bomb'?'bombs':'missiles';
    if(!planeFlight[stores])return;
    if(planeFlight.grounded){
      el('raceStatus').textContent='Take off before dropping a payload.';
      return;
    }
    planeFlight[stores]--;
    rcPayloads.release(action,position,planeFlight.attitude,velocity);
  }
  showPlaneSystems();
}
for(const [id,action] of [['gearSwitch','gear'],['lightSwitch','lights'],['dropBomb','bomb'],['dropMissile','missile']]){
  el(id).onclick=()=>usePlaneSystem(action);
}
el('hud').addEventListener('click',event=>{
  // Return Space to vehicle controls after a mouse or touch activation.
  if(event.detail>0&&event.target instanceof HTMLButtonElement)event.target.blur();
});
addEventListener('keydown',event=>{
  if(!vehicle||el('chatPanel').contains(event.target)||el('missionTeams').open||el('controllerSetup').open||flightMapDialog.open||event.ctrlKey||event.metaKey||event.altKey)return;
  const key=event.key.toLowerCase();
  if(key===' '&&event.target instanceof HTMLElement&&event.target.closest('button,a'))return;
  if(key===' '&&vehicle.kind==='drone'){
    event.preventDefault();
    if(!event.repeat)toggleHover();
    return;
  }
  if(key==='c'&&!event.repeat){toggleCamera();return;}
  if(vehicle.kind==='plane'&&Object.hasOwn(planeActions,key)){
    event.preventDefault();
    if(!event.repeat)usePlaneSystem(planeActions[key]);
    return;
  }
  if(movement.includes(key)&&(key!=='f'||vehicle.kind==='plane')){
    event.preventDefault();
    if(!health)return;
    if(event.target instanceof HTMLButtonElement)event.target.blur();
    stopFollowing();
    if(hovering&&key!=='shift')releaseHover();
    keys.add(key);
  }
});
addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));
addEventListener('blur',()=>keys.clear());
document.addEventListener('visibilitychange',()=>keys.clear());
for(const button of document.querySelectorAll('[data-key]')){
  button.onpointerdown=event=>{
    event.preventDefault();
    if(!health)return;
    stopFollowing();
    button.setPointerCapture(event.pointerId);
    if(hovering)releaseHover();
    keys.add(button.dataset.key);
  };
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>keys.delete(button.dataset.key));
}
const direction=(positive,negative)=>Number(keys.has(positive))-Number(keys.has(negative));
const dji=createDjiInput(navigator.hid);
const djiMini=createMiniInput(navigator.serial);
const calibrations=new Map();
function savedCalibration(id){
  if(!calibrations.has(id)){
    let profile=null;
    try{
      const stored=JSON.parse(localStorage.getItem('ac-flight-sticks:'+id));
      if(Array.isArray(stored)&&stored.length===4&&stored.every(axis=>
        axis&&Number.isInteger(axis.index)&&axis.index>=0&&[1,-1].includes(axis.sign)&&
        Number.isFinite(axis.center)&&Math.abs(axis.center)<=1))profile=stored;
    }catch{}
    calibrations.set(id,profile);
  }
  return calibrations.get(id);
}
const planeBindings=new Map();
function savedPlaneBindings(id){
  if(!planeBindings.has(id)){
    const profile={};
    try{
      const stored=JSON.parse(localStorage.getItem('ac-plane-switches:'+id));
      for(const action of ['flaps','gear','lights']){
        const binding=stored?.[action];
        if(Number.isInteger(binding?.index)&&binding.index>=0&&
          (binding.type==='button'||binding.type==='axis'&&[1,-1].includes(binding.sign)&&
            Number.isFinite(binding.threshold)&&Math.abs(binding.threshold)<=1))profile[action]=binding;
      }
    }catch{}
    planeBindings.set(id,profile);
  }
  return planeBindings.get(id);
}
const readController=createControllerReader(()=>{
  const direct=djiMini.sample()??dji.sample();
  return direct?[direct]:navigator.getGamepads?.();
},savedCalibration,savedPlaneBindings);
const controllerDialog=el('controllerSetup');
let returnToNeutral=false;
const updateControllerSetup=setupController(controllerDialog,dji,djiMini,(id,profile)=>{
  calibrations.set(id,profile);
  try{localStorage.setItem('ac-flight-sticks:'+id,JSON.stringify(profile));}catch{}
},()=>{
  keys.clear();
  returnToNeutral=true;
},(id,action,binding)=>{
  const profile=savedPlaneBindings(id);
  profile[action]=binding;
  try{localStorage.setItem('ac-plane-switches:'+id,JSON.stringify(profile));}catch{}
});
const controllerLabels=document.querySelectorAll('[data-controller]');
let controllerStatus;
const controllerHelp={
  drone:'Left stick climb and turn · right stick move · A / Cross hover · X / Square camera',
  plane:'Left stick throttle and rudder · right stick pitch and roll · RB / R1 flaps · Y / Triangle gear · B / Circle lights · X / Square camera',
  car:'Left stick steer · triggers drive or reverse · A / Cross brake · X / Square camera'
};
const mixed=(analog,positive,negative)=>THREE.MathUtils.clamp(analog+direction(positive,negative),-1,1);
function controllerInput(){
  const device=readController();
  updateControllerSetup(device);
  const isDji=device&&/dji|2ca3/i.test(device.id);
  const requiresCalibration=isDji&&!device.calibrated;
  const kind=vehicle?.kind;
  const help=vehicle?.thrusters
    ? 'Left stick steer · triggers drive or reverse · A / Cross lift · RB / R1 boost · X / Square camera'
    : controllerHelp[kind];
  const customPlaneControls=kind==='plane'&&device&&Object.keys(savedPlaneBindings(device.id)).length;
  const status=requiresCalibration?'DJI controller detected · Open Controller setup to calibrate'
    : customPlaneControls?'Controller connected · Custom fixed-wing bindings active'
    : device?.standard?'Controller connected'+(help?' · '+help:'')
    : device?'Controller connected · Assign spare switches in Controller setup'
    : 'Connect a controller and move a stick or press a button';
  if(status!==controllerStatus){
    controllerStatus=status;
    for(const label of controllerLabels)label.textContent=status;
  }
  if(!device||requiresCalibration||!vehicle||document.hidden||!document.hasFocus()||
    controllerDialog.open||flightMapDialog.open||el('chatPanel').contains(document.activeElement)||el('missionTeams').open)return noController;
  if(returnToNeutral){
    const {forward,strafe,yaw,vertical}=device.controls;
    if(forward||strafe||yaw||vertical)return noController;
    returnToNeutral=false;
  }
  return device.controls;
}
const wish=new THREE.Vector3();
const proposed=new THREE.Vector3();
const wind=new THREE.Vector3();
const planeAngles=new THREE.Euler(0,0,0,'YXZ');
const firstPeerAttitude=new THREE.Quaternion();
const nextPeerAttitude=new THREE.Quaternion();
function peerPlaneAttitude(first,next,mix){
  firstPeerAttitude.setFromEuler(planeAngles.set(first.pitch,first.yaw,first.roll));
  nextPeerAttitude.setFromEuler(planeAngles.set(next.pitch,next.yaw,next.roll));
  return firstPeerAttitude.slerp(nextPeerAttitude,mix);
}
const planeInput={throttle:0,pitch:0,roll:0,rudder:0,flaps:false};
let lastWindReadout=-Infinity,lastFlightReadout=-Infinity;
const telemetry=el('telemetry'),batteryMeter=el('battery'),batteryValue=el('batteryValue');
const lowerBound=new THREE.Vector3(-cityLimit,0,-cityLimit);
const upperBound=new THREE.Vector3(cityLimit,48,cityLimit);
function surfaceBelow(x,z,maxY,clearance){
  return indoors?clearance:roofSurface(x,z,maxY,clearance);
}
function roofSurface(x,z,maxY,clearance){
  let surface=clearance;
  for(const roof of roofs){
    const top=obstacleTop(roof,x)+clearance;
    if(top<=maxY&&top>surface&&Math.abs(x-roof.x)<=roof.width&&Math.abs(z-roof.z)<=roof.depth)surface=top;
  }
  return surface;
}
const rcPayloads=createRcPayloads(scene,(from,to)=>{
  return to.y<=surfaceBelow(to.x,to.z,from.y,0)||
    blocksMotion(obstacles,from.x,from.z,to.x,to.y,to.z);
},impact=>{
  if(impact.distanceTo(position)<40)sound.impact(9);
});
const fallAcceleration=22;
const fallSpeedLimit=42;
let last=performance.now();
function tick(now){
  const dt=Math.min(.05,(now-last)/1000);
  last=now;
  if(indoors)wind.set(0,0,0);
  else wind.set(2.2+Math.sin(now*.0007)*1.8,0,Math.cos(now*.00053)*1.5);
  if(vehicle&&now-lastWindReadout>250){
    const compass=['N','NE','E','SE','S','SW','W','NW'];
    const directionIndex=Math.round(Math.atan2(wind.x,-wind.z)/(Math.PI/4));
    el('wind').textContent='Wind · '+wind.length().toFixed(1)+' m/s toward '+compass[(directionIndex+8)%8];
    lastWindReadout=now;
  }
  const gamepad=controllerInput();
  if(vehicle){
    if(gamepad.cameraPressed)toggleCamera();
    const drone=vehicle.kind==='drone';
    const plane=vehicle.kind==='plane';
    const clearance=plane?.27+(rcClearance-.27)*planeFlight.gear:drone?landingHeight:0;
    const lift=health>0&&vehicle.thrusters&&(keys.has(' ')||gamepad.action);
    const boost=health>0&&vehicle.thrusters&&(keys.has('shift')||gamepad.boost);
    const throttle=plane?mixed(gamepad.throttle,'w','s'):mixed(gamepad.drive,'w','s');
    const droneForward=mixed(gamepad.forward,'w','s');
    const strafe=mixed(gamepad.strafe,'d','a');
    const turn=mixed(gamepad.yaw,'arrowright','arrowleft');
    const climbInput=mixed(gamepad.vertical,'arrowup','arrowdown');
    if(drone&&health>0){
      if(gamepad.forward||gamepad.strafe||gamepad.yaw||gamepad.vertical){
        if(followTarget)stopFollowing();
        if(hovering)releaseHover();
      }else if(gamepad.actionPressed)toggleHover();
    }
    for(const flame of liftFlames)flame.visible=!!lift;
    for(const flame of boostFlames)flame.visible=!!boost;
    const easing=1-Math.exp(-dt*vehicle.response);
    if(drone&&(!health||collisionFall)){
      if(position.y>surfaceBelow(position.x,position.z,position.y,clearance)){
        velocity.y=Math.max(-fallSpeedLimit,velocity.y-fallAcceleration*dt);
        model.rotation.x+=dt*3;
        model.rotation.z+=dt*4;
      }else{
        velocity.set(0,0,0);
      }
    }else if(drone){
      if(spinRemaining>0){
        const turn=Math.min(spinRemaining,dt*9);
        yaw-=turn;
        spinRemaining-=turn;
      }else{
        if(!hovering)yaw-=turn*dt*1.7;
        stabilizedHeading=yaw;
      }
      if(landed){
        battery=Math.min(100,battery+dt*(vehicle.quickCharge?10:5));
        if(battery>=10)emergencyLanding=false;
        if(!emergencyLanding&&!hovering&&(climbInput>0||followTarget))landed=false;
      }else{
        const working=Boolean(droneForward||strafe||turn||climbInput);
        const load=working?1:.6;
        battery=Math.max(0,battery-dt*100*load/vehicle.batterySeconds);
        if(battery===0){
          emergencyLanding=true;
          stopFollowing('Follow mode ended · low battery.');
          hovering=false;
          el('hover').setAttribute('aria-pressed','false');
        }
      }
      wish.set(strafe,0,-droneForward);
      if(wish.lengthSq()>1)wish.normalize();
      wish.multiplyScalar(indoors?Math.min(9,vehicle.speed):vehicle.speed).applyAxisAngle(up,yaw);
      wish.y=climbInput*vehicle.climb*(climbInput<0?1.35:1);
      if(!landed){
        // GPS camera drones reject most of the gust. FPV craft keep more drift.
        const gust=(.35+position.y*.012)*(vehicle.windStabilizer?.4:vehicle.fpv?.84:.37);
        wish.addScaledVector(wind,gust);
      }
      if(landed||hovering)wish.set(0,0,0);
      else if(climbInput<0&&position.y<1.8){
        wish.x=wish.z=0;
        wish.y=climbInput*2;
      }
      if(emergencyLanding&&!landed)wish.set(0,-2,0);
      if(followTarget&&dt>0){
        const target=followTarget.pose();
        if(!target)stopFollowing('Follow target left the map.');
        else if(followTarget.destinationFlight){
          const guidance=guideDestinationFlight(followTarget.destinationFlight,position,velocity,vehicle.speed,vehicle.climb,now);
          if(guidance.arrived||guidance.blocked){
            stopFollowing(guidance.arrived?'Destination reached · hovering.':'Route blocked · hovering. Select a different spot or fly manually.');
            hovering=true;
            velocity.set(0,0,0);
            el('hover').setAttribute('aria-pressed','true');
          }else{
            wish.set(guidance.x,guidance.y,guidance.z);
            const status=guidance.phase+' · move manually to cancel';
            if(el('followStatus').textContent!==status)el('followStatus').textContent=status;
          }
        }else{
          if(target.yaw!==undefined){
            target.x+=Math.sin(target.yaw)*8;
            target.z+=Math.cos(target.yaw)*8;
            target.y=Math.max(5,target.y+3);
          }
          target.x=THREE.MathUtils.clamp(target.x,-cityLimit,cityLimit);
          target.z=THREE.MathUtils.clamp(target.z,-cityLimit,cityLimit);
          target.y=Math.min(target.y,48);
          if(followTarget.door&&Math.hypot(target.x-position.x,target.y-position.y,target.z-position.z)<.7){
            followTarget.throughDoor=true;
          }
          if(followTarget.throughDoor){
            wish.set((target.x-position.x)*3,(2-position.y)*3,-3);
          }else if(now>=(followTarget.routeAt??0)){
            followTarget.route=routeFollow(position,target,obstacles,48);
            followTarget.routeAt=now+190;
          }
          if(!followTarget.throughDoor&&followTarget.route){
            const next=movePilot(position,followTarget.route,obstacles,dt);
            wish.set(next.x-position.x,0,next.z-position.z).multiplyScalar(1/dt).clampLength(0,vehicle.speed);
            wish.y=THREE.MathUtils.clamp((next.y-position.y)/dt,-vehicle.climb,vehicle.climb);
          }else if(!followTarget.throughDoor)wish.set(0,0,0);
        }
        if(wish.lengthSq()>.25&&Math.hypot(wish.x,wish.z)>.3){
          const turn=Math.atan2(-wish.x,-wish.z)-yaw;
          yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*4);
          stabilizedHeading=yaw;
        }
      }
      velocity.lerp(wish,easing);
      if(hovering&&!emergencyLanding)velocity.set(0,0,0);
      model.rotation.x=spinRemaining>0?spinRemaining:THREE.MathUtils.lerp(model.rotation.x,landed||hovering?0:droneForward*-.22,easing);
      model.rotation.z=THREE.MathUtils.lerp(model.rotation.z,landed||hovering?0:(strafe+turn*.55)*-.27,easing);
      rotors.forEach(rotor=>rotor.rotation.y+=dt*(landed?0:42));
    }else if(plane){
      planeInput.throttle=throttle;
      planeInput.pitch=mixed(gamepad.pitch,'arrowdown','arrowup');
      planeInput.roll=mixed(gamepad.roll,'arrowright','arrowleft');
      planeInput.rudder=mixed(gamepad.rudder,'d','a');
      if(gamepad.gearChange!==null)usePlaneSystem('gear',typeof gamepad.gearChange==='boolean'?gamepad.gearChange:undefined);
      if(gamepad.lightChange!==null)usePlaneSystem('lights',typeof gamepad.lightChange==='boolean'?gamepad.lightChange:undefined);
      planeInput.flaps=gamepad.flaps||keys.has('f');
      flyPlane(planeFlight,vehicle,planeInput,velocity,wind,dt,!!health);
      landed=planeFlight.grounded;
      if(!landed&&el('raceStatus').textContent.startsWith('Runway ready.'))el('raceStatus').textContent='';
    }else{
      const brake=!vehicle.thrusters&&(keys.has(' ')||gamepad.action);
      const target=boost?vehicle.speed*1.7:brake?0:throttle*(throttle<0?vehicle.speed*.36:vehicle.speed);
      const braking=brake||!boost&&throttle*speed<0;
      const acceleration=boost?24:braking?24:throttle?8.5:3.1;
      speed+=THREE.MathUtils.clamp(target-speed,-acceleration*dt,acceleration*dt);
      const steer=position.y>.1?1:THREE.MathUtils.clamp(speed/7,-1,1);
      yaw-=mixed(gamepad.steer,'d','a')*dt*1.65*steer;
      const vertical=vehicle.thrusters
        ? THREE.MathUtils.clamp(velocity.y+(lift?18:-fallAcceleration)*dt,-fallSpeedLimit,19)
        : 0;
      velocity.set(-Math.sin(yaw)*speed,vertical,-Math.cos(yaw)*speed);
      wheels.forEach(wheel=>wheel.rotation.x-=speed*dt/.43);
    }
    lowerBound.set(indoors?-21:-cityLimit,clearance,indoors?-18:-cityLimit);
    upperBound.set(indoors?21:cityLimit,indoors?7.5:plane?rcCeiling:drone||vehicle.thrusters?48:0,indoors?18:cityLimit);
    proposed.copy(position).addScaledVector(velocity,dt).clamp(lowerBound,upperBound);
    if(proposed.x===lowerBound.x&&velocity.x<0||proposed.x===upperBound.x&&velocity.x>0)velocity.x=0;
    if(proposed.z===lowerBound.z&&velocity.z<0||proposed.z===upperBound.z&&velocity.z>0)velocity.z=0;
    const collisionObstacles=indoors?lobby.obstacles:drone?flightObstacles:obstacles;
    if(missionMode&&vehicle.avoidance&&avoidanceOn&&health&&!collisionFall&&!indoors){
      const lookAhead=.24;
      const aheadX=position.x+velocity.x*lookAhead;
      const aheadZ=position.z+velocity.z*lookAhead;
      if(blocksMotion(collisionObstacles,position.x,position.z,aheadX,proposed.y,position.z)){
        proposed.x=position.x;velocity.x=0;
      }
      if(blocksMotion(collisionObstacles,proposed.x,position.z,proposed.x,proposed.y,aheadZ)){
        proposed.z=position.z;velocity.z=0;
      }
    }
    const blockedX=proposed.x!==position.x&&blocksMotion(collisionObstacles,position.x,position.z,proposed.x,proposed.y,position.z);
    const nextX=blockedX?position.x:proposed.x;
    const blockedZ=proposed.z!==position.z&&blocksMotion(collisionObstacles,nextX,position.z,nextX,proposed.y,proposed.z);
    proposed.x=nextX;
    if(blockedZ)proposed.z=position.z;
    if(blockedX||blockedZ){
      const impactSpeed=Math.hypot(blockedX?velocity.x:0,blockedZ?velocity.z:0);
      if(drone&&!vehicle.bladeGuards&&health&&spinRemaining===0&&impactSpeed>2&&now-lastImpact>=450){
        spinRemaining=Math.PI*2;
      }
      damage((impactSpeed-2)*(plane?5:3),now);
      if(plane){
        planeFlight.airSpeed*=.4;
        velocity.y=Math.min(velocity.y,-3);
      }
      if(blockedX)velocity.x=0;
      if(blockedZ)velocity.z=0;
      speed*=.25;
    }
    if(drone&&velocity.y>0&&!indoors){
      const ceiling=obstacles.find(o=>o.walls&&position.y<o.height-.24&&proposed.y>=o.height-.5&&Math.abs(position.x-o.x)<o.width&&Math.abs(position.z-o.z)<o.depth);
      if(ceiling){proposed.y=Math.min(proposed.y,ceiling.height-.5);velocity.y=0;}
    }
    const surface=velocity.y<=0
      ? surfaceBelow(proposed.x,proposed.z,plane&&planeFlight.grounded?planeFlight.supportY+clearance+.3:position.y,clearance)
      : clearance;
    const touchingSurface=proposed.y<=surface;
    const wreckLanded=drone&&(!health||collisionFall)&&touchingSurface;
    if(plane&&planeFlight.grounded){
      followPlaneSurface(planeFlight,proposed,velocity,surface,clearance);
      landed=planeFlight.grounded;
    }else if(touchingSurface&&velocity.y<0){
      proposed.y=surface;
      if(plane){
        damage(groundPlane(planeFlight,velocity,surface-clearance),now);
        landed=true;
      }else if(drone){
        if(!landed&&!wreckLanded)sound.landing();
        landed=true;
        velocity.set(0,0,0);
      }
      velocity.y=0;
    }else if(proposed.y===upperBound.y&&velocity.y>0)velocity.y=0;
    const exit=indoors&&crossesDoor(position,proposed,lobbyBounds,false);
    const entrance=!indoors&&missionMode&&drone&&health&&entrances.find(door=>crossesDoor(position,proposed,door,true));
    position.copy(proposed);
    if(exit)leaveLobby();
    else if(entrance)enterLobby(entrance);
    if(wreckLanded){
      velocity.set(0,0,0);
      if(collisionFall){landed=true;collisionFall=false;}
    }
    model.position.copy(position);
    if(plane){
      model.quaternion.copy(planeFlight.attitude);
      planeAngles.setFromQuaternion(model.quaternion);
      yaw=planeAngles.y;
      animatePlane(model.userData.plane,planeFlight,dt,now);
    }else model.rotation.y=yaw;
    model.visible=!firstPerson;
    const terrainY=plane&&!landed&&health&&velocity.y<-.7
      ? Math.max(
        surfaceBelow(position.x,position.z,position.y,clearance),
        surfaceBelow(position.x+velocity.x*.8,position.z+velocity.z*.8,position.y,clearance)
      ):clearance;
    updateFlightAlert(flightAlert({
      kind:vehicle.kind,health,landed,plane:planeFlight,battery,emergencyLanding,collisionFall,
      height:Math.max(0,position.y-terrainY),verticalSpeed:velocity.y
    }),now);
    const groundSpeed=Math.hypot(velocity.x,velocity.z);
    const rotorSteer=drone&&!hovering?turn:0;
    sound.update(vehicle,groundSpeed,velocity.y,wind.length(),plane?planeFlight.throttle:Math.abs(drone?droneForward:throttle),Number(!!lift)+Number(!!boost),health>0&&(!drone||!landed&&!collisionFall),firstPerson,rotorSteer);
    if(now-lastFlightReadout>=100){
      lastFlightReadout=now;
      const kmh=Math.round(groundSpeed*3.6);
      if(plane){
        const state=!health?(landed?'Crashed':'Falling'):landed?(planeFlight.supportY>.5?'On rooftop':'On ground'):planeFlight.stalled?'STALL':1-2*(model.quaternion.x**2+model.quaternion.z**2)<0?'Inverted':'Flying';
        telemetry.textContent=Math.round(planeFlight.airSpeed*3.6)+' km/h airspeed · '+position.y.toFixed(1)+' m · '+state;
        el('flightPower').textContent=Math.round(planeFlight.throttle*100)+'% throttle'+(planeFlight.flaps>.1?' · Flaps down':'');
      }else telemetry.textContent=kmh+' km/h'+(drone||vehicle.thrusters?' · Altitude '+position.y.toFixed(1)+' m'+(drone&&!health?(wreckLanded?' · Crashed':' · Falling'):landed?' · Landed':hovering?' · Hover locked':''):'');
      if(!fpvInfo.hidden){
        el('fpvSpeed').textContent=(plane?planeFlight.airSpeed:groundSpeed).toFixed(1)+' m/s';
        el('fpvAltitude').textContent='H '+Math.max(0,position.y-clearance).toFixed(1)+' m';
        el('fpvDistance').textContent='D '+Math.round(Math.hypot(position.x-displayOrigin.x,position.z-displayOrigin.z))+' m';
        el('fpvPower').textContent=plane?'THR '+Math.round(planeFlight.throttle*100)+'%':Math.ceil(battery)+'% battery';
      }
      if(drone){
        const percent=Math.ceil(battery);
        const suffix=health&&emergencyLanding&&!landed?' · Emergency descent':health&&landed&&battery<100?' · Charging':'';
        if(batteryMeter.value!==percent)batteryMeter.value=percent;
        if(batteryValue.textContent!==percent+'%'+suffix)batteryValue.textContent=percent+'%'+suffix;
      }
    }
    if(raceStart!==null&&position.distanceTo(marker.position)<4){
      nextGate++;
      if(nextGate<routes[vehicle.kind].length)showGate();
      else{
        const elapsed=(now-raceStart)/1000;
        best[vehicle.name]=Math.min(best[vehicle.name]??Infinity,elapsed);
        clearCourse();
        el('raceStatus').textContent='Course finished in '+elapsed.toFixed(1)+' s · Session best '+best[vehicle.name].toFixed(1)+' s';
      }
    }
  }else sound.update(null,0,0,0,0,0,false,false);
  placeCamera(dt);
  camera.updateMatrixWorld();
  const yardView=!missionMode&&inBackyard(camera.position.x,camera.position.z);
  yardLighting+=(Number(yardView)-yardLighting)*Math.min(1,dt*3);
  const weather=updateWeather(environment,camera,now,dt,indoors);
  currentWeather=weather;
  scene.fog.density=.0019+yardLighting*.0048+weather.wet*.003+weather.storm*.002;
  scene.fog.color.copy(daytimeFog).lerp(rainFog,weather.wet).lerp(nightFog,weather.night);
  ambient.intensity=(2.1-yardLighting*.53)*(1-weather.night*.62)*(1-weather.wet*.24)+weather.flash*.34;
  sun.intensity=(2.7+yardLighting*.45)*(1-weather.night*.92)*(1-weather.wet*.72)+weather.flash*.65;
  sun.target.position.set(position.x,0,position.z);
  sun.position.copy(sunOffset).lerp(eveningSunOffset,yardLighting).add(sun.target.position);
  if(!indoors){
    updateTraffic((performance.timeOrigin+now)/1000);
    rcPayloads.update(dt);
    if(vehicle)mission?.update(now,dt,position,yaw,{hovering,grounded:landed,flyable:!!health&&!collisionFall});
  }
  updateSky(camera,yardLighting,weather);
  updateRcLights(vehicle?.kind==='plane'?planeFlight:null,position,weather.night*.83+weather.storm*.17);
  updatePeers(dt);
  if(vehicle)updateMinimap(now,networkPosition(),yaw,peers.values(),gates.visible?marker.position:null,
    followTarget?.destinationFlight?followTarget.pose():null);
  renderer.render(indoors?lobby.scene:scene,camera);
  requestAnimationFrame(tick);
}
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});
requestAnimationFrame(tick);

const playerId=pilotId;
const peers=new Map();
let presenceSequence=0;
const presenceUrl=(location.protocol==='file:'?'https://mywebsite-one-beta-41.vercel.app':'')+(missionMode?'/api/simulator-mission':'/api/simulator-presence');
addEventListener('pagehide',()=>{
  if(!navigator.onLine||(missionMode&&!mapNumber))return;
  // Release the existing slot; the server already accepts vehicle -1 as leaving.
  const {x,y,z}=networkPosition();
  void fetch(presenceUrl,{
    method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({id:playerId,sequence:++presenceSequence,vehicle:missionMode?8:-1,leave:missionMode,map:mapNumber,x,y,z,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw))})
  }).catch(()=>{});
});

function removePeer(id,peer){
  scene.remove(peer.model);
  peer.model.traverse(part=>{if(part.isMesh){part.geometry.dispose();part.material.dispose();}});
  peer.label.remove();
  peers.delete(id);
}
async function syncPeers(){
  if(document.hidden){
    setTimeout(syncPeers,1000);
    return;
  }
  if(!navigator.onLine){
    missionOnline=false;
    missionPlayers=[];
    for(const [id,peer] of peers)removePeer(id,peer);
    el('online').textContent='Offline · solo play';
    chat.disconnect('Chat is offline.');
    setTimeout(syncPeers,2000);
    return;
  }
  if(missionMode&&!vehicle&&!mapNumber){setTimeout(syncPeers,700);return;}
  const action=vehicle?missionActions[0]:null;
  const outgoing=vehicle?chat.outgoing():null;
  const sendingRun=vehicleRun;
  const canCollide=!indoors&&vehicle?.kind==='drone'&&health>0&&!collisionFall&&performance.now()-lastDroneCrash>6500;
  const {x,y,z}=networkPosition();
  try{
    const response=await fetch(presenceUrl,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:playerId,sequence:++presenceSequence,run:sendingRun,map:mapNumber,action,chat:outgoing,grounded:!!vehicle&&!indoors&&landed,selecting:missionMode&&!vehicle,pitch:model?.rotation.x??0,roll:model?.rotation.z??0,canCollide,custom:vehicle?.baseIndex!==undefined?{name:vehicle.name,paint:vehicle.paint,bladeGuards:!!vehicle.bladeGuards,fpv:!!vehicle.fpv,reinforced:!!vehicle.reinforced,motorBoost:!!vehicle.motorBoost}:null,vx:velocity.x,vy:velocity.y,vz:velocity.z,vehicle:vehicle?.baseIndex??(vehicle?vehicleSlots.indexOf(vehicle):missionMode?8:-1),x,y,z,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw))}),
      signal:AbortSignal.timeout(4500)
    });
    if(!response.ok)throw new Error('Connection unavailable');
    const result=await response.json();
    const pilots=missionMode?result.players.filter(player=>!player.selecting):null;
    const players=pilots?pilots.filter(player=>player.id!==playerId):result.peers;
    const {collision}=result;
    if(vehicle)chat.receive(result,missionMode?result.map:'normal',outgoing);
    if(missionMode){
      missionOnline=true;
      mapNumber=result.map;
      if(action)missionActions.shift();
      missionPlayers=players;
      myTeam=result.players.find(player=>player.id===playerId)?.team??null;
      botCount=result.bots;
      mission.syncBots(botCount,missionDrones[2],result.botOrders,pilots,playerId,mapNumber);
      if(result.message)el('missionStatus').textContent=result.message;
      if(el('missionTeams').open)renderTeams();
    }
    if(collision&&canCollide&&vehicle&&vehicleRun===sendingRun&&health>0){
      stopFollowing('Follow mode ended · drone collision.');
      const now=performance.now();
      lastDroneCrash=now;
      lastImpact=-Infinity;
      damage(30,now);
      collisionFall=true;
      mission?.drop(position,yaw);
      hovering=false;
      el('hover').setAttribute('aria-pressed','false');
      keys.clear();
      velocity.y=Math.min(velocity.y,0);
      if(health)el('raceStatus').textContent='Drone collision · 30 damage';
    }
    const active=new Set();
    for(const player of players){
      const base=vehicleSlots[player.vehicle];
      if(!base)continue;
      const signature=JSON.stringify([player.vehicle,player.custom??null]);
      const config=player.custom?{...base,modelName:base.name,...player.custom}:base;
      active.add(player.id);
      let peer=peers.get(player.id);
      if(peer&&!isNewerSnapshot(peer,player))continue;
      if(peer&&peer.signature!==signature){removePeer(player.id,peer);peer=null;}
      if(!peer){
        const label=document.createElement('span');
        label.className='peer-label';
        label.textContent=config.name;
        document.body.append(label);
        peer={signature,name:config.name,model:createModel(config,true),label,snapshots:[],sequence:0,seen:-1,rotors:[]};
        peer.model.traverse(part=>{if(part.userData.propeller)peer.rotors.push(part);});
        peer.model.position.set(player.x,player.y,player.z);
        peers.set(player.id,peer);
      }
      peer.model.userData.followName=config.name+' · '+player.id.slice(-4).toUpperCase();
      peer.label.textContent=peer.model.userData.followName+(player.team?' · '+player.team.name:'');
      receiveSnapshot(peer,player,performance.now());
      peer.grounded=player.grounded??player.y<=landingHeight+.1;
      peer.planarSpeed=Math.hypot(player.vx??0,player.vz??0);
    }
    for(const [id,peer] of peers)if(!active.has(id))removePeer(id,peer);
    el('online').textContent=(missionMode?'Mission map '+mapNumber+' · '+botCount+' AI · ':'')+active.size+' other '+(active.size===1?'player':'players')+' online';
  }catch{
    missionOnline=false;
    chat.disconnect('Chat is reconnecting…');
    el('online').textContent=missionMode?'Mission · Solo (multiplayer unavailable)':'Multiplayer unavailable';
  }finally{
    setTimeout(syncPeers,missionMode?850:250);
  }
}
const labelPosition=new THREE.Vector3();
function updatePeers(dt){
  for(const [id,peer] of peers){
    if(performance.now()-peer.received>18000){removePeer(id,peer);continue;}
    for(const rotor of peer.rotors)rotor.rotation.y+=peer.grounded?0:dt*42;
    const propeller=peer.model.userData.plane?.propeller;
    const pose=sampleMotion(peer.snapshots,performance.now(),propeller?peerPlaneAttitude:undefined);
    peer.model.position.set(pose.x,pose.y,pose.z);
    if(pose.attitude)peer.model.quaternion.copy(pose.attitude);
    else peer.model.rotation.set(pose.pitch,pose.yaw,pose.roll,'YXZ');
    if(propeller&&(!peer.grounded||peer.planarSpeed>1))propeller.rotation.z+=dt*54;
    labelPosition.copy(peer.model.position);
    labelPosition.y+=2.1;
    labelPosition.project(camera);
    peer.label.hidden=!!indoors||!vehicle||labelPosition.z<-1||labelPosition.z>1||Math.abs(labelPosition.x)>1||Math.abs(labelPosition.y)>1;
    if(!peer.label.hidden){
      peer.label.style.left=(labelPosition.x+1)*50+'%';
      peer.label.style.top=(1-labelPosition.y)*50+'%';
    }
  }
}
function renderTeams(){
  const pad=indoors?-1:landingCircle({...position,grounded:landed});
  const nearby=missionPlayers.filter(player=>pad>=0&&landingCircle(player)===pad&&player.team);
  const message=pad<0?'Land in a blue circle to create or join a team.'
    :myTeam?'Your team: '+myTeam.name:'Land with a teammate here, or create your own team.';
  el('teamStatus').textContent=message;
  el('leaveTeam').hidden=!myTeam;
  el('createTeam').hidden=pad<0;
  const signature=JSON.stringify(nearby.map(({id,team})=>[id,team.name]));
  if(signature===teamMenuSignature)return;
  teamMenuSignature=signature;
  el('teamPilots').replaceChildren(...nearby.map(player=>{
    const button=document.createElement('button');
    button.textContent='Join '+player.team.name+' · Pilot '+player.id.slice(0,4);
    button.onclick=()=>queueMissionAction({kind:'join',friend:player.id});
    return button;
  }));
}

if(missionMode){
  document.querySelector('#picker h1').textContent='Mission drones';
  mission=createMissionScene({scene,mesh,box,camera,canvas:renderer.domElement,createModel,obstacles,blocksMotion,
    cargoSurface:(x,z,y)=>surfaceBelow(x,z,y,.7),
    onStatus:message=>{el('missionStatus').textContent=message;}});
  function useCargo(event){
    if(!vehicle?.cargo||!health||collisionFall)return;
    if(indoors){
      el('missionStatus').textContent='Fly outside to use the cargo grapple.';
      return;
    }
    mission.pickup(event,position,yaw);
  }
  el('cargoAction').onclick=()=>useCargo(null);
  renderer.domElement.addEventListener('contextmenu',event=>{
    event.preventDefault();
    useCargo(event);
  });
  el('avoidance').onclick=()=>{
    avoidanceOn=!avoidanceOn;
    el('avoidance').textContent='Avoidance: '+(avoidanceOn?'On':'Off');
    el('avoidance').setAttribute('aria-pressed',String(avoidanceOn));
  };
  el('teamMenu').onclick=()=>{keys.clear();renderTeams();el('missionTeams').showModal();};
  el('closeTeams').onclick=()=>el('missionTeams').close();
  el('leaveTeam').onclick=()=>queueMissionAction({kind:'leaveTeam'});
  el('createTeam').onsubmit=event=>{
    event.preventDefault();
    if(!missionOnline){el('teamStatus').textContent='Team play requires a multiplayer connection.';return;}
    queueMissionAction({kind:'create',name:new FormData(event.target).get('teamName')});
  };
  function changeBots(change){
    if(missionOnline)queueMissionAction({kind:'bots',change});
    else{
      botCount=Math.max(0,Math.min(6,botCount+change));
      mission.setBots(botCount,missionDrones[2]);
    }
    el('missionStatus').textContent=change>0?'Adding an AI pilot.':'Removing an AI pilot.';
  }
  el('startMission').onclick=()=>{
    const kind=el('missionTask').value;
    if(indoors){el('interiorStatus').textContent='Fly through the cyan doorway to start a mission outside.';return;}
    if(!health||collisionFall){
      el('objectiveStatus').textContent='Reset your vehicle before starting a mission.';
      return;
    }
    if(kind==='cargo'&&!vehicle?.cargo){
      el('objectiveStatus').textContent='Choose Sapphire or install a cargo grapple in the workshop.';
      return;
    }
    mission.begin(kind,position,vehicle.speed);
  };
  el('addPilot').onclick=()=>changeBots(1);
  el('removePilot').onclick=()=>changeBots(-1);
  choose(missionDrones[0]);
}
void syncPeers();
}
