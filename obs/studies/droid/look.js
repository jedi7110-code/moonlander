// Contact sheets of the droid as the browser draws it, for judging the shape and every motion.
//   const L=await import('/obs/studies/droid/look.js');await L.sheet('turn.jpg',{views:L.TURN})
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createDroid} from '../../src/obs/droid-model.js';
import {loadDroidBody} from '../../src/obs/droid-body.js';
import {createCabinToon} from '../../src/obs/cabin-toon.js';
import {CABIN_AMBIENCE} from '../../src/obs/lighting.js';

const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=CABIN_AMBIENCE.exposure;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
export const scene=new THREE.Scene();scene.background=new THREE.Color(0x4a524c);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
scene.add(new THREE.HemisphereLight(CABIN_AMBIENCE.sky,CABIN_AMBIENCE.ground,CABIN_AMBIENCE.ambient));
const key=new THREE.DirectionalLight(CABIN_AMBIENCE.key,CABIN_AMBIENCE.keyPower);key.position.set(-5,12,15);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
Object.assign(key.shadow.camera,{left:-1.4,right:1.4,top:1.9,bottom:-1.4,near:10,far:30});key.shadow.bias=-.0003;key.shadow.normalBias=.004;
const fill=new THREE.DirectionalLight(CABIN_AMBIENCE.fill,CABIN_AMBIENCE.fillPower);fill.position.set(12,7,9);scene.add(key,fill);
export const TURN=[[2.35,1.5,3.25],[0,1.05,4],[4,1.05,0],[-2.2,1.6,-3.3]],HEAD=[[.55,1.62,1.2],[0,1.55,1.35],[1.35,1.6,.05],[-.6,1.75,-1.1]];
let droid,toon;
export async function ready(options){
  await loadDroidBody();if(droid){scene.remove(droid.root);toon.dispose();droid.dispose();}
  droid=createDroid({detail:'obs',balanceRotor:true,...options});scene.add(droid.root);
  toon=createCabinToon([droid.root]);toon.setStyle('cartoon');return droid;
}
export async function sheet(name,{views=TURN,target=[0,.84,0],fov=27,width=480,height=800,poses=[{}],face='neutral',outline=true}={}){
  if(!droid)await ready();
  const out=document.createElement('canvas'),c=out.getContext('2d');out.width=width*views.length;out.height=height*poses.length;
  renderer.setSize(width,height,false);toon.setStyle(outline?'cartoon':'flat');toon.update(width,height,2,10);
  poses.forEach(({mode='idle',time=0,pose={},root},j)=>{
    droid.update(time,mode,pose);if(root)droid.root.position.set(...root);droid.face.setExpression(face);scene.updateMatrixWorld(true);
    views.forEach((from,i)=>{const camera=new THREE.PerspectiveCamera(fov,width/height,.03,60);camera.position.set(...from);camera.lookAt(...target);renderer.render(scene,camera);c.drawImage(renderer.domElement,i*width,j*height);});
  });
  await fetch('http://127.0.0.1:8791/'+name,{method:'POST',body:out.toDataURL('image/jpeg',.92)});return renderer.info.render.triangles;
}
