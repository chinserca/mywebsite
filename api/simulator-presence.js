const {previousPosition,dronesOverlap}=require('../lib/simulator-collision.cjs');
const {recordChat,messagesFrom}=require('../lib/simulator-chat.cjs');
const {getCache}=require('@vercel/functions');
const cache=getCache({namespace:'mywebsite-simulator-presence-v1'});
const slotCount=16;
const nonDrones=new Set([0,4,15,16]);
const fixedWing=new Set([15,16]);
const lifetime=18;
const heartbeatInterval=8000;
const cityLimit=460;
const slots=Array.from({length:slotCount},(_,i)=>'player-'+i);
const collisionKey=({id,run})=>'collision-'+id+'-'+(run??0);
const isGrounded=player=>player.grounded??player.y<=.65;
const collisionFreshness=player=>Math.hypot(player.vx??0,player.vy??0,player.vz??0)<.1
 ?heartbeatInterval+1000:3500;
function customDrone(value){
 if(!value||typeof value.name!=='string')return null;
 const name=value.name.slice(0,60);
 const result={name};
 if(Number.isInteger(value.paint)&&value.paint>=0&&value.paint<=0xffffff)result.paint=value.paint;
 for(const key of ['bladeGuards','fpv','reinforced','motorBoost'])result[key]=value[key]===true;
 return result;
}
const speedComponent=value=>Number.isFinite(value)?Math.max(-100,Math.min(100,value)):0;

function validPosition(value){
 if(!value||typeof value.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value.id))return false;
 const {x,y,z,yaw,vehicle}=value;
 return Number.isInteger(vehicle)&&(vehicle>=-1&&vehicle<14||fixedWing.has(vehicle))&&[x,y,z,yaw].every(Number.isFinite)
  &&Math.abs(x)<=cityLimit&&Math.abs(z)<=cityLimit&&y>=0&&y<=(fixedWing.has(vehicle)?120:48)&&Math.abs(yaw)<=Math.PI;
}

module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method!=='POST')return res.status(405).json({error:'Use POST'});
 if(Number(req.headers['content-length'])>2048)return res.status(413).json({error:'Position too large'});
 let input;
 try{input=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{
  return res.status(400).json({error:'Invalid JSON'});
 }
 if(!validPosition(input))return res.status(400).json({error:'Invalid position'});
 const {id,x,y,z,yaw,vehicle}=input;
 const run=Number.isSafeInteger(input.run)&&input.run>=0?input.run:0;
 const grounded=typeof input.grounded==='boolean'?input.grounded:y<=.65;
 const pitch=Number.isFinite(input.pitch)?Math.atan2(Math.sin(input.pitch),Math.cos(input.pitch)):0;
 const roll=Number.isFinite(input.roll)?Math.atan2(Math.sin(input.roll),Math.cos(input.roll)):0;
 const sequence=Number.isSafeInteger(input.sequence)&&input.sequence>=0?input.sequence:0;
 const player={id,x,y,z,yaw,pitch,roll,vehicle,run,sequence,grounded,custom:nonDrones.has(vehicle)?null:customDrone(input.custom),vx:speedComponent(input.vx),vy:speedComponent(input.vy),vz:speedComponent(input.vz),canCollide:input.canCollide===true,seen:Date.now()};
 try{
  // Retain departure sequence numbers while leaving their slots available to others.
  const records=(await Promise.all(slots.map(key=>cache.get(key))))
   .map(value=>validPosition(value)&&Number.isFinite(value.seen)&&player.seen-value.seen<lifetime*1000?value:null);
  const active=records.map(value=>value&&value.vehicle>=0?value:null);
  let slot=records.findIndex(value=>value?.id===id);
  if(slot===-1&&vehicle>=0){
   const start=parseInt(id.slice(0,8),16)%slotCount;
   for(let offset=0;offset<slotCount;offset++){
    const i=(start+offset)%slotCount;
    if(!active[i]){slot=i;break;}
   }
  }
  if(slot===-1&&vehicle>=0)return res.status(503).json({error:'World is full'});
  const previous=records[slot];
  const outdated=sequence>0&&previous?.sequence>0&&sequence<=previous.sequence;
  const chat=recordChat(previous?.chat,slot>=0&&vehicle>=0&&!outdated?input.chat:null,id,player.seen);
  player.chat=chat.history;
  const unchanged=previous&&Object.keys(player).every(key=>key==='seen'||key==='sequence'||JSON.stringify(player[key])===JSON.stringify(previous[key]));
  const heartbeatDue=!previous||player.seen-previous.seen>=heartbeatInterval;
  player.previousPosition=previousPosition(player,previous);
  if(slot>=0&&!outdated&&(!unchanged||heartbeatDue))await cache.set(slots[slot],player,{ttl:lifetime});
  const peers=active.filter(value=>value&&value.id!==id&&value.vehicle>=0)
   .map(({id,x,y,z,yaw,pitch,roll,vehicle,custom,vx,vy,vz,grounded,seen,sequence,run})=>({id,x,y,z,yaw,pitch,roll,vehicle,custom,vx,vy,vz,grounded,seen,sequence,run}));
  let collision=false;
  if(!outdated&&vehicle>=0&&!nonDrones.has(vehicle)&&input.canCollide===true){
   collision=Boolean(await cache.get(collisionKey(player)));
   if(!collision){
    const other=active.find(peer=>peer&&peer.id!==id&&peer.canCollide&&!nonDrones.has(peer.vehicle)
     &&player.seen-peer.seen<collisionFreshness(peer)&&(!isGrounded(player)||!isGrounded(peer))
     &&dronesOverlap(player,peer));
    if(other){
     collision=true;
     // The initiating pilot also needs the result if the first response is lost.
     await Promise.all([player,other].map(pilot=>cache.set(collisionKey(pilot),true,{ttl:6})));
    }
   }
  }
  const chatPlayers=active.filter(peer=>peer&&peer.id!==id);
  if(vehicle>=0&&slot>=0)chatPlayers.push(outdated?previous:player);
  return res.status(200).json({peers,collision,chat:messagesFrom(chatPlayers,player.seen),chatAck:chat.ack,chatError:chat.error});
 }catch{
  return res.status(503).json({error:'World unavailable'});
 }
};
