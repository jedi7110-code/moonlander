import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {READY_LAMPS,useReadyRoomBody} from '../src/obs/ready-room-body.js';
import {READY_ROOM} from '../src/obs/eva-ready-room.js';
import {EVA_BAY} from '../src/obs/eva.js';
import {STAIR_TOWER} from '../src/obs/stair-tower.js';
import {batchStatic} from '../src/obs/materials.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const asset=name=>new URL('../public/assets/obs/'+name,import.meta.url),file=await readFile(asset('ready/ready.bin')),data=await unpackCraft(file);
for(const [name,path]of [['stairs','stairs/tower.bin'],['deck','deck/frame.bin'],['shell','shell/shell.bin']])useCabinPlate(name,await unpackCraft(await readFile(asset(path))));
useReadyRoomBody(data);
const Y=6.784,ship=buildSurfaceFixture({stairTower:true});ship.staticMesh.updateMatrixWorld(true);ship.animated.updateMatrixWorld(true);
test.after(()=>disposeSurfaceFixture(ship));
const room=ship.staticMesh.getObjectByName('EVA ready room / LEVEL 1 above the right stair tower');
const fixed=[],leaf=[];room.traverse(o=>{if(o.isMesh&&o.name==='Cabin plate / readyRoom')fixed.push(o);});ship.spaceDoor.hinge.traverse(o=>{if(o.isMesh)leaf.push(o);});
const points=function*(meshes){const p=new Vector3();for(const mesh of meshes){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);}};
const cast=(meshes,from,way)=>new Raycaster(new Vector3(...from),new Vector3(...way).normalize()).intersectObjects(meshes,false)[0];
const middle=(READY_ROOM.left+READY_ROOM.right)/2;

test('the room loads, stays light, and takes the place of the plain one',()=>{
  assert.ok(file.length<1.3e6,`${file.length} bytes to download`);assert.ok(fixed.length&&leaf.length,'room and door');
  const triangles=[...fixed,...leaf].reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);assert.ok(triangles>50000&&triangles<120000,`${triangles} triangles`);
  const names=[];room.traverse(o=>{if(o.isMesh)names.push(o.name);});
  for(const plain of ['Ready room lower slope','Ready room walking surface','Ready room bench','Outer hatch leaf boss','Ready room light line'])assert.ok(!names.includes(plain),`${plain} is still there`);
  room.traverse(o=>assert.ok(!o.isLight,'no light source in the room'));
  const merged=batchStatic(ship.staticMesh);assert.equal(merged.children.filter(mesh=>mesh.userData.region==='ready room').length,1,'one draw for the whole lining');merged.traverse(mesh=>mesh.geometry?.dispose());
});

test('floor, walls and ceiling lie where the plain ones lay',()=>{
  for(let x=READY_ROOM.left+.2;x<READY_ROOM.right-.2;x+=.23)for(const z of [-.4,.2,.7,1.3,2.2]){
    const hit=cast(fixed,[x,Y+.30,z],[0,-1,0]);assert.ok(hit,`no floor at ${x.toFixed(2)}, ${z}`);
    // (between the bars of the grille, or in a joint, the ray goes on down)
    const depth=hit.point.y-Y;assert.ok(depth<.004&&depth>-.045,`${depth.toFixed(4)} at ${x.toFixed(2)}, ${z}`);
  }
  assert.ok(Math.abs(cast(fixed,[14.10,Y+1.2,.5],[0,0,-1]).point.z-STAIR_TOWER.rearWallZ)<.05);
  assert.ok(Math.abs(cast(fixed,[15.0,Y+2,.9],[0,1,0]).point.y-Y-READY_ROOM.liner)<.01);
  assert.ok(Math.abs(cast(fixed,[17,Y+2.75,1.5],[1,0,0]).point.x-READY_ROOM.right)<.01);
  for(const p of points(fixed))assert.ok(p.z<2.60&&p.x<18.14&&p.x>12.97&&p.y>Y-.40&&p.y<Y+3.45,p.toArray().map(v=>v.toFixed(2)).join(', '));
});

test('the way from door to door is clear, and the window opens on the stars',()=>{
  const way=new Box3(new Vector3(READY_ROOM.left+.35,Y+.05,EVA_BAY.depth-.55),new Vector3(READY_ROOM.right-.35,Y+2.20,EVA_BAY.depth+.55));
  for(const p of points([...fixed,...leaf]))assert.ok(!way.containsPoint(p),`something at ${p.toArray().map(v=>v.toFixed(2))}`);
  const {width,height,centerY}=READY_ROOM.viewport;
  for(const dx of [-.3,0,.3])for(const dy of [-.42,0,.42]){
    const hit=cast(fixed,[middle+dx*width,Y+centerY+dy*height*.95,.5],[0,0,-1]);assert.ok(!hit,`blocked at ${dx}, ${dy}: ${hit?.point.z.toFixed(2)}`);
  }
  let sky=null;room.traverse(o=>{if(o.userData.spaceWindow)sky=o;});
  assert.ok(sky&&sky.material.depthWrite===false);
  assert.ok(ship.animated.getObjectByName('Rear windows / stars').material.customProgramCacheKey().includes(sky.getWorldPosition(new Vector3()).x.toFixed(2)),'the star field is cut to this window');
});

test('the outer door is a plug that comes out of the wall as before',()=>{
  const box=new Box3();for(const p of points(leaf))box.expandByPoint(p);
  // the same space as the plain leaf: the film swings it by these measures (incident-disposal.js)
  assert.ok(box.min.x>17.10&&box.max.x<18.12,`x ${box.min.x.toFixed(3)}..${box.max.x.toFixed(3)}`);
  assert.ok(box.min.z>-.10&&box.max.z<1.52&&box.min.y>Y&&box.max.y<Y+2.62,'as wide and high as its frame');
  assert.ok(box.max.x>17.975,'it shows on the outside');
  // with the plug drawn into the room, nothing is left standing in the doorway
  for(const dz of [-.45,0,.45])for(const h of [.45,1.33,2.2]){const hit=cast(fixed,[16.9,Y+h,EVA_BAY.depth+dz],[1,0,0]);assert.ok(!hit,`doorway blocked at ${dz}, ${h}: x=${hit?.point.x.toFixed(2)}`);}
  // swung back against the rear wall, it clears the bench and the window (its own frame and hinge pins aside)
  const {hinge,plug}=ship.spaceDoor,closed=hinge.rotation.y;plug.position.z=-.15+.97;hinge.rotation.y=closed-1.61;ship.animated.updateMatrixWorld(true);ship.staticMesh.updateMatrixWorld(true);
  const open=new Box3();for(const p of points(leaf))open.expandByPoint(p);
  open.min.x+=.06;                                      // (the tip of one lock bar, at the height of the wheel)
  plug.position.z=-.15;hinge.rotation.y=closed;ship.animated.updateMatrixWorld(true);ship.staticMesh.updateMatrixWorld(true);
  for(const p of points(fixed))if(p.y>Y+.30&&p.y<Y+2.3&&p.x<17.0)assert.ok(!open.containsPoint(p),`the open door runs into ${p.toArray().map(v=>v.toFixed(2))}`);
  const fixedNames=[];ship.spaceDoor.hinge.parent.traverse(o=>fixedNames.push(o.name));assert.ok(fixedNames.includes('Outer hatch sealed lamp'));
  ship.spaceDoor.hinge.traverse(o=>assert.ok(!/lamp/.test(o.name),'the lamp stays on the wall'));
});

test('every word lies on its plate, neither buried nor in the air',()=>{
  const sign=room.getObjectByName('Ready room lettering'),{position,normal}=sign.geometry.attributes,wrong=[];
  assert.ok(position.count>=4*12);
  for(let i=0;i<position.count;i+=4){
    const n=new Vector3().fromBufferAttribute(normal,i),corners=[0,1,2,3].map(k=>new Vector3().fromBufferAttribute(position,i+k)),mid=corners[0].clone().add(corners[2]).multiplyScalar(.5);
    for(const c of [mid,...corners.map(corner=>corner.clone().lerp(mid,.12))]){
      const from=c.clone().addScaledVector(n,.10),hit=new Raycaster(from,n.clone().negate()).intersectObjects(fixed,false)[0],gap=hit?hit.distance-.10:9;
      if(gap<.0008||gap>.0075)wrong.push(`${i/4}: ${gap.toFixed(4)} at ${c.toArray().map(v=>v.toFixed(2))}`);
    }
  }
  assert.deepEqual(wrong,[]);
});

test('no two faces of different colours fight for the same place',()=>{
  assert.deepEqual(doubledFaces(data.nodes.hatchLeaf),[]);assert.deepEqual(doubledFaces(data.nodes.readyRoom),[]);
});

test('the lamps light the room from their own lenses',()=>{
  const lenses=[];room.traverse(o=>{if(o.name==='Ready room ceiling light')lenses.push(o.position);});
  assert.deepEqual(lenses.map(p=>+p.x.toFixed(2)),READY_LAMPS.x);for(const p of lenses)assert.ok(Math.abs(p.y-Y-READY_LAMPS.y)<1e-6&&p.z===READY_LAMPS.z);
  const {material}=fixed[0],shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>\n#include <project_vertex>',fragmentShader:['common','map_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps','emissivemap_fragment','lights_physical_pars_fragment','lights_fragment_end','aomap_fragment'].map(name=>`#include <${name}>`).join('\n')};
  material.onBeforeCompile(shader);assert.match(shader.vertexShader,/vReadyAt=/);assert.equal(shader.fragmentShader.match(/readyLamp\(vec3\(1[46]\./g)?.length,2);
  assert.equal(leaf[0].material,material,'the door stands in the same light');
});
