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
  runInNewContext(readFileSync(require.resolve('../api/simulator-mission.js'),'utf8'),{
    module,
    require:id=>id==='@vercel/functions'?{getCache:()=>({
      get:async key=>structuredClone(records.get(key)),
      set:async (key,value)=>records.set(key,structuredClone(value))
    })}:id==='../lib/simulator-chat.cjs'?require(id):map
  });
  return async (number,options={})=>{
    const id=number.toString(16).padStart(8,'0')+'-1234-1234-1234-123456789012';
    const req={method:'POST',body:{id,vehicle:8,sequence:1,x:-26,y:.42,z:10,yaw:0,grounded:true,...options}};
    const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};
    await module.exports(req,res);
    assert.equal(res.code,200);
    return {id,...res.data};
  };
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
