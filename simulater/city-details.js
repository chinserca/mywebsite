import * as THREE from 'three';

// Batch street detailing by material so it stays inexpensive during low FPV passes.
export function addCityDetails(scene,avenues,streets,blocks,junctions){
  const geometry=new THREE.BoxGeometry(1,1,1);
  const transform=new THREE.Object3D();
  function batch(parts,color){
    const paint=new THREE.MeshStandardMaterial({color,roughness:.82});
    const mesh=new THREE.InstancedMesh(geometry,paint,parts.length);
    parts.forEach(([x,y,z,w,h,d],index)=>{
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.updateMatrix();
      mesh.setMatrixAt(index,transform.matrix);
    });
    mesh.receiveShadow=true;
    scene.add(mesh);
  }

  const curb=[],trims=[],markings=[],cyclePaint=[],steel=[],amenities=[];
  for(const {x,z} of blocks){
    for(const side of [-1,1]){
      curb.push([x+side*20.85,.073,z,.31,.16,50.7],[x,.073,z+side*25.35,41.7,.16,.31]);
      // A thin tactile strip at the sidewalk edge, alternating with concrete expansion joints.
      for(let offset=-18;offset<=18;offset+=6){
        trims.push([x+offset,.086,z+side*23.35,.025,.018,3.45]);
      }
      for(let offset=-22;offset<=22;offset+=5.5){
        trims.push([x+side*19,.086,z+offset,3.45,.018,.023]);
      }
    }
  }
  const avenue=avenues.find(x=>x===0);
  if(avenue!==undefined){
    for(let i=1;i<streets.length-1;i++){
      const start=streets[i]+10;
      const end=streets[i+1]-10;
      if(end<=start||Math.abs(start)>195)continue;
      for(const sign of [-1,1]){
        cyclePaint.push([avenue+sign*4.64,.047,(start+end)/2,1.11,.009,end-start]);
        markings.push([avenue+sign*4.06,.054,(start+end)/2,.08,.008,end-start]);
        for(const z of [start+6,end-6]){
          markings.push([avenue+sign*4.63,.054,z,.55,.008,.10]);
        }
      }
    }
  }
  for(const [x,z] of junctions){
    for(const side of [-1,1]){
      for(let i=-4;i<=4;i+=1.28){
        markings.push([x+i,.054,z+side*6.5,.61,.009,2.2],[x+side*6.5,.054,z+i,2.2,.009,.61]);
      }
      markings.push([x+side*2.64,.054,z+side*9.15,4.35,.01,.19],
                    [x+side*9.15,.054,z-side*2.64,.19,.01,4.35]);
      trims.push([x+side*6.18,.12,z+7,.7,.027,1.05],[x+side*6.18,.12,z-7,.7,.027,1.05]);
      // Timber benches, galvanized legs, and small waste bins sit back from the crossings.
      amenities.push([x+side*10.2,.57,z+8.4,1.62,.10,.42],[x+side*10.2,.83,z+8.59,1.62,.28,.075]);
      steel.push([x+side*9.63,.32,z+8.42,.09,.48,.37],[x+side*10.77,.32,z+8.42,.09,.48,.37],
                 [x+side*11.75,.43,z+8.5,.36,.68,.36]);
    }
    for(const offset of [-3.4,3.4]){
      steel.push([x+offset,.046,z+12,.47,.009,.23]);
    }
  }
  batch(curb,0xb3ada0);
  batch(trims,0x817e72);
  batch(markings,0xefe7cf);
  batch(cyclePaint,0x497665);
  batch(steel,0x434a4c);
  batch(amenities,0x907257);
}

export function cityWindowTexture(style){
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=512;
  const ink=canvas.getContext('2d');
  let seed=843+style*74;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const facade=['#9fa8a7','#966a55','#627982','#b3aa9a'][style];
  const grout=['#777f7e','#ba9e87','#455c68','#8c8579'][style];
  ink.fillStyle=facade;
  ink.fillRect(0,0,256,512);
  for(let i=0;i<20000;i++){
    ink.fillStyle=random()>.5?'#fff0d51b':'#23212316';
    ink.fillRect(random()*256,random()*512,1.4+random()*2,random()*1.9);
  }
  if(style===1){
    ink.strokeStyle=grout;
    ink.lineWidth=.8;
    for(let y=0;y<512;y+=8){
      ink.beginPath();
      ink.moveTo(0,y);
      ink.lineTo(256,y);
      for(let x=(y/8%2)*14;x<256;x+=28){ink.moveTo(x,y);ink.lineTo(x,y+8);}
      ink.stroke();
    }
  }
  const columns=style===2?6:style===3?3:4;
  for(let floor=0;floor<8;floor++){
    const y=floor*64;
    ink.fillStyle=grout;
    ink.fillRect(0,y+57,256,style===1?1:5);
    for(let column=0;column<columns;column++){
      const spacing=256/columns;
      const x=column*spacing+(style===2?5:12);
      const width=spacing-(style===2?10:24);
      const lit=random()<.12;
      const glass=ink.createLinearGradient(x,y+9,x+width,y+48);
      glass.addColorStop(0,lit?'#d8c2a3':style===2?'#9bb3bd':'#748d94');
      glass.addColorStop(.42,lit?'#968372':'#516d7d');
      glass.addColorStop(.76,lit?'#b6a384':'#637b83');
      glass.addColorStop(1,lit?'#7b7260':'#354b55');
      ink.fillStyle=style===3?'#ded6c4':'#394749';
      ink.fillRect(x-2,y+8,width+4,43);
      ink.fillStyle=glass;
      ink.fillRect(x,y+10,width,38);
      if(random()<.26){
        ink.fillStyle=lit?'#b5a78ba6':'#74848ac7';
        ink.fillRect(x+1,y+11,width-2,8+random()*20);
      }
      ink.fillStyle=style===3?'#dfd5c1':'#556365';
      ink.fillRect(x+width/2-1,y+10,2,38);
      if(style!==2)ink.fillRect(x,y+32,width,1.5);
      ink.fillStyle=style===1?'#9b8171':'#aeb2ac';
      ink.fillRect(x-3,y+51,width+6,2);
    }
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
}
