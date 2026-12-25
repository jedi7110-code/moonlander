import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,MeshStandardMaterial,Vector3} from 'three';
import {createMilo,createMiloBoot,animateMilo} from '../src/obs/characters.js';
import {createRearRoomFurnishings} from '../src/obs/rear-room-furnishings.js';
import {REAR_ROOM_GATES} from '../src/obs/ship.js';
import {pullOnBoots} from './support/boots.js';

pullOnBoots();
const materials=()=>new Proxy({},{get:(o,key)=>o[key]??=new MeshStandardMaterial()});
const pointsOf=mesh=>{const {position}=mesh.geometry.attributes;return Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i));};

test('both men wear one laced work boot, brown for Milo and black for Curtis, left and right mirrored',()=>{
  const root=new Group(),m=materials(),make=(side,kind)=>createMiloBoot(root,m,side,kind).getObjectByName('Laced work boot');
  const left=make(1),right=make(-1),black=make(1,'black');
  assert.equal(left.geometry,black.geometry);assert.notEqual(left.material,black.material);assert.equal(left.material,right.material);
  assert.notEqual(left.material.color.getHex(),black.material.color.getHex());
  const a=pointsOf(left),b=pointsOf(right);assert.equal(a.length,b.length);
  assert.ok(a.every((p,i)=>p.x===-b[i].x&&p.y===b[i].y&&p.z===b[i].z));
});

test('a boot stands on the very ground the walk is measured against',()=>{
  const boot=createMiloBoot(new Group(),materials(),1),sole=boot.getObjectByName('Anatomical combat boot sole'),worn=boot.getObjectByName('Laced work boot');
  assert.equal(sole.visible,false,'the measure under it is not drawn');
  sole.geometry.computeBoundingBox();worn.geometry.computeBoundingBox();const a=sole.geometry.boundingBox,b=worn.geometry.boundingBox;
  assert.ok(Math.abs(a.min.y+.107)<1e-6&&Math.abs(a.min.y-b.min.y)<2e-4,`${a.min.y}, ${b.min.y}`);
  for(const end of ['min','max'])for(const axis of ['x','z'])assert.ok(Math.abs(a[end][axis]-b[end][axis])<.005,`${end} ${axis}: ${a[end][axis]}, ${b[end][axis]}`);
});

test('the instep is long and hollow, as on the boots in the photographs',()=>{
  // Side view: the highest leather in the middle of the foot, without the laces that stand off it.
  pullOnBoots('');const points=pointsOf(createMiloBoot(new Group(),materials(),1).getObjectByName('Laced work boot'));pullOnBoots();
  const heel=Math.min(...points.map(p=>p.z)),toe=Math.max(...points.map(p=>p.z)),long=toe-heel;
  const front=y=>Math.max(...points.filter(p=>Math.abs(p.y-y)<.004&&Math.abs(p.x)>.022&&Math.abs(p.x)<.034).map(p=>p.z));
  const collar=front(.056),throat=front(-.034);
  assert.ok((collar-heel)/long<.46,`the shaft stands over the heel, not over the middle: ${(collar-heel)/long}`);
  assert.ok((throat-collar)/long>.27,`the instep between collar and toe is long: ${(throat-collar)/long}`);
  // (half way down it lies well inside the straight line from the collar to the toe)
  const half=(.056-.034)/2,chord=(collar+throat)/2-front(half);assert.ok(chord>.010,`hollow by ${chord}`);
});

test('the shaft goes with the shin and the sole with the foot',()=>{
  const milo=createMilo(materials());animateMilo(milo,{moving:false,climbing:false,facing:1,time:0,action:null});
  const {boot}=milo.userData.legs[0],mesh=boot.getObjectByName('Laced work boot'),{position}=mesh.geometry.attributes;
  const place=()=>{milo.updateMatrixWorld(true);mesh.skeleton.update();return Array.from({length:position.count},(_,i)=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));};
  const before=place();boot.rotation.x-=.4;const after=place();
  let shaft=0,sole=9;for(let i=0;i<position.count;i++){const y=position.getY(i),move=before[i].distanceTo(after[i]);if(y>.05)shaft=Math.max(shaft,move);if(y<-.09&&position.getZ(i)>.12)sole=Math.min(sole,move);}
  assert.ok(shaft<1e-6,`the collar stays with the shin: ${shaft}`);assert.ok(sole>.04,`the toe turns with the foot: ${sole}`);
  assert.ok(new Box3().setFromPoints(before).min.y>-.002);
});

test('the spare pair in the laundry room carries nothing hidden, which would show once the room is merged',()=>{
  const room=createRearRoomFurnishings(materials(),REAR_ROOM_GATES[1]),spare=[];room.traverse(o=>{if(o.name==='Wardrobe boot')spare.push(o);});
  assert.equal(spare.length,2);
  for(const pair of spare){const meshes=[];pair.traverse(o=>{if(o.isMesh)meshes.push(o);});assert.deepEqual(meshes.map(o=>o.name),['Laced work boot']);}
});
