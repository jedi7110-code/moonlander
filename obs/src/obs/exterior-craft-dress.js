// Puts the detailed bodies on the working models. The simple models stay underneath: they keep every joint,
// light, ray test and measurement, and come back whenever a body is missing or the hull is rescaled.
import * as THREE from 'three';
import {craftPart} from './exterior-craft-body.js';
import {craftMarks} from './exterior-craft-marks.js';

export const CRAFT_SCALE=2.6;
// Covered meshes move to a layer no camera draws. They stay "visible", so rays that ask for this layer still find the hull.
// Meanwhile they lend out their paint: warming up a scene builds a shader for every material in it, seen or not,
// and the graphics card would stop for a second over paint nobody sees.
export const CRAFT_UNDER_LAYER=1;
const lit=/igniter|throat/i,flying=/vacuum|plume|flare|lens/i;

function wardrobe(){
  const parts=[],roots=[],hidden=new Map(),bare=new THREE.MeshBasicMaterial({name:'Covered by the detailed craft'});let on=false;
  const covered=()=>{
    const out=[],walk=(object,skip)=>{
      if(skip(object)||object.userData.craftBody)return;
      if((object.isMesh||object.isInstancedMesh)&&!lit.test(object.name)&&!flying.test(object.name)&&!flying.test(object.material?.name??''))out.push(object);
      for(const child of object.children)walk(child,skip);
    };
    for(const [root,skip]of roots)walk(root,skip);return out;
  };
  return{parts,
    wear(object,parent,{scale=1,matrix}={}){
      if(!object)return null;
      object.userData.craftBody=true;object.scale.setScalar(scale);matrix?.decompose(object.position,object.quaternion,object.scale);
      object.visible=on;parent.add(object);parts.push(object);return object;
    },
    cover(root,skip=()=>false){if(root)roots.push([root,skip]);},
    get enabled(){return on;},
    setEnabled(value){
      on=Boolean(value);for(const part of parts)part.visible=on;
      for(const [mesh,material]of hidden){mesh.layers.set(0);mesh.material=material;}hidden.clear();
      if(on)for(const mesh of covered()){hidden.set(mesh,mesh.material);mesh.layers.set(CRAFT_UNDER_LAYER);mesh.material=bare;}
    },
    dispose(){this.setEnabled(false);for(const part of parts){part.removeFromParent();part.traverse(object=>{if(object.userData.craftOwned)object.geometry.dispose();});}parts.length=0;bare.dispose();},
  };
}

// Lettering rides on the part it is painted on.
const lettered=(data,material,ink)=>(name,section)=>{const part=craftPart(data,name,material),marks=craftMarks(data.marks??[],name,ink,{section});if(marks)part.add(marks);return part;};

export function dressMothership(ship,{tarairon:data,material,ink}){
  const kit=wardrobe(),part=lettered(data,material,ink),small=1/CRAFT_SCALE,third=i=>new THREE.Matrix4().makeRotationX(i*Math.PI*2/3);
  kit.wear(part('hull'),ship.core,{scale:small});const services=kit.wear(part('machinery'),ship.core,{scale:small});
  kit.cover(ship.core);kit.cover(ship.root.getObjectByName('Localized soot and grease'));
  ship.engines.forEach((engine,index)=>kit.wear(part(index?'engineSmall':'engineMain'),engine,{scale:small}));
  kit.wear(part('hub'),ship.hub,{scale:small});kit.cover(ship.frame);
  for(let i=0;i<3;i++){
    kit.wear(part('ring'),ship.frame,{matrix:third(i)});
    // The simple spokes are stretched to fit any hull; these are drawn for the adopted one.
    kit.wear(part('spoke'),ship.frame,{matrix:third(i)});
    kit.wear(part('pod',i+1),ship.pods[i]);kit.cover(ship.pods[i]);
  }
  kit.setServices=value=>{services.visible=kit.enabled&&Boolean(value);};
  return kit;
}

export function dressProbe(ship,{barramundi:data,material,ink}){
  const kit=wardrobe(),part=lettered(data,material,ink),hatches=new Set(ship.dockHatches),capture=ship.dockCapture;
  kit.wear(part('lander'),ship.dockedLander);ship.probeLadder.stages.forEach((stage,i)=>kit.wear(part(`ladder${i+1}`),stage));
  kit.cover(ship.dockedLander,object=>hatches.has(object));
  const cradle=ship.probeDock.getObjectByName('Probe docking hardpoints');
  kit.wear(part('dock'),cradle);kit.cover(cradle,object=>hatches.has(object));
  // The claws follow the simple ones, matrix by matrix. Plain meshes on purpose: an instanced one would need a
  // shader of its own, and the graphics card would stop to build it in the middle of the film.
  const matrix=new THREE.Matrix4();
  for(const [name,source]of [['claw',capture.claws],['clawBarrel',capture.barrels],['clawRod',capture.rods]])for(let i=0;i<source.count;i++){
    const claw=kit.wear(part(name),source.parent);
    claw.updateMatrixWorld=function(){
      source.getMatrixAt(i,matrix);this.matrix.copy(matrix);this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,matrix);
      for(const child of this.children)child.updateMatrixWorld(true);
    };
    claw.matrixAutoUpdate=false;
  }
  return kit;
}
