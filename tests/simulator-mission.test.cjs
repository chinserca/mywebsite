const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const map=require('../simulater/mission-map.js');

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
