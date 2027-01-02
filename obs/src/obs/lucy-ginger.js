// Lucy as she lives on board: the body of studies/lucy-ginger, led by the first cat.
//
// The first cat stays in the scene unseen. Her routine, clips, clock and stair gait say where Lucy is and what she does;
// this lays the measured posture over her bones (lucy-fur-pose.js) and has the new body follow (lucy-ginger-motion.js).
// It hangs on her root, so that lamps, cameras and pointers that ask for the cat find it there.
import * as THREE from 'three';
import {undress,touchable,furLayers} from './lucy-fur.js';
import {createLucyPosture} from './lucy-fur-pose.js';
import {createGingerLucy,strandMap} from './lucy-ginger-body.js';
import {createDriver,createGingerMotion} from './lucy-ginger-motion.js';
import {createStride} from './lucy-ginger-stride.js';
import {sampleCatPath} from './cat-stair-gait.js';
import {LUCY} from './lucy.js';
import {openPack} from './lucy-pack.js';
import {onPhone} from './phone.js';

// More layers than this cannot be told apart even close to her face, and every one of them costs its share of the lamps.
export const SIZE=1.65,LAYERS=13;
export const LUCY_BODY_VERSION='20261227-25';
const address=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/lucy/lucy-body.bin?v=${LUCY_BODY_VERSION}`;
// How much of the ship's light her coat takes, so that white hair keeps its shading, what the floor
// throws back, and how far her colours are softened (studies/lucy-ginger/README.md).
export const LIGHT=.50,BOUNCE=[.110,.086,.068],TONE=[.80,.022];
const SETTLED=30;                                            // seconds after which nothing of an earlier pose is left

const picture=async(bytes,anisotropy)=>{
  const map=new THREE.Texture(await createImageBitmap(new Blob([bytes],{type:'image/webp'}),{colorSpaceConversion:'none',...(onPhone()?{resizeWidth:1024,resizeQuality:'high'}:{})})); // (2048 each)
  map.colorSpace=THREE.SRGBColorSpace;map.flipY=false;map.anisotropy=anisotropy;map.needsUpdate=true;return map;
};
export async function loadGinger({url=address,anisotropy=8}={}){
  const response=await fetch(url);if(!response.ok)throw Object.assign(new Error(`Lucy's body: ${response.status}`),{assetName:'lucy-body.bin',status:response.status});
  const asset=readGinger(await response.arrayBuffer());
  await Promise.all(asset.parts.map(async part=>{part.map=await picture(part.picture,anisotropy);delete part.picture;}));
  const strands=strandMap(anisotropy);asset.parts.forEach(part=>{part.strands=strands;});return asset;
}
export function readGinger(buffer){
  const {facts,names,take}=openPack(buffer),SIZES={skinIndex:4,skinWeight:4,position:3,normal:3,uv:2,uv1:2,comb:3,coat:3};
  const parts=['body','head'].map((name,i)=>{
    const g=new THREE.BufferGeometry(),index=n=>new THREE.BufferAttribute(take(`${name}.${n}`),1);
    for(const a in SIZES)g.setAttribute(a,new THREE.BufferAttribute(take(`${name}.${a}`),SIZES[a],a==='skinWeight'||a==='coat'));
    const near=index('index'),far=index('far');g.setIndex(near);g.computeBoundingSphere();
    return {geometry:g,facts:facts.parts[i],near,far,map:null,strands:null,picture:take(name+'.picture')};
  });
  const shapes=Object.fromEntries(facts.shapes.map(n=>[n,Object.assign(['body','head'].map(part=>names.includes(`${part}/${n}/shift`)?{shift:take(`${part}/${n}/shift`),tilt:take(`${part}/${n}/tilt`)}:null),
    names.includes(`tufts/${n}/shift`)?{tufts:take(`tufts/${n}/shift`)}:{})]));
  return {parts,posture:facts.posture,nose:facts.nose,known:{...facts.known,shapes}};
}

// The far tower is the near one in a mirror; her own gait reckons in the places she really goes to.
const mirrored=s=>({...s,center:{...s.center,x:-s.center.x,yaw:-s.center.yaw},body:{...s.body,flight:s.body.flight&&{...s.body.flight,sign:-s.body.flight.sign,a:[-s.body.flight.a[0],...s.body.flight.a.slice(1)],b:[-s.body.flight.b[0],...s.body.flight.b.slice(1)]}},
  feet:s.feet.map(f=>({...f,leg:f.leg.real,x:-f.x,...(f.next?{next:{...f.next,x:-f.next.x}}:{})}))});
export function stairsAhead(root,on){
  if(!on)return null;
  const {trip,t}=on,rig=root.userData.stairRig?.mirror,at=u=>trip.mirrorOf?mirrored(sampleCatPath(root,trip.mirrorOf,u,{rig})):sampleCatPath(root,trip,u);
  return !trip.mirrorOf||rig?{plan:at(t),later:at(t+.02),up:(trip.mirrorOf??trip).direction>0}:null;
}
// While she runs from Curtis and hides she is still afraid (the cabin's own number only says how she stands before him).
export const alarmOf=event=>event?.active?{startle:event.fear,flee:1,hide:1,watch:.6}[event.phase]??0:undefined;
// How she steps over the sill of a wall passage.
export const sillOf=(root,passage)=>({low:passage.crouch,sill:{way:Math.cos(passage.yaw)<0?-1:1,stride:LUCY.stride*LUCY.modelScale*root.scale.x}});

export function wearGinger(root,asset,{layers=LAYERS,light=LIGHT,bounce=BOUNCE,tone=TONE,eyeshine=false}={}){
  const {coat,planes,back}=undress(root),posture=createLucyPosture(root,asset.posture),{lids}=root.userData.cabin;
  const {bones}=coat.skeleton,k=bones.findIndex(b=>b.name==='Bone.004'||b.name==='Bone004'),skull=bones[k],tip=new THREE.Vector3(...asset.nose).applyMatrix4(coat.bindMatrix).applyMatrix4(coat.skeleton.boneInverses[k]);
  let depth={},trip=null;const stride=createStride();
  const worn=name=>name!=='Blink'?depth[name]??0:lids.some(m=>m.visible)?1:coat.morphTargetInfluences?.[coat.morphTargetDictionary?.Blink]??0;
  const cat=createGingerLucy(asset.parts,{layers,light,bounce,tone,planes,eyeshine}),driver=createDriver(root,{worn,nose:out=>out.copy(tip).applyMatrix4(skull.matrixWorld)}),motion=createGingerMotion(cat,driver,SIZE);
  motion.recall(asset.known);cat.root.scale.setScalar(SIZE);cat.root.name='Lucy';cat.root.matrixAutoUpdate=false;root.add(cat.root);
  for(const b of Object.values(cat.rig.bones))b.name='Lucy '+b.name;       // or whoever looks for the leader's bones by name could find these
  const own=cat.rig.bones['Bone.004'],eye=cat.eyes.reduce((sum,e)=>sum.add(e.position),new THREE.Vector3()).divideScalar(cat.eyes.length).sub(cat.rig.rest['Bone.004']);
  for(const m of [...cat.skins,...cat.furs]){m.frustumCulled=true;m.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.16,-.05),.50);m.raycast=()=>{};}
  for(const m of [...cat.eyes,cat.hair,cat.tufts])m.raycast=()=>{};
  cat.skins[0].raycast=touchable(cat.skins[0],own,cat.nose.clone().sub(cat.rig.rest['Bone.004']).toArray(),'Lucy ');
  const at=new THREE.Vector3(),inverse=new THREE.Matrix4();let told=null,lived=false;
  const dress={cat,motion,skull:own,eye,face:[cat.skins[cat.face],cat.furs[cat.face],...cat.eyes,cat.hair,cat.tufts],skin:cat.skins[0],setLayers:cat.setLayers,release:posture.release,
    // The leader need not crouch before a low opening: this body ducks in its own way, and her paws would slide.
    // And on level floor her steps are longer than the leader's, whose clip goes slower for it (lucy-ginger-stride.js).
    leading:options=>stride.lead(options.passage?.crouch?{...options,passage:{...options.passage,crouch:0}}:options),
    // How far the leader's clip has come when she has walked so far: where the stairs' gait takes over.
    led:stride.ledTo,fading:stride.fading,
    // Call after animateCabinLucy, with the same options; onStairs: the trip and the moment, encounter: her meeting with Curtis.
    // A picture in which no time passes leaves her as she is: her joints follow the leader's no faster than a cat's can, and in no time
    // at all that means not at all. Where time has never passed (a study that stands still) she is at once where the leader has her.
    update({onStairs=null,encounter=null,...options}){
      if(options.dt===0&&lived)return told;
      const dt=options.dt===0?SETTLED:options.dt??1/60;lived=options.dt>0;
      if(onStairs)stride.stairs(trip?.trip===onStairs.trip?onStairs.t-trip.t:0);trip=onStairs&&{trip:onStairs.trip,t:onStairs.t};
      depth=posture({...options,onStairs:Boolean(onStairs)});
      const {passage,turn}=options,out=told=motion.update(dt,{...options,...(passage&&!turn?sillOf(root,passage):{}),stride:stride.on,stairs:stairsAhead(root,onStairs),alarm:alarmOf(encounter)??options.alarm,place:root.position});
      root.updateMatrix();cat.root.matrix.compose(cat.root.position,cat.root.quaternion,cat.root.scale).premultiply(inverse.copy(root.matrix).invert());cat.root.updateMatrixWorld(true);
      return out;
    },
    // How many layers of hair she is worth in a picture so many pixels high.
    setDetail(camera,height,most=layers){
      const away=Math.max(.05,root.getWorldPosition(at).distanceTo(camera.position));
      cat.setLayers(Math.min(most,layers,furLayers(.29*SIZE*height/(2*Math.tan(camera.fov*Math.PI/360)*away))));
    },
    dispose(){
      posture.release();back();cat.root.removeFromParent();
      const spent=new Set();cat.root.traverse(m=>{if(m.isMesh){m.geometry.dispose();spent.add(m.material);}});spent.forEach(m=>m.dispose());
      cat.rig.skeleton.dispose();asset.parts.forEach(p=>{p.map?.dispose();p.map?.image?.close?.();p.strands?.dispose();});
    }};
  dress.update({mode:'idle'});dress.release();             // she stands from the first, also for a page that never moves her
  return dress;
}
