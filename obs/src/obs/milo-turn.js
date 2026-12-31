import {solveStandingLeg} from './leg-ik.js';
import {SHOULDER,NECK_Y} from './figure-size.js';
import * as THREE from 'three';
import {angleDelta,headingEase,turnTowards} from './heading.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),up=v(0,1,0),axisX=v(1,0,0);
const clamp=t=>THREE.MathUtils.clamp(t,0,1),yawQ=yaw=>new THREE.Quaternion().setFromAxisAngle(up,yaw);
const sole=[[-.04,-.107,-.09],[.04,-.107,-.09],[-.055,-.107,.105],[.055,-.107,.105],[-.02,-.107,.175],[.02,-.107,.175],[0,-.107,.183]].map(p=>v(...p));
const restFoot=(side,yaw,origin)=>v(side*.100,.110,.013).applyQuaternion(yawQ(yaw)).add(origin);
const bottom=q=>Math.min(...sole.map(p=>p.clone().applyQuaternion(q).y));

export function captureMiloFeet(root){
  root.updateWorldMatrix(true,true);
  return root.userData.legs.map(({boot,side})=>({side,position:boot.getWorldPosition(v()),quaternion:boot.getWorldQuaternion(new THREE.Quaternion())}));
}

// Turning where he stands (studies/milo/turn-research.md): people take two steps for a quarter turn and three or four for a half,
// some 75 degrees each, and turn what is left on the ball of the foot they stand on while the other one swings. The foot on the
// inside of the turn opens first, as far as it clears the other's heel; the body comes round over it; the other foot follows.
export const MILO_TURN=Object.freeze({
  open:1.3,    // rad the first foot opens at most
  quarter:1.95,most:2.4, // rad: up to here two steps do, up to here three
  beside:.5,   // rad one foot can stand farther round than the other in front of it
  ball:.105,   // m from the ankle to the ball of the foot, which it turns on
  heel:.07,    // rad its heel is raised for that
  split:.42,  // of a turn of two steps the first takes so much
});
// where an ankle stands before the foot turns on its ball from `yaw` to where it is to be at `end`
const beforePivot=(end,yaw,endYaw)=>end.clone().add(v(Math.sin(endYaw)-Math.sin(yaw),0,Math.cos(endYaw)-Math.cos(yaw)).multiplyScalar(MILO_TURN.ball));

export function planMiloTurn(from,to,origin=v(),feet=null){
  const delta=angleDelta(from,to),size=Math.abs(delta),way=Math.sign(delta)||1,T=MILO_TURN;
  const start=[-1,1].map(side=>{
    const captured=feet?.find(foot=>foot.side===side);
    return captured?{side,position:captured.position.clone(),quaternion:captured.quaternion.clone()}:{side,position:restFoot(side,from,origin),quaternion:yawQ(from)};
  });
  const raised=start.find(foot=>foot.position.y+bottom(foot.quaternion)>origin.y+.012);
  const first=delta<0?-1:1;
  // how far round each step comes down, and how far round the foot is when it has turned on its ball. (Beside a foot that still
  // points across his way the other can stand only so much farther round.)
  const {open,quarter,most,beside}=T,half=size/2;
  const plan=size<=quarter?[[open,size],[size,size]]:size<=most?[[open,size-beside],[size,size],[size,size]]:[[open,half],[half+beside*.7,half+beside],[size-beside/2,size],[size,size]];
  // (a foot still in the air on the outside comes down first, a little way round)
  const early=raised&&raised.side!==first?1:0;if(early)plan.unshift([Math.min(beside*.8,size*.4),Math.min(beside*.8,size*.4)]);
  const steps=plan.map(([down,end],i)=>{
    down=Math.min(down,end);
    const side=(i-early)%2?-first:first,yaw=from+way*down,endYaw=from+way*end,settled=restFoot(side,endYaw,origin);
    return {side,toYaw:yaw,endYaw,end:{side,position:beforePivot(settled,yaw,endYaw),quaternion:yawQ(yaw)},settled:{side,position:settled,quaternion:yawQ(endYaw)}};
  });
  steps.forEach((step,i)=>{const previous=steps[i-2];step.start=previous?.settled??start.find(foot=>foot.side===step.side);step.fromYaw=previous?.endYaw??from;});
  return{from,delta,origin:origin.clone(),start,steps,lift:.024*Math.min(1,size/(Math.PI/3))};
}

// Which step is under way, and how far (0..1). (Of two the first is the shorter: the foot left behind would be too far out of line.)
export function miloTurnStep(plan,progress){
  const p=clamp(progress),count=plan.steps.length,at=i=>count===2&&i===1?MILO_TURN.split:i/count,index=p>=1?count-1:Math.max(0,[...Array(count).keys()].findLastIndex(i=>p>=at(i)));
  return {index,local:p===1?1:(p-at(index))/(at(index+1)-at(index))};
}

export function sampleMiloTurn(plan,progress){
  const p=clamp(progress),{index,local}=miloTurnStep(plan,p);
  const step=plan.steps[index],u=clamp((local-.10)/.80),s=headingEase(u),swing=Math.sin(Math.PI*u)**2;
  const feet=plan.start.map(foot=>({...foot,position:foot.position.clone(),quaternion:foot.quaternion.clone(),planted:true,lift:0}));
  for(let i=0;i<index;i++){
    const {side,end,settled}=plan.steps[i],foot=feet.find(foot=>foot.side===side),at=i===index-1?end:settled;
    foot.position.copy(at.position);foot.quaternion.copy(at.quaternion);
  }
  const foot=feet.find(foot=>foot.side===step.side);
  // the foot he stands on turns on its ball meanwhile, the heel just off the floor
  const under=plan.steps[index-1],left=under?angleDelta(under.toYaw,under.endYaw):0;
  if(Math.abs(left)>1e-6){
    const turned=headingEase((u-.12)/.76),yaw=under.toYaw+left*turned,stand=feet.find(foot=>foot.side===under.side),up=MILO_TURN.heel*Math.sin(Math.PI*clamp((u-.04)/.92))**2;
    stand.quaternion.copy(yawQ(yaw)).multiply(new THREE.Quaternion().setFromAxisAngle(axisX,up));
    stand.position.copy(beforePivot(under.settled.position,yaw,under.endYaw));
    // (about the ball, on the floor: the ankle comes forward and up over it)
    const ball=v(0,-.107,MILO_TURN.ball),raised=ball.clone().sub(ball.clone().applyAxisAngle(axisX,up)).applyQuaternion(yawQ(yaw));
    stand.position.add(raised);stand.position.y=Math.max(stand.position.y,plan.origin.y+.003-bottom(stand.quaternion));stand.turning=u>0&&u<1;
  }
  if(u>0){
    // Travel around the support foot instead of cutting across the other shoe.
    const neutralStart=restFoot(step.side,step.fromYaw,plan.origin),neutralEnd=restFoot(step.side,step.toYaw,plan.origin);
    foot.position.copy(restFoot(step.side,step.fromYaw+angleDelta(step.fromYaw,step.toYaw)*s,plan.origin));
    foot.position.addScaledVector(step.start.position.clone().sub(neutralStart),1-s).addScaledVector(step.end.position.clone().sub(neutralEnd),s);
    foot.quaternion.slerpQuaternions(step.start.quaternion,step.end.quaternion,s);
    foot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axisX,.045*Math.sin(2*Math.PI*u)*swing));
    foot.lift=plan.lift*swing;
    foot.position.y=Math.max(foot.position.y,plan.origin.y+.003-bottom(foot.quaternion))+foot.lift;
    foot.planted=u===1;
  }
  return{progress:p,feet,support:-step.side,swing,envelope:headingEase(p/.12)*headingEase((1-p)/.12)};
}

// Shift the pelvis toward the loaded foot, in the plan's horizontal plane.
export function miloTurnSway(plan,state){
  const support=state.feet.find(foot=>foot.side===state.support).position.clone().sub(plan.origin);support.y=0;
  return support.normalize().multiplyScalar(.014*state.swing*state.envelope);
}

// Solve both legs from the current pelvis to sampled world-space feet. Authored
// transfers that place the pelvis themselves share this with standing turns.
// `squat`: he is down on bent knees, where a heel comes up when the ankle folds no further.
export function placeMiloTurnLegs(root,feet,{squat=false}={}){
  const {body,legs}=root.userData,bodyQ=body.getWorldQuaternion(new THREE.Quaternion());
  for(const rig of legs){
    const foot=feet.find(f=>f.side===rig.side),target=body.worldToLocal(foot.position.clone());
    // Share yaw between hip and ankle; do not put all the twist in the ankle.
    const footForward=v(0,0,1).applyQuaternion(foot.quaternion).applyQuaternion(bodyQ.clone().invert());
    solveStandingLeg(rig,target,bodyQ.clone().invert().multiply(foot.quaternion),footForward.lerp(v(0,0,1),.34),{most:squat?undefined:0});
  }
}

// The head (and optionally the chest) leads the turn and settles before it ends.
export function applyMiloTurnLead(root,plan,state,upperBody=true){
  const {chest,head,arms}=root.userData;
  const lead=Math.sign(plan.delta)*state.envelope*(1-state.progress)*Math.min(1,Math.abs(plan.delta)/.7);
  if(upperBody){
    chest.rotation.y+=.045*lead;chest.updateMatrix();
    for(const {arm,side}of arms)arm.position.set(side*SHOULDER.x,SHOULDER.y,0).applyMatrix4(chest.matrix);
  }
  head.rotation.y+=.16*lead;chest.updateMatrix();
  head.position.set(0,NECK_Y,0).applyMatrix4(chest.matrix).sub(v(0,-.030,.009).applyQuaternion(head.quaternion));
}

export function applyMiloTurn(root,plan,progress,{upperBody=true}={}){
  const state=sampleMiloTurn(plan,progress),{body,legs}=root.userData;
  const worldQ=root.getWorldQuaternion(new THREE.Quaternion()),inverse=worldQ.clone().invert();
  const support=miloTurnSway(plan,state).applyQuaternion(inverse);
  body.position.x+=support.x;body.position.z+=support.z;body.position.y=-.010*state.envelope;
  root.updateWorldMatrix(true,true);
  // A planted ankle must stay reachable even when the pelvis travels around it.
  // Lower the hips by the missing reach instead of shortening or sliding a leg.
  let drop=0;
  for(const rig of legs){
    const target=body.worldToLocal(state.feet.find(f=>f.side===rig.side).position.clone());
    const length=rig.knee.position.length()+rig.boot.position.length()-.0002*state.envelope;
    const dx=target.x-rig.leg.position.x,dz=target.z-rig.leg.position.z;
    drop=Math.max(drop,rig.leg.position.y-target.y-Math.sqrt(Math.max(.01,length*length-dx*dx-dz*dz)));
  }
  body.position.y-=drop;root.updateWorldMatrix(true,true);
  placeMiloTurnLegs(root,state.feet);
  applyMiloTurnLead(root,plan,state,upperBody);
  root.updateWorldMatrix(true,true);return state;
}

export function advanceMiloTurn(root,target,dt,enabled){
  const position=root.getWorldPosition(v()),previousPosition=root.userData.turnRootPosition;
  // Kitchen/hydroponic approaches move the actor in depth independently of the
  // walk flag. Their feet must not remain pinned at the start of that travel.
  if(dt>0){
    if(previousPosition&&position.distanceTo(previousPosition)/Math.min(dt,.1)>.005)enabled=false;
    root.userData.turnRootPosition=position;
  }
  // If walking stops while a heading change is unfinished, continue from the
  // visible feet, rather than inheriting a root-only walking turn.
  if(enabled&&dt>0&&!root.userData.standingTurn&&Math.abs(root.userData.headingTurn?.delta??0)>.035&&root.userData.headingTurn?.age<root.userData.headingTurn?.duration)delete root.userData.headingTurn;
  const previous=root.userData.headingTurn;
  const changed=!previous||Math.abs(angleDelta(previous.target,target))>1e-7||Math.abs(angleDelta(previous.value,root.rotation.y))>1e-7;
  const feet=enabled&&changed&&dt>0?captureMiloFeet(root):null;
  turnTowards(root,target,dt);
  const turn=root.userData.headingTurn;
  if(!enabled)delete root.userData.standingTurn;
  else if(turn!==previous){
    root.userData.standingTurn=Math.abs(turn.delta)>.035?{heading:turn,plan:planMiloTurn(turn.from,turn.target,position,feet)}:null;
  }
}

export function applyCurrentMiloTurn(root,options){
  const turn=root.userData.standingTurn;
  if(turn&&turn.heading===root.userData.headingTurn&&turn.heading.age<turn.heading.duration)applyMiloTurn(root,turn.plan,turn.heading.age/turn.heading.duration,options);
}

export function applyAuthoredMiloTurn(root,from,to,progress,options){
  if(!Number.isFinite(progress)||progress<0||progress>1||Math.abs(angleDelta(from,to))<.035)return;
  applyMiloTurn(root,planMiloTurn(from,to,root.getWorldPosition(v())),progress,options);
}
