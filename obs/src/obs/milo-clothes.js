import * as THREE from 'three';
import {neckline} from './figure-size.js';
import {crewBootsReady} from './crew-boots.js';

// The clothes as shells of their own over the bare body (milo-body.js): a T-shirt
// tucked into cargo trousers with a belt, and Curtis' open shirt. They were cut and
// draped in studies/clothes; the file holds each garment at rest and what its folds do
// when the arms go forward or out and when the hips and knees bend.
const {clamp,smoothstep}=THREE.MathUtils;
// part: 0 the cloth, 1 its inside, 2 ribbing, 3 pocket, 4 flap or loop, 5 belt, 6 buckle, 7 the hem turned up twice
const MASKS={ // the poses, each cut into its two sides: how far the pose is taken, by limb
  tee:['forward','aside'],jacket:['forward','aside'],trousers:['hip','knee']};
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
    const response=await fetch(url);if(!response.ok)throw Object.assign(new Error('The clothes could not be loaded'),{status:response.status});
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
  cloth*=1.-.52*within;
  diffuseColor.rgb=cloth;
`;
// under: worn below another layer; drawn as if this much (metres, in GLSL) further off, so that it never shows through
function clothMaterial(name,{color,map,key,body,uniforms={},under=null}){
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.96,metalness:0,side:THREE.DoubleSide});material.shadowSide=THREE.BackSide;material.name=name;
  material.userData.clothColor=new THREE.Color(color);
  material.clothPrint=uniforms.backPrint?.value??uniforms.print?.value??null; // found here by view.js, which uploads it ahead
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{clothColor:{value:material.userData.clothColor},clothMap:{value:map}},uniforms);
    shader.vertexShader=clothVertex+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPattern=pattern;vRim=rim;vPart=part;vRegion=region;vCut=cut;vSeam=seam;')
      .replace('#include <project_vertex>',under?`#include <project_vertex>
      {vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-(${under}),1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`:'#include <project_vertex>');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+clothFragment).replace('#include <color_fragment>',`#include <color_fragment>\n{${body}${shade}}`);
  };
  material.customProgramCacheKey=()=>'cabin-clothes-'+key+(under?'-under':'')+'-v2';return material;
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
  // wear on the knees; flat-felled seams with their two rows of stitches; the hems
  cloth*=1.+.05*front*exp(-pow((at.y+.505)/.12,2.));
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
function poseCloth(mesh,{chest,arms,legs}){
  const influence=mesh.morphTargetInfluences;
  mesh.userData.share.forEach(({kind,side},i)=>{
    if(kind==='hip'||kind==='knee'){
      const rig=legs.find(l=>l.side===side);
      // (slight bends hardly gather the cloth: the folds come with the last half)
      if(kind==='knee')influence[i]=clamp(2*Math.atan2(rig.knee.quaternion.x,rig.knee.quaternion.w)/1.606,0,1.05)**2;
      else{way.set(0,-1,0).applyQuaternion(rig.leg.quaternion);influence[i]=clamp(Math.atan2(way.z,-way.y)/1.571,0,1.15);}
      return;
    }
    const rig=arms.find(a=>a.side===side);way.set(0,-1,0).applyQuaternion(q.copy(chest.quaternion).invert().multiply(rig.arm.quaternion));
    const lift=Math.acos(clamp(-way.y,-1,1)),flat=Math.hypot(way.x,way.z)||1,part=Math.max(0,kind==='forward'?way.z:way.x*side)/flat;
    influence[i]=Math.min(1,lift/1.5)*part*part;
  });
}
// What lies wholly under another layer is left out, so that it can never show through:
// the skin but for what a sliding sleeve may bare, and under an open shirt the
// sides and back of the T-shirt with the belt and the hip pockets.
function without(index,covered){
  const kept=[];for(let i=0;i<index.length;i+=3)if(!(covered(index[i])&&covered(index[i+1])&&covered(index[i+2])))kept.push(index[i],index[i+1],index[i+2]);
  return kept;
}
function leaveOutCovered(skin,{sleeve,rides,room}){
  const {position,normal,armRegion}=skin.geometry.attributes;
  // The arm inside a sleeve is drawn a little thinner, more the deeper in, so that the cloth has
  // room to lie on it in every pose. From outside only the opening shows it.
  for(let i=0;i<position.count;i++){
    const d=armRegion.getX(i)>.3?room*(.35*smoothstep(position.getY(i),sleeve-.014,sleeve+.004)+.65*smoothstep(position.getY(i),sleeve,sleeve+.040)):0;
    if(d)position.setXYZ(i,position.getX(i)-normal.getX(i)*d,position.getY(i)-normal.getY(i)*d,position.getZ(i)-normal.getZ(i)*d);
  }
  if(skin.material.userData.sleeveLine)skin.material.userData.sleeveLine.value=sleeve;
  // Pointing at him still means the whole figure (the raycast in milo-body.js).
  skin.userData.wholeBody=skin.geometry.index;
  skin.geometry.setIndex(without(skin.geometry.index.array,i=>{
    const x=position.getX(i),y=position.getY(i);
    // (from the armpit down the inner side belongs to the arm too: it is seen from below)
    const arm=armRegion.getX(i);if(arm>.3)return y>sleeve+.022+(rides-.022)*smoothstep(arm,.70,.97);
    // (up to the collar, as drape.py cuts it)
    const z=position.getZ(i);return (y>.21||crewBootsReady()&&y<.155)&&(Math.hypot(x,z+.009)>.16||y<neckline(x,z)-.005);
  }));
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
  const {bones}=skin.skeleton,clothes=root.userData.clothes={};
  const materials={
    tee:()=>clothMaterial('T-shirt',{color:shirt,map,key:'tee',body:TEE,under:openShirt&&'.022',uniforms:{backPrint:{value:backPrint},backPrintStrength:{value:backPrint?1:0}}}),
    trousers:()=>clothMaterial('Cargo trousers',{color:trousers,map,key:'trousers',body:TROUSERS,
      under:openShirt&&'.022*smoothstep(.80,.90,pattern.y)+.024*(1.-smoothstep(-.05,.0,pattern.z))*smoothstep(.84,.92,pattern.y)'}),
    jacket:openShirt&&(()=>clothMaterial('Open shirt',{color:0xffffff,map,key:'open-shirt',body:JACKET,uniforms:{print:{value:openShirt}}}))};
  for(const [name,{geometry,joints,bones:names,share}]of Object.entries(wardrobe)){
    if(!materials[name])continue;
    const own=new THREE.BufferGeometry();Object.assign(own.attributes,geometry.attributes);own.index=geometry.index;own.morphAttributes=geometry.morphAttributes;own.morphTargetsRelative=true;own.boundingBox=geometry.boundingBox;own.boundingSphere=geometry.boundingSphere;
    const place=names.map(n=>bones.findIndex(b=>b.name===n));own.setAttribute('skinIndex',new THREE.BufferAttribute(Uint16Array.from(joints,j=>place[j]),4));
    let index=geometry.index.array;const {pattern}=geometry.attributes;
    if(openShirt&&name!=='jacket')index=without(index,underOpenShirt(geometry.attributes,name));
    own.setIndex([...index]);
    const mesh=new THREE.SkinnedMesh(own,materials[name]());mesh.name={tee:'Worn T-shirt',trousers:'Worn cargo trousers',jacket:'Worn open shirt'}[name];
    mesh.bind(skin.skeleton,skin.bindMatrix);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.share=share;mesh.raycast=()=>{};
    // The folds follow the joints whenever the figure's matrices are brought up to date.
    mesh.updateMatrixWorld=function(force){poseCloth(this,root.userData);THREE.SkinnedMesh.prototype.updateMatrixWorld.call(this,force);};
    skin.parent.add(mesh);clothes[name]=mesh;
  }
  // Where each sleeve ends, how far it slides up the arm when he reaches forward, and how closely it fits.
  leaveOutCovered(skin,openShirt?{sleeve:1.245,rides:.095,room:.015}:{sleeve:1.302,rides:.075,room:.020});
}
