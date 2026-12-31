import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {SHELL_WALL_Z,useCabinShell} from '../src/obs/cabin-shell.js';
import {createMetalDeckStyle} from '../src/obs/metal-deck.js';
import {ACCESS_LADDER,CABIN_AISLE} from '../src/obs/layout.js';
import {FLOOR_Y,REAR_ROOM_GATES,RECESSED_OPENINGS} from '../src/obs/ship.js';
import {BERTH} from '../src/obs/bunk.js';
import {batchStatic} from '../src/obs/materials.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';

const asset=name=>new URL('../public/assets/obs/'+name,import.meta.url),file=await readFile(asset('shell/shell.bin'));
const style=createMetalDeckStyle(),plain=buildSurfaceFixture({stairTower:true,floorBuilder:style.buildFloor});
for(const [name,path]of [['stairs','stairs/tower.bin'],['deck','deck/frame.bin'],['rooms','rooms/rooms.bin'],['ladder','ladder/bay.bin']])useCabinPlate(name,await unpackCraft(await readFile(asset(path))));
useCabinShell(await unpackCraft(file));
const deckStyle=createMetalDeckStyle(),ship=buildSurfaceFixture({stairTower:true,floorBuilder:deckStyle.buildFloor});
for(const {staticMesh}of [plain,ship])staticMesh.updateMatrixWorld(true);
test.after(()=>{disposeSurfaceFixture(ship);disposeSurfaceFixture(plain);});
const parts=kind=>{const out=[];ship.staticMesh.traverse(mesh=>{if(mesh.isMesh&&mesh.name.startsWith(`Cabin plate / ${kind}`))out.push(mesh);});return out;};
const walls=parts('wall'),floors=parts('floor'),points=function*(meshes){const p=new Vector3();for(const mesh of meshes){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);}};
const down=(meshes,x,y,z)=>new Raycaster(new Vector3(x,y+1,z),new Vector3(0,-1,0)).intersectObjects(meshes,false)[0];
const LEVELS=[0,1,2],shaft=[];ship.staticMesh.getObjectByName('Interdeck access shaft').traverse(mesh=>{if(mesh.isMesh)shaft.push(mesh);});

test('walls and floors load, stay light, and cast no shadow of their own',()=>{
  assert.ok(file.length<900e3,`${file.length} bytes to download`);
  const triangles=[...walls,...floors].reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);assert.ok(triangles>50000&&triangles<150000,`${triangles} triangles`);
  assert.ok([...walls,...floors].every(mesh=>!mesh.castShadow&&mesh.receiveShadow));
  const merged=batchStatic(ship.staticMesh),lining=merged.children.filter(mesh=>/^(wall|floor) /.test(mesh.userData.region??''));
  assert.equal(lining.length,6);assert.ok(lining.every(mesh=>!mesh.castShadow),'the merged parts keep that');merged.traverse(mesh=>mesh.geometry?.dispose());
});

test('feet find the floor at the old height, everywhere on the walkers\' lanes',()=>{
  for(const level of LEVELS)for(const z of [CABIN_AISLE.crewZ,CABIN_AISLE.catZ,-.3])for(let x=-12.7;x<12.75;x+=.31){
    const hit=down(floors,x,FLOOR_Y[level],z);
    assert.ok(hit,`no floor at x=${x.toFixed(2)}, z=${z} on deck ${level}`);const depth=hit.point.y-FLOOR_Y[level];
    // (between the bars of a grating, or in the joint of two plates, the ray goes on down)
    assert.ok(depth<=.003&&depth>-.10,`${depth.toFixed(4)} m at x=${x.toFixed(2)}, z=${z}`);
  }
  for(const p of points(floors)){const y=FLOOR_Y.find(v=>Math.abs(p.y-v)<.2);assert.ok(p.y-y<.0035,`${(p.y-y).toFixed(4)} m proud at x=${p.x.toFixed(2)}, z=${p.z.toFixed(2)}`);}
});

test('the ladder well stays open on the upper decks and closed on the lowest',()=>{
  for(const level of [0,1])for(const x of [-.4,0,.4]){const hit=down([...floors,...shaft],x,FLOOR_Y[level],ACCESS_LADDER.depth+.12);assert.ok(!hit||hit.point.y<FLOOR_Y[level]-2,`the well is covered at x=${x} on deck ${level}`);}
  assert.ok(Math.abs(down(shaft,.1,FLOOR_Y[2],ACCESS_LADDER.depth+.12).point.y)<.003);
});

test('the wall keeps its face: what hangs on it is neither buried nor left in the air',()=>{
  let flat=0;for(const p of points(walls))if(Math.abs(p.z-SHELL_WALL_Z)<.001)flat++;assert.ok(flat>2000,'the big plates lie in the old plane');
  // Whatever showed before must still be the first thing a look from the room meets, at the very same depth.
  const ray=new Raycaster(),ahead=new Vector3(0,0,-1),hidden=[];
  const names=/Wall switches|Switch panel face|Cabinet door markings|Case lid|Rear pipe clamp|Fire extinguisher|Lounge wall console|Switch cap|Switch panel lamp|Cabin plate \/ (switch|cabinet)/;
  const lining=[...walls];let checked=0;
  ship.staticMesh.traverse(mesh=>{
    if(!mesh.isMesh||!names.test(mesh.name))return;const box=new Box3().setFromObject(mesh),c=box.getCenter(new Vector3());if(c.z>-1.2||c.z<-2.05||Math.abs(c.x)>12.6)return;
    checked++;ray.set(new Vector3(c.x,c.y,-1.0),ahead);const wall=ray.intersectObjects(lining,false)[0];
    if(wall&&wall.point.z>box.max.z+.002)hidden.push(`${mesh.name} at x=${c.x.toFixed(2)}, y=${c.y.toFixed(2)}: wall ${wall.point.z.toFixed(3)}, front ${box.max.z.toFixed(3)}`);
  });
  assert.ok(checked>35,`${checked} parts looked at`);assert.deepEqual(hidden,[]);
});

test('doors, gates and the supply hatch open into free space',()=>{
  const ray=new Raycaster(),ahead=new Vector3(0,0,-1);
  const clear=(x,y,why)=>{ray.set(new Vector3(x,y,-.5),ahead);const hit=ray.intersectObjects(walls,false)[0];assert.ok(!hit,`${why}: ${hit?.point.z.toFixed(3)}`);};
  for(const g of REAR_ROOM_GATES)for(const [dx,dy]of [[0,.3],[0,1.3],[0,2.3],[-.84,1.3],[.84,1.3]])clear(g.x+dx,g.floor+dy,`gate on ${g.floor}: ${dx}, ${dy}`);
  // (a rib stands before the last hand's breadth of the toilet door, as it always has)
  for(const r of RECESSED_OPENINGS.filter(r=>r.id!=='berth'))for(const u of [.03,.5,.93])for(const v of [.03,.5,.97])clear(r.left+(r.right-r.left)*u,r.bottom+(r.top-r.bottom)*v,`${r.id} at ${u}, ${v}`);
  // Milo's berth: its rounded opening, the drawers under it and, at the deck, the room for the feet. Its own frame covers the edges.
  const {floor}=RECESSED_OPENINGS.find(r=>r.id==='berth');
  for(const u of [-1,-.5,0,.5,1])for(const y of [.70,1.15,1.60])clear(BERTH.x+u*(BERTH.width/2-.02)*(y>1.5?.93:1),FLOOR_Y[floor]+y,`berth at ${u}, ${y}`);
  for(const u of [-.9,0,.9])clear(BERTH.x+u*BERTH.toe.half,FLOOR_Y[floor]+.06,`under the berth at ${u}`);
});

test('the ribs keep out of the lanes, and nothing hangs low over the floor',()=>{
  for(const p of points(walls))assert.ok(p.z<-.72,`wall part at z=${p.z.toFixed(2)}, x=${p.x.toFixed(2)}`);
  const names=[];ship.staticMesh.traverse(mesh=>{if(mesh.isMesh)names.push(mesh.name);});
  assert.ok(!names.includes('Solid service plate')&&!names.includes('Recessed grille tray'),'no second floor under the first');
});

test('the lettering on the floor and the light under the front wall still reach the new plates',()=>{
  const deck=floors[0].material;assert.match(deck.name,/^Floor paint \/ LEVEL/);
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
    fragmentShader:['common','map_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps','emissivemap_fragment','lights_physical_pars_fragment','lights_fragment_end','aomap_fragment'].map(name=>`#include <${name}>`).join('\n')};
  deck.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/floorLevelMap/);assert.match(shader.fragmentShader,/texture2D\(floorLevelMap/);assert.match(shader.fragmentShader,/across \* away \* away \* povFootlights/);
  deckStyle.setFootlightsVisible(true);assert.equal(shader.uniforms.povFootlights.value,1);deckStyle.setFootlightsVisible(false);assert.equal(shader.uniforms.povFootlights.value,0);
});
