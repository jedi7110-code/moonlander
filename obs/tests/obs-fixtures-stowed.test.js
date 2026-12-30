// The rifles in their berths, the caps where they lie, Lucy's meal, as built in studies/fixtures/build.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {RIFLE_ROWS,STAIR_CAPS,useFixtures} from '../src/obs/fixtures.js';
import {createCatFoodCarton,createCatFoodMaterial,createCatFoodPouch} from '../src/obs/cat-food-package.js';
import {useFittings} from '../src/obs/fittings.js';
import {useCapFile} from './support/cap.js';
import {useEVAGearFile} from './support/eva-gear.js';
import {pullOnBoots} from './support/boots.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {firstCut} from './helpers/triangle-crossing.js';

const load=async path=>unpackCraft(await readFile(new URL('../public/assets/obs/'+path,import.meta.url)));
pullOnBoots();useEVAGearFile();
for(const [name,path]of [['stairs','stairs/tower.bin'],['rooms','rooms/rooms.bin'],['ready','ready/ready.bin'],['shell','shell/shell.bin'],['rear','rear/rear.bin']])useCabinPlate(name,await load(path));
useFittings(await load('fittings/fittings.bin'));useFixtures(await load('fixtures/fixtures.bin'));
useCapFile();
const ship=buildSurfaceFixture({stairTower:true}),roots=[ship.staticMesh,ship.animated];for(const root of roots)root.updateMatrixWorld(true);
test.after(()=>disposeSurfaceFixture(ship));
const meshes=(match,from=roots)=>{const out=[];for(const root of from)root.traverse(o=>{if(o.isMesh&&match(o.name,o))out.push(o);});return out;};
const plate=name=>meshes(n=>n===`Cabin plate / ${name}`),named=name=>{let found=null;for(const root of roots)root.traverse(o=>{if(o.name===name)found??=o;});return found;};
const triangles=list=>list.flatMap(mesh=>{const {position}=mesh.geometry.attributes,index=mesh.geometry.index,p=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).toArray()),out=[];
  for(let i=0;i<(index?.count??p.length);i+=3)out.push([0,1,2].map(k=>p[index?index.getX(i+k):i+k]));return out;});
// Lying on something: a little lower it would sink in.
const lowered=(list,by)=>list.map(t=>t.map(([x,y,z])=>[x,y-by,z]));

test('three rifles lie flat, one over the other, held without anything going through them',()=>{
  const rack=named('EVA weapon rack'),{weapons}=rack.userData;assert.equal(weapons.length,3);
  const holders=triangles([...plate('gunRack'),...plate('gunSlot')]);
  for(const [i,rifle]of weapons.entries()){
    const box=new Box3().setFromObject(rifle,true);assert.ok(box.max.x-box.min.x>1.2&&box.max.y-box.min.y<.45,'on its side');assert.ok(Math.abs(rifle.position.y-RIFLE_ROWS[i])<1e-6);
    const own=[];rifle.traverse(o=>{if(o.isMesh)own.push(o);});
    const cut=firstCut(triangles(own),holders);assert.equal(cut,null,`rifle ${i+1} is cut near ${cut?.[1][0].map(v=>v.toFixed(3))}`);
  }
});

test('the cap on the sofa rests on the arm without sinking into it',()=>{
  const cap=named('Lounge / baseball cap'),own=[];cap.traverse(o=>{if(o.isMesh)own.push(o);});assert.ok(own.some(o=>o.name==='Cap / sewn twill'),'the sewn one');
  const others=meshes((name,o)=>{for(let p=o;p;p=p.parent)if(p===cap)return false;return true;}),reach=new Box3().setFromObject(cap,true).expandByScalar(.03);
  const near=others.filter(o=>new Box3().setFromObject(o).intersectsBox(reach)),cut=firstCut(triangles(own),triangles(near));
  assert.equal(cut,null,`it goes through something near ${cut?.[1][0].map(v=>v.toFixed(3))}`);
  assert.ok(firstCut(lowered(triangles(own),.005),triangles(near)),'it floats more than 5 mm over the arm');
});

test('the caps under the stairs lie on their boxes',()=>{
  const caps=named('Caps on the stairs');assert.equal(caps.children.length,STAIR_CAPS.length);
  for(const cap of caps.children){
    const own=[];cap.traverse(o=>{if(o.isMesh)own.push(o);});
    const reach=new Box3().setFromObject(cap,true).expandByScalar(.02),boxes=meshes((name,o)=>/dress/.test(name)&&new Box3().setFromObject(o).intersectsBox(reach));
    const cut=firstCut(triangles(own),triangles(boxes));assert.equal(cut,null,`${cap.name} goes into the lid near ${cut?.[1][0].map(v=>v.toFixed(3))}`);
    const part=way=>triangles(own).filter(([p])=>way*cap.worldToLocal(new Vector3(...p)).z>.05);
    for(const [where,way]of [['bill',1],['back of the hem',-1]])assert.ok(firstCut(lowered(part(way),.006),triangles(boxes)),`${cap.name}: the ${where} floats`);
  }
});

test('the kibble lies inside the bowl, and the bowl on its mat',()=>{
  const bowl=new Box3(),food=new Box3();for(const mesh of plate('catBowl'))bowl.expandByObject(mesh,true);for(const mesh of plate('catKibble'))food.expandByObject(mesh,true);
  assert.ok(food.min.x>bowl.min.x&&food.max.x<bowl.max.x&&food.min.z>bowl.min.z&&food.max.z<bowl.max.z,'none falls over the rim');
  assert.ok(food.min.y>bowl.min.y);assert.ok(food.max.y<bowl.max.y+.02,'a level helping');
});

test('pouches and cartons keep the size of the plain ones and carry the whole print',()=>{
  const paper=createCatFoodMaterial();
  for(const [what,make,size]of [['pouch',()=>createCatFoodPouch(paper),[.24,.26,.15]],['empty pouch',()=>createCatFoodPouch(paper,{empty:true}),[.25,.26,.09]],['carton',()=>createCatFoodCarton(paper),[.612,.274,.432]]]){
    const piece=make();piece.updateMatrixWorld(true);const box=new Box3().setFromObject(piece,true),got=box.getSize(new Vector3()).toArray();
    got.forEach((v,k)=>assert.ok(v<=size[k]+.004&&v>size[k]*.5,`${what}: ${got.map(q=>q.toFixed(3))}`));
    let prints=0;piece.traverse(o=>{if(!o.material?.name.startsWith(paper.name))return;prints++;const {uv}=o.geometry.attributes;for(let i=0;i<uv.count;i++)assert.ok(uv.getX(i)>=-.001&&uv.getX(i)<=1.001&&uv.getY(i)>=-.001&&uv.getY(i)<=1.001);});assert.equal(prints,1,what);
  }
});

test('the sheets pasted on a cat food carton are told apart from the board from across the cabin',()=>{
  const material=createCatFoodMaterial(),carton=createCatFoodCarton(material);carton.updateMatrixWorld(true);
  const print=carton.getObjectByName('Cat food / LUNA pasted sheets');assert.ok(print);
  const reach=(root,axis,way)=>{let far=-Infinity;const p=new Vector3();root.traverse(o=>{if(!o.isMesh||(root===carton&&o===print))return;const {position}=o.geometry.attributes;for(let i=0;i<position.count;i++)far=Math.max(far,way*p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld)[axis]);});return far;};
  // seen from 40 m the depth buffer has steps of a tenth of a millimetre
  for(const way of [-1,1]){const gap=reach(print,'z',way)-reach(carton,'z',way);assert.ok(gap>.0007&&gap<.003,`the sheet stands ${(gap*1000).toFixed(2)} mm off the board`);}
  assert.ok(print.material.polygonOffset&&print.material.polygonOffsetUnits<0);assert.equal(print.material.map,material.map);assert.equal(material.polygonOffset,false,'the pouch keeps the plain print');
  assert.equal(createCatFoodCarton(material).getObjectByName('Cat food / LUNA pasted sheets').material,print.material,'all cartons share one');
});
