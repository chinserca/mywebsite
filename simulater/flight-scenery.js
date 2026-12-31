import * as THREE from 'three';

// Sample the sky by viewing direction so there is no seam as the aircraft rolls.
export function createFlightSky(scene){
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,24,12),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:{evening:{value:0},night:{value:0},wet:{value:0},storm:{value:0},flash:{value:0}},
    vertexShader:`
      varying vec3 skyRay;
      void main(){
        skyRay=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        gl_Position.z=gl_Position.w;
      }
    `,
    fragmentShader:`
      varying vec3 skyRay;
      uniform float evening,night,wet,storm,flash;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec3 ray=normalize(skyRay);
        float height=max(0.0,ray.y);
        vec3 horizon=vec3(.77,.84,.88);
        vec3 blue=mix(horizon,vec3(.25,.53,.75),pow(height,.55));
        vec3 sun=normalize(mix(vec3(.53,.28,.40),vec3(.53,.14,-.68),evening));
        float sunward=max(0.0,dot(ray,sun));
        blue=mix(blue,vec3(.99,.80,.63),(.43+evening*.28)*pow(sunward,8.0));
        blue=mix(blue,vec3(.88,.76,.71),evening*.22*(1.0-smoothstep(0.0,.45,height)));
        vec2 cloud=ray.xz/(height+.23)*4.1;
        float shape=noise(cloud)*.57+noise(cloud*2.1)*.29+noise(cloud*5.0)*.14;
        float cover=smoothstep(.48,.72,shape)*smoothstep(.02,.24,height);
        vec3 white=mix(vec3(.68,.75,.82),mix(vec3(1.0,.89,.81),vec3(1.0,.77,.69),evening),pow(sunward,3.0));
        vec3 color=mix(blue,white,cover);
        vec3 dark=mix(vec3(.095,.123,.18),vec3(.025,.042,.095),pow(height,.52));
        vec2 stars=ray.xz/(height+.5)*155.0;
        float star=step(.991,hash(floor(stars)))*(1.0-smoothstep(.03,.24,length(fract(stars)-.5)));
        float moon=smoothstep(.99984,.99990,dot(ray,normalize(vec3(-.36,.43,-.58))));
        dark+=vec3(.64,.75,.93)*(star*height+moon)*smoothstep(0.0,.32,height)*(1.0-cover*.85);
        color=mix(color,dark,night);
        float overcast=smoothstep(.26,.76,shape+.17*storm);
        vec3 rainClouds=mix(vec3(.29,.35,.41),vec3(.58,.61,.65),overcast*(1.0-storm*.43));
        color=mix(color,rainClouds*(1.0-night*.76),wet*.94);
        color+=vec3(.23,.26,.33)*flash;
        gl_FragColor=vec4(color,1);
      }
    `
  }));
  sky.frustumCulled=false;
  sky.renderOrder=-10;
  scene.add(sky);
  return (camera,evening,weather)=>{
    sky.position.copy(camera.position);
    const uniforms=sky.material.uniforms;
    uniforms.evening.value=evening;
    for(const key of ['night','wet','storm','flash'])uniforms[key].value=weather[key];
  };
}

export function lawnTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const context=canvas.getContext('2d');
  const image=context.createImageData(256,256);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const value=Math.sin(x*.07+y*.12)*7+Math.sin(x*.18-y*.065)*5+((x*53+y*29+(x*y)%23)%29)-14;
    const i=(y*256+x)*4;
    image.data.set([103+value,121+value,70+value*.8,255],i);
  }
  context.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(4,5);
  return texture;
}
