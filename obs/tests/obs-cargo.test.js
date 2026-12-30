// The transport cases, their pallet, the net and the belts beside the stairs of LEVEL 3, built in studies/cargo/build.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Group,MeshStandardMaterial,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {createCargoStowage} from '../src/obs/cargo-bay.js';
import {deliveryLoad} from '../src/obs/cargo.js';
import {equipmentCase} from '../src/obs/cabin-dressing.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const bin=path=>readFile(new URL('../public/assets/obs/'+path,import.meta.url)),file=await bin('cargo/cargo.bin'),data=await unpackCraft(file);
function build(make){
  const material=new MeshStandardMaterial(),m=new Proxy({},{get:()=>material}),c=new Proxy({measureText:text=>({width:text.length*20})},{get:(o,k)=>o[k]??(()=>{}),set:()=>true});
  globalThis.document={createElement:()=>({getContext:()=>c})};
  try{const root=make(m,material);root.updateMatrixWorld(true);return root;}finally{delete globalThis.document;}
}
const plain=build(createCargoStowage);useCabinPlate('cargo',data);const made=build(createCargoStowage);
const pointsOf=node=>data.nodes[node].flatMap(({geometry:{attributes:{position}},centre,scale})=>Array.from({length:position.count},(_,i)=>[0,1,2].map(k=>position.getComponent(i,k)*scale+centre[k])));
const stack=pointsOf('cargoStack'),net=pointsOf('cargoNet');
// front, half width, foot and top of the three cases, from below
const CASES=[{w:1.235,y0:.128,y1:.5295},{w:1.235,y0:.563,y1:.9645},{w:1.08,y0:.998,y1:1.3995}],FRONT=-.152;

test('the stack comes from the file and takes no more room than the plain one did',()=>{
  assert.deepEqual(Object.keys(data.nodes).sort(),['cargoNet','cargoStack','deliveryRations','deliveryRationsCloth','deliveryWater']);
  assert.ok(file.length<1.1e6,`${file.length} bytes to download`);
  assert.ok(plain.getObjectByName('Cargo pallet'));assert.equal(made.getObjectByName('Cargo pallet'),undefined);assert.equal(made.getObjectByName('Woven diamond cargo net'),undefined);
  const [before,now]=[plain,made].map(root=>new Box3().setFromObject(root));
  assert.ok(now.min.x>before.min.x-.01&&now.max.x<before.max.x+.01,`from ${now.min.x} to ${now.max.x}, before ${before.min.x} to ${before.max.x}`);
  assert.ok(now.min.y>-.002&&now.max.y<1.56&&now.max.z<-.03&&now.min.z>-1.21,`${now.min.toArray()} ${now.max.toArray()}`);
});

test('the three cases stand where they stood, one on the other',()=>{
  for(const {w,y0,y1}of CASES){
    const own=stack.filter(([x,y,z])=>y>y0+.02&&y<y1-.06&&Math.abs(x)<w/2+.01&&z>FRONT-.3);
    const half=Math.max(...own.map(([x])=>Math.abs(x)));assert.ok(Math.abs(half-w/2)<.008,`${half} to the side of ${w/2}`);
    assert.ok(stack.filter(([x,y,z])=>Math.abs(x)<w*.46&&Math.abs(y-y1)<.0004).length>40,`no lid ends at ${y1}`);
  }
});

test('every label lies in its holder: neither sunk in nor afloat, nothing before it but the net',()=>{
  for(const [i,key]of ['rations','water','parts'].entries()){
    const print=made.getObjectByName(`Equipment label / ${key}`),frame=made.getObjectByName(`Equipment label frame / ${key}`);assert.ok(print&&frame);
    const at=print.getWorldPosition(new Vector3());assert.ok(Math.abs(at.y-(.252+i*.435))<1e-6);assert.ok(Math.abs(at.x-11.78)<1e-6);
    const holder=Math.max(...stack.filter(([x,y,z])=>Math.abs(x)<.20&&Math.abs(y-at.y)<.108&&z>FRONT-.001).map(q=>q[2])),back=new Box3().setFromObject(frame).min.z;
    assert.ok(holder<at.z-.004,`${key}: something at ${holder} stands before the label at ${at.z}`);
    assert.ok(back<=holder+.0002&&back>holder-.004,`${key}: the back of the label is at ${back}, its holder at ${holder}`);
  }
});

test('net and belts lie on the cases and never in them',()=>{
  for(const {w,y0,y1}of CASES){
    let deepest=0;for(const [x,y,z]of net)if(y>y0+.03&&y<y1-.01&&Math.abs(x)<w/2-.02&&z>-.9)deepest=Math.max(deepest,FRONT-z);
    assert.ok(deepest<.0001,`a strap is ${(deepest*1000).toFixed(1)} mm behind the face of the case at ${y0}`);
  }
  const top=CASES[2].y1;for(const [x,y,z]of net)if(Math.abs(x)<.52&&z<-.20&&z>-.95)assert.ok(y>top-.008,`a strap is under the topmost lid at ${[x,y,z]}`);
  // it is held up: the upper border rests on the lid, the lattice begins there and ends at the pallet
  const middle=net.filter(([x])=>Math.abs(x)<.40);assert.ok(Math.max(...middle.map(q=>q[1]))>top);assert.ok(Math.min(...middle.filter(q=>q[2]>-.2).map(q=>q[1]))>.075);
  // nowhere further from the load than a strap hangs between two cases
  const far=net.filter(([x,y,z])=>Math.abs(x)<.60&&y>.17&&y<1.35&&z>-.10+.02);assert.equal(far.filter(([x,y])=>Math.abs(Math.abs(x)-.427)>.05).length,0);
});

test('the case on the bracket above still has its own room',()=>{
  const bag=build((m,paint)=>{const root=new Group();equipmentCase(root,m,paint,12-11.78,1.47,-.96,.60,.30,-1.24,'caseCargo');return root;}),box=new Box3().setFromObject(bag);
  const inside=[...stack,...net].filter(([x,y,z])=>x>box.min.x&&x<box.max.x&&y>1.44&&z<box.max.z&&z>box.min.z);
  assert.equal(inside.length,0,`${inside.length} points of the load are in it, the first at ${inside[0]}`);
});

test('no two faces of different colours share a place',()=>{
  assert.deepEqual(doubledFaces(data.nodes.cargoStack).map(({view,cm2,at})=>`${view}: ${cm2} cm2 near ${at}`),[]);
});

test('water and rations fit the hands that carry them, the hoist and their places in the stores',()=>{
  // width at the hands, reach to the front, height: the droid's grip and the .65 m between the shelves count on them
  for(const [kind,width,front,tall]of [['water',.53,.2095,.65],['food',.61,.2245,.65]]){
    const load=build(m=>deliveryLoad(kind,m)),box=new Box3().setFromObject(load,true),size=box.getSize(new Vector3());
    assert.ok(size.x<width+.004&&size.x>width-.02,`${kind}: ${size.x} m wide`);assert.ok(box.max.z<front&&box.max.z>front-.02,`${kind}: comes ${box.max.z} m forward`);
    assert.ok(box.min.y>-.003&&box.min.y<.003&&box.max.y<tall,`${kind}: from ${box.min.y} to ${box.max.y}`);
    const key=kind==='water'?'water':'rations',prints=[];load.traverse(o=>{if(o.name===`Equipment label / ${key}`)prints.push(o);});assert.equal(prints.length,kind==='water'?1:2);
    // every label lies on its holder
    const all=pointsOf(kind==='water'?'deliveryWater':'deliveryRations');
    for(const print of prints){
      const {width:w,height:h}=print.geometry.parameters,holder=Math.max(...all.filter(([x,y,z])=>Math.abs(x)<w/2+.02&&Math.abs(y-print.position.y)<h/2+.02&&z>.18).map(q=>q[2]));
      assert.ok(holder<print.position.z-.001&&holder>print.position.z-.0052,`${kind}: holder at ${holder}, label at ${print.position.z}`);
    }
  }
  assert.deepEqual(['deliveryWater','deliveryRations'].flatMap(name=>doubledFaces(data.nodes[name]).map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at}`)),[]);
});
