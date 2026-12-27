import {HEIGHT} from './figure-size.js';
import {setFigureHeight} from './figure-scale.js';
import * as THREE from 'three';
import {materials} from './materials.js';
import {loadCrewHead} from './crew-head.js';
import {loadMiloBody} from './milo-body.js';
import {createMiloSteps,animateMilo} from './characters.js';
import {runPreparationSteps,nextPreparationFrame} from './background-preparation.js';
import {limitShadowCasters} from './lighting.js';

// copy: '-light' for the cabin's own pictures of his head, '' for the originals (character-cast.js).
export async function createCurtis({copy='-light'}={}){
  const [m,head,,map]=await Promise.all([materials(),loadCrewHead('curtis',{copy}),loadMiloBody(),
    new THREE.TextureLoader().loadAsync(`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/curtis-space-print-no-rockets.png`)]);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;
  await nextPreparationFrame();
  m.skin=m.skin.clone();m.skin.color.set('#694836');
  const visitor=await runPreparationSteps(createMiloSteps(m,head,{wear:{shirt:'#eeeae1',trousers:'#657582',boots:'black',backPrint:null,openShirt:map},build:{lean:true,palms:0x9a7058}}));visitor.name='Curtis';
  setFigureHeight(visitor,HEIGHT.curtis);
  limitShadowCasters(visitor);
  animateMilo(visitor,{moving:false,climbing:false,facing:1,time:0});visitor.rotation.y=0;
  // Milo's tattoos and the print on his back are his own.
  const {material}=visitor.userData.bodySkin,original=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,...rest){original.call(this,shader,...rest);shader.uniforms.tattooStrength.value=0;};
  visitor.userData.curtisPrint=map;
  return visitor;
}

