import {loadCrewHead} from './crew-head.js';

export {MILO_NAPE_TATTOO,NAPE_TATTOO_GLSL} from './crew-head.js';
// Where the skull sits over the neck, in metres ahead of the scan's own place; built into the head's shape.
// (It used to be 2.5 cm forward, which read as a stoop over a phone.)
export const MILO_HEAD_FORWARD=-.012;
export const MILO_BEARD_STYLES={
  trimmed:{label:'整えた短い髭',strength:0},
  rough:{label:'伸びかけの髭',strength:.5},
  full:{label:'伸びた髭',strength:1},
};
export const MILO_HAIR_STYLES={
  crop:{label:'短髪',description:'横と後ろは刈り上げ、前髪は立てて後ろへ流す',length:0},
  reference:{label:'伸びた髪',description:'15日後の長さ',length:1},
};
// `onProgress` reports this loader's own 0..1; the connection gauge otherwise waits through it.
export async function loadMiloHead(base,{copy,onProgress=()=>{}}={}){
  const head=await loadCrewHead('milo',{copy,onProgress}),user=head.userData;
  user.appearance={hair:'crop',beard:'trimmed'};
  user.setAppearance=({hair=user.appearance.hair,beard=user.appearance.beard}={})=>{
    if(!MILO_HAIR_STYLES[hair])hair='crop';if(!MILO_BEARD_STYLES[beard])beard='trimmed';
    user.appearance={hair,beard};user.setGrowth(MILO_HAIR_STYLES[hair].length,MILO_BEARD_STYLES[beard].strength);
  };
  return head;
}
