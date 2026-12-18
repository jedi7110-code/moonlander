import * as THREE from 'three';
import {SPRAY,ease} from './curtis-incident.js';

// A tight pressurised core feeds slower, expanding eddies. Coordinates and
// sizes are in metres, independent of device pixel ratio and camera zoom.
const CORE=56,PUFFS=82,INTERVAL=.016;
export function createPowder(scene){
  const geometry=new THREE.PlaneGeometry(1,1);
  const appearance=new THREE.InstancedBufferAttribute(new Float32Array((CORE+PUFFS)*3),3);
  geometry.setAttribute('appearance',appearance);
  const cloud=new THREE.InstancedMesh(geometry,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`attribute vec3 appearance;
      varying vec3 style;
      varying vec2 local;
      void main(){
        style=appearance;
        local=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 style;
      varying vec2 local;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float r=dot(local,local);
        if(r>1.)discard;
        vec2 p=local*3.6+style.y;
        float n=.58*noise(p)+.28*noise(2.3*p)+.14*noise(5.6*p);
        float body=1.-smoothstep(.01,.87,r+.52*(.5-n));
        float light=clamp(.52+.24*local.y+.65*(n-.5)+.16*style.z,0.,1.);
        vec3 powder=mix(vec3(.70,.56,.68),vec3(1.,.975,.975),light);
        gl_FragColor=vec4(powder,style.x*body*(.56+.65*n)*(1.-smoothstep(.62,1.,r)));
      }`
  }),CORE+PUFFS);
  cloud.name='Extinguisher / dry powder';cloud.renderOrder=4;cloud.visible=false;
  cloud.frustumCulled=false;scene.add(cloud);
  const quad=new THREE.Object3D();
  let count=0,owner,lastTime=0,lastPuff=-1;
  function puff(x,y,z,w,h,angle,opacity,seed,core){
    quad.position.set(x,y,z);quad.rotation.z=angle;quad.scale.set(w,h,1);
    quad.updateMatrix();cloud.setMatrixAt(count,quad.matrix);
    appearance.setXYZ(count++,opacity,seed,core);
  }
  const eddies=Array.from({length:PUFFS},(_,i)=>({
    born:-Infinity,angle:i*2.399963,spin:(i*.754878%1)-.5,radius:.35+.65*(i*.618034%1)
  }));
  return function update(fight,tip,axis){
    if(fight!==owner){
      owner=fight;lastTime=0;lastPuff=-1;
      for(const e of eddies)e.born=-Infinity;
    }
    cloud.visible=false;count=0;
    if(!fight)return;
    const {time,side,gap}=fight;
    if(fight.jet){
      const reach=Math.max(.24,Math.min(SPRAY.reach,gap)-1.6);
      const length=Math.min(reach,(fight.spray-SPRAY.start)*SPRAY.speed);
      const slope=axis.y/Math.abs(axis.x);
      const tilt=Math.atan(slope)*side;
      for(let i=0;i<CORE;i++){
        const u=(i+.5)/CORE,d=length*u;
        const width=.058+d*(.19+.085*d);
        const wobble=.029*d*Math.sin(9*d-42*time);
        puff(tip.x+side*d,tip.y+d*slope-.017*d*d+wobble,tip.z+.13*u,
          width*1.35+length/CORE*2,width,tilt,.76/(1+3.6*u),i*4.7-time*5,1);
      }
      // Recover emissions between frames, including on slow devices.
      const current=Math.floor(time/INTERVAL);
      for(let k=Math.max(lastPuff+1,Math.ceil(lastTime/INTERVAL),current-5);k<=current;k++){
        const e=eddies[k%PUFFS];
        e.born=k*INTERVAL;e.x=tip.x;e.y=tip.y;e.z=tip.z;
        e.side=side;e.slope=slope;e.reach=reach;e.hit=gap<=SPRAY.reach;
      }
      lastPuff=current;
    }
    lastTime=time;
    for(const e of eddies){
      const age=time-e.born;
      if(age<0||age>=1.13)continue;
      const velocity=SPRAY.speed*(.85+.26*e.spin);
      const d=Math.min(e.reach,velocity*age);
      const after=Math.max(0,age-d/velocity);
      const expansion=1-Math.exp(-4.4*after);
      const drift=(e.hit?.09:1.14)+e.spin*1.16;
      const radius=.044+d*d*.105+expansion*(.9+.48*e.radius);
      const spread=(.068*d+.77*expansion)*e.radius;
      const x=e.x+e.side*(d+drift*expansion);
      const y=e.y+d*e.slope-.017*d*d+spread*Math.sin(e.angle)-.58*after*after;
      const z=e.z+Math.cos(e.angle)*spread+expansion*.83;
      const alpha=(.41-.21*expansion)*(1-ease(.26,1.13,age))*ease(0,.19,d);
      puff(x,y,z,radius*1.26,radius,e.angle+age*e.spin*3,alpha,e.angle+age*.76,0);
    }
    cloud.count=count;cloud.visible=count>0;
    if(count)cloud.instanceMatrix.needsUpdate=appearance.needsUpdate=true;
  };
}
