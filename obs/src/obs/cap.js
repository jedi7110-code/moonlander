// The caps: six gores, a bill, a strap with its buckle. Cut, sewn and let fall in studies/cap/build.py; dyed here.
import * as THREE from 'three';
import {parseCrewHead} from './crew-head.js';
import {smallerOnPhone} from './phone.js';

export const CAP_DYES={navy:0x1f293d,khaki:0x857651,mustard:0xa97c2e};
let made=null,sheets=null,weave=null;
export const capReady=()=>Boolean(made);
// How it lies on a table: leaning back on the wings of its bill and the hem behind.
// How it sits on Milo's head, for which it is cut (studies/cap/build.py: WORN, TIP): from the joint of the head, no scaling.
export const CAP_WORN={position:[0,.111,.0021],tip:-.065};
export const capRest=()=>made?.rest??{lean:.21,lift:.0147};
export function useCap(buffer,pictures={}){
  made=buffer?parseCrewHead(buffer):null;sheets=pictures;weave=pictures.weave??null;dyed.clear();cloth=metal=null;return made;
}
export async function loadCap({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`}={}){
  if(made)return;
  const loader=new THREE.TextureLoader(),picture=name=>loader.loadAsync(`${base}${name}.webp`);
  const [buffer,normal,marks,threads]=await Promise.all([fetch(`${base}cap/cap.bin`).then(response=>{if(!response.ok)throw Object.assign(new Error('The cap could not be loaded'),{assetName:'cap.bin',status:response.status});return response.arrayBuffer();}),
    picture('cap/cap-normal'),picture('cap/cap-marks'),picture('fittings/weave')]);
  for(const sheet of [normal,marks])sheet.anisotropy=8;
  threads.wrapS=threads.wrapT=THREE.RepeatWrapping;threads.anisotropy=8;threads.name='Cap / twill';normal.name='Cap / stitches in relief';marks.name='Cap / shade, wear, thread';
  await smallerOnPhone(marks);
  useCap(buffer,{normal,marks,weave:threads});
}

let cloth=null,metal=null;
// One material for every cap: the dye is in the points, so that they are drawn together.
function clothMaterial(){
  if(cloth)return cloth;
  cloth=new THREE.MeshStandardMaterial({name:'Cap / washed cotton twill',color:0xffffff,vertexColors:true,roughness:.93,metalness:0,envMapIntensity:.35,side:THREE.DoubleSide,
    normalMap:sheets.normal??null,normalScale:new THREE.Vector2(1.15,1.15),userData:{cabinKeepSurface:true}});
  if(!sheets.normal)return cloth; // (in Node there are no pictures)
  cloth.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{capMarks:{value:sheets.marks},capWeave:{value:weave}});
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D capMarks,capWeave;float capGlow;')
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 marks=texture2D(capMarks,vNormalMapUv).rgb;
      // Millimetres on the flat cloth (studies/cap): the twill runs true on every piece.
      vec2 flatAt=vNormalMapUv*vec2(655.36,327.68);
      vec3 threads=texture2D(capWeave,flatAt*.0425).rgb,slub=texture2D(capWeave,flatAt.yx*.0061+.3).rgb;
      float near=1.-smoothstep(.25,1.1,length(fwidth(flatAt)));
      vec3 dye=diffuseColor.rgb;
      // Sun and wash take the dye along the seams, the stitching and the edges first; the thread hardly took it.
      vec3 pale=vec3(dot(dye,vec3(.33)))*.70+dye*.95+vec3(.052,.054,.056);
      dye=mix(dye,pale,clamp(marks.g*.74,0.,1.));
      dye*=.86+.20*slub.b+.26*(threads.b-.5)*near;
      dye=mix(dye,dye*1.35+vec3(.030,.032,.036),marks.b);
      dye*=mix(.34,1.,marks.r);
      if(!gl_FrontFacing)dye*=.46;
      diffuseColor.rgb=dye;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      { vec2 lie=(threads.xy-.5)*.42*near*(1.-marks.b);vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);vec2 ux=dFdx(vNormalMapUv),uy=dFdy(vNormalMapUv);
        vec3 along=px*uy.y-py*ux.y,up=py*ux.x-px*uy.x;normal=normalize(normal+(normalize(along+1e-9)*lie.x+normalize(up+1e-9)*lie.y)*faceDirection); }`)
      // Cotton has no gloss, only a little down that catches the light at the edge.
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directSpecular*=.25;reflectedLight.indirectDiffuse*=1.+.55*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);`);
  };
  cloth.customProgramCacheKey=()=>'cap-twill-v3';
  return cloth;
}
const metalMaterial=()=>metal??=new THREE.MeshStandardMaterial({name:'Cap / worn brass',color:0x6f6650,roughness:.48,metalness:.85,envMapIntensity:.7,userData:{cabinKeepSurface:true}});
const bare=(part,...keys)=>{const g=new THREE.BufferGeometry();for(const [key,n]of keys)g.setAttribute(key,new THREE.BufferAttribute(part[key],n));g.setIndex(new THREE.BufferAttribute(part.index,1));return g;};
const dyed=new Map();
// part: 0 the cloth, 1 the band inside, 2 the rolled edges, where the cloth is worn palest.
function dyedBody(dye){
  if(!dyed.has(dye)){
    const part=made.meshes.body,g=bare(part,['position',3],['normal',3],['uv',2]),n=part.tone.length,color=new Float32Array(n*3);
    const own=new THREE.Color(CAP_DYES[dye]),band=new THREE.Color(0x4d4a44);
    for(let i=0;i<n;i++){const c=part.part[i]===1?band:own,t=part.tone[i]*1.1;color[i*3]=c.r*t;color[i*3+1]=c.g*t;color[i*3+2]=c.b*t;}
    g.setAttribute('color',new THREE.BufferAttribute(color,3));dyed.set(dye,g);
  }
  return dyed.get(dye);
}
const mesh=(geometry,material,name,region)=>{const m=new THREE.Mesh(geometry,material);m.name=name;m.castShadow=m.receiveShadow=true;if(region)m.userData.region=region;return m;};
export function createCap(dye,{region,embroidery=null}={}){
  if(!made)return null;
  const root=new THREE.Group();root.name=`Cap / ${dye}`;
  root.add(mesh(dyedBody(dye),clothMaterial(),'Cap / sewn twill',region),mesh(bare(made.meshes.metal,['position',3],['normal',3]),metalMaterial(),'Cap / buckle',region));
  if(embroidery){const logo=mesh(bare(made.meshes.logo,['position',3],['normal',3],['uv',2]),embroidery,'Cap / white embroidered TARAIRON logo',region);logo.castShadow=false;root.add(logo);}
  return root;
}
