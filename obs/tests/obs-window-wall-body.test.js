// The window wall of the characters' view, built in studies/near-wall/build.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useViewingWall} from '../src/obs/viewing-wall-body.js';
import {createViewingWall,cabinWallMaterials} from '../src/obs/viewing-wall.js';
import {VIEWING_WALL as PROFILE,viewingWallFaceZ,viewingWallPanelX} from '../src/obs/viewing-wall-profile.js';
import {CABIN_AISLE} from '../src/obs/layout.js';
import {FLOOR_Y} from '../src/obs/ship.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const file=await readFile(new URL('../public/assets/obs/wall/wall.bin',import.meta.url)),data=await unpackCraft(file);
const ship=buildSurfaceFixture({stairTower:true}),options={mergeStatic:false,stairTower:true,rightTower:true,readyRoom:true};
const plain=createViewingWall(cabinWallMaterials(ship.staticMesh),options);useViewingWall(data);
const wall=createViewingWall(cabinWallMaterials(ship.staticMesh),options);wall.visible=true;wall.updateMatrixWorld(true);
test.after(()=>{for(const root of [plain,wall])root.traverse(o=>o.geometry?.dispose());disposeSurfaceFixture(ship);});
const names=root=>{const out=new Set();root.traverse(o=>out.add(o.name));return out;};
const plates=name=>{const out=[];wall.traverse(o=>{if(o.isMesh&&(name?o.name===`Cabin plate / ${name}`:o.name.startsWith('Cabin plate / wall')))out.push(o);});return out;};
const points=function*(meshes){const p=new Vector3();for(const mesh of meshes){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);}};
const windowAt=i=>((i%3)+3)%3===2,opaque=[];wall.traverse(o=>{if(o.isMesh&&!o.material.transparent)opaque.push(o);});
const cast=(from,way)=>new Raycaster(new Vector3(...from),new Vector3(...way).normalize()).intersectObjects(opaque,false)[0];

test('every piece of the file stands in the wall, the plain ones are gone, and the file stays small',()=>{
  assert.ok(file.length<.6e6,`${file.length} bytes to download`);
  for(const name of Object.keys(data.nodes))assert.ok(plates(name).length,`${name} is missing`);
  const now=names(wall),before=names(plain);
  for(const old of ['Front cabin panel','Lower angled panel','Upper angled panel']){assert.ok(before.has(old),`${old}: without the file it is there`);assert.ok(!now.has(old),`${old} is still there`);}
});

// (their backs lie against the plate, where nobody looks)
test('no two faces of a piece share one place: nothing flickers',()=>{
  assert.deepEqual(Object.entries(data.nodes).flatMap(([name,pieces])=>doubledFaces(pieces).filter(({view})=>view!=='back').map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at.join(' ')}`)),[]);
});

test('its windows are open to space, all else is shut',()=>{
  for(const [deck,floor]of FLOOR_Y.entries())for(let i=-3;i<=18;i++){
    if(deck===2&&i>15)continue;                           // (ends at the airlock)
    const x=viewingWallPanelX(i);
    if(windowAt(i)&&!(deck===0&&i===17))for(const dx of [-.42,0,.42])for(const dy of [-.45,0,.45]){
      if(Math.abs(dx)+Math.abs(dy)>.8)continue;
      const seen=cast([x+dx,floor+PROFILE.windowY+dy,2.2],[0,0,1]);assert.ok(seen&&seen.distance>60,`deck ${deck}, window ${i}: ${seen?.object.name} at ${seen?.distance}`);
    }
    for(const y of [.2,.45,.74,1,2,2.3,2.5,2.9])for(const dx of [-.71,-.6,.6,.71]){
      const seen=cast([x+dx,floor+y,1.9],[0,0,1]);assert.ok(seen&&seen.point.z<viewingWallFaceZ(y)+.06,`deck ${deck}, bay ${i}: open at ${dx}, ${y}: ${seen?.point.z}`);
    }
  }
});

test('at both ends a pillar shuts the recess',()=>{
  for(const [deck,floor]of FLOOR_Y.entries())for(const side of [-1,1])for(const y of [.2,.5,1.5,2.5,3])for(const z of [2.53,2.6,2.75,2.9,3.1]){
    if(z>viewingWallFaceZ(y)-.03)continue;
    const seen=cast([side*17.05,floor+y,z],[side,0,0]);assert.ok(seen&&seen.distance<.4,`deck ${deck}, side ${side}: open at ${y}, ${z}`);
  }
});

test('it keeps to the measures of the plain wall: the walking lane stays as wide as it was',()=>{
  for(const p of points(plates().filter(mesh=>!/Pipes|Service|Monitor|Post/.test(mesh.name)))){
    const floor=FLOOR_Y.findLast(y=>y<=p.y+.05),y=p.y-floor;if(y>2.88)continue;                   // (the duct hangs under the ceiling)
    assert.ok(p.z>viewingWallFaceZ(Math.max(PROFILE.bottom,y))-(y>PROFILE.shoulder?.16:y<PROFILE.knee+.03?.125:.11),`stands out at ${p.toArray().map(v=>v.toFixed(3))}`);
    assert.ok(p.z>CABIN_AISLE.catZ+.2,`into the lane at ${p.toArray().map(v=>v.toFixed(3))}`);
  }
});

test('the fittings hang between the ribs and touch the plate behind them',()=>{
  for(const name of ['wallPipes','wallService','wallMonitor'])for(const mesh of plates(name)){
    let back=-9;const at=mesh.parent.position;
    for(const p of points([mesh])){back=Math.max(back,p.z);assert.ok(Math.abs(p.x-at.x)<PROFILE.spacing/2-.06,`${name} reaches a rib`);}
    assert.ok(back>=PROFILE.faceZ&&back<PROFILE.faceZ+.03,`${name}: its back lies at ${back}`);
  }
});
