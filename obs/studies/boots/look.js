// The boots by themselves, from any side, under the cabin's light.
//   const L=await import('/obs/@fs/…/studies/boots/look.js');await L.send('a.jpg',await L.sheet())
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CABIN_AMBIENCE} from '../../src/obs/lighting.js';
import {loadCrewBoots,crewBoot} from '../../src/obs/crew-boots.js';

const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=CABIN_AMBIENCE.exposure;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xb4bcc0);scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
scene.add(new THREE.HemisphereLight(CABIN_AMBIENCE.sky,CABIN_AMBIENCE.ground,CABIN_AMBIENCE.ambient));
const key=new THREE.DirectionalLight(0xfff4e6,2.2);key.position.set(.6,1.1,.8);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-.4,right:.4,top:.4,bottom:-.4,near:.1,far:3});key.shadow.normalBias=.002;key.shadow.bias=-.0002;scene.add(key);
const fill=new THREE.DirectionalLight(0xcfe0ff,.7);fill.position.set(-1,.5,.3);scene.add(fill);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.MeshStandardMaterial({color:0x5b6164,roughness:.9}));floor.rotation.x=-Math.PI/2;floor.position.y=-.107;floor.receiveShadow=true;scene.add(floor);
export const VIEWS={outside:[1,.12,0],inside:[-1,.12,0],quarter:[.75,.35,.8],front:[0,.18,1],back:[.12,.15,-1],top:[.15,1,.25],under:[.5,-.8,.35]};
let made='';
export async function sheet({kinds=['brown','black'],views=['outside','quarter','front','back','inside'],width=520,height=460,distance=.72,aim=[0,.005,.04],version=''}={}){
  if(made!==version){const {useCrewBoots}=await import('../../src/obs/crew-boots.js');useCrewBoots(null);made=version;}
  await loadCrewBoots(version?`/obs/assets/obs/crew/`:undefined);
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');canvas.width=width*views.length;canvas.height=height*kinds.length;
  const camera=new THREE.PerspectiveCamera(30,width/height,.02,10);
  kinds.forEach((kind,j)=>{
    const boot=crewBoot(1,kind);scene.add(boot);
    views.forEach((view,i)=>{const way=new THREE.Vector3(...(Array.isArray(view)?view:VIEWS[view])).normalize();floor.visible=way.y>0;camera.position.set(...aim).addScaledVector(way,distance);camera.lookAt(...aim);renderer.setSize(width,height,false);renderer.render(scene,camera);c.drawImage(renderer.domElement,i*width,j*height);});
    boot.removeFromParent();
  });
  return canvas;
}
export const send=async(name,canvas,port=8778)=>(await fetch('http://127.0.0.1:'+port+'/'+name,{method:'POST',body:canvas.toDataURL('image/jpeg',.93)})).text();
