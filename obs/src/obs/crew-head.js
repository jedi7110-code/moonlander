import {BufferAttribute,BufferGeometry,Color,Group,Mesh,MeshStandardMaterial,NoColorSpace,Quaternion,SRGBColorSpace,TextureLoader,Vector2,Vector3,MathUtils} from 'three';
import {fleshLight,SHEEN} from './crew-skin.js';
import {HEAD_AT,necklineGLSL} from './figure-size.js';
import {createCrewEye} from './crew-eyes.js';
import {createCrewHair} from './crew-hair.js';
import {lensOpening,lipDrop,insideMouth,teethDrop} from './crew-mouth.js';

// Milo and Curtis from the collar up: heads sculpted from one real scan in studies/crew-figures.
// Units are the scan's (1 = 55 mm); the group carries the scale.
export const HEAD_SCALE=.055;
// The scan is a larger man, and lies a little to one side: where a place on it went on the crew's heads
// (settle in studies/crew-figures/scan.py). The creature's skull is made from the same scan.
const SETTLED={size:.955,about:[-.11,-.95,.2],to:[0,-.95,.2]}; // (Curtis's file says where it lies on him: curtis_head.py)
const TYPES={u8:Uint8Array,u16:Uint16Array,u32:Uint32Array,i8:Int8Array,i16:Int16Array};
export function parseCrewHead(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,true)!==0x57455243)throw new Error('Not a crew head');
  const size=view.getUint32(4,true),info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size))),meshes={};
  for(const [name,arrays]of Object.entries(info.meshes)){
    const part=meshes[name]={};
    for(const {name:key,size:k,count,type,low,step,at}of arrays){
      const raw=new TYPES[type](buffer,8+size+at,count*k);
      part[key]=low?Float32Array.from(raw,(v,i)=>v*step[i%k]+low[i%k]):raw;
    }
  }
  return {...info,meshes};
}
export const cloneCrewHead=data=>({...data,meshes:Object.fromEntries(Object.entries(data.meshes).map(([k,part])=>[k,{...part}]))});

// Head-local coordinates keep the nape mark attached during every head turn.
// Mirror the projection axis, not the artwork: it reads normally from behind.
export const MILO_NAPE_TATTOO={width:1.5,height:.30,centerY:-.62};
export const NAPE_TATTOO_GLSL=`
  vec2 napeUv=vec2(.5-vHeadPosition.x/${MILO_NAPE_TATTOO.width.toFixed(4)},.5+(vHeadPosition.y-(${MILO_NAPE_TATTOO.centerY.toFixed(4)}))/${MILO_NAPE_TATTOO.height.toFixed(4)});
  float napeFrame=1.0-smoothstep(.96,1.0,max(abs(napeUv.x-.5),abs(napeUv.y-.5))*2.0);
  float napeRear=1.0-smoothstep(-.35,-.10,vHeadPosition.z);
  if(napeFrame*napeRear>0.001){
    vec4 mark=texture2D(napeTattoo,vec2(.19,.32)+clamp(napeUv,0.0,1.0)*vec2(.62,.36));
    float pigment=min(mark.r,min(mark.g,mark.b));
    float red=clamp((mark.r-max(mark.g,mark.b))*2.5,0.0,1.0);
    vec3 inkColor=diffuseColor.rgb*mix(vec3(.15,.19,.18),vec3(.80,.055,.035),red);
    float ink=mark.a*(1.0-smoothstep(.40,.96,pigment))*napeFrame*napeRear*.88;
    diffuseColor.rgb=mix(diffuseColor.rgb,inkColor,ink);
  }
`;
const STUBBLE={milo:0x432f1e,curtis:0x080605};
// Fresh from the washbasin Milo keeps a short beard: this much of the shadow under it is there from the start.
const KEPT=.45;
function skinMaterial(who,{colour=null,normal=null,orm=null,nape=null}){
  const material=new MeshStandardMaterial({color:0xffffff,map:colour,normalMap:normal,normalScale:new Vector2(.9,.9),roughnessMap:orm,aoMap:orm,roughness:orm?1:.6,metalness:0,envMapIntensity:.3,aoMapIntensity:.72});
  const stubble={value:0},stubbleColour={value:new Color(STUBBLE[who])};
  material.userData.stubble=stubble;material.clothPrint=nape; // (view.js sends it ahead with the other pictures)
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{headHeight:{value:HEAD_AT[1]},stubble,stubbleColour,napeTattoo:{value:nape}});
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 headRestPosition;attribute float wet;attribute float inside;varying float vInside;uniform float headHeight;varying vec3 vHeadPosition;varying float vWet;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvHeadPosition=headRestPosition;vWet=wet;vInside=inside;')
      // Below the collar (NECKLINE in milo-body.js) the neck is drawn as if a little further off: the cloth lies over it.
      .replace('#include <project_vertex>',`#include <project_vertex>
      float underCollar=smoothstep(.0,.008,${necklineGLSL(`headRestPosition.x*${HEAD_SCALE}`,`headRestPosition.z*${HEAD_SCALE}-.009`)}+.002-(headRestPosition.y*${HEAD_SCALE}+headHeight));
      if(underCollar>0.){vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-.030*underCollar,1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vHeadPosition;varying float vWet;varying float vInside;uniform float stubble;uniform vec3 stubbleColour;uniform sampler2D napeTattoo;')
      .replace('#include <color_fragment>',`#include <color_fragment>
      ${orm?`#ifdef USE_ROUGHNESSMAP
      float whisker=texture2D(roughnessMap,vRoughnessMapUv).b;
      diffuseColor.rgb=mix(diffuseColor.rgb,stubbleColour,clamp(whisker*smoothstep(0.,.30,stubble)*1.1+${who==='milo'?'.18':'.34'}*smoothstep(.04,.30,whisker)*smoothstep(.10,.9,stubble),0.,.94));
      #endif`:''}
      ${nape?NAPE_TATTOO_GLSL:''}
      // The wet rims of the lids
      // (up to a half: the pink of the lids' edge; beyond it the white of the eye, in the shade of the corners)
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(${who==='milo'?'vec3(.33,.185,.148)':'vec3(.165,.075,.058)'},vec3(.255,.205,.165),smoothstep(.55,.95,vWet)),smoothstep(0.,.5,vWet)*.85);
      // Behind the lips: wet flesh, soon lost in the dark
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.20,.055,.045),vec3(.040,.012,.011),smoothstep(.35,1.,vInside)),smoothstep(0.,.45,vInside));`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(mix(roughnessFactor,.82,.40),.22,vWet),.95,smoothstep(.3,.9,vInside));');
    fleshLight(shader,who==='milo'?'vec3(.23,.13,.10)':'vec3(.18,.10,.07)',{dry:true,pores:'vHeadPosition*55.',sheen:who==='milo'?1:SHEEN});
  };
  material.customProgramCacheKey=()=>`crew-face-${who}-${orm?1:0}${nape?1:0}-v24`;
  return material;
}

function spread(at,values,count,k=3,scale=1){
  const out=new Float32Array(count*k);
  for(let i=0;i<at.length;i++)for(let j=0;j<k;j++)out[at[i]*k+j]=values[i*k+j]*scale;
  return out;
}
// The lips pushed forward and drawn together for an o or a u; less than nothing of it is a broad mouth (e, i).
export function lipShape(position,[mx,my,mz]){
  const out=new Float32Array(position.length);
  for(let i=0;i<position.length;i+=3){
    const x=position[i]-mx,y=position[i+1]-my,z=position[i+2]-mz;
    if(z<-.6||Math.abs(x)>1.1||Math.abs(y)>.7)continue;
    const near=Math.exp(-((y/.25)**2))*MathUtils.smoothstep(z,-.6,-.25),within=1-MathUtils.smoothstep(Math.abs(x),.40,1.05);
    out[i]=-.27*x*near*within;out[i+2]=.13*near*(1-MathUtils.smoothstep(Math.abs(x),.05,.55));
  }
  return out;
}
export function crewHeadGeometry({mouth,meshes:{head}}){
  const geometry=new BufferGeometry(),count=head.position.length/3,set=(name,a,n)=>geometry.setAttribute(name,new BufferAttribute(a,n));
  set('position',head.position.slice(),3);set('normal',head.normal.slice(),3);set('uv',head.uv,2);set('wet',head.wet,1);
  set('headRestPosition',head.position,3);geometry.setIndex(new BufferAttribute(head.index,1));
  const shapes=['blink','jaw'];
  geometry.morphTargetsRelative=true;
  geometry.morphAttributes.position=shapes.map(s=>Object.assign(new BufferAttribute(spread(head[s+'At'],head[s],count),3),{name:s}));
  set('inside',mouth?insideMouth(head.position,head.normal,head.index,mouth):new Float32Array(count),1);
  if(mouth)lensOpening(head.position,geometry.morphAttributes.position[1].array,mouth);
  geometry.morphAttributes.normal=shapes.map(s=>new BufferAttribute(spread(head[s+'At'],head[s+'Normal'],count,3,2),3));
  if(mouth){
    geometry.morphAttributes.position.push(Object.assign(new BufferAttribute(lipShape(head.position,mouth),3),{name:'lips'}));
    geometry.morphAttributes.normal.push(new BufferAttribute(new Float32Array(count*3),3));
  }
  geometry.computeBoundingBox();geometry.computeBoundingSphere();return geometry;
}

// textures: {colour,normal,orm,nape,straight,curly}; none in the Node tests.
export function createCrewHead(data,textures={}){
  const {who,eyes,forward,mouth,meshes}=data,group=new Group();group.name=who==='milo'?'Milo head':'Curtis head';group.scale.setScalar(HEAD_SCALE);
  const face=new Mesh(crewHeadGeometry(data),skinMaterial(who,textures));face.name='Milo scanned head';face.castShadow=face.receiveShadow=true;group.add(face);
  const plain=(name,part,morph,material)=>{
    const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(part.position,3));g.setIndex(new BufferAttribute(part.index,1));
    g.morphAttributes.position=[new BufferAttribute(part[morph],3)];g.morphTargetsRelative=true;g.computeVertexNormals();
    const mesh=new Mesh(g,material);mesh.name=name;mesh.frustumCulled=false;group.add(mesh);return mesh;
  };
  // (the file's own arrays are shared by every copy of the head)
  const drop=mouth?teethDrop(meshes.teeth,mouth):0,rows={...meshes.teeth,position:meshes.teeth.position.map((v,i)=>i%3===1?v+drop:v)};
  const teeth=plain('Crew teeth',rows,'jaw',new MeshStandardMaterial({color:0xb7a88e,roughness:.35}));teeth.visible=false;
  const lashes=plain('Crew lashes',meshes.lashes,'blink',new MeshStandardMaterial({color:who==='milo'?0x140c07:0x050403,roughness:.9,side:2}));
  const balls=eyes.map(eye=>{const mesh=createCrewEye(who,eye);group.add(mesh);return mesh;});
  // The beard goes with the skin round the mouth, which is drawn to the shape of a lens as it opens.
  const {beard:whiskers}=meshes;let parts=meshes;
  if(whiskers.jaw&&mouth){
    const n=whiskers.shade.length,m=whiskers.path.length/3/n,roots=new Float32Array(n*3);for(let i=0;i<n;i++)for(let k=0;k<3;k++)roots[i*3+k]=whiskers.path[i*m*3+k];
    const drop=lipDrop(meshes.head.position,spread(meshes.head.jawAt,meshes.head.jaw,meshes.head.position.length/3),mouth);
    parts={...meshes,beard:{...whiskers,jaw:lensOpening(roots,Float32Array.from(whiskers.jaw),mouth,drop)}};
  }
  const {core,hair,beard}=createCrewHair(who,parts,textures);for(const mesh of [core,hair,beard])if(mesh)group.add(mesh);
  const state={blink:0,jaw:0,hair:0,beard:0},turn=new Quaternion(),x=new Vector3(1,0,0),y=new Vector3(0,1,0);
  const user=group.userData;
  user.who=who;user.faceForward=forward*HEAD_SCALE;user.mouth=new Vector3(...mouth).multiplyScalar(HEAD_SCALE);
  const {size,about,to}=data.scan??SETTLED;
  user.scanSize=size;user.fromScan=p=>p.set(to[0]+(p.x-about[0])*size,to[1]+(p.y-about[1])*size,to[2]+(p.z-about[2])*size+forward);user.face=face;user.eyes=balls;
  // round: 1 lips drawn together, -1 broad
  user.setMouthMotion=(open,chew,round=0)=>{if(face.morphTargetInfluences.length>2)face.morphTargetInfluences[2]=round;const jaw=state.jaw=Math.min(1,open+chew*.28);face.morphTargetInfluences[1]=jaw;teeth.morphTargetInfluences[0]=jaw;if(beard.morphTargetInfluences?.length>1)beard.morphTargetInfluences[1]=jaw;teeth.visible=jaw>.02;};
  // 0 open, 1 shut; a shut lid stays shut under a blink.
  user.setBlink=value=>{if(value===state.blink)return;state.blink=value;face.morphTargetInfluences[0]=value;lashes.morphTargetInfluences[0]=value;};
  // Radians to his left and up.
  user.setGaze=(left,up)=>{for(const ball of balls)ball.quaternion.setFromAxisAngle(y,left).multiply(turn.setFromAxisAngle(x,-up));};
  // 0 as he trims it, 1 fifteen days later. Neither is a shaven face.
  user.setGrowth=(hairLength,beardLength=hairLength)=>{
    state.hair=MathUtils.clamp(hairLength,0,1);state.beard=MathUtils.clamp(beardLength,0,1);
    if(hair.morphTargetInfluences)hair.morphTargetInfluences[0]=state.hair;
    if(beard.morphTargetInfluences)beard.morphTargetInfluences[0]=state.beard;
    face.material.userData.stubble.value=MathUtils.lerp(who==='milo'?KEPT:0,1,state.beard);
  };
  user.growth=state;user.setGrowth(0,who==='milo'?0:1);
  if(who!=='milo')user.setGrowth=()=>{}; // Curtis keeps his hair and his goatee as they are.
  return group;
}

const files=new Map();
// What close-pictures.js needs to show a face in its original pictures. The small ones have 1,700 points to a
// metre of it: enough for every camera that films the crew, not for Lucy's eyes on the pillow.
function headCloseUp(head,who,textures,base){
  const {face}=head.userData,at=new Vector3(),size=new Vector3().setScalar(.28);
  return {sharp:1200,pictures:['colour','normal','orm'].map(name=>[textures[name],`${base}crew/${who}-${name}.webp`]),
    place(box,eye){
      for(let o=face;o;o=o.parent)if(!o.visible)return false;
      box.setFromCenterAndSize(at.copy(face.geometry.boundingSphere.center).applyMatrix4(face.matrixWorld),size);
      return !box.containsPoint(eye); // (who looks out of it does not see it)
    }};
}

// copy: '-light' for the cabin's own pictures (studies/light-copies), nothing for the originals.
export async function loadCrewHead(who,{base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`,copy='',onProgress=()=>{}}={}){
  const loader=new TextureLoader(),load=(name,colour)=>loader.loadAsync(base+name).then(texture=>{texture.flipY=true;texture.colorSpace=colour?SRGBColorSpace:NoColorSpace;texture.anisotropy=8;return texture;});
  const key=who+copy;
  if(!files.has(key)){
    const url=`${base}crew/${who}.bin`;
    files.set(key,Promise.all([fetch(url).then(async response=>{
      if(!response.ok)throw Object.assign(new Error('A crew head could not be loaded'),{assetName:`${who}.bin`,status:response.status});
      return parseCrewHead(await response.arrayBuffer());
    }),load(`crew/${who}${copy}-colour.webp`,true),load(`crew/${who}${copy}-normal.webp`),load(`crew/${who}${copy}-orm.webp`),load('crew/hair-straight.webp'),who==='milo'?load('head/tattoo-naval-barcode.webp'):load('crew/hair-curly.webp')]));
    files.get(key).catch(()=>files.delete(key));
  }
  const [data,colour,normal,orm,straight,other]=await files.get(key);onProgress(.7);
  const head=createCrewHead(data,{colour,normal,orm,straight,...(who==='milo'?{nape:other}:{curly:other})});onProgress(1);
  if(copy)head.userData.closeUp=headCloseUp(head,who,{colour,normal,orm},base);
  return head;
}
