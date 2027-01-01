const range=210;
const left=14;
const width=132;

export function createFlightMap(canvas,{limit,avenues,streets,roofs,parks,runway,backyard,pads}){
  const context=canvas.getContext('2d');
  const layer=document.createElement('canvas');
  layer.width=layer.height=limit*2;
  const cartography=layer.getContext('2d');
  cartography.translate(limit,limit);
  cartography.fillStyle='#253943';
  cartography.fillRect(-limit,-limit,limit*2,limit*2);
  cartography.fillStyle='#17232e';
  for(const x of avenues)cartography.fillRect(x-5.5,-limit,11,2*limit);
  for(const z of streets)cartography.fillRect(-limit,z-5.5,2*limit,11);
  cartography.fillStyle='#31574a';
  for(const {x,z} of parks)cartography.fillRect(x-20,z-24,40,48);
  if(backyard)cartography.fillRect(backyard.x-79,backyard.z-90,158,180);
  if(runway){
    cartography.fillRect(runway.x-23.5,runway.z-87,47,174);
    cartography.fillStyle='#8b9ba1';
    cartography.fillRect(runway.x-6,runway.z-runway.length/2,12,runway.length);
  }
  cartography.fillStyle='#667986';
  for(const {x,z,width:halfWidth,depth} of roofs){
    if(halfWidth>=2.5&&depth>=2.5)cartography.fillRect(x-halfWidth,z-depth,halfWidth*2,depth*2);
  }
  cartography.fillStyle='#559da9';
  for(const [x,z] of pads)cartography.fillRect(x-4,z-4,8,8);

  const scale=width/range;
  const center=left+width/2;
  let lastDraw=-Infinity;
  return (now,position,yaw,peers,checkpoint)=>{
    if(canvas.hidden||now-lastDraw<65)return;
    lastDraw=now;
    context.setTransform(canvas.width/160,0,0,canvas.height/160,0,0);
    context.clearRect(0,0,160,160);
    context.fillStyle='#0c1b28';
    context.fillRect(0,0,160,160);
    context.save();
    context.beginPath();
    context.rect(left,left,width,width);
    context.clip();
    context.drawImage(layer,center-(position.x+limit)*scale,center-(position.z+limit)*scale,
      layer.width*scale,layer.height*scale);
    context.strokeStyle='#496677';
    context.lineWidth=.7;
    context.strokeRect(left+.5,left+.5,width-1,width-1);
    if(checkpoint){
      context.beginPath();
      context.arc(center+(checkpoint.x-position.x)*scale,center+(checkpoint.z-position.z)*scale,5,0,Math.PI*2);
      context.strokeStyle='#ffd17d';
      context.lineWidth=2;
      context.stroke();
    }
    context.fillStyle='#8fe9eb';
    for(const peer of peers){
      const point=peer.model.position;
      context.beginPath();
      context.arc(center+(point.x-position.x)*scale,center+(point.z-position.z)*scale,2.6,0,Math.PI*2);
      context.fill();
    }
    context.translate(center,center);
    context.rotate(-yaw);
    context.beginPath();
    context.moveTo(0,-8);
    context.lineTo(5,5);
    context.lineTo(0,3);
    context.lineTo(-5,5);
    context.closePath();
    context.strokeStyle='#0b1c24';
    context.lineWidth=2.6;
    context.stroke();
    context.fillStyle='#ffdc81';
    context.fill();
    context.restore();
    context.fillStyle='#e6f3ff';
    context.font='700 10px system-ui';
    context.textAlign='center';
    context.fillText('N',center,11);
  };
}
