// Workbench for the changed Curtis: every action on its own clock, from any side.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {loadCreature} from './creature-model.js';
import {CreatureActor} from './creature-motion.js';
import {pursuitGait} from './incident-gait.js';
import {incidentFrame,CONTROL_AT,FALL_SECONDS,WAKING} from './curtis-incident.js';
import {feedingFrame} from './incident-feeding.js';

const $=s=>document.querySelector(s),canvas=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const scene=new THREE.Scene();scene.background=new THREE.Color('#15191c');scene.fog=new THREE.Fog('#15191c',8,17);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
const camera=new THREE.PerspectiveCamera(32,1,.05,40),controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.maxDistance=12;
function spot(colour,power,x,y,z,shadow){
  const l=new THREE.SpotLight(colour,power,0,.55,.7,2);l.position.set(x,y,z);l.target.position.set(0,1.1,.6);
  if(shadow){l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.bias=-.0002;l.shadow.normalBias=.012;l.shadow.radius=5;l.shadow.camera.near=1;l.shadow.camera.far=14;}
  scene.add(l,l.target);
}
spot('#ffe3c4',150,-3,5,4.6,true);spot('#8fc4ff',130,3.6,3.8,-3.2,true);spot('#ff9a78',26,3.8,1.2,4);
const tile=document.createElement('canvas');tile.width=tile.height=256;const g=tile.getContext('2d');
g.fillStyle='#5a6063';g.fillRect(0,0,256,256);g.strokeStyle='#34393c';g.lineWidth=3;g.strokeRect(0,0,256,256);
const map=new THREE.CanvasTexture(tile);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(24,24);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
const floor=new THREE.Mesh(new THREE.PlaneGeometry(24,24),new THREE.MeshStandardMaterial({map,roughness:.48,metalness:.25,envMapIntensity:.25}));
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);

// Target heights are metres above the deck, measured from his hind feet.
const VIEWS={斜め:[[-3.9,1.9,5.2],[0,1.05,.65]],横:[[-7,1.4,.7],[0,1.1,.7]],左:[[7,1.4,.7],[0,1.1,.7]],正面:[[0,1.5,7],[0,1.1,.6]],背中:[[2.9,3.1,-4.2],[0,1.1,.5]],顔:[[-.9,1.85,3.9],[0,1.72,1.6]],手:[[-2.4,.9,3.6],[-.5,.5,1.25]]};
const pace=(speed,weight=1)=>t=>({gait:{stride:speed*t,stepWeight:weight,time:9}});
const ACTIONS={
  待機:{length:12,at:()=>({})},威嚇:{length:12,at:()=>({menace:1})},
  徘徊:{length:12,at:pace(.92)},追跡:{length:8,at:pace(1.9)},
  飛びかかり:{length:1.6,at:t=>({menace:.6,acts:t<.88?{swipe:t}:{}})},
  叩き壊す:{length:1.8,at:t=>({menace:.6,acts:t<1.03?{smash:t}:{}})},
  自我が出る:{length:WAKING.over+.6,at:t=>({gait:{stride:1.33,stepWeight:0,time:9},menace:t>WAKING.lost?1:.2,acts:t<WAKING.over?{wake:{age:t,say:Math.max(0,Math.sin(t*7))*Number(t>5&&t<7||t>8.8&&t<11)}}:{}})},
  被弾:{length:1.6,at:t=>({acts:t<.92?{stun:t}:{}})},
  噴射:{length:2.6,at:t=>({acts:{spray:t>.2&&t<1.6}})},
  倒れる:{length:2.4,at:t=>({acts:{fall:Math.min(FALL_SECONDS,t),toward:camera.position.x<0?-1:1}})},
  捕食:{length:12,at:t=>({acts:{feed:feedingFrame(t)}})}
};
const state={action:'威嚇',speed:1,view:'斜め',time:0},frame=incidentFrame(CONTROL_AT);
function show(name){const [p,t]=VIEWS[name];camera.position.fromArray(p);controls.target.fromArray(t);controls.update();}
function buttons(id,names,label=String){
  for(const value of names){
    const b=document.createElement('button');b.textContent=label(value);b.setAttribute('aria-pressed',value===state[id]);
    b.onclick=()=>{state[id]=value;for(const o of $('#'+id).querySelectorAll('button'))o.setAttribute('aria-pressed',o===b);if(id==='view')show(value);if(id==='action')state.time=0;};
    $('#'+id).append(b);
  }
}
buttons('action',Object.keys(ACTIONS));buttons('speed',[1,.25,0],s=>s===1?'等速':s?'1/4':'停止');buttons('view',Object.keys(VIEWS));
function size(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?46:32;camera.updateProjectionMatrix();}
addEventListener('resize',size);size();show(state.view);
try{
  const creature=await loadCreature({anisotropy:renderer.capabilities.getMaxAnisotropy()}),actor=new CreatureActor(creature);
  for(const m of Object.values(creature.materials))m.envMapIntensity=.32;
  scene.add(actor.group);
  function pose(action,t){
    const {gait,acts={},menace=0}=ACTIONS[action].at(t);
    const fight={curtisStairs:null,side:-1,stepWeight:0,stride:0,time:9,...gait};
    actor.group.updateMatrixWorld(true);
    actor.pose(t,{gait:pursuitGait(frame,CONTROL_AT+t,fight),acts,menace,look:actor.toLocal(acts.fall!=null||acts.feed?new THREE.Vector3(0,1.4,6):camera.position)});
    map.offset.y=-fight.stride;
  }
  let last=performance.now(),held=false;
  renderer.setAnimationLoop(now=>{
    const dt=Math.min(.05,(now-last)/1000);last=now;if(held)return;
    state.time=(state.time+dt*state.speed)%ACTIONS[state.action].length;
    pose(state.action,state.time);controls.update();renderer.render(scene,camera);
  });
  // A sheet of stills for reviewing timing: study.sheet('倒れる',[0,.2,.4],'横')
  function sheet(action,times,view,columns=4,from=.25){
    held=true;const out=$('#sheet'),w=480,h=400,rows=Math.ceil(times.length/columns),c=out.getContext('2d');
    out.width=w*columns;out.height=h*rows;out.style.display='block';out.style.objectFit='contain';
    const ratio=renderer.getPixelRatio();renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();show(view);
    const begin=Math.max(0,times[0]-from);let at=begin;actor.last=1e9;
    times.forEach((t,i)=>{
      for(;at<t;at+=1/60)pose(action,at);
      pose(action,t);renderer.render(scene,camera);
      c.drawImage(canvas,i%columns*w,Math.floor(i/columns)*h);c.fillStyle='#fff';c.font='18px sans-serif';c.fillText(t.toFixed(2),i%columns*w+8,Math.floor(i/columns)*h+22);
    });
    renderer.setPixelRatio(ratio);size();
  }
  const live=()=>{held=false;$('#sheet').style.display='none';};
  let tris=0;creature.group.traverse(o=>{if(o.isMesh)tris+=o.geometry.index.count/3;});
  $('#status').textContent=`${Math.round(tris/1000)}千ポリゴン・骨${creature.order.length}本。ドラッグで回転、ホイールで拡大。`;
  Object.assign(window,{study:{THREE,scene,camera,renderer,creature,actor,state,pose,sheet,live,show,controls,ACTIONS}});
}catch(error){$('#status').textContent='モデルを読み込めませんでした: '+error.message;console.error(error);}
