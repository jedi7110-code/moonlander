// From Curtis to the creature, joint by joint.
//
// One skeleton passes from his real joints to the creature's, and a single
// front crosses both bodies: ahead of it his own skin and clothes, behind it
// the hide, which starts at his size and swells. The wounded forearm goes
// first and his face last. Both faces come from the same scan, so his
// features stay where they are while the skin over them turns.
import {SHOULDER} from './figure-size.js';
import * as THREE from 'three';
import {prepareFloorPose} from '../../../3D/studies/curtis-infection/floor-pose.js';
import {ease} from './curtis-incident.js';
import {v,basis} from './creature-model.js';
import {SCALE,turnTo} from './creature-motion.js';
import {clutchInjury} from './curtis-pain.js';
import {armPose,contactArm,moveArm} from './arm-ik.js';
import {updateMiloNeck} from './milo-neck.js';
import {updateMiloBandage} from './milo-bandage.js';

const {lerp,clamp,smoothstep}=THREE.MathUtils;
// The scan in the sculpt (studies/curtis-creature/head.py): scale, centre, place, pitch.
const SCAN={scale:.093,centre:v(-.11,1.4,.2),place:v(0,1.60,.90),turn:turnTo(Math.PI/20)};
const HUMAN_HEAD=.055;

// When the front reaches each joint, on the film's phase clock (0 to 2).
const FRONT={
  R_wrist:.34,R_elbow:.22,R_shoulder:.62,R_clavicle:.92,chest:1.08,spine2:1.14,spine1:1.22,pelvis:1.28,
  R_hip:1.32,R_knee:1.42,R_ankle:1.52,L_hip:1.36,L_knee:1.46,L_ankle:1.55,
  L_clavicle:1.18,L_shoulder:1.32,L_elbow:1.44,L_wrist:1.56,neck:.94,throat:.97,head:1.56
};
const UNDER_SLEEVE=.36;
// The shirts give way a little after the skin they cover, when the other body is there to fill them.
const SHIRT_HOLDS=.13;
const frontOf=name=>FRONT[name]??(/^R_(f|t)/.test(name)?.46+(name.endsWith('b')?.05:name.endsWith('c')?.10:0):
  /^L_(f|t)/.test(name)?1.64:name==='R_ball'?1.57:name==='L_ball'?1.60:FRONT.head);
// Round the back of the skull first; the mouth and eyes are the last of him.
const headFront=(y,z)=>1.50+.30*smoothstep(z,-.8,2.1)+.05*(1-smoothstep(y,.6,3.2));
// Pain comes in bursts that crowd together as it takes him.
const SPASMS=[7.32,8.22,8.98,9.62,10.16,10.62,11.02,11.40,11.78,12.14];
const spasm=t=>SPASMS.reduce((sum,at)=>sum+ease(at,at+.09,t)*(1-ease(at+.10,at+.42,t)),0);

const phase={value:0};
function patch(material,taken){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey.bind(material);
  const wasKey=key();
  material.onBeforeCompile=function(shader,...rest){
    before.call(this,shader,...rest);
    shader.uniforms.changePhase=phase;
    shader.vertexShader='attribute vec4 changeAt;varying vec4 vChange;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvChange=changeAt;');
    shader.fragmentShader=`uniform float changePhase;varying vec4 vChange;
      float changeHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float changeNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(changeHash(i),changeHash(i+vec3(1,0,0)),f.x),mix(changeHash(i+vec3(0,1,0)),changeHash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(changeHash(i+vec3(0,0,1)),changeHash(i+vec3(1,0,1)),f.x),mix(changeHash(i+vec3(0,1,1)),changeHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
    `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      // Fibres and patches, so the edge tears instead of sliding across.
      float changeEdge=vChange.w+.11*(changeNoise(vChange.xyz*22.)-.5)+.05*(changeNoise(vChange.xyz*70.)-.5);
      float changeAge=changePhase-changeEdge;
      if(${taken?'changeAge>.012':'changeAge<0.'})discard;
    `).replace('#include <lights_physical_fragment>',`
      ${taken?`{
        // Blood pools and the veins stand out just before the skin gives way.
        float near=1.-smoothstep(0.,.26,-changeAge);
        float vein=pow(1.-abs(2.*changeNoise(vChange.xyz*vec3(30.,17.,30.))-1.),7.);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.12,.13)+vec3(.012,0.,.003),near*near*.85);
        diffuseColor.rgb*=1.-.75*vein*(1.-smoothstep(.02,.55,-changeAge));
        roughnessFactor=mix(roughnessFactor,.38,near*.7);
      }`:`{
        float raw=1.-smoothstep(0.,.30,changeAge),lip=1.-smoothstep(0.,.05,changeAge);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.010,.007)*(.6+.8*changeNoise(vChange.xyz*46.)),raw*raw*.9);
        diffuseColor.rgb*=1.-.6*lip;roughnessFactor=mix(roughnessFactor,.24,raw);
      }`}
      #include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey=()=>wasKey+(taken?'-taken':'-taking');material.needsUpdate=true;
}

// xyz places the tearing noise, w is the moment the front arrives.
function mark(geometry,at){
  const {position}=geometry.attributes,data=new Float32Array(position.count*4),p=v();
  for(let i=0;i<position.count;i++){p.fromBufferAttribute(position,i);data.set([p.x,p.y,p.z,at(i,p)],i*4);}
  geometry.setAttribute('changeAt',new THREE.BufferAttribute(data,4));
}
function byWeights(mesh,when){
  const {skinIndex,skinWeight}=mesh.geometry.attributes,times=mesh.skeleton.bones.map(b=>when(b.name));
  return i=>{let sum=0,w=0;for(let k=0;k<4;k++){const x=skinWeight.getComponent(i,k);sum+=x*times[skinIndex.getComponent(i,k)];w+=x;}return sum/w;};
}
// The rescued body rig names its bones after the viewer's left and right.
const humanName=n=>{
  const m=n.match(/^Milo skin ([LR])_(arm|elbow|hand|leg|knee|boot|finger|thumb|wrist|fore)(\d*)_?(\d*)/);
  if(!m)return /head/.test(n)?'neck':/chest/.test(n)?'chest':/spine/.test(n)?'spine2':'pelvis';
  const s=m[1]==='L'?'R_':'L_';
  return {arm:s+'shoulder',elbow:s+'elbow',hand:s+'wrist',wrist:s+'wrist',fore:s+'elbow',leg:s+'hip',knee:s+'knee',boot:s+'ankle',
    finger:s+'f1'+'abc'[+m[4]||0],thumb:s+'ta'}[m[2]];
};

// Curve the spine above the pelvis; the hips and leg drivers stay put.
function leanSpine({userData:{spine,chest,head,arms}},angle,forward=0,hipBend=0){
  const origin=1,span=.56,up=v(0,1,0);
  function frame(y){
    const length=y-origin,arc=clamp(length,0,span),bend=Math.hypot(angle,forward),k=bend/span;
    const axis=bend>1e-8?v(forward,0,angle).normalize():v(0,0,1),theta=k*arc;
    const curve=new THREE.Quaternion().setFromAxisAngle(axis,theta),hip=new THREE.Quaternion().setFromAxisAngle(v(1,0,0),hipBend);
    const q=hip.clone().multiply(curve),point=up.clone().multiplyScalar(k<1e-7?arc:Math.sin(theta)/k);
    if(k>=1e-7)point.addScaledVector(axis.clone().cross(up),(1-Math.cos(theta))/k);
    point.addScaledVector(up.clone().applyQuaternion(curve),length-arc).applyQuaternion(hip).add(v(0,origin,0));
    return {q,translation:point.sub(v(0,y,0).applyQuaternion(q))};
  }
  spine.drivers.forEach((bone,i)=>{const {q,translation}=frame(spine.levels[i]);bone.quaternion.copy(q);bone.position.copy(translation);});
  const torso=frame(SHOULDER.y);chest.quaternion.copy(torso.q);chest.position.copy(torso.translation);
  for(const part of [...arms.map(a=>a.arm),head]){
    const {q,translation}=frame(part.position.y);
    part.position.applyQuaternion(q).add(translation);part.quaternion.premultiply(q);
  }
}

// How his fists come down: the height of the wrist over the deck, and how far the
// hand hangs from pointing straight ahead (radians).
const FIST={height:.10,pitch:-.75,knee:-.6};
export function createCurtisChange(root,actor){
  const c=actor.creature,{arms,legs,head,body,chest,bodySkin,bandage}=root.userData;
  const right=arms.find(a=>a.side<0),left=arms.find(a=>a.side>0);
  if(root.userData.watch)root.userData.watch.group.visible=false;
  // He comes into the scene with his hands hanging as they do in the cabin, palms in.
  for(const {hand,side}of arms)hand.rotation.set(0,side*Math.PI/2,0);
  root.userData.updateWristTwists?.();
  const rest=[];root.traverse(o=>rest.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()]));
  const floor=prepareFloorPose(root,right);
  const joints=arms.flatMap(a=>[a.arm,a.elbow,a.hand,a.thumb,a.thumb.userData.ip,...a.fingers.flatMap(f=>[f,...f.userData.links])]);
  const world=o=>o.getWorldPosition(v()),facing=o=>o.getWorldQuaternion(new THREE.Quaternion());

  // ---- where the front is on every vertex of both bodies
  const scan=(at)=>at.clone().sub(SCAN.place).applyQuaternion(SCAN.turn.clone().invert()).divideScalar(SCAN.scale).add(SCAN.centre);
  const toggles=[],forward=(head.userData.faceForward??0)/HUMAN_HEAD,torn=new Map();
  // The same place on his own head, which is a size smaller than the scan.
  const onHim=p=>head.userData.fromScan?.(p)??p.add(v(0,0,forward)),smaller=head.userData.scanSize??1;
  // The cabin's other figures keep the originals.
  const tornVersion=source=>{
    if(!torn.has(source)){
      const own=source.clone();own.onBeforeCompile=source.onBeforeCompile;own.customProgramCacheKey=()=>source.customProgramCacheKey();
      patch(own,true);torn.set(source,own);
    }
    return torn.get(source);
  };
  root.updateMatrixWorld(true);const intoHead=head.matrixWorld.clone().invert();
  const inHead=o=>{for(let p=o;p;p=p.parent)if(p===head)return true;return false;};
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const own=()=>{mesh.geometry=mesh.geometry.clone();};
    const standard=!Array.isArray(mesh.material)&&mesh.material.isMeshStandardMaterial;
    if(mesh.isSkinnedMesh&&standard&&mesh.parent?.name!=='Laced combat boot'){
      own();const at=byWeights(mesh,n=>frontOf(humanName(n))),late=/shirt/i.test(mesh.name)?SHIRT_HOLDS:0;
      mark(mesh.geometry,mesh===bandage?()=>.13:i=>at(i)+late);
    }else if(inHead(mesh)&&standard&&!mesh.isInstancedMesh){
      const m=intoHead.clone().multiply(mesh.matrixWorld),q=v(),deforms=mesh.name==='Milo scanned head';
      if(!deforms)own();
      mark(mesh.geometry,(i,p)=>{q.copy(p).applyMatrix4(m);return lerp(FRONT.neck,headFront(q.y,q.z-forward),smoothstep(q.y,-.95,-.15));});
    }else{
      let at=1.5;for(let p=mesh;p;p=p.parent){
        if(p===right.elbow)at=.2;else if(p===left.elbow)at=1.5;else if(p===head)at=1.62;
        else{const leg=legs.find(l=>l.boot===p);if(leg)at=leg.side<0?1.50:1.53;}
      }
      toggles.push([mesh,at]);return;
    }
    mesh.material=tornVersion(mesh.material);
  });
  const taking=new Set();
  c.group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    // (its flesh climbs into the sleeve ahead of the front there: his arm is not to part at the elbow)
    const weights=mesh.isSkinnedMesh?byWeights(mesh,n=>n==='R_shoulder'?UNDER_SLEEVE:frontOf(n)):()=>FRONT.head,names=mesh.skeleton?.bones.map(b=>b.name)??[];
    const {skinIndex,skinWeight}=mesh.geometry.attributes,facial=/^(head|jaw|sneer|[RL]_(up|low|brow|cheek))$/;
    mark(mesh.geometry,(i,p)=>{
      let share=0;for(let k=0;k<4;k++)if(facial.test(names[skinIndex?.getComponent(i,k)]))share+=skinWeight.getComponent(i,k);
      if(!share)return weights(i);
      // The nape joins the hump behind his skull, so it goes with the neck.
      const at=scan(p),face=smoothstep(at.z,-1.9,-.7)*smoothstep(at.y,-.95,-.15);
      return lerp(FRONT.neck+.04,headFront(at.y,at.z),share*face);
    });
    if(!taking.has(mesh.material)){taking.add(mesh.material);patch(mesh.material,false);}
  });

  // ---- his joints, in the sculpt's space
  const hinge=turnTo(Math.PI/2),near=(list,from)=>list.slice().sort((a,b)=>a.at.distanceTo(from)-b.at.distanceTo(from));
  const limbs=[['R',right,legs.find(l=>l.side<0)],['L',left,legs.find(l=>l.side>0)]];
  const hands={};
  for(const [s,arm] of limbs){
    // Pair the fingers from the thumb outwards; the two hands count differently.
    const his=near(arm.fingers.map(f=>({f,at:world(f)})),world(arm.thumb)),its=near(['f0','f1','f2','f3'].map(f=>({f,at:c.rest[s+'_'+f+'a']})),c.rest[s+'_ta']);
    hands[s]=his.slice(0,4).map((h,i)=>[s+'_'+its[i].f,[h.f,...h.f.userData.links]]);
  }
  function his(){
    root.updateMatrixWorld(true);
    const P={},D={},into=o=>c.group.worldToLocal(world(o)),frame=facing(c.group).invert(),turn=o=>frame.clone().multiply(facing(o));
    const R=c.rest,X=v(1,0,0);
    P.R_shoulder=into(right.arm);P.L_shoulder=into(left.arm);P.R_hip=into(legs.find(l=>l.side<0).leg);P.L_hip=into(legs.find(l=>l.side>0).leg);
    const trunk=turn(chest),low=turn(body);
    P.pelvis=P.R_hip.clone().lerp(P.L_hip,.5).add(v(0,.08/SCALE,0));
    P.chest=P.R_shoulder.clone().lerp(P.L_shoulder,.5).add(v(0,.02,-.02).applyQuaternion(trunk));
    P.spine1=P.pelvis.clone().lerp(P.chest,.36);P.spine2=P.pelvis.clone().lerp(P.chest,.70);
    // Same scan, same features: the skull is placed by the face, not the neck.
    const skull=turn(head),size=head.scale.x*root.scale.x*smaller/SCALE/SCAN.scale,q=onHim(scan(R.head));
    D.head=skull.multiply(SCAN.turn.clone().invert());P.head=c.group.worldToLocal(head.localToWorld(q));
    P.neck=P.chest.clone().lerp(P.head,.45);
    const aim=(n,to,q)=>{const d=P[to].clone().sub(P[n]);D[n]=basis(d,X.clone().applyQuaternion(q)).multiply(basis(R[to].clone().sub(R[n]),X).invert());};
    aim('pelvis','spine1',low);aim('spine1','spine2',low);aim('spine2','chest',trunk);aim('chest','neck',trunk);aim('neck','head',trunk);
    for(const [s,arm,leg] of limbs){
      const S=s+'_';
      P[S+'elbow']=into(arm.elbow);P[S+'wrist']=into(arm.hand);P[S+'knee']=into(leg.knee);P[S+'ankle']=into(leg.boot);
      P[S+'clavicle']=P.chest.clone().lerp(P[S+'shoulder'],.25);
      const n0=(a,b,e)=>v().crossVectors(R[S+b].clone().sub(R[S+a]),R[S+e].clone().sub(R[S+b])).normalize();
      for(const [a,b,e,o1,o2,sign] of [['shoulder','elbow','wrist',arm.arm,arm.elbow,-1],['hip','knee','ankle',leg.leg,leg.knee,1]]){
        const normal=n0(a,b,e);
        for(const [from,to,o] of [[a,b,o1],[b,e,o2]])
          D[S+from]=basis(P[S+to].clone().sub(P[S+from]),v(sign,0,0).applyQuaternion(turn(o))).multiply(basis(R[S+to].clone().sub(R[S+from]),normal).invert());
      }
      aim(S+'clavicle',S+'shoulder',trunk);
      const palm=o=>turn(o).multiply(hinge);
      D[S+'wrist']=palm(arm.hand);
      for(const [name,links] of hands[s])links.forEach((o,i)=>{if(i<3){P[name+'abc'[i]]=into(o);D[name+'abc'[i]]=palm(o);}});
      P[S+'ta']=into(arm.thumb);D[S+'ta']=palm(arm.thumb);P[S+'tb']=into(arm.thumb.userData.ip);D[S+'tb']=palm(arm.thumb.userData.ip);
      P[S+'tc']=P[S+'tb'].clone().lerp(P[S+'ta'],-.7);D[S+'tc']=D[S+'tb'];
      D[S+'ankle']=turn(leg.boot);P[S+'ball']=P[S+'ankle'].clone().add(v(0,-.075,.135).divideScalar(SCALE).applyQuaternion(D[S+'ankle']));D[S+'ball']=D[S+'ankle'];
    }
    return {P,D,size};
  }

  // ---- how thick he is beside it: mean radius round each bone, both at rest
  function radii(points,P,next){
    const sum={},n={},line=v(),q=v();
    for(const {p,bone} of points){
      const to=next[bone]&&P[next[bone]];if(!P[bone]||!to)continue;
      line.copy(to).sub(P[bone]);q.copy(p).sub(P[bone]);const k=clamp(q.dot(line)/line.lengthSq(),0,1);
      sum[bone]=(sum[bone]??0)+q.addScaledVector(line,-k).length();n[bone]=(n[bone]??0)+1;
    }
    return Object.fromEntries(Object.keys(sum).filter(b=>n[b]>6).map(b=>[b,sum[b]/n[b]]));
  }
  const thin={};
  {
    const human=his(),points=[],its=[],p=v(),{skinIndex,skinWeight}=bodySkin.geometry.attributes,names=bodySkin.skeleton.bones.map(b=>humanName(b.name));
    bodySkin.skeleton.update();
    const main=(a,w,i)=>{let b=0;for(let k=1;k<4;k++)if(w.getComponent(i,k)>w.getComponent(i,b))b=k;return a.getComponent(i,b);};
    for(let i=0;i<skinIndex.count;i+=5)points.push({p:c.group.worldToLocal(bodySkin.getVertexPosition(i,p).clone().applyMatrix4(bodySkin.matrixWorld)),bone:names[main(skinIndex,skinWeight,i)]});
    const g=c.body.geometry.attributes,bones=c.body.skeleton.bones.map(b=>b.name);
    for(let i=0;i<g.position.count;i+=9)its.push({p:v().fromBufferAttribute(g.position,i),bone:bones[main(g.skinIndex,g.skinWeight,i)]});
    const a=radii(points,human.P,c.next),b=radii(its,c.rest,c.next);
    for(const n of c.order)thin[n]=a[n]&&b[n]?clamp(a[n]/b[n],.25,1.1):null;
    for(const s of ['R_','L_']){
      thin[s+'wrist']??=s==='R_'?.46:.86;thin[s+'clavicle']??=thin[s+'shoulder'];
      for(const n of c.order)if(new RegExp(`^${s}(f|t)`).test(n))thin[n]=s==='R_'?.42:.84;
      thin[s+'ankle']=thin[s+'ball']=.62;
    }
    for(const n of ['spine1','spine2','chest','neck','pelvis'])thin[n]??=.62;
  }

  // ---- the pose
  function man(phi,t,grip){
    // The floor solver works round the origin, so take him off the deck for it.
    const deck=root.parent;root.parent=null;
    for(const [o,p,q,s] of rest){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s);}
    const settle=smoothstep(phi,.2,.95),down=smoothstep(phi,.2,.85),ache=spasm(t);
    right.arm.rotation.set(-.25,0,-.42);right.elbow.rotation.set(-.85+settle*.2,settle*.12,-settle*.17);
    head.rotation.set(.10+Math.min(phi,1)*.09-smoothstep(phi,1.45,1.9)*.9+.20*ache*down,-.26+.10*Math.sin(t*9)*ache,-.05);
    leanSpine(root,smoothstep(phi,.22,1)*(.32-down*.19)+.05*ache*Math.sin(t*23),down*.40+.14*ache,down*.80);
    // The floor pose has the legs and the fists; the arms go down to it here, each
    // joint within what it can do. (Both hands have changed before they would need
    // the exact contact.)
    const free=arms.map(armPose),fists=joints.map(o=>o.quaternion.clone()),reach=smoothstep(phi,.2,.46),spread=Math.max(0,phi-1),second=smoothstep(spread,.22,.88)*down;
    floor.apply(down,spread,null,false);
    if(reach<1)joints.forEach((o,i)=>o.quaternion.copy(fists[i].slerp(o.quaternion,reach)));
    const ground=(rig,x,y,z,pitch,pole)=>contactArm(rig,v(x,y,z).sub(body.position),turnTo(pitch),pole,chest);
    moveArm(right,free[arms.indexOf(right)],ground(right,-.46,FIST.height,.72,FIST.pitch,v(-1.1,-.75,.65)),down);
    moveArm(left,free[arms.indexOf(left)],ground(left,.26,.49,.35,FIST.knee,v(.6,-.75,-.1)),reach);
    if(second>0)moveArm(left,armPose(left),ground(left,.44,FIST.height,.68,FIST.pitch,v(1.1,-.75,.65)),second);
    // He lets go of the wound and doubles over: pass from one to the other.
    const leave=ease(7.36,8.06,t);
    if(leave<1){
      const next=leave?rest.map(([o])=>[o,o.position.clone(),o.quaternion.clone()]):[],reached=arms.map(armPose);
      clutchInjury(root,t,grip,{onset:true});
      const held=arms.map(armPose);
      for(const [o,p,q] of next){o.position.lerp(p,leave);o.quaternion.slerp(q,leave);}
      if(leave)arms.forEach((rig,i)=>moveArm(rig,held[i],reached[i],leave));
    }
    root.userData.updateWristTwists?.();
    root.parent=deck;
  }

  let done=false;
  function render(frame,t,action){
    const phi=frame.phase;phase.value=phi;done=false;
    root.visible=phi<1.97;man(phi,t,frame.grip);
    const showing=phi>.02;actor.group.visible=showing;
    const human=his(),R=c.rest,F=human.P;
    actor.pose(action.clock??t,action);
    const goal={P:{},D:{}};for(const n of c.order){goal.P[n]=c.P[n].clone();goal.D[n]=c.D[n].clone();}
    const ache=spasm(t),e={},g={};
    for(const n of c.order){
      const at=n==='head'?1.56:frontOf(n);
      // The joint starts to move as its skin goes, and swells past its size
      // with every spasm before it settles.
      e[n]=ease(at-.10,Math.min(2,at+.46),phi);g[n]=ease(at-.02,Math.min(2,at+.50),phi);
    }
    // The arm outgrows him first, but only as far as his own body can carry;
    // it takes its last third with the trunk, and the shoulder stays on him.
    const trunk=ease(FRONT.chest-.14,FRONT.chest+.50,phi);
    for(const n of c.order)if(/^R_(shoulder|elbow|wrist|f|t)/.test(n))g[n]*=lerp(.52,1,trunk);
    e.R_shoulder=e.R_clavicle=e.chest=trunk;
    // The trunk lifts what is left of his neck and head along with it.
    for(const n of ['neck','head'])e[n]=Math.max(e[n],.85*trunk);
    const face=/^(jaw|sneer|throat|[RL]_(up|low|brow|cheek))$/;
    for(const n of c.order){
      if(face.test(n))continue;
      if(F[n]){c.P[n].lerpVectors(F[n],goal.P[n],e[n]);c.D[n].copy(human.D[n]).slerp(goal.D[n],e[n]);}
    }
    // The elbow hangs from wherever the shoulder is, at the arm's size so far.
    const size0=lerp(thin.R_shoulder??.6,1,lerp(.52,1,trunk));
    c.P.R_elbow.copy(F.R_elbow).sub(F.R_shoulder).lerp(goal.P.R_elbow.clone().sub(goal.P.R_shoulder).multiplyScalar(size0),e.R_elbow).add(c.P.R_shoulder);
    // The fingers keep their places on a hand of that size.
    for(const n of c.order)if(/^R_[ft]/.test(n)&&F[n]){
      const size=lerp(1,lerp(.52,1,trunk)*(1-thin.R_wrist)+thin.R_wrist,e[n]);
      c.P[n].copy(F[n]).sub(F.R_wrist).lerp(goal.P[n].clone().sub(goal.P.R_wrist).multiplyScalar(size),e[n]).add(c.P.R_wrist);
    }
    // Lengthen each bone so it still ends at the next joint.
    for(const n of c.order){
      if(face.test(n)||!F[n])continue;
      const to=c.next[n],swell=1+.10*ache*4*g[n]*(1-g[n]),slim=lerp(thin[n]??.6,1,g[n])*swell;
      c.girth[n].set(slim,slim,slim);c.stretch[n]=slim;
      if(to&&F[to]&&n!=='head'){
        const from=R[to].clone().sub(R[n]),line=c.P[to].clone().sub(c.P[n]);
        c.stretch[n]=clamp(line.length()/from.length(),.2,2.2);
        // Keep the roll of the blended joint but point it along the bone.
        const now=from.normalize().applyQuaternion(c.D[n]);
        c.D[n].premultiply(new THREE.Quaternion().setFromUnitVectors(now,line.normalize()));
      }
    }
    const size=lerp(human.size,1,g.head)*(1+.05*ache*4*g.head*(1-g.head));
    c.girth.head.multiplyScalar(size/c.girth.head.x);c.stretch.head=size;
    const back=goal.D.head.clone().invert(),shut=1-smoothstep(phi,1.45,1.75);
    for(const n of c.order){
      if(!face.test(n))continue;
      const parent=n==='throat'?'neck':'head';
      const offset=goal.P[n].clone().sub(goal.P[parent]).applyQuaternion(goal.D[parent].clone().invert());
      const s=parent==='head'?size:c.girth.neck.x;
      c.P[n].copy(offset.multiplyScalar(s)).applyQuaternion(c.D[parent]).add(c.P[parent]);
      const own=(parent==='head'?back:goal.D.neck.clone().invert()).clone().multiply(goal.D[n]);
      if(n==='jaw')own.slerp(turnTo(-.34),shut);
      c.D[n].copy(c.D[parent]).multiply(own);c.girth[n].set(s,s,s);c.stretch[n]=s;
    }
    c.commit();
    // What is left of him rides on the changing skeleton: the head keeps its
    // place on the neck and grows with the skull underneath it.
    if(root.visible){
      const k=e.head;
      if(k>0){
        const skull=c.D.head.clone().multiply(SCAN.turn),scale=size/smaller*SCAN.scale*SCALE;
        const q=facing(c.group).multiply(skull),parent=facing(head.parent).invert();
        head.quaternion.copy(parent.multiply(q));head.scale.setScalar(scale/root.scale.x);
        const origin=c.group.localToWorld(c.point('head',R.head)).sub(onHim(scan(R.head)).multiplyScalar(scale).applyQuaternion(q));
        head.position.copy(head.parent.worldToLocal(origin));
      }
      // His own neck has gone by the time the trunk carries the head away.
      updateMiloNeck(root,{attached:phi<1.02});root.updateMatrixWorld(true);
      bandage.visible=phi<.3;if(bandage.visible)updateMiloBandage(root);
      for(const [mesh,at] of toggles)mesh.visible=mesh.userData.changeShown!==false&&phi<at;
      if(root.userData.bioSensor)root.userData.bioSensor.group.visible=phi<1.36;
    }
  }
  for(const [mesh] of toggles)mesh.userData.changeShown=mesh.visible;
  bandage.visible=true;
  return {render,man,
    prepare(){phase.value=9;},
    finish(){
      if(done)return;
      done=true;phase.value=9;root.visible=false;actor.group.visible=true;
      for(const n of c.order){c.girth[n].set(1,1,1);c.stretch[n]=1;}
    },
    // Back to the man, whole, whatever was played before: for one who is looked at outside the film.
    calm(){
      done=false;phase.value=-1;root.visible=true;actor.group.visible=false;
      for(const [o,p,q,s] of rest){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s);}
      for(const [mesh] of toggles)mesh.visible=mesh.userData.changeShown!==false;
      bandage.visible=true;if(root.userData.bioSensor)root.userData.bioSensor.group.visible=true;
      if(root.userData.watch)root.userData.watch.group.visible=true;   // the film has it off him from the start
      root.updateMatrixWorld(true);
    },
    joint(name){
      const at={elbow:['R_elbow'],hand:['R_wrist'],head:['head',v(0,1.66,.95)]}[name];
      return c.group.localToWorld(c.point(...at));
    }};
}
