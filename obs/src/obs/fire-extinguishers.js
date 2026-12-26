import * as THREE from 'three';
import {box,cylinder,rod,pipe} from './materials.js';
import {addEquipmentLabel} from './equipment-labels.js';
import {fixture,fixtureReady} from './fixtures.js';

// Shared geometry and materials are merged with the static cabin.
export function addFireExtinguishers(parent,m,floors){
  if(fixtureReady('extinguisher','extinguisherHose','extinguisherMount')){
    const bottle=fixture('extinguisher','fire extinguisher');
    // from studies/fixtures/build: bottle, hose and cradle
    const unit=new THREE.Group(),hose=fixture('extinguisherHose','fire extinguisher');hose.name='Fire extinguisher / continuous hose';
    unit.add(bottle,hose);printed(unit,m,.0838);
    return hung(parent,unit,fixture('extinguisherMount','fire extinguisher'),floors);
  }
  const unit=new THREE.Group();
  const red=new THREE.MeshStandardMaterial({name:'Fire extinguisher / red enamel',color:0xa23f35,roughness:.43,metalness:.06});
  const black=new THREE.MeshStandardMaterial({name:'Fire extinguisher / hose',color:0x202525,roughness:.78});
  const white=new THREE.MeshStandardMaterial({name:'Fire extinguisher / gauge',color:0xf3f1df,roughness:.52});

  // Rear bracket meets the wall; the bottle stays behind the walking aisle.
  const bracket=new THREE.Group();
  box(bracket,m.metal,0,.30,-.17,.22,.59,.05,.015);
  box(bracket,black,0,.015,-.04,.25,.035,.25,.008);
  const profile=[[0,0],[.082,0],[.108,.025],[.116,.055],[.116,.425],[.108,.475],[.08,.51],[.038,.535],[.038,.565],[0,.565]];
  const body=new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),20),red);
  body.castShadow=true;body.receiveShadow=true;unit.add(body);
  const strap=new THREE.Mesh(new THREE.TorusGeometry(.119,.013,6,20),black);
  strap.rotation.x=Math.PI/2;strap.position.y=.13;unit.add(strap);

  cylinder(unit,m.metal,0,.588,0,.036,.067,.036,12);
  rod(unit,black,[-.025,.612,0],[.122,.626,0],.021);
  rod(unit,red,[-.025,.648,0],[.128,.652,0],.017);
  const pin=new THREE.Mesh(new THREE.TorusGeometry(.027,.006,5,12),m.brass);
  pin.position.set(-.048,.615,.042);unit.add(pin);
  // Let the hose end downward; no separate reversed tip at the bottom.
  pipe(unit,black,[[.028,.586,-.005],[.12,.579,-.02],[.178,.472,-.012],[.178,.225,.015],[.161,.175,.033]],.019).name='Fire extinguisher / continuous hose';

  cylinder(unit,m.metal,0,.542,.056,.042,.048,.042,16).rotation.x=Math.PI/2;
  cylinder(unit,white,0,.542,.083,.032,.008,.032,16).rotation.x=Math.PI/2;
  printed(unit,m,.089);
  return hung(parent,unit,bracket,floors);
}

function printed(unit,m,gauge){
  addEquipmentLabel(unit,m,'gauge',{y:.542,z:gauge,width:.063,round:true});
  addEquipmentLabel(unit,m,'extinguisher',{y:.292,width:.146,height:.292,radius:.118});
  const inspection=addEquipmentLabel(unit,m,'inspection',{y:.315,width:.078,height:.078,radius:.1185});
  inspection.rotation.y=-1.43;
}

function hung(parent,unit,bracket,floors){
  // Same position on every deck, above the cat duct and right of the ladder.
  return floors.map((floor,index)=>{
    const placed=unit.clone();placed.name=`Fire extinguisher deck ${index+1}`;
    placed.position.set(.99,floor+1.02,-1.405);parent.add(placed);
    const mount=bracket.clone();mount.position.copy(placed.position);parent.add(mount);
    return placed;
  });
}
