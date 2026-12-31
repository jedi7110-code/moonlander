import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {Box3,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {rearPiece,useRearRooms} from '../src/obs/rear-rooms-body.js';
import {useFittings} from '../src/obs/fittings.js';
import {FLOOR_Y,REAR_ROOM_GATES} from '../src/obs/ship.js';
import {mashimotoSvg} from '../src/obs/mashimoto-logo.js';
import {pullOnBoots} from './support/boots.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const asset=name=>new URL('../public/assets/obs/'+name,import.meta.url),file=await readFile(asset('rear/rear.bin')),data=await unpackCraft(file);
pullOnBoots();
for(const [name,path]of [['stairs','stairs/tower.bin'],['ready','ready/ready.bin'],['shell','shell/shell.bin']])useCabinPlate(name,await unpackCraft(await readFile(asset(path))));
useFittings(await unpackCraft(await readFile(asset('fittings/fittings.bin'))));useRearRooms(data);
const ship=buildSurfaceFixture({stairTower:true}),roots=[ship.staticMesh,ship.animated];
for(const root of roots)root.updateMatrixWorld(true);
test.after(()=>disposeSurfaceFixture(ship));
const plates=(name,roots_=roots)=>{const out=[];for(const root of roots_)root.traverse(o=>{if(o.isMesh&&(name?o.name===`Cabin plate / ${name}`:data.nodes[o.name.slice(14)]))out.push(o);});return out;};
const points=function*(meshes){const p=new Vector3();for(const mesh of meshes){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);}};
const bounds=meshes=>{const box=new Box3();for(const p of points(meshes))box.expandByPoint(p);return box;};
const cast=(meshes,from,way,far=Infinity)=>new Raycaster(new Vector3(...from),new Vector3(...way).normalize(),0,far).intersectObjects(meshes,false)[0];
const gate=REAR_ROOM_GATES[0],level=mesh=>FLOOR_Y.findIndex((y,i)=>mesh.getWorldPosition(new Vector3()).y<(FLOOR_Y[i+1]??99)-.01);

test('every piece of the file stands in the ship, the plain ones are gone, and the file stays small',async()=>{
  assert.ok(file.length<1.8e6,`${file.length} bytes to download`);assert.ok((await stat(asset('fittings/weave.webp'))).size<200e3);
  const standing=new Set(plates().map(mesh=>mesh.name.slice(14))),printed=new Set(['printSweat','patchLeft','patchRight']);
  assert.deepEqual(Object.keys(data.nodes).filter(name=>!standing.has(name)&&!printed.has(name)),[]);
  const names=new Set();for(const root of roots)root.traverse(o=>names.add(o.name));
  for(const name of printed)assert.ok(names.has(`Print / ${name}`),name);
  for(const plain of ['Hanging work shirt','Hanging sweatshirt','Seamless T-shirt','Laundry basket','Food ration case','Preserved food tin','Open clothes closet'])assert.ok(!names.has(plain),`${plain} is still there`);
});

test('no two faces of a piece share one place: nothing flickers',()=>{
  // (cloth is a thin skin with folds against folds; it is one colour, and looked at in pictures)
  assert.deepEqual(Object.entries(data.nodes).filter(([name])=>!name.endsWith('Cloth')).flatMap(([name,pieces])=>doubledFaces(pieces).map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at.join(' ')}`)),[]);
});

test('the way in stays free: doorway, the droid\'s stores, its place at the washer, and Curtis\'s',()=>{
  const all=plates();
  // [level, x from, x to, z from, z to, height]
  for(const [deck,x0,x1,z0,z1,h]of [[0,-.42,.42,-4.10,-1.70,1.9],[1,-.42,.42,-4.10,-1.70,1.9],[2,-.42,.42,-4.30,-1.70,1.9]]){
    const free=new Box3(new Vector3(gate.x+x0,FLOOR_Y[deck]+.16,z0),new Vector3(gate.x+x1,FLOOR_Y[deck]+h,z1));
    for(const p of points(all))if(free.containsPoint(p))assert.fail(`deck ${deck}: something at ${p.toArray().map(v=>v.toFixed(2))}`);
  }
  // the droid sets its cargo down at the right wall of the stores
  const cargo=new Box3(new Vector3(gate.x+.40,FLOOR_Y[2]+.13,-3.96),new Vector3(gate.x+.96,FLOOR_Y[2]+1.40,-3.44));
  for(const p of points(plates().filter(mesh=>mesh.name.includes('rearRoom3'))))assert.ok(!cargo.containsPoint(p),`stores: something at ${p.toArray().map(v=>v.toFixed(2))}`);
});

test('the lining closes the rooms: walls, ceiling and the cut edge of the gate are met from inside',()=>{
  const all=plates();
  for(const [i,floor]of FLOOR_Y.entries())for(const z of [-2.6,-3.3,-4.1,-5.2])for(const side of [-1,1]){
    const wall=cast(all,[gate.x,floor+2.15,z],[side,0,0]);assert.ok(wall&&wall.distance<1.13,`deck ${i}: no wall at z ${z}, side ${side}`);
    const above=cast(all,[gate.x+side*.55,floor+2.1,z],[0,1,0]);assert.ok(above&&above.distance<.60,`deck ${i}: no ceiling at z ${z}`);
  }
  for(const floor of FLOOR_Y)for(const side of [-1,1]){const edge=cast(all,[gate.x,floor+1.3,-2.15],[side,0,0]);assert.ok(edge&&Math.abs(edge.distance-.904)<.03,`edge of the wall at ${edge?.distance}`);}
});

test('the star window of the operations room is not covered',()=>{
  const all=plates();for(const x of [-.30,0,.12])for(const y of [1.35,1.62]){const hit=cast(all,[gate.x+x,FLOOR_Y[0]===undefined?0:Math.max(...FLOOR_Y)+y,-4.9],[0,0,-1],.62);assert.ok(!hit,`${hit?.object.name} in front of the window at ${x}, ${y}`);}
});

test('washer: the door hangs on its hinge, swings clear and the load turns inside the drum',()=>{
  const {washerDoor:door,washerClothes:load}=ship,floor=door.getWorldPosition(new Vector3()).y-.50,closed=bounds(plates('washerDoor',[door]));
  assert.ok(FLOOR_Y.some(y=>Math.abs(y-floor)<.001),'36 cm over the foot of the machine, 14 over the deck');
  assert.ok(closed.min.x>=door.getWorldPosition(new Vector3()).x-.05,'it opens from its hinge');assert.equal(load.visible,false,'empty at first');
  const rest=door.rotation.y;door.rotation.y=-1.55;door.updateMatrixWorld(true);
  const open=bounds(plates('washerDoor',[door]));assert.ok(open.max.z>closed.max.z+.30,'towards the room');assert.ok(open.min.x>gate.x-1.10,'not through the wall');
  const fixed=plates('rearRoom2Fit',[ship.staticMesh]),from=load.getWorldPosition(new Vector3()),front=cast(fixed,[from.x,from.y,from.z+.6],[0,0,-1]);
  assert.ok(front.point.z<from.z,`the load lies behind the machine's front: ${front.point.z} against ${from.z}`);
  door.rotation.y=rest;door.updateMatrixWorld(true);
});

test('clothes hang free: under the rail, off the closet\'s floor, each print on its cloth',()=>{
  const cloth=plates('rearRoom2Cloth'),floor=FLOOR_Y.find(y=>Math.abs(cloth[0].getWorldPosition(new Vector3()).y-y)<.5);
  for(const name of ['printSweat','patchLeft','patchRight']){
    let print=null;ship.staticMesh.traverse(o=>{if(o.name===`Print / ${name}`)print=o;});
    const at=new Vector3(),out=new Vector3(),{position,normal}=print.geometry.attributes;print.updateWorldMatrix(true,false);
    for(let i=0;i<position.count;i+=5){
      at.fromBufferAttribute(position,i).applyMatrix4(print.matrixWorld);out.fromBufferAttribute(normal,i).transformDirection(print.matrixWorld);
      const hit=cast(cloth,at.clone().addScaledVector(out,.0002).toArray(),out.clone().negate().toArray(),.012);assert.ok(hit&&hit.distance>.0006&&hit.distance<.007,`${name} lies ${hit?(hit.distance*1000).toFixed(1):'far more than 12'} mm over the cloth`);
    }
    const middle=bounds([print]).getCenter(new Vector3());assert.ok(middle.y>floor+1.0&&middle.y<floor+1.8);
  }
  const material=cloth[0].material;assert.notEqual(material,plates('rearRoom2Fit')[0].material,'cloth, not painted steel');
});

test('boots under the clothes are Milo\'s own, soles on the tray',()=>{
  const boots=[];ship.staticMesh.traverse(o=>{if(o.name==='Wardrobe boot')boots.push(o);});assert.equal(boots.length,2);
  for(const boot of boots){const box=new Box3().setFromObject(boot),under=cast(plates(),[(box.min.x+box.max.x)/2,box.min.y+.02,(box.min.z+box.max.z)/2],[0,-1,0],.1);assert.ok(under&&Math.abs(under.point.y-box.min.y)<.012,`sole ${(box.min.y-(under?.point.y??0)).toFixed(3)} over the tray`);}
  // Not on its raised rim, and the tray lies beside the drain, not over it.
  for(const boot of boots){
    const sole=[];boot.traverse(o=>{if(!o.isMesh)return;const {position}=o.geometry.attributes;for(let i=0;i<position.count;i++)sole.push(new Vector3().fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld));});
    const low=Math.min(...sole.map(p=>p.y)),touching=sole.filter(p=>p.y<low+.004);
    for(const axis of ['x','z'])for(const way of [-1,1]){const p=touching.reduce((a,b)=>b[axis]*way>a[axis]*way?b:a),under=cast(plates(),[p.x,low+.02,p.z],[0,-1,0],.1);assert.ok(under&&Math.abs(under.point.y-low)<.004,`${axis} ${way}: ${(low-(under?.point.y??0)).toFixed(4)}`);}
  }
});

test('washer and dryer carry their maker\'s plate, low on the right of the front, clear of door, frame and catches',()=>{
  const sheets=[];ship.staticMesh.traverse(o=>{if(o.isMesh&&o.name==='Rear room lettering')sheets.push(o);});assert.equal(sheets.length,3,'one sheet of words to a room');
  const g=REAR_ROOM_GATES[1],fixed=plates('rearRoom2Fit'),doors=plates('washerDoor');
  for(const foot of [.14,1.08]){
    const corners=[...function*(){for(const p of points(sheets))if(p.x>g.x-.26&&p.x<g.x-.04&&p.y>g.floor+foot+.03&&p.y<g.floor+foot+.12&&p.z>-4.34&&p.z<-4.31)yield p.clone();}()];
    assert.equal(corners.length,4,`a plate on the machine that stands ${foot} m up`);
    for(const p of corners){
      const hit=cast([...fixed,...doors],[p.x,p.y,p.z+.12],[0,0,-1],.2);
      assert.ok(hit.object.name.endsWith('rearRoom2Fit')&&p.z-hit.point.z>.001&&p.z-hit.point.z<.008,`${((p.z-hit.point.z)*1000).toFixed(1)} mm over ${hit.object.name}`);
    }
  }
});

test('the maker\'s name is kept as pictures too, the same as on the machines',async()=>{
  for(const kind of ['mark','word','plate'])assert.equal((await readFile(new URL(`../studies/rear-rooms/logo/mashimoto-${kind}.svg`,import.meta.url),'utf8')).trim(),mashimotoSvg(kind),kind);
});

test('the washbasin leaves the mirror free',()=>{
  const basin=rearPiece('vanity');basin.updateMatrixWorld(true);
  const glass=[];for(const p of points(basin.children))if(Math.abs(p.x)<.33&&p.y>1.32&&p.y<2.02&&p.z>-.172)glass.push(p.toArray().map(v=>+v.toFixed(3)));
  assert.deepEqual(glass.slice(0,3),[]);
});
