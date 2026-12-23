const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const map=require('../simulater/mission-map.js');

test('sprint clock starts after the first gate and rejects a late finish',()=>{
  const objective={kind:'sprint',checkpoints:[[0,12,0],[0,22,10]],index:0,remaining:45};
  assert.equal(map.advanceMission(objective,{x:0,y:0,z:0},50),undefined);
  assert.equal(objective.remaining,45);
  map.advanceMission(objective,{x:0,y:12,z:0},.05);
  assert.equal(objective.index,1);
  assert.equal(map.advanceMission(objective,{x:0,y:22,z:10},44),'complete');
  Object.assign(objective,{index:1,remaining:1});
  assert.equal(map.advanceMission(objective,{x:0,y:22,z:10},1),'expired');
});

test('relay requires continuous locked hover at each of its stations',()=>{
  const objective={kind:'relay',checkpoints:[[0,16,0],[0,25,10]],index:0,hold:0};
  const pilot={x:0,y:16,z:0,hovering:true,grounded:false};
  map.advanceMission(objective,pilot,4);
  map.advanceMission(objective,{...pilot,hovering:false},1);
  assert.equal(objective.hold,0);
  map.advanceMission(objective,pilot,map.signalHoldSeconds);
  assert.equal(objective.index,1);
  assert.equal(map.advanceMission(objective,{...pilot,y:25,z:10},map.signalHoldSeconds),'complete');
});

test('rescue requires landing inside the assigned circle at street level',()=>{
  const [x,z]=map.missionPads[0];
  const objective={kind:'rescue',checkpoints:[[x,.2,z]],index:0,hold:0};
  const pilot={x,y:.42,z,grounded:true};
  assert.equal(map.advanceMission(objective,{...pilot,y:12},3),undefined);
  assert.equal(map.advanceMission(objective,{...pilot,grounded:false},3),undefined);
  assert.equal(map.advanceMission(objective,{...pilot,x:x+6},3),undefined);
  assert.equal(map.advanceMission(objective,pilot,map.rescueHoldSeconds),'complete');
});

function startServer(){
  const records=new Map();
  const module={exports:null};
  let now=Date.now();
  runInNewContext(readFileSync(require.resolve('../api/simulator-mission.js'),'utf8'),{
    module,
    Date:{now:()=>now},
    require:id=>id==='@vercel/functions'?{getCache:()=>({
      get:async key=>structuredClone(records.get(key)),
      set:async (key,value)=>records.set(key,structuredClone(value))
    })}:id==='../simulater/mission-map.js'?map:require(id)
  });
  const send=async (number,options={})=>{
    const id=number.toString(16).padStart(8,'0')+'-1234-1234-1234-123456789012';
    const req={method:'POST',body:{id,vehicle:8,sequence:1,x:-26,y:.42,z:10,yaw:0,grounded:true,...options}};
    const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};
    await module.exports(req,res);
    assert.equal(res.code,200);
    return {id,...res.data};
  };
  send.advanceTime=ms=>{now+=ms;};
  return send;
}

test('the eleventh pilot is put into a separate map and stays there',async()=>{
  const send=startServer();
  const arrivals=await Promise.all(Array.from({length:11},(_,index)=>send(index)));
  assert.equal(arrivals[9].players.length,10);
  assert.equal(arrivals[10].map,2);
  assert.equal(arrivals[10].players.length,1);
  await send(0,{map:1,sequence:2,leave:true});
  assert.equal((await send(10,{map:2,sequence:2})).map,2);
});

test('a teammate must be landed in the same circle',async()=>{
  const send=startServer();
  const leader=await send(0,{action:{kind:'create',name:'Cloud Patrol'}});
  const join={kind:'join',friend:leader.id};
  const away=await send(1,{x:40,action:join});
  assert.match(away.message,/same circle/);
  assert.equal(away.players.find(p=>p.id===away.id).team,null);
  const landed=await send(1,{map:1,sequence:2,action:join});
  assert.equal(landed.players.find(p=>p.id===landed.id).team.name,'Cloud Patrol');
});

test('AI pilot counts are shared within a map and can be removed',async()=>{
  const send=startServer();
  await send(0,{action:{kind:'bots',change:1}});
  assert.equal((await send(1)).bots,1);
  assert.equal((await send(1,{sequence:2,action:{kind:'bots',change:-1}})).bots,0);
});

test('Mission chat is delivered inside its map and never to the overflow map',async()=>{
 const send=startServer();
 const chat={id:'aa234567-1234-1234-1234-123456789012',text:'Meet at the pad'};
 assert.equal((await send(0,{chat})).chatAck,chat.id);
 assert.equal((await send(1)).chat[0].text,chat.text);
 for(let index=2;index<10;index++)await send(index);
 const overflow=await send(10);
 assert.equal(overflow.map,2);
 assert.equal(overflow.chat.length,0);
});

test('patrol pilots reply once to addressed chat and share the reply in the map',async()=>{
  const send=startServer();
  await send(0,{action:{kind:'bots',change:1}});
  const chat={id:'ab234567-1234-1234-1234-123456789012',text:'@AI how do I recharge my battery?'};
  const first=await send(1,{chat});
  assert.equal(first.chatAck,chat.id);
  assert.deepEqual(Array.from(first.chat,message=>message.id),[chat.id,'bot:'+chat.id]);
  assert.equal(first.chat[1].bot,1);
  assert.match(first.chat[1].text,/Land somewhere clear/);
  assert.equal((await send(0,{sequence:2})).chat[1].text,first.chat[1].text);
  assert.equal((await send(1,{sequence:2,chat})).chat.filter(message=>message.bot).length,1);
  const pilotChat={id:'ab234567-1234-1234-1234-123456789013',text:'Hi, meet me at the pad'};
  assert.equal((await send(0,{sequence:3,chat:pilotChat})).chat.filter(message=>message.bot).length,1);
});

test('an addressed flight order changes the shared pilot task and patrol clears it',async()=>{
 const send=startServer();
 await send(0,{action:{kind:'bots',change:1}});
 await send(0,{sequence:2,action:{kind:'bots',change:1}});
 const command=(number,text)=>({id:'ae234567-1234-1234-1234-00000000000'+number,text});
 const follow=await send(1,{chat:command(1,'@Beacon2 could you follow me?')});
 assert.equal(follow.botOrders[2].kind,'follow');
 assert.equal(follow.botOrders[2].pilotId,follow.id);
 assert.match(follow.chat.at(-1).text,/Following you/);
 assert.equal((await send(0,{sequence:3})).botOrders[2].kind,'follow');
 send.advanceTime(1600);
 const hold=await send(1,{sequence:2,chat:command(2,'@AI hold position')});
 assert.equal(hold.botOrders[2].kind,'hold');
 send.advanceTime(1600);
 const land=await send(1,{sequence:3,chat:command(3,'@AI land at pad 3')});
 assert.equal(land.botOrders[2].kind,'land');
 assert.equal(land.botOrders[2].pad,2);
 send.advanceTime(1600);
 const invalid=await send(1,{sequence:4,chat:command(4,'@AI scout pad 99')});
 assert.equal(invalid.botOrders[2].kind,'land');
 assert.match(invalid.chat.at(-1).text,/landing pad from 1 to 9/);
 send.advanceTime(1600);
 const scout=await send(1,{sequence:5,chat:command(5,'@AI scout pad 3')});
 assert.equal(scout.botOrders[2].kind,'scout');
 send.advanceTime(1600);
 const patrol=await send(1,{sequence:6,chat:command(6,'@AI resume patrol')});
 assert.equal(patrol.botOrders[2],undefined);
 send.advanceTime(1600);
 assert.equal((await send(1,{sequence:7,chat:command(7,'Can you follow me?')})).botOrders[1],undefined);
 assert.equal((await send(1,{sequence:8,chat:command(8,'@AI follow me')})).chatError!==undefined,true);
 send.advanceTime(1600);
 assert.equal((await send(1,{sequence:9,chat:command(9,'@AI follow me')})).botOrders[1].kind,'follow');
 await send(1,{sequence:10,leave:true});
 assert.equal((await send(0,{sequence:4})).botOrders[1],undefined);
});

test('AI flight follows behind, holds, and climbs over an obstacle before landing',()=>{
 const follow=map.pilotDestination(0,{kind:'follow'},{x:0,y:10,z:0,yaw:0},0);
 assert.deepEqual(follow,{x:0,y:14,z:8});
 assert.equal(map.pilotDestination(0,{kind:'hold'},null,0),null);
 const target=map.pilotDestination(0,{kind:'land',pad:0},null,0);
 const obstacles=[{x:target.x-10,z:target.z,width:2,depth:2,height:28}];
 let position={x:target.x-20,y:10,z:target.z};
 for(let frame=0;frame<600;frame++){
  position=map.movePilot(position,target,obstacles,1/60);
  if(Math.abs(position.x-obstacles[0].x)<=3)assert.ok(position.y>=30);
 }
 assert.ok(Math.hypot(position.x-target.x,position.y-target.y,position.z-target.z)<.001);
});

test('a midair Mission collision reaches both pilots, can be retried, and clears on respawn',async()=>{
 const send=startServer();
 const flight={grounded:false,canCollide:true,y:12,run:1};
 await send(0,flight);
 assert.equal((await send(1,{...flight,x:-25})).collision,true);
 assert.equal((await send(0,{...flight,sequence:2})).collision,true);
 assert.equal((await send(0,{...flight,sequence:3})).collision,true);
 assert.equal((await send(0,{...flight,sequence:4,canCollide:false})).collision,false);

 await send(2,{...flight,x:20});
 assert.equal((await send(3,{...flight,x:21})).collision,true);
 assert.equal((await send(2,{...flight,sequence:2,run:2,x:30})).collision,false);
});

test('landed drones do not collide and a stale leave cannot remove a current pilot',async()=>{
 const send=startServer();
 const landed={canCollide:true};
 await send(0,{...landed,sequence:2});
 assert.equal((await send(1,landed)).collision,false);
 assert.equal((await send(0,{leave:true})).players.length,2);
});

test('a pilot changing vehicles keeps their team but cannot be collided with',async()=>{
 const send=startServer();
 const leader=await send(0,{action:{kind:'create',name:'Cloud Patrol'}});
 await send(0,{sequence:2,y:12,selecting:true,canCollide:true});
 const other=await send(1,{x:-25,y:12,grounded:false,canCollide:true});
 assert.equal(other.collision,false);
 assert.equal(other.players.find(p=>p.id===leader.id).selecting,true);
 const rejoined=await send(0,{sequence:3});
 const pilot=rejoined.players.find(p=>p.id===leader.id);
 assert.equal(pilot.selecting,false);
 assert.equal(pilot.team.name,'Cloud Patrol');
});

test('a queued chat message and team action stay out of a different Mission map',async()=>{
 const send=startServer();
 for(let index=0;index<10;index++)await send(index);
 const moved=await send(10,{
   map:1,
   chat:{id:'a1234567-1234-1234-1234-123456789012',text:'Message for map 1'},
   action:{kind:'create',name:'Map 1 team'}
 });
 assert.equal(moved.map,2);
 assert.equal(moved.chat.length,0);
 assert.match(moved.chatError,/map changed/);
 assert.equal(moved.players[0].team,null);
});

test('retrying a Mission button action after a lost response does not apply it twice',async()=>{
 const send=startServer();
 const add={kind:'bots',change:1,id:'a1234567-1234-1234-1234-123456789012'};
 assert.equal((await send(0,{action:add})).bots,1);
 assert.equal((await send(0,{sequence:2,action:add})).bots,1);
 const newAdd={...add,id:'a1234567-1234-1234-1234-123456789013'};
 assert.equal((await send(0,{sequence:3,action:newAdd})).bots,2);
});

test('fast drones crossing between Mission updates both register the collision',async()=>{
 const send=startServer();
 const flight={grounded:false,canCollide:true,y:12,run:1};
 await send(0,{...flight,x:-8,z:0});
 await send(1,{...flight,x:0,z:-8});
 send.advanceTime(850);
 const a=await send(0,{...flight,x:8,z:0,sequence:2});
 const b=await send(1,{...flight,x:0,z:8,sequence:2});
 assert.equal(a.collision,false);
 assert.equal(b.collision,true);
 assert.equal((await send(0,{...flight,x:8,z:0,sequence:3})).collision,true);
});
