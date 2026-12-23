import {poseMiloGait} from './milo-gait.js';
import * as THREE from 'three';
import {armPose,contactArm,moveArm} from './arm-ik.js';
import {relaxMiloHand} from './milo-hands.js';
import {setRepairHandFit} from './cup-hand-fit.js';
import {applyAuthoredMiloTurn} from './milo-turn.js';
import {applyMocapWalk,miloWalkData} from './mocap-walk.js';
import {HATCH_SERVICE_POINT,OUTER_HATCH_SERVICE_POINT} from './eva.js';
export {HATCH_SERVICE_POINT} from './eva.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
// Canonical cylinder coordinates; the tool group mounts it diagonally across
// the palm, with the shaft leaving beside the thumb.
export const REPAIR_TOOL_GRIP=Object.freeze({x:.012,y:-.088,z:-.023,radius:.012,length:.096});
// The handle lies along the palm, its butt against the heel of the hand, so that
// the shaft leaves within 30 degrees of the way the fingers point. Held more
// across the palm, it reached the lock only with the forearm twisted past 150
// degrees.
export const REPAIR_TOOL_ROLL=-1.05;
const toolRotation=new THREE.Quaternion().setFromAxisAngle(v(0,0,1),REPAIR_TOOL_ROLL);
const gripCenter=v(REPAIR_TOOL_GRIP.x,REPAIR_TOOL_GRIP.y,REPAIR_TOOL_GRIP.z);
export const REPAIR_TOOL_TIP=v(.17,REPAIR_TOOL_GRIP.y,REPAIR_TOOL_GRIP.z).sub(gripCenter).applyQuaternion(toolRotation).add(gripCenter);
const turn=(axis,angle)=>new THREE.Quaternion().setFromAxisAngle(axis,angle);
// How far the hand sits round the shaft: knuckles outward, palm toward the body.
// The outer lock is further out, beside the shoulder. The handle hangs a little
// below the screw, which saves the wrist from folding back.
const TOOL_HAND_ROLL={inner:.4,outer:.1},TOOL_RISE=.2;

export function hatchRepairGripWeight(visit){
  return visit.pose.grip;
}

export function applyHatchRepairGrip(root,weight){
  const rig=root.userData.arms[0];
  setRepairHandFit(root,weight);
  if(!weight)return;
  const mix=(a,b)=>THREE.MathUtils.lerp(a,b,weight);
  for(const [i,finger]of rig.fingers.entries()){
    // Fit each imported finger's length: one uniform fist drives the shorter
    // index/little fingertips through the handle. Positive flexion is inward.
    finger.rotation.set(mix(finger.rotation.x,[.7192,1.1084,.6288,.7580][i]),mix(finger.rotation.y,[-.2420,.2288,.2518,.1373][i]),mix(finger.rotation.z,[-.0715,-.1260,-.1758,.0945][i]));
    finger.userData.links[0].rotation.x=mix(finger.userData.links[0].rotation.x,[.6382,.6738,.8978,1.4613][i]);
    finger.userData.links[1].rotation.x=mix(finger.userData.links[1].rotation.x,[.5156,.5561,.6334,.8352][i]);
  }
  const {thumb,side}=rig;
  // Oppose at the CMC joint; moving the thumb base stretches its webbing.
  thumb.rotation.set(mix(thumb.rotation.x,-.1379),mix(thumb.rotation.y,-.0165),mix(thumb.rotation.z,-side*.71));
  thumb.userData.ip.rotation.x=mix(thumb.userData.ip.rotation.x,.54022);
}

export function attachHatchRepairTool(root){
  const tool=new THREE.Group();tool.name='Hatch repair screwdriver';tool.visible=false;
  tool.quaternion.copy(toolRotation);tool.position.copy(gripCenter).sub(gripCenter.clone().applyQuaternion(toolRotation));
  root.userData.arms[0].hand.add(tool);root.userData.repairTool=tool;
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(REPAIR_TOOL_GRIP.radius,REPAIR_TOOL_GRIP.radius,REPAIR_TOOL_GRIP.length,12),new THREE.MeshStandardMaterial({color:0x966942,roughness:.78}));
  grip.name='Repair screwdriver handle';grip.rotation.z=-Math.PI/2;
  grip.position.set(REPAIR_TOOL_GRIP.x,REPAIR_TOOL_GRIP.y,REPAIR_TOOL_GRIP.z);tool.add(grip);
  const shaftLength=.17-(REPAIR_TOOL_GRIP.x+REPAIR_TOOL_GRIP.length/2);
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.0035,.0035,shaftLength,8),new THREE.MeshStandardMaterial({color:0xa6aca6,metalness:.65,roughness:.4}));
  shaft.name='Repair screwdriver shaft';shaft.rotation.z=-Math.PI/2;
  shaft.position.set(.17-shaftLength/2,REPAIR_TOOL_GRIP.y,REPAIR_TOOL_GRIP.z);tool.add(shaft);
}

export function applyHatchRepairPose(root,visit){
  visit.startYaw??=root.rotation.y;
  const pose=visit.pose,{body,chest,head,arms,repairTool}=root.userData;
  root.position.z=pose.depth;root.rotation.y=pose.yaw;body.position.set(0,0,0);head.rotation.set(0,0,0);
  for(const arm of arms)relaxMiloHand(arm);
  // (a planned walk from standing to standing: station-step.js)
  if(pose.gait)poseMiloGait(root,pose.gait);
  if(pose.turn)applyAuthoredMiloTurn(root,pose.turn.from,pose.turn.to,pose.turn.progress,{upperBody:false});
  const weight=pose.reach;
  head.rotation.x=.17*weight;
  repairTool.visible=pose.tool&&weight>.01&&pose.grip>.98;
  if(!weight){applyHatchRepairGrip(root,hatchRepairGripWeight(visit));return;}
  root.updateWorldMatrix(true,true);
  const right=arms[0];
  const service=visit.hatch==='outer'?OUTER_HATCH_SERVICE_POINT:HATCH_SERVICE_POINT;
  const target=body.worldToLocal(v(service.x,root.position.y+service.y,service.z));
  // The shaft turns about itself with the forearm, its tip in the screw.
  const rotation=pose.tool?turn(v(1,0,0),-TOOL_RISE).multiply(turn(v(0,0,1),TOOL_HAND_ROLL[visit.hatch==='outer'?'outer':'inner']+pose.twist)).multiply(turn(v(0,1,0),-Math.PI/2)).multiply(toolRotation.clone().invert())
    :turn(v(1,0,0),-Math.PI/2);
  const tip=pose.tool?REPAIR_TOOL_TIP:v(0,-.15,.025);
  const wrist=target.sub(tip.clone().multiply(right.hand.scale).applyQuaternion(rotation));
  // The elbow stays below the shoulder and outside the ribs.
  moveArm(right,armPose(right),contactArm(right,wrist,rotation,v(right.side*.5,-.8,-.1),chest),weight);
  relaxMiloHand(right);applyHatchRepairGrip(root,hatchRepairGripWeight(visit));
  // The free hand rests beside the body. The old partial "brace" stopped short
  // of the hatch and left its wrist hanging in midair throughout the repair.
}
