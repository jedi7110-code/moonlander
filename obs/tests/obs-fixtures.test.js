import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {Box3,Group,Matrix4,Scene,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {CROPS,VARIETIES,useFixtures} from '../src/obs/fixtures.js';
import {PRESSURE_HATCH,animatePressureHatch} from '../src/obs/pressure-hatch.js';
import {EVA_BAY,EVA_HATCH_FIT,HATCH_SERVICE_POINT,OUTER_HATCH_SERVICE_POINT} from '../src/obs/eva.js';
import {animatePlants} from '../src/obs/plants.js';
import {createHarvestDelivery} from '../src/obs/harvest-delivery.js';
import {createSpray} from '../src/obs/incident-spray.js';
import {CabinEmergencyLighting} from '../src/obs/emergency-lighting.js';
import {FLOOR_Y} from '../src/obs/ship.js';
import {batchStatic} from '../src/obs/materials.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const asset=name=>new URL('../public/assets/obs/'+name,import.meta.url),file=await readFile(asset('fixtures/fixtures.bin')),data=await unpackCraft(file);
for(const [name,path]of [['stairs','stairs/tower.bin'],['rooms','rooms/rooms.bin'],['ready','ready/ready.bin'],['shell','shell/shell.bin']])useCabinPlate(name,await unpackCraft(await readFile(asset(path))));
useFixtures(data);
const ship=buildSurfaceFixture({stairTower:true}),roots=[ship.staticMesh,ship.animated];
for(const root of roots)root.updateMatrixWorld(true);
test.after(()=>disposeSurfaceFixture(ship));
const plates=(name,root=null)=>{const out=[];for(const from of root?[root]:roots)from.traverse(o=>{if(o.isMesh&&o.name===`Cabin plate / ${name}`)out.push(o);});return out;};
const points=function*(meshes,into=null){const p=new Vector3();for(const mesh of [meshes].flat()){const m=into?new Matrix4().multiplyMatrices(into,mesh.matrixWorld):mesh.matrixWorld,{position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(m);}};
const bounds=(meshes,into)=>{const box=new Box3();for(const p of points(meshes,into))box.expandByPoint(p);return box;};
const cast=(meshes,from,way)=>new Raycaster(from.clone(),way.clone().normalize()).intersectObjects([meshes].flat(),false)[0];
const doors=[['inner hatch',ship.innerDoor,EVA_BAY.innerX],['EVA hatch',ship.transferDoor,EVA_BAY.hatchX]];
const cases=x=>plates('hatchCase').filter(mesh=>Math.abs(mesh.getWorldPosition(new Vector3()).x-x)<.5);

test('every piece stands in the ship, the plain ones are gone, and the download stays small',async()=>{
  assert.ok(file.length<2.15e6,`${file.length} bytes`);for(const sheet of ['leaf','leaf-relief'])assert.ok((await stat(asset(`fixtures/${sheet}.webp`))).size<200e3);
  for(const name of Object.keys(data.nodes)){
    if(['produceTray','foodPouch','foodPouchEmpty','foodCarton','foodCartonPrint','capCloth','capLogo','padBody','mugCup','mugEar','cigarette','cigaretteEmber','lighterBody','lighterLid','lighterWheel'].includes(name))continue;   // (carried, delivered, or finished on the page: obs-fixtures-stowed.test.js, obs-fixtures-lounge.test.js)
    const crop=CROPS.find(key=>name.startsWith(key));if(!crop)assert.ok(plates(name).length,`${name} is missing`);
  }
  const names=new Set();for(const root of roots)root.traverse(o=>names.add(o.name));
  for(const plain of ['Sealed pressure door','Pocket cassette cover / front','Coffee / rear casing','Coffee / machined side cheek'])assert.ok(!names.has(plain),`${plain} is still there`);
  assert.equal(plates('extinguisher').length,3*data.nodes.extinguisher.length);
});

test('no two faces of a piece share one place: nothing flickers',()=>{
  assert.deepEqual(Object.entries(data.nodes).flatMap(([name,pieces])=>doubledFaces(pieces).map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at.join(' ')}`)),[]);
});

test('both doors fill their openings when shut and leave them free when open, without touching the case',()=>{
  for(const [name,door,x]of doors){
    const centre=new Vector3(x,FLOOR_Y[0]+EVA_HATCH_FIT.centerY,EVA_BAY.depth),leaves=door.userData.leaves,scale=EVA_HATCH_FIT.scale;
    const own=new Matrix4().copy(door.matrixWorld).invert(),shell=cases(x);assert.ok(shell.length,name);
    const parts=()=>leaves.flatMap(leaf=>{const out=[];leaf.traverse(o=>{if(o.isMesh)out.push(o);});return out;});
    animatePressureHatch(door,0);door.updateMatrixWorld(true);
    // a hand's breadth apart over the whole opening, no ray gets through
    for(let y=-1.06;y<=1.07;y+=.0533)for(let z=-.53;z<=.531;z+=.0353){
      if(Math.abs(y)+Math.abs(z)>PRESSURE_HATCH.height/2+PRESSURE_HATCH.width/2-PRESSURE_HATCH.cut)continue;
      assert.ok(cast(parts(),centre.clone().add(new Vector3(-1,y*scale,z*scale)),new Vector3(1,0,0)),`${name}: light at ${y.toFixed(2)}, ${z.toFixed(2)}`);
    }
    for(const opening of [0,.3,.6,1]){
      animatePressureHatch(door,opening);door.updateMatrixWorld(true);
      const box=bounds(parts(),own);
      assert.ok(Math.max(-box.min.z,box.max.z)<=.1181,`${name} at ${opening}: ${box.min.z.toFixed(4)}..${box.max.z.toFixed(4)}`);
      assert.ok(box.min.x>-1.63&&box.max.x<1.63&&box.min.y>-1.095&&box.max.y<1.095,'inside the pockets');
    }
    // open: nothing of the leaves in the way, and the case itself never was
    for(const p of points([...parts(),...shell],own))assert.ok(!(Math.abs(p.x)<.535&&Math.abs(p.y)<1.07&&Math.abs(p.x)+Math.abs(p.y)<1.50),`${name}: ${p.toArray().map(v=>v.toFixed(3))}`);
    animatePressureHatch(door,0);door.updateMatrixWorld(true);
  }
});

test('the crew find the screw of each lock where their tool goes',()=>{
  for(const [i,point]of [HATCH_SERVICE_POINT,OUTER_HATCH_SERVICE_POINT].entries()){
    const at=new Vector3(point.x,FLOOR_Y[0]+point.y,point.z),hit=cast(plates('hatchLeafRight',doors[i][1]),at.clone().add(new Vector3(-.2,0,0)),new Vector3(1,0,0));
    assert.ok(hit&&Math.abs(hit.distance-.2)<.003,`${hit?.distance}`);
  }
});

test('Curtis finds cup, spout and key of the coffee machine where he reaches for them',()=>{
  const machine=plates('coffeeMachine'),at=(x,y,z)=>new Vector3(10.20+x,3.392+.82+y,-1.12+z);
  const grate=bounds(machine).min;assert.ok(grate.y>3.392+.60,'the floor below stays clear');
  const bars=[];for(let x=-.34;x<-.23;x+=.004)bars.push(cast(machine,at(x,.40,.19),new Vector3(0,-1,0))?.point.y??0);
  assert.ok(Math.abs(Math.max(...bars)-at(0,.185,0).y)<.0015,'the mug stands on the grate');
  const spout=cast(machine,at(-.065,.30,.22),new Vector3(0,1,0));assert.ok(spout&&Math.abs(spout.point.y-at(0,.4232,0).y)<.004,'coffee falls from the spout');
  const key=cast(machine,at(-.219,.80,.60),new Vector3(0,0,-1));assert.ok(Math.abs(key.point.z-at(0,0,.363).z)<.004);
  // the cup and the hand round it go from its place to under the spout
  for(const p of points(machine)){const q=p.clone().sub(at(0,0,0));assert.ok(!(q.x>-.35&&q.x<0&&q.y>.195&&q.y<.40&&q.z>.12&&q.z<.45),q.toArray().map(v=>v.toFixed(3)).join(' '));}
  assert.ok(Math.abs(bounds(machine).min.z+1.606)<.012,'it hangs on the wall');
});

test('an extinguisher comes off its cradle: hose and lever are where the fight needs them',()=>{
  const bottle=ship.rescueBottle,own=new Matrix4().copy(bottle.matrixWorld).invert(),hose=bottle.getObjectByName('Fire extinguisher / continuous hose');
  assert.ok(hose&&!hose.isMesh,'the stowed hose can be hidden by itself');
  const box=bounds(plates('extinguisher',bottle),own);assert.ok(box.min.y>-.002&&box.max.y<.68&&box.max.x<.20&&box.min.x>-.13,JSON.stringify(box));
  const lever=cast(plates('extinguisher',bottle),bottle.localToWorld(new Vector3(.055,.75,0)),new Vector3(0,-1,0));assert.ok(Math.abs(bottle.worldToLocal(lever.point.clone()).y-.645)<.02);
  assert.equal(plates('extinguisherMount',bottle).length,0,'the cradle stays on the wall');
  const home=bottle.getWorldPosition(new Vector3()),mount=plates('extinguisherMount').filter(m=>m.getWorldPosition(new Vector3()).distanceTo(home)<.01);assert.ok(mount.length);
  // pulled forwards, only the spring arms are passed (they give way)
  for(const p of points(mount)){const q=p.clone().sub(home);assert.ok(!(q.z>.09&&Math.abs(q.x)<.075&&q.y>.03),'open in front');}
});

test('eighteen plants stand in their pots, grow under the lamps and never reach them',()=>{
  const {rows,root}=ship.plants,own=new Matrix4().copy(root.matrixWorld).invert(),variants=new Set();
  assert.equal(rows.length,3);
  for(const growth of [.05,.5,1]){
    animatePlants(ship.plants,{rows:rows.map(()=>({growth}))},3);root.updateMatrixWorld(true);
    rows.forEach((row,i)=>{
      assert.equal(row.plants.length,6);
      for(const plant of row.plants){
        const leaves=[];plant.traverse(o=>{if(o.name==='Baby leaf canopy')leaves.push(o);});assert.ok(leaves.length);variants.add(leaves[0].geometry);
        const box=bounds(leaves,own),lamp=1.80-i*.62+.426;
        assert.ok(box.max.y<lamp-.02,`row ${i} reaches ${box.max.y.toFixed(3)} under ${lamp}`);assert.ok(box.min.y>1.80-i*.62+.04);assert.ok(box.min.z>-.946,'clear of the wall');
      }
    });
  }
  assert.ok(variants.size>CROPS.length*2&&variants.size<=CROPS.length*VARIETIES,`${variants.size} different plants`);
  const {material}=rows[0].plants[0].children[0];assert.ok(material.vertexColors&&material.userData.livingLeaf);
  const shader={fragmentShader:'#include <opaque_fragment>'};material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/rectAreaLights/);
});

test('what is harvested are the same vegetables, in a crate gripped by its ends',()=>{
  const metal=ship.staticMesh.children[0].material??null,scene={add(){}},{root}=createHarvestDelivery(new Proxy({},{get:()=>metal}),scene);root.updateMatrixWorld(true);
  const names=[];root.traverse(o=>{if(o.isMesh)names.push(o.material.name);});assert.ok(names.includes('Vegetables / living leaf'),names.join());
  const box=new Box3().setFromObject(root);assert.ok(box.min.y>-.03&&box.max.y<.24&&box.max.x<.30&&box.min.x>-.30,JSON.stringify(box));
});

test('merged with the ship, each door case, machine and extinguisher is one draw',()=>{
  const merged=batchStatic(ship.staticMesh),count=region=>merged.children.filter(mesh=>mesh.userData.region===region&&mesh.material.userData.cabinBaked).length;
  for(const region of ['inner hatch','EVA hatch','coffee machine','fire extinguisher'])assert.equal(count(region),1,region);
  merged.traverse(mesh=>mesh.geometry?.dispose());
});

test('spraying puts the stowed hose away, and the alarm light reaches the one in his hand',()=>{
  const scene=new Scene(),hand=new Group(),bottle=ship.rescueBottle,hose=bottle.getObjectByName('Fire extinguisher / continuous hose');
  const spray=createSpray(scene,bottle,{userData:{arms:[{side:1,hand}]}}),held=[];
  spray({aim:1,side:1,time:.5,spray:1});assert.ok(spray.root.visible&&!hose.visible);
  const alarm=new CabinEmergencyLighting([]);alarm.addRoots([bottle,spray.root]);
  spray.root.traverse(o=>{if(o.isMesh)held.push(o.material);});assert.ok(held.length>=4);
  for(const material of held)assert.ok(material&&alarm.registeredMaterials.has(material),material?.name);
  spray(null);assert.ok(!spray.root.visible&&hose.visible);
});
