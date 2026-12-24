// The body as the cabin rigs it, and the poses the clothes are draped in, for
// drape.py: the skin at rest, its weights, and every bone's matrix frame by frame.
//   node studies/clothes/export-body.mjs out.json
import fs from 'node:fs';
import {Vector3,Quaternion,Euler,MathUtils} from 'three';
import {character} from '../../tests/support/arm-motions.js';
import {animateMilo} from '../../src/obs/characters.js';
import {ARM_HANG} from '../../src/obs/figure-size.js';
import {useCrewBoots} from '../../src/obs/crew-boots.js';

const shoes=fs.readFileSync(new URL('../../public/assets/obs/crew/boots.bin',import.meta.url));
useCrewBoots(shoes.buffer.slice(shoes.byteOffset,shoes.byteOffset+shoes.byteLength));

const out=process.argv[2],root=character(),{body,arms,legs,head,bodySkin:skin}=root.userData;
const {position,skinIndex,skinWeight,armRegion}=skin.geometry.attributes;
const stand=()=>{animateMilo(root,{moving:false,climbing:false,facing:1,time:0,dt:0});root.rotation.y=0;root.position.set(0,0,0);root.userData.updateWristTwists?.();};
const FRAMES=40,ease=t=>MathUtils.smoothstep(t,0,1),deg=Math.PI/180;
const poses={
  forward:u=>{for(const {arm,elbow,side}of arms){arm.rotation.set(-88*deg*u,0,side*ARM_HANG*(1-u));elbow.rotation.x=-12*deg;}},
  aside:u=>{for(const {arm,elbow,side}of arms){arm.rotation.set(-6*deg*u,0,side*(ARM_HANG+(84*deg-ARM_HANG)*u));elbow.rotation.x=-10*deg;}},
  // from straight ahead round to the side
  over:u=>{for(const {arm,elbow,side}of arms){arm.quaternion.setFromEuler(new Euler(-88*deg,0,0)).slerp(new Quaternion().setFromEuler(new Euler(-6*deg,0,side*84*deg)),u);elbow.rotation.x=-(12-2*u)*deg;}},
  sit:u=>{for(const {leg,knee,side}of legs){leg.rotation.set(-90*deg*u,0,side*6*deg*u);knee.rotation.x=92*deg*u;}},
};
const matrices=()=>{root.updateMatrixWorld(true);skin.skeleton.update();return Array.from(skin.skeleton.boneMatrices.slice(0,skin.skeleton.bones.length*16),v=>+v.toFixed(6));};
const data={bones:skin.skeleton.bones.map(b=>b.name),positions:[...position.array].map(v=>+v.toFixed(6)),index:[...skin.geometry.index.array],
  skinIndex:[...skinIndex.array],skinWeight:[...skinWeight.array].map(v=>+v.toFixed(5)),armRegion:[...armRegion.array].map(v=>+v.toFixed(4)),poses:{}};
stand();data.rest=matrices();
for(const [name,pose]of Object.entries(poses)){
  data.poses[name]=[];
  for(let i=1;i<=FRAMES;i++){stand();pose(ease(i/FRAMES));data.poses[name].push(matrices());}
}
// The neck belongs to the scanned head: the collar has to lie round it.
stand();root.updateMatrixWorld(true);
const face=head.getObjectByName('Milo scanned head'),p=face.geometry.attributes.position,v=new Vector3(),scan=[];
for(let i=0;i<p.count;i++)scan.push(...v.fromBufferAttribute(p,i).applyMatrix4(face.matrixWorld).toArray().map(n=>+n.toFixed(5)));
data.head={positions:scan,index:face.geometry.index?[...face.geometry.index.array]:null};
data.boots=[];
for(const {boot}of legs)boot.traverse(o=>{if(!o.isMesh||!/Laced work boot/.test(o.name))return;const q=o.geometry.attributes.position,list=[];for(let i=0;i<q.count;i++)list.push(...v.fromBufferAttribute(q,i).applyMatrix4(o.matrixWorld).toArray().map(n=>+n.toFixed(5)));data.boots.push({positions:list,index:o.geometry.index?[...o.geometry.index.array]:null});});
fs.writeFileSync(out,JSON.stringify(data));
console.log('vertices',position.count,'bones',data.bones.length,'poses',Object.keys(data.poses).join(),'body at',body.position.toArray(),'idle arm',arms.map(a=>a.arm.rotation.toArray().slice(0,3).map(x=>(x/deg).toFixed(1)).join()).join(' | '));
process.exit(0);
