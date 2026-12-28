const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
function server(){
 const rows=new Map();let writes=0;let now=Date.now();const mod={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../api/simulator-presence.js'),'utf8'),{
  module:mod,require:id=>id!=='@vercel/functions'?require(id):({getCache:()=>({get:async key=>rows.get(key),set:async(key,value)=>{rows.set(key,structuredClone(value));writes++}})}),Date:{now:()=>now},JSON,Number,Math,Set,Array,Promise
 });
 return {
  get writes(){return writes},
  advance(ms){now+=ms;},
  async send(body){const res={setHeader(){},status(value){this.code=value;return this},json(value){this.body=value;return this}};await mod.exports({method:'POST',headers:{},body},res);assert.equal(res.code,200);return res.body;}
 };
}
const first={id:'12345678-1234-1234-1234-123456789012',x:0,y:.42,z:0,yaw:0,vehicle:2,sequence:1};
const observer={...first,id:'23456789-1234-1234-1234-123456789012'};
test('leaving a simulator releases the player without waiting for the heartbeat timeout',async()=>{
 const api=server();await api.send(first);
 assert.equal((await api.send(observer)).peers.length,1);
 await api.send({...first,vehicle:-1,sequence:2});
 assert.equal((await api.send(observer)).peers.length,0);
});
test('stationary sequence updates do not generate extra cache writes',async()=>{
 const api=server();await api.send(first);const count=api.writes;
 for(let sequence=2;sequence<20;sequence++)await api.send({...first,sequence});
 assert.equal(api.writes,count);
});
test('custom drones retain their name, camera and base identity in multiplayer',async()=>{
 const api=server();await api.send({...first,custom:{name:'Workshop Drone',paint:0x32b8a5,fpv:true,bladeGuards:true}});
 const peer=(await api.send(observer)).peers[0];
 assert.equal(peer.vehicle,2);assert.equal(peer.custom.name,'Workshop Drone');assert.equal(peer.custom.fpv,true);assert.equal(peer.custom.paint,0x32b8a5);
});
test('a delayed position packet cannot replace a newer player position',async()=>{
 const api=server();await api.send({...first,sequence:10,x:20});
 await api.send({...first,sequence:9,x:5});
 const peer=(await api.send(observer)).peers[0];
 assert.equal(peer.x,20);assert.equal(peer.sequence,10);
});
test('a delayed movement packet cannot resurrect a player who just left',async()=>{
 const api=server();await api.send({...first,sequence:10});
 await api.send({...first,sequence:12,vehicle:-1});
 await api.send({...first,sequence:11,x:5});
 assert.equal((await api.send(observer)).peers.length,0);
});
test('returning from a suspended page can rejoin with a newer sequence',async()=>{
 const api=server();await api.send({...first,sequence:10});
 await api.send({...first,sequence:11,vehicle:-1});
 await api.send({...first,sequence:12,x:30});
 assert.equal((await api.send(observer)).peers[0].x,30);
});
test('departure records do not reserve multiplayer capacity',async()=>{
 const api=server();await api.send(first);await api.send({...first,vehicle:-1,sequence:2});
 for(let i=1;i<=16;i++)await api.send({...first,id:i.toString(16).padStart(8,'0')+'-1234-1234-1234-123456789012'});
});
test('outdated packets cannot cause drone collision damage',async()=>{
 const api=server();await api.send({...first,sequence:10,x:100,y:5,canCollide:true});
 await api.send({...observer,y:5,canCollide:true});
 const result=await api.send({...first,sequence:9,y:5,canCollide:true});
 assert.equal(result.collision,false);
 assert.equal((await api.send({...observer,y:5,canCollide:true})).collision,false);
});

test('players remain visible beyond the old city boundary', async () => {
 const api=server();
 await api.send({...first,x:460,z:-460});
 const peer=(await api.send(observer)).peers[0];
 assert.equal(peer.x,460);
 assert.equal(peer.z,-460);
});

test('Normal pilots receive chat and retried messages appear only once',async()=>{
 const api=server();
 const chat={id:'aa234567-1234-1234-1234-123456789012',text:'  Ready to fly?  '};
 assert.equal((await api.send({...first,chat})).chatAck,chat.id);
 assert.equal((await api.send({...first,sequence:2,chat})).chatAck,chat.id);
 const remote=await api.send(observer);
 assert.equal(remote.chat.length,1);
 assert.equal(remote.chat[0].text,'Ready to fly?');
 assert.equal(remote.chat[0].pilotId,first.id);
 assert.match((await api.send({...first,sequence:3,chat:{...chat,id:observer.id}})).chatError,/Wait/);
});


test('a hovering drone can collide between stationary heartbeats without more cache writes',async()=>{
 const api=server();
 const hovering={...first,y:5,canCollide:true};
 await api.send(hovering);
 api.advance(6000);
 const writes=api.writes;
 await api.send({...hovering,sequence:2});
 assert.equal(api.writes,writes);
 const other={...observer,y:5,canCollide:true};
 assert.equal((await api.send(other)).collision,true);
 assert.equal((await api.send({...hovering,sequence:3})).collision,true);
});

test('old snapshots of a drone in motion do not cause invisible impacts',async()=>{
 const api=server();
 await api.send({...first,y:5,canCollide:true,vx:18});
 api.advance(6000);
 assert.equal((await api.send({...observer,y:5,canCollide:true})).collision,false);
});

test('Normal flight detects a crossing between position updates at the same altitude only',async()=>{
 for(const heightGap of [0,2]){
  const api=server();
  const flight={grounded:false,canCollide:true,y:9,z:0,run:1};
  await api.send({...first,...flight,x:-5,vx:40});
  await api.send({...observer,...flight,y:9+heightGap,z:-5,vz:40});
  api.advance(250);
  await api.send({...first,...flight,x:5,vx:40,sequence:2});
  const response=await api.send({...observer,...flight,y:9+heightGap,z:5,vz:40,sequence:2});
  assert.equal(response.collision,heightGap===0);
 }
});

test('both pilots can recover a collision result after a lost response',async()=>{
 const api=server();
 const flight={y:10,grounded:false,canCollide:true,run:1};
 await api.send({...first,...flight});
 assert.equal((await api.send({...observer,...flight})).collision,true);
 assert.equal((await api.send({...observer,...flight,x:8,sequence:2})).collision,true);
 assert.equal((await api.send({...first,...flight,x:-8,sequence:2})).collision,true);
 assert.equal((await api.send({...observer,...flight,x:20,sequence:3,run:2})).collision,false);
});
test('RC planes retain inverted attitude above the drone ceiling without triggering drone collisions',async()=>{
 const api=server();
 await api.send({...first,vehicle:16,y:65,roll:Math.PI,canCollide:true});
 const result=await api.send(observer);
 assert.equal(result.peers[0].vehicle,16);
 assert.equal(result.peers[0].y,65);
 assert.equal(result.peers[0].roll,Math.PI);
 await api.send({...first,vehicle:16,y:5,sequence:2,canCollide:true});
 assert.equal((await api.send({...observer,y:5,sequence:2,canCollide:true})).collision,false);
});
