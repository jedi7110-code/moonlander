import {finishPreparationSteps} from './background-preparation.js';
import * as THREE from 'three';
import {ASHTRAY,CONSOLE_SEAT,DECK} from './layout.js';
import {box,cylinder,rod,pipe} from './materials.js';
import {finishStaticCups} from './cabin-fixtures.js';
import {addFireExtinguishers} from './fire-extinguishers.js';
import {createPilotSeat} from './pilot-seats.js';
import {createMachinedMetals,finishMachinedFixtures} from './machined-metals.js';
import {createWallControlMaterials,createWallControlPanel} from './wall-control-panel.js';
import {addWallSwitchPanels} from './wall-switch-panels.js';
import {finishWallPrints} from './wall-prints.js';
import {addSmokingAshtray} from './smoking-props.js';
import {addEquipmentLabelPlate} from './equipment-labels.js';
import {createUnderdeckServiceTank} from './underdeck-tank.js';
import {createCoffeeMachine} from './coffee-machine.js';
import {createMaintenanceSprayCan} from './maintenance-spray.js';
import {deckFrameReady} from './deck-frame.js';
import {fitting} from './fittings.js';
import {fixture,smokingLetters} from './fixtures.js';
import {controlCabinet,furniture,furnitureReady,pilotSeat} from './furniture.js';

function tin(root,m,x,y,z,h=.22,r=.09,paint=m.enamel){
  cylinder(root,paint,x,y+h/2,z,r,h,r,12);
  cylinder(root,m.metal,x,y+h,z,r*1.05,.022,r*1.05,12);
  box(root,m.cloth,x,y+h*.52,z+r,.10,h*.35,.008);
}

function casePart(root,material,x,y,z,w,h,d,corner=.025){
  // Flat clipped corners and one bevel segment keep the shell rigid and cheap.
  const a=w/2,b=h/2,c=Math.min(corner,w*.18,h*.18),shape=new THREE.Shape();
  const points=[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];
  points.forEach(([px,py],i)=>i?shape.lineTo(px,py):shape.moveTo(px,py));shape.closePath();
  const bevel=Math.min(.006,d*.2),depth=d-2*bevel;
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:1});
  geometry.translate(0,0,-depth/2);
  const part=new THREE.Mesh(geometry,material);part.position.set(x,y,z);
  part.castShadow=part.receiveShadow=true;root.add(part);return part;
}

// `baked`: the moulded case of studies/fittings that has these measures (and hangs on that wall).
export function equipmentCase(root,m,paint,x,y,z,w=.66,h=.48,wallZ=null,baked=null){
  const group=new THREE.Group();group.name='Industrial / protective equipment case';
  group.position.set(x,y,z);root.add(group);
  const moulded=baked&&fitting(baked);
  if(moulded){
    group.add(moulded);addEquipmentLabelPlate(group,m,'parts',{y:h*.60,z:.1775,width:w*.22,height:w*.11,border:.006});return group;
  }
  // The rubber seam sits between separate body and lid shells, not on their faces.
  casePart(group,paint,0,h/2,-.04,w,h,.22,.040).name='Case body';
  casePart(group,m.rubber,0,h/2,.079,w+.006,h+.006,.014,.041).name='Case gasket';
  casePart(group,paint,0,h/2,.127,w+.012,h+.012,.082,.044).name='Case lid';

  // Moulded edge guards and shorter face ribs replace the old fabric straps.
  for(const side of [-1,1]){
    casePart(group,paint,side*(w/2-.038),h/2,.180,.047,h-.070,.040,.012);
    for(const yy of [.050,h-.050]){
      casePart(group,paint,side*(w/2-.078),yy,-.03,.11,.064,.258,.018);
    }
  }
  for(const fraction of [-.29,-.14,.14,.29]){
    casePart(group,paint,w*fraction,h*.44,.179,.025,h*.49,.028,.008);
  }
  for(const dx of [-w*.30,w*.30]){
    // Broad two-piece over-centre latches, with a recessed thumb pad.
    casePart(group,m.rubber,dx,h-.050,.183,.087,.112,.042,.012);
    box(group,m.dark,dx,h-.068,.207,.056,.040,.010);
    const pin=cylinder(group,m.metal,dx,h-.004,.193,.009,.085,.009,8);pin.rotation.z=Math.PI/2;
    box(group,m.rubber,dx,.028,-.024,.088,.055,.235);
  }

  // A rigid, hinged carry handle with an open hand space above the lid.
  for(const side of [-1,1]){
    box(group,m.rubber,side*w*.19,h+.012,-.027,.065,.040,.080);
    casePart(group,m.rubber,side*w*.18,h+.049,-.010,.027,.087,.043,.009);
  }
  casePart(group,m.rubber,0,h+.086,-.010,w*.39,.035,.051,.012);
  for(const dx of [-.047,0,.047])box(group,m.dark,dx,h+.086,.018,.008,.024,.005);

  const valve=cylinder(group,m.rubber,w*.38,h*.30,.179,.023,.022,.023,10);valve.rotation.x=Math.PI/2;
  box(group,m.dark,w*.38,h*.30,.192,.025,.005,.004);
  // Small, unlit inventory plate, so the hardware carries the silhouette.
  addEquipmentLabelPlate(group,m,'parts',{y:h*.78,z:.187,width:w*.22,height:w*.11,border:.006});

  if(wallZ!==null){
    // Two short wall stand-offs and a lower retaining cradle visibly support it.
    const wall=wallZ-z,back=-.151;
    for(const dx of [-w*.32,w*.32]){
      box(group,m.dark,dx,h*.48,wall,.050,h+.075,.030);
      for(const yy of [.012,h-.025])box(group,m.dark,dx,yy,(wall+back)/2,.044,.032,back-wall);
      box(group,m.rubber,dx,-.020,-.025,.067,.034,.28);
    }
  }else{
    for(const dx of [-w*.32,w*.32])box(group,m.rubber,dx,-.022,-.027,.073,.036,.22);
  }
  return group;
}

export function createLoungeCoffeeStation(m,casePaint,titanium){
  const root=new THREE.Group();root.name='Lounge coffee station';
  const machine=createCoffeeMachine(m,titanium);machine.position.set(0,.82,-1.12);root.add(machine);
  // Stow the case in front of the poster cupboard to the right (world x=11.55).
  // Leave the floor below the coffee machine clear for the visitor's reach.
  const hardCase=equipmentCase(root,m,casePaint,1.35,.04,-.46,.83,.43,null,'caseLounge');
  hardCase.rotation.y=.12;hardCase.name='Lounge protective equipment case';
  const spray=createMaintenanceSprayCan(m,machine.getObjectByName('Coffee / machined side cheek')?.material??titanium);
  // Rest on the flat top of the case body, outside the handle and its mounts.
  spray.position.set(-.285,.436,-.035);spray.rotation.y=-.26;hardCase.add(spray);
  root.userData.coffeeMachine=machine;root.userData.hardCase=hardCase;root.userData.maintenanceSpray=spray;
  return root;
}

function heavyServices(root,m,y){
  for(const [left,right]of [[-12.7,-3.3],[1.05,12.65]]){
    const mid=(left+right)/2;
    rod(root,m.pipeSteel,[left,y-.37,2.95],[right,y-.37,2.95],.09);
    rod(root,m.rubber,[left,y-.55,2.86],[right,y-.55,2.86],.046);
    for(let x=left+.2;x<right;x+=1.23){
      const flange=cylinder(root,m.metal,x,y-.37,2.95,.145,.058,.145,12);flange.rotation.z=Math.PI/2;
      box(root,m.dark,x,y-.39,2.89,.085,.43,.40);
      for(const dz of [-.09,.09]){
        const bolt=cylinder(root,m.brass,x+.037,y-.37,2.95+dz,.018,.031,.018,6);bolt.rotation.z=Math.PI/2;
      }
    }
    box(root,m.enamel,mid,y-.27,2.98,.84,.24,.15);
    for(let i=0;i<5;i++)box(root,m.dark,mid-.31+i*.15,y-.27,3.061,.045,.15,.009);
  }
}

function underdeck(root,m){
  const tanks=new THREE.Group();tanks.name='Underdeck service tanks';root.add(tanks);
  for(const [x,length]of [[-10.6,2.6],[-6.7,2.8],[3.3,2.4],[7.45,2.5]]){
    const tank=createUnderdeckServiceTank(m,length);tank.position.set(x,-.91,.74);tanks.add(tank);
  }
  for(const x of [-3.9,10.4]){
    box(tanks,m.dark,x,-.84,.8,1.02,.62,.60);
    for(let i=0;i<7;i++)box(tanks,m.metal,x-.40+i*.13,-.84,1.12,.025,.43,.04);
    pipe(tanks,m.cable,[[x-.52,-.56,1],[x-.72,-1.2,1],[x+.64,-1.20,1],[x+.51,-.58,1]],.039);
  }
}

function arrangeConsoleChairs(parent,floor,metals){
  // The source ship's single console chair is an unnamed, unbatched group.
  const chair=parent.children.find(object=>object.isGroup&&object.position.x===-8.8&&
    object.position.y===floor&&object.position.z===.82&&object.rotation.y===Math.PI);
  chair?.removeFromParent();
  const middle=pilotSeat(1,{moving:true}),baked=[pilotSeat(0),middle?.seat,pilotSeat(2)];
  if(baked[0]){
    // (the middle one turns when somebody sits down in it, its foot does not: buildShip takes the seat out of the fixed parts)
    middle.foot.name='Console chair 2 / foot';middle.foot.position.set(CONSOLE_SEAT.x,floor,CONSOLE_SEAT.z);middle.foot.rotation.y=CONSOLE_SEAT.yaw;parent.add(middle.foot);
    baked.forEach((seat,index)=>{
      seat.name=`Console chair ${index+1}`;
      // The middle one stands turned as Milo sits in it; the others look at their desks.
      seat.position.set(-10.2+index*1.63,floor,index===1?CONSOLE_SEAT.z:.80);seat.rotation.y=index===1?CONSOLE_SEAT.yaw:Math.PI*[1.03,1,.97][index];parent.add(seat);
    });
    return;
  }
  const pilot=createPilotSeat(metals);
  const chairs=[pilot,pilot.clone(),pilot.clone()];
  chairs.forEach((seat,index)=>{
    seat.name=`Console chair ${index+1}`;
    seat.position.set(-10.2+index*1.63,floor,.82);
    seat.rotation.y=Math.PI;
    parent.add(seat);
  });
}

export function addCabinDressing(parent,m,floors){return finishPreparationSteps(addCabinDressingSteps(parent,m,floors));}
export function* addCabinDressingSteps(parent,m,floors){
  const root=new THREE.Group();root.name='Cabin dressing';parent.add(root);
  const [habitation,operations,bottom]=[floors[DECK.HABITATION],floors[DECK.OPERATIONS],floors[DECK.LIFE_SUPPORT]];
  const casePaint=new THREE.MeshStandardMaterial({name:'Industrial / graphite polymer cases',color:0x62695b,roughness:.86,metalness:0,bumpMap:m.enamel.bumpMap,bumpScale:.0008});
  const metals=createMachinedMetals();
  arrangeConsoleChairs(parent,operations,metals);
  yield;
  finishMachinedFixtures(parent,m,metals);
  yield;
  finishWallPrints(parent,m,habitation);
  yield;
  // (the baked deck frame has its own lines under the beams and its own keel)
  if(!deckFrameReady()){for(const y of floors){heavyServices(root,m,y);yield;}underdeck(root,m);}
  yield;
  const extinguishers=addFireExtinguishers(root,m,floors);
  const switches=addWallSwitchPanels(root,floors);

  yield;
  const coffeeStation=createLoungeCoffeeStation(m,casePaint,parent.getObjectByName('Sofa floor-reaching arm')?.material??parent.getObjectByName('Lounge furniture')?.userData.titanium);
  coffeeStation.position.set(10.20,habitation,0);root.add(coffeeStation);
  let controlMaterials=null;
  // Bathroom-side bulkhead is recessed farther than the operations wall lining.
  // Place the rear of each enclosure against its wall, including the shell bevel.
  for(const [x,y,w,wallZ]of [[-8.57,habitation+1.64,.70,-1.87],[-12.02,operations+1.7,.67,-1.606],[-5.74,operations+1.42,.48,-1.606]]){
    const cabinet=controlCabinet(w)??createWallControlPanel(controlMaterials??=createWallControlMaterials(),w),rear=new THREE.Box3().setFromObject(cabinet).min.z;
    cabinet.position.set(x,y,wallZ-rear);root.add(cabinet);
  }
  yield;
  const toiletCasePaint=casePaint.clone();
  toiletCasePaint.name='Industrial / warm yellow toilet case';toiletCasePaint.color.setHex(0xe2ae35);
  equipmentCase(root,m,toiletCasePaint,-8.56,habitation+.42,-1.69,.66,.46,-1.87,'caseBath');
  const smokers=fixture('smokingPoint','smoking point');
  if(smokers){smokers.name='Red ashtray / shower left';smokers.position.set(ASHTRAY.x,habitation,0);smokers.add(smokingLetters());root.add(smokers);}
  const shelf=smokers??furniture('ashShelf');if(smokers);else if(shelf)root.add(shelf);else box(root,m.dark,-11.89,habitation+.80,-.99,.63,.065,.53);
  if(!smokers)addSmokingAshtray(root,m,habitation);

  // Keep the kitchen worktop props, without an overhead provision shelf.
  yield;
  const worktop=bottom+1.0+.07/2; // Counter centre and half its thickness.
  if(!furnitureReady('galley')){                          // the baked galley has its own kettle there
    tin(root,m,-10.03,worktop,-.26,.33,.13,m.metal);
    const handle=new THREE.Mesh(new THREE.TorusGeometry(.15,.024,6,16,Math.PI),m.dark);handle.position.set(-10.03,worktop+.345,-.26);root.add(handle);
    rod(root,m.metal,[-9.94,worktop+.205,-.26],[-9.81,worktop+.285,-.26],.034);
  }
  // The floor space left of the galley is reserved for the waste incinerator.

  // The cargo rack and its tensioned webbing are built together in cargo-bay.js.
  equipmentCase(root,m,casePaint,12.00,bottom+1.47,-.96,.60,.30,-1.24,'caseCargo');
  const gymCase=equipmentCase(root,m,casePaint,1.8,bottom,-.89,.94,.48,null,'caseGym');
  gymCase.name='Life support cargo case';
  // Lay the lid upward and the handle toward the aisle, with a slight floor yaw.
  gymCase.rotation.set(-Math.PI/2,-.18,Math.PI,'YXZ');
  const caseBounds=new THREE.Box3().setFromObject(gymCase),caseCenter=caseBounds.getCenter(new THREE.Vector3());
  gymCase.position.x+=1.8-caseCenter.x;gymCase.position.z+=-.89-caseCenter.z;
  gymCase.position.y+=bottom-caseBounds.min.y;
  // Keep the EVA preparation aisle clear; the former case at x=10.02 sat
  // directly in front of the third hanging suit.
  yield;
  finishStaticCups(parent);
  // Detached templates share the actual geometry and atlases, without retaining
  // the entire unbatched ship through a parent reference.
  root.userData.viewingWallFixtures=Object.fromEntries(Object.entries({
    switchWide:switches.getObjectByName('Wall switches / Console auxiliary'),
    switchTall:switches.getObjectByName('Wall switches / Operations doorway'),
    switchSquare:switches.getObjectByName('Wall switches / Medical lighting'),
    cabinet:root.getObjectByName('Wall auxiliary control cabinet'),
    extinguisher:extinguishers[0],
  }).map(([name,source])=>{const copy=source.clone();copy.position.set(0,0,0);return[name,copy];}));
  return root;
}
