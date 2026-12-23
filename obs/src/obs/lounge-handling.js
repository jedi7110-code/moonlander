import {SHOULDER} from './figure-size.js';
import {Vector3,Quaternion,Euler,MathUtils} from 'three';
import {solveHingeArm,contactArm,gripArm,moveArm} from './arm-ik.js';
import {applyDeskHands,applyMusicRhythm,applyMusicGuard,closeMusicFist} from './leisure.js';
import {applyLoungeSpine} from './milo-spine.js';
import {setMealHandFit,setTeaserHandFit} from './cup-hand-fit.js';
import {teaserHandCenter,applyTeaserGrip,applyTeaserGaze} from './cat-teaser-pose.js';
import {tabletGripContact,applyTabletFingers,TABLET_POLE} from './tablet-pose.js';

export const LOUNGE_STOW_SECONDS=4;
export const LOUNGE_PROP_KEYS={tablet:'tablet',music:'phones',cat:'toy'};
const smooth=(t,a,b)=>MathUtils.smoothstep(t,a,b);

export function loungeHandlingPhase(time,mode,stow=null){
  const lift=smooth(time,1.15,3.1),reach=smooth(time,0,1.05)*(mode==='music'?1-smooth(time,3.15,4.25):1),grip=mode==='music'?smooth(time,.5,.95):smooth(time,.75,1.15);
  if(!stow)return{lift,reach,grip};
  const age=stow.age,graspTime=mode==='music'?.95:.6,returning=smooth(age,graspTime+.05,2.75);
  return{lift:lift*(1-returning),reach:MathUtils.lerp(reach,1,smooth(age,0,graspTime))*(1-smooth(age,2.85,LOUNGE_STOW_SECONDS)),grip:grip*(1-smooth(age,2.75,3.05))};
}

export function loungePropHome(prop){
  if(!prop.userData.loungeHome){
    prop.updateWorldMatrix(true,false);
    prop.userData.loungeHome={position:prop.getWorldPosition(new Vector3()),quaternion:prop.getWorldQuaternion(new Quaternion())};
  }
  return prop.userData.loungeHome;
}

export function applyLoungeHandling(root,mode,time,{docks,stow=null,entering=false}={}){
  const key=LOUNGE_PROP_KEYS[mode];if(!key||!docks)return;
  const {body,chest,head,arms,leisure}=root.userData,prop=leisure[key];
  const home=loungePropHome(docks[key]),phase=loungeHandlingPhase(entering?0:time,mode,stow);
  const listening=mode==='music'?phase.lift*(1-phase.reach):0,musicTime=time+(stow?.age??0);
  // Use the fitted fingers on both earcups, fading back to the resting mesh.
  if(mode==='music')setMealHandFit(root,phase.reach+listening);
  if(mode==='cat')setTeaserHandFit(root,phase.reach);
  const usePosition=prop.position.clone(),useRotation=prop.quaternion.clone();
  const tabletGrips=mode==='tablet'?arms.map(r=>useRotation.clone().invert().multiply(r.arm.quaternion).multiply(r.elbow.quaternion).multiply(r.hand.quaternion)):null;
  // Capture the seated hands before leaning. Their paths stay above the table;
  // blending separate joint rotations can otherwise swing through the torso.
  body.position.x=0;body.position.z=0;
  for(const rig of arms)rig.arm.position.set(rig.side*SHOULDER.x,SHOULDER.y,0);
  applyDeskHands(root);
  if(mode==='music')applyMusicGuard(root,musicTime,phase.lift);
  root.updateWorldMatrix(true,true);
  const resting=arms.map(r=>({wrist:r.hand.getWorldPosition(new Vector3()),elbow:r.elbow.getWorldPosition(new Vector3()),hand:r.hand.quaternion.clone()}));
  const dockWeight=phase.reach*(1-phase.lift),reading=mode==='tablet'?phase.lift:0;
  // Lean from the cushion to the real table location, including side items.
  root.updateWorldMatrix(true,true);
  const localHome=root.worldToLocal(home.position.clone());
  body.position.x=MathUtils.clamp(localHome.x*.6,-.24,.24)*dockWeight;body.position.z=(mode==='cat'?.28:mode==='music'?.23:.18)*dockWeight;
  if(mode==='cat')head.rotation.y=-.4*phase.reach;
  applyLoungeSpine(root,(mode==='cat'?.35:.12)*dockWeight+.015*reading,(mode==='cat'?1.05:.85)*dockWeight+.20*reading,MathUtils.lerp(mode==='tablet'?.14:0,.40,dockWeight));
  if(mode==='music')applyMusicRhythm(root,musicTime,listening);
  body.updateWorldMatrix(true,true);
  const dockPosition=body.worldToLocal(home.position.clone()),dockRotation=body.getWorldQuaternion(new Quaternion()).invert().multiply(home.quaternion);
  if(mode==='music'){
    usePosition.copy(head.position).add(new Vector3(0,.088,.002+(head.userData.faceForward??0)).applyQuaternion(head.quaternion));
    useRotation.copy(head.quaternion);
  }
  prop.position.lerpVectors(dockPosition,usePosition,phase.lift);
  prop.position.y+=Math.sin(Math.PI*phase.lift)*(mode==='music'?.30:.13);
  prop.quaternion.slerpQuaternions(dockRotation,useRotation,phase.lift);
  // Out at the side of the table the stick turns with the arm that reaches for it.
  if(mode==='cat')prop.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-.2*Math.sin(Math.PI*phase.lift)));
  prop.visible=!entering;
  arms.forEach((rig,i)=>{
    const active=mode!=='cat'||i===0,reach=active?phase.reach:0,grip=active?phase.grip*reach:0;
    const rest=resting[i],restWrist=body.worldToLocal(rest.wrist),restElbow=body.worldToLocal(rest.elbow);
    const gripRotation=mode==='tablet'?tabletGrips[i]:mode==='cat'?new Quaternion().setFromEuler(new Euler(-Math.PI/2-.8*phase.lift,0,0)):
      new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-phase.lift).multiply(new Quaternion().setFromEuler(new Euler(0,rig.side*Math.PI/2,Math.PI)));
    const rotation=prop.quaternion.clone().multiply(gripRotation);
    const contact=mode==='tablet'?tabletGripContact(rig.side):mode==='cat'?new Vector3(.0425,.012,0):new Vector3(rig.side*.159,-.012,0);
    const point=contact.applyQuaternion(prop.quaternion).add(prop.position),target=point.clone(),held=mode==='cat'?teaserHandCenter(rig,phase.lift):new Vector3(0,-.078,-.015);
    if(mode!=='tablet')target.sub(held.clone().multiply(rig.hand.scale).applyQuaternion(rotation));
    // Aim the elbow behind the hand along the forearm. The approved rearward
    // hinge and its real segment lengths determine the bend, not a wrist fold.
    const alignedElbow=target.clone().add(new Vector3(0,rig.hand.position.length(),0).applyQuaternion(rotation));
    // At head height an inward pole crosses the arms. Keep the headphone
    // elbows forward and outside, then restore the seated pole on release.
    const pole=mode==='music'?new Vector3(rig.side*.38,-.65,.9):mode==='tablet'?TABLET_POLE(rig.side):alignedElbow.sub(rig.arm.position);
    // The hand on the lap stays there while he leans; its wrist keeps its bend.
    const {upper,lower}=solveHingeArm(rig,restWrist,restElbow.sub(rig.arm.position));
    // The teaser's stick may turn in the fist as far as the wrist needs.
    const at=mode==='cat'?gripArm(rig,{point,axis:new Vector3(1,0,0).applyQuaternion(prop.quaternion),held,rotation},pole,chest):contactArm(rig,target,rotation,pole,chest);
    moveArm(rig,{upper,lower,hand:rest.hand},at,reach,reach>0&&reach<1?new Vector3(0,Math.sin(Math.PI*reach)*.08,0):null);
    if(mode==='tablet'){applyTabletFingers(rig,grip);return;}
    const music=mode==='music';
    for(const finger of rig.fingers){
      finger.rotation.set(MathUtils.lerp(-.08,music?.10:.45,grip),0,0);
      finger.userData.links[0].rotation.set((music?.20:.65)*grip,0,0);
      finger.userData.links[1].rotation.set((music?.10:.3)*grip,0,0);
    }
    rig.thumb.position.set(-rig.side*MathUtils.lerp(.029,.050+.008*phase.lift,music?grip:0),-.051,.025);
    rig.thumb.rotation.set(.25*grip,0,rig.side*.3*grip);rig.thumb.userData.ip.rotation.set(0,0,0);
    if(music)closeMusicFist(rig,listening);
    if(mode==='cat'&&active)applyTeaserGrip(rig,grip,phase.lift);
  });
  if(mode==='cat')applyTeaserGaze(root,prop,phase);
  return phase;
}
