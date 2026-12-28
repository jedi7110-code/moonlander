// Pictures of the two heads as the browser draws them, for looking them over side by side.
//   const {heads}=await import('/obs/@fs/…/studies/crew-figures/look.js');document.body.append(await heads({who:'milo',days:[0,.4,1]}))
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {loadCrewHead} from '../../src/obs/crew-head.js';
import {CABIN_AMBIENCE} from '../../src/obs/lighting.js';

window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),0);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,stencil:true});
renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=CABIN_AMBIENCE.exposure;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x6c756f);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
// The cabin's own lamps: a warm key from the front left, a soft fill, the sky and the deck.
scene.add(new THREE.HemisphereLight(CABIN_AMBIENCE.sky,CABIN_AMBIENCE.ground,CABIN_AMBIENCE.ambient));
const key=new THREE.DirectionalLight(CABIN_AMBIENCE.key,CABIN_AMBIENCE.keyPower);key.position.set(-5,12,15);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
Object.assign(key.shadow.camera,{left:-.4,right:.4,top:.4,bottom:-.4,near:15,far:25});key.shadow.bias=-.0003;key.shadow.normalBias=.002;
const fill=new THREE.DirectionalLight(CABIN_AMBIENCE.fill,CABIN_AMBIENCE.fillPower);fill.position.set(12,7,9);scene.add(key,fill);
const VIEWS={front:[0,.02,1],slant:[-.75,.06,.8],side:[1,.02,.05],back:[.5,.2,-1],below:[.1,-.35,1],near:[-.25,.02,1]};
const people={};
// Set source.base before the first picture to look at a head that is not in the cabin yet.
export const source={};
export async function head(who){return people[who]??=await loadCrewHead(who,source);}
export async function heads({who='milo',views=['front','slant','back'],days=[0],width=520,height=600,distance=1.5,fov=14,aim=[-.11,1.5,.5],prepare}={}){
  const h=await head(who),canvas=document.createElement('canvas'),c=canvas.getContext('2d');canvas.width=width*views.length;canvas.height=height*days.length;
  h.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial&&!o.material.envMap)o.material.envMapIntensity=CABIN_AMBIENCE.environment;});
  scene.add(h);renderer.setSize(width,height,false);
  days.forEach((day,j)=>{
    h.userData.setGrowth(day);prepare?.(h);h.updateMatrixWorld(true);
    views.forEach((view,i)=>{
      const at=h.localToWorld(new THREE.Vector3(...aim)),camera=new THREE.PerspectiveCamera(fov,width/height,.05,20);
      camera.position.copy(at).addScaledVector(new THREE.Vector3(...(VIEWS[view]??view)).normalize(),distance);camera.lookAt(at);
      renderer.render(scene,camera);c.drawImage(renderer.domElement,i*width,j*height);
    });
  });
  scene.remove(h);return canvas;
}
export const stats=()=>renderer.info.render;
export const send=async(name,canvas)=>(await fetch('http://127.0.0.1:8778/'+name,{method:'POST',body:canvas.toDataURL('image/jpeg',.92)})).text();
