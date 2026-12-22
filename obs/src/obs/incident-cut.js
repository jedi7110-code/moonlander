import * as T from 'three';
import {ease} from './curtis-incident.js';

// Work in the longitudinal axis of the fallen creature. Two cross-cuts,
// below the collar and at the waist, leave everything in its final pose.
// Distances run forward from his feet; both clear the arm on Milo's side.
export const CUTS=[{at:3.55,d:1.18},{at:5.07,d:.12}];

// The hide is a hollow shell. Its far side shows through a cut, so paint
// there what the sight line meets on the plane of the cut itself: flesh in
// bundles, paler towards the bone, dark and wet.
function flesh(planes){
  const cuts=[0,1].map(i=>({value:new T.Vector4(0,0,0,0)}));
  const material=new T.MeshBasicMaterial({side:T.BackSide});
  material.clippingPlanes=planes;material.clipShadows=true;
  material.onBeforeCompile=shader=>{
    shader.uniforms.cutA=cuts[0];shader.uniforms.cutB=cuts[1];
    shader.vertexShader='varying vec3 vCut;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvCut=(inverse(viewMatrix)*mvPosition).xyz;');
    shader.fragmentShader=`uniform vec4 cutA,cutB;varying vec3 vCut;
      float cutHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float cutNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(cutHash(i),cutHash(i+vec2(1,0)),f.x),mix(cutHash(i+vec2(0,1)),cutHash(i+vec2(1,1)),f.x),f.y);}
      // Where the sight line enters the solid, for a cut seen from outside.
      float enter(vec4 cut,vec3 ray){
        float from=dot(cut.xyz,cameraPosition)+cut.w;
        return from<0.&&dot(cut.xyz,cut.xyz)>.5?-from/dot(cut.xyz,ray):-1.;
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 ray=vCut-cameraPosition;float u=max(enter(cutA,ray),enter(cutB,ray));
      if(u<0.)discard;
      vec2 q=(cameraPosition+ray*u).zy;
      float bundle=cutNoise(q*11.+3.*cutNoise(q*4.)),strand=cutNoise(q*vec2(90.,70.)),pale=smoothstep(.70,.86,cutNoise(q*6.+17.));
      diffuseColor.rgb=mix(vec3(.036,.004,.005),vec3(.105,.011,.011),bundle)*(.72+.5*strand);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.095,.065),.45*pale);
    `);
  };
  material.customProgramCacheKey=()=>'curtis-cut-flesh-v1';
  return {material,follow(){planes.forEach((p,i)=>cuts[i].value.set(p.normal.x,p.normal.y,p.normal.z,p.constant));}};
}

export function separateCurtis(parent,carrier,side,body){
  const center=carrier.position.x;
  carrier.updateMatrixWorld(true);
  const pieces=CUTS.map(({d})=>center-side*d);
  const axis=new T.Vector3(-side,0,0);
  const parts=[0,1,2].map(index=>{
    const root=new T.Group(),materials=new Map(),planes=[],inside=flesh(planes);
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
      if(source===body){const lining=mesh.clone(false);lining.matrix.copy(mesh.matrix);lining.material=inside.material;root.add(lining);}
    });
    materials.set(inside,inside.material);inside.follow();
    parent.add(root);
    return {root,materials,move(delta){
      root.position.copy(axis).multiplyScalar(delta);
      planes.forEach((p,i)=>{p.constant=constants[i]-p.normal.dot(root.position);});inside.follow();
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
