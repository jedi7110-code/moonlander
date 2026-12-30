import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {cabinPlateReady} from '../src/obs/cabin-plate.js';
import {useRoomPlates} from '../src/obs/room-plates.js';
import {FLOOR_Y} from '../src/obs/ship.js';
import {CABIN_AISLE,CONSOLE_DESK,CONSOLE_SEAT,DECK,HYDRO_TRAY,WASTE_INCINERATOR,getStation} from '../src/obs/layout.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {BIKE,animateGym,createGym,cyclingFootPosition} from '../src/obs/gym.js';
import {applyGymTransferPose} from '../src/obs/gym-pose.js';
import {GALLEY} from '../src/obs/galley.js';
import {MED_BED} from '../src/obs/medical.js';
import {BUNK_BED,BUNK_TRAY} from '../src/obs/recline.js';
import {animateBunk} from '../src/obs/bunk.js';
import {animatePocketShutter} from '../src/obs/shutter.js';
import {LOCKER_CALENDAR,LOCKER_POSTER,LOUNGE_LOCKER_MAGAZINES} from '../src/obs/wall-prints.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {doubledFaces} from './helpers/doubled-faces.js';
import {createViewingWall,cabinWallMaterials} from '../src/obs/viewing-wall.js';
import {VIEWING_WALL} from '../src/obs/viewing-wall-profile.js';

const plain=buildSurfaceFixture({stairTower:true});
const file=await readFile(new URL('../public/assets/obs/rooms/rooms.bin',import.meta.url)),data=await unpackCraft(file);
useRoomPlates(data);
const ship=buildSurfaceFixture({stairTower:true});
for(const {staticMesh,animated}of [plain,ship]){staticMesh.updateMatrixWorld(true);animated.updateMatrixWorld(true);}
test.after(()=>{disposeSurfaceFixture(ship);disposeSurfaceFixture(plain);});

const roots=[ship.staticMesh,ship.animated],[OPS,HAB]=[FLOOR_Y[DECK.OPERATIONS],FLOOR_Y[DECK.HABITATION]];
const piece=name=>{for(const root of roots){const found=root.getObjectByName(`Furniture / ${name}`);if(found)return found;}return null;};
const plates=root=>{const out=[];root.traverse(mesh=>{if(mesh.isMesh&&mesh.name.startsWith('Cabin plate / '))out.push(mesh);});return out;};
const box=name=>{const out=new Box3();for(const mesh of plates(piece(name)))out.expandByObject(mesh,true);return out;};
const ray=new Raycaster(),down=new Vector3(0,-1,0),ahead=new Vector3(0,0,-1);
const top=(name,x,from,z)=>{ray.set(new Vector3(x,from,z),down);return ray.intersectObjects(plates(piece(name)),false)[0]?.point.y;};
const face=(name,x,y,from=1.5)=>{ray.set(new Vector3(x,y,from),ahead);return ray.intersectObjects(plates(piece(name)),false)[0]?.point.z;};
const near=(value,want,by,why)=>assert.ok(value!==undefined&&Math.abs(value-want)<=by,`${why}: ${value?.toFixed(4)} instead of ${want}`);

test('every shape in the file has its place in the ship, and the file stays small',()=>{
  assert.ok(file.length<1.9e6,`${file.length} bytes to download`);
  const standing=new Set(roots.flatMap(plates).map(mesh=>mesh.name.slice('Cabin plate / '.length))),missing=Object.keys(data.nodes).filter(name=>!standing.has(name));assert.deepEqual(missing,[]);
  let triangles=0;for(const root of roots)for(const mesh of plates(root))triangles+=mesh.geometry.index.count/3;
  assert.ok(triangles<370000,`${triangles} triangles`);
  assert.equal(cabinPlateReady('rooms','galley'),true);assert.equal(cabinPlateReady('rooms','no such thing'),false);
});

test('the plain parts it replaces are gone, so nothing shows through',()=>{
  const names=new Set();for(const root of roots)root.traverse(o=>names.add(o.name));
  for(const name of ['Aircraft cabin galley','Fixed capsule plinth','Tray mattress','Supply hatch receiving plinth','Oxblood supply hatch leaf','Shallow cup tray','Coolant pipe collar','Rear wall thin service pipe','Gym dumbbell wall plate','Humidity recovery hood','Nutrient reservoir','Waste door leaf','Sign: SUPPLY HATCH','Sign: COOLANT LOOP 02'])
    assert.ok(!names.has(name),name);
  // Without the file they are all still there.
  const before=new Set();for(const root of [plain.staticMesh,plain.animated])root.traverse(o=>before.add(o.name));
  for(const name of ['Aircraft cabin galley','Fixed capsule plinth','Supply hatch receiving plinth','Sign: SUPPLY HATCH','Rear wall thin service pipe'])assert.ok(before.has(name),name);
});

test('nothing reaches into the lane the crew walk, and everything stands on its deck',()=>{
  const body=.17;
  for(const [name,floor]of [['lockerHab',HAB],['lockerLounge',HAB],['waterStation',0],['medCabinet',OPS],['coolant',0],['supplyHatch',0],['incinerator',0],['bunkBase',HAB],['galley',0],['growRack',0]]){
    const b=box(name);near(b.min.y,floor,.012,`${name} on its floor`);
    assert.ok(b.max.z<CABIN_AISLE.crewZ-(name==='supplyHatch'?.02:body),`${name} reaches z=${b.max.z.toFixed(3)}`);
  }
  for(let i=0;i<3;i++){const b=new Box3();for(const mesh of plates(ship.staticMesh))if(mesh.name==='Cabin plate / pilotDesk'&&Math.abs(mesh.getWorldPosition(new Vector3()).x+10.2-i*1.63)<.01)b.expandByObject(mesh,true);near(b.min.y,OPS,.012,'desk on its floor');assert.ok(b.max.z<.40);}
});

test('hands find worktop, basin, hob and door fronts of the galley where they were',()=>{
  const x=GALLEY.x,{sink}=GALLEY;
  for(const [dx,z]of [[.095,.10],[-.17,.10],[-.12,-.55],[.10,-.80]])near(top('galley',x+dx,1.30,z),GALLEY.top,.004,`worktop at ${dx}, ${z}`);
  near(top('galley',x+sink.x-.1,1.30,sink.z+.05),sink.bottom,.006,'bottom of the basin');
  for(const dx of [-1.06,-.51])for(const z of [-.58,-.17])near(top('galley',x+dx+.165,1.30,z),1.073,.006,'cooking zone');
  const b=box('galley');near(b.min.x,x-GALLEY.width/2,.02,'left end');near(b.max.x,x+GALLEY.width/2,.02,'right end');near(b.max.y,GALLEY.height,.02,'top');
  // The saucepan, the kettle's pouring hand and the tap keep free air over the counter.
  for(const [dx,z]of [[-.51,-.17],[-1.06,-.17],[.40,-.10]])assert.ok(top('galley',x+dx,2.2,z)<1.10,`something hangs over ${dx}, ${z}`);
});

test('the mug stands on the water station\'s tray, clear of the taps',()=>{
  const x=-3.784;near(top('waterStation',x-.17,1.20,HYDRO_TRAY.cupZ),1.067,.006,'tray');
  const mug=new Box3().setFromObject(ship.diningDocks.hydro.mug);assert.ok(mug.min.y>1.058&&mug.min.y<1.078,`mug at ${mug.min.y.toFixed(3)}`);
  const b=new Box3(new Vector3(x-.26,mug.min.y+.012,mug.min.z),new Vector3(x-.08,mug.max.y+.03,mug.max.z)),p=new Vector3();
  for(const mesh of plates(piece('waterStation'))){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)assert.ok(!b.containsPoint(p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)),'the mug touches the station');}
});

test('posters and magazines hang flat on the locker doors',()=>{
  for(const [name,front,prints]of [['lockerLounge',-.672,[LOCKER_CALENDAR,LOCKER_POSTER]],['lockerHab',-.702,LOUNGE_LOCKER_MAGAZINES]])for(const print of prints){
    const tall=print.aspect??1.1;for(const u of [-.46,0,.46])for(const v of [-.46,0,.46])near(face(name,print.x+u*print.width,HAB+print.height+v*print.width*tall),front,.0012,`${name} behind ${print.file??'print'} at ${u}, ${v}`);
  }
});

test('the screens of the desks and the sick bay look out of open frames',()=>{
  for(let i=0;i<3;i++)for(const u of [-.49,0,.49])for(const v of [-.48,0,.48]){
    const x=-10.2+i*1.63-.1+u*.998,y=OPS+1.73+v*.61;ray.set(new Vector3(x,y,1),ahead);
    const hit=ray.intersectObjects(plates(ship.staticMesh).filter(mesh=>mesh.name==='Cabin plate / pilotDesk'),false)[0];
    assert.ok(!hit||hit.point.z<-.4515,`desk ${i+1}: plate at z=${hit?.point.z.toFixed(4)} in front of the glass`);
  }
  for(const u of [-.49,0,.49])for(const v of [-.48,0,.48])assert.ok(face('medWall',3.75+u*1.16,OPS+1.87+v*.65)<-.676,'the monitor of the sick bay');
});

test('beds: sleeper and patient lie as high as before',()=>{
  const bed=x=>top('bunkBed',-4.18+x,HAB+1.2,BUNK_BED.depth);
  for(const x of [-.2,.3,.8])near(bed(x)-HAB,BUNK_BED.top,.016,`blanket at ${x}`);
  near(bed(-.87)-HAB,.675,.02,'pillow');
  for(const x of [-.4,.3,1.1])near(top('medCouch',MED_BED.x+x,OPS+1.3,MED_BED.depth)-OPS,MED_BED.top+.012,.008,`couch at ${x}`);
  // The tray slides out over its plinth without touching it.
  const shut=box('bunkBed'),base=box('bunkBase');animateBunk(ship.bunk,{open:1,tray:1,occupied:false});ship.animated.updateMatrixWorld(true);
  const out=box('bunkBed');near(out.max.z-shut.max.z,BUNK_TRAY.travel,.001,'travel');near(box('bunkBase').max.z,base.max.z,1e-6,'the plinth stays');assert.ok(out.min.y>HAB+.30);
  animateBunk(ship.bunk,{open:0,tray:0,occupied:false});ship.animated.updateMatrixWorld(true);
});

test('cargo rolls out over the lifting table at the old height',()=>{
  for(const x of [9.02,8.32,9.72,8.02])for(const z of [-1.3,-.4,.32,.6])near(top('supplyHatch',x,1.9,z),.6725,.03,`table at ${x}, ${z}`);
  ray.set(new Vector3(9.02,.95,1),ahead);assert.ok(!ray.intersectObjects(plates(piece('supplyHatch')),false).length,'the way through the hatch is free');
});

test('sliding leaves carry the cutting planes of their pockets and clear the wall behind',()=>{
  const doors=[ship.bathrooms.shower.door,ship.bathrooms.toilet.door,ship.hatchDoor],used=new Set();
  for(const door of doors){
    const leaf=plates(door);assert.ok(leaf.length);
    for(const {material}of leaf){assert.equal(material.clippingPlanes?.length,2);assert.equal(material.userData.cabinBaked,true);used.add(material);}
    door.traverse(mesh=>{if(mesh.isMesh)assert.equal(mesh.material.clippingPlanes?.length,2,mesh.name);});
    const closed=new Box3();for(const mesh of leaf)closed.expandByObject(mesh,true);assert.ok(closed.max.z<-1.50,`shut: z=${closed.max.z.toFixed(3)}`);
    animatePocketShutter(door,.5);door.updateMatrixWorld(true);const moving=new Box3();for(const mesh of leaf)moving.expandByObject(mesh,true);
    assert.ok(moving.max.z<-1.60&&moving.min.z>-2.21,`sliding: z ${moving.min.z.toFixed(3)}..${moving.max.z.toFixed(3)}`);animatePocketShutter(door,0);door.updateMatrixWorld(true);
  }
  assert.equal(used.size,3,'one material for each pocket');
  for(const mesh of plates(piece('galley')))assert.ok(!mesh.material.clippingPlanes?.length,'the shared material is not cut');
});

test('the incinerator opens on a real chamber, its flap swings clear of the unit',()=>{
  const {x,z,depth}=WASTE_INCINERATOR,front=z+depth/2;ship.incinerator.update(1,false);ship.animated.updateMatrixWorld(true);
  const flap=box('incineratorDoor');assert.ok(flap.max.y<.32&&flap.max.z<CABIN_AISLE.crewZ+.05,`flap to y=${flap.max.y.toFixed(3)}, z=${flap.max.z.toFixed(3)}`);
  assert.ok(face('incinerator',x,.56)<front-.45,'a deep chamber');ship.incinerator.update(0,false);ship.animated.updateMatrixWorld(true);
  assert.ok(face('incineratorDoor',x,.56)>front,'shut again');
});

test('letters lie on their plates, neither buried nor in the air',()=>{
  const p=new Vector3(),n=new Vector3(),off=[];let checked=0;
  for(const root of roots)root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.name.startsWith('Furniture lettering'))return;const {position,normal}=mesh.geometry.attributes,own=plates(mesh.parent);mesh.parent.traverse(part=>{if(part.name==='Switch cap face')own.push(part);});
    for(let i=0;i<position.count;i+=4){
      p.set(0,0,0);for(let k=0;k<4;k++)p.add(new Vector3().fromBufferAttribute(position,i+k));p.divideScalar(4).applyMatrix4(mesh.matrixWorld);n.fromBufferAttribute(normal,i).transformDirection(mesh.matrixWorld);
      ray.set(p.clone().addScaledVector(n,.05),n.clone().negate());const hit=ray.intersectObjects(own,false)[0];checked++;
      if(!hit||hit.distance<.0502||hit.distance>.0575)off.push(`${mesh.name} #${i/4}: ${hit?((hit.distance-.05)*1000).toFixed(1)+' mm':'nothing behind'}`);
    }
  });
  assert.ok(checked>45,`${checked} signs`);assert.deepEqual(off,[]);
});

const material=new MeshStandardMaterial(),anyone=()=>createMilo(new Proxy({},{get:()=>material}));


test('Milo sits in the middle pilot\'s seat: hips on its cushion, calves clear of its foot',()=>{
  const seat=ship.consoleChair,milo=anyone(),base=ship.staticMesh.getObjectByName('Console chair 2 / foot');
  assert.equal(seat.name,'Console chair 2');assert.equal(ship.staticMesh.getObjectByName('Console chair 2'),undefined,'the seat turns: it is not among the fixed parts');
  assert.deepEqual(plates(base).map(mesh=>mesh.name),['Cabin plate / seatBase']);assert.ok(!plates(seat).some(mesh=>mesh.name.endsWith('seatBase')),'its foot does not turn with it');
  near(base.position.x,CONSOLE_SEAT.x,1e-9,'foot x');near(base.position.z,CONSOLE_SEAT.z,1e-9,'foot z');for(const other of [1,3])assert.ok(ship.staticMesh.getObjectByName(`Console chair ${other}`));
  assert.ok(Math.abs((getStation('console').x-700)*.022-CONSOLE_SEAT.x)<1e-9,'he walks to that very seat');
  near(seat.position.x,CONSOLE_SEAT.x,1e-9,'x');near(seat.position.z,CONSOLE_SEAT.z,1e-9,'z');near(seat.rotation.y,CONSOLE_SEAT.yaw,1e-9,'turn');
  milo.position.set(CONSOLE_SEAT.x,OPS,CONSOLE_SEAT.z);for(let i=0;i<90;i++)animateMilo(milo,{action:'console',moving:false,climbing:false,facing:1,time:i/30,actionTime:i/30,dt:1/30});
  near(milo.rotation.y,CONSOLE_SEAT.yaw,.02,'he turns as the seat stands');milo.updateMatrixWorld(true);
  const under=(x,z)=>{const p=seat.localToWorld(new Vector3(x,1.2,z));ray.set(p,down);return ray.intersectObjects(plates(seat).filter(mesh=>mesh.name==='Cabin plate / pilotSeat'),false)[0].point.y-OPS;};
  for(const x of [-.13,.13])near(under(x,.03),CONSOLE_SEAT.top,.014,'cushion under the hips');
  const pelvis=milo.userData.body.localToWorld(new Vector3(0,.988-.134,0)).y-OPS;near(pelvis,CONSOLE_SEAT.top,.006,'his weight rests on it');
  seat.updateMatrixWorld(true);const back=seat.matrixWorld.clone().invert();
  for(const {knee,boot}of milo.userData.legs)for(let t=0;t<=1;t+=.1){
    // Along the shin, in the seat's own frame: nothing within a hand's breadth.
    const p=knee.getWorldPosition(new Vector3()).lerp(boot.getWorldPosition(new Vector3()),t).applyMatrix4(back);if(p.y>.40)continue;
    let gap=Infinity;const q=new Vector3();for(const mesh of plates(seat)){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)gap=Math.min(gap,q.fromBufferAttribute(position,i).distanceTo(p));}
    assert.ok(gap>.075,`shin ${gap.toFixed(3)} m from the seat at y=${p.y.toFixed(2)}`);
  }
});

test('the controls lie under the elbows of the sitter: palms on the keys, room for his knees below',()=>{
  const milo=anyone();milo.position.set(CONSOLE_SEAT.x,OPS,CONSOLE_SEAT.z);for(let i=0;i<90;i++)animateMilo(milo,{action:'console',moving:false,climbing:false,facing:1,time:i/30,actionTime:i/30,dt:1/30});milo.updateMatrixWorld(true);
  const desk=ship.staticMesh.children.filter(o=>o.name==='Furniture / pilotDesk')[1],faces=plates(desk),where=o=>o.getWorldPosition(new Vector3());
  const surface=(x,z)=>{ray.set(new Vector3(x,OPS+1.15,z),down);return ray.intersectObjects(faces,false)[0]?.point.y-OPS;};
  near(surface(CONSOLE_SEAT.x,.06),CONSOLE_DESK.top,.002,'the surface');
  const controls=ship.staticMesh.getObjectByName('Console desktop controls'),b=new Box3().setFromObject(controls);
  assert.ok(b.min.y-OPS<CONSOLE_DESK.top+.001&&b.min.y-OPS>CONSOLE_DESK.top-.012,`switch plates stand on it: ${(b.min.y-OPS).toFixed(3)}`);
  for(const {arm,elbow,hand}of milo.userData.arms){
    const shoulder=where(arm).y-OPS,bend=where(elbow).y-OPS,wrist=where(hand);
    assert.ok(shoulder-CONSOLE_DESK.top>.35,'far below the chest');assert.ok(bend>CONSOLE_DESK.top+.05,`elbow at ${bend.toFixed(3)}`);
    assert.ok(wrist.y-OPS>CONSOLE_DESK.keys&&wrist.y-OPS<CONSOLE_DESK.keys+.06,`wrist at ${(wrist.y-OPS).toFixed(3)}`);
    // The fingers point on over the plates, not into the air in front of the desk.
    const tips=hand.localToWorld(new Vector3(0,-.15,0));assert.ok(tips.z<.335&&tips.z>-.21&&Math.abs(tips.x-CONSOLE_SEAT.x)<.75,`finger tips at x ${(tips.x-CONSOLE_SEAT.x).toFixed(2)}, z ${tips.z.toFixed(2)}`);
  }
  for(const {leg,knee}of milo.userData.legs)for(let t=.4;t<=1;t+=.1){
    const p=where(leg).lerp(where(knee),t);ray.set(p,new Vector3(0,1,0));const hit=ray.intersectObjects(faces,false)[0];
    if(hit)assert.ok(hit.distance>.115,`only ${hit.distance.toFixed(3)} m over the thigh's middle at z=${p.z.toFixed(2)}`);
  }
});

test('the exercise machine carries feet and hands, and nothing on it touches anything else as it turns',()=>{
  const gym=createGym(new Proxy({},{get:()=>material}),0),part=name=>{const out=[];gym.root.traverse(mesh=>{if(mesh.isMesh&&mesh.name==='Cabin plate / '+name)out.push(mesh);});return out;};
  const local=new Vector3(),seen=(meshes,use)=>{for(const mesh of meshes){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)use(gym.root.worldToLocal(local.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)));}};
  gym.root.updateMatrixWorld(true);
  const cast=(x,y,z)=>{ray.set(gym.root.localToWorld(new Vector3(x,y,z)),down);return gym.root.worldToLocal((ray.intersectObjects(plates(gym.root),false)[0]?.point??new Vector3(0,-9,0)).clone()).y;};
  near(cast(0,1.2,-.05),BIKE.seat,.012,'saddle');for(const x of [.14,-.29])near(cast(x,1.40,BIKE.gripZ),BIKE.gripY+.0275,.004,`grip under the hand at ${x}`);
  let wheelCase=0;seen(part('bikeWheel'),p=>{wheelCase=Math.max(wheelCase,Math.abs(p.x));});
  for(let i=0;i<24;i++){
    const time=i/24*Math.PI*2/BIKE.cadence;animateGym(gym,time);gym.root.updateMatrixWorld(true);
    let nearest=Infinity,lowest=Infinity;seen(part('bikePedal'),p=>{nearest=Math.min(nearest,Math.abs(p.x));lowest=Math.min(lowest,p.y);});
    assert.ok(nearest>.065&&wheelCase<.045,`pedals ${nearest.toFixed(3)} m off the middle, wheel ${wheelCase.toFixed(3)}`);assert.ok(lowest>.17,'over the beam and the feet');
    for(const side of [-1,1]){
      // The sole's middle rests on the plate, whatever the plate's tilt.
      const p=cyclingFootPosition(time,side),sole=new Vector3(p.x,p.y-.107,p.z+.024);ray.set(gym.root.localToWorld(sole.clone().add(new Vector3(0,.03,0))),down);
      const hit=ray.intersectObjects(part('bikePedal'),false)[0];assert.ok(hit&&Math.abs(hit.distance-.03)<.004,`sole and pedal at ${i}, ${side}: ${hit?((hit.distance-.03)*1000).toFixed(1):'nothing'} mm`);
    }
  }
  // Getting on: the left boot goes over the wheel between saddle and uprights, and meets no part of the frame.
  animateGym(gym,0);gym.root.updateMatrixWorld(true);const milo=anyone();milo.position.z=BIKE.depth;milo.rotation.y=Math.PI/2;
  for(let time=1.4;time<5.6;time+=.1){
    applyGymTransferPose(milo,time,0);milo.updateMatrixWorld(true);const boot=milo.userData.legs.find(leg=>leg.side===1).boot,b=new Box3().setFromObject(boot,true).expandByScalar(-.012);
    let hits=0;const p=new Vector3();for(const mesh of part('bikeFrame')){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++){p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);if(p.y>.03&&b.containsPoint(p))hits++;}}
    assert.equal(hits,0,`${hits} points of the frame inside the boot at ${time.toFixed(1)} s`);
  }
});

test('no fall of the hoist\'s chain ends in the air: both run from its guide into the block over the hook',()=>{
  const chain=plates(piece('hoist')),p=new Vector3(),falls=[-1,1].map(()=>new Set());let low=Infinity,high=-Infinity;
  for(const mesh of chain){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);low=Math.min(low,p.y);high=Math.max(high,p.y);
    for(const [k,side]of [[0,-1],[1,1]])if(Math.abs(p.x-11.36-side*.088)<.05&&Math.abs(p.z-2.86)<.05)falls[k].add(Math.floor(p.y/.04));
  }}
  for(const [k,fall]of falls.entries())for(let y=.84;y<2.40;y+=.04)assert.ok(fall.has(Math.floor(y/.04)),`fall ${k+1} is broken at ${y.toFixed(2)} m`);
  assert.ok(low>.30&&low<.60,`hook down to ${low.toFixed(2)} m`);assert.ok(high>2.99&&high<3.06,`mounted at ${high.toFixed(2)} m, under the edge beam`);
});

test('switch boxes keep the places of the old panels, and their lit caps sit in the collars',()=>{
  const before=new Map();plain.staticMesh.traverse(o=>{if(o.name.startsWith('Wall switches / '))before.set(o.name,o.position.clone());});let caps=0;
  assert.equal(before.size,6);
  for(const [name,at]of before){
    const now=ship.staticMesh.getObjectByName(name);assert.ok(now&&now.position.distanceTo(at)<1e-9,name);assert.ok(plates(now).length,name+' has its new case');
    now.traverse(cap=>{
      if(cap.name!=='Switch cap face')return;caps++;const c=cap.getWorldPosition(new Vector3()),front=c.z+cap.scale.z/2;
      // Beside the cap the collar stands up; the cap rises a little less far than its edge, or as far.
      ray.set(new Vector3(c.x+cap.scale.x/2+.006,c.y,c.z+.2),ahead);const collar=ray.intersectObjects(plates(now),false)[0];
      assert.ok(collar&&Math.abs(collar.point.z-front)<.004,`${name}: cap ${front.toFixed(4)}, collar ${collar?.point.z.toFixed(4)}`);
    });
  }
  assert.ok(caps>=12,`${caps} caps`);
});

test('no two faces of a piece share one place: nothing flickers',()=>{
  const flicker=Object.entries(data.nodes).flatMap(([name,pieces])=>doubledFaces(pieces).map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at.join(' ')}`));
  assert.deepEqual(flicker,[]);
});

test('on the window wall every switch box has its lead, from its gland into the lining',()=>{
  const wall=createViewingWall(cabinWallMaterials(ship.staticMesh),{mergeStatic:false}),p=new Vector3();wall.updateMatrixWorld(true);let leads=0;
  for(const item of wall.getObjectByName('POV / near wall equipment').children){
    if(!item.userData.gland)continue;const lead=item.getObjectByName('Switch box lead'),{position}=lead.geometry.attributes,ring=lead.geometry.parameters.radialSegments+1;leads++;
    const at=i=>item.worldToLocal(lead.localToWorld(p.fromBufferAttribute(position,i)));
    for(let i=0;i<ring;i++)assert.ok(at(i).y<item.userData.gland[1]-.004,`${item.name}: the lead starts inside the gland`);
    for(let i=position.count-ring;i<position.count;i++)assert.ok(lead.localToWorld(p.fromBufferAttribute(position,i)).z>VIEWING_WALL.faceZ+.004,`${item.name}: the lead ends in the wall`);
  }
  assert.ok(leads>=10,`${leads} leads`);
});
