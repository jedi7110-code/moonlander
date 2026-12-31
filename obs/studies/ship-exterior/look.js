// Contact sheets of both craft under the film's own light, for judging the finish and measuring its cost.
//   const L=await import('/obs/studies/ship-exterior/look.js');await L.sheet('bow.jpg',['bow','bridge'])
// Pictures go to a small receiver on 127.0.0.1:8794 (POST body: a JPEG data URL).
import * as THREE from 'three';
import {createProductionExterior,EXTERIOR_SOFT_PANEL_LINES} from '../../src/obs/exterior-production.js';
import {createExteriorShadow} from '../../src/obs/exterior-shadow.js';
import {createExteriorDissolve} from '../../src/obs/exterior-dissolve.js';
import {createExteriorGasPass} from '../../src/obs/exterior-gas-pass.js';
import {createExteriorOptics} from '../../src/obs/exterior-optics.js';
import {createDistantStars} from '../../src/obs/exterior-stars.js';
import {createExteriorPlanet} from '../../src/obs/exterior-planet.js';
import {applyExteriorProbePose} from '../../src/obs/exterior-probe-flight.js';
import {sampleExteriorCinemaFrame} from '../../src/obs/exterior-cinematic.js';

const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color('#030609');
const dissolve=createExteriorDissolve(renderer,{samples:4});
const sun=new THREE.DirectionalLight(new THREE.Color(0xffffff).lerp(new THREE.Color(0xfff2d4),.5),3.15);
const bounce=new THREE.DirectionalLight(0x8ca7bd,.65);
const stars=createDistantStars(),planet=createExteriorPlanet({});
scene.add(new THREE.HemisphereLight(0xc4d5e1,0x394b53,.68),sun,bounce,sun.target,bounce.target,stars.haze,stars.field,planet.body);
export const view={renderer,scene,ship:null,body:null};
let shadows,gas,optics;
export async function ready(){
  if(view.ship)return view.ship;
  const started=performance.now(),ship=createProductionExterior({panelLines:EXTERIOR_SOFT_PANEL_LINES});
  view.motherMs=performance.now()-started;ship.setCoreScale(2.6);scene.add(ship.root);
  const probeStarted=performance.now();await ship.prepareProbe();view.probeMs=performance.now()-probeStarted;
  shadows=createExteriorShadow(sun,ship);gas=createExteriorGasPass(renderer,ship.probeThrusters.gas);optics=createExteriorOptics(ship);
  view.ship=ship;ship.setAngle(55*Math.PI/180);return ship;
}
// Put the newest build on, without a page reload.
export async function dress(names=['tarairon']){
  await ready();const stamp='?t='+Date.now(),base='/obs/assets/obs/exterior/';
  const B=await import('/obs/obs/exterior-craft-body.js'+stamp),D=await import('/obs/obs/exterior-craft-dress.js'+stamp);
  view.body?.dispose();view.probeBody?.dispose();const loader=new THREE.TextureLoader(),maps=[];
  for(const sheet of ['detail','normal']){const map=await loader.loadAsync(`${base}craft-${sheet}.webp${stamp}`);map.flipY=false;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;maps.push(map);}
  const M=await import('/obs/obs/exterior-craft-marks.js'+stamp),material=B.createCraftMaterial({detail:maps[0],relief:maps[1],rooms:true}),stock={material,ink:M.createCraftInk()};
  for(const name of names)stock[name]=await B.unpackCraft(await (await fetch(base+name+'.bin'+stamp)).arrayBuffer());
  if(stock.tarairon){view.body=D.dressMothership(view.ship,stock);view.body.setEnabled(true);}
  if(stock.barramundi){view.probeBody=D.dressProbe(view.ship,stock);view.probeBody.setEnabled(true);}
  view.material=material;return Object.fromEntries(names.map(name=>[name,Object.fromEntries(Object.entries(stock[name].nodes).map(([k,v])=>[k,v.reduce((n,q)=>n+q.triangles,0)]))]));
}
// Fixed cameras: [space, eye, target, fov]. "core" is measured on the hull drawing (scaled 2.6), "pod" and "lander" in metres.
export const VIEWS={
  whole:['world',[-90,38,70],[-2,0,0],40],whole2:['world',[84,-46,74],[2,-2,0],40],side:['world',[-2,14,130],[-2,0,0],38],top:['world',[8,130,18],[-2,0,0],40],
  bow:['core',[27,6,12],[13,.4,0],34],bowlow:['core',[24,-9,11],[12,-.4,0],34],bridge:['core',[20.5,5.4,5.2],[14.4,2.0,0],30],bridgeside:['core',[13.4,2.8,10.5],[12.6,1.2,0],32],
  neck:['core',[8,3.5,13.5],[5.4,.2,0],36],hatch:['core',[5.2,1.0,8.4],[4,0,3.1],32],bearing:['core',[4.4,5.4,10.6],[-1.6,.4,0],38],
  aft:['core',[-24,7.5,22],[-13,.3,0],36],aftside:['core',[-12.6,2.2,20],[-12.6,.3,7],34],tanks:['core',[-19,11.5,11.5],[-12.6,4.4,0],34],
  engines:['core',[-33,6,14],[-17.5,0,0],38],engineclose:['core',[-25,3.6,9.4],[-18.4,.4,4],36],
  pod:['pod',[24,17,-34],[0,0,0],38],podwindow:['pod',[8,3,-17],[2,0,-3.4],38],podend:['pod',[27,3,-9],[14,-.4,0],36],podroof:['pod',[14,18,14],[0,5,0],38],mount:['pod',[12,-19,-19],[0,-6,0],38],
  lander:['lander',[7.4,4.6,9.2],[0,3,0],36],landerside:['lander',[11.4,3.6,-2.2],[0,3,0],34],landerrear:['lander',[-7,5.4,-9.4],[0,3,0],36],landerlow:['lander',[5.6,.5,8.6],[0,2.4,0],38],
  hubclose:['core',[3.2,-4.6,10.4],[-1.2,-1.4,1.6],38],podfront:['pod',[13,3.5,-19],[1,0,0],38],dock:['lander',[5.2,3.6,7.6],[0,6.0,0],34],landerfront:['lander',[0,3.4,12],[0,3,0],36],landertop:['lander',[4.4,9.6,5.6],[0,4.4,0],36],landerdoor:['lander',[1.9,4.2,5.6],[.1,3.5,1.4],36],landerleg:['lander',[5.6,2.0,5.0],[2.2,1.1,1.9],34],landerjets:['lander',[4.6,4.2,3.4],[1.6,3.1,.2],34],
};
export const FILM=[24,29,37,46,55.5,58,62.4,72,81,84,92,100,112,130];
export function place(name){
  const ship=view.ship,camera=new THREE.PerspectiveCamera(38,1,.1,4000);
  if(typeof name==='number')return null;
  const [space,eye,target,fov]=VIEWS[name],host={world:ship.root,core:ship.core,pod:ship.pods[0],lander:ship.dockedLander}[space];
  host.updateWorldMatrix(true,true);const at=p=>host.localToWorld(new THREE.Vector3(...p));
  camera.position.copy(at(eye));camera.up.set(0,1,0);if(space==='pod')camera.up.transformDirection(host.matrixWorld);
  camera.fov=fov;camera.lookAt(at(target));camera.near=space==='lander'?.2:space==='world'?10:1;return camera;
}
const size=new THREE.Vector2();
function reset(){
  const ship=view.ship;ship.root.scale.setScalar(1);ship.root.position.set(0,0,0);ship.setAngle(55*Math.PI/180);ship.rotor.visible=true;for(const pod of ship.pods)pod.visible=true;
  applyExteriorProbePose(ship,{visible:true,position:[0,0,0],rotation:[0,0,0],latched:true});bounce.position.set(-38,-15,-30);bounce.target.position.set(0,0,0);planet.show(null);
}
export function draw(name,width,height,{lit=false}={}){
  renderer.setSize(width,height,false);const ship=view.ship;let info={triangles:0,calls:0};
  if(typeof name==='number'){
    const film=sampleExteriorCinemaFrame(name,{opening:true,approach:'bow',ending:'underside',docking:'probe-follow',coreScale:2.6,phase:55*Math.PI/180,aspect:width/height});
    dissolve.render({...film,shot:{...film.shot,fade:0}},(shot,target,gasTarget)=>{
      ship.root.scale.setScalar(shot.shipScale??1);ship.root.position.x=shot.shipX;ship.root.visible=true;ship.setAngle(shot.angle);applyExteriorProbePose(ship,shot.probe);
      ship.rotor.visible=shot.rotorVisible!==false;for(const pod of ship.pods)pod.visible=shot.habitatsVisible;
      const camera=new THREE.PerspectiveCamera(shot.fov,width/height,shot.near,shot.far);camera.position.fromArray(shot.eye);camera.up.fromArray(shot.up);camera.lookAt(...shot.target);
      planet.setVariant(shot.planet?.variant??'current');planet.body.scale.setScalar(shot.planet?.scale??1);planet.show(shot.planet?.position);
      shadows.update(shot);bounce.position.set(shot.shipX-38,-15,-30);bounce.target.position.set(shot.shipX,0,0);stars.follow(camera);
      renderer.getDrawingBufferSize(size);optics.setEnabled(true);optics.update(camera,size,shot.optics);const more=gas.render(scene,camera,target,gasTarget);
      info=renderer.info.render;return more;
    });
    return info;
  }
  reset();const camera=place(name);camera.aspect=width/height;camera.updateProjectionMatrix();optics.setEnabled(false);
  const near=VIEWS[name][0]==='lander';shadows.update({id:near?'lander':'whole'});
  const sunAt=sun.position.clone(),sunTo=sun.target.position.clone();
  // The film's sun is low and behind; "lit" turns it to the camera's shoulder so shape and joints can be inspected.
  if(lit){sun.position.copy(sun.target.position).add(camera.position.clone().sub(sun.target.position).normalize().multiplyScalar(110).add(new THREE.Vector3(30,70,0)));}
  stars.follow(camera);
  dissolve.render({from:camera,to:null,mix:0},(_,target,gasTarget)=>{const more=gas.render(scene,camera,target,gasTarget);info={...renderer.info.render};return more;});
  sun.position.copy(sunAt);sun.target.position.copy(sunTo);return info;
}
export async function send(name,canvas,quality=.92){await fetch('http://127.0.0.1:8794/'+name,{method:'POST',body:canvas.toDataURL('image/jpeg',quality)});}
export async function sheet(file,names,{width=900,height=600,columns=2,lit=false}={}){
  await ready();const rows=Math.ceil(names.length/columns),out=document.createElement('canvas'),c=out.getContext('2d');out.width=width*columns;out.height=height*rows;
  const costs={};names.forEach((name,i)=>{
    const {triangles,calls}=draw(name,width,height,{lit});costs[name]=[triangles,calls];const x=i%columns*width,y=Math.floor(i/columns)*height;
    c.drawImage(renderer.domElement,x,y);c.fillStyle='#fff';c.font='16px sans-serif';c.fillText(String(name)+(lit?' / lit':''),x+10,y+22);
  });
  await send(file,out);return costs;
}
// The model it replaces beside the new one, from the same cameras.
export async function compare(file,names,{width=1000,height=600,lit=false}={}){
  await ready();const out=document.createElement('canvas'),c=out.getContext('2d');out.width=width*2;out.height=height*names.length;c.font='600 24px sans-serif';
  names.forEach((name,i)=>[false,true].forEach((on,k)=>{
    for(const body of [view.body,view.probeBody])body?.setEnabled(on);draw(name,width,height,{lit});c.drawImage(renderer.domElement,k*width,i*height);
    c.fillStyle='#fff';c.fillText(on?'新':'旧',k*width+18,i*height+36);
  }));
  for(const body of [view.body,view.probeBody])body?.setEnabled(true);await send(file,out,.9);
}
// GPU time per frame: render the same view many times and wait for the last one.
export async function cost(name,{width=1280,height=720,frames=60}={}){
  await ready();draw(name,width,height);const gl=renderer.getContext(),pixel=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  const started=performance.now();let info;for(let i=0;i<frames;i++)info=draw(name,width,height);
  const cpu=(performance.now()-started)/frames;gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);return{ms:+((performance.now()-started)/frames).toFixed(2),cpu:+cpu.toFixed(2),triangles:info.triangles,calls:info.calls};
}
