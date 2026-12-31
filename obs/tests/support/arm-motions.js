// Every motion that moves Milo's or Curtis' arms, posed through the same code the
// cabin uses (visit classes, animateMilo, the ladder, the real CurtisView), one
// frame after another. Used to hold all of them to the joint limits at once.
import * as THREE from 'three';
import {loadMiloBody} from '../../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../../src/obs/characters.js';
import {createLoungeTable} from '../../src/obs/ship.js';
import {updateTableLeisureProps} from '../../src/obs/lounge-table-props.js';
import {LOUNGE_STOW_SECONDS} from '../../src/obs/lounge-handling.js';
import {LOUNGE_EXIT_SECONDS} from '../../src/obs/lounge-exit.js';
import {getStation,ASHTRAY,CABIN_AISLE,LOUNGE_SEAT,LOUNGE_TABLE} from '../../src/obs/layout.js';
import {SmokingVisit} from '../../src/obs/smoking-visit.js';
import {GymVisit} from '../../src/obs/gym-visit.js';
import {HatchRepairVisit} from '../../src/obs/hatch-repair.js';
import {BunkVisit} from '../../src/obs/bunk-visit.js';
import {GroomingVisit,GROOMING_VISIT_SECONDS} from '../../src/obs/grooming-visit.js';
import {createVanity,createGroomingTools,prepareGroomingMotion} from '../../studies/milo/grooming-model.js';
import {createDiningStudy,applyDiningStudy,diningStudyDuration} from '../../studies/milo/dining-study.js';
import {createHarvestDelivery} from '../../src/obs/harvest-delivery.js';
import {applyCabinLadder} from '../../src/obs/cabin-ladder.js';
import {LADDER_ENTRY,LADDER_LANDING,LADDER_PACE} from '../../src/obs/pace.js';
import {incidentFrame,ease,DECK_Y} from '../../src/obs/curtis-incident.js';
import {holdExtinguisher,blowAt} from '../../src/obs/incident-extinguisher.js';
import {applyLoungeSpine,updateMiloSpine} from '../../src/obs/milo-spine.js';
import {CurtisView} from '../../src/obs/curtis-view.js';
import {HEIGHT} from '../../src/obs/figure-size.js';
import {setFigureHeight} from '../../src/obs/figure-scale.js';
import {CurtisRoutine,curtisClimbProgress} from '../../src/obs/curtis-routine.js';
import {PAIN_DURATION} from '../../src/obs/curtis-pain.js';
import {poseHumanTrip} from '../../src/obs/human-stair-gait.js';
import {stairTrip} from '../../src/obs/stair-trip.js';
import {pushing as holdTrolley,loading} from '../../src/obs/incident-disposal.js';
import {mournAt} from '../../src/obs/incident-mourning.js';
import {MOURNING} from '../../src/obs/incident-lines.js';
import {Footwork,Heading,twistChest,CARRYING} from '../../src/obs/incident-footwork.js';

// (also played in a browser, by studies/human-rebuild/sheet.js, with the real head and materials)
let crewHead=()=>new THREE.Group();
if(typeof window==='undefined'){
  const {readFile}=await import('node:fs/promises'),file=path=>readFile(new URL('../../public/assets/obs/'+path,import.meta.url));
  await loadMiloBody(`data:application/json;base64,${(await file('milo/body.json')).toString('base64')}`);
  ({crewHead}=await import('./head.js'));
}
export const finishes=()=>new Proxy({},{get:(o,k)=>o[k]??=new THREE.MeshStandardMaterial()});
export const character=(m=finishes())=>createMilo(m,crewHead());
const stand={moving:false,climbing:false,facing:1};
const worldX=id=>(getStation(id).x-700)*.022;

function lounge(leisure,{stow=true,seconds=12,visit=null,...extra}={}){
  return function*(root,dt){
    const m=finishes(),table=createLoungeTable(m),scene=new THREE.Group();scene.add(root,table);
    root.position.set(8.36,0,LOUNGE_SEAT.depth);root.rotation.y=.15;table.position.set(LOUNGE_TABLE.x,0,LOUNGE_TABLE.z);table.updateMatrixWorld(true);
    const docks=table.userData.loungeProps,end=seconds+(stow?LOUNGE_STOW_SECONDS:0);
    for(let t=0;t<=end;t+=dt){
      if(visit&&t)visit.update(dt);if(visit?.done)break;
      const loungeStow=stow&&t>seconds?{age:t-seconds}:null;
      animateMilo(root,{...stand,action:'lounge',leisure,time:t,actionTime:Math.min(t,seconds),actionDuration:40,dt,loungeDocks:docks,loungeStow,smokingVisit:visit,...extra});
      updateTableLeisureProps(docks,root.userData.leisure);yield t;
    }
  };
}
function visiting(make,options,place){
  return function*(root,dt){
    const visit=make();place?.(root,visit);let t=0;
    for(;t<90&&!visit.done&&visit.phase!=='done';t+=dt){
      if(t)visit.update(dt);place?.(root,visit);options(root,visit,t,dt);yield t;
    }
  };
}
function dining(id){
  return function*(root,dt){
    const ctx=new Proxy({measureText:t=>({width:t.length*8})},{get:(o,k)=>k in o?o[k]:()=>{}}),had=globalThis.document;let study;
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    try{study=createDiningStudy(finishes());}finally{if(had)globalThis.document=had;else delete globalThis.document;}
    for(let t=0;t<=diningStudyDuration(id);t+=dt){applyDiningStudy(study,root,id,t);yield t;}
  };
}
// At the pace of the game (CrewMotion): slowly on and off the ladder, the climb between.
function ladder(startHeight,endHeight){
  const all=Math.abs(endHeight-startHeight),on=LADDER_ENTRY.miloHeight,off=LADDER_LANDING.height,climb=(all-on-off)/(38*LADDER_PACE*.016),seconds=LADDER_ENTRY.seconds+climb+LADDER_LANDING.seconds;
  const done=t=>t<LADDER_ENTRY.seconds?on*t/LADDER_ENTRY.seconds:t<LADDER_ENTRY.seconds+climb?on+(all-on-off)*(t-LADDER_ENTRY.seconds)/climb:all-off*(seconds-t)/LADDER_LANDING.seconds;
  return function*(root,dt){
    for(let t=0;t<=seconds;t+=dt){
      animateMilo(root,{...stand,time:t,dt});
      applyCabinLadder(root,{height:startHeight+Math.sign(endHeight-startHeight)*done(t),startHeight,endHeight,startYaw:Math.PI/2,endYaw:-Math.PI/2});yield t;
    }
  };
}
const timed=(seconds,pose,prepare)=>function*(root,dt){prepare?.(root);for(let t=0;t<=seconds;t+=dt){pose(root,t,dt);yield t;}};

const talking=(role,talk=null)=>timed(talk?21:12,(root,t,dt)=>animateMilo(root,{...stand,action:'lounge',leisure:'conversation',time:t,actionTime:t,actionDuration:40,dt,conversation:{age:t,weight:Math.min(1,t),role,talk}}));
// (one visit has one exit: the rise is prepared when it changes)
const risen=(root,t)=>{const exit=t&&root.userData.risen||(root.userData.risen={conversation:{age:2,weight:1}});exit.age=t;return exit;};
function stairs(from,to){
  return function*(root,dt){
    const trip=stairTrip(from,to);
    for(let t=0;t*.9<trip.length;t+=dt)
      {const at=trip.frame(t*.9);root.position.set(at.x,at.y,at.z);if(!t)root.rotation.y=at.yaw;   // (he stands on the trip's line: his feet are laid along it)
        poseHumanTrip(root,trip,t*.9,t,{cabinPose:(walkDistance,walkStride,gait,walkYaw)=>animateMilo(root,{...stand,gait,moving:true,walkYaw,time:t,walkDistance,walkStride,dt})});yield t;}
  };
}
// When it is over he bends down and sets it on the deck (incident-mourning.js).
function*settingDown(root,dt){
  const bottle=new THREE.Object3D(),feet=new Footwork(root);
  for(let s=0;s<=7;s+=dt){
    const mourn=mournAt(s-MOURNING);root.rotation.set(0,Math.PI/2,0);root.position.set(0,DECK_Y,1.52);
    animateMilo(root,{...stand,time:s,dt:0});feet.body(dt,{ready:0,bend:mourn.bend});applyLoungeSpine(root,mourn.lean+CARRYING.lean*(1-mourn.low),CARRYING.curl*(1-mourn.low));updateMiloSpine(root);feet.legs();
    holdExtinguisher(root,bottle,{t:20,grab:1,held:true,low:mourn.low,down:mourn.down,loose:mourn.loose});
    root.userData.updateWristTwists();yield s;
  }
}
// To and fro in the fight, by his own feet.
function*fighting(root,dt){
  const feet=new Footwork(root),heading=new Heading(),bottle=new THREE.Object3D();let x=0,speed=0,facing=1;
  for(let t=0;t<=6;t+=dt){
    const part=t%6,to=part<1.4?2.58:part<1.9?0:part<3.1?-1.55:part<3.5?0:part<4.9?-2.58:0;facing=part>=3.5?-1:1;
    speed+=Math.max(-13*dt,Math.min(13*dt,to-speed));x+=speed*dt;
    root.position.set(x,DECK_Y,1.52);root.rotation.set(0,heading.step(facing*Math.PI/2,dt),0);
    animateMilo(root,{...stand,time:18+t,dt:0});const steps=feet.body(dt);applyLoungeSpine(root,steps.lean,steps.curl);twistChest(root,steps.twist);updateMiloSpine(root);feet.legs();
    holdExtinguisher(root,bottle,{t:18,grab:1,held:true,drift:steps.drift});root.userData.updateWristTwists();yield t;
  }
}
function extinguisher(mode){
  return function*(root,dt){
    const bottle=new THREE.Object3D(),home=new THREE.Vector3(.99,DECK_Y+1.02,-1.405),{arms}=root.userData,feet=new Footwork(root);bottle.position.copy(home);
    const [from,to]=mode==='pickup'?[11,18]:[18,21];
    for(let t=from;t<=to;t+=dt){
      const age=t-from,frame=mode==='pickup'?incidentFrame(t):{yaw:Math.PI/2,miloX:0,miloZ:1.52,walk:age,grab:1,held:true},afoot=mode==='swing'||mode==='pickup';
      root.rotation.set(0,frame.yaw,0);root.position.set(frame.miloX,DECK_Y,frame.miloZ);
      animateMilo(root,{moving:mode==='carry',climbing:false,walkDistance:frame.walk,walkYaw:frame.yaw,time:t,dt:0,facing:1});
      const alarm=1-ease(12.5,14.6,t),brace=ease(15.2,16.54,t),swing=mode==='swing'?age%1.2:Infinity,blow=blowAt(swing);
      const steps=afoot?feet.body(dt,{ready:mode==='swing'?1:0,step:blow?.step??0,lunge:blow?.lunge??0}):null;
      applyLoungeSpine(root,.1*alarm+CARRYING.lean*brace+(steps&&mode==='pickup'?steps.lean-CARRYING.lean:0)+(blow?.lean??0),CARRYING.curl*brace,.16*alarm);if(blow)twistChest(root,blow.twist);else if(steps&&mode==='pickup')twistChest(root,steps.twist);updateMiloSpine(root);if(steps)feet.legs();
      arms[1].arm.rotation.x-=.65*alarm+.38*brace;arms[1].elbow.rotation.x-=.56*alarm+.65*brace;
      if(frame.grab>0)holdExtinguisher(root,bottle,{t,home,grab:frame.grab,held:frame.held,swing,drift:mode==='pickup'?steps?.drift:null,aim:mode==='spray'?ease(0,.4,age)*(1-ease(2.4,2.8,age)):0});
      root.userData.updateWristTwists();yield t;
    }
  };
}

// name -> frames of that motion for Milo's figure
export const MILO_MOTIONS={
  walk:timed(4,(root,t,dt)=>animateMilo(root,{...stand,moving:true,time:t,walkDistance:t*1.1,walkYaw:Math.PI/2,dt})),
  idle:timed(2,(root,t,dt)=>animateMilo(root,{...stand,time:t,dt})),
  injured:timed(3,(root,t,dt)=>animateMilo(root,{...stand,time:t,dt,health:{needsCare:true,condition:{kind:'injury'}}})),
  calling:timed(4,(root,t,dt)=>animateMilo(root,{...stand,action:null,time:t,callingTime:t,dt})),
  console:timed(3,(root,t,dt)=>animateMilo(root,{...stand,action:'console',time:t,actionTime:t,dt})),
  plant:timed(9,(root,t,dt)=>animateMilo(root,{...stand,action:'plant',time:t,actionTime:t,actionDuration:9,dt})),
  'smoking, standing':visiting(()=>new SmokingVisit(),(root,visit,t,dt)=>animateMilo(root,{...stand,action:'smoking',time:t,dt,smokingVisit:visit}),
    (root,visit)=>{visit.startYaw??=Math.PI/2;root.position.set(ASHTRAY.x+ASHTRAY.standOffsetX,3.392,CABIN_AISLE.crewZ);}),
  'smoking, seated':lounge('smoking',{stow:false,seconds:40,visit:new SmokingVisit({seated:true})}),
  tablet:lounge('tablet'),music:lounge('music'),'cat teaser':lounge('cat',{catReady:true}),
  conversation:talking('milo'),'conversation, as Curtis':talking('curtis'),
  'conversation about the island':talking('milo','island'),'conversation about his arm, as Curtis':talking('curtis','itch'),
  'conversation, getting up':timed(LOUNGE_EXIT_SECONDS,(root,t,dt)=>animateMilo(root,{...stand,action:'lounge',time:5,actionTime:5,actionDuration:32,leisure:'conversation',dt,loungeExit:risen(root,t)})),
  'stairs, up':stairs(2,1),'stairs, down':stairs(1,2), // (level 0 is the top deck)
  'disposal, pushing the trolley':timed(4,(root,t)=>holdTrolley(root,t,t*.5,0,1.1,null,.12,1)),
  'over Curtis, setting the extinguisher down':settingDown,
  'fight, running, stopping and backing off':fighting,
  'disposal, letting the second capsule down':timed(2.1,(root,t)=>loading(root,2.95+t)),
  'disposal, letting the last capsule down':timed(1.8,(root,t)=>loading(root,5.15+t)),
  'disposal, his hands on the last capsule':timed(1.8,(root,t)=>loading(root,7+t)),
  'lounge, sitting down':timed(LOUNGE_EXIT_SECONDS,(root,t,dt)=>animateMilo(root,{...stand,action:'lounge',time:t,dt,loungeEntry:{age:t}})),
  'lounge, getting up':timed(LOUNGE_EXIT_SECONDS,(root,t,dt)=>animateMilo(root,{...stand,action:'lounge',time:5,actionTime:5,actionDuration:32,leisure:'tablet',dt,loungeExit:{age:t}})),
  gym:visiting(()=>new GymVisit(),(root,visit,t,dt)=>{if(t>14)visit.requestExit();animateMilo(root,{...stand,action:'gym',time:t,dt,gymVisit:visit});},
    (root,visit)=>{visit.startYaw??=0;root.position.set(0,0,visit.pose.depth);}),
  ...Object.fromEntries(['inner','outer'].map(hatch=>['hatch repair, '+hatch,visiting(()=>new HatchRepairVisit(1,{hatch}),(root,visit,t,dt)=>animateMilo(root,{...stand,action:hatch==='inner'?'innerHatch':'airlock',time:t,dt,hatchRepair:visit}),
    (root,visit)=>{visit.startYaw??=Math.PI/2;root.position.set(worldX(hatch==='inner'?'innerHatch':'airlock'),0,CABIN_AISLE.crewZ);})])),
  bunk:visiting(()=>new BunkVisit(),(root,visit,t,dt)=>{if(t>20)visit.requestExit();animateMilo(root,{...stand,action:'bunk',time:t,dt,bunkVisit:visit});},root=>{root.position.set(worldX('bunk'),0,.78);}),
  medical:timed(17,(root,t,dt)=>animateMilo(root,{...stand,action:'medical',time:t,actionTime:t,dt})),
  galley:dining('galley'),hydro:dining('hydro'),
  *harvest(root,dt){
    const scene=new THREE.Scene();scene.add(root);const delivery=createHarvestDelivery(finishes(),scene);
    for(let t=0;t<=5.2;t+=dt){
      root.position.set(-10,0,.78);animateMilo(root,{...stand,dt,time:t,facing:-1,action:'plant',actionDuration:9,actionTime:0});root.rotation.y=Math.PI;
      delivery.update(root,{harvestDelivery:{phase:'placing',age:t,count:1},kitchenGreens:0});yield t;
    }
  },
  *grooming(root,dt){
    const m=finishes(),metals={shell:m.dark,alloy:m.metal},station=createVanity(m,metals),motion=prepareGroomingMotion(root,station,createGroomingTools(root.userData.body,m,metals),{origin:new THREE.Vector3()});
    const visit=new GroomingVisit(1);visit.startYaw=Math.PI;motion.beginVisit();
    for(let t=0;t<GROOMING_VISIT_SECONDS;t+=dt){if(t)visit.update(dt);motion.update(visit.time,visit.pose);yield t;}
    motion.dispose();
  },
  'ladder, up from deck 0':ladder(0,3.392),'ladder, up through a well':ladder(3.392,6.784),'ladder, down to a well':ladder(6.784,3.392),'ladder, down to deck 0':ladder(3.392,0),
  'extinguisher, pickup':extinguisher('pickup'),'extinguisher, carrying':extinguisher('carry'),'extinguisher, swinging':extinguisher('swing'),'extinguisher, spraying':extinguisher('spray'),
};

// Curtis' whole visit through his own view, step by step: [name, frames]
export function* curtisMotions(root,dt){
  setFigureHeight(root,HEIGHT.curtis);const scene=new THREE.Scene();scene.add(root);
  const view=new CurtisView(root,{scene,ship:{coffeeMug:new THREE.Object3D()},width:1200,height:800});view.toon={update(){},dispose(){}};
  const routine=new CurtisRoutine({random:()=>.4});routine.ready=true;routine.beginVisit();const steps=[...routine.steps],seen=new Set();
  // (the steps are posed one by one: nothing to blend between them)
  view.poseBlend={apply(){return false;},begin(){},reset(){}};
  const run=function*(step,seconds,each){
    routine.steps=[step];
    // (in the cabin he has walked up to it, or turned to it, before the step begins)
    if(step.yaw!=null)root.rotation.y=step.yaw;
    for(let age=0;age<=seconds;age+=dt){
      routine.age=age;routine.time+=dt;
      const u=step.kind==='climb'?curtisClimbProgress(age,seconds,Math.abs(step.to.y-step.from.y)):Math.min(1,age/seconds);
      if(step.from&&step.to)routine.position=Object.fromEntries(['x','y','z'].map(k=>[k,step.from[k]+(step.to[k]-step.from[k])*u]));
      if(step.kind==='walk')routine.walkDistance+=dt*1.1;
      each?.(age);view.render(routine,dt);yield age;
    }
  };
  for(const step of steps){
    const key=step.kind+(step.kind==='climb'?step.enter?' in':step.leave?' out':'':'');
    if(seen.has(key)||step.kind==='stairs')continue;seen.add(key);
    yield ['curtis, '+key,run(step,Math.min(step.duration??4,40))];
  }
  const still={kind:'window',duration:20,from:{...routine.position},to:{...routine.position},painAt:1};
  yield ['curtis, arm pain',run(still,PAIN_DURATION+1.5)];
  yield ['curtis, startled by the cat',run({...still,kind:'catEncounter',painAt:null},4,age=>{routine.catEncounter={reach:Math.min(1,age),fear:0,phase:'approach',age};})];
  routine.catEncounter=null;view.dispose();setFigureHeight(root,HEIGHT.milo);
}
