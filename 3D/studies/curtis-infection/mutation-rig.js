import {SHOULDER} from '../../../obs/src/obs/figure-size.js';
import * as THREE from 'three';
import {createMonsterArm} from './monster-arm.js';
import {updateMiloNeck} from '../../../obs/src/obs/milo-neck.js';
import {prepareFloorPose} from './floor-pose.js';
import {createFullBodyInfection} from './full-body.js';
import {createInjuryBandage} from './injury-bandage.js';

const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
// Add a local surface treatment after Curtis's existing skin and clothing shader.
// The bind-space mask excludes the torso, face, right arm and shirt sleeve.
function infectionMaterial(skin,uniform){
  const mat=skin.material,original=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader,...args){
    original.call(this,shader,...args);shader.uniforms.infection=uniform;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float infection;');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float affected=smoothstep(.88,.98,armRegion)*(1.-smoothstep(-.12,-.06,position.x))*(1.-smoothstep(1.19,1.28,position.y));
      float ridges=pow(.5+.5*sin(position.y*92.+position.z*76.+sin(position.y*31.)*1.2),5.);
      transformed+=normal*affected*infection*(.007*ridges+.002*sin(position.y*43.+position.z*37.));
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float infection;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      float affected=smoothstep(.88,.98,vArmRegion)*(1.-smoothstep(-.12,-.06,vBodyPosition.x))*(1.-smoothstep(1.19,1.28,vBodyPosition.y));
      float vein=1.-smoothstep(.02,.18,abs(sin(vBodyPosition.y*48.+vBodyPosition.z*77.+sin(vBodyPosition.y*25.+vBodyPosition.x*57.)*1.4)));
      float mottling=.5+.5*sin(vBodyPosition.y*37.)*sin(vBodyPosition.z*90.+vBodyPosition.x*61.);
      vec3 altered=mix(vec3(.055,.068,.043),vec3(.012,.021,.016),vein*.8+mottling*.16);
      diffuseColor.rgb=mix(diffuseColor.rgb,altered,affected*infection*.85);
      roughnessFactor=mix(roughnessFactor,.52,affected*infection);
    `);
  };
  mat.customProgramCacheKey=()=> 'curtis-infection-study-v1';mat.needsUpdate=true;
}

function leanWithArmWeight(character,angle,forward=0,hipBend=0){
  // Curve the spine above the pelvis. The hips and leg drivers stay in their
  // rest positions, so leaning never lifts a boot or tilts the whole figure.
  const {spine,chest,head,arms}=character.userData;
  const origin=1,span=.56;
  function frame(y){
    const length=y-origin,arc=THREE.MathUtils.clamp(length,0,span),bend=Math.hypot(angle,forward),k=bend/span;
    const axis=bend>1e-8?new THREE.Vector3(forward,0,angle).normalize():new THREE.Vector3(0,0,1);
    const theta=k*arc,curve=new THREE.Quaternion().setFromAxisAngle(axis,theta);
    const hip=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),hipBend);
    const q=hip.clone().multiply(curve),up=new THREE.Vector3(0,1,0);
    const point=up.clone().multiplyScalar(k<1e-7?arc:Math.sin(theta)/k);
    if(k>=1e-7)point.addScaledVector(axis.clone().cross(up),(1-Math.cos(theta))/k);
    point.addScaledVector(up.clone().applyQuaternion(curve),length-arc).applyQuaternion(hip).add(new THREE.Vector3(0,origin,0));
    const translation=point.sub(new THREE.Vector3(0,y,0).applyQuaternion(q));
    return {q,translation};
  }
  spine.drivers.forEach((bone,i)=>{
    const {q,translation}=frame(spine.levels[i]);bone.quaternion.copy(q);bone.position.copy(translation);
  });
  const torso=frame(SHOULDER.y);chest.quaternion.copy(torso.q);chest.position.copy(torso.translation);
  for(const {arm:shoulder} of arms){
    const {q,translation}=frame(shoulder.position.y);
    shoulder.position.applyQuaternion(q).add(translation);shoulder.quaternion.premultiply(q);
  }
  const skull=frame(head.position.y);head.position.applyQuaternion(skull.q).add(skull.translation);head.quaternion.premultiply(skull.q);
}

// Both the study and the ship solve foot and knuckle contact in an unrotated
// local frame. The caller places the carrier only after sampling this pose.
export function createMutationRig(root){
  const uniform={value:0};
  const arm=root.userData.arms.find(a=>a.side===-1);
  // A strap would stretch with the wrist and obscure the deformation under study.
  if(root.userData.watch)root.userData.watch.group.visible=false;
  const rest=[];root.traverse(object=>rest.push([object,object.position.clone(),object.quaternion.clone(),object.scale.clone()]));
  const floorPose=prepareFloorPose(root,arm);
  const monster=createMonsterArm(root,arm);
  const bandage=createInjuryBandage(root,arm,monster.forearmSurfaces);
  const fullBody=createFullBodyInfection(root,arm);

  infectionMaterial(root.userData.bodySkin,uniform);
  function pose(phase,{reach=false,grounded=true,surface=true,joints=false,gait=null,adjust}={}){
    // Always restore the same rest pose: scrubbing backwards must undo every change.
    for(const [object,p,q,s] of rest){object.position.copy(p);object.quaternion.copy(q);object.scale.copy(s);}
    const extension=smooth(.18,.95,phase),claw=smooth(.48,1,phase);
    const ground=grounded?smooth(.2,.85,phase):0;
    uniform.value=surface?smooth(0,.8,phase):0;
    arm.arm.rotation.set(reach?-.95:-.25,0,reach?-.72:-.42);
    // Relocate the elbow itself: upper arm grows, and the hinge shifts out/back.
    // Hand offset below is relative to this NEW elbow, not the original pivot.
    arm.elbow.position.add(new THREE.Vector3(-.045*extension,-.13*extension,-.045*extension));
    arm.elbow.rotation.set(reach?-.5:-.85+extension*.2,extension*.12,-extension*.17);
    // Move the wrist through the existing weighted skin instead of stretching
    // its parent scale, which shears the palm at the mixed wrist/finger weights.
    arm.hand.position.y-=extension*.28;
    const handRest=rest.find(([obj])=>obj===arm.hand)[3];
    arm.hand.scale.copy(handRest).multiply(new THREE.Vector3(1+claw*.32,1+claw*.25,1+claw*.28));
    arm.hand.rotation.x=-claw*.30;arm.hand.rotation.z=claw*.13;
    arm.fingers.forEach((finger,i)=>{
      const length=claw*(1+[.1,.4,.25,0][i]);
      finger.rotation.x=-.08-claw*.12;finger.rotation.z=(i-1.5)*(.025+claw*.06);
      finger.userData.links.forEach((link,j)=>{
        link.position.y-=(j?.012:.018)*length;
        link.rotation.x=j?.03+claw*.65:.28+claw*.5;
      });
    });
    arm.thumb.scale.y=1+claw*.25;arm.thumb.rotation.z=-claw*.3;
    const spread=Math.max(0,phase-1);
    fullBody.prepare(spread);
    root.userData.head.rotation.set(.10+Math.min(phase,1)*.09-smooth(.38,1,spread)*1.02+(gait?.headPitch??0),gait?.headYaw??-.26,-.05);
    leanWithArmWeight(root,smooth(.22,1,phase)*(.32-ground*.19)+(gait?.lean??0),ground*.40+(gait?.forward??0),ground*.80+(gait?.hip??0));
    const contact=floorPose.apply(ground,spread,gait);
    adjust?.(root);
    monster.update(phase,joints);
    bandage.update(phase);
    fullBody.update(spread,surface,joints);
    root.userData.updateWristTwists?.();updateMiloNeck(root,{attached:true});root.updateMatrixWorld(true);
    return contact;
  }
  return {arm,pose};
}
