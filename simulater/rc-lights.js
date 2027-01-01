import {PointLight,SpotLight,Vector3} from 'three';

const nose=new Vector3(0,-.16,-.7);
const aim=new Vector3(0,-15,-35);
const area=new Vector3(0,-.65,.12);

export function createRcLights(scene){
  const beam=new SpotLight(0xffedcf,0,105,.49,.65,2);
  const spill=new PointLight(0xd8e7ff,0,20,2);
  scene.add(beam,beam.target,spill);
  return (plane,position,darkness)=>{
    if(!plane?.lights){
      beam.intensity=spill.intensity=0;
      return;
    }
    beam.position.copy(nose).applyQuaternion(plane.attitude).add(position);
    beam.target.position.copy(aim).applyQuaternion(plane.attitude).add(position);
    spill.position.copy(area).applyQuaternion(plane.attitude).add(position);
    beam.intensity=390+darkness*675;
    spill.intensity=14+darkness*46;
  };
}
