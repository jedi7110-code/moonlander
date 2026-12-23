// Contact sheets of Milo and Curtis for looking over a motion frame by frame: the
// motions of tests/support/arm-motions.js, played on the finished figures.
//   const {sheet}=await import('/obs/@fs/…/studies/human-rebuild/sheet.js')
//   await sheet({who:'milo',motion:'walk',times:[0,.2,.4],views:['front','side']})
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CABIN_AMBIENCE} from '../../src/obs/lighting.js';
import {materials} from '../../src/obs/materials.js';
import {loadMiloHead} from '../../src/obs/head.js';
import {loadMiloBody} from '../../src/obs/milo-body.js';
import {createMilo} from '../../src/obs/characters.js';
import {createMiloToon} from '../../src/obs/milo-toon.js';
import {createCurtis} from '../../src/obs/curtis-model.js';
import {MILO_MOTIONS,curtisMotions} from '../../tests/support/arm-motions.js';
import {measureArm} from '../../src/obs/arm-limits.js';
import {loadCreature} from '../../src/obs/creature-model.js';
import {CreatureActor} from '../../src/obs/creature-motion.js';
import {createCurtisChange} from '../../src/obs/creature-change.js';
import {pursuitGait} from '../../src/obs/incident-gait.js';
import {incidentFrame} from '../../src/obs/curtis-incident.js';

// (a page nobody looks at gets no animation frames, for which the loading waits)
window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),0);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,stencil:true});
renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=CABIN_AMBIENCE.exposure;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.localClippingEnabled=true;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xb4bcc0);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
// (the cabin's own light, see src/obs/lighting.js)
scene.add(new THREE.HemisphereLight(CABIN_AMBIENCE.sky,CABIN_AMBIENCE.ground,CABIN_AMBIENCE.ambient));
const key=new THREE.DirectionalLight(CABIN_AMBIENCE.key,CABIN_AMBIENCE.keyPower),fill=new THREE.DirectionalLight(CABIN_AMBIENCE.fill,CABIN_AMBIENCE.fillPower);
key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0004;key.shadow.normalBias=.012;Object.assign(key.shadow.camera,{left:-1.4,right:1.4,top:1.4,bottom:-1.4,near:.5,far:9});
scene.add(key,key.target,fill,fill.target);
const VIEWS={front:[.25,.12,1],side:[-1,.12,.15],left:[1,.12,.15],back:[-.3,.15,-1],slant:[-.75,.2,.8]};
const people={};
let ink=true;export const setInk=on=>{ink=on;};
export async function person(who){
  if(people[who])return people[who];
  let root;
  if(who==='curtis')root=await createCurtis();
  else if(who==='changing'){
    // Curtis with the creature waiting in him: motion 'the change', on the clock of the incident.
    const [figure,creature]=await Promise.all([createCurtis(),loadCreature({anisotropy:8})]);root=figure;
    const actor=new CreatureActor(creature),carrier=new THREE.Group();carrier.add(root,actor.group);
    const change=createCurtisChange(root,actor),step=t=>{const frame=incidentFrame(t);change.render(frame,t,{gait:pursuitGait(frame,t),acts:{toward:1},look:new THREE.Vector3(0,1.5,3),menace:0});};
    root.userData.play=function*(){for(let t=7.26;incidentFrame(t).phase<2;t+=1/60){step(t);yield t;}};
  }
  else{const [m,head]=await Promise.all([materials(),loadMiloHead(),loadMiloBody()]);root=createMilo(m,head);}
  root.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;if(o.material.isMeshStandardMaterial&&!o.material.envMap)o.material.envMapIntensity=CABIN_AMBIENCE.environment;}});
  return people[who]={root,toon:ink?createMiloToon(root):{update(){}}};
}
const point=new THREE.Vector3(),turn=new THREE.Quaternion();
// aim: a height on the body, or one of its joints ('hand-1': the right hand)
function shoot(root,{view,aim=.95,distance=3.4,width,height,fov=32}){
  scene.updateMatrixWorld(true);const {body,arms}=root.userData;
  if(typeof aim==='string'){const rig=arms.find(a=>a.side===Number(aim.match(/-?1$/)[0]));rig[aim.replace(/-?1$/,'')].getWorldPosition(point);}
  else body.localToWorld(point.set(0,aim,0));
  const camera=new THREE.PerspectiveCamera(fov,width/height,.02,40),way=new THREE.Vector3(...(Array.isArray(view)?view:VIEWS[view])).normalize().applyQuaternion(root.getWorldQuaternion(turn));
  camera.position.copy(point).addScaledVector(way,distance);camera.lookAt(point);
  key.position.copy(point).add(new THREE.Vector3(-1.4,3,2.6).applyQuaternion(turn));key.target.position.copy(point);
  fill.position.copy(point).add(new THREE.Vector3(3,1.5,-2).applyQuaternion(turn));fill.target.position.copy(point);
  renderer.setSize(width,height,false);renderer.render(scene,camera);return renderer.domElement;
}
export async function sheet({who='milo',motion,times,views=['front','side'],width=300,height=440,labels=true,prepare,...options}){
  const {root,toon}=await person(who),canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  canvas.width=width*times.length;canvas.height=height*views.length;c.font='13px sans-serif';
  const play=motion==='the change'?root.userData.play():motion.startsWith('curtis, ')?[...{*[Symbol.iterator](){for(const [name,frames]of curtisMotions(root,1/60))if(name===motion){yield frames;return;}}}][0]:MILO_MOTIONS[motion](root,1/60);
  let i=0;
  for(const t of play){
    if(t<times[i]-1e-6)continue;
    let top=root;while(top.parent)top=top.parent;const added=top!==scene;if(added)scene.add(top);
    prepare?.(root);toon.update(width,height);
    views.forEach((view,j)=>c.drawImage(shoot(root,{view,width,height,...options}),i*width,j*height));
    if(labels){
      c.fillStyle='#000a';c.fillRect(i*width,0,width,38);c.fillStyle='#fff';
      root.userData.arms.forEach((rig,k)=>{const m=measureArm(rig);c.fillText(`${k?'左':`${t.toFixed(2)}s 右`} ひじ${m.flexion.toFixed(0)} ひねり${m.turn.toFixed(0)} 手首${m.palmar.toFixed(0)}/${m.sideways.toFixed(0)}`,i*width+4,15+k*17);});
    }
    if(added)scene.remove(top);
    if(++i===times.length)break;
  }
  play.return?.();return canvas;
}
export const send=async(name,canvas)=>(await fetch('http://127.0.0.1:8778/'+name,{method:'POST',body:canvas.toDataURL('image/jpeg',.9)})).text();
