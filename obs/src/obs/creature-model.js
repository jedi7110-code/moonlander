// What Curtis becomes: the baked sculpt, its materials and its skeleton.
// The model is built by studies/curtis-creature/build.py from his own face scan.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {parseMatch} from './creature-match.js';

export const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const quat=()=>new THREE.Quaternion();
const {clamp,lerp,smoothstep}=THREE.MathUtils;
const euler=(x,y=0,z=0)=>quat().setFromEuler(new THREE.Euler(x,y,z,'YXZ'));

// ---------------------------------------------------------------- surface
// Light bleeds through flesh and turns red at the terminator; horn stays hard.
function fleshShader(shader){
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nfloat flesh=0.;')
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      flesh=texelRoughness.b;`)
    // Averaged normals at a distance mean a rougher surface, not sparkle.
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float even=clamp(length(mapN),.35,1.),scatterOut=(1.-even)/even;
      roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+scatterOut*1.6));`)
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      // Nothing glints inside a fold or under the belly.
      float open=smoothstep(.10,.75,texture2D(aoMap,vAoMapUv).r);
      reflectedLight.directSpecular*=open;reflectedLight.indirectSpecular*=open;
      clearcoatSpecularDirect*=open;clearcoatSpecularIndirect*=open;`)
    .replace('#include <lights_physical_pars_fragment>',THREE.ShaderChunk.lights_physical_pars_fragment
      // The cabin's lamps cast no shadows, so the deck below would light the belly.
      .replace('vec3 irradiance = dotNL * directLight.color;',`float deck=smoothstep(-.10,.12,dot(directLight.direction,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)));
      vec3 irradiance = dotNL * directLight.color * deck;`)
      .replace('vec3 ccIrradiance = dotNLcc * directLight.color;','vec3 ccIrradiance = dotNLcc * directLight.color * deck;')
      .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      `float facing=dot(geometryNormal,directLight.direction);
      vec3 spread=flesh*vec3(.26,.10,.07);
      vec3 bled=pow(clamp((facing+spread)/(1.+spread),0.,1.),vec3(1.)+spread);
      reflectedLight.directDiffuse += bled*directLight.color*deck*BRDF_Lambert( material.diffuseColor );`));
}

function eyeMaterial(human){
  const uniforms={gaze:{value:v(0,0,1)},pupil:{value:human?.21:.13},human:{value:human?1:0}};
  const m=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.32,clearcoat:1,clearcoatRoughness:.03});
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 eyeDirection;varying vec3 vEye;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvEye=eyeDirection;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform vec3 gaze;uniform float pupil,human;varying vec3 vEye;
      float hash1(float n){return fract(sin(n)*43758.5453);}
      float streak(float a,float k){float s=a*k,i=floor(s),f=fract(s);f=f*f*(3.-2.*f);return mix(hash1(i),hash1(i+1.),f);}`)
      .replace('#include <map_fragment>',`
      vec3 d=normalize(vEye),right=normalize(cross(vec3(0.,1.,0.),gaze)),up=cross(gaze,right);
      float angle=acos(clamp(dot(d,gaze),-1.,1.)),turn=atan(dot(d,up),dot(d,right))+3.1416;
      float size=mix(.74,.60,human),r=angle/size;
      float fibres=.55*streak(turn,17.)+.45*streak(turn+2.,41.);
      vec3 iris=mix(mix(vec3(.42,.12,.01),vec3(.95,.55,.06),fibres),mix(vec3(.05,.022,.010),vec3(.17,.075,.030),fibres),human);
      iris*=mix(1.25,.45,smoothstep(.55,1.,r));
      // A round human pupil; the changed one has torn into a wide slot.
      vec2 at=vec2(dot(d,right),dot(d,up));
      float hole=mix(length(at*vec2(1.0,2.5)),length(at),human);
      iris*=smoothstep(pupil*.82,pupil*1.05,hole+.012*fibres);
      float veins=pow(streak(turn+angle*1.7,23.),5.)*smoothstep(1.,2.1,r);
      vec3 sclera=mix(vec3(.25,.13,.06),vec3(.36,.29,.24),human);
      sclera=mix(sclera,vec3(.30,.03,.02),clamp(veins*1.4+mix(.35,.10,human)*smoothstep(1.2,2.4,r),0.,1.));
      vec3 eye=mix(iris,sclera,smoothstep(.93,1.06,r));
      // Lids and brow keep the upper eye in shade.
      eye*=mix(1.,.22,smoothstep(.10,.72,d.y))*mix(1.,.45,smoothstep(.45,.95,abs(d.x)));
      diffuseColor.rgb=eye;`);
  };
  m.customProgramCacheKey=()=>'curtis-creature-eye';
  m.userData.uniforms=uniforms;
  return m;
}

const publicBase=()=>`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/creature/`;
// Phones and headsets have neither the memory nor the pixels for the full skin.
export const creatureDetail=()=>matchMedia('(pointer: coarse)').matches?'-2k':'';

export async function loadCreature({base=publicBase(),detail=creatureDetail(),anisotropy=8}={}){
  const textures=new THREE.TextureLoader();
  const [gltf,match,colour,normal,orf]=await Promise.all([new GLTFLoader().loadAsync(base+'creature.glb'),
    // which place of Curtis each point of its skin was
    fetch(base+'from-curtis.bin').then(async response=>{if(!response.ok)throw Object.assign(new Error('The change could not be loaded'),{assetName:'from-curtis.bin',status:response.status});return parseMatch(await response.arrayBuffer());}),
    ...[`colour${detail}`,`normal${detail}`,'orf-2k'].map(name=>textures.loadAsync(`${base}creature-${name}.webp`))]);
  for(const t of [colour,normal,orf]){t.flipY=false;t.anisotropy=anisotropy;}
  colour.colorSpace=THREE.SRGBColorSpace;
  return Object.assign(dressCreature(gltf.scene,{colour,normal,orf}),{textures:[colour,normal,orf],data:{match}});
}

// Tests build the same figure from the geometry alone, without the images.
export function dressCreature(group,{colour=null,normal=null,orf=null}={}){
  const skin=new THREE.MeshPhysicalMaterial({map:colour,normalMap:normal,roughnessMap:orf,aoMap:orf,roughness:1,metalness:0,
    clearcoat:.12,clearcoatRoughness:.42,clearcoatNormalMap:normal,specularIntensity:.9});
  skin.onBeforeCompile=fleshShader;skin.customProgramCacheKey=()=>'curtis-creature-flesh';
  const rags=new THREE.MeshStandardMaterial({map:colour,normalMap:normal,roughnessMap:orf,aoMap:orf,side:THREE.DoubleSide});
  const hair=new THREE.MeshStandardMaterial({color:0x120d0a,roughness:.93});
  const threads=new THREE.MeshStandardMaterial({color:0x7e807e,roughness:1});
  const eyes={},kinds={hair,threads,rags};
  group.name='Curtis creature';
  group.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
    const kind=o.material.name;
    if(kind==='eye'){
      const p=o.geometry.attributes.position,box=new THREE.Box3().setFromBufferAttribute(p),c=box.getCenter(v()),dir=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){const d=v().fromBufferAttribute(p,i).sub(c).normalize();dir.set([d.x,d.y,d.z],i*3);}
      o.geometry.setAttribute('eyeDirection',new THREE.BufferAttribute(dir,3));
      const side=c.x>0?'L':'R';o.material=eyeMaterial(side==='L');eyes[side]=o.material.userData.uniforms;
      o.castShadow=false;
    }else o.material=kinds[kind]??skin;
  });
  return new Creature(group,eyes,{skin,rags,hair,threads});
}

// --------------------------------------------------------------- skeleton
export const LIMBS={
  RF:{upper:'R_shoulder',lower:'R_elbow',end:'R_wrist'},LF:{upper:'L_shoulder',lower:'L_elbow',end:'L_wrist'},
  RH:{upper:'R_hip',lower:'R_knee',end:'R_ankle'},LH:{upper:'L_hip',lower:'L_knee',end:'L_ankle'},
};
const FINGERS=['f0','f1','f2','f3'],ELBOW={alive:THREE.MathUtils.degToRad(34),limp:THREE.MathUtils.degToRad(20)};
// How far each finger joint closes in a full fist, from the open sculpt.
const FIST=[.85,1.70,.95],THUMB=[.25,.45,.50];

export function basis(dir,normal){
  const z=dir.clone().normalize(),x=normal.clone().addScaledVector(z,-normal.dot(z)).normalize();
  return quat().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,v().crossVectors(z,x),z));
}

export class Creature{
  constructor(group,eyes,materials){
    Object.assign(this,{group,eyes,materials,bones:{},rest:{},restWorld:{},parent:{},axis:{},D:{},P:{},girth:{},stretch:{}});
    group.updateMatrixWorld(true);
    const inverse=group.matrixWorld.clone().invert();
    const order=[];let armature;
    group.traverse(o=>{if(o.isBone){order.push(o);armature??=o.parent;}});
    this.order=order.map(b=>b.name);
    for(const b of order){
      const n=b.name,m=b.matrixWorld.clone().premultiply(inverse);
      this.bones[n]=b;this.restWorld[n]=m;this.rest[n]=v().setFromMatrixPosition(m);
      this.parent[n]=b.parent?.isBone?b.parent.name:null;
      this.D[n]=quat();this.P[n]=this.rest[n].clone();this.girth[n]=v(1,1,1);this.stretch[n]=1;
    }
    // Every bone is written directly in the model's space. Without a hierarchy
    // a joint can also lengthen or swell while he is changing.
    this.unroot=armature.matrixWorld.clone().premultiply(inverse).invert();
    for(const b of order){armature.add(b);b.matrixAutoUpdate=false;}
    const next={pelvis:'spine1',spine1:'spine2',spine2:'chest',chest:'neck',neck:'head',head:'jaw'};
    for(const s of ['R_','L_'])Object.assign(next,{[s+'clavicle']:s+'shoulder',[s+'shoulder']:s+'elbow',[s+'elbow']:s+'wrist',[s+'wrist']:s+'f1a',
      [s+'hip']:s+'knee',[s+'knee']:s+'ankle',[s+'ankle']:s+'ball'});
    for(const n of this.order)this.axis[n]=next[n]?this.rest[next[n]].clone().sub(this.rest[n]).normalize():v(0,0,1);
    this.next=next;
    this.group.traverse(o=>{if(o.isSkinnedMesh&&(!this.body||o.geometry.attributes.position.count>this.body.geometry.attributes.position.count))this.body=o;});
    this.measureContacts();
  }

  turn(name,x=0,y=0,z=0){
    const up=this.parent[name];
    this.D[name].copy(up?this.D[up]:quat()).multiply(euler(x,y,z));this.place(name);
  }
  place(name){const up=this.parent[name];if(up)this.P[name].copy(this.rest[name]).sub(this.rest[up]).applyQuaternion(this.D[up]).add(this.P[up]);}

  // curl 0 open .. 1 fist; fan spreads the fingers.
  curl(side,amount,fan=0,thumb=amount){
    FINGERS.forEach((f,j)=>{
      const u=(j-1.5)/1.5,late=amount+(amount*(1-amount))*.35*u*(side==='R_'?-1:1);
      ['a','b','c'].forEach((k,i)=>this.turn(side+f+k,FIST[i]*late,i?0:u*fan,0));
    });
    const s=side==='R_'?-1:1;
    ['a','b','c'].forEach((k,i)=>this.turn(side+'t'+k,THUMB[i]*thumb,s*(i?.30:.12)*thumb,0));
  }

  // The lowest point of a fist or a sole for each tilt, measured on the real
  // surface. It keeps skin on the deck through the whole roll of a step.
  measureContacts(){
    const {position,skinIndex,skinWeight}=this.body.geometry.attributes,names=this.body.skeleton.bones.map(b=>b.name);
    const m=new THREE.Matrix4(),p=v(),q=v();this.sole={};
    for(const [limb,{end}] of Object.entries(LIMBS)){
      const side=limb[0]+'_',fore=limb[1]==='F',mine=n=>fore?n.startsWith(side+'f')||n===end:n===end||n===side+'ball';
      const points=[];
      for(let i=0;i<position.count;i+=fore?2:1){
        let own=0;for(let k=0;k<4;k++)if(mine(names[skinIndex.getComponent(i,k)]))own+=skinWeight.getComponent(i,k);
        if(own>.6&&position.getY(i)<(fore?.30:.16))points.push(i);
      }
      const bones=[end,...(fore?FINGERS.flatMap(f=>['a','b','c'].map(k=>side+f+k)):[side+'ball'])];
      const pitches=fore?[-.6,-.3,0,.3,.6,.9,1.2]:[-.5,-.25,0,.25,.5,.75,1,1.25],bends=fore?[0,.34,.67,1]:[-.9,-.6,-.3,0,.3];
      const low=pitches.map(pitch=>bends.map(bend=>{
        this.D[end].copy(euler(pitch));this.P[end].set(0,0,0);
        if(fore)this.curl(side,bend);else this.turn(side+'ball',bend);
        const pose=Object.fromEntries(bones.map(n=>[n,m.clone().makeRotationFromQuaternion(this.D[n]).setPosition(this.P[n].clone().sub(this.rest[n].clone().applyQuaternion(this.D[n])))]));
        let min=9;
        for(const i of points){
          p.fromBufferAttribute(position,i);let y=0,sum=0;
          for(let k=0;k<4;k++){const w=skinWeight.getComponent(i,k),t=pose[names[skinIndex.getComponent(i,k)]];if(w&&t){y+=w*q.copy(p).applyMatrix4(t).y;sum+=w;}}
          min=Math.min(min,y/sum);
        }
        return min;
      }));
      // Where the load goes through: the row of knuckles or the ball.
      const middle=pitches.map(pitch=>bends.map(bend=>{
        this.D[end].copy(euler(pitch));this.P[end].set(0,0,0);
        if(!fore)return this.rest[side+'ball'].clone().sub(this.rest[end]).applyQuaternion(this.D[end]);
        this.curl(side,bend);return FINGERS.reduce((a,f)=>a.add(this.P[side+f+'b']),v()).multiplyScalar(.25);
      }));
      this.sole[limb]={pitches,bends,low,middle};
    }
  }
  // A few hundred points of the trunk, thighs and elbows, and of the skull.
  // They keep the fallen body lying on the deck rather than in it.
  gatherBulk(){
    const {position,skinIndex,skinWeight}=this.body.geometry.attributes,names=this.body.skeleton.bones.map(b=>b.name);
    const step=Math.max(1,Math.round(position.count/2600));this.bulk={trunk:[],skull:[]};
    for(let i=0;i<position.count;i+=step){
      const bones=[];let own=0;
      for(let k=0;k<4;k++){const w=skinWeight.getComponent(i,k);if(w<.02)continue;const n=names[skinIndex.getComponent(i,k)];bones.push([n,w]);if(!/_(wrist|f\d.|t.|ankle|ball)$/.test(n))own+=w;}
      if(own>.8)this.bulk[bones.some(([n])=>/head|jaw|cheek|brow|sneer/.test(n))?'skull':'trunk'].push([v().fromBufferAttribute(position,i),bones]);
    }
  }
  lowest(part='trunk'){
    if(!this.bulk)this.gatherBulk();
    const pose={},q=v();let min=9;
    for(const [p,bones] of this.bulk[part]){
      let y=0,sum=0;
      for(const [n,w] of bones){y+=w*q.copy(p).applyMatrix4(pose[n]??=this.matrix(n)).y;sum+=w;}
      min=Math.min(min,y/sum);
    }
    return min;
  }
  // Offset from wrist or ankle to the point that touches the deck.
  contact(limb,pitch,bend){
    const {pitches,bends,low,middle}=this.sole[limb];
    const find=(list,x)=>{const c=clamp(x,list[0],list.at(-1));let i=0;while(i<list.length-2&&c>list[i+1])i++;return [i,(c-list[i])/(list[i+1]-list[i])];};
    const [i,a]=find(pitches,pitch),[j,b]=find(bends,bend);
    const mix=(t,f)=>f(f(t[i][j],t[i][j+1],b),f(t[i+1][j],t[i+1][j+1],b),a);
    const p=mix(middle,(x,y,u)=>x.clone().lerp(y,u));p.y=mix(low,lerp);return p;
  }

  // Two-bone reach to a wrist or ankle. The elbow or knee keeps to the side
  // it has in the sculpt, carried round with the limb and moved by `pole`.
  reach(limb,goal,orientation,pole=v()){
    const {upper,lower,end}=LIMBS[limb],R=this.rest;
    this.place(upper);const S=this.P[upper];
    const a=R[lower].distanceTo(R[upper]),b=R[end].distanceTo(R[lower]),line=goal.clone().sub(S);
    // (an elbow shuts until the forearm lies against the upper arm, and no further; under his own dead weight a little more)
    const shut=limb[1]==='F'?Math.sqrt(a*a+b*b-2*a*b*Math.cos(this.limp?ELBOW.limp:ELBOW.alive)):Math.abs(a-b)+.01;
    const d=clamp(line.length(),shut,(a+b)*.997);line.normalize();
    const restLine=R[end].clone().sub(R[upper]).normalize(),bend=R[lower].clone().sub(R[upper]);
    const trunk=this.D[this.parent[upper]];
    bend.addScaledVector(restLine,-bend.dot(restLine)).normalize().applyQuaternion(trunk)
      .applyQuaternion(quat().setFromUnitVectors(restLine.applyQuaternion(trunk),line)).add(pole);
    bend.addScaledVector(line,-bend.dot(line)).normalize();
    const cos=clamp((a*a+d*d-b*b)/(2*a*d),-1,1),elbow=S.clone().addScaledVector(line,a*cos).addScaledVector(bend,a*Math.sqrt(1-cos*cos));
    const wrist=S.clone().addScaledVector(line,d);
    const u0=R[lower].clone().sub(R[upper]),l0=R[end].clone().sub(R[lower]),n0=v().crossVectors(u0,l0).normalize();
    const u1=elbow.clone().sub(S),l1=wrist.clone().sub(elbow),n1=v().crossVectors(u1,l1);
    if(n1.lengthSq()<1e-9)n1.crossVectors(bend,line);n1.normalize();
    this.D[upper].copy(basis(u1,n1)).multiply(basis(u0,n0).invert());this.P[lower].copy(elbow);
    this.D[lower].copy(basis(l1,n1)).multiply(basis(l0,n0).invert());this.P[end].copy(wrist);
    this.D[end].copy(orientation);
    return line.setLength(1).dot(goal.clone().sub(S))-d;       // how far out of reach the goal is
  }
  span(limb){const {upper,lower,end}=LIMBS[limb],R=this.rest;return R[lower].distanceTo(R[upper])+R[end].distanceTo(R[lower]);}

  matrix(name,target=new THREE.Matrix4()){
    const g=this.girth[name],s=this.stretch[name],a=this.axis[name];
    target.makeRotationFromQuaternion(this.D[name]);
    if(s!==1||g.x!==1||g.y!==1||g.z!==1){
      // Swell across the bone, lengthen along it.
      const k=s-(g.x*a.x*a.x+g.y*a.y*a.y+g.z*a.z*a.z),e=new THREE.Matrix4().set(
        g.x+k*a.x*a.x,k*a.x*a.y,k*a.x*a.z,0,k*a.y*a.x,g.y+k*a.y*a.y,k*a.y*a.z,0,k*a.z*a.x,k*a.z*a.y,g.z+k*a.z*a.z,0,0,0,0,1);
      target.multiply(e);
    }
    const r=this.rest[name].clone().applyMatrix4(target);
    return target.setPosition(this.P[name].clone().sub(r));
  }
  commit(){
    for(const n of this.order){
      const b=this.bones[n];
      this.matrix(n,b.matrix).premultiply(this.unroot).multiply(this.restWorld[n]);
      b.matrixWorldNeedsUpdate=true;
    }
  }
  // A point given in the sculpt's own space, carried by one bone.
  point(name,at=this.rest[name]){return at.clone().applyMatrix4(this.matrix(name));}
}
