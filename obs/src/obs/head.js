import {loadCrewHead} from './crew-head.js';

export {MILO_NAPE_TATTOO,NAPE_TATTOO_GLSL} from './crew-head.js';
// Where the skull sits over the neck, in metres ahead of the scan's own place; built into the head's shape.
// (It used to be 2.5 cm forward, which read as a stoop over a phone.)
export const MILO_HEAD_FORWARD=-.012;
export const MILO_BEARD_STYLES={
  none:{label:'なし',strength:0},
  light:{label:'薄い無精髭',strength:.22},
  rough:{label:'濃い無精髭',strength:.5},
};
export const MILO_HAIR_STYLES={
  crop:{label:'短髪',description:'散髪したての短い髪',length:0},
  reference:{label:'伸びた髪',description:'15日後の長さ',length:1},
};
// `onProgress` reports this loader's own 0..1; the connection gauge otherwise waits through it.
export async function loadMiloHead(base,{copy,onProgress=()=>{}}={}){
  const head=await loadCrewHead('milo',{copy,onProgress}),user=head.userData;
  user.appearance={hair:'crop',beard:'none'};
  user.setAppearance=({hair=user.appearance.hair,beard=user.appearance.beard}={})=>{
    if(!MILO_HAIR_STYLES[hair])hair='crop';if(!MILO_BEARD_STYLES[beard])beard='none';
    user.appearance={hair,beard};user.setGrowth(MILO_HAIR_STYLES[hair].length,MILO_BEARD_STYLES[beard].strength);
  };
  return head;
}
