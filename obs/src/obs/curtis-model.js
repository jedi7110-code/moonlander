import {HEIGHT} from './figure-size.js';
import {setFigureHeight} from './figure-scale.js';
import * as THREE from 'three';
import {materials} from './materials.js';
import {loadCrewHead} from './crew-head.js';
import {loadMiloBody} from './milo-body.js';
import {createMiloSteps,animateMilo} from './characters.js';
import {runPreparationSteps,nextPreparationFrame} from './background-preparation.js';
import {batchCurtisBootDetails} from './curtis-rendering.js';

export function finishCurtisBoots(visitor){
  const materials=new Map();
  const leatherParts=new Set(['Continuous leather boot upper','Foot-shaped stitched boot welt']);
  const laceParts=new Set(['Crossed boot lace','Tightened top lace','Tied boot lace loop','Boot lace end']);
  visitor.traverse(object=>{
    const leather=leatherParts.has(object.name);
    if(!object.isMesh||(!leather&&!laceParts.has(object.name)))return;
    const source=object.material;
    if(!materials.has(source)){
      const material=source.clone();material.color.set(leather?'#151719':'#202123');
      material.roughness=leather?.62:.96;material.metalness=0;materials.set(source,material);
    }
    object.material=materials.get(source);
  });
}

export async function createCurtis(){
  const [m,head,,map]=await Promise.all([materials(),loadCrewHead('curtis'),loadMiloBody(),
    new THREE.TextureLoader().loadAsync(`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/curtis-space-print-no-rockets.png`)]);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;
  await nextPreparationFrame();
  m.skin=m.skin.clone();m.skin.color.set('#694836');
  const visitor=await runPreparationSteps(createMiloSteps(m,head,{wear:{shirt:'#eeeae1',trousers:'#657582',backPrint:null,openShirt:map},build:{lean:true,palms:0x9a7058}}));visitor.name='Curtis';
  setFigureHeight(visitor,HEIGHT.curtis);
  finishCurtisBoots(visitor);
  batchCurtisBootDetails(visitor);
  animateMilo(visitor,{moving:false,climbing:false,facing:1,time:0});visitor.rotation.y=0;
  // Milo's tattoos and the print on his back are his own.
  const {material}=visitor.userData.bodySkin,original=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,...rest){original.call(this,shader,...rest);shader.uniforms.tattooStrength.value=0;};
  visitor.userData.curtisPrint=map;
  return visitor;
}

