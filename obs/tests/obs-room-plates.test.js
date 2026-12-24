import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {LOUNGE_CONSOLE,useRoomPlates} from '../src/obs/room-plates.js';
import {FLOOR_Y} from '../src/obs/ship.js';
import {CABIN_AISLE,DECK} from '../src/obs/layout.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';

useRoomPlates(await unpackCraft(await readFile(new URL('../public/assets/obs/rooms/rooms.bin',import.meta.url))));
const ship=buildSurfaceFixture({stairTower:true}),console_=ship.staticMesh.getObjectByName('Lounge wall console'),floor=FLOOR_Y[DECK.HABITATION];
ship.staticMesh.updateMatrixWorld(true);test.after(()=>disposeSurfaceFixture(ship));
const shells=[];console_.traverse(mesh=>{if(mesh.isMesh&&mesh.userData.region)shells.push(mesh);});

test('a console with three live screens hangs beside the lounge, where the logo was',()=>{
  assert.ok(shells.length>0);assert.equal(ship.staticMesh.getObjectByName('TARAIRON panel logo'),undefined);
  const channels=[];console_.traverse(mesh=>{if(mesh.material?.name?.startsWith('Console / '))channels.push(mesh.material.name);});
  assert.deepEqual(channels,['Console / COMMON ROOM','Console / LINK','Console / OUTSIDE CAMERA']);
  assert.equal(ship.consoleScreens.displays.length,6,'the bridge keeps its three');
});

test('each picture lies in its opening: over the dark tube, inside the frame',()=>{
  const p=new Vector3(),{x,y,z}=LOUNGE_CONSOLE;
  for(const [dx,dy,w,h,depth]of LOUNGE_CONSOLE.screens){
    let behind=-Infinity,frame=-Infinity;
    for(const mesh of shells){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);const ax=Math.abs(p.x-x-dx),ay=Math.abs(p.y-floor-y-dy),d=p.z-z;
      if(ax<w/2+.008&&ay<h/2+.008&&d>.02)behind=Math.max(behind,d);
      if(ax<w/2+.03&&ay<h/2+.03)frame=Math.max(frame,d);
    }}
    assert.ok(behind<depth+.003&&behind>depth-.012,`glass at ${depth}, tube at ${behind.toFixed(4)}`);assert.ok(frame>depth+.02,`frame at ${frame.toFixed(4)}`);
  }
});

test('the console stays on the wall, over the floor and out of the aisle',()=>{
  const box=new Box3();for(const mesh of shells)box.expandByObject(mesh);
  assert.ok(box.min.y>floor+.55&&box.max.y<floor+2.60,`y ${(box.min.y-floor).toFixed(2)}..${(box.max.y-floor).toFixed(2)}`);
  assert.ok(box.max.z<CABIN_AISLE.crewZ-1.6&&box.min.x>3.30&&box.max.x<4.80,`x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)}, z to ${box.max.z.toFixed(2)}`);
});
