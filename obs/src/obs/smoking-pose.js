import {poseMiloGait} from './milo-gait.js';
import * as THREE from 'three';
import {ASHTRAY} from './layout.js';
import {CIGARETTE,LIGHTER_TIP} from './smoking-props.js';
import {mouthPosition} from './dining.js';
import {relaxMiloHand} from './milo-hands.js';
import {applyAuthoredMiloTurn} from './milo-turn.js';
import {applyMocapWalk,miloWalkData} from './mocap-walk.js';
import {setSmokingHandFit,fitSmokingLighterContact,poseSmokingLighterGrip} from './smoking-hand-fit.js';
import {applyLoungeSpine} from './milo-spine.js';
import {applyDeskHands} from './leisure.js';
import {LOUNGE_ASHTRAY} from './layout.js';
import {armPose,contactArm,moveArm} from './arm-ik.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z),q=(x=0,y=0,z=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z));

// Elbows low and outside the ribs; from there each swings to where its wrist is at ease.
const smokingPole=side=>v(side*.65,-.65,.8);

function cigaretteGrip(rig,props,weight,tap,extinguish,reach){
  relaxMiloHand(rig);
  for(const i of [2,3]){
    const finger=rig.fingers[i];
    finger.rotation.set(THREE.MathUtils.lerp(i===3?.28:.42,THREE.MathUtils.lerp(i===3?.64:.58,i===3?.28:.24,extinguish),weight)*reach,0,0);
    finger.userData.links[0].rotation.set(THREE.MathUtils.lerp(i===3?.58:.65,THREE.MathUtils.lerp(i===3?.58:.72,i===3?.40:.48,extinguish),weight)*reach,0,0);
    finger.userData.links[1].rotation.set(.22*reach,0,0);
  }
  for(const i of [0,1]){
    rig.fingers[i].rotation.x=THREE.MathUtils.lerp(.65,.85,weight)*reach;
    rig.fingers[i].userData.links[0].rotation.x=1.05*reach;
    rig.fingers[i].userData.links[1].rotation.x=.40*reach;
  }
  // Hold at the bent index/middle knuckles rather than leaving the paper
  // attached to the old straight-finger point. The thumb flicks the filter.
  const pinch=v(0,0,0);
  for(const i of [2,3]){
    const finger=rig.fingers[i],middle=finger.userData.links[0];
    pinch.add(middle.position.clone().addScaledVector(finger.userData.links[1].position.clone().applyQuaternion(middle.quaternion),.6*extinguish).applyQuaternion(finger.quaternion).add(finger.position));
  }
  pinch.multiplyScalar(.5).add(v(0,-.007,-.002));
  // At the lips/rest the distal finger pads hold the paper; the ash gesture
  // rolls it back toward the curved middle phalanges for a thumb flick.
  pinch.addScaledVector(v(0,-.012,-.025),1-weight);
  const grip=CIGARETTE.grip.clone().lerp(pinch,reach);
  rig.thumb.rotation.x=THREE.MathUtils.lerp(rig.thumb.rotation.x,.42,weight);
  rig.thumb.rotation.z=THREE.MathUtils.lerp(rig.thumb.rotation.z,-.48,weight);
  rig.thumb.userData.ip.rotation.x=THREE.MathUtils.lerp(rig.thumb.userData.ip.rotation.x,.68+.24*tap*(1-extinguish),weight);
  // Palm down: tilt the cigarette through the fingers toward the bowl. Only
  // lower it vertically into the well when stubbing it out.
  props.cigarette.quaternion.identity().slerp(q(THREE.MathUtils.lerp(Math.PI*.75,Math.PI,extinguish)),weight);
  props.cigarette.position.copy(grip).sub(v(0,0,CIGARETTE.heldAt).applyQuaternion(props.cigarette.quaternion));
  return grip;
}

function levelRestingCigarette(root,weight){
  if(weight<=0)return;
  const {body,arms,smokingProps:props}=root.userData,hand=arms[0].hand,cigarette=props.cigarette;
  root.updateWorldMatrix(true,true);
  // Keep the pinch fixed while turning the paper forward in the horizontal
  // plane. Use the solved wrist, so its bend limit cannot tip the paper upright.
  const held=v(0,0,CIGARETTE.heldAt).applyQuaternion(cigarette.quaternion).add(cigarette.position);
  const forward=v(0,0,1).applyQuaternion(body.getWorldQuaternion(new THREE.Quaternion()));
  forward.y=0;forward.normalize().transformDirection(hand.matrixWorld.clone().invert());
  cigarette.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(v(0,0,1),forward),weight);
  cigarette.position.copy(held).sub(v(0,0,CIGARETTE.heldAt).applyQuaternion(cigarette.quaternion));
}

export function applySmokingPose(root,visit){
  visit.startYaw??=root.rotation.y;
  const pose=visit.pose,{body,head,arms,legs,smokingProps:props}=root.userData;
  root.position.z=pose.depth;root.rotation.y=pose.yaw;body.position.set(0,0,0);head.rotation.set(0,0,0);
  for(const arm of arms)relaxMiloHand(arm);
  // (a planned walk from standing to standing: station-step.js)
  if(pose.gait)poseMiloGait(root,pose.gait);
  if(pose.turn)applyAuthoredMiloTurn(root,pose.turn.from,pose.turn.to,pose.turn.progress,{upperBody:false});
  applySmokingHands(root,pose.gesture,v(ASHTRAY.x,root.position.y+ASHTRAY.y-.018,ASHTRAY.z));
}

export function applyLoungeSmokingPose(root,visit,docks){
  const gesture=visit.pose.gesture;if(!gesture)return;
  // The dish is within seated arm reach. Keep pelvis, spine and feet fixed
  // for both the ash flick and extinguishing; solve only the reaching arm.
  applyLoungeSpine(root,0,0,0);
  applyDeskHands(root);
  const target=docks.ashtray.getWorldPosition(v(0,0,0));target.y+=LOUNGE_ASHTRAY.wellY;
  applySmokingHands(root,gesture,target,true);
}

function applySmokingHands(root,gesture,ashWorld,seated=false){
  const {body,chest,head,arms,smokingProps:props}=root.userData;
  root.userData.smokingSignal=gesture;
  if(!gesture)return;
  setSmokingHandFit(root,gesture.reach);
  head.rotation.x=.12*gesture.hand[3];head.rotation.y=-.10*gesture.hand[1];
  root.updateWorldMatrix(true,true);
  const mouth=mouthPosition(head),right=arms[0],left=arms[1],scale=right.hand.scale;
  const ashWeight=gesture.hand[3]*gesture.reach,extinguish=gesture.extinguish??0;
  const handGrip=cigaretteGrip(right,props,ashWeight,gesture.tap/.012,extinguish,gesture.reach);
  const ash=body.worldToLocal(ashWorld);
  // The palm faces the bowl and the paper slopes down out of the bent fingers.
  const ashRotation=q(0,.10,0).multiply(q(-Math.PI/2));
  const ashGrip=ash.clone().add(v(0,.035*(1-extinguish)+gesture.tap*.15,0))
    .sub(v(0,0,(CIGARETTE.length-CIGARETTE.heldAt)*scale.z).applyQuaternion(q(THREE.MathUtils.lerp(Math.PI*.75,Math.PI,extinguish))).applyQuaternion(ashRotation));
  const positions=[v(-.20,1.025,.13),v(-.28,seated?1.32:1.23,seated?.38:.25),mouth.clone().add(v(0,0,CIGARETTE.heldAt*scale.z)),ashGrip];
  // At the pocket the palm lies against the thigh; at the lips the fingers point
  // up and across the face, the way the raised forearm does.
  const rotations=[q(seated?-1.1:-.45).multiply(q(0,-Math.PI/2)),q(-1.64,0,-.34),q(0,0,2.3),ashRotation];
  // Pose the arm for each of the gesture's places and carry it from one to the next.
  const idle=armPose(right),pole=smokingPole(right.side);let weight=0;
  gesture.hand.forEach((w,i)=>{
    if(!w)return;
    const at=contactArm(right,positions[i].sub(handGrip.clone().multiply(scale).applyQuaternion(rotations[i])),rotations[i],pole,chest);
    if(weight)moveArm(right,armPose(right),at,w/(weight+w));else moveArm(right,at,at,1);weight+=w;
  });
  moveArm(right,idle,armPose(right),gesture.reach);
  levelRestingCigarette(root,gesture.hand[1]*gesture.reach);
  props.cigarette.visible=gesture.cigarette;props.lighter.visible=gesture.lighter>.04;props.flame.visible=gesture.flame;
  props.lid.rotation.z=-Math.PI*.85*(gesture.lid??0);props.wheel.rotation.x=-Math.PI*2*(gesture.strike??0);
  props.ember.material.emissiveIntensity=gesture.lit?(gesture.inhale?2.5:.65):0;
  if(gesture.lighter>0){
    // The lighter goes to where the cigarette is lit, between the lips, not after
    // the paper on its way up there.
    const tip=mouth.clone().add(v(0,0,CIGARETTE.length*scale.z));
    // Keep the fingers pointing up while turning the palm inward toward the
    // chest. Rolling around the finger axis preserves the flame/ember contact.
    const palm=q(0,0,Math.PI+.55).multiply(q(0,-.25,0)),target=tip.sub(LIGHTER_TIP.clone().multiply(left.hand.scale).applyQuaternion(palm));
    moveArm(left,armPose(left),contactArm(left,target,palm,smokingPole(left.side),chest),gesture.lighter);
    // Rotate at the anatomical CMC/MCP/IP joints. Translating the thumb base
    // pulls its connected webbing through the fingers and tears the silhouette.
    poseSmokingLighterGrip(left,gesture.lighter,gesture.strike??0);
  }
  fitSmokingLighterContact(root,gesture.lighter);
}
