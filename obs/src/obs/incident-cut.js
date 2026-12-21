import * as T from 'three';
import {ease} from './curtis-incident.js';

// Work in the longitudinal axis of the fallen creature. Two cross-cuts
// leave the original head, hide, carapace and limbs in their final pose.
export const CUTS=[{at:3.55,d:.49},{at:5.07,d:-.43}];

export function separateCurtis(parent,carrier,side){
  const center=carrier.position.x;
  carrier.updateMatrixWorld(true);
  const pieces=CUTS.map(({d})=>center-side*d);
  const axis=new T.Vector3(-side,0,0);
  const parts=[0,1,2].map(index=>{
    const root=new T.Group(),materials=new Map();
    const planes=[];
    if(index>0)planes.push(new T.Plane(axis.clone().negate(),-side*pieces[index-1]));
    if(index<2)planes.push(new T.Plane(axis.clone(),side*pieces[index]));
    const constants=planes.map(p=>p.constant);
    function clipped(source){
      if(!materials.has(source)){
        const m=source.clone();
        m.onBeforeCompile=source.onBeforeCompile;
        m.customProgramCacheKey=()=>source.customProgramCacheKey();
        m.clippingPlanes=planes;m.clipShadows=true;
        materials.set(source,m);
      }
      return materials.get(source);
    }
    carrier.traverseVisible(source=>{
      if(!source.isMesh)return;
      // Freeze joint transforms in the original bind space. Sharing the
      // skeleton keeps every section coincident until its cut completes.
      const mesh=source.clone(false);
      mesh.matrixAutoUpdate=false;mesh.matrix.copy(source.matrixWorld);
      if(mesh.isSkinnedMesh){
        mesh.bindMode=T.DetachedBindMode;
        mesh.matrix.copy(mesh.bindMatrix);
      }
      mesh.frustumCulled=false;
      mesh.material=Array.isArray(source.material)?source.material.map(clipped):clipped(source.material);
      root.add(mesh);
    });
    parent.add(root);
    return {root,materials,move(delta){
      root.position.copy(axis).multiplyScalar(delta);
      planes.forEach((p,i)=>{p.constant=constants[i]-p.normal.dot(root.position);});
    }};
  });
  return {
    update(t){
      parts[0].move(.21*ease(4.22,4.89,t));
      parts[2].move(-.21*ease(5.74,6.33,t));
    },
    dispose(){
      for(const part of parts){
        part.root.removeFromParent();
        for(const material of part.materials.values())material.dispose();
      }
    }
  };
}
