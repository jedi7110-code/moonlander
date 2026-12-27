import {poseMiloGait} from './milo-gait.js';
import * as THREE from 'three';
import {ASHTRAY} from './layout.js';
import {CIGARETTE,LIGHTER_TIP,LIGHTER_UP} from './smoking-props.js';
import {mouthPosition} from './dining.js';
import {relaxMiloHand} from './milo-hands.js';
import {applyAuthoredMiloTurn} from './milo-turn.js';
import {applyMocapWalk,miloWalkData} from './mocap-walk.js';
import {setSmokingHandFit,holdCigarette,cigaretteIn,holdLighter} from './smoking-hand-fit.js';
import {applyLoungeSpine} from './milo-spine.js';
import {applyDeskHands} from './leisure.js';
import {LOUNGE_ASHTRAY} from './layout.js';
import {armPose,contactArm,moveArm} from './arm-ik.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z),q=(x=0,y=0,z=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z));

// Elbows low and outside the ribs; from there each swings to where its wrist is at ease.
const smokingPole=side=>v(side*.65,-.65,.8);

// The turn of a hand that points one thing it holds a given way, and brings a second as near to its own way as that allows.
function facing(held,second,way,also){
  const basis=(a,b)=>{const x=a.clone().normalize(),y=b.clone().addScaledVector(x,-b.dot(x)).normalize();return new THREE.Matrix4().makeBasis(x,y,x.clone().cross(y));};
  return new THREE.Quaternion().setFromRotationMatrix(basis(way,also).multiply(basis(held,second).transpose()));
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
  setSmokingHandFit(root);
  head.rotation.x=.12*gesture.hand[3];head.rotation.y=-.10*gesture.hand[1];
  root.updateWorldMatrix(true,true);
  const mouth=mouthPosition(head),right=arms[0],left=arms[1],scale=right.hand.scale;
  const ashWeight=gesture.hand[3]*gesture.reach,extinguish=gesture.extinguish??0;
  const {at,turn}=holdCigarette(right,{lips:gesture.hand[2]/Math.max(1e-6,1-gesture.hand[3]),over:ashWeight,pinch:extinguish,flick:gesture.tap/.012,reach:gesture.reach});
  props.cigarette.quaternion.copy(turn);props.cigarette.position.copy(at).sub(v(0,0,CIGARETTE.heldAt).applyQuaternion(turn));
  // Each place is reached with the hold that belongs to it, so that the arm heads for one and the same pose all the way.
  // In the hand's own frame: which way the lit end points (as the hand's scale lays it), and where filter and lit end are.
  const lying=options=>{const {at,turn}=cigaretteIn(options),end=z=>v(0,0,z-CIGARETTE.heldAt).applyQuaternion(turn).add(at);return{at,lit:v(0,0,1).applyQuaternion(turn).multiply(scale),filter:end(0),tip:end(CIGARETTE.length)};};
  const carried=lying({}),puffed=lying({lips:1}),dipped=lying({over:1,pinch:extinguish}),fingers=v(0,-1,0);
  // What is level and straight ahead in the frame of a body that may lean back.
  const ahead=v(0,0,1).transformDirection(body.matrixWorld);ahead.y=0;ahead.transformDirection(body.matrixWorld.clone().invert());
  const ash=body.worldToLocal(ashWorld).add(v(0,.035*(1-extinguish)+gesture.tap*.15,0));
  // At the pocket the palm lies against the thigh. Between puffs it is carried before the belly, the
  // cigarette level and pointing away from him. At
  // the lips the fingers point up and across the face, the way the raised forearm does. Over the bowl it faces down,
  // the fingers sloping into it.
  const rotations=[q(seated?-1.1:-.45).multiply(q(0,-Math.PI/2)),facing(carried.lit,fingers,ahead,v(.87,-.50,0)),facing(puffed.lit,fingers,v(0,.02,1),v(.52,.85,0)),
    q(0,.26,0).multiply(q(-Math.PI/2+.45))];
  const positions=[v(-.20,1.025,.13),v(-.12,seated?1.20:1.14,seated?.42:.37),mouth,ash],held=[carried.at,carried.at,puffed.filter,dipped.tip];
  // Pose the arm for each of the gesture's places and carry it from one to the next.
  const idle=armPose(right),pole=smokingPole(right.side);let weight=0;
  gesture.hand.forEach((w,i)=>{
    if(!w)return;
    const at=contactArm(right,positions[i].clone().sub(held[i].clone().multiply(scale).applyQuaternion(rotations[i])),rotations[i],pole,chest);
    if(weight)moveArm(right,armPose(right),at,w/(weight+w));else moveArm(right,at,at,1);weight+=w;
  });
  moveArm(right,idle,armPose(right),gesture.reach);
  props.cigarette.visible=gesture.cigarette;props.lighter.visible=gesture.lighter>.04;props.flame.visible=gesture.flame;
  props.lid.rotation.z=-Math.PI*.62*(gesture.lid??0);props.wheel.rotation.x=-Math.PI*2*(gesture.strike??0);
  props.ember.material.emissiveIntensity=gesture.lit?(gesture.inhale?2.5:.65):0;
  if(gesture.lighter>0){
    // The lighter goes to where the cigarette is lit, between the lips, not after
    // the paper on its way up there.
    const tip=mouth.clone().add(v(0,0,CIGARETTE.length*scale.z));
    // The fist comes up beside the chin with the thumb on top, so that the flame stands under the paper's end.
    const fist=facing(LIGHTER_UP,v(0,-1,0),v(.22,.95,-.10),v(-.80,.30,-.10)),target=tip.sub(LIGHTER_TIP.clone().multiply(left.hand.scale).applyQuaternion(fist));
    moveArm(left,armPose(left),contactArm(left,target,fist,smokingPole(left.side),chest),gesture.lighter);
  }
  holdLighter(left,gesture.lighter,gesture.strike??0);
}
