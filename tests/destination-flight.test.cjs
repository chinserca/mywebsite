const test=require('node:test');
const assert=require('node:assert/strict');
const {destinationAltitude,planDestinationFlight,guideDestinationFlight}=require('../simulater/destination-flight.js');

const wall=(x,z,width,depth,height)=>({x,z,width,depth,height});
const start={x:-25,y:.42,z:0};
const destination={x:30,y:7,z:0};

test('map navigation climbs before crossing a low roof and descends over the destination',()=>{
  const route=planDestinationFlight(start,destination,[wall(0,0,5,5,28)],50);
  assert.deepEqual(route.points.map(({x,y,z})=>[x,y,z]),[[-25,31,0],[30,31,0],[30,7,0]]);
});

test('map navigation plans around consecutive tall buildings instead of switching directions at each wall',()=>{
  const towers=[wall(-6,0,5,14,56),wall(9,11,6,14,59)];
  const route=planDestinationFlight(start,destination,towers,50);
  assert(route.points.some(({z})=>z<-16.8));
  assert.equal(route.points.at(-1).x,destination.x);
  assert(route.points.every(({y})=>y<=48));
});

test('targets over the ceiling and fully blocked routes are rejected',()=>{
  assert.equal(destinationAltitude(destination,[wall(30,0,4,4,56)]),59.5);
  assert.equal(planDestinationFlight(start,{...destination,y:59.5},[],50),null);
  assert.equal(planDestinationFlight(start,destination,[wall(0,0,5,49,57)],50),null);
});

test('guidance brakes into the waypoint, hovers after arrival and aborts if movement stalls',()=>{
  const route=planDestinationFlight(start,destination,[],50);
  const still={x:0,y:0,z:0};
  const climbing=guideDestinationFlight(route,start,still,26,12,0);
  assert.equal(climbing.x,0);
  assert(climbing.y>0);
  const overStart={...start,y:18};
  const cruise=guideDestinationFlight(route,overStart,still,26,12,5000);
  assert(cruise.x>5);
  const near={...destination,x:29,y:18};
  assert(guideDestinationFlight(route,near,still,26,12,8000).x<cruise.x);
  assert(guideDestinationFlight(route,{...destination,y:18},still,26,12,8600).y<0);
  assert.deepEqual(guideDestinationFlight(route,destination,still,26,12,12000),{arrived:true});
  const blocked=planDestinationFlight(start,destination,[],50);
  guideDestinationFlight(blocked,start,still,26,12,0);
  assert.deepEqual(guideDestinationFlight(blocked,start,still,26,12,6500),{blocked:true});
});
