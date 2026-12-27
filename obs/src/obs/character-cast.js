// Those on board as the observation mode shows them, each at its best: original pictures in place of the cabin's small copies,
// Lucy's full coat, no outline and no levelled lamps. Every loader returns the same few things:
// root, views and update(dt,camera). What they do is up to them: nobody gives orders here, and between two
// gestures they mostly just stand. (ask(gesture) is there for trying one out.)
import * as THREE from 'three';
import {runPreparationSteps} from './background-preparation.js';
import {SUBJECTS} from './observation-nav.js';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const word=(ja,en)=>({ja,en});
const VIEW={whole:word('全身','Full'),face:word('顔','Face'),side:word('横','Side'),back:word('後ろ','Back'),hands:word('手','Hands')};
// from: the way to the eye; at: what it looks at; high, wide: metres that must fit; follow: a point it keeps to.
const view=(id,from,at,high,wide,follow)=>({id,label:VIEW[id],from,at,high,wide,follow});

function finish(root,{environment}={}){
  root.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [o.material].flat()){if(environment!==undefined&&'envMapIntensity' in m)m.envMapIntensity=environment;}
    for(const m of [o.material].flat())for(const t of [m.map,m.normalMap,m.roughnessMap])if(t&&t.anisotropy<8){t.anisotropy=8;}
  });
}

const CREW_VIEWS=(height,head,root)=>[
  view('whole',[.42,.02,1],[0,height*.53,0],height*1.20,.95),
  view('face',[.40,.03,1],[0,height*.905,.02],.42,.34,head),
  view('side',[1,.02,.06],[0,height*.53,0],height*1.20,.8),
  view('back',[-.35,.04,-1],[0,height*.53,0],height*1.20,.95),
];
async function crew(root,height){
  const {createCrewIdle}=await import('./crew-idle.js'),{head}=root.userData;
  finish(root,{environment:.42});
  const idle=createCrewIdle(root),bandage=root.name==='Curtis'?root.userData.bandage:null,at=V();
  return {root,size:1,idle,views:CREW_VIEWS(height,()=>head.getWorldPosition(at)),
    ask:id=>idle.ask(id),
    update(dt){const now=idle.update(dt);if(bandage)bandage.visible=true;return now;}};
}
async function originals(){
  // First come, first served: the boots are one stock for both men, and the body would fetch the small ones.
  const {loadCrewBoots}=await import('./crew-boots.js');await loadCrewBoots();
}

async function milo(){
  await originals();
  const [{materials},{loadMiloHead},{loadMiloBody},{createMiloSteps},{HEIGHT}]=await Promise.all([import('./materials.js'),import('./head.js'),import('./milo-body.js'),import('./characters.js'),import('./figure-size.js')]);
  const [m,head]=await Promise.all([materials(),loadMiloHead(),loadMiloBody()]);
  return crew(await runPreparationSteps(createMiloSteps(m,head)),HEIGHT.milo+.035);
}
// The creature is Curtis: the page's 変身 key turns him into it and back (curtis-form.js). It is fetched when first asked for.
const CREATURE_VIEWS=[
  view('whole',[-.62,.08,.9],[-.05,1.06,.6],3.1,3.1),view('face',[-.30,.05,1],[0,1.66,1.45],1.0,1.0),
  view('side',[-1,.05,0],[0,1.02,.6],2.7,3.2),view('back',[.55,.30,-1],[0,1.0,.45],3.1,2.9),view('hands',[-.55,.12,.9],[-.45,.50,1.2],1.15,1.2)];
async function curtis({anisotropy}){
  await originals();
  const [{createCurtis},{HEIGHT},{createCurtisForm,createCreatureIdle,snapshot}]=await Promise.all([import('./curtis-model.js?v=print12'),import('./figure-size.js'),import('./curtis-form.js')]);
  const root=await createCurtis({copy:''}),neutral=snapshot(root),man=await crew(root,HEIGHT.curtis+.035),stage=new THREE.Group();stage.add(root);
  let createChange=null;const listeners=new Set();
  const form=createCurtisForm({stage,root,man,neutral,onForm:state=>listeners.forEach(f=>f(state)),
    async loadCreature(){
      const [{loadCreature},{CreatureActor},{pursuitGait},change]=await Promise.all([import('./creature-model.js'),import('./creature-motion.js'),import('./incident-gait.js'),import('./creature-change.js')]);
      const creature=await loadCreature({anisotropy}),actor=new CreatureActor(creature);createChange=change.createCurtisChange;
      for(const m of Object.values(creature.materials))m.envMapIntensity=.32;
      return {actor,idle:createCreatureIdle(actor,{pursuitGait})};
    },createChange:(...them)=>createChange(...them)});
  return {root:stage,update:form.update,ask:man.ask,get size(){return 1+.25*form.grown;},get views(){return form.creature?CREATURE_VIEWS:man.views;},
    form:{toggle:form.toggle,label:()=>form.creature?word('元に戻す','Change back'):word('変身','Transform'),get busy(){return form.busy;},get loading(){return form.loading;},get state(){return form.state;},onChange:f=>listeners.add(f)}};
}

async function lucy({anisotropy}){
  const [{loadCabinLucy,createCabinLucy,animateCabinLucy},{loadGinger,wearGinger,TONE,LAYERS},{createLucyIdle}]=await Promise.all([import('./lucy-cabin.js'),import('./lucy-ginger.js'),import('./lucy-idle.js')]);
  const [data,asset]=await Promise.all([loadCabinLucy({deferGroomCache:true}),loadGinger({anisotropy})]);
  const root=createCabinLucy(data),stage=new THREE.Group();stage.add(root);root.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())m.clippingPlanes=[];});
  const dress=wearGinger(root,asset,{layers:LAYERS,light:1,bounce:[0,0,0],tone:TONE}),idle=createLucyIdle();
  const neck=root.getObjectByName('neck'),skull=root.getObjectByName('Bone.004')??root.getObjectByName('Bone004');
  const q=new THREE.Quaternion(),p=new THREE.Quaternion(),e=new THREE.Euler(0,0,0,'YXZ'),at=V();
  // Turns a bone of the leader in the ship's own directions, whatever its axes are.
  const turn=(bone,yaw,pitch)=>{if(!bone)return;bone.parent.getWorldQuaternion(p);q.setFromEuler(e.set(pitch,yaw,0)).multiply(p).premultiply(p.invert());bone.quaternion.premultiply(q);bone.updateWorldMatrix(false,true);};
  let time=0;
  const face=()=>dress.skull.localToWorld(at.copy(dress.eye));
  function update(dt,camera,pixels){
    if(camera)dress.setDetail(camera,pixels);
    time+=dt;const now=idle.update(dt),options={...now.pose,time,dt:Math.max(dt,1e-4),yaw:0,headingControlled:true,facing:1,walkDistance:0};
    dress.release();animateCabinLucy(root,dress.leading(options));
    turn(neck,now.yaw*.35,-now.pitch*.3);turn(skull,now.yaw*.65,-now.pitch*.7);
    dress.update(options);
    if(now.ears>0)dress.cat.setShape('Ears',now.ears);
    return now;
  }
  for(let i=0;i<30;i++)update(1/30);
  root.updateMatrixWorld(true);
  return {root:stage,size:.30,small:true,update,ask:idle.ask,dress,pictures:asset.parts.map(p=>p.strands),views:[
    view('whole',[.85,.26,1],[0,.30,0],.98,.98),view('face',[.42,.10,1],face().toArray(),.24,.24,face),
    view('side',[1,.10,0],[0,.235,-.06],.74,1.10),view('back',[-.62,.36,-1],[0,.235,0],.82,.90)]};
}

async function droid({anisotropy}){
  const [{loadDroidBody},{createDroidSteps,DROID_SPEC}]=await Promise.all([import('./droid-body.js'),import('./droid-model.js')]);
  await loadDroidBody({copy:'',anisotropy});
  const model=await runPreparationSteps(createDroidSteps({detail:'obs',balanceRotor:true})),{root,head,face}=model,height=DROID_SPEC.height,at=V();
  finish(root,{environment:.5});
  const {createDroidIdle}=await import('./droid-idle.js'),idle=createDroidIdle();
  const update=dt=>{
    const now=idle.update(dt);model.update(now.time,'idle',now.pose);
    if(face.expression!==now.expression)face.setExpression(now.expression);
    head.rotation.y+=now.yaw;head.rotation.x+=now.pitch;head.rotation.z+=now.tilt;root.updateMatrixWorld(true);return now;
  };
  update(0);
  return {root,size:1,update,ask:idle.ask,views:[
    view('whole',[.55,.03,1],[0,height*.53,0],height*1.22,1.0),view('face',[.38,.04,1],[0,height*.9,0],.46,.40,()=>head.getWorldPosition(at)),
    view('side',[1,.03,.05],[0,height*.53,0],height*1.22,.9),view('back',[-.45,.06,-1],[0,height*.53,0],height*1.22,1.0)]};
}

async function mouse(){
  const [{loadMouseBody,createMouseBody},{MOUSE_TIMING}]=await Promise.all([import('./mouse-body.js'),import('./lucy-run-motion.js')]);
  const body=createMouseBody(await loadMouseBody()),{root}=body,nose=root.getObjectByName('Mouse nose'),at=V();let age=0,phase='rest',t=0,rest=3+Math.random()*5;
  finish(root);
  function update(dt){
    age+=dt;t+=dt;
    if(phase==='rest'&&t>=rest){phase='survey';t=0;}
    else if(phase==='survey'&&t>=MOUSE_TIMING.survey){phase='settle';t=0;}
    else if(phase==='settle'&&t>=MOUSE_TIMING.settle){phase='rest';t=0;rest=7+Math.random()*13;}
    body.update({visible:true,age,phase,speed:0,distance:0,phaseTime:t});return {gesture:phase==='rest'?null:'look'};
  }
  update(0);
  return {root,size:.085,small:true,update,ask(){if(phase==='rest')rest=0;},views:[
    view('whole',[.80,.36,1],[0,.055,-.01],.20,.26),view('face',[.45,.28,1],[0,.05,.05],.105,.100,()=>nose.localToWorld(at.set(0,.014,-.018))),
    view('side',[1,.10,0],[0,.055,-.03],.17,.30),view('back',[-.72,.45,-1],[0,.05,-.03],.19,.26)]};
}

const LOAD={milo,curtis,lucy,droid,mouse};
export const CAST=Object.freeze(SUBJECTS.filter(({id})=>LOAD[id]).map(subject=>({...subject,load:LOAD[subject.id]})));
