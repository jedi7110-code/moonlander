// The lounge table with what lies on it and the smokers' place, as built in studies/fixtures/build (lounge.py, smoking.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,MeshStandardMaterial,Texture,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {useFixtures} from '../src/obs/fixtures.js';
import {useFittings} from '../src/obs/fittings.js';
import {useCapFile} from './support/cap.js';
import {FLOOR_Y} from '../src/obs/ship.js';
import {ASHTRAY,DECK,LOUNGE_ASHTRAY,LOUNGE_SEAT,LOUNGE_TABLE,getStation} from '../src/obs/layout.js';
import {createLoungeCoffee} from '../src/obs/lounge-table-props.js';
import {createTableCollapse} from '../src/obs/incident-table.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {SmokingVisit} from '../src/obs/smoking-visit.js';
import {CIGARETTE} from '../src/obs/smoking-props.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {firstCut} from './helpers/triangle-crossing.js';

const asset=path=>new URL('../public/assets/obs/'+path,import.meta.url),load=async path=>unpackCraft(await readFile(asset(path)));
for(const [name,path]of [['stairs','stairs/tower.bin'],['rooms','rooms/rooms.bin'],['ready','ready/ready.bin'],['shell','shell/shell.bin'],['rear','rear/rear.bin']])useCabinPlate(name,await load(path));
useFittings(await load('fittings/fittings.bin'));useFixtures(await load('fixtures/fixtures.bin'));
useCapFile();
await loadMiloBody(`data:application/json;base64,${(await readFile(asset('milo/body.json'))).toString('base64')}`);
const ship=buildSurfaceFixture({stairTower:true}),roots=[ship.staticMesh,ship.animated];for(const root of roots)root.updateMatrixWorld(true);
test.after(()=>disposeSurfaceFixture(ship));
const HAB=FLOOR_Y[DECK.HABITATION],docks=ship.loungeProps,table=ship.loungeTable,top=table.getObjectByName('Tabletop'),mug=table.getObjectByName('Lounge coffee mug');
const own=(root,keep=()=>true)=>{const out=[];root.traverse(o=>{if(o.isMesh&&!/proxy/.test(o.name)&&keep(o))out.push(o);});return out;};
const triangles=list=>list.flatMap(mesh=>{const {position}=mesh.geometry.attributes,index=mesh.geometry.index,p=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).toArray()),out=[];
  for(let i=0;i<(index?.count??p.length);i+=3)out.push([0,1,2].map(k=>p[index?index.getX(i+k):i+k]));return out;});
const lowered=(list,by)=>list.map(t=>t.map(([x,y,z])=>[x,y-by,z]));
const plate=name=>roots.flatMap(root=>own(root,o=>o.name===`Cabin plate / ${name}`));
const box=root=>new Box3().setFromObject(root,true);
const things={...docks,mug};

test('all five things lie on the laminate: not sunk in, not floating, none touching another',()=>{
  assert.ok(plate('tableTop').length&&plate('headphones').length&&plate('teaserStick').length&&plate('tableAshtray').length,'the built ones');
  const board=triangles(own(top)),shapes=Object.fromEntries(Object.entries(things).map(([key,root])=>[key,triangles(own(root))]));
  for(const [key,shape]of Object.entries(shapes)){
    const sunk=firstCut(lowered(shape,-.0007),board);assert.equal(sunk,null,`${key} sinks in near ${sunk?.[1][0].map(v=>v.toFixed(4))}`);
    assert.ok(firstCut(lowered(shape,.0015),board),`${key} floats`);
    const b=box(things[key]);assert.ok(b.min.x>LOUNGE_TABLE.x-LOUNGE_TABLE.width/2&&b.max.x<LOUNGE_TABLE.x+LOUNGE_TABLE.width/2&&b.min.z>LOUNGE_TABLE.z-LOUNGE_TABLE.depth/2&&b.max.z<LOUNGE_TABLE.z+LOUNGE_TABLE.depth/2,`${key} hangs over the edge`);
    for(const [other,shape2]of Object.entries(shapes))if(other>key)assert.equal(firstCut(shape,shape2),null,`${key} touches ${other}`);
  }
});

test('the headphones rest on both ear pads and on the band',()=>{
  const board=triangles(own(top)),all=triangles(own(docks.phones)),local=t=>docks.phones.worldToLocal(new Vector3(...t[0]));
  for(const [where,part]of [['left pad',t=>local(t).x<-.05&&local(t).y<.05],['right pad',t=>local(t).x>.05&&local(t).y<.05],['band',t=>local(t).y>.12]])assert.ok(firstCut(lowered(all.filter(part),.002),board),`the ${where} is in the air`);
});

test('the falling table takes its things to the floor and nothing goes through the deck',()=>{
  const parents=Object.values(things).map(o=>o.parent),render=createTableCollapse(table,docks);
  for(const tableSide of [-1,1])for(const tableAge of [.1,.25,.34,.45,1]){
    render({tableAge,tableSide});table.updateMatrixWorld(true);assert.ok(box(table).min.y>HAB-1e-4,`${box(table).min.y-HAB} at ${tableAge}`);
  }
  render({tableAge:-1});Object.values(things).forEach((o,i)=>parents[i].attach(o));table.updateMatrixWorld(true);
});

test('the mug keeps its print on the outside of the wall, front and back',()=>{
  const cup=createLoungeCoffee({taraironLogo:{map:new Texture()}}).getObjectByName('Table cup'),{position,normal,cupPrintUV:print}=cup.geometry.attributes;let front=0,back=0;
  for(let i=0;i<position.count;i++)if(print.getZ(i)>0){
    assert.ok(position.getX(i)*normal.getX(i)+position.getZ(i)*normal.getZ(i)>0,'printed inside');position.getZ(i)>0?front++:back++;
  }
  assert.ok(front>40&&back>40);
});

test('the smokers place keeps to its bit of wall and of floor, and cuts nothing beside it',()=>{
  const place=plate('smokingPoint');assert.ok(place.length);assert.equal(plate('ashShelf').length,0,'the shelf before it is gone');
  const b=new Box3();for(const mesh of place)b.expandByObject(mesh,true);
  assert.ok(b.max.z<-.72&&b.min.x>ASHTRAY.x-.32&&b.max.x<ASHTRAY.x+.32,'no wider and no deeper than the shelf he walks round');
  const near=[ship.staticMesh].flatMap(root=>own(root,o=>!place.includes(o)&&!/lettering/.test(o.name)&&box(o).intersectsBox(b))),shape=triangles(place).filter(t=>t.every(p=>p[2]>-1.57));
  const cut=firstCut(shape,triangles(near).filter(t=>t.every(p=>b.distanceToPoint(new Vector3(...p))<1)));
  assert.equal(cut,null,`it goes through something near ${cut?.[1][0].map(v=>v.toFixed(3))}`);
});

test('Milo puts it out in the sand and in the dish; his knees stay clear of the table',()=>{
  const m=new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),milo=createMilo(m),{cigarette}=milo.userData.smokingProps,tip=()=>cigarette.localToWorld(new Vector3(0,0,CIGARETTE.length));
  assert.ok(own(cigarette).some(o=>o.name==='Cabin plate / cigarette'),'the built one');
  const pose=(action,visit,x,z,yaw,extra)=>{milo.position.set(x,HAB,z);milo.rotation.set(0,yaw,0);animateMilo(milo,{action,moving:false,time:10,actionTime:10,dt:0,smokingVisit:visit,loungeDocks:docks,...extra});milo.updateMatrixWorld(true);};
  const visit=new SmokingVisit();visit.update(1.6+2.8+1.4+22+1.6);pose('smoking',visit,(getStation('smoking').x-700)*.022,0,0);
  const at=tip();assert.ok(Math.hypot(at.x-ASHTRAY.x,at.z-ASHTRAY.z)<.03,'in the middle, where no butt stands');assert.ok(Math.abs(at.y-(HAB+ASHTRAY.y-.0285))<.014,`${at.y-HAB-ASHTRAY.y}`);
  const seated=new SmokingVisit({seated:true});seated.update(9);pose('lounge',seated,(getStation('lounge').x-700)*.022,LOUNGE_SEAT.depth,.15,{leisure:'smoking'});
  const skin=milo.userData.bodySkin,under=box(top).min.y,p=new Vector3(),depth=LOUNGE_TABLE.z-LOUNGE_TABLE.depth/2;let knee=-Infinity;
  for(let i=0;i<skin.geometry.attributes.position.count;i+=2){skin.getVertexPosition(i,p);skin.localToWorld(p);if(p.z>depth&&p.y<HAB+.70)knee=Math.max(knee,p.y);}
  assert.ok(knee<HAB+.706,`knee at ${knee-HAB}, the channels under the table at ${under-HAB}`);
  assert.ok(Math.abs(docks.ashtray.getWorldPosition(p).y-HAB-LOUNGE_ASHTRAY.y)<1e-6);
});

test('the lighter fills the case his fingers are fitted to, and no more',async()=>{
  const {nodes}=await load('fixtures/fixtures.bin'),b=new Box3();
  for(const {geometry,centre,scale}of nodes.lighterBody){const {position}=geometry.attributes;for(let i=0;i<position.count;i++){const y=position.getY(i)*scale+centre[1];if(y>-.0960)b.expandByPoint(new Vector3(position.getX(i)*scale+centre[0],y,position.getZ(i)*scale+centre[2]));}}
  const size=b.getSize(new Vector3());assert.ok(Math.abs(size.x-.034)<2e-4&&Math.abs(size.z-.0143)<4e-4,`${size.toArray()}`);assert.ok(Math.abs(b.max.y+.0525)<1e-4);
});
