import * as THREE from 'three';
import {contactArm,moveArm} from './arm-ik.js';
import {cloneMiloSkinGeometry} from './milo-elbow.js';
// Open around the 39 mm guarded terminal. The hands hold its sides with the fingers
// turned a little outward and down, about the pads: with fingers straight along the
// edges a wrist has to tip far sideways to follow. Curl and thumb are fitted to the
// real surface of the pad, so that all four fingers and the thumb touch it.
export const TABLET_GRIP={x:.178,y:.006,z:-.115,turn:.45,tilt:-.2,out:.0206,rise:.0012,
  // from the finger nearest the reader's side of the grip outward
  fingers:[.831,.657,.473,.280],middle:.428,tip:.412,thumb:{x:.028,z:-.007,rotation:[.115,.034,-.162],ip:.098}};
const gripTurn=side=>new THREE.Quaternion().setFromEuler(new THREE.Euler(TABLET_GRIP.tilt,side*TABLET_GRIP.turn,0,'YXZ'));
export function tabletGripContact(side){
  const g=TABLET_GRIP,pads=new THREE.Vector3(side*.165,g.y,-.02);
  return new THREE.Vector3(side*g.x,g.y,g.z).sub(pads).applyQuaternion(gripTurn(side)).add(pads).add(new THREE.Vector3(side*g.out,g.rise,0));
}
// The hand closes from flat on the lap to its hold on the pad.
export function applyTabletFingers(rig,grip=1){
  const {side,fingers,thumb}=rig,{lerp}=THREE.MathUtils,g=TABLET_GRIP;
  fingers.forEach((finger,i)=>{
    finger.rotation.set(lerp(-.08,g.fingers[side<0?i:3-i],grip),0,0);
    finger.userData.links[0].rotation.set(g.middle*grip,0,0);finger.userData.links[1].rotation.set(g.tip*grip,0,0);
  });
  const [x,y,z]=g.thumb.rotation;
  thumb.position.set(-side*lerp(.029,g.thumb.x,grip),-.051,lerp(.025,g.thumb.z,grip));
  thumb.rotation.set(x*grip,side*y*grip,side*z*grip);thumb.userData.ip.rotation.set(g.thumb.ip*grip,0,0);
}

export function createGripHandGeometry(skin,side=0,digitLabels=null){
    const geometry=cloneMiloSkinGeometry(skin);
    const {position,armRegion,skinIndex,skinWeight}=geometry.attributes;
    const bones=skin.skeleton.bones.map(b=>b.name.replace('Milo skin ','')),smooth=THREE.MathUtils.smoothstep;
    const from=[.160,.185,.212,.234,.256],to=[.172,.186,.200,.214,.228];
    for(let i=0;i<position.count;i++){
      if(armRegion.getX(i)<.95||position.getY(i)>.934||(side&&position.getX(i)*side<0))continue;
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i),handSide=Math.sign(x),prefix=handSide<0?'L':'R';
      let j=0;while(j<from.length-2&&Math.abs(x)>from[j+1])j++;
      const closed=THREE.MathUtils.lerp(to[j],to[j+1],(Math.abs(x)-from[j])/(from[j+1]-from[j]));
      const nx=THREE.MathUtils.lerp(Math.abs(x),closed,1-smooth(y,.880,.934)),ny=.934+(y-.934)*.80;
      position.setXYZ(i,handSide*nx,ny,z);
      if(ny>.910)continue;
      const label=digitLabels?.get(i);
      const thumb=label===4?1:label!==undefined?0:(1-smooth(Math.abs(x),.173,.183))*(1-smooth(z,-.020,-.006));
      const rank=THREE.MathUtils.clamp(Math.round((nx-.186)/.014),0,3),finger=label!==undefined&&label<4?label:handSide<0?3-rank:rank;
      const base=.934-.078+Math.abs(finger-1.5)*.009,curl=1-smooth(ny,base+.004,base+.024);
      const middle=1-smooth(ny,base-.038,base-.018),tip=1-smooth(ny,base-.062,base-.042);
      const distalThumb=label===4?1-smooth(ny,.845,.873):0;
      const weights=[
        [prefix+'_hand',(1-thumb)*(1-curl)],[prefix+'_thumb',thumb*(1-distalThumb)],
        ...(label===4?[[prefix+'_thumbIP',thumb*distalThumb]]:[]),
        [`${prefix}_finger${finger}_0`,(1-thumb)*curl*(1-middle)],
        [`${prefix}_finger${finger}_1`,(1-thumb)*curl*middle*(1-tip)],
        [`${prefix}_finger${finger}_2`,(1-thumb)*curl*middle*tip],
      ].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=weights.reduce((n,w)=>n+w[1],0);
      for(let k=0;k<4;k++){skinIndex.array[i*4+k]=bones.indexOf(weights[k][0]);skinWeight.array[i*4+k]=weights[k][1]/sum;}
    }
    geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
    return geometry;
}

// Close the imported finger fan for this grip only. Other actions retain their
// original skin; the source fingers are wider/longer than the finger controllers.
export function setTabletHandFit(root,enabled){
  const skin=root.userData.bodySkin;if(!skin)return;
  let fit=root.userData.tabletHandFit;
  if(enabled&&!fit){
    const original=skin.geometry,geometry=createGripHandGeometry(skin);
    fit=root.userData.tabletHandFit={original,geometry};
  }
  if(fit)skin.geometry=enabled?fit.geometry:fit.original;
}

// How the hand lies on the tablet, in the tablet's own space: the approved contact of the pads. It
// belongs to hand and tablet alone, and stays when the arms or the reading posture change.
const TABLET_HAND=side=>new THREE.Quaternion(.0881197,side*.7966877,side*-.5114611,.3097276);

// Elbows beside the ribs, a little ahead of them.
export const TABLET_POLE=side=>new THREE.Vector3(side*.45,-1,.1);
export function applyTabletHands(root){
  const {tablet}=root.userData.leisure;
  for(const rig of root.userData.arms){
    const {side}=rig,target=tabletGripContact(side).applyQuaternion(tablet.quaternion).add(tablet.position);
    const at=contactArm(rig,target,tablet.quaternion.clone().multiply(TABLET_HAND(side)),TABLET_POLE(side),root.userData.chest);
    moveArm(rig,at,at,1);
    applyTabletFingers(rig);
  }
}
