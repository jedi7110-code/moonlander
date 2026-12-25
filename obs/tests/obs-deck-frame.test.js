import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {CUTAWAY,createDeckFrame,deckFrameReady,useDeckFrame,SERVICE_TANKS,TANK_LINE} from '../src/obs/deck-frame.js';
import {VIEWING_WALL as WALL,viewingWallFaceZ} from '../src/obs/viewing-wall-profile.js';
import {CABIN_AISLE} from '../src/obs/layout.js';
import {HABITAT_ENVELOPE} from '../src/obs/habitat-envelope.js';
import {useStairTowerBody} from '../src/obs/stair-tower-body.js';
import {batchStatic} from '../src/obs/materials.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';

const DECKS=[0,3.392,6.784],file=await readFile(new URL('../public/assets/obs/deck/frame.bin',import.meta.url));
const plain=buildSurfaceFixture({stairTower:true});
const plainNames=new Set();plain.staticMesh.traverse(o=>plainNames.add(o.name));
useDeckFrame(await unpackCraft(file));
useStairTowerBody(await unpackCraft(await readFile(new URL('../public/assets/obs/stairs/tower.bin',import.meta.url))));
const ship=buildSurfaceFixture({stairTower:true}),frame=ship.staticMesh.getObjectByName('Deck frame');
ship.staticMesh.updateMatrixWorld(true);
test.after(()=>{disposeSurfaceFixture(plain);disposeSurfaceFixture(ship);});
const parts=[];frame.traverse(mesh=>{if(mesh.isMesh&&mesh.userData.region)parts.push(mesh);});
function* points(filter=()=>true){
  const p=new Vector3();
  for(const mesh of parts){if(!filter(mesh))continue;const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i);}
}
const standing=mesh=>mesh.userData.region!==CUTAWAY;

test('the deck frame loads and stays light',()=>{
  assert.ok(deckFrameReady());assert.ok(file.length<2.3e6,`${file.length} bytes to download`);
  const triangles=parts.reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);assert.ok(triangles<290000,`${triangles} triangles`);
  assert.equal(new Set(parts.map(mesh=>mesh.material)).size,1);
});

test('nothing hangs into the aisle or rises over the floor',()=>{
  for(const p of points(standing))for(const y of DECKS){
    const h=p.y-y;if(h<-.004||h>2.35)continue;                     // (the tallest of the crew stands 1.88 m)
    // Behind the crew's lanes only the cable loops of the rear boxes come lower than a raised arm.
    assert.ok(p.z<-.75&&h>2.30,`${h.toFixed(2)} m over the deck at x=${p.x.toFixed(2)}, z=${p.z.toFixed(2)}`);
  }
});

test('the sloped window wall keeps its face: no frame part pokes through it into the aisle',()=>{
  for(const p of points(standing))for(const y of DECKS){
    const h=p.y-y;if(h<WALL.bottom||h>WALL.top)continue;
    const face=viewingWallFaceZ(h);
    // In front of the ceiling's edge the services belong to the aisle; behind the wall's face nothing may show.
      if(p.z>CABIN_AISLE.deckFront+.02)assert.ok(p.z>face+.01||h>2.62,`x=${p.x.toFixed(2)}, ${h.toFixed(2)} m up, z=${p.z.toFixed(2)} in front of the wall face at ${face.toFixed(2)}`);
  }
});

test('the great posts are there only for the viewer outside, and leave no shadow',()=>{
  const posts=parts.filter(mesh=>!standing(mesh)),box=new Box3();for(const mesh of posts)box.expandByObject(mesh);
  assert.ok(posts.length>0&&box.min.z>CABIN_AISLE.deckFront,'the posts stand outside the floor edge');
  const merged=batchStatic(frame),cut=merged.children.filter(mesh=>mesh.userData.region===CUTAWAY);
  assert.equal(cut.length,1);assert.equal(cut[0].castShadow,false);
  assert.ok(merged.children.filter(mesh=>mesh.userData.region&&mesh.userData.region!==CUTAWAY).every(mesh=>mesh.castShadow));
  merged.traverse(mesh=>mesh.geometry?.dispose());
});

test('only the cargo hoist hangs on chains: none dangle outside on the stair posts',()=>{
  for(const cabin of [ship,plain]){
    const links=[];cabin.staticMesh.traverse(mesh=>{if(mesh.isMesh&&mesh.geometry.type==='TorusGeometry'&&/wet chain/i.test(mesh.material.name??''))links.push(mesh.getWorldPosition(new Vector3()).x);});
    assert.ok(links.length>10&&links.every(x=>x>11&&x<11.7),`${links.length} links, x ${Math.min(...links).toFixed(2)}..${Math.max(...links).toFixed(2)}`);
  }
});

test('the frame stays inside the hull and takes the place of the plain parts',()=>{
  const box=new Box3();for(const mesh of parts)box.expandByObject(mesh);
  assert.ok(box.min.y>HABITAT_ENVELOPE.bottom&&box.max.y<HABITAT_ENVELOPE.top,`y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)}`);
  assert.ok(box.max.z<HABITAT_ENVELOPE.front,`z ${box.max.z.toFixed(2)}`);
  const names=new Set();ship.staticMesh.traverse(o=>names.add(o.name));
  for(const name of ['Ceiling cable hanger','Ceiling work light housing','Underdeck service tanks','Deck / rear service line'])assert.ok(plainNames.has(name)&&!names.has(name),`${name} is drawn once`);
  assert.ok(names.has('Ceiling work light diffuser'),'the lamps themselves stay');
});

test('each tank keeps its caution stencil, just over the shell',()=>{
  const prints=[];frame.traverse(o=>{if(o.name==='Underdeck tank / yellow caution stencil')prints.push(o);});
  assert.equal(prints.length,SERVICE_TANKS.length);
  for(const [x]of SERVICE_TANKS){
    let widest=0;for(const p of points(mesh=>mesh.userData.region==='keel'))if(Math.abs(p.x-x)<.53&&Math.abs(p.y-TANK_LINE.y)<=p.z-TANK_LINE.z){const r=Math.hypot(p.y-TANK_LINE.y,p.z-TANK_LINE.z);if(r<.32&&r>.2)widest=Math.max(widest,r);}
    assert.ok(widest<=.2815,`tank at ${x}: ${widest.toFixed(3)} m`);
  }
});

test('no line of the caution stencil sinks into its tank',()=>{
  // Every point of the sheet, not only its corners: flats that do not match the shell's dip under it between them.
  const keel=parts.filter(mesh=>mesh.name==='Cabin plate / keel'),ray=new Raycaster(),sheets=[],off=[];
  frame.traverse(mesh=>{if(mesh.userData.equipmentLabel==='underdeck')sheets.push(mesh);});assert.equal(sheets.length,SERVICE_TANKS.length);
  for(const sheet of sheets){
    const middle=sheet.getWorldPosition(new Vector3());
    for(const along of [-.5,-.2,.1,.4])for(let angle=-44;angle<=44;angle+=1.6){
      const a=angle*Math.PI/180,out=new Vector3(0,Math.sin(a),Math.cos(a)),from=middle.clone().addScaledVector(out,.5);from.x+=along;ray.set(from,out.clone().negate());
      const ink=ray.intersectObject(sheet,false)[0]?.distance,shell=ray.intersectObjects(keel,false)[0]?.distance,lift=(shell-ink)*1000;
      if(!(lift>1.5&&lift<7))off.push(`tank at ${middle.x}, ${angle.toFixed(0)}°: ${lift.toFixed(1)} mm`);
    }
  }
  assert.deepEqual(off,[]);
});
