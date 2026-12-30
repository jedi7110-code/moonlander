// The restrained cargo beside the stairs of LEVEL 3: three transport cases on their pallet, and the net and belts over them.
// Built in studies/cargo/build to the places the plain stack has (cargo-bay.js), which stays where the file is missing.
import {cabinPlate,cabinPlateReady,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {clothWeave} from './rear-rooms-body.js';
import {addEquipmentLabelPlate} from './equipment-labels.js';

export const useCargo=(data,maps)=>useCabinPlate('cargo',data,maps);
export const cargoReady=()=>cabinPlateReady('cargo');
export const loadCargo=options=>loadCabinPlate('cargo',options);

const SHEET='vec3 craftMarks=texture2D(craftDetail,vCraftUv.xy).rgb,craftShape=texture2D(craftRelief,vCraftUv.xy).rgb;';
// Woven strap in place of painted plate: the yarns run along it. No rust, no chips (nothing reaches a threshold of two).
function webbingLook(shader){
  const weave=clothWeave();if(!weave)return;
  shader.uniforms.webWeave={value:weave};
  if(!shader.fragmentShader.includes(SHEET))throw new Error('The plate material has changed: webbing no longer finds its sheet');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D webWeave;')
    .replace(SHEET,`
        vec2 threadAt=vCraftUv.xy*vec2(5.3333,3.3333);
        vec3 threads=texture2D(webWeave,threadAt*vec2(9.,16.67)).rgb,slub=texture2D(webWeave,threadAt.yx*.71+.3).rgb;
        vec3 craftMarks=vec3(.58+.24*threads.b+.05*slub.b,2.,2.);
        vec3 craftShape=vec3(.5+(threads.xy-.5)*.75,.62);`)
    .replace('diffuseColor.rgb=craftBase;','diffuseColor.rgb=craftBase*mix(.58,1.,craftShade);');
}
let web=null;
function webbing(){
  if(!web){web=createOwnPlateMaterial({also:webbingLook,key:'-webbing'});web.name='Cabin plate / cargo webbing';}
  return web;
}
// What the supply ship brings, round the middle of its foot; its front at +z. Null where the file is missing or older.
export function deliveryLoad(kind,m){
  const name=kind==='water'?'deliveryWater':'deliveryRations';if(!cabinPlateReady('cargo',name))return null;
  const root=cabinPlate('cargo',[name],'delivery '+kind);root.name='Delivery load / '+kind;
  if(kind==='water'){addEquipmentLabelPlate(root,m,'water',{y:.305,z:.2088,width:.320,height:.160,border:.006,depth:.005});return root;}
  root.add(cabinPlate('cargo',['deliveryRationsCloth'],'delivery '+kind,{surface:webbing()}));
  for(const y of [.0010,.2828])addEquipmentLabelPlate(root,m,'rations',{y:y+.44*.270,z:.2188,width:.214,height:.107,border:.005,depth:.004});
  return root;
}
export function cargoStack(){
  const root=cabinPlate('cargo',['cargoStack'],'cargo');if(!root)return null;
  if(cabinPlateReady('cargo','cargoNet'))root.add(cabinPlate('cargo',['cargoNet'],'cargo net',{surface:webbing()}));
  return root;
}
