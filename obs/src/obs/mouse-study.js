// Workbench: today's mouse and the rebuilt one, driven by the same state.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createCabinMouse} from './mouse.js';
import {loadMouseBody,createMouseBody} from './mouse-body.js';
import {MOUSE_RUN_SPEED,MOUSE_WALK_SPEED,MOUSE_TIMING} from './lucy-run-motion.js';
const BEFORE=1.70*5/3;      // the cabin's speed until 2026-12-23

const $=s=>document.querySelector(s),canvas=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene();scene.background=new THREE.Color('#1a1d1f');scene.fog=new THREE.Fog('#1a1d1f',2,5);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
const camera=new THREE.PerspectiveCamera(24,1,.01,20),controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.maxDistance=3;
function spot(colour,power,x,y,z,shadow){
  const l=new THREE.SpotLight(colour,power,0,.4,.8,2);l.position.set(x,y,z);l.target.position.set(0,.04,0);
  if(shadow){l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.bias=-.0002;l.shadow.normalBias=.002;l.shadow.camera.near=.3;l.shadow.camera.far=4;}
  scene.add(l,l.target);
}
spot('#fff0dd',11,-.9,1.5,1.3,true);spot('#bcd8ff',6,1.0,1.1,-1.2,false);
const tile=document.createElement('canvas');tile.width=tile.height=256;const g=tile.getContext('2d');
g.fillStyle='#5b5f60';g.fillRect(0,0,256,256);g.strokeStyle='#43494c';g.lineWidth=3;g.strokeRect(0,0,256,256);
const map=new THREE.CanvasTexture(tile);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(60,60);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
const floor=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshStandardMaterial({map,roughness:.75,envMapIntensity:.3}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);

const VIEWS={斜め:[.46,.22,.52,.035],横:[.85,.09,0,.04],正面:[0,.10,.72,.04],後ろ:[-.42,.26,-.55,.035],顔:[.13,.10,.30,.045,.07],上:[.01,.85,-.03,.0]};
const still=t=>({phase:'rest',speed:0,distance:0,phaseTime:t}),walk=(speed,phase,runFrom)=>t=>({phase,speed,distance:speed*t,phaseTime:t,runFrom});
// Walks for a second, is seen, and bolts as the chase lets her: 10 m/s² up to her top speed.
function flee(t){t%=2.4;const a=10,w=MOUSE_WALK_SPEED,x=Math.max(0,t-1),up=(MOUSE_RUN_SPEED-w)/a,from=w;
  return x?{phase:'run',phaseTime:x,runFrom:from,speed:Math.min(MOUSE_RUN_SPEED,w+a*x),distance:from+(x<up?w*x+a*x*x/2:w*up+a*up*up/2+MOUSE_RUN_SPEED*(x-up))}:{phase:'walk',phaseTime:t,speed:w,distance:w*t};}
// What the chase hands the mouse at second t.
const ACTIONS={止まる:still,忍び足:walk(.145,'emerge'),見回す:t=>{const T=MOUSE_TIMING,k=t%(T.survey+T.settle+1);return k<T.survey?{phase:'survey',speed:0,distance:0,phaseTime:k}:k<T.survey+T.settle?{phase:'settle',speed:0,distance:0,phaseTime:k-T.survey}:still(k);},
  歩く:walk(MOUSE_WALK_SPEED,'walk'),走る:walk(MOUSE_RUN_SPEED,'run',-1),逃げ出す:flee,'走る（前の速さ）':walk(BEFORE,'run',-1)};
const state={show:'並べる',action:'歩く',speed:1,view:'斜め',time:0},cats=[];
function place(){const both=state.show==='並べる',side=state.view==='横',gap=state.view==='顔'||state.view==='正面'?.06:.085;
  cats.forEach((c,i)=>{const s=i?1:-1;c.visible=both||(state.show==='今のネズミ')===(i===0);c.position.set(both&&!side?s*gap:0,0,both&&side?-s*.20:0);});}
function look(name){const [x,y,z,h,ahead=0]=VIEWS[name],k=state.show==='並べる'?1.25:1;camera.position.set(x*k,y*k,z*k+ahead);controls.target.set(0,h,ahead);controls.update();}
function buttons(id,names,label=String){for(const value of names){const b=document.createElement('button');b.textContent=label(value);b.setAttribute('aria-pressed',value===state[id]);b.onclick=()=>set(id,value);b.dataset.v=value;$('#'+id).append(b);}}
function set(id,value){state[id]=value;for(const o of $('#'+id).querySelectorAll('button'))o.setAttribute('aria-pressed',o.dataset.v===String(value));if(id==='view'||id==='show'){place();look(state.view);}if(id==='action')state.time=0;}
function size(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?34:24;camera.updateProjectionMatrix();}
buttons('show',['並べる','今のネズミ','試作']);buttons('action',Object.keys(ACTIONS));buttons('speed',[1,.25,.05,0],s=>s===1?'等速':s===.25?'1/4':s===.05?'1/20':'停止');buttons('view',Object.keys(VIEWS));
addEventListener('resize',size);size();
try{
  const today=createCabinMouse({clipAtStudyWalls:false}),fresh=createMouseBody(await loadMouseBody());
  for(const m of [today,fresh]){const holder=new THREE.Group();holder.add(m.root);scene.add(holder);cats.push(holder);}
  place();look(state.view);
  let clock=0;
  function pose(action,t){const o={visible:true,age:t,...ACTIONS[action](t)};today.update({...o});fresh.update({...o});map.offset.y=-(o.distance/6*60)%1;}
  let last=performance.now(),held=false;const labels=[$('#tagOld'),$('#tagNew')],p=new THREE.Vector3();
  renderer.setAnimationLoop(now=>{const dt=Math.min(.05,(now-last)/1000);last=now;if(held)return;state.time+=dt*state.speed;pose(state.action,state.time);controls.update();renderer.render(scene,camera);
    labels.forEach((l,i)=>{p.copy(cats[i].position);p.y=.13;p.project(camera);l.style.display=cats[i].visible&&state.view!=='顔'?'':'none';l.style.left=(p.x+1)*50+'vw';l.style.top=(1-p.y)*50+'vh';});});
  // study.sheet([['走る',.3,'横','試作'],...]) lays out stills for review.
  function sheet(items,columns=3,w=700,h=460){
    held=true;const out=$('#sheet'),c=out.getContext('2d');out.width=w*columns;out.height=h*Math.ceil(items.length/columns);out.style.display='block';
    const ratio=renderer.getPixelRatio();renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;controls.enableDamping=false;
    items.forEach(([action,t,view,who='並べる',tune],i)=>{set('show',who);set('view',view);pose(action,t);camera.fov=24;look(view);camera.updateProjectionMatrix();tune?.(camera);renderer.render(scene,camera);c.drawImage(canvas,i%columns*w,Math.floor(i/columns)*h);});
    controls.enableDamping=true;renderer.setPixelRatio(ratio);size();
  }
  const live=()=>{held=false;$('#sheet').style.display='none';};
  $('#status').textContent='左が今のネズミ、右が試作。ドラッグで回転、ホイールで拡大。';
  Object.assign(window,{study:{THREE,scene,camera,renderer,today,fresh,state,set,pose,sheet,live,controls,cats}});
}catch(error){$('#status').textContent='モデルを読み込めませんでした: '+error.message;console.error(error);}
