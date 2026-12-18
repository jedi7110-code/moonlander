import * as THREE from 'three';
import {materials} from '../../../obs/src/obs/materials.js';
import {loadMiloHead} from '../../../obs/src/obs/head.js';
import {createMiloSteps,animateMilo} from '../../../obs/src/obs/characters.js';
import {runPreparationSteps} from '../../../obs/src/obs/background-preparation.js';
import {applyLoungeSpine,updateMiloSpine} from '../../../obs/src/obs/milo-spine.js';
import {updateMiloNeck} from '../../../obs/src/obs/milo-neck.js';
import {hingeAngles} from '../../../obs/src/obs/gym.js';

export async function createPursuitActor(){
  const [m,head]=await Promise.all([materials(),loadMiloHead()]);
  const root=await runPreparationSteps(createMiloSteps(m,head));root.name='Milo fleeing Curtis';
  root.traverse(o=>{if(o.isMesh)o.castShadow=true;if(o.isSkinnedMesh)o.frustumCulled=false;});
  return {root,update(sample){
    // Resolve the pose around the origin before applying the travel transform.
    root.position.set(0,0,0);root.rotation.set(0,0,0);
    animateMilo(root,{moving:false,climbing:false,facing:1,time:sample.time,dt:0});
    const {body,arms,legs}=root.userData,weight=THREE.MathUtils.smoothstep(sample.miloSpeed,0,.8);
    const cycle=sample.miloDistance/.92,angle=cycle*Math.PI*2;
    body.position.y=weight*(-.08+.025*Math.cos(angle*2));
    applyLoungeSpine(root,.16*weight,0,-.04*weight);
    for(const {leg,knee,boot,side} of legs){
      const p=((cycle+(side<0?.5:0))%1+1)%1,stance=p<.5;
      const swing=(p-.5)*2,ease=swing*swing*(3-2*swing);
      const z=weight*(stance?.23-.92*p:-.23+.46*ease);
      const lift=stance?0:.17*Math.sin(Math.PI*swing)**2;
      const y=.113+weight*lift-body.position.y-leg.position.y;
      const angles=hingeAngles(y,z,.435,Math.hypot(.425,.013));
      leg.rotation.set(angles.upper,0,0);knee.rotation.set(angles.lower+Math.atan2(.013,.425),0,0);
      boot.rotation.set(-leg.rotation.x-knee.rotation.x,0,0);
    }
    for(const {arm,elbow,side} of arms){
      const swing=Math.cos(angle+(side<0?Math.PI:0));
      arm.rotation.x=THREE.MathUtils.lerp(-.05,.65*swing-.15,weight);
      elbow.rotation.x=THREE.MathUtils.lerp(-.08,-1.08-.15*swing,weight);
    }
    updateMiloSpine(root);root.userData.updateWristTwists?.();updateMiloNeck(root,{attached:true});
    root.position.fromArray(sample.miloPosition);root.rotation.y=sample.miloYaw;
    root.updateMatrixWorld(true);root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});
  }};
}
