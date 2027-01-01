const range=210;
const left=14;

export function createFlightMap(canvas,{limit,avenues,streets,roofs,parks,runway,backyard,pads},actions){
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

  const dialog=document.getElementById('flightMapDialog');
  const big=document.getElementById('expandedFlightMap');
  const overview=big.getContext('2d');
  const status=document.getElementById('mapSelectionStatus');
  const preview=document.getElementById('mapPreview');
  const fly=document.getElementById('flyToMapPoint');
  const townSize=limit*2;
  const initialRange=townSize;
  const minimumRange=75;
  const view={x:0,z:0,range:initialRange};
  let selected=null, selectionMessage='', drag=null, latest=null, lastDraw=-Infinity, lastMapDraw=-Infinity;

  function clampView(){
    const edge=Math.max(0,limit-view.range/2);
    view.x=Math.max(-edge,Math.min(edge,view.x));
    view.z=Math.max(-edge,Math.min(edge,view.z));
  }

  function screenPoint(event){
    const rect=big.getBoundingClientRect();
    return {x:(event.clientX-rect.left)/rect.width-.5,z:(event.clientY-rect.top)/rect.height-.5};
  }

  function zoom(factor,anchor={x:0,z:0}){
    const next=Math.max(minimumRange,Math.min(initialRange,view.range*factor));
    view.x+=anchor.x*(view.range-next);
    view.z+=anchor.z*(view.range-next);
    view.range=next;
    clampView();
    drawOverview();
  }

  function select(point){
    selected={x:Math.max(-limit,Math.min(limit,view.x+point.x*view.range)),
      z:Math.max(-limit,Math.min(limit,view.z+point.z*view.range))};
    preview.hidden=false;
    actions.preview(selected,preview);
    selectionMessage='';
    showSelection();
    drawOverview();
  }

  function showSelection(){
    const unavailable=selected?actions.unavailable(selected):'';
    fly.disabled=!selected||!!unavailable;
    const text=unavailable||selectionMessage||(selected
      ? 'Selected location · '+Math.round(Math.hypot(selected.x-latest.position.x,selected.z-latest.position.z))+' m away'
      : 'Select a location to see a preview.');
    if(status.textContent!==text)status.textContent=text;
  }

  document.getElementById('openFlightMap').onclick=()=>{
    if(!latest)return;
    selected=null;
    selectionMessage='';
    preview.hidden=true;
    actions.open();
    Object.assign(view,{x:0,z:0,range:initialRange});
    dialog.showModal();
    drawOverview();
    showSelection();
    big.focus();
  };
  document.getElementById('closeFlightMap').onclick=()=>dialog.close();
  document.getElementById('mapZoomIn').onclick=()=>zoom(.65);
  document.getElementById('mapZoomOut').onclick=()=>zoom(1/.65);
  document.getElementById('mapCenter').onclick=()=>{
    if(view.range===initialRange)view.range=210;
    Object.assign(view,{x:latest.position.x,z:latest.position.z});
    clampView();
    drawOverview();
  };
  fly.onclick=()=>{
    if(!selected)return;
    const error=actions.fly(selected);
    if(error){
      selectionMessage=error;
      showSelection();
    }else dialog.close();
  };
  big.addEventListener('wheel',event=>{
    event.preventDefault();
    zoom(event.deltaY<0?.8:1.25,screenPoint(event));
  },{passive:false});
  big.onpointerdown=event=>{
    if(event.button!==0)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,centerX:view.x,centerZ:view.z,moved:false};
    big.setPointerCapture(event.pointerId);
  };
  big.onpointermove=event=>{
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    drag.moved=true;
    const rect=big.getBoundingClientRect();
    view.x=drag.centerX-dx*view.range/rect.width;
    view.z=drag.centerZ-dy*view.range/rect.height;
    clampView();
    drawOverview();
  };
  big.onpointerup=event=>{
    if(drag?.id!==event.pointerId)return;
    if(!drag.moved)select(screenPoint(event));
    drag=null;
  };
  big.onpointercancel=big.onlostpointercapture=()=>{drag=null;};
  big.onkeydown=event=>{
    const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!['Enter','+','=','-',...Object.keys(shifts)].includes(event.key))return;
    event.preventDefault();
    if(event.key==='Enter')select({x:0,z:0});
    else if(event.key==='-'||event.key==='+'||event.key==='=')zoom(event.key==='-'?1.25:.8);
    else{
      view.x+=shifts[event.key][0]*view.range*.13;
      view.z+=shifts[event.key][1]*view.range*.13;
      clampView();
      drawOverview();
    }
  };

  function circle(ctx,x,y,color,radius,solid=false){
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    if(solid){ctx.fillStyle=color;ctx.fill();}
    else{
      ctx.strokeStyle=color;
      ctx.lineWidth=2;
      ctx.stroke();
    }
  }

  function draw(ctx,canvas,size,margin,center,distance,onOverview=false){
    const visible=size-margin*2;
    const scale=visible/distance;
    const middle=size/2;
    const project=(point)=>[middle+(point.x-center.x)*scale,middle+(point.z-center.z)*scale];
    ctx.setTransform(canvas.width/size,0,0,canvas.height/size,0,0);
    ctx.fillStyle='#0c1b28';
    ctx.fillRect(0,0,size,size);
    ctx.save();
    ctx.beginPath();
    ctx.rect(margin,margin,visible,visible);
    ctx.clip();
    const [originX,originZ]=project({x:-limit,z:-limit});
    ctx.drawImage(layer,originX,originZ,townSize*scale,townSize*scale);
    if(margin){
      ctx.strokeStyle='#496677';
      ctx.lineWidth=.7;
      ctx.strokeRect(margin+.5,margin+.5,visible-1,visible-1);
    }
    if(latest.checkpoint)circle(ctx,...project(latest.checkpoint),'#ffd17d',5);
    const destination=onOverview?selected??latest.destination:latest.destination;
    if(destination)circle(ctx,...project(destination),'#76f4d8',onOverview?8:5);
    for(const peer of latest.peers)circle(ctx,...project(peer.model.position),'#8fe9eb',2.6,true);
    ctx.translate(...project(latest.position));
    ctx.rotate(-latest.yaw);
    ctx.beginPath();
    ctx.moveTo(0,-8);
    ctx.lineTo(5,5);
    ctx.lineTo(0,3);
    ctx.lineTo(-5,5);
    ctx.closePath();
    ctx.strokeStyle='#0b1c24';
    ctx.lineWidth=2.6;
    ctx.stroke();
    ctx.fillStyle='#ffdc81';
    ctx.fill();
    ctx.restore();
    ctx.fillStyle='#e6f3ff';
    ctx.font='700 '+(onOverview?15:10)+'px system-ui';
    ctx.textAlign='center';
    ctx.fillText('N',middle,onOverview?22:11);
  }

  function drawOverview(){
    draw(overview,big,520,0,view,view.range,true);
  }

  return (now,position,yaw,peers,checkpoint,destination)=>{
    if(canvas.hidden||now-lastDraw<65)return;
    lastDraw=now;
    latest={position,yaw,peers:[...peers],checkpoint,destination};
    draw(context,canvas,160,left,position,range);
    if(dialog.open&&now-lastMapDraw>=140){
      lastMapDraw=now;
      drawOverview();
      showSelection();
    }
  };
}
