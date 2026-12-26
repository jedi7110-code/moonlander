import * as THREE from 'three';
import {box,cylinder} from './materials.js';
import {RIFLE_DEPTH,RIFLE_ROWS,fixture,fixtureReady,rifleLetters} from './fixtures.js';
import {createEVARifle,createRifleCradle} from './eva-gear.js';

export const RIFLE_CABINET_X=11.745;
export const EQUIPMENT_RACK={x:11.73,width:1.60,depth:-1.15,rows:[2.005,1.495,.985]};

// The rifles lie one over the other, muzzle towards the outer hatch and grip down.
const lie=(part,...at)=>{part.position.set(...at);part.rotation.z=-Math.PI/2;return part;};
export const createEquipmentRack=(m,y)=>createRifleCabinet(y)??createRifleBoard(m,y);
// studies/fixtures/build/gunrack.py
function createRifleCabinet(y){
  if(!fixtureReady('gunRack','gunSlot'))return null;
  const root=fixture('gunRack','rifleRack'),weapons=[];root.name='EVA weapon rack';root.position.set(RIFLE_CABINET_X,y,0);
  const lamp=new THREE.MeshStandardMaterial({name:'Rifle rack / ready lamp',color:0x141613,roughness:.35,emissive:0x46d07a,emissiveIntensity:1.1}),bead=new THREE.SphereGeometry(.0105,12,8);
  lamp.userData.cabinKeepSurface=lamp.userData.cabinNoOutline=true;
  for(const [index,row]of RIFLE_ROWS.entries()){
    const slot=fixture('gunSlot','rifleRack'),rifle=lie(createEVARifle(),0,row,RIFLE_DEPTH),light=new THREE.Mesh(bead,lamp);slot.position.set(0,row,RIFLE_DEPTH);
    light.name='Rifle rack lamp / ready';light.position.set(.7755,row+.0665,-.8275);light.castShadow=false;light.userData.castShadow=false;
    root.add(slot,rifle,light);rifle.userData.rackSlot=index+1;weapons.push(rifle);
  }
  root.add(rifleLetters());root.userData.weapons=weapons;return root;
}
// Where the file is missing: a plain board.
function createRifleBoard(m,y){
  const root=new THREE.Group();root.name='EVA weapon rack';root.position.set(EQUIPMENT_RACK.x,y,EQUIPMENT_RACK.depth);
  box(root,m.dark,0,1.40,0,EQUIPMENT_RACK.width,2.22,.12,.045);
  box(root,m.rubber,0,1.40,.072,1.47,2.08,.025,.025);
  box(root,m.dark,0,2.50,.15,1.49,.075,.25,.015);
  box(root,m.coolLamp,0,2.464,.184,1.32,.015,.14,.005);
  for(const x of [-.75,.75])for(const yy of [.39,2.41])cylinder(root,m.metal,x,yy,.072,.016,.014,.016,8).rotation.x=Math.PI/2;
  for(const yy of [.64,1.60,2.16])box(root,m.metal,0,yy,.125,1.44,.045,.042,.009);
  const weapons=[];
  for(const [index,row]of EQUIPMENT_RACK.rows.entries()){
    const rifle=createEVARifle(),cradle=createRifleCradle();
    root.add(lie(cradle,.05,row,.285),lie(rifle,.05,row,.285));
    rifle.userData.rackSlot=index+1;weapons.push(rifle);
  }
  root.userData.weapons=weapons;return root;
}
