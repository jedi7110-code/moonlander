import {Mesh,SkinnedMesh} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {limitShadowCasters} from './lighting.js';

const details=new Set(['Metal boot eyelet','Crossed boot lace',
  'Tightened top lace','Tied boot lace loop','Boot lace end']);

// These details go with their boot (worn, with its shaft: flexBoot in characters.js). Preserve every triangle,
// material, UV and shadow flag, but submit matching surfaces together.
export function batchCurtisBootDetails(root,{label='Curtis boot lace details'}={}){
  limitShadowCasters(root);
  for(const boot of root.getObjectsByProperty('name','Laced combat boot')){
    const batches=new Map();
    for(const mesh of boot.children){
      if(!mesh.isMesh||!details.has(mesh.name))continue;
      const key=`${mesh.material.uuid}/${mesh.castShadow}/${mesh.receiveShadow}`;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(mesh);
    }
    for(const meshes of batches.values()){
      if(meshes.length<2)continue;
      const parts=meshes.map(mesh=>{
        mesh.updateMatrix();
        const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
        return geometry.applyMatrix4(mesh.matrix);
      });
      const geometry=mergeGeometries(parts,false);parts.forEach(part=>part.dispose());
      const first=meshes[0],batch=first.isSkinnedMesh?new SkinnedMesh(geometry,first.material):new Mesh(geometry,first.material);
      if(first.isSkinnedMesh){batch.bind(first.skeleton,first.bindMatrix);geometry.computeBoundingSphere();batch.boundingSphere=geometry.boundingSphere.clone();batch.boundingSphere.radius+=.06;}
      batch.name=meshes.every(mesh=>mesh.name===first.name)?first.name:label;
      batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
      boot.add(batch);meshes.forEach(mesh=>mesh.removeFromParent());
      // Original helper geometry is shared with Milo and must stay alive.
    }
  }
}
