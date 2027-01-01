const test=require('node:test');
const assert=require('node:assert/strict');
const alerts=import('../simulater/flight-alerts.js');

test('RC and drone warnings honor flight state and severity',async()=>{
  const {flightAlert}=await alerts;
  const plane={kind:'plane',health:100,height:7,verticalSpeed:-2,plane:{gearDown:false,stalled:false}};
  assert.equal(flightAlert(plane),'gear');
  assert.equal(flightAlert({...plane,verticalSpeed:-12}),'terrain');
  assert.equal(flightAlert({...plane,plane:{stalled:true}}),'stall');
  assert.equal(flightAlert({...plane,landed:true}),'');
  const drone={kind:'drone',health:100,battery:17};
  assert.equal(flightAlert(drone),'battery');
  assert.equal(flightAlert({...drone,emergencyLanding:true}),'emergency');
  assert.equal(flightAlert({...drone,collisionFall:true}),'');
});

test('stall sound ignores brief stalls, repeats on a timer, and stops on recovery',async()=>{
  const {createFlightAlertMonitor}=await alerts;
  const actions=[];
  const update=createFlightAlertMonitor(()=>{},alert=>actions.push(alert),()=>actions.push('stop'));
  update('stall',100);
  update('',300);
  assert.deepEqual(actions,[]);
  update('stall',500);
  update('stall',900);
  update('stall',1150);
  update('stall',3200);
  update('',3300);
  assert.deepEqual(actions,['stall','stall','stop']);
});
