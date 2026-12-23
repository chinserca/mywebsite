const test = require('node:test');
const assert = require('node:assert/strict');
const {blocksMotion, cameraClearance, obstacleTop} = require('../simulater/city-collision.js');

const wall = {x: 0, z: 0, width: 4, depth: 7, height: 20};

test('a drone overlapping the wall margin can back out', () => {
  assert.equal(blocksMotion([wall], 4.8, 0, 4.9, 10, 0), false);
  assert.equal(blocksMotion([wall], 4.8, 0, 4.7, 10, 0), true);
});

test('a wall stops inward movement while leaving the parallel axis open', () => {
  assert.equal(blocksMotion([wall], 5.1, 0, 4.9, 10, 0), true);
  assert.equal(blocksMotion([wall], 5.1, 0, 5.1, 10, 2), false);
  assert.equal(blocksMotion([wall], 5.1, 0, 4.9, 21, 0), false);
});

test('sloped roof collision follows the visible height', () => {
  const roof = {...wall, height: 23, gableBase: 20};
  assert.equal(obstacleTop(roof, 2), 21.5);
  assert.equal(blocksMotion([roof], 5.1, 0, 3.9, 22, 0), false);
});

test('descending beside a wall permits parallel movement inside its clearance margin', () => {
  assert.equal(blocksMotion([wall], 4.7, 0, 4.7, 21, 1), false);
  assert.equal(blocksMotion([wall], 4.7, 0, 4.7, 19, 1), false);
  assert.equal(blocksMotion([wall], 4.7, 0, 3.9, 19, 1), true);
});

test('a drone can enter a real doorway while the facade and lintel remain solid', () => {
  const {entranceWalls}=require('../simulater/city-collision.js');
  const walls=entranceWalls({x:0,z:0,width:8,depth:10,height:20});
  assert.equal(blocksMotion(walls,0,11.5,0,2,9.9),false);
  assert.equal(blocksMotion(walls,0,8,0,2,10.1),false);
  assert.equal(blocksMotion(walls,0,11.5,0,4.2,9.9),true);
  assert.equal(blocksMotion(walls,4,11.5,4,2,9.9),true);
  assert.equal(blocksMotion(walls,0,-11.5,0,2,-9.9),true);
});

test('entering and exiting the lobby requires crossing the open doorway',()=>{
  const {crossesDoor}=require('../simulater/city-collision.js');
  const room={x:0,z:0,depth:10};
  const street={x:0,y:2,z:10.5},inside={x:0,y:2,z:9.5};
  assert.ok(crossesDoor(street,inside,room,true));
  assert.ok(crossesDoor(inside,street,room,false));
  assert.equal(crossesDoor(street,inside,room,false),false);
  assert.equal(crossesDoor({...street,x:3},{...inside,x:3},room,true),false);
  assert.equal(crossesDoor({...street,y:4},{...inside,y:4},room,true),false);
});

test('follow navigation climbs early for low roofs and routes around tall towers',()=>{
  const {routeFollow}=require('../simulater/follow-route.js');
  const x={x:0,y:10,z:0},goal={x:40,y:10,z:0};
  const roof={x:20,z:0,width:4,depth:4,height:24};
  assert.deepEqual(routeFollow(x,goal,[roof],48),{...goal,y:26});
  const tall=routeFollow(x,goal,[{...roof,height:55}],48);
  assert.ok(Math.abs(tall.z)>6.5);
  assert.ok(tall.y<=48);
  assert.deepEqual(routeFollow(x,goal,[],48),goal);
});


test('a chase camera stops before a wall even when its desired position is beyond the wall',()=>{
 const start={x:6,y:10,z:0};
 const end={x:-6,y:10,z:0};
 const fraction=cameraClearance([wall],start,end);
 const cameraX=start.x+(end.x-start.x)*fraction;
 assert.ok(cameraX>=4.16&&cameraX<4.40);
});

test('a clear camera path over a roof or through a lobby door stays at full distance',()=>{
 assert.equal(cameraClearance([wall],{x:6,y:22,z:0},{x:-6,y:22,z:0}),1);
 const {entranceWalls}=require('../simulater/city-collision.js');
 const lobby=entranceWalls(wall);
 assert.equal(cameraClearance(lobby,{x:0,y:2,z:10},{x:0,y:2,z:5}),1);
 assert.ok(cameraClearance(lobby,{x:3,y:2,z:10},{x:3,y:2,z:5})<1);
});
