// The EVA suits, the laser rifle and its wall cradle: draped cloth, a smooth helmet and
// a little hard shell in one set of images. Shaped and painted in studies/eva/build.
import * as THREE from 'three';

let stock=null;

export function parseEVAGear(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,false)!==0x45564133)throw new Error('Not an EVA gear file');
  const size=view.getUint32(4,true),spec=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size))),parts={};
  for(const {name,vertices,triangles,wide,at,min,max}of spec.parts){
    let offset=8+size+at;
    const take=(Type,count)=>{const a=new Type(buffer,offset,count);offset+=Math.ceil(a.byteLength/4)*4;return a;};
    const index=take(wide?Uint32Array:Uint16Array,triangles*3),position=take(Int16Array,vertices*3),uv=take(Uint16Array,vertices*2),normal=take(Int8Array,vertices*3);
    parts[name]={vertices,triangles,index,position,uv,normal,min,max};
  }
  return {unit:spec.unit,parts};
}

function geometryOf({index,position,uv,normal},unit){
  const geometry=new THREE.BufferGeometry(),floats=(source,divisor)=>{const out=new Float32Array(source.length);for(let i=0;i<out.length;i++)out[i]=source[i]/divisor;return out;};
  geometry.setAttribute('position',new THREE.BufferAttribute(floats(position,unit),3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(floats(normal,127),3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(floats(uv,65535),2));
  geometry.setIndex(new THREE.BufferAttribute(index,1));return geometry;
}

// Tests hand over the shapes alone; the page brings the painted images with them.
export function useEVAGear({unit,parts},maps={}){
  const gear=(name,map)=>{const material=new THREE.MeshStandardMaterial({name,map:map??null,normalMap:maps.normalMap??null,
    roughnessMap:maps.orm??null,metalnessMap:maps.orm??null,aoMap:maps.orm??null,roughness:maps.orm?1:.7,metalness:maps.orm?1:.2,normalScale:new THREE.Vector2(1,-1)});
    material.envMapIntensity=.5;material.userData.cabinKeepSurface=true;return material;};
  // One shape and one set of reliefs; the red suit only has colours of its own.
  const white=gear('EVA gear / white',maps.map),red=gear('EVA gear / red',maps.red);if(!maps.red)red.color.setHex(0xb04030);
  // The smoked glass they always had, as one opaque surface: nothing to sort behind it.
  const glass=new THREE.MeshStandardMaterial({name:'EVA visor / smoked glass',color:0x0b130d,roughness:.07,metalness:.25,envMapIntensity:1.1});
  glass.userData.cabinKeepSurface=glass.userData.cabinNoOutline=true;
  const glow=new THREE.MeshStandardMaterial({name:'EVA rifle / charge light',color:0x10363b,roughness:.35,emissive:0x1a9db4,emissiveIntensity:.95});
  glow.userData.cabinKeepSurface=glow.userData.cabinNoOutline=true;
  stock={materials:{white,red,glass,glow},geometry:Object.fromEntries(Object.entries(parts).map(([name,part])=>[name,geometryOf(part,unit)])),parts};
  return stock;
}
export const evaGearReady=()=>Boolean(stock);
// copy: '-light' for the cabin's own copies (studies/light-copies), nothing for the originals.
export async function loadEVAGear({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/eva/`,anisotropy=4,copy=''}={}){
  if(stock)return stock;
  const loader=new THREE.TextureLoader();
  const [data,map,red,normalMap,orm]=await Promise.all([
    fetch(`${base}gear${copy}.bin`).then(response=>{if(!response.ok)throw Object.assign(new Error('The EVA gear could not be loaded'),{status:response.status});return response.arrayBuffer();})
      .then(parseEVAGear).catch(error=>{throw Object.assign(error,{assetName:`gear${copy}.bin`});}),
    ...['colour','red','normal','orm'].map(name=>loader.loadAsync(`${base}gear${copy}-${name}.webp`))]);
  for(const t of [map,red,normalMap,orm]){t.flipY=false;t.anisotropy=anisotropy;}
  map.colorSpace=red.colorSpace=THREE.SRGBColorSpace;
  return useEVAGear(data,{map,red,normalMap,orm});
}

// What close-pictures.js needs to show the hanging gear in its original pictures. The small ones have 228 points
// to a metre of suit; the shapes stay the light ones, which cannot be told apart even at the closest zoom.
export function evaGearCloseUp(root,base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/eva/`){
  const {white,red}=stock?.materials??{},round=new THREE.Box3();if(!white?.map)return null;
  root.updateWorldMatrix(true,true);root.traverse(mesh=>{if(mesh.isMesh&&(mesh.material===white||mesh.material===red))round.expandByObject(mesh);});
  return {sharp:200,place:box=>Boolean(box.copy(round)),pictures:[[white.map,'colour'],[red.map,'red'],[white.normalMap,'normal'],[white.aoMap,'orm']].map(([texture,name])=>[texture,`${base}gear-${name}.webp`])};
}

// Pages and checks that never load the gear get the named groups without a shape.
function fit(root,part,name,material='white'){
  if(!stock)return null;
  const mesh=new THREE.Mesh(stock.geometry[part],stock.materials[material]);
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);return mesh;
}

export const EVA_COLORWAYS=['white','red','white'];
// Origin at the soles; the hook closes round a rail 2.27 m up and 31 cm behind.
export function createHangingSuit(index){
  const suit=new THREE.Group(),colorway=EVA_COLORWAYS[index];
  suit.name=`EVA suit ${index+1}`;suit.userData={suitNumber:index+1,colorway};
  fit(suit,'suit','Pressure suit and fittings',colorway);
  fit(suit,'glass','Smoked visor','glass');
  fit(suit,`tag${index+1}`,'Suit number plate',colorway);
  return suit;
}
// Hangs muzzle up, its left side to the room.
export function createEVARifle(){
  const root=new THREE.Group();root.name='EVA laser rifle';
  fit(root,'rifle','Rifle body');fit(root,'glow','Rifle charge lights','glow');return root;
}
export function createRifleCradle(){
  const root=new THREE.Group();root.name='Rifle wall cradle';fit(root,'cradle','Cradle shoe and latched fork');return root;
}
