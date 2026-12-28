// The cabin's mouse as one light skin (studies/mouse): a single draw, a single
// material, 25 bones. Where she is, how fast and what she looks at stays with
// lucy-run-motion.js, the footfalls with mouse-gait.js; this file hangs the body on them.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mousePose} from './lucy-run-motion.js';
import {mouseSteps,mouseGather} from './mouse-gait.js';
import {addMouseLife,MouseLife} from './mouse-life.js';

export const MOUSE_VERSION='20261223-1';
const asset=name=>`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/mouse/${name}?v=${MOUSE_VERSION}`;
export async function loadMouseBody(){
  const texture=(name,space)=>new THREE.TextureLoader().loadAsync(asset(name)).then(t=>{t.colorSpace=space;t.flipY=false;t.anisotropy=4;return t;});
  const [gltf,map,normalMap]=await Promise.all([new GLTFLoader().loadAsync(asset('mouse.glb')),texture('mouse-coat.webp',THREE.SRGBColorSpace),texture('mouse-normal.webp',THREE.NoColorSpace)]);
  return {gltf,map,normalMap};
}

// Sitting up: how far pelvis, loin, chest, neck and head tip (radians), and how far the pelvis drops and moves back (metres).
// She holds herself on two paws only, so the middle of her weight has to stand over them: rump low above the heels,
// back upright, chest over the feet (tests/obs-mouse-body.test.js weighs her). She straightens at the loin: a pelvis
// tipped much past .9 folds the skin above the tail into a dark pocket.
export const SIT={tip:[-.88,-.80,.02,.60,1.0],low:.0050,back:.0240};
// Where the ball of each paw stands under her, and how high the marker sits that the footfall tests follow.
const STANCE={front:{x:.0125,z:.028},rear:{x:.0185,z:-.032}},MARK=.006,TURN=Math.PI*2;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

function coatMaterial({map,normalMap},clippingPlanes){
  const m=new THREE.MeshStandardMaterial({name:'Mouse coat',map,normalMap,vertexColors:true,roughness:.86,envMapIntensity:.35,clippingPlanes,clipShadows:true});
  m.normalScale.set(.9,.9);
  m.onBeforeCompile=s=>{
    // The alpha of the points' colour marks what is wet or horny: eyes and whiskers.
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','float wet=1.0-vColor.a;diffuseColor.rgb*=vColor.rgb;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.07,wet);')
      .replace('#include <normal_fragment_maps>','vec3 plainNormal=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,plainNormal,wet));')
      // Fur catches the light where it turns away.
      .replace('#include <opaque_fragment>','outgoingLight*=1.0+.45*pow(1.0-saturate(dot(normalize(vViewPosition),normal)),3.0)*(1.0-wet);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey=()=>'mouse-coat-1';
  return m;
}

// tone: the cabin's lamps are strong and warm; there she wears the coat darker to look the same grey-brown (CABIN_TONE).
export const CABIN_TONE=[.40,.41,.47];
export function createMouseBody(assets,{clippingPlanes=[],tone=[1,1,1],random}={}){
  const root=new THREE.Group();root.name='Wall mouse';
  let skin;assets.gltf.scene.traverse(o=>{if(o.isSkinnedMesh)skin=o;});
  const bones=Object.fromEntries(skin.skeleton.bones.map(b=>[b.name,b])),J=Object.fromEntries(Object.entries(skin.userData.joints).map(([k,p])=>[k,new THREE.Vector3(...p)]));
  root.add(bones.pelvis,skin);
  skin.material=coatMaterial(assets,clippingPlanes);skin.material.color.setRGB(...tone);skin.name='Mouse skin';skin.castShadow=skin.receiveShadow=true;
  addMouseLife(skin);const life=new MouseLife(random);
  // Big enough for every pose, so nothing has to be measured while she runs.
  skin.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.05,-.05),.21);
  const nose=new THREE.Object3D();nose.name='Mouse nose';nose.position.copy(J.nose).sub(J.head);bones.head.add(nose);

  const legs=[];
  for(const rear of [false,true])for(const side of [-1,1]){
    const s=side===1?'L':'R',names=rear?['thigh_','shin_','foot_','toe_']:['arm_','fore_','paw_','claw_'],[a,b,c,d]=names.map(n=>J[n+s]);
    const paw=new THREE.Object3D();paw.name=rear?'Mouse hind foot':'Mouse forepaw';root.add(paw);
    legs.push({key:(rear?'rear':'front')+s,rear,side,paw,bones:names.slice(0,3).map(n=>bones[n+s]),
      hang:a.clone().sub(J[rear?'pelvis':'chest']),upper:b.clone().sub(a),lower:c.clone().sub(b),sole:d.clone().sub(c),ground:d.y,
      l1:a.distanceTo(b),l2:b.distanceTo(c)});
  }
  const tail=[1,2,3,4,5,6].map(i=>({bone:bones['tail'+i],along:J[i<6?'tail'+(i+1):'tip'].clone().sub(J['tail'+i])}));
  for(const t of tail){t.length=t.along.length();t.along.normalize();}

  const E=new THREE.Euler(0,0,0,'YXZ'),v=()=>new THREE.Vector3(),q=()=>new THREE.Quaternion(),X=new THREE.Vector3(1,0,0);
  // World (her own space, really) turns and places of the trunk, filled in from the pelvis forwards.
  const Q={pelvis:q(),loin:q(),chest:q(),neck:q(),head:q()},P={pelvis:v(),loin:v(),chest:v(),neck:v(),head:v()};
  const ORDER=['pelvis','loin','chest','neck','head'],level=q(),turn=q(),inv=q(),shoulder=v(),wrist=v(),toe=v(),sole=v(),bend=v(),axis=v(),pole=v(),dir=v(),from=v(),to=v(),q1=q(),q2=q(),q3=q(),at=v();
  const link={};ORDER.forEach((n,i)=>{if(i)link[n]=J[n].clone().sub(J[ORDER[i-1]]);});
  // gaze: how far she looks aside while sitting up. Turning a neck that stands on end would tip the head over,
  // so then the skull is turned level, straight from the world.
  function trunk(angles,x,y,z,upright,gaze){
    P.pelvis.copy(J.pelvis);P.pelvis.x+=x;P.pelvis.y+=y;P.pelvis.z+=z;
    ORDER.forEach((n,i)=>{
      const [pitch,yaw,roll]=angles[i],b=bones[n];b.quaternion.setFromEuler(E.set(pitch,yaw,roll));
      if(i){Q[n].copy(Q[ORDER[i-1]]).multiply(b.quaternion);P[n].copy(link[n]).applyQuaternion(Q[ORDER[i-1]]).add(P[ORDER[i-1]]);}
      else{Q[n].copy(b.quaternion);b.position.copy(P.pelvis);}
    });
    if(upright>0){
      level.setFromEuler(E.set(angles.reduce((sum,a)=>sum+a[0],0),gaze,angles[4][2]));Q.head.slerp(level,upright);
      bones.head.quaternion.copy(inv.copy(Q.neck).invert()).multiply(Q.head);
    }
  }
  function limb(leg,foot,pitch,reach){
    const {bones:[a,b,c],l1,l2}=leg,parent=leg.rear?'pelvis':'chest';
    shoulder.copy(leg.hang).applyQuaternion(Q[parent]).add(P[parent]);
    // The blade slides on the ribs towards the paw, as far as it can.
    if(!leg.rear){const slide=clamp((foot.z-shoulder.z)*.22,-.009,.010)*reach;shoulder.z+=slide;shoulder.y-=Math.abs(slide)*.25;}
    // Keep the toes where they stand and roll up over them until the leg is long enough.
    const place=p=>{sole.copy(leg.sole).applyAxisAngle(X,p);wrist.copy(foot).sub(sole);return wrist.distanceTo(shoulder);};
    const most=(l1+l2)*.985;
    if(place(pitch)>most){
      // Straight at the shoulder is as near as this paw can bring the wrist; tilt it that way until the leg reaches.
      let far=pitch,ok=Math.atan2(shoulder.y-foot.y,foot.z-shoulder.z)-Math.atan2(-leg.sole.y,leg.sole.z);
      for(let i=0;i<14;i++){const m=(far+ok)/2;if(place(m)>most)far=m;else ok=m;}
      pitch=ok;
      place(pitch);
    }
    axis.subVectors(wrist,shoulder);const d=clamp(axis.length(),Math.abs(l1-l2)*1.05,l1+l2-1e-5);axis.normalize();
    const along=(l1*l1-l2*l2+d*d)/(2*d);
    // Knee and elbow are hinges across the body, turned a little outwards: whichever way the leg points, the bend has one side to go to.
    pole.crossVectors(axis,X).normalize().multiplyScalar(leg.rear?1:-1);pole.x+=leg.side*(leg.rear?.55:.40);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    bend.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-along*along)));
    q1.setFromUnitVectors(from.copy(leg.upper).normalize(),dir.subVectors(bend,shoulder).normalize());
    q2.setFromUnitVectors(from.copy(leg.lower).normalize(),dir.subVectors(wrist,bend).normalize());
    q3.setFromAxisAngle(X,pitch);
    a.position.copy(shoulder).sub(P[parent]).applyQuaternion(inv.copy(Q[parent]).invert());
    a.quaternion.copy(inv).multiply(q1);b.quaternion.copy(q1).invert().multiply(q2);c.quaternion.copy(q2).invert().multiply(q3);
  }
  function update(mouse){
    const {upright:u,look}=mousePose(mouse),gait=mouseSteps(mouse.distance,mouse.runFrom),run=gait.run*(1-u),time=mouse.age,feet={};
    const going=Math.min(1,mouse.speed/.10)*(1-u),walk=going*(1-run),bound=going*run,wave=(turns,shift)=>Math.cos(TURN*(turns*gait.phase-shift));
    // Walking she sways a little; bounding she folds as the hind paws land and stretches as they push off.
    const sway=wave(1,.25)*walk,fold=wave(1,.95)*bound,rock=wave(1,.24)*bound,sniff=Math.sin(time*16)*u;
    trunk([
      [SIT.tip[0]*u+.05*walk+.16*fold-.10*rock,.07*sway,-.05*sway],
      [SIT.tip[1]*u+.02*bound-.02*fold,-.07*sway,.02*sway],
      [SIT.tip[2]*u-.22*fold+.03*rock,-.07*sway,.03*sway],
      [SIT.tip[3]*u-.07*(1-u)-.03*bound+.05*fold,.03*sway+look*.12,0],
      [SIT.tip[4]*u+.02-.08*bound+.02*fold+.07*rock+.03*sniff-.02*wave(2,.1)*walk,.04*sway,Math.sin(time*3)*.04*u],
    ],.0012*sway,-.0010*(1-bound)+.0030*bound+.0034*wave(2,.80)*bound+.0009*wave(2,.1)*walk-SIT.low*u+.0004*Math.sin(time*7)*u,-SIT.back*u,u,look);
    for(const leg of legs){
      const {rear,side,paw,key}=leg,step=gait.feet[key],s=rear?STANCE.rear:STANCE.front,near=mouseGather(mouse,key),state=feet[key]={...step};
      const lift=step.lift*(1-near.amount)+near.lift;if(near.moving||near.amount===1)state.planted=!near.moving;
      foot.set(side*s.x,lift,s.z-(rear?0:.007*run)+THREE.MathUtils.lerp(step.z,rear?-.004*u:0,near.amount));
      // Heels come up as the body passes over the paw. Off the ground the paw levels out at once: it is as long as
      // the leg is high, and left hanging it would push wrist or ankle up into the shoulder or hip.
      const first=rear?.06+.16*run:.02,last=rear?.75+.15*run:.80;
      let pitch=step.planted?THREE.MathUtils.lerp(first,last,smooth(.45,1,step.stance)):THREE.MathUtils.lerp(last,first,smooth(0,rear?.45:.60,step.swing))+(rear?.05:.10+.20*run)*Math.sin(Math.PI*step.swing);
      pitch=THREE.MathUtils.lerp(pitch,rear?.04:.05,near.amount);
      paw.position.set(foot.x,MARK+lift,foot.z);
      if(!rear&&u>0){
        // Sitting up she folds the forepaws before her breast, clear of the chin.
        at.set(side*(.0080+.0004*sniff),-.0455,-.0185).applyQuaternion(Q.chest).add(P.chest);at.y+=.0008*sniff;
        foot.lerp(at,u);pitch=THREE.MathUtils.lerp(pitch,.62,u);paw.position.copy(foot);state.planted=false;
      }
      toe.copy(foot);toe.y+=leg.ground;
      limb(leg,toe,pitch,1-u);
    }
    // The tail: a rudder clear of the floor at a run, trailing on it otherwise, a prop when she sits up.
    turn.copy(Q.pelvis);from.copy(J.tail1).sub(J.pelvis).applyQuaternion(Q.pelvis).add(P.pelvis);
    bones.tail1.position.copy(J.tail1).sub(J.pelvis);
    let parent=Q.pelvis,way=0;const base=from.y,back=from.z;
    tail.forEach(({bone,along,length},i)=>{
      way+=length;const w=way/.16,trail=.0022+(base-.0022)*Math.exp(-w*4.2),raised=base*(.92+.30*w)-.010*w*w;
      to.set((Math.sin(TURN*gait.phase-i*.75)*.007*going+Math.sin(w*2.6)*.016*(1-run))*w,Math.max(.0022-.0010*w,THREE.MathUtils.lerp(trail,raised+Math.sin(TURN*gait.phase-i*.8)*.006*w*run,run)),back-way*.985);
      dir.subVectors(to,from).normalize();
      q1.setFromUnitVectors(along,dir);bone.quaternion.copy(inv.copy(parent).invert()).multiply(q1);
      from.addScaledVector(dir,length);turn.copy(q1);parent=turnOf[i].copy(q1);
    });
    for(const [n,k] of [['ear_L',1],['ear_R',-1]])bones[n].quaternion.setFromEuler(E.set(.50*run-.10*u,k*-.35*run,Math.sin(time*6+k)*.07*u-k*.10*run));
    life.update(mouse,u).forEach((v,i)=>{skin.morphTargetInfluences[i]=v;});
    root.updateMatrixWorld(true);
    return {phase:gait.phase,run:gait.run,feet,upright:u,look};
  }
  const foot=v(),turnOf=tail.map(()=>q());
  return {root,update,legs,skin,dispose(){skin.geometry.dispose();skin.material.dispose();assets.map.dispose();assets.normalMap.dispose();skin.skeleton.dispose();}};
}
