import * as THREE from 'three';

export const backyard={x:-351,z:346,spawnX:-350,spawnZ:357};
export const inBackyard=(x,z)=>Math.abs(x-backyard.x)<80&&Math.abs(z-backyard.z)<91;
export const inBackyardScenery=(x,z)=>inBackyard(x,z)||(x<=-225&&z>=150);

function randomSource(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function texture(width,height,draw,repeatX=1,repeatY=1){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.repeat.set(repeatX,repeatY);
  map.anisotropy=4;
  return map;
}

function grassMap(){
  const random=randomSource(318);
  return texture(512,512,(context,w,h)=>{
    context.fillStyle='#5d6741';
    context.fillRect(0,0,w,h);
    for(let i=0;i<26000;i++){
      const x=random()*w,y=random()*h;
      const color=8*Math.sin(x/43+y/28)+9*Math.sin(y/37);
      const shade=Math.floor(52+color+35*random());
      context.fillStyle=`rgb(${shade+16},${shade+29},${shade-1})`;
      context.fillRect(x,y,.7+random()*2,1+random()*3);
    }
    for(let i=0;i<1800;i++){
      context.fillStyle=['#998468','#74634a','#a58a60','#453e2d'][i%4];
      context.fillRect(random()*w,random()*h,1+random()*3,1+random()*2);
    }
  });
}

function brickMap(){
  const random=randomSource(319);
  return texture(384,256,(context,w,h)=>{
    context.fillStyle='#a49784';
    context.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=16)for(let x=-48+(y%32?24:0);x<w;x+=48){
      const shade=Math.floor(105+random()*37);
      context.fillStyle=`rgb(${shade+32},${shade+1},${shade-7})`;
      context.fillRect(x+1,y+1,46,14);
      for(let fleck=0;fleck<45;fleck++){
        context.fillStyle=random()<.5?'#eed2b426':'#4c291c29';
        context.fillRect(x+2+random()*43,y+2+random()*12,2,1);
      }
    }
  });
}

function fenceMap(){
  return texture(64,64,context=>{
    context.strokeStyle='#363a37';
    context.lineWidth=4;
    context.beginPath();
    for(const offset of [-64,0,64]){
      context.moveTo(offset,0);
      context.lineTo(offset+64,64);
      context.moveTo(offset,64);
      context.lineTo(offset+64,0);
    }
    context.stroke();
  },9,12);
}

export function createBackyard(scene,obstacles,roofs){
  const group=new THREE.Group();
  group.position.set(backyard.x,0,backyard.z);
  scene.add(group);
  const random=randomSource(118);
  const surface=(color,options)=>new THREE.MeshStandardMaterial({color,roughness:.86,...options});
  const grass=surface(0xffffff,{map:grassMap()});
  const brick=surface(0xffffff,{map:brickMap()});
  const slate=surface(0x35373c);
  const wood=surface(0x75614d);
  const darkWood=surface(0x4c392c);
  const rail=surface(0x2c312e);
  const trim=surface(0xcecebf);
  const glass=surface(0x566d7b,{roughness:.28,metalness:.21});
  const paleStone=surface(0xa5a393);
  const leafBed=surface(0x675342);
  const roofGeometry=new THREE.BufferGeometry();
  // Roof ridge follows the length of the house. The ends are hipped.
  const roofVertices=[
    -7.5,0,-5.6, 7.5,0,-5.6, 4.2,2.35,0, -4.2,2.35,0,
    -7.5,0,5.6, 7.5,0,5.6,
  ];
  roofGeometry.setAttribute('position',new THREE.Float32BufferAttribute(roofVertices,3));
  roofGeometry.setIndex([0,3,2,0,2,1,4,5,2,4,2,3,0,4,3,1,2,5]);
  roofGeometry.computeVertexNormals();

  function object(geometry,material,x,y,z,parent=group){
    const part=new THREE.Mesh(geometry,material);
    part.position.set(x,y,z);
    part.castShadow=part.receiveShadow=true;
    parent.add(part);
    return part;
  }

  const cube=(w,h,d,material,x,y,z,parent)=>object(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
  function bounds(x,z,width,depth,height,minY=0,roof=false){
    const obstacle={x:x+backyard.x,z:z+backyard.z,width,depth,height,minY};
    obstacles.push(obstacle);
    if(roof)roofs.push(obstacle);
  }

  function meadow(w,d,y,x,z,material,repeatX,repeatY){
    const geometry=new THREE.PlaneGeometry(w,d);
    if(material.map){
      const uv=geometry.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*repeatX,uv.getY(i)*repeatY);
    }
    const ground=object(geometry,material,x,y,z);
    ground.rotation.x=-Math.PI/2;
    ground.castShadow=false;
  }
  meadow(158,180,.087,0,0,grass,29,33);
  meadow(207,108,.087,24,-142,grass,38,20);
  meadow(49,180,.087,103,0,grass,9,33);
  meadow(48,37,.092,-1,-35,leafBed,1,1);
  meadow(6,36,.092,-18,0,leafBed,1,1);

  const house=new THREE.Group();
  house.position.set(16,0,-3);
  house.rotation.y=-Math.PI/2;
  group.add(house);
  const shell=cube(14,6.7,10,brick,0,3.5,0,house);
  const uv=shell.geometry.getAttribute('uv');
  for(let i=0;i<uv.count;i++){
    const face=Math.floor(i/4);
    uv.setXY(i,uv.getX(i)*(face<2?4.2:5.5),uv.getY(i)*3.3);
  }
  cube(14.1,.46,10.1,paleStone,0,.27,0,house);
  object(roofGeometry,slate,0,6.85,0,house);
  cube(14.95,.14,.14,trim,0,6.8,5.52,house);

  function windowAt(x,y,z,w,h,parent){
    cube(w+.14,h+.14,.06,trim,x,y,z,parent);
    cube(w,h,.071,glass,x,y,z+.012,parent);
    cube(.06,h,.085,trim,x,y,z+.03,parent);
    cube(w,.054,.085,trim,x,y+.04,z+.03,parent);
    cube(w+.24,.085,.15,paleStone,x,y-h/2-.075,z+.025,parent);
  }
  for(const x of [-4.35,-.22,4.1])windowAt(x,5.15,5.015,1.38,1.47,house);
  for(const x of [-1.05,-.33,.40,1.12])windowAt(x,2.4,5.43,.64,1.34,house);
  cube(2.99,.20,.55,brick,.04,1.67,5.2,house);
  cube(3.34,.14,.77,slate,.04,3.2,5.29,house).rotation.x=.19;
  windowAt(-4.3,1.79,5.014,1.25,1.22,house);
  windowAt(4.44,1.98,5.06,1.6,2.2,house);
  const sideWindows=new THREE.Group();
  sideWindows.position.set(7.015,0,0);
  sideWindows.rotation.y=Math.PI/2;
  house.add(sideWindows);
  windowAt(-2.4,5.12,0,1.35,1.38,sideWindows);
  windowAt(2.4,4.98,0,1.25,1.29,sideWindows);
  cube(3.6,.23,2.6,wood,4.6,.66,6.26,house);
  for(let i=0;i<3;i++)cube(1.6,.18,.4,wood,4.6,.49-i*.18,7.65+i*.35,house);
  for(const x of [2.9,6.35])for(const z of [5.4,7.37])cube(.12,1.15,.13,darkWood,x,1.13,z,house);
  for(const x of [2.9,6.35])cube(.09,.1,2.1,darkWood,x,1.63,6.4,house);
  bounds(16,-3,5.15,7.1,6.85,0,true);
  bounds(16,-3,5.6,6.2,8.8,6.85);
  bounds(9.75,1.6,1.3,1.8,.78,0,true);

  const gazeboX=9.1,gazeboZ=-12.9;
  cube(4.9,.21,4.9,wood,gazeboX,.21,gazeboZ);
  for(const x of [-2.15,2.15])for(const z of [-2.15,2.15]){
    cube(.16,2.52,.16,rail,gazeboX+x,1.55,gazeboZ+z);
    bounds(gazeboX+x,gazeboZ+z,.085,.085,2.81);
  }
  const gazeboRoof=object(new THREE.ConeGeometry(3.55,1,4),slate,gazeboX,3.26,gazeboZ);
  gazeboRoof.rotation.y=Math.PI/4;
  bounds(gazeboX,gazeboZ,2.52,2.52,3.76,2.72,true);
  cube(1.95,.14,.72,darkWood,gazeboX,.8,gazeboZ-1.5);
  cube(1.95,.14,.12,darkWood,gazeboX,1.19,gazeboZ-1.79);

  const shed=surface(0x495760);
  cube(3.45,2.12,2.62,shed,-12,1.15,-12);
  cube(3.62,.16,2.84,slate,-12,2.27,-12).rotation.x=-.12;
  for(const offset of [-.9,.9])cube(.065,1.95,.065,trim,-12+offset,1.1,-10.65);
  for(let i=0;i<12;i++)cube(.024,1.95,.018,slate,-13.55+i*.28,1.14,-10.674);
  cube(.10,.17,.13,trim,-11.88,1.12,-10.58);
  bounds(-12,-12,1.74,1.34,2.21,0,true);

  // Rounded coping and the sagging, folded black winter cover in the footage.
  const pool=new THREE.Shape();
  pool.moveTo(-4.9,2.65);
  pool.bezierCurveTo(-6.35,2.3,-6.36,-1.7,-4.88,-2.35);
  pool.bezierCurveTo(-3.65,-2.88,3.6,-2.8,4.85,-2.15);
  pool.bezierCurveTo(6.11,-1.45,6.00,1.8,4.69,2.47);
  pool.bezierCurveTo(2.8,3.03,-2.89,2.93,-4.9,2.65);
  const poolX=-1.1,poolZ=-2.85;
  function poolLayer(material,y,sx,sz){
    const layer=object(new THREE.ShapeGeometry(pool,24),material,poolX,y,poolZ);
    layer.rotation.x=-Math.PI/2;
    layer.rotation.z=-.16;
    layer.scale.set(sx,sz,1);
    layer.castShadow=false;
  }
  poolLayer(paleStone,.115,1.22,1.27);
  poolLayer(surface(0x222a2b,{roughness:.4}),.126,1,1);
  poolLayer(surface(0x3d4b3b,{roughness:.23,metalness:.24}),.137,.76,.65);
  const folds=pool.getPoints(44);
  for(let i=0;i<folds.length-1;i+=3){
    const p=folds[i],theta=.16;
    const x=poolX+p.x*Math.cos(theta)+p.y*Math.sin(theta);
    const z=poolZ+p.x*Math.sin(theta)-p.y*Math.cos(theta);
    const wrinkle=cube(.68+random()*.62,.038,.10+random()*.12,slate,x,.151,z);
    wrinkle.rotation.y=random()*Math.PI;
  }

  const pavers=new THREE.InstancedMesh(new THREE.BoxGeometry(.71,.035,.45),paleStone,65);
  const transform=new THREE.Object3D();
  for(let i=0;i<pavers.count;i++){
    const x=-12.35+1.7*Math.sin(i*.062);
    transform.position.set(x,.123,-12.4+i*.42);
    transform.rotation.set(0,-.25*Math.cos(i*.062),0);
    transform.updateMatrix();
    pavers.setMatrixAt(i,transform.matrix);
  }
  pavers.receiveShadow=true;
  group.add(pavers);

  const fenceMaterial=surface(0xe0e2dc,{map:fenceMap(),alphaTest:.45,side:THREE.DoubleSide});
  function fence(ax,az,bx,bz){
    const length=Math.hypot(bx-ax,bz-az);
    const panels=Math.ceil(length/3);
    const angle=Math.atan2(az-bz,bx-ax);
    const x=(ax+bx)/2,z=(az+bz)/2;
    const panelWidth=length/panels;
    const panelGeometry=new THREE.PlaneGeometry(panelWidth,1.48);
    for(let i=0;i<panels;i++){
      const t=(i+.5)/panels;
      const panel=object(panelGeometry,fenceMaterial,ax+(bx-ax)*t,.87,az+(bz-az)*t);
      panel.rotation.y=angle;
      panel.castShadow=false;
    }
    cube(length,.05,.05,rail,x,1.63,z).rotation.y=angle;
    for(let i=0;i<=panels;i++){
      const t=i/panels;
      cube(.055,1.67,.055,rail,ax+(bx-ax)*t,.86,az+(bz-az)*t);
    }
    bounds(x,z,ax===bx?.045:Math.abs(bx-ax)/2,az===bz?.045:Math.abs(bz-az)/2,1.64);
  }
  fence(-22,-18.7,24,-18.7);
  fence(-22,-18.7,-22,15);
  fence(24,-18.7,24,15);
  const birdhouse=cube(.37,.47,.34,darkWood,-4.4,3.43,-19.35);
  birdhouse.rotation.y=.12;
  cube(.47,.08,.42,wood,-4.4,3.68,-19.35).rotation.x=-.18;
  object(new THREE.CircleGeometry(.073,18),rail,-4.4,3.49,-19.173);
  cube(.06,.06,.17,darkWood,-4.4,3.35,-19.17);
  cube(.075,3.34,.075,darkWood,-4.4,1.70,-19.43);
  bounds(-4.4,-19.43,.07,.07,3.73);

  const branches=[];
  function branch(from,to,radius,depth){
    branches.push({from,to,radius,tone:random()});
    if(!depth)return;
    const axis=to.clone().sub(from);
    const length=axis.length();
    axis.normalize();
    const lateral=new THREE.Vector3(axis.z,0,-axis.x);
    if(lateral.lengthSq()<.001)lateral.set(1,0,0);
    lateral.normalize();
    const children=depth===4?4:depth>1?3:2;
    for(let i=0;i<children;i++){
      const root=from.clone().lerp(to,i===0?.91:.44+random()*.47);
      const pitch=(i===0?.15:.6)+(random()-.5)*.38;
      const azimuth=i*2.4+random()*1.35;
      const direction=lateral.clone().applyAxisAngle(axis,azimuth).multiplyScalar(pitch).add(axis).normalize();
      const tip=root.clone().addScaledVector(direction,length*(i===0?.71:.45+random()*.2));
      branch(root,tip,radius*(i===0?.60:.34+random()*.13),depth-1);
    }
  }
  for(let row=0;row<4;row++){
    for(let i=0;i<22;i++){
      const x=-39+i*3.75+random()*2.1,z=-20.4-row*6.9-random()*3.4;
      const height=4.2+random()*5.5;
      branch(new THREE.Vector3(x,.08,z),new THREE.Vector3(x+(random()-.5)*2,height,z+(random()-.5)*1.6),.11+random()*.20,row<2?4:3);
    }
  }
  for(let row=0;row<6;row++){
    for(let i=0;i<24;i++){
      const x=-50+i*5+random()*4,z=-49-row*8-random()*3;
      const height=6+random()*9;
      branch(new THREE.Vector3(x,.08,z),new THREE.Vector3(x+(random()-.5)*2.5,height,z-1),.2+random()*.26,2);
    }
  }
  for(const [x,z,h] of [[-18,2,4],[-18,-8,5],[12,-17,5.6],[5,-16,5.1],[20,10,6]]){
    branch(new THREE.Vector3(x,.08,z),new THREE.Vector3(x+.37,h,z-.2),.105,4);
    bounds(x,z,.27,.27,h);
  }
  const bark=new THREE.InstancedMesh(new THREE.CylinderGeometry(.56,1,1,6),surface(0xffffff),branches.length);
  const up=new THREE.Vector3(0,1,0), direction=new THREE.Vector3();
  branches.forEach(({from,to,radius,tone},index)=>{
    direction.subVectors(to,from);
    transform.position.copy(from).lerp(to,.5);
    transform.scale.set(radius,direction.length(),radius);
    transform.quaternion.setFromUnitVectors(up,direction.normalize());
    transform.updateMatrix();
    bark.setMatrixAt(index,transform.matrix);
    bark.setColorAt(index,new THREE.Color().setHSL(.09+.035*tone,.14,.16+.23*tone));
  });
  bark.castShadow=bark.receiveShadow=true;
  group.add(bark);
  // Trunks near the back fence remain physical obstacles when flying above it.
  for(let i=0;i<branches.length;i++){
    const {from,to,radius}=branches[i];
    if(from.y<=.1&&from.z<=-19&&from.z>=-26)bounds(from.x,from.z,radius*.8,radius*.8,to.y);
  }

  const foliage=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),surface(0xffffff),930);
  for(let i=0;i<foliage.count;i++){
    const clump=Math.floor(i/62);
    const z=-11.5+clump*1.7;
    const y=random()*4.65;
    transform.position.set(-17.6+(random()-.5)*3*(1-y*.115),.34+y,z+(random()-.5)*1.9);
    transform.scale.setScalar(.33+random()*.64);
    transform.rotation.set(random(),random()*6,random());
    transform.updateMatrix();
    foliage.setMatrixAt(i,transform.matrix);
    foliage.setColorAt(i,new THREE.Color().setHSL(.23+random()*.055,.25+random()*.22,.115+random()*.15));
  }
  foliage.castShadow=foliage.receiveShadow=true;
  const underbrush=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),surface(0xffffff),450);
  for(let i=0;i<underbrush.count;i++){
    const x=-43+random()*99,z=-20-Math.floor(i/112)*17-random()*9;
    const height=.5+random()*2.6;
    transform.position.set(x,height*.72,z);
    transform.scale.set(height*.85,height,height*.7);
    transform.rotation.set(random()*.4,random()*6,0);
    transform.updateMatrix();
    underbrush.setMatrixAt(i,transform.matrix);
    underbrush.setColorAt(i,new THREE.Color().setHSL(.17+random()*.095,.19+random()*.17,.11+random()*.12));
  }
  underbrush.receiveShadow=true;
  group.add(underbrush);
  group.add(foliage);
  bounds(-17.6,.42,1.55,12.9,4.95);

  const leafGeometry=new THREE.PlaneGeometry(.11,.07);
  const leaves=new THREE.InstancedMesh(leafGeometry,surface(0xffffff,{side:THREE.DoubleSide}),4200);
  for(let i=0;i<leaves.count;i++){
    const edge=i<2600;
    const x=edge?-21.5+random()*9.9:-23+random()*46;
    const z=edge?-17+random()*32:-34+random()*17.8;
    transform.position.set(x,.101+random()*.007,z);
    transform.rotation.set(-Math.PI/2,0,random()*Math.PI*2);
    transform.scale.setScalar(.7+random()*1.25);
    transform.updateMatrix();
    leaves.setMatrixAt(i,transform.matrix);
    leaves.setColorAt(i,new THREE.Color().setHSL(.055+random()*.075,.27+random()*.41,.23+random()*.2));
  }
  leaves.receiveShadow=true;
  group.add(leaves);
}
