const {previousPosition,dronesOverlap}=require('../lib/simulator-collision.cjs');
const {recordChat,messagesFrom,botReply}=require('../lib/simulator-chat.cjs');
const {getCache}=require('@vercel/functions');
const {landingCircle,missionLimit,missionPads}=require('../simulater/mission-map.js');
const cache=getCache({namespace:'ac-simulator-mission-v1'});
const roomSize=10;
const aliveFor=22_000;
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const rotation=value=>Number.isFinite(value)?Math.atan2(Math.sin(value),Math.cos(value)):0;
const cleanTeam=value=>typeof value==='string'?value.trim().slice(0,24):'';
let queue=Promise.resolve();

function roomResponse(index, room, now){
  const chat=messagesFrom([...room.players,{chat:room.botChat}],now);
  return {map:index,bots:room.bots,botOrders:room.botOrders,players:room.players.map(({chat,canCollide,collisionUntil,previousPosition,lastAction,lastActionMessage,...pilot})=>pilot),chat};
}

async function exchange(input){
  const now=Date.now();
  const preferred=Number.isInteger(input.map)&&input.map>=1&&input.map<=128?input.map:0;
  const candidates=Array.from({length:128},(_,index)=>index+1);
  if(preferred){candidates.splice(preferred-1,1);candidates.unshift(preferred);}
  for(const index of candidates){
    const key='map-'+index;
    const stored=await cache.get(key);
    const room=stored??{players:[],bots:0};
    room.players=room.players.filter(player=>now-player.seen<aliveFor);
    room.botOrders??={};
    for(const [bot,order] of Object.entries(room.botOrders)){
      if(!room.players.some(player=>player.id===order.pilotId))delete room.botOrders[bot];
    }
    const existing=room.players.find(player=>player.id===input.id);
    if(!existing&&input.leave)return roomResponse(index,room,now);
    if(!existing&&room.players.length>=roomSize)continue;
    if(existing&&input.sequence<=existing.sequence)return roomResponse(index,room,now);

    if(input.leave){
      room.players=room.players.filter(player=>player.id!==input.id);
      for(const [bot,order] of Object.entries(room.botOrders)){
        if(order.pilotId===input.id)delete room.botOrders[bot];
      }
    }else{
      const player={
        id:input.id,x:input.x,y:input.y,z:input.z,yaw:input.yaw,
        vehicle:input.vehicle,grounded:input.grounded===true,
        run:Number.isSafeInteger(input.run)&&input.run>=0?input.run:0,
        pitch:rotation(input.pitch),roll:rotation(input.roll),
        selecting:input.selecting===true,
        canCollide:input.selecting!==true&&input.canCollide===true,
        sequence:input.sequence,seen:now,team:existing?.team??null,
        custom:typeof input.custom?.name==='string'?{
          name:input.custom.name.slice(0,40),
          paint:Number.isInteger(input.custom.paint)&&input.custom.paint>=0&&input.custom.paint<=0xffffff?input.custom.paint:undefined,
          bladeGuards:input.custom.bladeGuards===true,fpv:input.custom.fpv===true,
          reinforced:input.custom.reinforced===true,motorBoost:input.custom.motorBoost===true
        }:null
      };
      player.previousPosition=previousPosition(player,existing);
      if(player.canCollide&&existing?.run===player.run&&existing.collisionUntil>now){
        player.collisionUntil=existing.collisionUntil;
      }
      let collision=!!player.collisionUntil;
      if(player.canCollide&&!collision){
        const other=room.players.find(peer=>peer.id!==player.id&&peer.canCollide
          &&!(peer.collisionUntil>now)&&now-peer.seen<3500
          &&(!player.grounded||!peer.grounded)&&dronesOverlap(player,peer));
        if(other){
          collision=true;
          player.collisionUntil=other.collisionUntil=now+6000;
        }
      }
      if(collision)player.canCollide=false;
      const mapChanged=preferred!==0&&preferred!==index;
      const chat=recordChat(existing?.chat,mapChanged?null:input.chat,player.id,now);
      player.chat=chat.history;
      const pad=player.selecting?-1:landingCircle(player);
      const actionId=typeof input.action?.id==='string'&&idPattern.test(input.action.id)?input.action.id:null;
      const repeated=!!actionId&&actionId===existing?.lastAction;
      const action=mapChanged||repeated?null:input.action;
      let message=mapChanged&&input.action?'Your map changed. Try that action again.':'';
      if(repeated&&!mapChanged)message=existing.lastActionMessage;
      if(action?.kind==='create'){
        const name=cleanTeam(action.name);
        if(pad<0||!name)message='Land in a circle and enter a team name.';
        else player.team={id:player.id,name};
      }else if(action?.kind==='join'){
        const friend=room.players.find(peer=>peer.id===action.friend&&peer.id!==player.id);
        if(pad<0||!friend?.team||landingCircle(friend)!==pad)message='Both pilots must be landed in the same circle.';
        else player.team=friend.team;
      }else if(action?.kind==='leaveTeam'){
        player.team=null;
      }else if(action?.kind==='bots'){
        const previous=room.bots;
        if(action.change===1||action.change===-1)room.bots=Math.max(0,Math.min(6,room.bots+action.change));
        if(room.bots<previous)delete room.botOrders[previous];
      }
      player.lastAction=action&&actionId?actionId:existing?.lastAction;
      player.lastActionMessage=action&&actionId?message:existing?.lastActionMessage;
      room.players=room.players.filter(peer=>peer.id!==player.id);
      room.players.push(player);
      const reply=botReply(chat.message,{
        botCount:room.bots,humanCount:room.players.filter(pilot=>!pilot.selecting).length,pilot:player,pads:missionPads,orders:room.botOrders,now
      });
      if(reply){
        room.botChat=[...(room.botChat??[]).slice(-11),reply.message];
        if(reply.task){
          if(reply.task.kind==='patrol')delete room.botOrders[reply.message.bot];
          else room.botOrders[reply.message.bot]=reply.task;
        }
      }
      await cache.set(key,room,{ttl:30});
      return {
        ...roomResponse(index,room,now),message,collision,chatAck:chat.ack,chatError:mapChanged&&input.chat?'Your map changed. Review the message before sending it again.':chat.error
      };
    }
    await cache.set(key,room,{ttl:30});
    return roomResponse(index,room,now);
  }
  return null;
}

module.exports=async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS')return res.status(204).end();
  if(req.method!=='POST')return res.status(405).json({error:'Use POST'});
  if(Number(req.headers?.['content-length'])>2048)return res.status(413).json({error:'Request too large'});
  let input;
  try{input=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'Invalid JSON'});}
  if(!input||!idPattern.test(input.id)||!Number.isSafeInteger(input.sequence)||
     ![input.x,input.y,input.z,input.yaw].every(Number.isFinite)||
     Math.abs(input.x)>missionLimit||Math.abs(input.z)>missionLimit||
     input.y<0||input.y>48||Math.abs(input.yaw)>Math.PI||
     ![8,13,14].includes(input.vehicle))return res.status(400).json({error:'Invalid pilot'});
  const operation=queue.then(()=>exchange(input));
  queue=operation.catch(()=>{});
  try{
    const result=await operation;
    return result?res.status(200).json(result):res.status(503).json({error:'No maps available'});
  }catch{return res.status(503).json({error:'Mission maps unavailable'});}
};
