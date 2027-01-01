const messages={
  terrain:{text:'Pull up · terrain ahead',repeat:2100},
  stall:{text:'Stall warning',repeat:2300},
  gear:{text:'Landing gear up',repeat:3200},
  emergency:{text:'Battery depleted · emergency descent',repeat:4400},
  battery:{text:'Low battery',repeat:8500}
};

export function flightAlert({kind,health,landed,plane,battery,emergencyLanding,collisionFall,height,verticalSpeed}){
  if(!health||landed||collisionFall)return '';
  if(kind==='drone'){
    if(emergencyLanding)return 'emergency';
    if(battery<=20)return 'battery';
    return '';
  }
  if(kind!=='plane')return '';
  if(verticalSpeed<-6&&height<Math.max(4,-verticalSpeed*1.35))return 'terrain';
  if(plane.stalled)return 'stall';
  if(!plane.gearDown&&verticalSpeed<-.7&&height<9)return 'gear';
  return '';
}

export function createFlightAlertMonitor(show,play,stop){
  let candidate='',since=0,active='',next=Infinity;
  return (warning,now)=>{
    if(warning!==candidate){
      candidate=warning;
      since=now;
    }
    // A brief drop below stall speed during takeoff does not create a warning.
    const current=candidate==='stall'&&now-since<400?'':candidate;
    if(current!==active){
      if(active)stop();
      active=current;
      show(messages[active]?.text??'');
      next=active?now:Infinity;
    }
    if(active&&now>=next){
      play(active);
      next=now+messages[active].repeat;
    }
  };
}
