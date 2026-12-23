// Workbench: today's Lucy and the rebuilt one on the same clock.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {loadCabinLucy,createCabinLucy,animateCabinLucy} from './lucy-cabin.js';
import {createLucyToon} from './lucy-toon.js';
import {createLucyRunRig} from './lucy-run-rig.js';
import {RUN_SPEED} from './lucy-run-motion.js';
import {loadLucyFur,dressLucy} from './lucy-fur.js';

const $=s=>document.querySelector(s),canvas=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,stencil:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.localClippingEnabled=true;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
const scene=new THREE.Scene();scene.background=new THREE.Color('#1a1d1f');scene.fog=new THREE.Fog('#1a1d1f',4,9);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
const camera=new THREE.PerspectiveCamera(28,1,.02,30),controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.maxDistance=6;
function spot(colour,power,x,y,z,shadow){
  const l=new THREE.SpotLight(colour,power,0,.5,.8,2);l.position.set(x,y,z);l.target.position.set(0,.15,0);
  if(shadow){l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.bias=-.0002;l.shadow.normalBias=.004;l.shadow.radius=4;l.shadow.camera.near=.5;l.shadow.camera.far=7;}
  scene.add(l,l.target);
}
spot('#fff0dd',30,-1.6,2.6,2.2,true);spot('#bcd8ff',18,1.8,1.9,-2.0,true);
const tile=document.createElement('canvas');tile.width=tile.height=256;const g=tile.getContext('2d');
g.fillStyle='#565c5f';g.fillRect(0,0,256,256);g.strokeStyle='#3c4246';g.lineWidth=2;g.strokeRect(0,0,256,256);
const map=new THREE.CanvasTexture(tile);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(40,40);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,12),new THREE.MeshStandardMaterial({map,roughness:.7,envMapIntensity:.3}));
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);

const VIEWS={斜め:[1.35,.62,1.75,.17],横:[2.3,.26,0,.17],左横:[-2.3,.26,0,.17],正面:[0,.36,2.3,.19],後ろ:[-1.2,.75,-1.8,.17],顔:[.20,.38,1.02,.345,.36],横顔:[.72,.40,.48,.345,.36],足:[.55,.16,.95,.05,.1],上:[.02,2.3,-.2,.1]};
// The options the cabin would pass at second t. `up` lifts her off the floor, `run` drives the gallop.
const HOP=[['prepare',.14],['flight',.56],['land',.18]];
function hop(t){
  let age=t%2.2-.3;if(age<0)return{mode:'idle'};
  for(const [phase,duration]of HOP){if(age<duration)return{mode:'idle',hop:{phase,age,duration,yaw:0,up:true},up:phase==='flight'?1.2*(age/duration)*(1-age/duration):0};age-=duration;}
  return{mode:'idle'};
}
const loop=(mode,seconds)=>t=>({mode,actionTime:t%seconds,remaining:seconds-t%seconds});
const ACTIONS={立つ:()=>({mode:'idle'}),歩く:()=>({moving:true,speed:SPEED}),走る:()=>({moving:true,speed:RUN_SPEED,run:true}),跳ぶ:hop,座る:()=>({mode:'look'}),伏せる:()=>({mode:'prone'}),
  食べる:()=>({mode:'eat'}),眠る:()=>({mode:'sleep'}),伸びる:loop('stretch',8),毛づくろい:()=>({mode:'groom'}),遊ぶ:()=>({mode:'play'})};
const state={show:'並べる',action:'立つ',speed:1,view:'斜め',time:0};
const SPEED=.26;
function show(name){
  const [x,y,z,h,ahead=0]=VIEWS[name],near=ahead>0;
  const both=state.show==='並べる',at=both&&(near||['横','左横'].includes(name))?1.5:1;
  camera.position.set(x*at,y,z*at+(near?0:0));controls.target.set(0,h,ahead*.9);controls.update();
}
function place(){
  const both=state.show==='並べる',gap=['顔','足','正面','後ろ'].includes(state.view)?.17:0;
  // Beside each other in a front view, one behind the other never.
  const across=both?(gap||.30):0;
  const side=['横','左横','横顔'].includes(state.view);
  cats.forEach((c,i)=>{c.visible=both||(state.show==='今の猫')===(i===0);
    const s=i?1:-1;c.position.set(side?0:s*across,0,side?(state.view==='左横'?1:-1)*s*(both?(state.view==='横顔'?.30:.46):0):0);
    if(side&&state.view==='横顔')c.position.z-=0;});
}
function buttons(id,names,label=String){
  for(const value of names){
    const b=document.createElement('button');b.textContent=label(value);b.setAttribute('aria-pressed',value===state[id]);
    b.onclick=()=>set(id,value);b.dataset.v=value;$('#'+id).append(b);
  }
}
function set(id,value){
  state[id]=value;for(const o of $('#'+id).querySelectorAll('button'))o.setAttribute('aria-pressed',o.dataset.v===String(value));
  if(id==='view'||id==='show'){place();show(state.view);}if(id==='action')state.time=0;
}
function size(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?40:28;camera.updateProjectionMatrix();}
const cats=[];
buttons('show',['並べる','今の猫','試作']);buttons('action',Object.keys(ACTIONS));buttons('speed',[1,.25,0],s=>s===1?'等速':s?'1/4':'停止');buttons('view',Object.keys(VIEWS));
addEventListener('resize',size);size();
try{
  const [one,two,asset]=await Promise.all([loadCabinLucy({deferGroomCache:true}),loadCabinLucy({deferGroomCache:true}),loadLucyFur({anisotropy:renderer.capabilities.getMaxAnisotropy()})]);
  const today=createCabinLucy(one,{random:()=>.5}),fresh=createCabinLucy(two,{random:()=>.5});
  // The wall that hides her in the ship is not here.
  for(const c of [today,fresh])c.traverse(m=>{if(m.isMesh)m.material.clippingPlanes=[];});
  const gallop=[today,fresh].map(createLucyRunRig);
  const toon=createLucyToon(today),dress=dressLucy(fresh,asset);
  for(const c of [today,fresh]){const holder=new THREE.Group();holder.add(c);scene.add(holder);cats.push(holder);}
  place();show(state.view);
  let clock=0;
  function pose(action,t,dt){
    const {up=0,speed=0,run=false,...o}=ACTIONS[action](t);clock+=dt;
    [today,fresh].forEach((c,i)=>{
      animateCabinLucy(c,{time:clock,dt:Math.max(dt,1e-4),yaw:0,headingControlled:true,facing:1,mode:'idle',walkDistance:speed*t,actionTime:t,remaining:60,...o});
      gallop[i].update({distance:speed*t,speed:run?speed:0});c.position.y=up;
    });
    dress.update({actionTime:t,...o});
    map.offset.y=-(speed*t/12*40)%1;
  }
  let last=performance.now(),held=false;
  const labels=[$('#tagOld'),$('#tagNew')],p=new THREE.Vector3();
  function frame(){toon.update(innerWidth,innerHeight);renderer.render(scene,camera);}
  renderer.setAnimationLoop(now=>{
    const dt=Math.min(.05,(now-last)/1000);last=now;if(held)return;
    state.time+=dt*state.speed;pose(state.action,state.time,dt*state.speed);controls.update();frame();
    labels.forEach((l,i)=>{p.copy(cats[i].position);p.y=.50;p.project(camera);l.style.display=cats[i].visible&&!VIEWS[state.view][4]?'':'none';l.style.left=(p.x+1)*50+'vw';l.style.top=(1-p.y)*50+'vh';});
  });
  // study.sheet([['歩く',.3,'横','並べる'],...]) lays out stills for review.
  function sheet(items,columns=3,w=700,h=520){
    held=true;const out=$('#sheet'),c=out.getContext('2d'),rows=Math.ceil(items.length/columns);
    out.width=w*columns;out.height=h*rows;out.style.display='block';
    const ratio=renderer.getPixelRatio();renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=28;camera.updateProjectionMatrix();
    items.forEach(([action,t,view,who='並べる',tune],i)=>{
      set('show',who);set('view',view);clock=2.0;for(let k=0;k<40;k++)pose(action,Math.max(0,t-(39-k)/30),1/30);
      controls.enableDamping=false;show(view);tune?.(camera);toon.update(w,h);renderer.render(scene,camera);
      c.drawImage(canvas,i%columns*w,Math.floor(i/columns)*h);
    });
    controls.enableDamping=true;renderer.setPixelRatio(ratio);size();
  }
  const live=()=>{held=false;$('#sheet').style.display='none';};
  $('#status').textContent=`左が今の猫、右が試作。毛は${dress.fur.geometry.instanceCount}層。ドラッグで回転、ホイールで拡大。`;
  Object.assign(window,{study:{THREE,scene,camera,renderer,today,fresh,dress,toon,state,set,pose,sheet,live,controls,cats}});
}catch(error){$('#status').textContent='モデルを読み込めませんでした: '+error.message;console.error(error);}
