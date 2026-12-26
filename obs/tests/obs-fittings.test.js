import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {Box3,Matrix4,Raycaster,Scene,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {leather,useFittings} from '../src/obs/fittings.js';
import {crewBoot} from '../src/obs/crew-boots.js';
import {SPARE_BOOTS} from '../src/obs/spare-boots.js';
import {HEIGHT} from '../src/obs/figure-size.js';
import {CABIN_AISLE,DECK,LOUNGE_SEAT} from '../src/obs/layout.js';
import {FLOOR_Y} from '../src/obs/ship.js';
import {animateMedicalRig} from '../src/obs/medical-rig.js';
import {MED_BED} from '../src/obs/medical.js';
import {disposalProps} from '../src/obs/incident-disposal.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {MeshStandardMaterial} from 'three';
import {pullOnBoots} from './support/boots.js';
import {buildSurfaceFixture,disposeSurfaceFixture} from './helpers/cabin-surface-fixture.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const asset=name=>new URL('../public/assets/obs/'+name,import.meta.url),file=await readFile(asset('fittings/fittings.bin')),data=await unpackCraft(file);
pullOnBoots();
for(const [name,path]of [['stairs','stairs/tower.bin'],['ready','ready/ready.bin'],['shell','shell/shell.bin']])useCabinPlate(name,await unpackCraft(await readFile(asset(path))));
useFittings(data);
const ship=buildSurfaceFixture({stairTower:true}),roots=[ship.staticMesh,ship.animated];
for(const root of roots)root.updateMatrixWorld(true);
test.after(()=>disposeSurfaceFixture(ship));
const plates=(root,name)=>{const out=[];root.traverse(o=>{if(o.isMesh&&o.name.startsWith('Cabin plate / ')&&(!name||o.name===`Cabin plate / ${name}`))out.push(o);});return out;};
const points=function*(meshes,into=null){const p=new Vector3();for(const mesh of [meshes].flat()){const m=into?new Matrix4().multiplyMatrices(into,mesh.matrixWorld):mesh.matrixWorld,{position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(m);}};
const bounds=meshes=>{const box=new Box3();for(const p of points(meshes))box.expandByPoint(p);return box;};
const cast=(meshes,from,way)=>new Raycaster(new Vector3(...from),new Vector3(...way).normalize()).intersectObjects([meshes].flat(),false)[0];

test('every piece of the file stands in the ship, the plain ones are gone, and the file stays small',async()=>{
  assert.ok(file.length<700e3,`${file.length} bytes to download`);assert.ok((await stat(asset('fittings/leather.webp'))).size<200e3);
  const standing=new Set(roots.flatMap(root=>plates(root)).map(mesh=>mesh.name.slice(14)));assert.deepEqual(Object.keys(data.nodes).filter(name=>!standing.has(name)&&!name.startsWith('transit')),[]);
  const names=new Set();for(const root of roots)root.traverse(o=>names.add(o.name));
  for(const plain of ['Case body','Case lid','Diagnostic arm housing','Diagnostic arm collar','Sofa backrest','Sofa hexagonal cushion','Sofa floor-reaching arm'])assert.ok(!names.has(plain),`${plain} is still there`);
});

test('no two faces of a piece share one place: nothing flickers',()=>{
  assert.deepEqual(Object.entries(data.nodes).flatMap(([name,pieces])=>doubledFaces(pieces).map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at.join(' ')}`)),[]);
});

test('the boots that stand about are the very ones the men wear, in their sizes, soles on the deck',()=>{
  const root=ship.staticMesh.getObjectByName('Spare boots');assert.equal(root.children.length,SPARE_BOOTS.length);
  const kinds={milo:'brown',curtis:'black'};
  for(const [i,pair]of root.children.entries()){
    const {who,deck}=SPARE_BOOTS[i],floor=FLOOR_Y[DECK[deck]],boots=pair.children;
    assert.equal(boots.length,2);assert.deepEqual(boots.map(boot=>boot.geometry),[1,-1].map(side=>crewBoot(side).geometry),'left and right of the worn pair');
    for(const boot of boots){const worn=crewBoot(1,kinds[who]).material;for(const key of ['map','normalMap','roughnessMap'])assert.equal(boot.material[key],worn[key],key);assert.equal(boot.material.name,worn.name);}
    assert.ok(Math.abs(pair.scale.x-HEIGHT[who]/HEIGHT.milo)<1e-9);
    const box=bounds(boots);assert.ok(Math.abs(box.min.y-floor)<.004,`${pair.name}: sole ${(box.min.y-floor).toFixed(4)}`);
    const [a,b]=boots.map(boot=>bounds(boot));assert.ok(!a.intersectsBox(b)||a.min.x>b.max.x-.02,`${pair.name}: the two stand in each other`);
    assert.ok(box.max.z<CABIN_AISLE.crewZ-.55,'out of everybody\'s way');
    // nothing of the baked surroundings stands in them (their soles rest on the deck)
    const inner=box.clone();inner.min.y+=.02;inner.expandByVector(new Vector3(-.01,0,-.01));
    for(const p of points(plates(ship.staticMesh)))assert.ok(!inner.containsPoint(p),`${pair.name}: something at ${p.toArray().map(v=>v.toFixed(2))}`);
  }
});

test('the cases keep their size and places; label, spray can and wall fit them',()=>{
  const sizes={caseLounge:[.83,.43],caseBath:[.66,.46],caseCargo:[.60,.30],caseGym:[.94,.48]};
  for(const [name,[w,h]]of Object.entries(sizes)){
    const [mesh]=plates(ship.staticMesh,name),group=mesh.parent.parent,label=group.getObjectByName('Equipment label / parts');assert.ok(label,name);
    const box=new Box3();for(const p of points([mesh],group.matrixWorld.clone().invert()))box.expandByPoint(p);
    assert.ok(Math.abs(box.max.x-box.min.x-w)<.045,`${name}: ${(box.max.x-box.min.x).toFixed(3)} wide`);assert.ok(box.max.y>h+.08&&box.max.y<h+.125,`${name}: handle up to ${box.max.y.toFixed(3)}`);assert.ok(box.max.z<.215);
    const n=new Vector3(0,0,1).transformDirection(label.matrixWorld),{width,height}=label.geometry.parameters;
    for(const fx of [-.45,0,.45])for(const fy of [-.45,0,.45]){
      const from=label.localToWorld(new Vector3(width*fx,height*fy,0)).addScaledVector(n,.05),hit=cast(mesh,from.toArray(),n.clone().negate().toArray());
      assert.ok(hit.distance>.0505&&hit.distance<.064,`${name}: the label ${((hit.distance-.05)*1000).toFixed(1)} mm over the lid`);
    }
  }
  const lounge=ship.staticMesh.getObjectByName('Lounge protective equipment case'),can=lounge.children.find(o=>o.name==='Maintenance spray can'),foot=new Box3().setFromObject(can),at=foot.getCenter(new Vector3());
  const top=cast(plates(lounge),[at.x,foot.min.y+.10,at.z],[0,-1,0]).point.y;assert.ok(Math.abs(foot.min.y-top)<.004,`the can stands ${(foot.min.y-top).toFixed(4)} over the case`);
  const gym=bounds(plates(ship.staticMesh,'caseGym'));assert.ok(Math.abs(gym.min.y)<.02,'the one laid down lies on the deck');
});

test('the arms: links meet at their pins, nothing runs through anything, heads hang level',()=>{
  const {rig}=ship.medical,pinned=new Vector3(),other=new Vector3(),inverse=new Matrix4();
  for(let age=0;age<=8;age+=.8)for(const extension of [0,.2,.45,.7,1]){
    animateMedicalRig(rig,{extension},age);rig.root.updateMatrixWorld(true);
    for(const arm of rig.arms){
      const say=`${arm.root.name}, ${extension} out, ${age} s`;
      for(const [part,far]of [[arm.upper,arm.lower],[arm.lower,arm.tip]]){part.localToWorld(pinned.set(0,.98,0));far.getWorldPosition(other);assert.ok(pinned.distanceTo(other)<1e-6,`${say}: a pin is out of its fork`);assert.ok(Math.abs(part.scale.y-1)<1e-9);}
      const [u,l]=[arm.upper,arm.lower].map(part=>new Vector3(0,0,1).transformDirection(part.matrixWorld));assert.ok(u.dot(l)>.9999&&u.z*arm.side<-.5,`${say}: the pins of both links lie the same way`);
      assert.ok(new Vector3(0,1,0).transformDirection(arm.tip.matrixWorld).y>.9999);
      // the body of one link against that of the other, away from the elbow they share
      inverse.copy(arm.lower.matrixWorld).invert();let i=0;
      for(const p of points(plates(arm.upper),inverse)){if(i++%5)continue;assert.ok(!(p.y>.20&&p.y<.95&&Math.abs(p.x)<.046&&Math.abs(p.z)<.05),`${say}: the links run through each other at ${p.toArray().map(v=>v.toFixed(2))}`);}
      if(extension===1)assert.ok(bounds(plates(arm.tip)).min.y>FLOOR_Y[DECK.OPERATIONS]+MED_BED.examTop+.30,`${say}: room for the patient under the head`);
    }
    if(extension===1){const [a,b]=rig.arms.map(arm=>bounds(plates(arm.tip)));assert.ok(!a.intersectsBox(b),`the two heads meet at ${age} s`);}
    assert.ok(new Box3().setFromObject(rig.root).max.y<FLOOR_Y[DECK.OPERATIONS]+2.9);
  }
  animateMedicalRig(rig,{extension:0},0);
});

test('the sofa: seat, front edge, back and arms where sitters, sleepers and the cat expect them',()=>{
  const floor=FLOOR_Y[DECK.HABITATION],hide=plates(ship.staticMesh,'sofaLeather'),metal=plates(ship.staticMesh,'sofa'),all=[...hide,...metal];
  for(let x=5.55;x<9.3;x+=.17)for(const z of [-.24,-.08,.08]){const y=cast(hide,[x,floor+.75,z],[0,-1,0]).point.y-floor;assert.ok(y<LOUNGE_SEAT.top+.004&&y>LOUNGE_SEAT.top-.012,`seat ${y.toFixed(4)} at ${x.toFixed(2)}, ${z}`);}
  for(let x=5.55;x<9.3;x+=.17)for(const h of [.30,.38,.45]){const z=cast(all,[x,floor+h,1.2],[0,0,-1]).point.z;assert.ok(z<.358,`front edge ${z.toFixed(3)} at height ${h}`);}
  const upper=cast(hide,[7.4,floor+1.18,.5],[0,0,-1]).point.z,lower=cast(hide,[6.72,floor+.52,.5],[0,0,-1]).point.z;assert.ok(lower<-.32&&lower>-.37,`foot of the back ${lower.toFixed(3)}`);assert.ok(upper<lower-.05,'it leans back');
  const box=bounds(all);assert.ok(Math.abs(box.min.y-floor)<.006&&box.max.y-floor<1.27&&box.min.z>-.95,'stands on the deck, clear of the wall');assert.ok(box.min.x>5.17&&box.max.x<9.64);
  for(const x of [5.32,9.49]){const y=cast(all,[x,floor+1.1,-.09],[0,-1,0]).point.y-floor;assert.ok(Math.abs(y-.842)<.012,`arm rest ${y.toFixed(3)}`);}
  // whoever sits there: legs in front of the cushion, not in it
  const material=new MeshStandardMaterial(),milo=createMilo(new Proxy({},{get:()=>material}));milo.position.set(8.36,floor,LOUNGE_SEAT.depth);
  animateMilo(milo,{action:'lounge',moving:false,climbing:false,time:0,facing:1});milo.updateMatrixWorld(true);
  for(const {knee,boot}of milo.userData.legs)for(const joint of [knee,boot]){const p=joint.getWorldPosition(new Vector3()),z=cast(all,[p.x,Math.max(floor+.05,p.y),1.2],[0,0,-1])?.point.z??-1;assert.ok(p.z>z,`${joint.name} at ${p.z.toFixed(3)}, sofa at ${z.toFixed(3)}`);}
});

test('leather is leather: no rust, no chips, its own grain, and the plate beside it keeps its sheet',()=>{
  const hide=plates(ship.staticMesh,'sofaLeather')[0].material,metal=plates(ship.staticMesh,'sofa')[0].material;assert.equal(hide,leather());assert.notEqual(hide,metal);assert.notEqual(hide.customProgramCacheKey(),metal.customProgramCacheKey());
  const compile=material=>{const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>\n#include <project_vertex>',fragmentShader:['common','map_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps','emissivemap_fragment','lights_physical_pars_fragment','lights_fragment_end','aomap_fragment'].map(name=>`#include <${name}>`).join('\n')};material.onBeforeCompile(shader);return shader.fragmentShader;};
  assert.match(compile(hide),/leatherGrain/);assert.doesNotMatch(compile(hide),/texture2D\(craftDetail/);assert.match(compile(metal),/texture2D\(craftDetail/);
});

test('capsules and trolley: the measures the ending is staged for, and nothing meets on the way up',()=>{
  const original=globalThis.document,ctx=new Proxy({measureText:t=>({width:t.length*8})},{get:(o,k)=>k in o?o[k]:()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};let props;
  try{props=disposalProps(new Scene());}finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
  const {group,cart,platform,jack,packs,indicators}=props;assert.equal(packs.length,3);assert.equal(indicators.length,3);
  const local=bounds(plates(packs[0])),size=local.getSize(new Vector3());
  assert.ok(size.x<1.10&&size.x>1.0&&size.y<.413&&size.y>.37&&size.z<.72&&size.z>.62,`a capsule of ${size.toArray().map(v=>v.toFixed(3))}`);
  const frame=plates(cart,'transitTrolley');
  for(const rise of [0,.12,.25,.38]){
    platform.position.y=.323+rise;jack.scale.y=.01+rise;jack.position.y=.31+rise*.5;for(const [i,pack]of packs.entries())pack.position.set(0,.54+.414*i+rise,0);group.updateMatrixWorld(true);
    const stack=packs.map(pack=>bounds(plates(pack)));for(let i=1;i<3;i++)assert.ok(stack[i].min.y>stack[i-1].max.y,'one stands on the other');
    const foot=cast(plates(platform),[.468,.80+rise,.271],[0,-1,0]).point.y;assert.ok(stack[0].min.y-foot>=0&&stack[0].min.y-foot<.006,`capsule ${(stack[0].min.y-foot).toFixed(4)} over the deck`);
    const deck=bounds(plates(platform));for(const p of points(frame))if(p.y>deck.min.y&&p.y<deck.max.y)assert.ok(!(p.x>deck.min.x&&p.x<deck.max.x&&Math.abs(p.z)<deck.max.z)||p.x<-.55,`at ${rise}: the deck meets the trolley at ${p.toArray().map(v=>v.toFixed(3))}`);
    const bellows=bounds(plates(jack));assert.ok(bellows.max.y<deck.max.y&&bellows.min.y<.32,'the skirt reaches from the frame to the deck');
  }
  const box=bounds(frame);assert.ok(Math.abs(box.min.y)<.006,`wheels ${box.min.y.toFixed(4)} over the deck`);assert.ok(box.max.z-box.min.z<.90,'through the inner door');
  const grip=cast(frame,[-.71,1.30,.211],[0,-1,0]).point.y;assert.ok(Math.abs(grip-1.1315)<.004,`the hands close round a bar at ${grip.toFixed(3)}`);
});
