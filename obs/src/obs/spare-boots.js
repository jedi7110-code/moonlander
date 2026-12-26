// The second pair of each man, and what he took off before the lock: the very boots he wears (crew-boots.js), not a likeness.
import {Group} from 'three';
import {crewBoot,crewBootsReady} from './crew-boots.js';
import {HEIGHT} from './figure-size.js';
import {DECK,CABIN_FLOOR_Y} from './layout.js';

const KIND={milo:'brown',curtis:'black'},ANKLE=.107;       // height of the ankle, the boot's own origin, over its sole
// whose, floor, x, z, how each foot stands turned (left, right), how far apart
export const SPARE_BOOTS=[
  {who:'curtis',deck:'LIFE_SUPPORT',x:-15.555,z:-1.385,turn:[.16,-.05],apart:.150},   // under the coats of the left stairs
  {who:'curtis',deck:'HABITATION',x:15.800,z:-1.370,turn:[.06,-.19],apart:.155},      // by the crates of the right stairs
  {who:'milo',deck:'OPERATIONS',x:15.420,z:-.790,turn:[.24,-.13],apart:.165},         // before the bench of the ready room
];
let still={};
// Same leather and pictures, but lit like the men and not like the cabin's drawn parts.
function standing(material){
  if(still[material.name]?.map!==material.map||!still[material.name]){const own=material.clone();own.userData.cabinKeepSurface=true;still[material.name]=own;}
  return still[material.name];
}
export function createSpareBoots(){
  if(!crewBootsReady())return null;
  const root=new Group();root.name='Spare boots';
  for(const {who,deck,x,z,turn,apart}of SPARE_BOOTS){
    const pair=new Group(),size=HEIGHT[who]/HEIGHT.milo;pair.name=`Boots of ${who} / ${deck}`;pair.scale.setScalar(size);
    pair.position.set(x,CABIN_FLOOR_Y[DECK[deck]]+ANKLE*size,z);
    for(const [i,side]of [1,-1].entries()){
      const boot=crewBoot(side,KIND[who]);boot.material=standing(boot.material);boot.position.x=side*apart/2/size;boot.position.z=i*.018;boot.rotation.y=turn[i];pair.add(boot);
    }
    root.add(pair);
  }
  return root;
}
