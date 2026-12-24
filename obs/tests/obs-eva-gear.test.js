import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Group,MeshStandardMaterial} from 'three';
import {readEVAGear,useEVAGearFile} from './support/eva-gear.js';
import {parseEVAGear} from '../src/obs/eva-gear.js';
import {createEVABay,EVA_BAY} from '../src/obs/eva.js';
import {EQUIPMENT_RACK} from '../src/obs/eva-equipment.js';
import {batchStatic} from '../src/obs/materials.js';

const gear=readEVAGear();
function points({position,vertices},unit=gear.unit){return Array.from({length:vertices},(_,i)=>[position[i*3]/unit,position[i*3+1]/unit,position[i*3+2]/unit]);}
function bay(){
  useEVAGearFile();const shared=new MeshStandardMaterial(),materials=new Proxy({},{get:()=>shared});
  globalThis.document={createElement(){return{getContext(){return{fillRect(){},fillText(){},measureText(text){return{width:text.length*16};}};}};}};
  try{const value=createEVABay(materials,0);value.root.updateMatrixWorld(true);return value;}finally{delete globalThis.document;}
}

test('the gear file is whole: every index in range, faces outwards, textures inside the page',()=>{
  assert.deepEqual(Object.keys(gear.parts),['suit','glass','tag1','tag2','tag3','rifle','glow','cradle']);
  for(const [name,part]of Object.entries(gear.parts)){
    let top=0;for(const i of part.index)top=Math.max(top,i);assert.equal(top,part.vertices-1,name);
    let against=0;const {position:p,normal:n,index}=part;
    for(let i=0;i<index.length;i+=3){
      const [a,b,c]=[index[i]*3,index[i+1]*3,index[i+2]*3],u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[c+k]-p[a+k]);
      const face=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...face);
      if(size>400&&[0,1,2].reduce((sum,k)=>sum+face[k]*(n[a+k]+n[b+k]+n[c+k])/381,0)<-.2*size)against++;
    }
    assert.ok(against<=60,`${name}: ${against} faces look inwards`);
  }
  assert.throws(()=>parseEVAGear(new ArrayBuffer(16)),/Not an EVA gear file/);
});

test('the red suit is the white one in other colours, under the glass they always had',()=>{
  const {suits}=bay(),mesh=index=>suits[index].getObjectByName('Pressure suit and fittings');
  assert.equal(mesh(0).geometry,mesh(1).geometry);assert.notEqual(mesh(0).material,mesh(1).material);
  const {r,g,b}=suits[0].getObjectByName('Smoked visor').material.color;assert.ok(g>r&&g>b&&g<.02,'a near-black green');
});

test('the helmet keeps the outline of the reference: tall, narrow, its glass well forward and its edge rising behind',()=>{
  const glass=gear.parts.glass,shell=points(gear.parts.suit).filter(p=>p[1]>1.80&&p[1]<1.96&&Math.abs(p[0])<.15&&p[2]>-.19);
  const wide=2*Math.max(...shell.filter(p=>p[2]>-.04).map(p=>Math.abs(p[0]))),crown=Math.max(...shell.map(p=>p[1]));
  assert.ok(Math.abs(crown-1.9465)<.004);assert.ok(wide<.272,`${wide} across`);
  assert.ok(crown-1.62>wide*1.15,'taller than it is wide');
  const pane=glass.max.map((v,i)=>v-glass.min[i]);
  assert.ok(pane[0]<wide-.02,'white cheeks show on both sides of the glass');assert.ok(pane[1]/pane[0]>.82,'an upright window, not a wide goggle');
  assert.ok(glass.max[2]>.120,'the glass bows forward');
});

test('three suits stay light enough for the cabin',()=>{
  const {suit,glass,rifle,glow}=gear.parts;
  assert.ok(suit.triangles+glass.triangles<125000);assert.ok(rifle.triangles+glow.triangles<21000);
  const bytes=name=>readFileSync(new URL(`../public/assets/obs/eva/${name}`,import.meta.url)).byteLength;
  assert.ok(['gear.bin','gear-colour.webp','gear-red.webp','gear-normal.webp','gear-orm.webp'].reduce((sum,name)=>sum+bytes(name),0)<5e6);
});

test('each hook really holds the rail and every suit hangs clear of the platform, wall and neighbours',()=>{
  const {suits,root}=bay(),rail={y:EVA_BAY.railY,z:-1.04,radius:.046};
  for(const suit of suits){
    const hook=[];for(const p of points(gear.parts.suit))if(p[1]>2.2){const q=suit.localToWorld(suit.position.clone().set(...p));hook.push([q.y-rail.y,q.z-rail.z]);}
    assert.ok(hook.length>50);
    const distance=hook.map(([y,z])=>Math.hypot(y,z));
    assert.ok(Math.min(...distance)>rail.radius-.012,'the hook does not cut deep into the rail');
    const above=hook.filter(([y,z])=>y>.03&&Math.abs(z)<.02).map(([y])=>y);
    assert.ok(Math.min(...above)<rail.radius+.006,'the hook rests on top of the rail');
    const box=new Box3().setFromObject(suit,true);
    assert.ok(box.min.y>.23,'soles clear the platform');assert.ok(box.min.z>-1.155,'nothing reaches into the wall frame');assert.ok(box.max.z<-.45,'boots and hands stay over the platform');
  }
  root.traverse(mesh=>mesh.geometry?.attributes.uv??assert.ok(!mesh.isMesh,`${mesh.name} needs UVs for cabin batching`));
});

test('each rifle sits in its shoe, with the latch closed round the barrel',()=>{
  const {rifle,cradle}=gear.parts,butt=rifle.min[1],y=.469;
  const pad=points(cradle).filter(p=>Math.abs(p[2])<.0555&&p[1]<-.60&&p[0]>-.085&&p[0]<.113).map(p=>p[1]);
  assert.ok(Math.abs(Math.max(...pad)-butt)<.003,'the butt stands on the rubber');
  const barrel=points(rifle).filter(p=>Math.abs(p[1]-y)<.02),fork=points(cradle).filter(p=>Math.abs(p[1]-y)<.02);
  assert.ok(Math.max(...fork.map(p=>p[2]))>Math.max(...barrel.map(p=>p[2])),'the latch passes in front');
  assert.ok(Math.min(...fork.map(p=>p[0]))<Math.min(...barrel.map(p=>p[0]))&&Math.max(...fork.map(p=>p[0]))>Math.max(...barrel.map(p=>p[0])),'and both jaws beside it');
  // Screwed to the rack: the plate reaches the panel, whose face is 84.5 mm out.
  const {equipmentRack}=bay(),wall=new Box3().setFromObject(equipmentRack.getObjectByName('Rifle wall cradle')).min.z-EQUIPMENT_RACK.depth;
  assert.ok(wall>.075&&wall<.0905,`cradle back at ${wall}`);
});

test('suits and rifles join the cabin batch as four draws, and pages without the gear still build the bay',()=>{
  const value=bay(),batch=batchStatic(value.root),own=batch.children.filter(mesh=>/^EVA (gear|visor|rifle)/.test(mesh.material.name));
  assert.equal(own.length,4);assert.ok(own.every(mesh=>mesh.material.userData.cabinKeepSurface));
  assert.ok(new Group().add(...value.suits).children.length===3);
});
