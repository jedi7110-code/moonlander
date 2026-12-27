// Workbench: today's Lucy beside standing trials on new bodies. The models live outside git:
// build them with studies/lucy-ginger/build.py.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {loadCabinLucy,createCabinLucy,animateCabinLucy} from './lucy-cabin.js';
import {loadLucyFur,dressLucy} from './lucy-fur.js';
import {loadGingerLucy,createGingerLucy} from './lucy-ginger-body.js';
import {createDriver,createGingerMotion,BOW,REACH,DEEP,DIP,FEAR} from './lucy-ginger-motion.js';
import {smooth} from './lucy-ginger-shapes.js';
import {createLucyRunRig} from './lucy-run-rig.js';
import {RUN_SPEED} from './lucy-run-motion.js';
import {createCatTurn,sampleCatTurn} from './cat-turn.js';
import {approvedRestRelease} from './cat-approved-rest.js';
import {poseCatPath,sampleCatPath,catStudyPath} from './cat-stair-gait.js';
import {STAIRS,flightX,treadHeight} from './stair-route.js';
import {STAIR} from './lucy-ginger-stairs.js';
import gingerBody from '../../studies/lucy/local/ginger/lucy-ginger.bin?url';
import gingerCoat from '../../studies/lucy/local/ginger/lucy-ginger-coat.webp?url';
import domesticBody from '../../studies/lucy/local/domestic/lucy-domestic.bin?url';
import domesticCoat from '../../studies/lucy/local/domestic/lucy-domestic-coat.webp?url';
import {sizeHead} from '../../studies/lucy-ginger/head-size.mjs';
import {joinCoat} from '../../studies/lucy-ginger/join-coat.mjs';
import mixedBody from '../../studies/lucy/local/mixed/lucy-mixed-body.bin?url';
import mixedBodyCoat from '../../studies/lucy/local/mixed/lucy-mixed-body-coat.webp?url';
import mixedHead from '../../studies/lucy/local/mixed/lucy-mixed-head.bin?url';
import mixedHeadCoat from '../../studies/lucy/local/mixed/lucy-mixed-head-coat.webp?url';

const TRIALS=[[[gingerBody,gingerCoat]],[[domesticBody,domesticCoat]],[[mixedBody,mixedBodyCoat],[mixedHead,mixedHeadCoat]]];

const $=s=>document.querySelector(s),canvas=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,stencil:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.localClippingEnabled=true;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene(),back=new THREE.Color('#1a1d1f');scene.background=back;scene.fog=new THREE.Fog('#1a1d1f',4,9);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
const camera=new THREE.PerspectiveCamera(28,1,.02,30),controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.maxDistance=9;
function spot(colour,power,x,y,z){
  const l=new THREE.SpotLight(colour,power,0,.5,.8,2);l.position.set(x,y,z);l.target.position.set(0,.15,0);
  l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.bias=-.0002;l.shadow.normalBias=.004;l.shadow.radius=4;l.shadow.camera.near=.5;l.shadow.camera.far=7;scene.add(l,l.target);
}
spot('#fff0dd',30,-1.6,2.6,2.2);spot('#bcd8ff',18,1.8,1.9,-2.0);
const tile=document.createElement('canvas');tile.width=tile.height=256;const g=tile.getContext('2d');
g.fillStyle='#565c5f';g.fillRect(0,0,256,256);g.strokeStyle='#3c4246';g.lineWidth=2;g.strokeRect(0,0,256,256);
const map=new THREE.CanvasTexture(tile);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(40,40);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,12),new THREE.MeshStandardMaterial({map,roughness:.7,envMapIntensity:.3}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);

// Where the camera stands, and how high it looks. The faces are looked up on each cat.
const VIEWS={斜め:[1.35,.62,1.75,.19],横:[2.3,.26,0,.19],左横:[-2.3,.26,0,.19],正面:[0,.36,2.3,.21],後ろ:[-1.2,.75,-1.8,.19],上:[.02,2.3,-.2,.1],顔:[.0,.02,1,0,1],顔斜め:[.62,.12,.78,0,1],横顔:[1,.02,.02,0,1],足:[.55,.16,.95,.05]};
const ACTIONS=['立つ','歩く','走る','跳ぶ','向きを変える','階段を上る','階段を下りる','階段を駆け下りる','驚く','座る','毛づくろい','遊ぶ','食べる','伏せる','伸びる','眠る'];
const NAMES=['今のルーシー','試作1','試作2','試作3'],FACES=['顔','顔斜め','横顔'],state={show:'並べる',view:'斜め',coat:'あり',action:'立つ',speed:1},cats=[],heads=[];
const wide=()=>state.show==='並べる';
// In a row across the picture: today's Lucy on the left, the trials to the right.
const GAP={横:.80,左横:.80,横顔:.36,顔:.25,顔斜め:.38,正面:.36,足:.36,後ろ:.52,斜め:.56,上:.42};
// The middle of each trunk, so that the bodies stand in line.
const MIDDLE=[.02,-.066,.096,-.066];
let climbing=false;                                          // on the stairs only the two that move are shown
function place(){
  const [x,,z]=VIEWS[state.view],n=Math.hypot(x,z),gap=GAP[state.view];
  const row=climbing?[0,3]:[0,1,2,3];
  cats.forEach((c,i)=>{c.visible=wide()?row.includes(i):state.show===NAMES[i];const k=wide()?(row.indexOf(i)-(row.length-1)/2)*gap:0;c.position.set(z/n*k,0,-x/n*k);
    // Seen from the side, two flights would stand in each other: one goes above the other.
    if(climbing&&wide()&&['横','左横','横顔'].includes(state.view)&&row.includes(i)){c.position.set(0,i?-.42:.30,-MIDDLE[i]);return;}
    
    if(!FACES.includes(state.view))c.position.z-=MIDDLE[i];else if(wide()&&heads[1])c.position.add(heads[1]).sub(heads[i]);});            // faces side by side, whatever each cat's height
}
function look(){
  const [x,y,z,h,face]=VIEWS[state.view],t=controls.target;
  if(face){
    t.copy(heads[wide()?1:NAMES.indexOf(state.show)]);
    camera.position.set(x,y,z).normalize().multiplyScalar(wide()?2.05:.62).add(t);
  }else{const k=wide()?(['横','左横'].includes(state.view)?2.8:1.8):.72;t.set(0,h+.04,0);camera.position.set(x*k,h+(y-h)*k,z*k);}
  // All of them must fit across a narrow window, too.
  if(wide())camera.position.sub(t).multiplyScalar(Math.max(1,.40/(camera.aspect*Math.tan(camera.fov*Math.PI/360)))).add(t);
  const away=camera.position.distanceTo(t);scene.fog.near=away+1.5;scene.fog.far=away+6.5;       // the floor fades out, the cats never
  controls.update();
}
// Four small cats need fewer layers of hair than one large one, and stay fluent.
const layers=()=>layered.forEach(f=>f(wide()?FACES.includes(state.view)?16:10:null));
function set(id,value){
  state[id]=value;for(const o of $('#'+id).querySelectorAll('button'))o.setAttribute('aria-pressed',o.dataset.v===String(value));
  if(id==='coat')dressed.forEach(d=>d(value==='あり'));else if(id==='show'||id==='view'){place();look();layers();}
}
function buttons(id,names,label=String){for(const value of names){const b=document.createElement('button');b.dataset.v=value;b.textContent=label(value);b.setAttribute('aria-pressed',value===state[id]);b.onclick=()=>set(id,value);$('#'+id).append(b);}}
function size(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?40:28;camera.updateProjectionMatrix();}
const dressed=[],layered=[];
buttons('show',['並べる',...NAMES]);buttons('view',Object.keys(VIEWS));buttons('action',ACTIONS);buttons('speed',[1,.25,0],s=>s===1?'等速':s?'1/4':'停止');buttons('coat',['あり','なし']);
addEventListener('resize',size);size();
try{
  const anisotropy=renderer.capabilities.getMaxAnisotropy();
  const [one,fur,...assets]=await Promise.all([loadCabinLucy({deferGroomCache:true}),loadLucyFur({anisotropy}),...TRIALS.map(parts=>Promise.all(parts.map(([body,coat])=>loadGingerLucy({body,coat,anisotropy}))))]);
  const today=createCabinLucy(one,{random:()=>.5});today.traverse(m=>{if(m.isMesh)m.material.clippingPlanes=[];});
  const dress=dressLucy(today,fur),trials=assets.map(parts=>createGingerLucy(parts.length>1?joinCoat(sizeHead(parts)):parts));
  const gallop=createLucyRunRig(today);
  // What the cabin would pass at second t of each action, `end` seconds before it is over. One that comes in
  // rounds starts again by itself; `leave` tells how long she needs to be back on her feet.
  const WALK=.26,SPEED_UP=4.8,BRAKE=6.7,HOP=[['prepare',.14],['flight',.56],['land',.18]],ROUND={跳ぶ:2.2,伸びる:9};
  function hop(t){
    let age=t-.3;if(age<0)return {};
    for(const [phase,duration] of HOP){if(age<duration)return {hop:{phase,age,duration,yaw:0,up:true},up:phase==='flight'?1.2*(age/duration)*(1-age/duration):0};age-=duration;}
    return {};
  }
  const rest=(mode,rise)=>({pose:(t,end)=>({mode,remaining:end}),leave:()=>rise});
  const approved=mode=>({pose:(t,end)=>({mode,remaining:end}),leave:t=>approvedRestRelease(mode,t)});
  const PLAN={
    立つ:{pose:()=>({})},歩く:{pose:()=>({moving:true,speed:WALK})},
    走る:{pose:(t,end)=>({moving:true,run:true,speed:Math.min(RUN_SPEED,SPEED_UP*t,BRAKE*end)}),leave:()=>RUN_SPEED/BRAKE},
    跳ぶ:{pose:hop,leave:t=>Math.max(0,1.3-t)},
    階段を上る:{pose:()=>({climb:1}),leave:()=>0},階段を下りる:{pose:()=>({climb:-1}),leave:()=>0},階段を駆け下りる:{pose:()=>({climb:-1,haste:RUN_SPEED}),leave:()=>0},
    驚く:{pose:(t,end)=>({fright:Math.min(smooth(.4,.62,t),smooth(0,.5,end))}),leave:()=>.5},
    向きを変える:{pose:()=>turning?{turn:sampleCatTurn(turning)}:{},leave:()=>turning||yaw?60:0},
    座る:rest('look',1.6),毛づくろい:rest('groom',1.6),遊ぶ:rest('play',1.6),食べる:rest('eat',1.2),眠る:rest('sleep',1.2),
    伏せる:approved('prone'),伸びる:{pose:t=>({mode:'stretch',remaining:Math.max(0,8-t)}),leave:t=>Math.max(0,8-t)},
  };
  // On the stairs she stays in the middle of the picture: the stairs go by under each of the two.
  const steps=new THREE.Group(),others=new THREE.Group(),tracks=[];steps.visible=others.visible=false;
  // How high the ground is under a point in the ship's places.
  let ground=()=>0,inside=(x,y)=>-y;
  function show(flight,at,way){
    ground=flight?x=>treadHeight(flight,(x-flight.a[0])*flight.sign):()=>0;
    // How deep a point is in the stairs: below its tread, or behind the riser, whichever is less.
    inside=flight?(x,y)=>{const d=(x-flight.a[0])*flight.sign,k=d<0?Infinity:d>flight.run?d-flight.run:d%STAIRS.tread;return Math.min(ground(x)-y,k);}:(x,y)=>-y;
    steps.visible=others.visible=!!flight;floor.visible=!flight;if(climbing!==!!flight){climbing=!!flight;place();}
    const WIDE=.46;if(flight)steps.position.z=others.position.z=at.z;
    if(flight&&!steps.children.length)for(const g of [steps,others]){
      const stone=new THREE.MeshStandardMaterial({color:'#5b6164',roughness:.8,envMapIntensity:.3}),nose=new THREE.MeshStandardMaterial({color:'#a08a4a',roughness:.7}),put=(d0,d1,y,edge)=>{
        const m=new THREE.Mesh(new THREE.BoxGeometry(d1-d0,.06,WIDE),stone);m.position.set(flightX(flight,(d0+d1)/2),y-.03,0);m.receiveShadow=m.castShadow=true;g.add(m);
        if(edge){const e=new THREE.Mesh(new THREE.BoxGeometry(.02,.004,WIDE),nose);e.position.set(flightX(flight,d0+.01),y+.0005,0);g.add(e);}
      };
      put(-1.6,0,treadHeight(flight,-1));for(let k=0;k<Math.round(flight.run/STAIRS.tread);k++)put(k*STAIRS.tread,(k+1)*STAIRS.tread,treadHeight(flight,(k+.5)*STAIRS.tread),true);put(flight.run,flight.run+1.4,treadHeight(flight,flight.run+.1),true);
    }
    // Only the steps about her: those farther up would hide her.
    if(flight){const d=(at.x-flight.a[0])*flight.sign;for(const g of [steps,others])for(const m of g.children)m.visible=Math.abs((m.position.x-flight.a[0])*flight.sign-d)<(m.geometry.parameters.width>.5?1.5:.72);}
    tracks.forEach(g=>{g.position.set(0,0,0);g.rotation.y=0;if(flight){const turn=-Math.atan2(flight.sign*way,0);g.rotation.y=turn;g.position.copy(new THREE.Vector3(at.x,at.y,at.z).applyAxisAngle(new THREE.Vector3(0,1,0),turn)).negate();}});
  }
  let clock=0,time=0,distance=0,ran=0,now='立つ',leaving=Infinity,motion=null,yaw=0,turning=null,pause=0;
  function stand(dt){
    if(now!==state.action&&leaving===Infinity)leaving=PLAN[now].leave?.(time)??0;
    if(now===state.action&&leaving!==Infinity&&time<.05)leaving=Infinity;
    if(leaving!==Infinity&&(leaving-=dt)<=0){now=state.action;time=0;leaving=Infinity;}
    clock+=dt;time+=dt;if(ROUND[now]&&leaving===Infinity)time%=ROUND[now];
    if(now==='向きを変える'){                                  // half a turn to the left, a pause, and on round
      if(turning){turning.age+=dt;if(turning.age>=turning.duration){yaw=(yaw+turning.delta)%(2*Math.PI);if(Math.abs(yaw)<1e-6||yaw>6.28)yaw=0;turning=null;pause=.7;if(!yaw&&leaving!==Infinity)leaving=0;}}
      else if((pause-=dt)<=0)turning=createCatTurn(yaw,yaw+Math.PI-1e-9);
    }
    const {moving=false,run=false,speed=0,up=0,climb=0,haste=WALK,...o}=PLAN[now].pose(time,leaving===Infinity?60:leaving);distance+=speed*dt;if(run)ran+=speed*dt;
    const all={mode:'idle',remaining:60,...o,moving,actionTime:time};
    dress.release();gallop.update({distance:ran,speed:0});
    if(climb){                                                // the first flight of the ship's stairs, from landing to landing and over again
      const path=catStudyPath(climb),{flight,t0,t1}=path.flights[climb>0?0:path.flights.length-1],from=t0-(climb>0?1.2:.5),to=t1+(climb>0?.3:1.1);
      const track=today.parent;today.removeFromParent();         // the gait reckons in the ship's own places
      const travel=from+(haste*time)%(to-from),there=poseCatPath(today,path,travel,clock,Math.max(dt,1e-4),{moving:true});all.stairs={plan:sampleCatPath(today,path,travel),later:sampleCatPath(today,path,travel+.02),up:climb>0};all.moving=true;track.add(today);show(flight,there.center,climb);
      dress.update({...all,onStairs:true});
    }else{
      if(steps.visible){today.position.set(0,0,0);today.rotation.set(0,0,0);show(null);}
      animateCabinLucy(today,{time:clock,dt:Math.max(dt,1e-4),yaw,headingControlled:true,facing:1,walkDistance:distance,...all});
      gallop.update({distance:ran,speed:run?speed:0});today.position.y=up;dress.update(all);
    }
    const out=motion?.update(dt,all);map.offset.y=-(distance/12*40)%1;
    return out;
  }
  for(let i=0;i<60;i++)stand(1/30);
  [today,...trials.map(t=>t.root)].forEach((c,i)=>{const holder=new THREE.Group(),track=new THREE.Group();track.add(c);holder.add(track);scene.add(holder);cats.push(holder);if(i===0||i===3){tracks.push(track);track.add(i?others:steps);}});
  // Both stand equally high at the back and are equally long in the trunk.
  const SIZE=1.65;
  const eyesOf=list=>{const c=new THREE.Vector3();list.forEach(e=>c.add(e.getWorldPosition(new THREE.Vector3())));return c.multiplyScalar(1/list.length);};
  trials.forEach(t=>t.root.scale.setScalar(SIZE));scene.updateMatrixWorld(true);
  heads.push(...[dress,...trials].map(c=>eyesOf(c.eyes)));
  const driver=createDriver(today,{skin:dress.skin,shapes:fur.shapes});motion=createGingerMotion(trials[2],driver,SIZE);motion.update(0);
  // The driver, held for a moment in the poses the trial's flesh is shaped for.
  const posed=(mode,t,fright=0)=>{dress.release();const o={mode,actionTime:t,remaining:60,fright};animateCabinLucy(today,{time:clock+=1/60,dt:fright?1/60:1e-4,yaw:0,headingControlled:true,facing:1,walkDistance:distance,...o});dress.update(o);return driver();};
  const start=()=>{let out;for(let t=1/60;t<=FEAR.recoil.at;t+=1/60)out=posed('idle',0,smooth(0,.22,t));return out;};
  const began=performance.now();const stride=()=>{for(let i=0;i<60;i++){dress.release();const o={mode:'idle',moving:true,actionTime:i/30,remaining:60};animateCabinLucy(today,{time:clock+=1/30,dt:1/30,yaw:0,headingControlled:true,facing:1,walkDistance:WALK*i/30,...o});dress.update(o);}return driver();};
  motion.learn({sit:posed('look',6),sleep:posed('sleep',5),dip:posed('stretch',DIP.at),deep:posed('stretch',DEEP.at),flinch:start(),walk:stride()});const learnt=performance.now()-began;
  for(let i=0;i<30;i++)stand(1/30);
  place();look();
  layered.push(n=>dress.setLayers(n??20),...trials.map(t=>n=>t.setLayers(n??24)));layers();
  dressed.push(on=>{dress.fur.visible=on;},...trials.map(t=>on=>t.setCoat(on)));
  // Seconds of an action from its start, without drawing: for sheets and measurements.
  function play(action,seconds,each,dt=1/60){set('action',action);for(let t=0;t<seconds-1e-9;t+=dt){const out=stand(dt);each?.(t+dt,out);}}
  let last=performance.now(),held=false;const labels=['#tagOld','#tagNew','#tagThird','#tagFourth'].map($),p=new THREE.Vector3();
  renderer.setAnimationLoop(now=>{const dt=Math.min(.05,(now-last)/1000);last=now;if(held)return;if(state.speed)stand(dt*state.speed);controls.update();renderer.render(scene,camera);
    labels.forEach((l,i)=>{p.copy(cats[i].position);p.y=.56;p.project(camera);l.style.display=cats[i].visible&&!FACES.includes(state.view)?'':'none';l.style.left=(p.x+1)*50+'vw';l.style.top=(1-p.y)*50+'vh';});});
  // study.sheet([['斜め','並べる'],...]) lays out stills for review.
  function sheet(items,columns=3,w=700,h=520){
    held=true;const out=$('#sheet'),c=out.getContext('2d');out.width=w*columns;out.height=h*Math.ceil(items.length/columns);out.style.display='block';
    const ratio=renderer.getPixelRatio();renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=28;controls.enableDamping=false;
    items.forEach(([view,who='並べる',fur='あり',tune],i)=>{set('show',who);set('coat',fur);set('view',view);camera.fov=28;tune?.(camera,controls);camera.updateProjectionMatrix();renderer.render(scene,camera);c.drawImage(canvas,i%columns*w,Math.floor(i/columns)*h);});
    controls.enableDamping=true;renderer.setPixelRatio(ratio);size();return out;
  }
  // study.strip('走る',[.5,.55,...],'横'): one picture for each moment of an action she starts from standing.
  function strip(action,times,view='横',who='試作3',columns=4,w=560,h=400,tune){
    const pictures=[];play('立つ',6);
    let from=0;for(const t of times){play(action,t-from);from=t;const out=sheet([[view,who,'あり',tune]],1,w,h),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(out,0,0);pictures.push(c);}
    const out=$('#sheet'),c=out.getContext('2d');out.width=w*columns;out.height=h*Math.ceil(times.length/columns);pictures.forEach((p,i)=>c.drawImage(p,i%columns*w,Math.floor(i/columns)*h));return out;
  }
  // study.closeup([[x,y,z, height,forward, angle, aside],...]): the camera at x,y,z looks at the last three.
  function closeup(views,columns=3,w=640,h=480,{who='試作3',fur='あり',each}={}){
    const pictures=views.map(([x,y,z,ty,tz,fov=14,tx=0],i)=>{each?.(i);const out=sheet([['横',who,fur,(c,k)=>{c.fov=fov;c.position.set(x,y,z);k.target.set(tx,ty,tz);c.lookAt(tx,ty,tz);}]],1,w,h),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(out,0,0);return c;});
    const out=$('#sheet'),c=out.getContext('2d');out.width=w*columns;out.height=h*Math.ceil(views.length/columns);pictures.forEach((p,i)=>c.drawImage(p,i%columns*w,Math.floor(i/columns)*h));return out;
  }
  const send=(name,out=$('#sheet'))=>fetch('http://127.0.0.1:8778/'+name+'.jpg',{method:'POST',body:out.toDataURL('image/jpeg',.88)}).then(r=>r.text());
  const live=()=>{held=false;$('#sheet').style.display='none';};
  $('#status').textContent='左から、今のルーシー、試作1（Ginger Cat）、試作2（Domestic cat）、試作3（体は1、首と顔は2）。動くのは今のルーシーと試作3。階段では、この2体が段に乗って見えます。ドラッグで回転、ホイールで拡大。';
  window.study={THREE,scene,camera,renderer,controls,today,dress,trials,assets,cats,heads,state,set,sheet,live,floor,stand,motion,play,strip,closeup,send,STAIR,BOW,REACH,FEAR,driver,learnt,get now(){return now;},get distance(){return distance;},inside:(x,y)=>inside(x,y)};
}catch(error){$('#status').textContent='モデルを読み込めませんでした: '+error.message;console.error(error);}
