// Milo and Curtis in the cabin itself, under its own lamps, from any place in it.
//   const C=await import('/obs/@fs/…/studies/crew-figures/cabin.js');await C.ready;
//   C.stand('milo',{x:2.9,z:.4,yaw:.3});C.shoot({from:[2.4,1.6,2],to:[2.9,1.6,.4]})
import * as THREE from 'three';
// (a page nobody looks at has its timers slowed to one a minute: messages are not)
const line=new MessageChannel(),waiting=[],later=window.setTimeout.bind(window);line.port1.onmessage=()=>waiting.shift()?.();
const soon=callback=>{waiting.push(callback);line.port2.postMessage(0);};
window.setTimeout=(callback,delay=0,...rest)=>delay>60?later(callback,delay,...rest):(soon(()=>callback(...rest)),0);
window.requestAnimationFrame=callback=>{soon(()=>callback(performance.now()));return 0;};
const {ObservationView}=await import('/obs/obs/view.js');
const {createCurtis}=await import('/obs/obs/curtis-model.js');
const {createMiloToon}=await import('/obs/obs/milo-toon.js');
const {animateMilo}=await import('/obs/obs/characters.js');
const {positionY}=await import('/obs/obs/ship.js');
const {FLOORS,getStation}=await import('/obs/obs/layout.js');
export let view,curtis,toon;
export const deck=positionY(FLOORS[getStation('lounge').floor].y);
export const ready=(async()=>{
  const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:0;top:0;width:960px;height:600px';document.body.append(canvas);
  view=await ObservationView.create(canvas);view.observer.disconnect();
  curtis=await createCurtis();toon=createMiloToon(curtis);view.scene.add(curtis);view.cat.visible=false;
})();
const roots=()=>({milo:view.milo,curtis});
export function stand(who,{x,z=.5,yaw=0,y=deck,...pose}={}){
  const root=roots()[who];root.position.set(x,y,z);root.rotation.y=yaw;
  animateMilo(root,{moving:false,climbing:false,facing:1,time:1,dt:0,...pose});root.position.set(x,y,z);if(pose.action===undefined)root.rotation.y=yaw;
  root.updateMatrixWorld(true);return root;
}
export function shoot({from,to,fov=34,width=960,height=600,growth=0}){
  view.hairGrowth.setGrowth(growth);
  const camera=new THREE.PerspectiveCamera(fov,width/height,.03,150);camera.position.set(from[0],deck+from[1],from[2]);camera.lookAt(to[0],deck+to[1],to[2]);
  view.renderer.setPixelRatio(1);view.renderer.setSize(width,height,false);view.cabinToon.update(width,height,3,15);view.characterToon.forEach(t=>t.update(width,height));toon.update(width,height);
  view.scene.updateMatrixWorld(true);const start=performance.now();view.renderer.render(view.scene,camera);view.renderer.getContext().finish?.();
  const out=document.createElement('canvas');out.width=width;out.height=height;out.getContext('2d').drawImage(view.renderer.domElement,0,0);out.ms=performance.now()-start;return out;
}
export const row=pictures=>{const c=document.createElement('canvas');c.width=pictures.reduce((s,p)=>s+p.width,0);c.height=pictures[0].height;let x=0;for(const p of pictures){c.getContext('2d').drawImage(p,x,0);x+=p.width;}return c;};
export const send=async(name,canvas)=>(await fetch('http://127.0.0.1:8778/'+name,{method:'POST',body:canvas.toDataURL('image/jpeg',.92)})).text();
