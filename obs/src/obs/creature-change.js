// From Curtis to the creature: one body that is bent out of shape, not one that comes out of the other.
//
// One skeleton passes from his real joints to the creature's. The hide begins as his own skin: every point of it
// knows the place of him it was (creature-match.js), lies there in his colours, and is drawn from there to its own
// place as the change reaches it. His own skin is taken over just as it lies, place by place, and nothing of him is cut
// away to show something else. Clothes, hair and what is still his go along with the joints that move beneath them.
// The wounded forearm goes first and his face last; its eyes, nose and mouth pass into the ones they become.
import {SHOULDER} from './figure-size.js';
import * as THREE from 'three';
import {prepareFloorPose} from '../../../3D/studies/curtis-infection/floor-pose.js';
import {CHANGED_AT,ease,filmTime,incidentFrame,screenTime} from './curtis-incident.js';
import {v,basis} from './creature-model.js';
import {SCALE,turnTo} from './creature-motion.js';
import {clutchInjury,HANDS} from './curtis-pain.js';
import {setHeldHandFit} from './cup-hand-fit.js';
import {mixHand,poseHeldHand} from './held-hand.js';
import {armPose,contactArm,moveArm} from './arm-ik.js';
import {updateMiloNeck} from './milo-neck.js';
import {updateMiloBandage} from './milo-bandage.js';
import {finishPreparationSteps} from './background-preparation.js';
import {Nearest,flat,followNeck,hisSkin,matches} from './creature-match.js';

const {lerp,clamp,smoothstep}=THREE.MathUtils;
// The scan in the sculpt (studies/curtis-creature/head.py): scale, centre, place, pitch.
const SCAN={scale:.093,centre:v(-.11,1.4,.2),place:v(0,1.60,.90),turn:turnTo(Math.PI/20)};
const HUMAN_HEAD=.055;

// When the change reaches each joint, on the film's phase clock (0 to 2).
const FRONT={
  R_wrist:.34,R_elbow:.22,R_shoulder:.62,R_clavicle:.92,chest:1.08,spine2:1.14,spine1:1.22,pelvis:1.28,
  R_hip:1.32,R_knee:1.42,R_ankle:1.50,L_hip:1.36,L_knee:1.46,L_ankle:1.52,
  L_clavicle:1.18,L_shoulder:1.30,L_elbow:1.40,L_wrist:1.48,neck:1.04,throat:1.08,head:1.30
};
// The film's phase slows down to its end; the skin has a clock that goes on evenly from LATE, and his face the whole of the
// shot of it to change in. CHANGED_AT: when nothing of him is left.
const LATE=10.9,PACE=.53,DONE=2.44;
export {CHANGED_AT};
const skinClock=(phi,t)=>t<LATE?phi:incidentFrame(LATE).phase+PACE*(t-LATE);
// How long a place takes from his form to its own: his face longest.
const SPAN=[.46,.62];
const UNDER_SLEEVE=.36;
// The shirts give way a little after the skin they cover has begun to swell.
const SHIRT_HOLDS=.13;
const frontOf=name=>FRONT[name]??(/^R_(f|t)/.test(name)?.46+(name.endsWith('b')?.05:name.endsWith('c')?.10:0):
  /^L_(f|t)/.test(name)?1.50:name==='R_ball'?1.50:name==='L_ball'?1.52:FRONT.head);
// Round the back of the skull first; the mouth and eyes are the last of him.
const headFront=(y,z)=>1.36+.30*smoothstep(z,-.8,2.1)+.06*(1-smoothstep(y,.6,3.2));
// His hair is drawn into the scalp while the plates come up under it, his beard before his jaw goes.
const HAIR_GOES=[1.40,1.78],BEARD_GOES=[1.36,1.62];
// He screws up his eyes as it comes to his face; what opens again is not his.
const squeeze=phi=>ease(1.02,1.18,phi);
const EYES_OPEN=[2.22,2.38],MOUTH_OPENS=[1.78,2.22];
// It comes in beats, by the clock of the screen: with each of them the pain shoots through him and the flesh swells a step
// further, and between them it hardly moves. The first six are the arm's, before the picture draws back from it.
const BEATS=[13.90,14.55,15.20,15.85,16.50,17.15,17.90,18.45,19.00,19.50,20.00,20.50,21.00,21.50,22.00,22.45,22.90,23.35];
const spasm=s=>BEATS.reduce((sum,at)=>sum+ease(at,at+.09,s)*(1-ease(at+.12,at+.46,s)),0);
const AT_BEATS=BEATS.map(s=>{const t=filmTime(s),{phase:phi}=incidentFrame(t);return {phi,skin:skinClock(phi,t)};});
// A value that runs on evenly (as it is at `s`), taken from beat to beat in surges instead.
function surging(s,what,even){
  let i=BEATS.length-1;while(i>=0&&BEATS[i]>s)i--;if(i<0||i===BEATS.length-1)return even;
  const u=(s-BEATS[i])/(BEATS[i+1]-BEATS[i]);return lerp(AT_BEATS[i][what],AT_BEATS[i+1][what],.28*u+.72*ease(0,.52,u));
}
// The bad arm is for a while more than it will be: swollen tight, before it sets.
const bloated=(clock,ache)=>1+.20*smoothstep(clock,.24,.50)*(1-smoothstep(clock,.80,1.12))+.09*ache*smoothstep(clock,.05,.25)*(1-smoothstep(clock,1.0,1.5));

const phase={value:0};
const NOISE=`float changeHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  float changeNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(changeHash(i),changeHash(i+vec3(1,0,0)),f.x),mix(changeHash(i+vec3(0,1,0)),changeHash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(changeHash(i+vec3(0,0,1)),changeHash(i+vec3(1,0,1)),f.x),mix(changeHash(i+vec3(0,1,1)),changeHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  // The skin flushes and its veins stand out as the change comes to it: the same on him and on what he turns into.
  vec3 changeStrain(vec3 colour,vec3 p,float age,float done){
    float near=smoothstep(-.24,.02,age)*(1.-smoothstep(.45,1.,done)),blood=changeNoise(p*13.),vein=pow(1.-abs(2.*changeNoise(p*vec3(64.,31.,64.))-1.),12.)*smoothstep(.45,.75,changeNoise(p*21.+4.));
    return mix(colour,colour*vec3(.86,.62,.60),near*(.25+.45*blood))*(1.-.30*vein*near);}`;
// Boils: they come up under his skin one beside the other, fill, sink back and come up elsewhere, and what
// they leave behind is less and less his face. The same on him and on what takes over from him: by the place in the skin and
// the time until the change reaches it. Returns the height in metres, and how ripe it is.
const BOILS=`vec2 changeBoils(vec3 p,float age){
    float on=smoothstep(-.24,-.04,age)*(1.-smoothstep(.44,.62,age));if(on<=0.)return vec2(0.);
    float high=0.,ripe=0.;
    for(int layer=0;layer<2;layer++){
      float size=layer==0?.027:.0125;vec3 q=p/size+float(layer)*7.3,cell=floor(q),way=step(.5,q-cell)*2.-1.;
      // (none reaches further than .64 from a middle that lies .18 off its cell's: the cell itself and the nearer neighbours will do)
      for(int k8=0;k8<8;k8++){
        vec3 c=cell+way*vec3(k8&1,(k8>>1)&1,(k8>>2)&1);float a=changeHash(c),life=.15+.13*changeHash(c+19.7),turn=(age+.34)/life-a,k=floor(turn),u=turn-k,b=changeHash(c+k*3.1+5.);
        if(k<0.||b>.74)continue;
        vec3 at=c+.5+.36*(vec3(changeHash(c+k+1.3),changeHash(c+k+2.7),changeHash(c+k+4.1))-.5);
        float r=.32+.32*fract(b*7.7),d=length(q-at)/r;if(d>=1.)continue;
        float swell=smoothstep(0.,.45,u)*(1.-smoothstep(.70,1.,u)),dome=(1.-d*d)*sqrt(1.-d*d),h=dome*swell*r*size*.85;
        if(h>high){high=h;ripe=swell*smoothstep(.42,.95,dome);}
      }
    }
    return vec2(high,ripe)*on;
  }`;
// (the skin between them red and tight, their heads pale and wet)
const BOIL_COLOUR=`if(vBoil>0.){vec2 boil=changeBoils(vChange.xyz,vBoilAge)*vBoil;boilHigh=boil.x;boilRipe=boil.y;
    float sore=smoothstep(-.24,.05,vBoilAge)*(1.-smoothstep(.40,.62,vBoilAge))*vBoil;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.16,.68,.60),sore*(.25+.75*smoothstep(0.,.0016,boilHigh)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.33,.155),boilRipe*boilRipe*.80);}`;
const BOIL_GLOSS='roughnessFactor=mix(roughnessFactor,.27,clamp(boilHigh*420.,0.,1.));';
const BOIL_RELIEF=`#include <normal_fragment_maps>
    if(vBoil>0.){vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition),rx=cross(sy,normal),ry=cross(normal,sx);float det=dot(sx,rx)*faceDirection;
      vec3 slope=sign(det)*(dFdx(boilHigh)*rx+dFdy(boilHigh)*ry);normal=normalize(abs(det)*normal+clamp(slope,-abs(det)*2.,abs(det)*2.));}`;
const BOIL_FACE=p=>`smoothstep(-.80,-.35,${p}.y)*max(smoothstep(-.6,.4,${p}.z),smoothstep(1.2,2.0,${p}.y))`; // (face and scalp, not the neck; in the units of his head)
// (the rest of him all over, but for the neck, that is drawn out long; in metres)
const BOIL_BODY=p=>`(1.-smoothstep(1.43,1.50,${p}.y))`;
const ROWS=`uniform highp sampler2D changeBones;uniform float changePhase;attribute vec4 changeAt;varying vec4 vChange;
  mat4 changeRow(float k){int y=int(k+.5);return mat4(texelFetch(changeBones,ivec2(0,y),0),texelFetch(changeBones,ivec2(1,y),0),texelFetch(changeBones,ivec2(2,y),0),texelFetch(changeBones,ivec2(3,y),0));}\n`;
function patched(material,name,edit){
  const before=material.onBeforeCompile,wasKey=material.customProgramCacheKey.call(material);
  material.onBeforeCompile=function(shader,...rest){before.call(this,shader,...rest);shader.uniforms.changePhase=phase;edit(shader);};
  material.customProgramCacheKey=()=>wasKey+'-change-'+name;material.needsUpdate=true;return material;
}
// What is his: it goes with the joints that move under it, and is given up where the change has come.
// kind: 'skin', 'cloth' (which tears) or 'hair' (sink: the point it is drawn towards, how much of it is left, from when to when)
function patchHis(material,{kind,into,back,bones,sink=null,boils=false}){
  return patched(material,`his-${kind}${sink?'-sinks':''}${boils?'-boils-'+boils:''}`,shader=>{
    Object.assign(shader.uniforms,{changeBones:bones,hisInto:into,hisBack:back});if(sink)Object.assign(shader.uniforms,{sinkTo:{value:sink.to},sinkWhen:{value:new THREE.Vector3(...sink.when,sink.left)}});
    shader.vertexShader=ROWS+`uniform mat4 hisInto,hisBack;attribute vec4 carryBones,carryWeights;${sink?'uniform vec3 sinkTo,sinkWhen;':''}${boils?'varying float vBoil,vBoilAge;'+NOISE+BOILS:''}\n`+shader.vertexShader
      .replace('#include <defaultnormal_vertex>',`mat4 changeCarry=mat4(1.);vec3 objectNormal_=objectNormal;
        if(changePhase>0.){changeCarry=mat4(0.);for(int k=0;k<4;k++)if(carryWeights[k]>0.)changeCarry+=carryWeights[k]*changeRow(carryBones[k]);changeCarry=hisBack*changeCarry*hisInto;
          objectNormal=normalize(mat3(changeCarry)*objectNormal);}
        #include <defaultnormal_vertex>`)
      .replace('#include <project_vertex>',`${sink?'transformed=mix(transformed,sinkTo+(transformed-sinkTo)*sinkWhen.z,smoothstep(sinkWhen.x,sinkWhen.y,changePhase));':''}
        ${boils?`vBoil=changePhase>0.?${boils==='face'?BOIL_FACE('position'):BOIL_BODY('position')}:0.;vBoilAge=changePhase-changeAt.w;if(vBoil>0.)transformed+=objectNormal_*changeBoils(changeAt.xyz,vBoilAge).x*vBoil/${boils==='face'?HUMAN_HEAD:'1.'};`:''}
        if(changePhase>0.)transformed=(changeCarry*vec4(transformed,1.)).xyz;
        vChange=vec4(changeAt.xyz,changePhase-changeAt.w);
        #include <project_vertex>`);
    shader.fragmentShader=`varying vec4 vChange;${NOISE}${boils?'varying float vBoil,vBoilAge;float boilHigh=0.,boilRipe=0.;'+BOILS:''}\n`+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      ${kind==='cloth'?'if(vChange.w>.11*(changeNoise(vChange.xyz*22.)-.5)+.05*(changeNoise(vChange.xyz*70.)-.5))discard;':kind==='skin'?'if(vChange.w>.012)discard;':''}
    `);
    if(kind==='skin')shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`diffuseColor.rgb=changeStrain(diffuseColor.rgb,vChange.xyz,vChange.w,0.);${boils?BOIL_GLOSS:''}\n#include <lights_physical_fragment>`);
    if(boils)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+BOIL_COLOUR).replace('#include <normal_fragment_maps>',BOIL_RELIEF);
  });
}
// What it becomes: first where he was, in his colours.
function patchIts(material,{bones,back,face,headRow}){
  return patched(material,'its',shader=>{
    Object.assign(shader.uniforms,{changeBones:bones,changeBack:back,hisFace:face});
    shader.vertexShader=ROWS+`uniform mat4 changeBack;uniform vec2 hisFace;attribute vec3 hisPosition,hisNormal,hisBlink,hisJaw;attribute vec4 hisBones,hisWeights,hisTone;varying vec4 vHis;varying float vDone,vBoil,vBoilAge;${NOISE}${BOILS}\n`+shader.vertexShader
      .replace('#include <defaultnormal_vertex>',`
        float changeSpan=mix(${SPAN[0].toFixed(2)},${SPAN[1].toFixed(2)},smoothstep(1.16,1.36,changeAt.w)),changeDone=smoothstep(0.,1.,(changePhase-changeAt.w)/min(changeSpan,${DONE.toFixed(2)}-changeAt.w));vec3 changeFrom=vec3(0.);
        vDone=changeDone;vHis=hisTone;vBoil=changeDone<1.?hisTone.a*(hisBones.x>${(headRow-.5).toFixed(1)}?${BOIL_FACE('hisPosition')}:${BOIL_BODY('hisPosition')}):0.;vBoilAge=vChange.w<0.?vChange.w:vChange.w*.62/changeSpan;vChange=vec4(changeAt.xyz,changePhase-changeAt.w);
        if(changeDone<1.){
          vec4 at=vec4(hisPosition+hisBlink*hisFace.x+hisJaw*hisFace.y,1.),was=vec4(0.),now=vec4(0.);vec3 wasNormal=vec3(0.),nowNormal=vec3(0.);
          for(int k=0;k<4;k++){float w=hisWeights[k];if(w>0.){mat4 m=changeRow(hisBones[k]);was+=w*(m*at);wasNormal+=w*(mat3(m)*hisNormal);}}
          for(int k=0;k<4;k++){float w=skinWeight[k];if(w>0.){mat4 m=changeRow(skinIndex[k]);now+=w*(m*was);nowNormal+=w*(mat3(m)*normalize(wasNormal));}}
          changeFrom=(changeBack*now).xyz;
          objectNormal=normalize(mix(normalize(mat3(changeBack)*nowNormal),normalize(objectNormal),changeDone));
        }
        #include <defaultnormal_vertex>`)
      .replace('#include <project_vertex>',`if(changeDone<1.){transformed=mix(changeFrom,transformed,changeDone);if(vBoil>0.)transformed+=objectNormal*changeBoils(changeAt.xyz,vBoilAge).x*vBoil/${SCALE.toFixed(3)};}
        #include <project_vertex>
        // (under the cloth he still wears, until it swells out of it)
        if(changeDone<1.){vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-.022*(1.-changeDone)*(1.-changeDone),1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`);
    const inline=(name,edit)=>{shader.fragmentShader=shader.fragmentShader.replace(`#include <${name}>`,edit(THREE.ShaderChunk[name]));};
    shader.fragmentShader=`varying vec4 vChange;varying vec4 vHis;varying float vDone,vBoil,vBoilAge;float changeOwn=1.,boilHigh=0.,boilRipe=0.;${NOISE}${BOILS}\n`+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vChange.w<-.03)discard;')
      // The hide's own colour soaks through in patches, from pore to pore.
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(vDone<1.){float patch_=changeNoise(vChange.xyz*30.)*.6+changeNoise(vChange.xyz*95.)*.4;changeOwn=mix(1.,smoothstep(patch_*.6,patch_*.6+.4,vDone),vHis.a);
          diffuseColor.rgb=mix(vHis.rgb,diffuseColor.rgb,changeOwn);
          ${BOIL_COLOUR}}`)
      .replace('#include <lights_physical_fragment>',`if(vDone<1.){diffuseColor.rgb=mix(diffuseColor.rgb,changeStrain(diffuseColor.rgb,vChange.xyz,vChange.w,vDone),vHis.a);roughnessFactor=mix(.60,roughnessFactor,changeOwn);${BOIL_GLOSS}}
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        material.clearcoat*=changeOwn;
        #endif`);
    // While it is his skin the lamps light it as they light him (copyMaterial in milo-toon.js).
    shader.fragmentShader=shader.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',`
      vec3 changeLamp=totalDiffuse/max(diffuseColor.rgb*(1.-metalnessFactor),vec3(.0001));
      float changeLevel=max(dot(changeLamp,vec3(.2126,.7152,.0722)),.0001),changeHeld=mix(1.16*(1.-exp(-.82*changeLevel))/changeLevel,1.,changeOwn);
      vec3 outgoingLight=totalDiffuse*changeHeld+totalSpecular*mix(changeHeld,1.,.35)+totalEmissiveRadiance;`);
    // His skin has neither the hide's pores nor the shade in its folds.
    inline('normal_fragment_maps',chunk=>BOIL_RELIEF.replace('#include <normal_fragment_maps>',()=>chunk.replace('mapN.xy *= normalScale;','mapN.xy *= normalScale*changeOwn;')));
    inline('aomap_fragment',chunk=>chunk.replace(/float ambientOcclusion = [^;]+;/,all=>all+'\nambientOcclusion=mix(1.,ambientOcclusion,changeOwn);'));
  });
}

// xyz places the pattern in the skin, w is the moment the change arrives.
function mark(geometry,at,pattern=flat(geometry.attributes.position)){
  const {position}=geometry.attributes,data=new Float32Array(position.count*4),p=v();
  for(let i=0;i<position.count;i++){p.fromBufferAttribute(position,i);data.set([pattern[i*3],pattern[i*3+1],pattern[i*3+2],at(i,p)],i*4);}
  geometry.setAttribute('changeAt',new THREE.BufferAttribute(data,4));
}
function byWeights(mesh,when){
  const {skinIndex,skinWeight}=mesh.geometry.attributes,times=mesh.skeleton.bones.map(b=>when(b.name)),bones=flat(skinIndex),weights=flat(skinWeight);
  return i=>{let sum=0,w=0;for(let k=0;k<4;k++){const x=weights[i*4+k];sum+=x*times[bones[i*4+k]];w+=x;}return sum/w;};
}
// The rescued body rig names its bones after the viewer's left and right.
const humanName=n=>{
  const m=n.match(/^Milo skin ([LR])[_ ](?:held )?(arm|elbow|hand|leg|knee|boot|finger|thumb|wrist|fore)(\d*)[_ ]?(\d*)/);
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
const FIST={height:.10,pitch:-.75};
// Where the palm lies on his thigh: how far above the knee, how far off the bone, how far the fingers turn inward,
// and the middle of the palm in the hand's own frame.
const BRACE={down:.10,rise:.086,inward:.35,palm:[0,-.075,-.022]};
function skullMiddle(head){
  const [a,b]=head.userData.eyes??[],at=a&&b?a.position.clone().lerp(b.position,.5):v(0,1.6,1.7);return at.add(v(0,.45,-1.55));
}
// In steps, for a cabin that goes on moving meanwhile (background-preparation.js).
export const createCurtisChange=(root,actor)=>finishPreparationSteps(createCurtisChangeSteps(root,actor));
export function* createCurtisChangeSteps(root,actor){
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

  // ---- his face and the scan it shares with the creature's
  const scan=(at)=>at.clone().sub(SCAN.place).applyQuaternion(SCAN.turn.clone().invert()).divideScalar(SCAN.scale).add(SCAN.centre);
  const forward=(head.userData.faceForward??0)/HUMAN_HEAD;
  // The same place on his own head, which is a size smaller than the scan.
  const onHim=p=>head.userData.fromScan?.(p)??p.add(v(0,0,forward)),smaller=head.userData.scanSize??1;

  // ---- his joints, in the sculpt's space
  const hinge=turnTo(Math.PI/2),near=(list,from)=>list.slice().sort((a,b)=>a.at.distanceTo(from)-b.at.distanceTo(from));
  const limbs=[['R',right,legs.find(l=>l.side<0)],['L',left,legs.find(l=>l.side>0)]];
  const hands={};
  for(const [s,arm] of limbs){
    // Pair the fingers from the thumb outwards; the two hands count differently.
    const his=near(arm.fingers.map(f=>({f,at:world(f)})),world(arm.thumb)),its=near(['f0','f1','f2','f3'].map(f=>({f,at:c.rest[s+'_'+f+'a']})),c.rest[s+'_ta']);
    hands[s]=his.slice(0,4).map((h,i)=>[s+'_'+its[i].f,arm.held?.fingers[arm.fingers.indexOf(h.f)]??[h.f,...h.f.userData.links]]);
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
      const [,knuckle,end]=arm.held?.thumb??[null,arm.thumb,arm.thumb.userData.ip];
      P[S+'ta']=into(knuckle);D[S+'ta']=palm(knuckle);P[S+'tb']=into(end);D[S+'tb']=palm(end);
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

  // His good hand on his thigh, above the knee, as he goes down: the weight of him on it.
  const thigh=legs.find(l=>l.side>0);
  function braceOnThigh(){
    root.updateMatrixWorld(true);
    const into=o=>body.worldToLocal(world(o)),hip=into(thigh.leg),knee=into(thigh.knee),along=knee.clone().sub(hip).normalize();
    const out=v(.30,1,.55).addScaledVector(along,-v(.30,1,.55).dot(along)).normalize(),{down,rise,inward,palm}=BRACE;
    const fingers=along.clone().multiplyScalar(Math.cos(inward)).addScaledVector(along.clone().cross(out).normalize(),Math.sin(inward)).normalize();
    const y=fingers.clone().negate(),turned=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(out),y,out));
    return contactArm(left,knee.clone().addScaledVector(along,-down).addScaledVector(out,rise).sub(v(...palm).applyQuaternion(turned)),turned,v(1,-.35,-.35),chest);
  }

  // ---- the pose
  function man(phi,t,{grip,clock=t,agony=0,shout=0,swell=0,tear=0}){
    // The floor solver works round the origin, so take him off the deck for it.
    const deck=root.parent;root.parent=null;
    for(const [o,p,q,s] of rest){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s);}
    const settle=smoothstep(phi,.2,.95),down=smoothstep(phi,.2,.85),ache=spasm(clock);
    right.arm.rotation.set(-.25,0,-.42);right.elbow.rotation.set(-.85+settle*.2,settle*.12,-settle*.17);
    head.rotation.set(.10+Math.min(phi,1)*.09-smoothstep(phi,1.45,1.9)*.9+.20*ache*down,-.26+.10*Math.sin(clock*9)*ache,-.05);
    leanSpine(root,smoothstep(phi,.22,1)*(.32-down*.19)+.05*ache*Math.sin(clock*23),down*.40+.14*ache,down*.80);
    // The floor pose has the legs and the fists; the arms go down to it here, each
    // joint within what it can do. (Both hands have changed before they would need
    // the exact contact.)
    const free=arms.map(armPose),fists=joints.map(o=>o.quaternion.clone()),reach=smoothstep(phi,.2,.46),spread=Math.max(0,phi-1),second=smoothstep(spread,.22,.88)*down;
    floor.apply(down,spread,null,false);
    if(reach<1)joints.forEach((o,i)=>o.quaternion.copy(fists[i].slerp(o.quaternion,reach)));
    const ground=(rig,x,y,z,pitch,pole)=>contactArm(rig,v(x,y,z).sub(body.position),turnTo(pitch),pole,chest);
    moveArm(right,free[arms.indexOf(right)],ground(right,-.46,FIST.height,.72,FIST.pitch,v(-1.1,-.75,.65)),down);
    moveArm(left,free[arms.indexOf(left)],braceOnThigh(),reach);
    if(second>0)moveArm(left,armPose(left),ground(left,.44,FIST.height,.68,FIST.pitch,v(1.1,-.75,.65)),second);
    setHeldHandFit(root,0);poseHeldHand(right,HANDS.cramp);poseHeldHand(left,mixHand(HANDS.brace,HANDS.fist,second));
    // Bent over the arm he goes down with it: pass from one to the other. (The arm itself falls first, by its own weight.)
    const leave=1-grip,fall=smoothstep(phi,.10,.42);
    if(leave<1){
      const next=leave?rest.map(([o])=>[o,o.position.clone(),o.quaternion.clone()]):[],reached=arms.map(armPose);
      clutchInjury(root,t,1,{onset:true,clock,agony,shout,swell,tear});
      const held=arms.map(armPose);
      for(const [o,p,q] of next){o.position.lerp(p,leave);o.quaternion.slerp(q,leave);}
      if(leave||fall)arms.forEach((rig,i)=>moveArm(rig,held[i],reached[i],rig===right?Math.max(leave,fall):leave));
    }
    root.userData.updateWristTwists?.();
    root.parent=deck;
  }

  // ---- the skeleton on its way from his joints to the creature's. e: how far each joint has moved, g: how far it has grown.
  const facial=/^(jaw|sneer|throat|[RL]_(up|low|brow|cheek))$/,NONE=Object.fromEntries(c.order.map(n=>[n,0]));
  const standing=()=>({P:Object.fromEntries(c.order.map(n=>[n,c.P[n].clone()])),D:Object.fromEntries(c.order.map(n=>[n,c.D[n].clone()]))});
  function fit(human,goal,e,g,{trunk=0,ache=0,shut=1,lids=null,bloat=1}={}){
    const R=c.rest,F=human.P;
    for(const n of c.order){
      if(facial.test(n))continue;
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
      if(facial.test(n)||!F[n])continue;
      const to=c.next[n],swell=1+.10*ache*4*g[n]*(1-g[n]),slim=lerp(thin[n]??.6,1,g[n])*swell*(/^R_(elbow|wrist)$/.test(n)?bloat:/^R_(shoulder|f|t)/.test(n)?1+(bloat-1)*.45:1);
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
    const back=goal.D.head.clone().invert();
    for(const n of c.order){
      if(!facial.test(n))continue;
      const parent=n==='throat'?'neck':'head';
      const offset=goal.P[n].clone().sub(goal.P[parent]).applyQuaternion(goal.D[parent].clone().invert());
      const s=parent==='head'?size:c.girth.neck.x;
      c.P[n].copy(offset.multiplyScalar(s)).applyQuaternion(c.D[parent]).add(c.P[parent]);
      const own=(parent==='head'?back:goal.D.neck.clone().invert()).clone().multiply(goal.D[n]);
      if(n==='jaw')own.slerp(turnTo(-.34),shut);
      if(lids!=null&&/_(up|low)$/.test(n))own.slerp(turnTo(/_up$/.test(n)?.60*(n[0]==='L'?1:.92):-.17),lids);
      c.D[n].copy(c.D[parent]).multiply(own);c.girth[n].set(s,s,s);c.stretch[n]=s;
    }
  }

  // ---- every point of the hide, and what of him it was
  const {body:hide}=c,skeletonOrder=hide.skeleton.bones.map(b=>b.name),face=head.userData.face,joinedBones=bodySkin?.skeleton.bones??[];
  const ROW={moved:0,rest:skeletonOrder.length,body:2*skeletonOrder.length,head:2*skeletonOrder.length+joinedBones.length},rows=ROW.head+1;
  const palette=new THREE.DataTexture(new Float32Array(rows*16),4,rows,THREE.RGBAFormat,THREE.FloatType);
  const bones={value:palette},onFace={value:new THREE.Vector2()},into=new THREE.Matrix4(),m=new THREE.Matrix4(),before={};
  const row=(k,matrix)=>matrix.toArray(palette.image.data,k*16);
  const own=c.data?.match&&matches(c.data.match,hide.geometry,bodySkin?.geometry,face?.geometry)?c.data.match:null;
  // Where he lies, as he is; where his joints would carry the hide; and how far they have moved it since.
  function palettes(){
    into.copy(c.group.matrixWorld).invert();
    joinedBones.forEach((b,i)=>row(ROW.body+i,m.multiplyMatrices(into,b.matrixWorld).multiply(bodySkin.skeleton.boneInverses[i])));
    row(ROW.head,m.multiplyMatrices(into,(face??head).matrixWorld));
  }
  const settled=()=>skeletonOrder.forEach((n,i)=>row(ROW.rest+i,c.matrix(n,before[n]??=new THREE.Matrix4())));
  const moved=()=>{skeletonOrder.forEach((n,i)=>row(ROW.moved+i,c.matrix(n,m).multiply(before[n].clone().invert())));palette.needsUpdate=true;};
  const still=()=>{m.identity();skeletonOrder.forEach((n,i)=>row(ROW.moved+i,m));palette.needsUpdate=true;};

  const toggles=[],carried=[];let neck=[];
  // Both on his joints, he standing with his arms a little off his sides, before anything has begun.
  function stand(){
    man(0,0,{grip:0});updateMiloNeck(root,{attached:true});root.updateMatrixWorld(true);const human=his(),goal=standing();fit(human,goal,NONE,NONE,{lids:1});return human;
  }
  // (a skin of his own first: the fit of his hands keeps the one it finds, and puts it back)
  root.traverse(mesh=>{if(mesh.isMesh&&(mesh.isSkinnedMesh||mesh===face))mesh.geometry=mesh.geometry.clone();});
  {
    stand();palettes();settled();still();
    const g=hide.geometry,{pattern,neck:onNeck}=hisSkin(own,g,{body:bodySkin?.geometry,index:(bodySkin?.userData.wholeBody??bodySkin?.geometry.index)?.array,face:face?.geometry},ROW);neck=onNeck;yield;
    const names=skeletonOrder,B4=flat(g.attributes.skinIndex),W4=flat(g.attributes.skinWeight),rest3=flat(g.attributes.position),ofFace=/^(head|jaw|sneer|[RL]_(up|low|brow|cheek))$/;
    // (its flesh climbs into the sleeve ahead of the change there: his arm is not to part at the elbow)
    const weights=byWeights(hide,n=>n==='R_shoulder'?UNDER_SLEEVE:frontOf(n));
    const when=(i,p)=>{
      let share=0;for(let k=0;k<4;k++)if(ofFace.test(names[B4[i*4+k]]))share+=W4[i*4+k];
      if(!share)return weights(i);
      // The nape joins the hump behind his skull, so it goes with the neck.
      // (told by where it is on him, if that is known: the creature's own jaw hangs open)
      const at=g.attributes.hisBones.getX(i)===ROW.head?p.fromBufferAttribute(g.attributes.hisPosition,i).setZ(p.z-forward):scan(p),front=smoothstep(at.z,-1.9,-.7)*smoothstep(at.y,-.95,-.15);
      return lerp(FRONT.neck+.04,headFront(at.y,at.z),share*front);
    };
    mark(g,when,pattern);
    // ---- where each of them lies now, on him
    const {hisPosition,hisBones,hisWeights,changeAt}=g.attributes,n=rest3.length/3,lies=new Float32Array(n*3),M=Array.from({length:rows},(_,k)=>new THREE.Matrix4().fromArray(palette.image.data,k*16)),p=v(),q=v();
    for(let i=0;i<n;i++){q.set(0,0,0);for(let k=0;k<4;k++){const w=hisWeights.getComponent(i,k);if(w)q.addScaledVector(p.fromBufferAttribute(hisPosition,i).applyMatrix4(M[hisBones.getComponent(i,k)]),w);}lies.set([q.x,q.y,q.z],i*3);}
    const main=new Uint8Array(n);for(let i=0;i<n;i++){let b=0;for(let k=1;k<4;k++)if(W4[i*4+k]>W4[i*4+b])b=k;main[i]=B4[i*4+b];}
    const limb=names.map(name=>/^([RL])_(shoulder|elbow|wrist|f|t)/.exec(name)?.[1]??'');
    // which points of the hide count for what: his arms, and all but them (by the shoulder either will do)
    const only=test=>Uint8Array.from(main,m=>test(limb[m],names[m])?1:0),trunkish=only((side,name)=>!side||/shoulder/.test(name)),plain=only(side=>!side),arm={R:only(side=>side==='R'),L:only(side=>side==='L')},upper={R:only(side=>side==='R'||!side),L:only(side=>side==='L'||!side)};
    // (cloth lies a finger off the skin and wants no more than its neighbourhood)
    const near=new Nearest(lies),about=new Nearest(lies,.03,i=>i%5===0);yield;
    const carry=(mesh,find,late=0)=>{
      const count=mesh.geometry.attributes.position.count,B=new Float32Array(count*4),W=new Float32Array(count*4),at=new Float32Array(count);
      for(let i=0;i<count;i++){const j=find(i);for(let k=0;k<4;k++){B[i*4+k]=B4[j*4+k];W[i*4+k]=W4[j*4+k];}at[i]=changeAt.getW(j)+late;}
      mesh.geometry.setAttribute('carryBones',new THREE.BufferAttribute(B,4));mesh.geometry.setAttribute('carryWeights',new THREE.BufferAttribute(W,4));return at;
    };
    const skull=names.indexOf('head'),rigid=(mesh,at)=>{
      const count=mesh.geometry.attributes.position.count,B=new Float32Array(count*4),W=new Float32Array(count*4);for(let i=0;i<count;i++){B[i*4]=skull;W[i*4]=1;}
      mesh.geometry.setAttribute('carryBones',new THREE.BufferAttribute(B,4));mesh.geometry.setAttribute('carryWeights',new THREE.BufferAttribute(W,4));mark(mesh.geometry,()=>at);
    };
    // ---- his own things, each with a skin of its own (the cabin's other figures keep the originals)
    const inHead=o=>{for(let up=o;up;up=up.parent)if(up===head)return true;return false;};
    const ofHis=[],ofIts=[];root.traverse(o=>{if(o.isMesh)ofHis.push(o);});c.group.traverse(o=>{if(o.isMesh)ofIts.push(o);});
    const takeOver=mesh=>{
      const standard=!Array.isArray(mesh.material)&&mesh.material.isMeshStandardMaterial;
      const take=options=>{const own=mesh.material.clone(),source=mesh.material;own.onBeforeCompile=source.onBeforeCompile;own.customProgramCacheKey=()=>source.customProgramCacheKey();
        const place={value:new THREE.Matrix4()},home={value:new THREE.Matrix4()};mesh.material=patchHis(own,{into:place,back:home,bones,...options});carried.push([mesh,place,home]);
        mesh.frustumCulled=false;};                           // (it is drawn where the joints have taken it, not where it hangs)
      if(mesh.isSkinnedMesh&&standard&&mesh.parent?.name!=='Laced combat boot'){
        mesh.skeleton.update();mesh.updateWorldMatrix(true,false);
        const skin=mesh===bodySkin,hung=flat(mesh.geometry.attributes.skinIndex),much=flat(mesh.geometry.attributes.skinWeight),most=i=>{let b=0;for(let k=1;k<4;k++)if(much[i*4+k]>much[i*4+b])b=k;return hung[i*4+b];};
        // (an arm to its own arm, though it hangs by his thigh; only by the shoulder may it be the trunk's)
        const part=mesh.skeleton.bones.map(b=>/^([RL])_(shoulder|elbow|wrist|f|t)/.exec(humanName(b.name)));
        const time=carry(mesh,i=>{
          mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).applyMatrix4(into);const [,s='',joint='']=part[most(i)]??[];
          const of=!s?trunkish:joint==='shoulder'?upper[s]:arm[s];
          return Math.max(0,(skin?near:about).find(p.x,p.y,p.z,of));
        },/shirt/i.test(mesh.name)?SHIRT_HOLDS:/trouser/i.test(mesh.name)?.08:0);
        mark(mesh.geometry,mesh===bandage?()=>.13:i=>time[i]);take(skin?{kind:'skin',boils:'body'}:{kind:'cloth'});
      }else if(mesh===face){
        mesh.updateWorldMatrix(true,false);const blink=mesh.geometry.morphAttributes.position?.[0]?.array,a=mesh.geometry.attributes.position.array;
        const time=carry(mesh,i=>{p.fromArray(a,i*3);if(blink)p.add(q.fromArray(blink,i*3));p.applyMatrix4(mesh.matrixWorld).applyMatrix4(into);return Math.max(0,near.find(p.x,p.y,p.z,plain));});
        mark(mesh.geometry,i=>time[i],mesh.geometry.attributes.position.array.map(x=>x*HUMAN_HEAD));take({kind:'skin',boils:'face'});
      }else if(inHead(mesh)&&standard&&!mesh.isInstancedMesh){
        // his eyes go when the lids are shut over them; hair and beard sink in where they grow
        const hair=/hair/i.test(mesh.name),beard=/beard/i.test(mesh.name);
        if(!hair&&!beard){mesh.geometry=mesh.geometry.clone();rigid(mesh,9);take({kind:'rigid'});toggles.push([mesh,FRONT.head-.02]);return;}
        mesh.geometry=mesh.geometry.clone();rigid(mesh,9);mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox;
        const to=hair?skullMiddle(head):box.getCenter(v()).add(v(0,0,-.9));
        const when=hair?HAIR_GOES:BEARD_GOES;take({kind:'hair',sink:{to,when,left:hair?.42:.62}});toggles.push([mesh,when[1]]);
      }else{
        let at=1.46;for(let up=mesh;up;up=up.parent){
          if(up===right.elbow)at=.2;else if(up===left.elbow)at=1.40;else if(up===head)at=FRONT.head-.02;
          else{const leg=legs.find(l=>l.boot===up);if(leg)at=leg.side<0?1.50:1.52;}
        }
        toggles.push([mesh,at]);
      }
    };
    for(const mesh of ofHis){takeOver(mesh);if(mesh.isSkinnedMesh||mesh===face)yield;}
    // ---- what the creature has besides its skin
    const change=new Map(),its=material=>{if(!change.has(material)){change.set(material,true);patchIts(material,{bones,back:{value:new THREE.Matrix4()},face:onFace,headRow:ROW.head});}};
    const middle=v(0,1.52,.90),restNear=new Nearest(rest3,.03);
    for(const mesh of ofIts){
      its(mesh.material);if(mesh===hide)continue;
      const geometry=mesh.geometry,a=geometry.attributes,count=a.position.count,make=k=>new Float32Array(count*k),out={hisPosition:make(3),hisNormal:make(3),hisBones:make(4),hisWeights:make(4),hisTone:make(4),hisBlink:make(3),hisJaw:make(3)},times=new Float32Array(count);
      const cloth=mesh.material===c.materials.rags,tuft=mesh.material===c.materials.hair||mesh.material===c.materials.threads,up=a.normal?flat(a.normal):null;
      for(let i=0;i<count;i++){
        p.fromBufferAttribute(a.position,i);
        if(cloth||tuft){
          // on the skin under it, a cloth's breadth off; hair and threads come out of it
          const j=Math.max(0,restNear.find(p.x,p.y,p.z)),h=g.attributes;
          for(const [name,k] of [['hisPosition',3],['hisNormal',3],['hisBones',4],['hisWeights',4],['hisBlink',3],['hisJaw',3]])for(let x=0;x<k;x++)out[name][i*k+x]=h[name].getComponent(j,x);
          if(cloth){const lift=.007/(h.hisBones.getX(j)===ROW.head?HUMAN_HEAD:1);for(let x=0;x<3;x++)out.hisPosition[i*3+x]+=lift*h.hisNormal.getComponent(j,x);}
          times[i]=changeAt.getW(j)-(cloth?.04:0);
        }else{
          // teeth, tongue and eyes wait inside his head
          q.copy(p).sub(middle).multiplyScalar(.55).add(middle);q.z-=.03;out.hisPosition.set([q.x,q.y,q.z],i*3);
          if(up)for(let x=0;x<3;x++)out.hisNormal[i*3+x]=up[i*3+x];
          out.hisBones[i*4]=ROW.rest+names.indexOf('head');out.hisWeights[i*4]=1;times[i]=1.64;
        }
      }
      for(const [name,data] of Object.entries(out))geometry.setAttribute(name,new THREE.BufferAttribute(data,name==='hisTone'||/Bones|Weights/.test(name)?4:3));
      mark(geometry,i=>times[i]);if(count>5000)yield;
    }
  }

  let done=false;
  function render(frame,t,action){
    const s=frame.clock??screenTime(t),phi=frame.phase,clock=phase.value=surging(s,'skin',skinClock(phi,t)),grown=surging(s,'phi',phi);done=false;
    root.visible=clock<1.97;man(phi,t,frame);
    const showing=phi>.02;actor.group.visible=showing;
    // Eyes screwed up, and shut as he screams.
    head.userData.setBlink?.(Math.max(squeeze(clock),(frame.agony??0)*Math.min(.92,.30+.75*(frame.shout??0))));
    // (his neck, as he holds his head: the hide takes over from it just as it is)
    updateMiloNeck(root,{attached:true});root.updateMatrixWorld(true);if(neck.length&&clock>.8&&clock<DONE)followNeck(hide.geometry,face.geometry,neck);
    onFace.value.set(face?.morphTargetInfluences?.[0]??0,face?.morphTargetInfluences?.[1]??0);
    const human=his();
    actor.pose(action.clock??t,action);
    const goal=standing(),ache=spasm(s),e={},g={};
    for(const n of c.order){
      const at=n==='head'?FRONT.head:frontOf(n);
      // The joint starts to move as its skin does, and swells past its size
      // with every spasm before it settles.
      e[n]=ease(at-.10,Math.min(2,at+.46),grown);g[n]=ease(at-.02,Math.min(2,at+.50),grown);
    }
    // The arm outgrows him first, but only as far as his own body can carry;
    // it takes its last third with the trunk, and the shoulder stays on him.
    const trunk=ease(FRONT.chest-.14,FRONT.chest+.50,grown);
    for(const n of c.order)if(/^R_(shoulder|elbow|wrist|f|t)/.test(n))g[n]*=lerp(.52,1,trunk);
    e.R_shoulder=e.R_clavicle=e.chest=trunk;
    // The trunk lifts his neck and head along with it.
    for(const n of ['neck','head'])e[n]=Math.max(e[n],.85*trunk);
    palettes();
    fit(human,goal,NONE,NONE,{lids:1});settled();
    fit(human,goal,e,g,{trunk,ache,bloat:bloated(clock,ache),shut:1-smoothstep(clock,...MOUTH_OPENS),lids:1-smoothstep(clock,...EYES_OPEN)});moved();
    c.commit();
    if(root.visible){
      for(const [mesh,place,home] of carried){place.value.multiplyMatrices(into,mesh.matrixWorld);home.value.copy(place.value).invert();}
      bandage.visible=phi<.3;if(bandage.visible)updateMiloBandage(root);
      for(const [mesh,at] of toggles)mesh.visible=mesh.userData.changeShown!==false&&clock<at;
      if(root.userData.bioSensor)root.userData.bioSensor.group.visible=phi<1.36;
    }
  }
  for(const [mesh] of toggles)mesh.userData.changeShown=mesh.visible;
  bandage.visible=true;
  return {render,man,onHim,stand,
    // Where a point of him is, now that the joints have moved under it.
    carried(name,point){const at=c.group.worldToLocal(point.clone());return c.group.localToWorld(at.applyMatrix4(m.fromArray(palette.image.data,skeletonOrder.indexOf(name)*16)));},
    // His fingers, each with the one of its own that takes its place (for studies/curtis-creature/human-state.mjs).
    fingers:Object.fromEntries(Object.entries(hands).map(([s,list])=>[s,list.map(([name,links])=>[name,links.map(o=>o.name)])])),
    prepare(){phase.value=9;},
    finish(){
      if(done)return;
      done=true;phase.value=9;root.visible=false;actor.group.visible=true;
      for(const n of c.order){c.girth[n].set(1,1,1);c.stretch[n]=1;}
    },
    // Back to the man, whole, whatever was played before: for one who is looked at outside the film.
    calm(){
      done=false;phase.value=-1;root.visible=true;actor.group.visible=false;still();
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
