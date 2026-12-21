import * as T from 'three';
import {CREATURE,ease} from './curtis-incident.js';
import {poseArm} from './incident-extinguisher.js';
import {ball,box} from './materials.js';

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

// All three decks have the same 2.875 m ceiling plate. Leave space
// below it for the foreground beam, hair and the tilt of the camera.
const crownLimit=(2.875-.245)/CREATURE.height;
function duckUnderCeiling({userData:{head,body}}){
  // Enclose the crown in a sphere centred over the ears. Measure in the
  // unscaled carrier frame after bending the spine, before solving knees.
  const center=head.localToWorld(v(0,2.42,head.userData.faceForward/head.scale.z-.12));
  const crown=center.y+2.48*head.scale.y;
  body.position.y-=Math.max(0,crown-crownLimit);
}

export function liftPose(gait,{stoop,high,bite}){
  gait.constrainPelvis=duckUnderCeiling;
  gait.hip+=.45*stoop-.29*high;
  gait.bob+=-.18*stoop-.058*high-.046*bite;
  gait.headPitch+=.26*stoop+.08*high+.18*bite;
  gait.lean*=1-high;gait.headYaw*=1-high;
  gait.forward+=.12*stoop-.064*high+.084*bite;
}

// Fit an opening over the existing dental plates. Both halves follow the
// skull while the lower jaw drops to clear the shoulders, then closes.
function jaws(scene){
  const root=new T.Group();root.name='Curtis / distending jaw';scene.add(root);
  const hide=new T.MeshStandardMaterial({color:0x383c2d,roughness:.85,side:T.DoubleSide});
  const gum=new T.MeshStandardMaterial({color:0x372425,roughness:.92,side:T.DoubleSide});
  const inner=new T.MeshStandardMaterial({color:0x100e0c,roughness:.98});
  const enamel=new T.MeshStandardMaterial({color:0x96917a,roughness:.67});
  ball(root,inner,0,-.069,-.042,.30,.201,.092);
  // Arched upper palate and a deeper, narrow chin. Sweep each cheek
  // back to the skull so the hinge remains embedded as the jaw opens.
  const profile=[
    [.18,.11,.16,-.246],[.288,.157,.28,-.103],[.342,.171,.329,.012],
    [.324,.147,.299,.083],[.293,.124,.266,.088],[.274,.11,.234,-.008]
  ];
  const count=48,vertices=[],faces=[];
  for(const [row,[width,top,bottom,z]] of profile.entries()){
    for(let i=0;i<count;i++){
      const theta=i*Math.PI*2/count,dx=Math.cos(theta),dy=Math.sin(theta);
      const y=Math.sign(dy)*Math.pow(Math.abs(dy),.69)*(dy>0?top:bottom);
      const x=dx*width*(1+.16*dy);
      vertices.push(x,y,z-.121*dx*dx+.01*Math.sin(theta*11));
      if(row===0)continue;
      const a=(row-1)*count+i,b=(row-1)*count+(i+1)%count;
      faces.push(a,b,a+count,b,b+count,a+count);
    }
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  shape.setIndex(faces);shape.computeVertexNormals();
  shape.addGroup(0,count*18,0);shape.addGroup(count*18,count*12,1);
  root.add(new T.Mesh(shape,[hide,gum]));
  for(const side of [-1,1])for(let i=-4;i<=4;i++){
    const x=i*(side>0?.064:.054),h=.049+.014*Math.cos(i*2.8);
    const tooth=box(root,enamel,x,side>0?.113-.79*x*x:-.232+1.67*x*x,
      .077-1.31*x*x,.049,h,.047,.011);
    tooth.rotation.set(-side*.26,x*2.2,-side*x*1.82);
  }
  root.visible=false;
  return root;
}

// A single plane at the mouth hides only what has passed through the lips.
// Preserve the original skeleton, accessories and full body scale.
function maskMilo(milo){
  const plane=new T.Plane(),materials=new Map(),originals=[];
  function clipped(mat){
    if(!materials.has(mat)){
      const copy=mat.clone();copy.onBeforeCompile=mat.onBeforeCompile;
      copy.customProgramCacheKey=()=>mat.customProgramCacheKey();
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
  return {plane,restore(){
    for(const [mesh,material] of originals)mesh.material=material;
    for(const material of materials.values())material.dispose();
  }};
}

export function feedingRig(scene,milo){
  const mouth=jaws(scene);
  let mask;
  return (actor,p,pose,lane)=>{
    const {age,side}=p;
    const {open,bite,lift,angle,grip,swallowed}=pose;
    const {head,body,arms}=actor.userData;
    const scale=v(CREATURE.width,CREATURE.height,CREATURE.depth);
    // The mutation rig solves in unscaled local space before the carrier
    // is rotated toward the fallen crew member.
    const anchor=head.localToWorld(v(-.11,-.34-.92*open,3.05)).multiply(scale);
    const lips=v(p.curtisX-side*anchor.z,p.y+anchor.y,lane+side*anchor.x);
    const axis=v(-side*Math.cos(angle),-Math.sin(angle),0);
    mouth.visible=open>0;
    if(open){
      mouth.position.copy(lips);
      mouth.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
        v(0,0,side),v(-side*Math.sin(angle),Math.cos(angle),0),axis));
      const narrow=ease(1.04,1.78,swallowed);
      mouth.scale.set(.54+open*(.46-.24*narrow),.17+open*(.85-.21*bite-.23*narrow),.82+.18*open);
      lips.addScaledVector(axis,.064);
    }
    const origin=milo.userData.head.getWorldPosition(v());
    const skull=origin.clone();
    if(lift>0){
      // The head leads. The boots trail on the deck until the torso has
      // risen far enough to pivot off the heels.
      const entry=.30-swallowed;
      skull.x=mix(origin.x,lips.x+axis.x*entry,lift)-side*.38*Math.sin(Math.PI*lift);
      skull.y=Math.max(mix(origin.y,lips.y+axis.y*entry,lift),
        p.y+.18+1.70*Math.sin(angle)*(1-ease(4.50,5.10,age)));
      skull.z=mix(origin.z,lips.z,lift);
      const rotation=new T.Quaternion().setFromAxisAngle(v(0,0,1),side*(angle-Math.PI));
      milo.position.sub(origin).applyQuaternion(rotation).add(skull);
      milo.quaternion.premultiply(rotation);
      milo.updateMatrixWorld(true);
    }
    if(age>=4.6&&age<10.08){
      mask??=maskMilo(milo);
      mask.plane.setFromNormalAndCoplanarPoint(axis,lips);
    }else if(mask){mask.restore();mask=null;}
    if(age>=10.08)milo.visible=false;
    if(!grip)return;
    // Regrip farther down the body with each swallow. Support from
    // opposite sides, keeping the wrists just outside the rib cage.
    const reach=Math.max(swallowed+.01,Math.min(1.62,.54+swallowed*.86));
    const hold=skull.clone().addScaledVector(axis,reach);
    hold.y=Math.max(p.y+.206,hold.y);
    for(const arm of arms){
      const s=arm.side;
      const wrist=v(((hold.z-lane)*side+s*(.40-.085*ease(.7,1.58,swallowed)))/scale.x,
        (hold.y-p.y)/scale.y,(p.curtisX-hold.x)*side/scale.z);
      const palm=new T.Quaternion().setFromEuler(new T.Euler(-1.42,-s*1.14,0,'YXZ'));
      poseArm(arm,wrist.sub(body.position),v(s*1.3,-.48,.31),palm,grip,.72);
    }
  };
}
