// How the folds of the trousers catch the light, for both men's (milo-clothes.js). The folds are in the cloth itself, as it fell
// in studies/clothes/drape.py; the picture has their slopes on the flat pattern (studies/clothes/creases.py).
// Red and green: how the cloth rises along the pattern; blue: rubbed pale on what stands out, dark in the hollows.
import * as THREE from 'three';

// (until the picture is there, and in the Node tests: cloth without it)
const none=new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1);none.needsUpdate=true;
const picture={value:none};let asked=null;
export function loadTrouserCreases(url=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/milo/trouser-creases.webp`){
  if(typeof document==='undefined')return Promise.resolve(null);
  return asked??=new THREE.TextureLoader().loadAsync(url).then(map=>{
    map.colorSpace=THREE.NoColorSpace;map.anisotropy=4;return picture.value=map;
  },error=>{console.warn('The folds of the trousers could not be loaded',error);return null;});
}
export const creasePicture=()=>picture.value===none?null:picture.value;

// How far his hips and knees are bent (right, left): the folds of a standing man go as he bends, the cloth has others then.
export const createBends=()=>({value:new THREE.Vector4()});
export function poseCreases(bends,influence){bends.value.set(influence[0],influence[1],influence[2],influence[3]);}
// How strongly the folds are painted: chosen by the cabin's own lamps.
export const STRENGTH=1;
// rubbed: how pale the cloth goes where it is worn, 1 for blue jeans; swap: the trousers are worn mirrored (below)
export const creaseUniforms=(bends,{rubbed=1,swap=false}={})=>({creasePicture:picture,creaseBends:bends,creaseRubbed:{value:rubbed},creaseSwap:{value:swap?1:0},creaseStrength:{value:STRENGTH}});

// The same trousers seen in a mirror, so that no two men's fall alike. (Fly and pockets are drawn by which side of him they are
// on, and stay where they belong.)
export function mirrored({geometry,joints,bones,share}){
  const own=new THREE.BufferGeometry(),turned=a=>{const array=a.array.slice();for(let i=0;i<array.length;i+=a.itemSize)array[i]=-array[i];return new THREE.BufferAttribute(array,a.itemSize);};
  for(const [name,a]of Object.entries(geometry.attributes))own.setAttribute(name,['position','normal','pattern','cut'].includes(name)?turned(a):a);
  own.morphAttributes={position:geometry.morphAttributes.position.map(turned),normal:geometry.morphAttributes.normal.map(turned)};own.morphTargetsRelative=true;
  const index=geometry.index.array.slice();for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
  own.setIndex(new THREE.BufferAttribute(index,1));own.computeBoundingBox();own.computeBoundingSphere();
  return {geometry:own,joints,bones:bones.map(name=>name.replace(/ ([LR])_/,(_,side)=>side==='L'?' R_':' L_')),share:share.map(({kind,side})=>({kind,side:-side}))};
}

// (the four pieces side by side in the picture, their breadths and heights as in creases.py)
export const creaseHead=`
uniform sampler2D creasePicture;uniform vec4 creaseBends;uniform float creaseRubbed;uniform float creaseSwap;uniform float creaseStrength;
vec3 creased=vec3(0.);
vec3 creaseAt(vec2 cut){
  float u=abs(cut.x),left=step(0.,cut.x),back=step(.97,u);
  float leg=abs(left-creaseSwap),x=mix(u-.53+leg*.36,u-1.05+.72+leg*.49,back)/1.7;
  float inside=mix(step(.532,u)*step(u,.888),step(1.052,u)*step(u,1.538),back)*step(-1.005,cut.y)*step(cut.y,.045);
  vec3 c=texture2D(creasePicture,vec2(x,(cut.y+1.01)/1.06)).rgb*2.-1.;
  float hip=smoothstep(-.36,-.28,cut.y),bentHip=clamp(mix(creaseBends.x,creaseBends.y,left),0.,1.),bentKnee=clamp(mix(creaseBends.z,creaseBends.w,left),0.,1.);
  c.xy*=.8*(1.-.85*mix(bentKnee,bentHip,hip));c.x*=left*2.-1.;
  return abs(c.z)<.006&&dot(c.xy,c.xy)<1e-4?vec3(0.):c*inside*creaseStrength;
}
`;
// In the trousers' own colours (cloth, shell: milo-clothes.js): pale where it is rubbed, dark where it lies folded in.
export const creaseColour=`
  creased=creaseAt(vCut)*shell*(gl_FrontFacing?1.:0.);
  float worn=max(creased.z,0.),folded=max(-creased.z,0.);
  cloth=mix(cloth,cloth*1.25+vec3(.10,.105,.11),worn*.26*creaseRubbed);
  cloth*=1.-.30*smoothstep(.15,.6,folded);
`;
// The cloth has these folds already, and in a hard light they show by themselves. The cabin is lit from all sides, which
// flattens them: what turns up to the lamps is painted a little brighter, what turns down darker (as on their faces, crew-skin.js),
// and their edges are drawn a little sharper than the cloth's points can.
export const creaseNormal=`
  if(creased.x!=0.||creased.y!=0.){
    vec3 alongX=dFdx(-vViewPosition),alongY=dFdy(-vViewPosition),r1=cross(alongY,normal),r2=cross(normal,alongX);
    float area=dot(alongX,r1);
    // (hardly steeper than in the picture: along the edge of a sliver of cloth the sums run away, and that drew black points)
    vec3 rise=(dot(creased.xy,dFdx(vCut))*r1+dot(creased.xy,dFdy(vCut))*r2)/(abs(area)>1e-14?area:1e9);
    rise*=min(1.,1.4*length(creased.xy)/max(length(rise),1e-6));
    // (much less brighter than darker, or it looks bleached; and only where the cloth is really folded: painted, the gentle
    // swell of a thigh looks like a stain)
    float steep=smoothstep(.10,.42,length(creased.xy)),lit=steep*dot(normalize(normal-rise)-normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz);diffuseColor.rgb*=clamp(1.+lit*(lit>0.?.40:1.05),.5,1.2);
    normal=normalize(normal-.25*steep*rise);
  }
`;
