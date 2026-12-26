import {BufferAttribute,BufferGeometry,MathUtils,Matrix4,Mesh,MeshStandardMaterial,Skeleton,SkinnedMesh,SRGBColorSpace,TextureLoader} from 'three';
import {parseCrewHead} from './crew-head.js';

// The boots of both men, shaped and painted in studies/boots: smooth leather sewn down over a lugged
// sole, woven nylon sides, a padded collar, brass and hooks. One shape and one relief, two colours.
let stock=null,coming=null;

// For the Node tests, which have no server to load from: the shape alone.
export function useCrewBoots(buffer,maps={}){
  if(!buffer)return stock=null;
  const {position,normal,uv,index}=parseCrewHead(buffer).meshes.boot,shapes={};
  for(const side of [1,-1]){
    // (it is his left one; the right is its reflection)
    const geometry=new BufferGeometry(),mirror=a=>side>0?a:a.map((v,i)=>i%3?v:-v);
    geometry.setAttribute('position',new BufferAttribute(mirror(position),3));geometry.setAttribute('normal',new BufferAttribute(mirror(normal),3));geometry.setAttribute('uv',new BufferAttribute(uv,2));
    geometry.setIndex(new BufferAttribute(side>0?index:index.map((_,i)=>index[i%3===1?i+1:i%3===2?i-1:i]),1));
    geometry.computeBoundingBox();geometry.computeBoundingSphere();shapes[side]=geometry;
  }
  return stock={shapes,worn:{},maps,materials:{}};
}
// copy: '-light' for the cabin's own copies (studies/light-copies), nothing for the originals.
export function loadCrewBoots(options){return stock?Promise.resolve(stock):coming??=fetchCrewBoots(options).finally(()=>{coming=null;});}
async function fetchCrewBoots({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/crew/`,copy=''}={}){
  const loader=new TextureLoader(),picture=name=>loader.loadAsync(`${base}boots${copy}-${name}.webp`);
  const [buffer,brown,black,normal,orm]=await Promise.all([fetch(`${base}boots${copy}.bin`).then(response=>{
    if(!response.ok)throw Object.assign(new Error('The boots could not be loaded'),{assetName:`boots${copy}.bin`,status:response.status});return response.arrayBuffer();}),...['brown','black','normal','orm'].map(picture)]);
  for(const map of [brown,black,normal,orm]){map.flipY=false;map.anisotropy=8;}
  brown.colorSpace=black.colorSpace=SRGBColorSpace;
  return useCrewBoots(buffer,{brown,black,normal,orm});
}
export const crewBootsReady=()=>Boolean(stock);
function bootMaterial(kind){
  const {brown,black,normal,orm}=stock.maps;
  return stock.materials[kind]??=new MeshStandardMaterial({name:`Work boot / ${kind}`,color:brown?0xffffff:kind==='black'?0x1c1b1a:0x6a3c22,map:{brown,black}[kind]??null,normalMap:normal??null,
    roughnessMap:orm??null,metalnessMap:orm??null,aoMap:orm??null,roughness:orm?1:.6,metalness:orm?1:0,envMapIntensity:.55});
}
// side: 1 his left, -1 his right. kind: 'brown' (with khaki nylon and brass) or 'black' (all of it dark).
export function crewBoot(side,kind='brown'){
  const mesh=new Mesh(stock.shapes[side],bootMaterial(kind));mesh.name='Laced work boot';mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
// Worn, a boot bends at the ankle: its shaft with the upper laces goes with the shin, what lies below with
// the foot. (Held as one stiff piece, the shaft would come out through the trouser leg at every step.)
function wornShape(side){
  if(stock.worn[side])return stock.worn[side];
  const geometry=stock.shapes[side].clone(),{position}=geometry.attributes,joints=new Uint16Array(position.count*4),weights=new Float32Array(position.count*4);
  for(let i=0;i<position.count;i++){const up=MathUtils.smoothstep(position.getY(i),-.012,.046);joints[i*4+1]=1;weights[i*4]=up;weights[i*4+1]=1-up;}
  geometry.setAttribute('skinIndex',new BufferAttribute(joints,4));geometry.setAttribute('skinWeight',new BufferAttribute(weights,4));
  return stock.worn[side]=geometry;
}
export function flexCrewBoot(boot,shin){
  const mesh=boot.getObjectByName('Laced work boot');if(!mesh)return;
  const side=mesh.geometry===stock.shapes[1]?1:-1,worn=new SkinnedMesh(wornShape(side),mesh.material);
  worn.name=mesh.name;worn.castShadow=worn.receiveShadow=true;
  worn.bind(new Skeleton([shin,boot],[new Matrix4().makeTranslation(boot.position.x,boot.position.y,boot.position.z),new Matrix4()]),new Matrix4());
  worn.boundingSphere=worn.geometry.boundingSphere.clone();worn.boundingSphere.radius+=.06;
  mesh.removeFromParent();boot.add(worn);
}
