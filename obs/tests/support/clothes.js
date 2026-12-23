// Dresses the figures of a test in the real garments, and gives their surfaces as posed.
import {readFileSync} from 'node:fs';
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,Vector3} from 'three';
import {useMiloClothes} from '../../src/obs/milo-clothes.js';

export function wearClothes(){
  const file=readFileSync(new URL('../../public/assets/obs/milo/clothes.bin',import.meta.url));
  return useMiloClothes(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
}
// Every point of a skinned mesh in the world, folds included.
export function posedPoints(mesh){
  mesh.updateWorldMatrix(true,false);mesh.skeleton.update();
  return Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
}
export function trianglesOf(mesh,keep=()=>true){
  const {index}=mesh.geometry,list=[];
  for(let i=0;i<index.count;i+=3){const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];if(ids.every(keep))list.push(ids);}
  return list;
}
// The posed surface as a plain mesh, for rays.
export function solid(points,triangles){
  const mesh=new Mesh(new BufferGeometry().setAttribute('position',new Float32BufferAttribute(triangles.flat().flatMap(i=>points[i].toArray()),3)),new MeshBasicMaterial({side:DoubleSide}));
  mesh.updateMatrixWorld();return mesh;
}
