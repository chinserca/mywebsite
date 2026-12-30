const test=require('node:test');
const assert=require('node:assert/strict');
const {Vector3}=require('three');

const flight=import('../simulater/rc-flight.js');
const neutral={throttle:0,pitch:0,roll:0,rudder:0,flaps:false};
const dt=1/60;
const calm=new Vector3();

function advance(flyPlane,plane,config,velocity,seconds,input){
  for(let frame=0;frame<Math.round(seconds/dt);frame++)flyPlane(plane,config,input,velocity,calm,dt,true);
}

test('both RC models need airspeed and elevator to lift off',async()=>{
  const {flyPlane,newPlaneFlight,rcPlanes}=await flight;
  for(const config of rcPlanes){
    const plane=newPlaneFlight();
    const velocity=new Vector3();
    advance(flyPlane,plane,config,velocity,1,{...neutral,pitch:1});
    assert(plane.grounded);
    advance(flyPlane,plane,config,velocity,4,{...neutral,throttle:1});
    assert(plane.grounded);
    assert(plane.airSpeed>config.stallSpeed);
    advance(flyPlane,plane,config,velocity,.3,{...neutral,pitch:1});
    assert(!plane.grounded);
    assert(velocity.y>0);
  }
});

test('a released arrow centers the ailerons while the aircraft stays inverted',async()=>{
  const {flyPlane,newPlaneFlight,rcPlanes}=await flight;
  const config=rcPlanes[1];
  const plane=newPlaneFlight();
  Object.assign(plane,{grounded:false,airSpeed:26,throttle:.7});
  const velocity=new Vector3(0,0,-26);
  advance(flyPlane,plane,config,velocity,Math.PI/config.rollRate,{...neutral,roll:1,flaps:true});
  advance(flyPlane,plane,config,velocity,.6,neutral);
  assert(Math.abs(plane.roll)<.001);
  assert(plane.flaps<.001);
  assert.equal(plane.throttle,.7);
  assert(new Vector3(0,1,0).applyQuaternion(plane.attitude).y<-.95);
  assert(velocity.length()>config.stallSpeed);
});

test('the aircraft can pitch through vertical and recover after releasing the elevator',async()=>{
  const {flyPlane,newPlaneFlight,rcPlanes}=await flight;
  const config=rcPlanes[1];
  const plane=newPlaneFlight();
  Object.assign(plane,{grounded:false,airSpeed:30,throttle:.9});
  const velocity=new Vector3(0,0,-30);
  advance(flyPlane,plane,config,velocity,Math.PI/config.pitchRate,{...neutral,pitch:1});
  advance(flyPlane,plane,config,velocity,.5,neutral);
  const nose=new Vector3(0,0,-1).applyQuaternion(plane.attitude);
  assert(nose.z>.95);
  assert(Math.abs(plane.pitch)<.001);
});

test('a gentle landing is safe and an inverted ground strike causes damage',async()=>{
  const {groundPlane,newPlaneFlight}=await flight;
  const plane=newPlaneFlight();
  const velocity=new Vector3(0,-1,-12);
  assert.equal(groundPlane(plane,velocity),0);
  plane.attitude.setFromAxisAngle(new Vector3(0,0,1),Math.PI);
  velocity.set(0,-5,-12);
  assert(groundPlane(plane,velocity)>100);
  assert.equal(velocity.lengthSq(),0);
  assert(plane.grounded);
});

test('landing gear retracts in flight and a wheels-up touchdown damages the airframe',async()=>{
  const {flyPlane,groundPlane,newPlaneFlight,rcPlanes}=await flight;
  const plane=newPlaneFlight();
  const velocity=new Vector3(0,0,-18);
  Object.assign(plane,{grounded:false,airSpeed:18,throttle:.5,gearDown:false});
  assert.equal(plane.gear,1);
  advance(flyPlane,plane,rcPlanes[0],velocity,.7,neutral);
  assert.equal(plane.gear,0);
  velocity.set(0,-1,-12);
  assert(groundPlane(plane,velocity)>0);
  assert.equal(plane.throttle,0);
  plane.gearDown=true;
  advance(flyPlane,plane,rcPlanes[0],velocity,.7,neutral);
  assert.equal(plane.gear,1);
});

test('an RC plane rolling off a roof loses ground support and descends',async()=>{
  const {followPlaneSurface,flyPlane,groundPlane,newPlaneFlight,rcClearance,rcPlanes}=await flight;
  const plane=newPlaneFlight();
  const velocity=new Vector3(0,-1,-4);
  const roof=31;
  groundPlane(plane,velocity,roof);
  const proposed=new Vector3(0,roof+rcClearance,0);
  followPlaneSurface(plane,proposed,velocity,roof+rcClearance,rcClearance);
  assert(plane.grounded);
  assert.equal(proposed.y,roof+rcClearance);
  followPlaneSurface(plane,proposed,velocity,rcClearance,rcClearance);
  assert(!plane.grounded);
  assert(velocity.y<0);
  assert.equal(proposed.y,roof+rcClearance);
  advance(flyPlane,plane,rcPlanes[1],velocity,.2,neutral);
  assert(velocity.y<-.65);
});

test('extending the wheels on a roof adjusts the plane height without losing support',async()=>{
  const {followPlaneSurface,newPlaneFlight,rcClearance}=await flight;
  const plane=newPlaneFlight();
  plane.supportY=18;
  const proposed=new Vector3(0,18.27,0);
  followPlaneSurface(plane,proposed,new Vector3(),18+rcClearance,rcClearance);
  assert.deepEqual([plane.grounded,plane.supportY,proposed.y],[true,18,18+rcClearance]);
});
