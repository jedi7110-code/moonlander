// The detailed outside of TARAIRON and BARRAMUNDI: shape, colour, wear and shade are baked into the points,
// one shared sheet carries the rivets, seams and foil. Built in studies/ship-exterior/build.
import * as THREE from 'three';
import {createCraftInk} from './exterior-craft-marks.js';

// Differences between neighbours, low bytes then high bytes, one column after another.
function columns(bytes,offset,count,size){
  const out=new Uint16Array(count*size),span=count*size;
  for(let c=0;c<size;c++)for(let i=0,value=0,at=c*count;i<count;i++,at++){value=value+bytes[offset+at]+(bytes[offset+span+at]<<8)&65535;out[i*size+c]=value;}
  return out;
}
function planes(bytes,offset,count,size){
  const out=new Uint8Array(count*size);
  for(let c=0;c<size;c++)for(let i=0,at=offset+c*count;i<count;i++,at++)out[i*size+c]=bytes[at];
  return out;
}
export function parseCraft(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,false)!==0x43524654)throw new Error('Not a craft file');
  const size=view.getUint32(4,true),spec=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size))),bytes=new Uint8Array(buffer,8+size),nodes={};
  for(const {name,pieces}of spec.nodes)nodes[name]=pieces.map(({points,corners,at,centre,scale,radius,half})=>{
    const position=new Int16Array(points*4),packed=columns(bytes,at,points,3);
    for(let i=0;i<points;i++)for(let c=0;c<3;c++)position[i*4+c]=packed[i*3+c];
    at+=points*6;const uv=new Int16Array(columns(bytes,at,points,2).buffer);
    at+=points*4;const normal=new Int8Array(planes(bytes,at,points,4).buffer);
    at+=points*4;const tint=planes(bytes,at,points,4);
    at+=points*4;const surface=planes(bytes,at,points,4);
    at+=points*4;const index=columns(bytes,at,corners,1);
    const geometry=new THREE.BufferGeometry(),set=(key,array,items)=>{const attribute=new THREE.BufferAttribute(array,items,true);geometry.setAttribute(key,attribute);return attribute;};
    set('position',position,4);geometry.setAttribute('craftNormal',set('normal',normal,4));set('uv',uv,2);set('craftTint',tint,4);set('craftSurface',surface,4);
    geometry.setIndex(new THREE.BufferAttribute(index,1));
    geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),radius/scale);geometry.boundingBox=new THREE.Box3(new THREE.Vector3(...half).negate(),new THREE.Vector3(...half));
    return{geometry,centre,scale,triangles:corners/3};
  });
  return{...spec,nodes};
}
export async function unpackCraft(data){
  if(!(data instanceof ArrayBuffer))data=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  // A server may already have undone the compression.
  if(new DataView(data).getUint16(0,false)===0x1f8b)data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return parseCraft(data);
}

// What the metal sees: black space, the glow of the planet beneath, sunlit hull all round. The sun itself is a light.
function surroundings(){
  const width=64,height=32,data=new Float32Array(width*height*4);
  const lobe=(d,axis,power)=>Math.max(0,d[0]*axis[0]+d[1]*axis[1]+d[2]*axis[2])**power;
  const sun=[.408,-.701,.586],planet=[-.35,-.80,-.48],hull=[.10,.35,.93],hull2=[-.2,.45,-.87];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const polar=(y+.5)/height*Math.PI-Math.PI/2,turn=(x+.5)/width*2*Math.PI-Math.PI,d=[Math.cos(polar)*Math.cos(turn),Math.sin(polar),Math.cos(polar)*Math.sin(turn)];
    const s=lobe(d,sun,10),p=lobe(d,planet,2.2),h=lobe(d,hull,5)+lobe(d,hull2,5)*.7,edge=Math.exp(-(((d[1]-.08)/.13)**2)),i=(y*width+x)*4;
    data[i]=.020+1.9*s+.34*p+.30*h+.10*edge;data[i+1]=.026+1.8*s+.27*p+.28*h+.12*edge;data[i+2]=.040+1.6*s+.22*p+.24*h+.16*edge;data[i+3]=1;
  }
  const map=new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.FloatType);
  map.mapping=THREE.EquirectangularReflectionMapping;map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true;map.name='Surroundings / planet glow and sunlit hull';return map;
}

// The lit rooms of the ship, seen through panes that carry their own measure (`lit_pane` in the build): metres from the
// middle, across and up. The line of sight is followed to the ceiling, the floor or the far wall, so a room shifts behind
// its frame as the camera passes. No lamp, picture or further draw: a few sums for the pixels of the glass alone.
// Amber decks for the crew, a dim blue bridge with its instruments; amber strong enough to read as light on sunlit plate.
const PANE='vCraftUv.z<-.2',PLAIN_GLASS='vec2(.0488,.2969)';
const ROOMS=`
  float craftPixel=max(length(craftU),length(craftV));
  if(${PANE}){
    vec3 seen=-normalize(vViewPosition),room=vec3(dot(seen,normalize(craftT)),dot(seen,normalize(craftS)),max(-dot(seen,nonPerturbedNormal),.02));
    bool cabin=vCraftUv.z<-.7;
    float top=cabin?1.45:.85,low=cabin?-1.5:-.95,deep=cabin?2.6:1.9;
    float wall=deep/room.z,level=(room.y>0.?top-vCraftUv.y:low-vCraftUv.y)/(abs(room.y)<1e-4?1e-4:room.y);
    // A pane reaching above its room's ceiling, or below its floor, shows the far wall there.
    bool over=level>0.&&level<wall&&room.y>0.,under=level>0.&&level<wall&&room.y<=0.;
    vec3 at=vec3(vCraftUv.xy,0.)+room*(over||under?level:wall),light;float height=(at.y-low)/(top-low);
    // What is finer than a pixel fades out before it can flicker.
    float fine=1.-smoothstep(.03,.12,craftPixel);
    if(cabin){
      vec3 amber=vec3(1.,.47,.15);
      if(over)light=mix(amber*.70,vec3(1.,.72,.42)*1.5,smoothstep(.12,0.,abs(at.z-.95)-.14));
      else if(under)light=amber*.26;
      else{
        light=amber*mix(.10,.40,smoothstep(0.,1.,height));
        light*=mix(1.,mix(.55,1.,smoothstep(.015,.05,abs(fract(at.x/1.3+.5)-.5)*1.3)),fine);
        light*=1.-.45*smoothstep(.36,.30,height)*step(.12,fract(at.x*.55));
      }
      light*=-vCraftUv.z*2.6;
    }else{
      vec3 blue=vec3(.42,.66,.80);
      if(over)light=blue*.22+vec3(.9,.95,1.)*.7*smoothstep(.08,0.,abs(at.z-.9)-.05);
      else if(under)light=blue*.10+vec3(1.,.55,.2)*.22*smoothstep(.9,0.,at.z);
      else{
        light=blue*mix(.05,.26,height);
        if(height<.55&&height>.12){
          vec2 cell=at.xy*vec2(5.,6.),key=floor(cell),part=abs(fract(cell)-.5);
          float on=step(.52,fract(sin(dot(key,vec2(12.9,78.2)))*43758.5))*step(part.x,.32)*step(part.y,.22);
          light+=mix(vec3(.09,.09,.08),on*mix(vec3(1.,.55,.18),vec3(.35,.85,1.),step(.5,fract(sin(dot(key,vec2(3.1,17.7)))*9141.3)))*.55,fine);
        }
      }
      light*=1.25;
    }
    totalEmissiveRadiance+=light;
  }`;

// `rooms`: the panes of this craft may have a lit room behind them. The cabin's own plate goes without.
export function createCraftMaterial({detail=null,relief=null,rooms=false}={}){
  const wear={value:1},heat={value:1};
  const material=new THREE.MeshStandardMaterial({name:'Craft / plate, casting, foil and pipe',roughness:1,metalness:1,envMap:typeof document==='undefined'?null:surroundings()});
  material.envMapIntensity=.62;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{craftDetail:{value:detail},craftRelief:{value:relief},craftWear:wear,craftHeat:heat});
    shader.vertexShader='attribute vec4 craftTint,craftSurface,craftNormal;varying vec4 vCraftTint,vCraftSurface;varying vec3 vCraftUv;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCraftTint=craftTint;vCraftSurface=craftSurface;vCraftUv=vec3(uv*4.,craftNormal.w);');
    shader.fragmentShader=`uniform sampler2D craftDetail,craftRelief;uniform float craftWear,craftHeat;varying vec4 vCraftTint,vCraftSurface;varying vec3 vCraftUv;\n`+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 craftMarks=texture2D(craftDetail,vCraftUv.xy).rgb,craftShape=texture2D(craftRelief,vCraftUv.xy).rgb;
        float craftShade=vCraftTint.a,craftMetal=vCraftSurface.x;
        // Dirt settles where the sheet is low and where parts meet; paint goes first from high edges.
        float craftDirt=smoothstep(craftMarks.g-.17,craftMarks.g+.17,(vCraftSurface.z+(1.-craftShade)*.42)*craftWear);
        float craftChip=smoothstep(craftMarks.b-.035,craftMarks.b+.035,vCraftSurface.w*craftWear);
        vec3 craftBase=vCraftTint.rgb*vCraftTint.rgb;craftBase*=mix(vec3(1.),vCraftTint.rgb*.45+.62,.35);
        craftBase=mix(craftBase,vec3(.30,.285,.25),craftChip*(1.-craftMetal));
        craftBase*=craftMarks.r*1.25;
        craftBase=mix(craftBase,craftBase*vec3(.40,.365,.31)+vec3(.006,.005,.004),craftDirt*.62);
        diffuseColor.rgb=craftBase;`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vCraftSurface.y+(craftShape.b-.5)*.55+craftDirt*.20-craftChip*.16,.12,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(craftMetal+craftChip*(1.-craftMetal)*.75-craftDirt*craftMetal*.30,0.,1.);')
      .replace('#include <normal_fragment_maps>',`
        vec3 craftX=dFdx(-vViewPosition),craftY=dFdy(-vViewPosition);vec2 craftU=dFdx(vCraftUv.xy),craftV=dFdy(vCraftUv.xy);
        vec3 craftA=cross(craftY,normal),craftB=cross(normal,craftX),craftT=craftA*craftU.x+craftB*craftV.x,craftS=craftA*craftU.y+craftB*craftV.y;
        float craftSpan=max(dot(craftT,craftT),dot(craftS,craftS));
        vec2 craftTilt=craftShape.xy*2.-1.;
        if(craftSpan>0.)normal=normalize((craftT*craftTilt.x+craftS*craftTilt.y)*inversesqrt(craftSpan)*faceDirection+normal*sqrt(max(1.-dot(craftTilt,craftTilt),.05)));`)
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(.16,.42,.95)*vCraftUv.z*vCraftUv.z*craftHeat;')
      .replace('#include <aomap_fragment>',`
        reflectedLight.indirectDiffuse*=craftShade;reflectedLight.directDiffuse*=mix(1.,craftShade,.45);
        reflectedLight.indirectSpecular*=clamp(pow(dot(normal,normalize(vViewPosition))+craftShade,exp2(-16.*roughnessFactor-1.))-1.+craftShade,0.,1.);
        reflectedLight.directSpecular*=mix(1.,craftShade,.6);`);
  };
  if(rooms){
    const plain=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
      plain(shader);
      // A pane's sheet place is its measure, so its surface is read from the one clean spot all glass uses.
      shader.fragmentShader=shader.fragmentShader.replace('vec3 craftMarks=',`vec2 craftSpot=${PANE}?${PLAIN_GLASS}:vCraftUv.xy;\n        vec3 craftMarks=`)
        .replace('texture2D(craftDetail,vCraftUv.xy)','texture2D(craftDetail,craftSpot)').replace('texture2D(craftRelief,vCraftUv.xy)','texture2D(craftRelief,craftSpot)')
        .replace('vCraftUv.z*vCraftUv.z*craftHeat;','max(vCraftUv.z,0.)*max(vCraftUv.z,0.)*craftHeat;'+ROOMS);
    };
  }
  material.customProgramCacheKey=()=>rooms?'craft-body-v2-rooms':'craft-body-v1';
  material.userData={craftWear:wear,craftHeat:heat,craftSheets:{detail,relief}};return material;
}

let stock=null;
export const craftReady=name=>Boolean(stock?.[name]);
// Tests hand over the shape alone; the page brings the painted sheets with it.
export function useCraft(name,data,material=stock?.material??createCraftMaterial({rooms:true})){stock={...stock,material,ink:stock?.ink??createCraftInk(),[name]:data};return stock;}
let sheets=null;
export async function loadCraft(name,{base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/exterior/`,anisotropy=4}={}){
  if(stock?.[name])return stock;
  const loader=new THREE.TextureLoader();
  sheets??=Promise.all(['detail','normal'].map(sheet=>loader.loadAsync(`${base}craft-${sheet}.webp`))).then(([detail,relief])=>{
    for(const map of [detail,relief]){map.flipY=false;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=anisotropy;}
    detail.name='Craft / paint, dirt and chips';relief.name='Craft / rivets, seams and creases';return createCraftMaterial({detail,relief,rooms:true});
  });
  const [material,data]=await Promise.all([sheets,fetch(`${base}${name}.bin`).then(response=>{if(!response.ok)throw new Error(`${name} could not be loaded (${response.status})`);return response.arrayBuffer();}).then(unpackCraft)]);
  return useCraft(name,data,material);
}
export const craft=()=>stock;
// Frees what the graphics card holds; the shapes stay in memory and go up again if a ship asks for them.
export function releaseCraft(){
  if(!stock)return;
  for(const data of [stock.tarairon,stock.barramundi])for(const pieces of Object.values(data?.nodes??{}))for(const {geometry}of pieces)geometry.dispose();
  for(const map of [...Object.values(stock.material.userData.craftSheets??{}),stock.material.envMap,stock.ink.map])map?.dispose();
  stock.material.dispose();stock.ink.dispose();
}
export function craftPart(data,name,material,{castShadow=true}={}){
  const group=new THREE.Group();group.name='Craft body / '+name;
  for(const {geometry,centre,scale}of data.nodes[name]??[]){
    const mesh=new THREE.Mesh(geometry,material);mesh.name='Craft piece / '+name;mesh.position.fromArray(centre);mesh.scale.setScalar(scale);
    mesh.castShadow=castShadow;mesh.receiveShadow=true;mesh.userData.craftBody=true;
    // The simple hull underneath answers every ray; nothing walks these triangles.
    mesh.raycast=()=>{};group.add(mesh);
  }
  return group;
}
