// The suits and rifles in the cabin itself, under its own lamps. Pictures go to a receiver on 127.0.0.1:8796.
//   Open a plain file of the site (…/obs/assets/obs/creature/ATTRIBUTION.txt), then:
//   const L=await import('/obs/@fs/…/studies/eva/look.js');await L.ready;await L.sheet('row.jpg',[L.VIEWS.row,L.VIEWS.near])
import * as C from '../crew-figures/cabin.js';
import {EVA_SPOT_LAYOUT} from '../../src/obs/lighting.js';

export const view=()=>C.view;
export const ready=C.ready.then(()=>{C.view.startupLighting.activate();C.view.startupLighting.update(60);});
const lift=EVA_SPOT_LAYOUT.floorY-C.deck;
export const VIEWS={
  row:{from:[9.9,1.6,5.2],to:[9.9,1.35,-.8],fov:40},near:{from:[8.3,1.7,1.6],to:[9.05,1.35,-.8],fov:50},
  head:{from:[9.3,1.98,.35],to:[9.05,1.93,-.7],fov:44},chest:{from:[8.9,1.75,.45],to:[9.05,1.70,-.7],fov:44},side:{from:[10.95,1.65,.45],to:[10.25,1.5,-.75],fov:62},
  arm:{from:[9.75,1.6,.10],to:[9.40,1.45,-.72],fov:44},legs:{from:[8.55,1.0,.75],to:[7.85,.85,-.7],fov:46},boots:{from:[9.55,.95,.35],to:[9.05,.55,-.65],fov:42},
  rack:{from:[11.5,1.6,1.7],to:[11.73,1.4,-1],fov:46},rifle:{from:[11.45,1.5,.35],to:[11.71,1.42,-.86],fov:52},muzzle:{from:[11.2,1.95,.0],to:[11.71,1.72,-.86],fov:46},
};
export function shoot({from,to,fov=34},width=960,height=700){return C.shoot({from:[from[0],from[1]+lift,from[2]],to:[to[0],to[1]+lift,to[2]],fov,width,height});}
export async function sheet(name,views,width=960,height=700){
  const image=C.row(views.map(v=>shoot(v,width,height)));
  return (await fetch('http://127.0.0.1:8796/'+name,{method:'POST',body:image.toDataURL('image/jpeg',.92)})).text();
}
