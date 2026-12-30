import {ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Vector3} from 'three';

const sphere=new SphereGeometry(1,12,8);
const glow=new MeshBasicMaterial({color:0xffd696,transparent:true,depthWrite:false});
const bombPaint=new MeshStandardMaterial({color:0xf4a84d});
const missilePaint=new MeshStandardMaterial({color:0x71bef1});
const flamePaint=new MeshBasicMaterial({color:0xffcc86});
const cone=new ConeGeometry(.07,.33,10);

export function createRcPayloads(scene,collision,onImpact){
  const payloads=[],bursts=[];
  const before=new Vector3();
  function release(kind,position,attitude,velocity){
    const object=new Group();
    const missile=kind==='missile';
    const body=new Mesh(sphere,missile?missilePaint:bombPaint);
    body.scale.set(.11,.11,missile?.56:.32);
    object.add(body);
    if(missile){
      const trail=new Mesh(cone,flamePaint);
      trail.position.z=.53;
      trail.rotation.x=Math.PI/2;
      object.add(trail);
    }
    const heading=new Vector3(0,0,-1).applyQuaternion(attitude);
    object.position.set(0,-.32,-.06).applyQuaternion(attitude).add(position);
    object.quaternion.copy(attitude);
    scene.add(object);
    payloads.push({object,velocity:velocity.clone(),heading,missile,age:0});
  }

  function update(dt){
    for(let index=payloads.length-1;index>=0;index--){
      const shot=payloads[index];
      const {object,velocity,heading,missile}=shot;
      shot.age+=dt;
      if(missile&&shot.age>.18&&shot.age<1.25)velocity.addScaledVector(heading,27*dt);
      velocity.y-=(missile?6:14)*dt;
      before.copy(object.position);
      object.position.addScaledVector(velocity,dt);
      object.lookAt(before);
      const hit=collision(before,object.position);
      if(hit){
        const burst=new Mesh(sphere,glow.clone());
        burst.position.copy(object.position);
        burst.position.y=Math.max(.18,burst.position.y);
        scene.add(burst);
        bursts.push({object:burst,age:0});
        onImpact(burst.position);
      }
      if(hit||shot.age>7){
        object.removeFromParent();
        payloads.splice(index,1);
      }
    }
    for(let index=bursts.length-1;index>=0;index--){
      const burst=bursts[index];
      burst.age+=dt;
      const progress=Math.min(1,burst.age/.44);
      burst.object.scale.setScalar(.25+progress*2.2);
      burst.object.material.opacity=(1-progress)*.78;
      if(progress===1){
        burst.object.removeFromParent();
        burst.object.material.dispose();
        bursts.splice(index,1);
      }
    }
  }

  function clear(){
    for(const shot of payloads)shot.object.removeFromParent();
    for(const burst of bursts){
      burst.object.removeFromParent();
      burst.object.material.dispose();
    }
    payloads.length=bursts.length=0;
  }
  return {release,update,clear};
}
