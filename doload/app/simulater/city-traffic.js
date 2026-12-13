import * as THREE from 'three';

export function createCityTraffic(scene,box){
  const actors=[];
  const colors=[0xd35d48,0x3887bd,0xdec988,0x708d76,0xc6c8cb];
  for(let i=0;i<18;i++){
    const car=i<8;
    const model=new THREE.Group();
    model.userData.followName=car?'Traffic car '+(i+1):'Pedestrian '+(i-7);
    scene.add(model);
    const part=(w,h,d,color,x,y,z)=>box(w,h,d,color,x,y,z,model);
    const limbs=[];
    if(car){
      part(1.9,.62,4,colors[i%colors.length],0,.65,0);
      part(1.61,.53,1.95,0x29485a,0,1.21,.2);
      part(1.55,.12,1.82,colors[i%colors.length],0,1.5,.23);
      for(const x of [-.95,.95])for(const z of [-1.2,1.23])part(.24,.61,.64,0x222933,x,.34,z);
      for(const x of [-.65,.65]){
        part(.34,.16,.05,0xffefc2,x,.72,-2.01);
        part(.34,.16,.05,0xb32c32,x,.72,2.01);
      }
    }else{
      part(.43,.62,.28,colors[i%colors.length],0,1.1,0);
      part(.29,.33,.29,0xc89471,0,1.59,0);
      for(const x of [-.13,.13]){
        const leg=new THREE.Group();
        leg.position.set(x,.79,0);
        model.add(leg);
        box(.17,.66,.18,0x273947,0,-.31,0,leg);
        box(.19,.12,.29,0x23262a,0,-.65,-.04,leg);
        limbs.push(leg);
      }
      for(const x of [-.31,.31])part(.15,.55,.18,colors[i%colors.length],x,1.03,0);
    }
    const eastWest=i%2===0;
    const street=car?(i%4-2)*(eastWest?63:54)-(eastWest?2:0)
      : (Math.floor((i-8)/2)-2)*(eastWest?63:54)-(eastWest?2:0);
    actors.push({model,limbs,car,eastWest,street});
  }

  return function updateTraffic(seconds){
    for(const [i,{model,limbs,car,eastWest,street}] of actors.entries()){
      const span=car?380:34;
      const progress=(seconds*(car?10+i%3:1.35)+i*17)%(2*span);
      const forward=progress<span;
      const center=car?0:(i%3-1)*(eastWest?54:63)+25;
      const along=center+(forward?progress:2*span-progress)-span/2;
      const across=street+(car?(forward?3:-3):7.6);
      model.position.set(eastWest?along:across,0,eastWest?across:along);
      model.rotation.y=eastWest?(forward?-Math.PI/2:Math.PI/2):(forward?Math.PI:0);
      for(const [leg,limb] of limbs.entries())limb.rotation.x=Math.sin(seconds*9+i+leg*Math.PI)*.44;
    }
  };
}
