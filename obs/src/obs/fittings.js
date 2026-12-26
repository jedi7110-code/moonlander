// Things of the cabin that are carried, that move or are sat on: the crew's cases, the diagnostic arms, the lounge sofa.
// Built in studies/fittings/build to the measures of the plain ones, which stay where the file is missing.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';

export const useFittings=(data,maps)=>useCabinPlate('fittings',data,maps);
export const fittingReady=name=>cabinPlateReady('fittings',name);
let grain=null,hide=null;
export async function loadFittings({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`,...options}={}){
  const sheet=new THREE.TextureLoader().loadAsync(`${base}fittings/leather.webp`);sheet.catch(()=>{});
  await loadCabinPlate('fittings',{base,...options});
  grain=await sheet;grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.anisotropy=4;grain.name='Leather / grain';
}
// Leather in place of painted plate: the same light, but pebbled grain close by and wide soft creases from afar, instead of
// the sheet with its rivets, rust and chips. The grain lies 20 cm wide, and once more five times as large.
const SHEET='vec3 craftMarks=texture2D(craftDetail,vCraftUv.xy).rgb,craftShape=texture2D(craftRelief,vCraftUv.xy).rgb;';
function leatherLook(shader){
  shader.uniforms.leatherGrain={value:grain};
  if(!shader.fragmentShader.includes(SHEET))throw new Error('The plate material has changed: leather no longer finds its sheet');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D leatherGrain;')
    .replace(SHEET,`
        vec2 hideAt=vCraftUv.xy*vec2(5.3333,3.3333);
        vec3 hideFine=texture2D(leatherGrain,hideAt*5.).rgb,hideWide=texture2D(leatherGrain,hideAt.yx*.92+.37).rgb;
        // (nothing ever reaches a threshold of two: no dirt, no chips)
        vec3 craftMarks=vec3(.62+.14*hideFine.b+.16*hideWide.b,2.,2.);
        vec3 craftShape=vec3(.5+(hideFine.xy-.5)*.62+(hideWide.yx-.5)*.16,.5+(.55-hideFine.b)*.30);`)
    .replace('diffuseColor.rgb=craftBase;','diffuseColor.rgb=craftBase*mix(.66,1.,craftShade);');
}
export function leather(){
  if(!hide){hide=createOwnPlateMaterial({also:leatherLook,key:'-leather'});hide.name='Cabin plate / leather';}
  return hide;
}
export function fitting(name,region,options){
  if(!fittingReady(name))return null;
  const root=cabinPlate('fittings',[name],region,options);root.name=`Fitting / ${name}`;return root;
}
