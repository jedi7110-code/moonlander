import * as THREE from 'three';
import {box,cylinder} from './materials.js';
import {createEVARifle,createRifleCradle} from './eva-gear.js';

export const EQUIPMENT_RACK={x:11.73,width:1.60,depth:-1.15,slots:[-.51,0,.51]};

export function createEquipmentRack(m,y){
  const root=new THREE.Group();root.name='EVA weapon rack';root.position.set(EQUIPMENT_RACK.x,y,EQUIPMENT_RACK.depth);
  box(root,m.dark,0,1.40,0,EQUIPMENT_RACK.width,2.22,.12,.045);
  box(root,m.rubber,0,1.40,.072,1.47,2.08,.025,.025);
  box(root,m.dark,0,2.50,.15,1.49,.075,.25,.015);
  box(root,m.coolLamp,0,2.464,.184,1.32,.015,.14,.005);
  for(const x of [-.75,.75])for(const yy of [.39,2.41])cylinder(root,m.metal,x,yy,.072,.016,.014,.016,8).rotation.x=Math.PI/2;
  for(const yy of [.64,1.60,2.16])box(root,m.metal,0,yy,.125,1.44,.045,.042,.009);
  const weapons=[];
  for(const [index,x]of EQUIPMENT_RACK.slots.entries()){
    const rifle=createEVARifle(),cradle=createRifleCradle();
    for(const part of [cradle,rifle]){part.position.set(x-.02,1.36,.285);root.add(part);}
    rifle.userData.rackSlot=index+1;weapons.push(rifle);
  }
  root.userData.weapons=weapons;return root;
}
