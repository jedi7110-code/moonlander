// Pictures of the cap by itself, under the cabin's lamps.
//   const {pictures}=await import('/obs/@fs/…/studies/cap/look.js');document.body.append(await pictures())
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createCap,loadCap} from '../../src/obs/cap.js';
import {CABIN_AMBIENCE} from '../../src/obs/lighting.js';
export async function pictures({dyes=['navy'],views=[[.55,.35,1],[1,.12,.1],[-.6,.25,-1],[.2,1,.35],[.15,-.8,.7]],width=620,height=520,distance=1.1,fov:angle=17,aim=[0,.05,.03]}={}){
  await loadCap();
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=CABIN_AMBIENCE.exposure;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x8d938c);scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
  scene.add(new THREE.HemisphereLight(CABIN_AMBIENCE.sky,CABIN_AMBIENCE.ground,CABIN_AMBIENCE.ambient));
  const key=new THREE.DirectionalLight(CABIN_AMBIENCE.key,CABIN_AMBIENCE.keyPower);key.position.set(-5,12,15);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-.3,right:.3,top:.3,bottom:-.3,near:15,far:25});key.shadow.bias=-.0002;key.shadow.normalBias=.0015;
  const fill=new THREE.DirectionalLight(CABIN_AMBIENCE.fill,CABIN_AMBIENCE.fillPower);fill.position.set(12,7,9);scene.add(key,fill);
  const {taraironLogo}=await new THREE.TextureLoader().loadAsync('/obs/assets/obs/tarairon-logo.svg').then(map=>({taraironLogo:map}),()=>({}));
  const out=document.createElement('canvas'),g=out.getContext('2d');out.width=width*views.length;out.height=height*dyes.length;
  dyes.forEach((dye,j)=>{
    const cap=createCap(dye,taraironLogo?{embroidery:new THREE.MeshStandardMaterial({map:taraironLogo,alphaTest:.4,color:0xf1eee3,roughness:1})}:{});scene.add(cap);
    views.forEach((view,i)=>{const camera=new THREE.PerspectiveCamera(angle,width/height,.05,9),at=new THREE.Vector3(...aim);camera.position.copy(at).addScaledVector(new THREE.Vector3(...view).normalize(),distance);camera.lookAt(at);renderer.render(scene,camera);g.drawImage(renderer.domElement,i*width,j*height);});
    scene.remove(cap);
  });
  return out;
}
