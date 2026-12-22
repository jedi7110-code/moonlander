import * as T from 'three';
import {ease} from './curtis-incident.js';
import {CLAW,turnTo} from './creature-motion.js';

const v=(...args)=>new T.Vector3(...args);
const mix=T.MathUtils.lerp;
export const FEED_END=11.9;
export const BITES=[5.38,6.68,8.03,9.34];
const lengths=[.45,.47,.5,.69];

export function feedingFrame(t){
  const reach=ease(1.06,2.32,t),lift=ease(2.52,4.74,t);
  const tilt=ease(2.97,5.14,t),release=ease(9.97,11.8,t);
  let bite=0,swallowed=0;
  for(const [i,at] of BITES.entries()){
    bite+=ease(at-.17,at,t)-ease(at+.05,at+.47,t);
    swallowed+=lengths[i]*ease(at-.2,at+.68,t);
  }
  return {lift,tilt,bite,swallowed,stoop:reach-lift,high:lift-release,
    grip:ease(1.34,2.41,t)*(1-ease(9.25,10.47,t)),
    open:ease(4,5.14,t)*(1-ease(9.71,10.52,t)),
    angle:mix(Math.PI,.82,tilt)-.27*ease(5.4,9.88,t)+.08*bite};
}

// A single plane at the lips hides only what has passed through them. Just
// outside, the body is drawn in towards the width of the open jaws.
function maskMilo(milo){
  const plane=new T.Plane(),materials=new Map(),originals=[];
  const uniforms={gulletLips:{value:v()},gulletAxis:{value:v()},gulletSize:{value:.2}};
  function clipped(mat){
    if(!materials.has(mat)){
      const copy=mat.clone();
      copy.onBeforeCompile=function(shader,...rest){
        mat.onBeforeCompile.call(this,shader,...rest);Object.assign(shader.uniforms,uniforms);
        shader.vertexShader='uniform vec3 gulletLips,gulletAxis;uniform float gulletSize;\n'+shader.vertexShader
          .replace('#include <project_vertex>',`#include <project_vertex>
          {
            vec3 lips=(viewMatrix*vec4(gulletLips,1.)).xyz,out_=normalize((viewMatrix*vec4(gulletAxis,0.)).xyz);
            vec3 from=mvPosition.xyz-lips;float along=dot(from,out_);
            vec3 across=from-out_*along;float r=length(across),limit=mix(gulletSize,1.4,smoothstep(.02,.52,along));
            // Nothing thinner than the opening is touched.
            float keep=limit*.62,room=limit-keep;
            if(r>keep)across*=(keep+room*(1.-exp(-(r-keep)/room)))/r;
            mvPosition.xyz=lips+out_*along+across;gl_Position=projectionMatrix*mvPosition;
          }`);
      };
      copy.customProgramCacheKey=()=>mat.customProgramCacheKey()+'-gullet';
      copy.clippingPlanes=[plane];copy.clipShadows=true;
      materials.set(mat,copy);
    }
    return materials.get(mat);
  }
  milo.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    originals.push([mesh,mesh.material]);
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(clipped):clipped(mesh.material);
  });
  return {set(lips,axis,size){
    plane.setFromNormalAndCoplanarPoint(axis,lips);
    uniforms.gulletLips.value.copy(lips);uniforms.gulletAxis.value.copy(axis);uniforms.gulletSize.value=size;
  },restore(){
    for(const [mesh,material] of originals)mesh.material=material;
    for(const material of materials.values())material.dispose();
  }};
}

/* Runs between the creature's trunk and its arms: Milo is hung from the real
   mouth, then the hands are sent to where his body has ended up. */
export function feedingRig(milo){
  let mask;
  return (actor,p,fight,lane)=>{
    const {age,side,feeding:pose}=fight,{open,lift,angle,grip,swallowed}=pose;
    const world=at=>actor.creature.group.localToWorld(at),mouth=actor.mouth();
    const lips=world(mouth.at.clone());lips.z=mix(lips.z,lane,.5);
    const axis=v(-side*Math.cos(angle),-Math.sin(angle),0);
    if(open)axis.lerp(v(-side*mouth.out.z,mouth.out.y,0),open).normalize();
    const origin=milo.userData.head.getWorldPosition(v()),skull=origin.clone();
    if(lift>0){
      // The head leads. The boots trail on the deck until the torso has
      // risen far enough to pivot off the heels.
      const entry=.30-swallowed;
      skull.x=mix(origin.x,lips.x+axis.x*entry,lift)-side*.38*Math.sin(Math.PI*lift);
      skull.y=Math.max(mix(origin.y,lips.y+axis.y*entry,lift),
        fight.y+.18+1.70*Math.sin(angle)*(1-ease(4.50,5.10,age)));
      skull.z=mix(origin.z,lips.z,lift);
      const turn=Math.atan2(-axis.y,-side*axis.x);
      const rotation=new T.Quaternion().setFromAxisAngle(v(0,0,1),side*(turn-Math.PI));
      milo.position.sub(origin).applyQuaternion(rotation).add(skull);
      milo.quaternion.premultiply(rotation);
      milo.updateMatrixWorld(true);
    }
    if(age>=4.2&&age<10.08){
      mask??=maskMilo(milo);
      mask.set(lips,axis,mix(1.4,.215,ease(4.2,5.2,age)));
    }else if(mask){mask.restore();mask=null;}
    if(age>=10.08)milo.visible=false;
    if(!grip)return;
    // Regrip farther down the body with each swallow. Support from
    // opposite sides, keeping the wrists just outside the rib cage.
    const reach=Math.max(swallowed+.01,Math.min(1.62,.54+swallowed*.86));
    const hold=skull.clone().addScaledVector(axis,reach);
    hold.y=Math.max(fight.y+.10,hold.y);
    const at=actor.creature.group.worldToLocal(hold),half=mix(.25,.15,ease(.7,1.58,swallowed));
    const slope=Math.atan2(-axis.y,-side*axis.x)*ease(0,.5,lift);
    for(const [limb,q] of [['RF',-1],['LF',1]]){
      // Palms turned in, fingers hooked round the ribs from outside.
      const size=limb==='RF'?1:.78,turn=turnTo(.25+.35*slope,0,q*-1.35);
      const palm=v(0,-.075,.150).multiplyScalar(size).applyQuaternion(turn);
      actor.free(p.hands[limb],grip,v(at.x+q*half,at.y+.02,at.z).sub(palm),turn,CLAW,.16);
      p.hands[limb].pole.x+=q*.5*grip;p.hands[limb].pole.y-=.2*grip;
    }
  };
}
