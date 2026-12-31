import * as THREE from 'three';
import {neckline} from './figure-size.js';
import {crewBootsReady} from './crew-boots.js';
import {createBends,creaseColour,creaseHead,creaseNormal,creasePicture,creaseUniforms,loadTrouserCreases,mirrored,poseCreases} from './trouser-creases.js';
import {createHandShade,followHands,handShadeColour,handShadeHead,handShadePlace,handShadeVertex} from './hand-shade.js';

// The clothes as shells of their own over the bare body (milo-body.js): a T-shirt
// tucked into cargo trousers with a belt, and Curtis' open shirt. They were cut and
// draped in studies/clothes; the file holds each garment at rest and what its folds do
// when the arms go forward or out and when the hips and knees bend.
const {clamp,smoothstep}=THREE.MathUtils;
// part: 0 the cloth, 1 its inside, 2 ribbing, 3 pocket, 4 flap or loop, 5 belt, 6 buckle, 7 the hem turned up twice
const MASKS={ // the poses, each cut into its two sides: how far the pose is taken, by limb
  tee:['level','up','upAside','upBack'],jacket:['level','up','upAside','upBack'],trousers:['hip','knee']};
let wardrobe=null;

export function parseClothes(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,true)!==0x48544c43)throw new Error('Not a clothes file');
  const size=view.getUint32(4,true),heads=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size))),garments={};
  for(const {name,bones,poses,count,triangles,bytes}of heads){
    let at=8+size+bytes;
    const take=(Type,n,scale)=>{const a=new Type(buffer,at,n);at+=Math.ceil(a.byteLength/4)*4;return scale?Float32Array.from(a,v=>v*scale):a;};
    const index=take(Uint16Array,triangles*3),joints=take(Uint8Array,count*4),weights=take(Uint8Array,count*4,1/255),pattern=take(Int16Array,count*3,1/16000),
      rim=take(Uint8Array,count,1/4000),part=take(Uint8Array,count),region=take(Uint8Array,count,1/255),flat=take(Int16Array,count*2,1/16000),seam=take(Uint8Array,count,1/4000),position=take(Int16Array,count*3,1/16000),normal=take(Int8Array,count*3,1/127);
    const shapes=poses.map(()=>({position:take(Int16Array,count*3,1/16000),normal:take(Int8Array,count*3,1/63)}));
    const geometry=new THREE.BufferGeometry(),set=(key,a,n)=>geometry.setAttribute(key,new THREE.BufferAttribute(a,n));
    set('position',position,3);set('normal',normal,3);set('pattern',pattern,3);set('rim',rim,1);set('part',Float32Array.from(part),1);set('region',region,1);set('cut',flat,2);set('seam',seam,1);set('skinWeight',weights,4);
    geometry.setIndex(new THREE.BufferAttribute(index,1));
    // One stored pose serves both sides, and the sitting legs give hip and knee apart.
    const morphs={position:[],normal:[]},share=[];
    const cut=(shape,own)=>{
      const p=Float32Array.from(shape.position),n=Float32Array.from(shape.normal);
      for(let i=0;i<count;i++){const w=own(pattern[i*3],pattern[i*3+1]);for(let k=0;k<3;k++){p[i*3+k]*=w;n[i*3+k]*=w;}}
      morphs.position.push(new THREE.BufferAttribute(p,3));morphs.normal.push(new THREE.BufferAttribute(n,3));
    };
    for(const kind of MASKS[name])for(const side of [-1,1]){
      if(name!=='trousers'&&!poses.includes(kind))continue; // (a file from before it had this shape)
      share.push({kind,side});
      if(name==='trousers')cut(shapes[0],(x,y)=>smoothstep(x*side,-.03,.03)*(kind==='knee'?1-smoothstep(y,.66,.78):smoothstep(y,.66,.78)));
      else cut(shapes[poses.indexOf(kind)],x=>smoothstep(x*side,-.05,.05));
    }
    geometry.morphAttributes=morphs;geometry.morphTargetsRelative=true;geometry.computeBoundingBox();geometry.computeBoundingSphere();
    garments[name]={geometry,joints,bones,share};
  }
  return garments;
}
// For the Node tests, which have no server to load from.
export function useMiloClothes(buffer){return wardrobe=buffer&&parseClothes(buffer);}
export async function loadMiloClothes(url=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/milo/clothes.bin`){
  if(wardrobe)return wardrobe;
  try{
    const [response]=await Promise.all([fetch(url),loadTrouserCreases()]);if(!response.ok)throw Object.assign(new Error('The clothes could not be loaded'),{status:response.status});
    return wardrobe=parseClothes(await response.arrayBuffer());
  }catch(error){throw Object.assign(error,{assetName:'clothes.bin'});} // (also a file cut short, or a page in its place)
}

const clothVertex=`
attribute vec3 pattern;attribute float rim;attribute float part;attribute float region;attribute vec2 cut;attribute float seam;
varying vec3 vPattern;varying float vRim;varying float vPart;varying float vRegion;varying vec2 vCut;varying float vSeam;
`;
// What all of them share: the cloth's own weave, the seams, the shade inside.
const clothFragment=`
varying vec3 vPattern;varying float vRim;varying float vPart;varying float vRegion;varying vec2 vCut;varying float vSeam;
uniform vec3 clothColor;uniform sampler2D clothMap;
uniform sampler2D backPrint;uniform float backPrintStrength;uniform sampler2D print;
float isPart(float n){return 1.-step(.5,abs(vPart-n));}
float seamLine(float d,float w){float e=max(fwidth(d),.0004);return 1.-smoothstep(w,w+e,abs(d));}
// The clothes are cut from flat pieces: threads and prints run straight on each of them.
float threadsOf(vec2 s){return dot(texture2D(clothMap,vCut*s).rgb,vec3(.2126,.7152,.0722));}
`;
const shade=`
  // Inside a sleeve or a leg little light arrives.
  float within=max(isPart(1.),gl_FrontFacing?0.:1.);
  #ifdef FOLDS
  // An arm thrown back tucks the sleeve in at the armpit: far from any opening that is a fold in the daylight, not a hole.
  within*=1.-.9*step(.5,vRegion)*smoothstep(.042,.062,vRim)*isPart(0.);
  #endif
  cloth*=1.-.52*within;
  diffuseColor.rgb=cloth;
`;
// under: worn below another layer; drawn as if this much (metres, in GLSL) further off, so that it never shows through
// In the armpit of a raised arm the cloth is drawn out to a multiple of its length, and the direction it brought along from the
// hanging sleeve is far off (it shone white there). Where the two differ by more than a fold can, the surface as it lies counts.
const FACING=`{vec3 lies=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(dot(lies,vViewPosition)<0.)lies=-lies;
  normal=normalize(mix(lies,normal,smoothstep(.30,.72,dot(normal,lies))));}`;
function clothMaterial(name,{color,map,key,body,uniforms={},under=null,head='',relief='',drawn=false,vertex='',place=''}){
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.96,metalness:0,side:THREE.DoubleSide});material.shadowSide=THREE.BackSide;material.name=name;
  material.userData.clothColor=new THREE.Color(color);
  material.clothPrint=uniforms.backPrint?.value??uniforms.print?.value??null; // found here by view.js, which uploads it ahead
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{clothColor:{value:material.userData.clothColor},clothMap:{value:map}},uniforms);
    shader.vertexShader=clothVertex+vertex+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPattern=pattern;vRim=rim;vPart=part;vRegion=region;vCut=cut;vSeam=seam;')
      .replace('#include <project_vertex>',under?`#include <project_vertex>
      {vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-(${under}),1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`+place:'#include <project_vertex>'+place);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+clothFragment+head).replace('#include <color_fragment>',`#include <color_fragment>\n{${body}${shade}}`);
    if(drawn)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n'+FACING);
    if(relief)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief);
  };
  material.customProgramCacheKey=()=>'cabin-clothes-'+key+(under?'-under':'')+'-v3';return material;
}
const TEE=`
  float yarn=threadsOf(vec2(5.,16.)),fibre=threadsOf(vec2(36.,48.));
  vec3 cloth=clothColor*mix(.88,1.10,smoothstep(.02,.13,yarn))*mix(.96,1.04,smoothstep(.02,.13,fibre));
  // ribbed collar, the double stitch of the sleeve hem, the seams between the pieces
  float rib=isPart(2.),around=atan(vPattern.x,vPattern.z+.037);
  cloth*=mix(1.,.90+.07*sin(around*150.),rib);
  float stitch=max(seamLine(vRim-.0195,.0006),seamLine(vRim-.0230,.0006))*step(.5,vRegion)*(1.-rib);
  float sewn=isPart(0.)*max(seamLine(vSeam,.0009),.45*seamLine(vSeam-.0045,.0006));
  cloth*=1.-.20*stitch-.34*sewn;
  // the print lies on the back piece, a hand's breadth under the collar
  vec2 printUv=vec2(.5-vCut.x/.30,.5+(vCut.y+.175)/(.30*1808.0/3538.0));
  float printed=step(0.,printUv.x)*step(printUv.x,1.)*step(0.,printUv.y)*step(printUv.y,1.)*isPart(0.)*backPrintStrength*(gl_FrontFacing?1.:0.);
  // (read for every point: inside a branch the edge of the picture shows as a line)
  vec4 ink=texture2D(backPrint,printUv);cloth=mix(cloth,ink.rgb,ink.a*printed);
`;
// The fronts lie from .6 out on the bolt, the seats from 1.2, his left with x > 0; y is 0 under the waistband.
const TROUSERS=`
  float weave=threadsOf(vec2(18.,24.));vec3 cloth=clothColor*mix(.90,1.08,smoothstep(.08,.42,weave));
  float shell=isPart(0.),u=abs(vCut.x),front=shell*step(.5,u)*step(u,.95);vec2 at=vec2(u-.6,vCut.y);
  // the light on the folds and the worn knees (trouser-creases.js); flat-felled seams with their two rows of stitches; the hems
  ${creaseColour}
  float felled=shell*max(seamLine(vSeam,.0010),.5*max(seamLine(vSeam-.0040,.0006),seamLine(vSeam-.0095,.0006)));
  float hem=shell*seamLine(vRim-.0245,.0008)*(1.-smoothstep(.25,.30,vPattern.y));
  // the fly on his left front, and the slanted pockets from the waistband to the side seam
  float down=clamp((-.080-at.y)/.044,0.,1.),flyX=.036*sqrt(max(0.,1.-down*down)),fly=front*step(0.,vCut.x)*step(-.124,at.y)*max(seamLine(at.x-flyX,.0009),.7*seamLine(at.x-flyX+.008,.0006));
  float mouth=dot(at-vec2(.150,0.),vec2(.8128,.5825)),slant=front*step(-.150,at.y)*max(seamLine(mouth,.0020),.5*max(seamLine(mouth+.007,.0006),seamLine(mouth+.012,.0006)));
  cloth*=1.-.36*felled-.40*fly-.52*slant-.30*hem;
  float sewn=isPart(3.)+isPart(4.);
  cloth*=1.-sewn*(.42*(1.-smoothstep(.0006,.0026,vRim))+.26*seamLine(vRim-.0062,.0007))+.05*isPart(4.);
  cloth=mix(cloth,vec3(.012,.016,.015),isPart(5.));cloth=mix(cloth,vec3(.085,.092,.086),isPart(6.));
  // the hem turned up twice shows the cloth's other side: paler, the seam's back on it, and the edge of the first turn
  float turned=isPart(7.),under=seamLine(vSeam,.0011)+.45*seamLine(vSeam-.0068,.0007);
  cloth=mix(cloth,cloth*(1.13-.30*min(1.,under)-.10*seamLine(vRim-.0045,.0010)),turned);
`;

// The print runs straight on every piece and breaks at the seams, as printed cloth does; its phase
// varies a little over the bolt, so that the repeated motifs do not form a band.
const JACKET=`
  vec2 at=vCut*2.7+isPart(2.)*vec2(.37,.21);
  at.y+=.23*sin(at.x*3.7+.8)+.09*sin(at.x*8.3+2.1);
  float weave=threadsOf(vec2(9.,12.));vec3 cloth=texture2D(print,at).rgb*mix(.92,1.06,smoothstep(.05,.30,weave));
  cloth=mix(cloth,vec3(.115,.112,.118),.45*max(isPart(1.),gl_FrontFacing?0.:1.));
  float collar=isPart(2.),shell=isPart(0.);
  float stitch=seamLine(vRim-mix(.0245,.0055,collar),.0007),sewn=shell*max(seamLine(vSeam,.0010),.6*seamLine(vSeam-.0055,.0006));
  cloth*=1.-.30*max(stitch,1.2*sewn);
  // Buttons down his right front, the holes for them down the left; both hang open.
  float row=(-.215-vCut.y)/.088,near=(fract(row+.5)-.5)*.088,rows=shell*step(-.4,row)*step(row,4.4)*(gl_FrontFacing?1.:0.);
  float button=length(vec2(vCut.x-.634,near)),hole=max(abs(vCut.x-.766)-.0075,abs(near)-.0008);
  cloth=mix(cloth,vec3(.62,.58,.48)*(1.-.45*(1.-smoothstep(.0008,.0016,abs(button-.0035)))),rows*(1.-smoothstep(.0052,.0058,button)));
  cloth*=1.-.45*rows*(1.-smoothstep(0.,.0006,hole));
`;

// Joint angles -> how far each stored pose is taken.
const q=new THREE.Quaternion(),way=new THREE.Vector3();
// How far an arm is raised above the shoulder, 0 a little below level and 1 at 140 degrees from hanging, in three shares:
// raised ahead of him, raised out at his side, and out and back.
// `level`: an arm held out ahead, most of all level, where the front of the shoulder is pressed together.
const RAISED={level:'level',up:'ahead',upAside:'out',upBack:'back'};
export function raisedArm(chest,arm,side){
  way.set(0,-1,0).applyQuaternion(q.copy(chest.quaternion).invert().multiply(arm.quaternion));
  const lift=Math.acos(clamp(-way.y,-1,1))-1.30,up=clamp(lift/1.15,0,1.1),round=Math.atan2(way.x*side,way.z),out=smoothstep(round,.35,1.40),back=smoothstep(round,1.65,2.40);
  const bent=lift+1.30;
  return {level:smoothstep(bent,.35,1.70)*(1-smoothstep(bent,1.80,3.14))*(1-out),ahead:up*(1-out),out:up*(out-back),back:clamp(lift/.70,0,1)*back}; // (turned back, the sleeve is twisted most of the way at once)
}
// The arm turns about its own length inside a T-shirt's sleeve. Hung on the arm's bone, the sleeve was wrung like a wet cloth
// (washing his hair he turns it by up to 180 degrees). So the sleeve has two bones of its own: one points where the arm
// points and takes over little of its turn, the other, for the top of the shoulder, goes half of the way there.
// (both turn about the middle of the arm's flesh, which lies 5.5 cm behind the joint; how each point of a shirt hangs on them, and
// on the end of the collarbone, is worked out from the skin next to it by studies/clothes/lay.mjs)
const TURN=.4,FLESH={x:.212,y:1.5,z:-.055,joint:.207},DOWN=new THREE.Vector3(0,-1,0),swing=new THREE.Quaternion(),turn=new THREE.Quaternion();
function sleeveBones(root){
  const {skeleton}=root.userData.bodySkin,{bones,boneInverses}=skeleton,rigs=[];
  for(const rig of root.userData.arms){
    const name=`Milo skin ${rig.side<0?'L':'R'}_arm`,own=boneInverses[bones.findIndex(b=>b.name===name)],pair=['_sleeve','_cap'].map(part=>{
      const bone=new THREE.Bone();bone.name=name+part;rig.arm.parent.add(bone);bones.push(bone);boneInverses.push(own.clone());return bone;});
    rigs.push({rig,pair});
  }
  skeleton.init();root.userData.sleeves=rigs;
}
// How far the sleeve turns with an arm that is turned about its own length by `angle` (positive: the way it turns when he
// reaches for the back of his head; his right arm seen in the mirror). Little of it, TURN*sin, as far as PAST. What a raised
// arm turns beyond that, the sleeve turns with it: his left arm behind his head goes on to 213 degrees, and the flesh turned
// away under cloth that is shaped for 170 (the hem stood in the arm and off it, 2026-12-29). Only a raised arm: hanging,
// an arm turned inwards by a little more than a quarter reads as the same angles (lift: how far from hanging, radians).
// By 270 degrees, where the angle wraps, it is back at TURN*sin.
const PAST=3.04,EASE=.14,WRAPS=[3.93,4.71],LIFTED=[1.40,1.83];
// (which rule the sleeve's bones are posed by: written into what studies/clothes/export-raised.mjs gives to raised.py)
export const SLEEVES=2;
export function sleeveTurn(angle,lift){
  const t=angle-2*Math.PI*Math.floor((angle+Math.PI/2)/(2*Math.PI)),little=TURN*Math.sin(t);if(t<=PAST)return little;
  const beyond=t-PAST,slope=TURN*Math.cos(PAST),along=TURN*Math.sin(PAST)+slope*beyond+(1-slope)*(beyond<EASE?beyond*beyond/(2*EASE):beyond-EASE/2);
  return little+(along-little)*(1-smoothstep(t,WRAPS[0],WRAPS[1]))*smoothstep(lift,LIFTED[0],LIFTED[1]);
}
function poseSleeves({chest,sleeves,shoulders}){
  shoulders.pose();
  sleeves.forEach(({rig:{arm,side},pair:[sleeve,cap]},i)=>{
    // Round the same line as the flesh (milo-shoulder.js), from the middle of the shoulder to the elbow.
    const {line,half}=shoulders.rigs[i];
    q.copy(chest.quaternion).invert().multiply(arm.quaternion);swing.setFromUnitVectors(DOWN,way.copy(DOWN).applyQuaternion(q));
    turn.copy(swing).invert().multiply(q);const own=side*sleeveTurn(side*2*Math.atan2(turn.y,turn.w),line.lift);
    sleeve.quaternion.copy(line.swing).multiply(turn.set(0,Math.sin(own/2),0,Math.cos(own/2)));cap.quaternion.copy(half.bone.quaternion);
    for(const [bone,at]of [[sleeve,line.from],[cap,half.bone.position]]){
      bone.scale.copy(arm.scale);bone.position.set(side*(FLESH.joint-FLESH.x),0,-FLESH.z).multiply(arm.scale).applyQuaternion(bone.quaternion).add(at);bone.updateMatrixWorld(true);
    }
  });
}
function poseCloth(mesh,{chest,arms,legs}){
  const influence=mesh.morphTargetInfluences,{bends}=mesh.userData;
  mesh.userData.share.forEach(({kind,side},i)=>{
    if(kind==='hip'||kind==='knee'){
      const rig=legs.find(l=>l.side===side);
      // (slight bends hardly gather the cloth: the folds come with the last half)
      if(kind==='knee')influence[i]=clamp(2*Math.atan2(rig.knee.quaternion.x,rig.knee.quaternion.w)/1.606,0,1.05)**2;
      else{way.set(0,-1,0).applyQuaternion(rig.leg.quaternion);influence[i]=clamp(Math.atan2(way.z,-way.y)/1.571,0,1.15);}
      return;
    }
    const rig=arms.find(a=>a.side===side);
    influence[i]=raisedArm(chest,rig.arm,side)[RAISED[kind]];
  });
  if(bends)poseCreases(bends,influence);
}
// What lies wholly under another layer is left out, so that it can never show through:
// the skin but for what a sliding sleeve may bare, and under an open shirt the
// sides and back of the T-shirt with the belt and the hip pockets.
function without(index,covered){
  const kept=[];for(let i=0;i<index.length;i+=3)if(!(covered(index[i])&&covered(index[i+1])&&covered(index[i+2])))kept.push(index[i],index[i+1],index[i+2]);
  return kept;
}
function leaveOutCovered(skin,{sleeve,rides},opens){
  const {position,armRegion}=skin.geometry.attributes,{sleeveLine,sleeveRides}=skin.material.userData;
  if(sleeveLine){sleeveLine.value=sleeve;sleeveRides.value=rides;}
  // Pointing at him still means the whole figure (the raycast in milo-body.js).
  const whole=skin.userData.wholeBody=skin.geometry.index;
  skin.geometry.setIndex(without(whole.array,i=>{
    const x=position.getX(i),y=position.getY(i);
    // (from the armpit down the inner side belongs to the arm too: it is seen from below)
    // (in front the sleeve hardly slides up)
    const arm=armRegion.getX(i),front=opens?smoothstep(.262-Math.abs(x),0,.015)*smoothstep(position.getZ(i),-.035,-.012):0;
    if(arm>.3)return y>sleeve+.022+(rides-.022)*smoothstep(arm,.70,.97)*(1-.80*front);
    // (up to the collar, as drape.py cuts it)
    const z=position.getZ(i);return (y>.21||crewBootsReady()&&y<.155)&&(Math.hypot(x,z+.009)>.16||y<neckline(x,z)-.005);
  }));
  // With an arm raised one looks into its sleeve: that arm is drawn farther up then, and straight up all the way to the armpit.
  if(!opens)return;
  const plain=skin.geometry.index,drawn=new Set(),key=(a,b,c)=>a+'_'+b+'_'+c,more=[[[],[]],[[],[]]],made=new Map([['00',plain]]);
  for(let i=0;i<plain.count;i+=3)drawn.add(key(plain.array[i],plain.array[i+1],plain.array[i+2]));
  for(let i=0;i<whole.count;i+=3){
    const t=[whole.array[i],whole.array[i+1],whole.array[i+2]];
    if(drawn.has(key(...t))||!t.every(k=>armRegion.getX(k)>.3&&position.getY(k)<1.46))continue;
    more[position.getX(t[0])<0?0:1][t.every(k=>position.getY(k)<(position.getZ(k)<-.085?1.385:1.42))?0:1].push(...t);
  }
  // steps: how far, for his right arm and his left: 0, 1 or 2
  skin.userData.armsDrawn=(...steps)=>{
    const name=steps.join('');
    if(!made.has(name))made.set(name,new THREE.BufferAttribute(Uint32Array.from([...plain.array,...steps.flatMap((n,side)=>more[side].slice(0,n).flat())]),1));
    return made.get(name);
  };
}
function openSleeves({chest,sleeves,bodySkin}){
  // (held straight ahead the arm lies against the sleeve: the skin of the armpit would come through)
  const {armsDrawn}=bodySkin.userData;if(!armsDrawn)return;
  const steps=[0,0],open=bodySkin.material.userData.sleeveOpen?.value;
  for(const {rig:{arm,side}}of sleeves){
    const {ahead,out,back}=raisedArm(chest,arm,side),up=ahead+out+back,k=side<0?0:1;steps[k]=ahead+out>.66?2:up>.28?1:0;
    if(open)open[k?'y':'x']=smoothstep(up,.28,.45)+smoothstep(ahead+out,.66,.80);
  }
  const index=armsDrawn(...steps);if(bodySkin.geometry.index!==index)bodySkin.geometry.setIndex(index);
}
function underOpenShirt({pattern,part,region},name){
  return i=>{
    const x=Math.abs(pattern.getX(i)),y=pattern.getY(i),z=pattern.getZ(i),kind=part.getX(i);
    if(name!=='tee')return kind>=3&&y>.88&&(z<.02||x>.115);
    return region.getX(i)>.45?y>1.245:z<-.045||x>.125||(y<1.47?z<.02:y>1.51&&Math.hypot(x,z+.037)>.118);
  };
}
// An unloaded wardrobe leaves the bare figure (Node tests that need no clothes).
export function dressMilo(root,{map,trousers,shirt=0xabaeac,backPrint=null,openShirt=null}){
  const skin=root.userData.bodySkin;if(!wardrobe||!skin)return;
  if(wardrobe.tee?.bones.some(name=>name.endsWith('_sleeve')))sleeveBones(root);
  const {bones}=skin.skeleton,clothes=root.userData.clothes={},bends=createBends(),hands=createHandShade();
  const materials={
    // (the turned-in hem lies a finger's breadth further off than it is: in the folds of a raised arm it came through the sleeve)
    tee:()=>clothMaterial('T-shirt',{drawn:true,color:shirt,map,key:openShirt?'tee':'tee-alone',body:'\n#define FOLDS\n'+TEE,under:openShirt?'.022':'.009*step(.5,part)*step(part,1.5)',uniforms:{backPrint:{value:backPrint},backPrintStrength:{value:backPrint?1:0}}}),
    trousers:()=>clothMaterial('Cargo trousers',{color:trousers,map,key:'trousers-shaded',body:TROUSERS+handShadeColour,head:creaseHead+handShadeHead,vertex:handShadeVertex,place:handShadePlace,relief:creaseNormal,uniforms:{...creaseUniforms(bends,openShirt?{rubbed:.8,swap:true}:{rubbed:.55}),...hands},
      under:openShirt&&'.022*smoothstep(.80,.90,pattern.y)+.024*(1.-smoothstep(-.05,.0,pattern.z))*smoothstep(.84,.92,pattern.y)'}),
    jacket:openShirt&&(()=>clothMaterial('Open shirt',{drawn:true,color:0xffffff,map,key:'open-shirt',body:JACKET,under:'.009*step(.5,part)*step(part,1.5)',uniforms:{print:{value:openShirt}}}))};
  for(const [name,garment]of Object.entries(wardrobe)){
    if(!materials[name])continue;
    const {geometry,joints,bones:names,share}=name==='trousers'&&openShirt?wardrobe.trousers.mirrored??=mirrored(garment):garment;
    const own=new THREE.BufferGeometry();Object.assign(own.attributes,geometry.attributes);own.index=geometry.index;own.morphAttributes=geometry.morphAttributes;own.morphTargetsRelative=true;own.boundingBox=geometry.boundingBox;own.boundingSphere=geometry.boundingSphere;
    const place=names.map(n=>bones.findIndex(b=>b.name===n));own.setAttribute('skinIndex',new THREE.BufferAttribute(Uint16Array.from(joints,j=>place[j]),4));
    let index=geometry.index.array;const {pattern}=geometry.attributes;
    if(openShirt&&name!=='jacket')index=without(index,underOpenShirt(geometry.attributes,name));
    own.setIndex([...index]);
    const mesh=new THREE.SkinnedMesh(own,materials[name]());mesh.name={tee:'Worn T-shirt',trousers:'Worn cargo trousers',jacket:'Worn open shirt'}[name];
    mesh.bind(skin.skeleton,skin.bindMatrix);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.share=share;if(name==='trousers'){mesh.userData.bends=bends;mesh.material.clothPrint??=creasePicture();}mesh.raycast=()=>{};
    // The folds follow the joints whenever the figure's matrices are brought up to date.
    mesh.updateMatrixWorld=function(force){if(name==='tee'&&root.userData.sleeves){poseSleeves(root.userData);openSleeves(root.userData);}poseCloth(this,root.userData);if(name==='trousers')followHands(hands,root.userData);THREE.SkinnedMesh.prototype.updateMatrixWorld.call(this,force);};
    skin.parent.add(mesh);clothes[name]=mesh;
  }
  // Where each sleeve ends, and how far it slides up the arm when he reaches forward.
  leaveOutCovered(skin,openShirt?{sleeve:1.245,rides:.095}:{sleeve:1.302,rides:.075},Boolean(root.userData.sleeves));
}
