import {BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments} from 'three';

const preferences={
  '/day':{time:'Day'},
  '/night':{time:'Night'},
  '/rain':{weather:'Rain'},
  '/thunderstorm':{weather:'Thunderstorm'},
  '/clearweather':{weather:'Clear'}
};

export function applyWeatherCommand(current,command){
  return Object.hasOwn(preferences,command)?{...current,...preferences[command]}:null;
}

export function createFlightWeather(scene,reducedMotion,thunder){
  const count=reducedMotion?300:950;
  const drops=Array.from({length:count},()=>({
    x:(Math.random()-.5)*56,y:Math.random()*32-12,z:(Math.random()-.5)*56
  }));
  const positions=new BufferAttribute(new Float32Array(count*6),3);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',positions);
  const material=new LineBasicMaterial({color:0xb4cddd,transparent:true,opacity:0,depthWrite:false});
  const rain=new LineSegments(geometry,material);
  rain.frustumCulled=false;
  rain.visible=false;
  scene.add(rain);
  const weather={night:0,wet:0,storm:0,flash:0};
  let nextThunder=0, thunderAt=Infinity;
  return (mode,camera,now,dt,indoors)=>{
    const blend=Math.min(1,dt*2.5);
    weather.night+=(Number(mode.time==='Night')-weather.night)*blend;
    weather.wet+=(Number(mode.weather!=='Clear')-weather.wet)*blend;
    weather.storm+=(Number(mode.weather==='Thunderstorm')-weather.storm)*blend;
    weather.flash*=Math.exp(-dt*7);
    if(mode.weather==='Thunderstorm'&&!indoors){
      if(!nextThunder)nextThunder=now+2800;
      if(now>=nextThunder){
        if(!reducedMotion)weather.flash=1;
        nextThunder=now+5500+Math.random()*6500;
        thunderAt=now+500;
      }
      if(now>=thunderAt){thunder();thunderAt=Infinity;}
    }else{
      nextThunder=0;
      thunderAt=Infinity;
    }
    rain.visible=!indoors&&weather.wet>.025;
    if(rain.visible){
      rain.position.copy(camera.position);
      material.opacity=weather.wet*(.28+.20*weather.storm);
      geometry.setDrawRange(0,Math.floor(count*(.65+.35*weather.storm))*2);
      for(const [index,drop] of drops.entries()){
        drop.y-=(13+weather.storm*5)*dt;
        if(drop.y<-12)drop.y+=32;
        const slant=.11+weather.storm*.14;
        positions.setXYZ(index*2,drop.x,drop.y,drop.z);
        positions.setXYZ(index*2+1,drop.x+slant,drop.y+.43+weather.storm*.23,drop.z+.045);
      }
      positions.needsUpdate=true;
    }
    return weather;
  };
}
