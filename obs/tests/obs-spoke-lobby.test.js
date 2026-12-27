// The room of the observation mode (studies/spoke-lobby/build): another gravity section than the crew's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {cabinShapes,useCabinPlate} from '../src/obs/cabin-plate.js';
import {LOBBY,createSpokeLobby} from '../src/obs/spoke-lobby.js';

const bytes=await readFile(new URL('../public/assets/obs/lobby/lobby.bin',import.meta.url));
const data=await unpackCraft(bytes);
useCabinPlate('lobby',data,{detail:null,relief:null});
const NODES=['lobby','lobbyDial','lobbyTable','tableDial','bridge','bridgeMug','bridgeBook','pilotSeat','seatBase'];
const box=node=>{const all=new Box3();for(const g of cabinShapes('lobby',node)){g.computeBoundingBox();all.union(g.boundingBox);}return all;};

test('the file holds the room and the bridge, and stays small',()=>{
  assert.ok(bytes.length<1.1e6,`${bytes.length} bytes to download`);
  for(const node of NODES)assert.ok(cabinShapes('lobby',node).length,node);
});
test('floor, table and turntables lie where the feet are put',()=>{
  assert.ok(Math.abs(box('lobbyDial').max.y)<.004);assert.ok(Math.abs(box('tableDial').max.y)<.004);
  assert.ok(Math.abs(box('lobbyTable').min.y)<.01);
  const room=box('lobby');assert.ok(room.min.x<=-LOBBY.half&&room.max.x>=LOBBY.half);assert.ok(room.max.z>=LOBBY.front-.05,'the floor reaches past the furthest eye');
});
test('the table lifts the small ones to the eye without moving their feet, and the ceiling comes down with it',()=>{
  const lobby=createSpokeLobby(),spot=new Vector3(),eye=new Raycaster(new Vector3(.2,1,.1),new Vector3(0,-1,0)),top=()=>{lobby.root.updateMatrixWorld(true);return eye.intersectObjects(lobby.root.children,true).find(h=>{for(let o=h.object;o;o=o.parent)if(!o.visible)return false;return true;}).point.y;};
  assert.ok(Math.abs(top())<.006,'the floor');assert.equal(lobby.ceiling,LOBBY.ceiling);
  lobby.stand(true);assert.ok(Math.abs(top())<.006,'the table');assert.ok(Math.abs(lobby.ceiling-(LOBBY.ceiling-LOBBY.table))<1e-9);
  // The room turns with the eye, the turntable does not: whoever looks always has the ladder before them.
  lobby.stand(false);
  for(const angle of [0,1,Math.PI,-2]){
    lobby.face(angle);lobby.root.updateMatrixWorld(true);
    const eyeAt=new Vector3(Math.sin(angle)*4,1,Math.cos(angle)*4),ladder=lobby.room.localToWorld(spot.set(LOBBY.ladder,1,LOBBY.wall).clone());
    assert.ok(ladder.distanceTo(eyeAt)>6,'on the far side');assert.equal(lobby.floor.rotation.y,0);
  }
  lobby.dispose();
});
test('the way up is open: a ladder in a well, and nothing before its doorway',()=>{
  const lobby=createSpokeLobby();lobby.root.updateMatrixWorld(true);
  const meshes=[];lobby.room.traverse(o=>{if(o.isMesh&&o.name==='Cabin plate / lobby')meshes.push(o);});
  const hit=(x,y)=>new Raycaster(new Vector3(x,y,1.5),new Vector3(0,0,-1)).intersectObjects(meshes,false)[0]?.point.z;
  for(const y of [.5,1.1,1.7])for(const dx of [-.45,0,.45])assert.ok(hit(LOBBY.ladder+dx,y)<LOBBY.wall-.05,`something stands before the ladder at ${dx}, ${y}`);
  const above=new Raycaster(new Vector3(LOBBY.ladder+.5,.3,-3.0),new Vector3(0,1,0)).intersectObjects(meshes,false)[0];
  assert.ok(!above||above.point.y>3.5,'the well goes on upwards');
  lobby.dispose();
});
