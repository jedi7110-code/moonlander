import * as THREE from 'three';
import {box,ball,cylinder,rod,pipe,label} from './materials.js';
import {MEDICAL} from './layout.js';
import {applyBedTransferPose} from './bed-pose.js';
import {turnHand} from './arm-limits.js';
import {createMedicalRig,animateMedicalRig} from './medical-rig.js';
import {BED_ENTRY_SECONDS,bedEntryMotion,keepHandsOut,layHandsFlat} from './bed-entry.js';
import {furniture} from './furniture.js';

export const MED_BED={x:(MEDICAL.x-700)*.022,depth:-.22,top:.62,examTop:.86,length:2.78,width:1.06,transition:5.05+BED_ENTRY_SECONDS+2};
// surface: the cloth his hands lie on; edge: how far out his wrists go, so that the finger ends stay on the level part of it.
export const MED_TRANSFER={walkDepth:.78,standingDepth:.78,seatDepth:.22,surface:MED_BED.top+.012,edge:.132};
export const medicalDuration=(course=MEDICAL.dur/1000)=>course+MED_BED.transition*2;
export function medicalEntryTime(time,duration=medicalDuration(),transition=MED_BED.transition){
  return Math.max(0,Math.min(time,duration-time,transition));
}
export function medicalTransferPose(time,duration=medicalDuration(),{sequential=true}={}){
  const lowered=5.05+(sequential?BED_ENTRY_SECONDS:3),transition=lowered+2;
  const t=medicalEntryTime(time,duration,transition),reverse=time>duration/2;
  const seat=THREE.MathUtils.smoothstep(t,1,2.8),recline=THREE.MathUtils.smoothstep(t,5.05,lowered);
  const entry=THREE.MathUtils.clamp((t-5.05)/(lowered-5.05),0,1),motion=bedEntryMotion(entry);
  const elevation=(MED_BED.examTop-MED_BED.top)*THREE.MathUtils.smoothstep(t,3.15,4.75);
  const extension=THREE.MathUtils.smoothstep(t,lowered,transition);
  const turn=sequential?motion.turn:THREE.MathUtils.smoothstep(recline,.24,.72),approach=THREE.MathUtils.smoothstep(t,0,1);
  const stages=t<1?'approaching':t<2.8?'sitting':t<3.15?'settled':t<4.75?'elevating':t<5.05?'raised':t<lowered?'lowering':t<transition?'deploying':'examining';
  const phase=reverse?({approaching:'departing',sitting:'standing',settled:'seated',elevating:'descending',lowering:'rising',deploying:'stowing'}[stages]??stages):stages;
  const depth=THREE.MathUtils.lerp(THREE.MathUtils.lerp(MED_TRANSFER.standingDepth,MED_TRANSFER.seatDepth,seat),MED_BED.depth,sequential?motion.depth:turn);
  return{phase,age:t,seat,recline,turn,approach,depth,elevation,extension,...(sequential?{entry,bedDepth:MED_BED.depth}:{})};
}
export const medicalExitTime=exit=>exit.actionDuration-exit.entryTime+exit.age;
export function medicalRecline(time,duration=medicalDuration()){
  return medicalTransferPose(time,duration).recline;
}
export function applyMedicalPose(root,time,duration,startYaw=0,options){
  const pose=medicalTransferPose(time,duration,options);
  applyBedTransferPose(root,pose,{...MED_TRANSFER,top:MED_BED.top},startYaw);
  const rest=pose.entry===undefined?THREE.MathUtils.smoothstep(pose.recline,.25,1):THREE.MathUtils.smootherstep(bedEntryMotion(pose.entry).lay,.25,1);
  // Examination is palms-down beside the hips, unlike sleeping on the abdomen.
  if(rest>0)for(const {arm,elbow,hand,side}of root.userData.arms){
    const lying=(x,z=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,0,z));
    arm.quaternion.slerp(lying(.07,side*.155),rest);elbow.quaternion.slerp(lying(-.04),rest);turnHand(hand.quaternion,side,hand.quaternion.clone(),lying(-.03),rest);
  }
  // (lying open the fingers bend down a little of themselves: the hand as a whole rests that much higher)
  if(rest>0)keepHandsOut(root,MED_TRANSFER.surface+.0125*rest,rest);
  // (from the first step to the last, as in the berth: taken up on the way the hands would change shape at once)
  layHandsFlat(root,THREE.MathUtils.smoothstep(pose.seat,.45,1),.5*rest);
  root.userData.body.position.y+=pose.elevation;
  if(pose.phase==='departing')root.rotation.y=startYaw+Math.atan2(Math.sin(-startYaw),Math.cos(-startYaw))*pose.approach;
}

// Fictional instrument values; checkups and treatment never refill food, water or energy.
export function medicalReadings(needs,health=null){
  const condition=health?.condition,severity=condition?(100-health.value)/100:0;
  const recovery=health?.treatment?Math.max(0,1-health.treatment.elapsed/health.treatment.duration):1;
  return{pulse:Math.round(64+(100-needs.energy)*.18+Math.max(0,45-needs.thirst)*.22+severity*35*recovery),
    respiration:Math.round(13+(100-needs.energy)*.045+severity*8*recovery),temperature:36.6+(condition?.kind==='fever'?(1.4+severity)*recovery:0),
    advice:needs.thirst<35?'water':needs.energy<35?'rest':'routine'};
}

function monitor(parent,m,x,y,housed=false){
  if(!housed){
    box(parent,m.dark,x,y,-1.00,1.65,1.05,.44,.06);
    box(parent,m.enamel,x,y,-.757,1.55,.95,.065,.025);
    box(parent,m.rubber,x-.12,y+.06,-.71,1.24,.72,.055,.026);
    for(let i=0;i<3;i++)cylinder(parent,m.black,x+.65,y+.25-i*.22,-.68,.047,.045,.047,16).rotation.x=Math.PI/2;
    for(let i=0;i<4;i++)box(parent,i===3?m.teal:m.dark,x-.52+i*.26,y-.37,-.699,.17,.065,.026,.008);
  }
  const canvas=document.createElement('canvas');canvas.width=600;canvas.height=330;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const face=new THREE.Mesh(new THREE.PlaneGeometry(1.16,.65),new THREE.MeshBasicMaterial({name:'Medical / powered diagnostic display',map:texture,toneMapped:false,
    userData:{cabinAlwaysPowered:true}}));
  face.position.set(x-.12,y+.06,-.675);parent.add(face);
  return{texture,canvas,frame:null};
}

// The fixed wall with its cabinet, plain: stands in when the baked shapes cannot be loaded.
function plainWall(root,m,y){
  box(root,m.enamel,4.15,y+1.40,-1.49,5.04,2.65,.10,.035);
  box(root,m.teal,4.15,y+2.45,-1.425,5.02,.075,.02);
  // Sealed supply cabinet, with a green first-aid mark distinct from the EVA bay.
  box(root,m.dark,2.14,y+1.24,-.90,1.28,2.46,1.04,.045);
  for(const side of [-1,1]){
    box(root,m.enamel,2.14+side*.31,y+1.25,-.354,.59,2.36,.08,.024);
    box(root,m.metal,2.14+side*.08,y+1.12,-.286,.035,.34,.05,.007);
    for(const yy of [.2,2.2])box(root,m.dark,2.14+side*.55,y+yy,-.286,.055,.12,.05,.008);
  }
  box(root,m.teal,2.14,y+1.77,-.285,.57,.53,.025,.018);
  box(root,m.white,2.14,y+1.77,-.266,.105,.35,.013);
  box(root,m.white,2.14,y+1.77,-.258,.35,.105,.013);
  pipe(root,m.rubber,[[MED_BED.x+.85,y+.4,-.35],[MED_BED.x+1.1,y+.22,-1.1],[MED_BED.x+1.1,y+1.4,-1.36]],.024);
  // Wall-side diagnostic cartridges and gas services stay behind the patient.
  for(const xx of [5.08,5.48]){
    box(root,m.dark,xx,y+1.96,-1.20,.32,.77,.24,.025);
    for(let i=0;i<3;i++){
      box(root,m.enamel,xx,y+2.21-i*.22,-1.06,.27,.17,.065,.012);
      box(root,m.dark,xx+.025,y+2.21-i*.22,-1.020,.14,.022,.018,.004);
      box(root,m.teal,xx-.091,y+2.21-i*.22,-1.019,.025,.032,.010,.002);
    }
    cylinder(root,m.teal,xx,y+1.61,-1.04,.04,.04,.04,16).rotation.x=Math.PI/2;
  }
  box(root,m.enamel,4.39,y+1.33,-1.30,1.15,.24,.12,.014);
  for(let i=0;i<4;i++){
    cylinder(root,i%2?m.metal:m.teal,4.03+i*.24,y+1.33,-1.20,.062,.085,.062,20).rotation.x=Math.PI/2;
  }
  box(root,m.dark,6.14,y+1.63,-1.25,.45,.81,.25,.025);
  label(root,'AUTO\nSCAN',6.14,y+1.68,-1.10,.32,.24,{size:56});
}
function plainFeet(bed,m){
  for(const xx of [-.82,.82]){box(bed,m.dark,xx,.09,0,.49,.13,.87,.025);cylinder(bed,m.enamel,xx,.225,0,.14,.17,.14,24);}
}
function plainPlatform(platform,m){
  const {top,length,width}=MED_BED;
  box(platform,m.dark,0,top-.22,0,length+.10,.15,width+.07,.045);
  box(platform,m.enamel,0,top-.13,0,length+.16,.09,width+.10,.035);
  box(platform,m.teal,0,top-.045,0,length,.09,width,.045);
  box(platform,m.cloth,-.08,top+.004,0,length-.18,.016,width-.10,.018);
  box(platform,m.cloth,-.90,top+.07,0,.43,.13,.77,.05);
  const rail=new THREE.Group();rail.name='Rear safety rail';platform.add(rail);
  const zz=-width/2-.03;
  for(const xx of [-.6,.55])rod(rail,m.metal,[xx,top-.18,zz],[xx,top+.19,zz],.023);
  rod(rail,m.metal,[-.6,top+.19,zz],[.55,top+.19,zz],.025);
  box(platform,m.dark,.76,top-.135,width/2+.075,.47,.085,.025,.01);
  for(let i=0;i<3;i++)box(platform,i===2?m.teal:m.white,.62+i*.14,top-.13,width/2+.092,.055,.037,.012,.004);
}

export function createMedicalBay(m,y){
  const root=new THREE.Group();root.name='Medical bay';const {x,depth,top}=MED_BED;
  const wall=['medWall','medCabinet'].map(name=>furniture(name)),feet=furniture('medFeet'),couch=furniture('medCouch'),baked=Boolean(wall[0]);
  if(baked)root.add(...wall);else plainWall(root,m,y);
  const bed=new THREE.Group();bed.name='Examination couch';bed.position.set(x,y,depth);root.add(bed);
  const pistons=[-.82,.82].map(xx=>cylinder(bed,m.metal,xx,.13+(top-.34)/2,0,.09,top-.34,.09,24));
  const platform=new THREE.Group();platform.name='Elevating patient platform';bed.add(platform);
  if(feet)bed.add(feet);else plainFeet(bed,m);
  if(couch)platform.add(couch);else plainPlatform(platform,m);
  const display=monitor(root,m,3.87,y+1.81,baked);
  const rig=createMedicalRig(m,{x,y,depth,top:MED_BED.examTop});root.add(rig.root);
  const lampMaterial=new THREE.MeshBasicMaterial({color:0x485e58,toneMapped:false});
  box(root,lampMaterial,6.14,y+(baked?1.900:1.96),baked?-1.272:-1.10,.22,.055,baked?.014:.025,.007);
  return{root,bed,platform,pistons,rig,display,lampMaterial};
}

export function animateMedical(bay,time,active,readings,{duration=medicalDuration(),treating=false,alert=false,patient=null,scanTime=time,sequential=true}={}){
  const transition=sequential?MED_BED.transition:10.05;
  const pose=medicalTransferPose(active?time:0,duration,{sequential}),pistonHeight=MED_BED.top-.34+pose.elevation;
  bay.platform.position.y=pose.elevation;
  for(const piston of bay.pistons){piston.position.y=.13+pistonHeight/2;piston.scale.y=pistonHeight/(MED_BED.top-.34);}
  const scanAge=THREE.MathUtils.clamp(scanTime-transition,0,duration-2*transition);
  animateMedicalRig(bay.rig,pose,scanAge,{patient,scanning:active&&pose.phase==='examining'});
  const phase=active?time<transition?'POSITIONING':time>duration-transition?'COMPLETE':treating?'TREATING':'ACQUIRING':readings?'LAST CHECK':'STANDBY';
  bay.lampMaterial.color.setHex(alert&&!active?0xf17d68:['ACQUIRING','TREATING'].includes(phase)?0x85e3af:active?0xf3bd62:0x485e58);
  const live=['ACQUIRING','TREATING'].includes(phase);
  const key=live?`${phase}:${Math.floor(time*10)}`:phase+JSON.stringify(readings);
  if(bay.display.frame===key)return;
  bay.display.frame=key;
  const ctx=bay.display.canvas.getContext('2d'),width=600,height=330;
  ctx.fillStyle='#061715';ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#173632';ctx.lineWidth=1;
  for(let x=20;x<580;x+=25){ctx.beginPath();ctx.moveTo(x,65);ctx.lineTo(x,251);ctx.stroke();}
  for(let y=65;y<252;y+=25){ctx.beginPath();ctx.moveTo(20,y);ctx.lineTo(579,y);ctx.stroke();}
  ctx.fillStyle='#b5d7c5';ctx.font='22px monospace';ctx.fillText('MED-02 / '+phase,20,35);
  if(readings&&(live||phase==='COMPLETE'||!active)){
    ctx.fillStyle='#a0e5cc';ctx.font='26px monospace';ctx.fillText(`PULSE ${readings.pulse}   RESP ${readings.respiration}`,22,286);
    ctx.font='19px monospace';ctx.fillText('TEMP '+readings.temperature.toFixed(1)+' C',22,315);
    for(let row=0;row<2;row++){
      ctx.strokeStyle=row?'#ddc581':'#87e2c4';ctx.lineWidth=2.5;ctx.beginPath();
      for(let x=0;x<558;x++){
        const t=x/150-(live?time:0),beat=((t%1)+1)%1;
        const value=row?Math.sin(t*1.6)*14:Math.sin(t*6.28)*3-11*Math.exp(-(((beat-.34)/.05)**2))+53*Math.exp(-(((beat-.40)/.017)**2))-18*Math.exp(-(((beat-.45)/.027)**2));
        const y=112+row*99-value;x?ctx.lineTo(21+x,y):ctx.moveTo(21+x,y);
      }
      ctx.stroke();
    }
  }else{
    ctx.fillStyle='#87a398';ctx.font='23px monospace';ctx.fillText(active?'PATIENT POSITIONING':'NO PATIENT',165,168);
  }
  bay.display.texture.needsUpdate=true;
}
