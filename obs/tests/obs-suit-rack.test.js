import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Group,MeshStandardMaterial,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useFixtures} from '../src/obs/fixtures.js';
import {readEVAGear,useEVAGearFile} from './support/eva-gear.js';
import {createEVABay,EVA_BAY} from '../src/obs/eva.js';
import {EQUIPMENT_RACK} from '../src/obs/eva-equipment.js';

function bay(){
  useEVAGearFile();const shared=new MeshStandardMaterial(),materials=new Proxy({},{get:()=>shared});
  globalThis.document={createElement(){return{getContext(){return new Proxy({measureText:text=>({width:text.length*16}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>o[k]??(()=>{}),set:()=>true});}};}};
  try{const value=createEVABay(materials,0);value.root.updateMatrixWorld(true);return value;}finally{delete globalThis.document;}
}
const plain=bay();
useFixtures(await unpackCraft(await readFile(new URL('../public/assets/obs/fixtures/fixtures.bin',import.meta.url))));
const value=bay(),rack=value.root.getObjectByName('Suit rack');
const plates=name=>{const out=[];value.root.traverse(o=>{if(o.isMesh&&o.name===`Cabin plate / ${name}`)out.push(o);});return out;};
const points=function*(meshes){const p=new Vector3();for(const mesh of meshes){const {position}=mesh.geometry.attributes;for(let i=0;i<position.count;i++)yield p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);}};

// The suit as points with the way each faces, no more than about 1 cm apart even across flat plates, in boxes of 4 cm:
// how far is a place outside it (less than nothing: inside)?
const {unit,parts:{suit}}=readEVAGear(),cells=new Map(),key=(x,y,z)=>`${Math.floor(x/.04)},${Math.floor(y/.04)},${Math.floor(z/.04)}`;
const keep=q=>{const k=key(q[0],q[1],q[2]);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(q);};
const corner=i=>[...[0,1,2].map(k=>suit.position[i*3+k]/unit),...[0,1,2].map(k=>suit.normal[i*3+k]/127)];
for(let i=0;i<suit.vertices;i++)keep(corner(i));
for(let t=0;t<suit.index.length;t+=3){
  const [a,b,c]=[0,1,2].map(k=>corner(suit.index[t+k])),far=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),n=Math.ceil(Math.max(far(a,b),far(b,c),far(c,a))/.012);
  for(let u=0;u<=n&&n>1;u++)for(let v=0;v<=n-u;v++)if(u%n||v%n)keep(a.map((_,k)=>(a[k]*(n-u-v)+b[k]*u+c[k]*v)/n));
}
function outside(x,y,z){
  let best=1,side=1;
  for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++)for(const [u,v,w,nx,ny,nz]of cells.get(key(x+a*.04,y+b*.04,z+c*.04))??[]){const d=Math.hypot(x-u,y-v,z-w);if(d<best){best=d;side=(x-u)*nx+(y-v)*ny+(z-w)*nz;}}
  return side<0?-best:best;
}
// every point of the middle berth, seen from its suit; the hose's plug sits in a socket of the chest
const around=[],plug=(x,y,z)=>Math.hypot(x,y-1.30)<.045&&z>.10;
for(const p of points(plates('suitBerth').filter(mesh=>Math.abs(mesh.getWorldPosition(new Vector3()).x-EVA_BAY.suitX[1])<.1))){const at=[p.x-EVA_BAY.suitX[1],p.y-.35,p.z-EVA_BAY.suitZ];if(!plug(...at))around.push(at);}

test('each suit stands in a berth of its own; without the file the plain rail is back',()=>{
  assert.ok(rack);assert.equal(plates('suitBerth').length%3,0);
  const xs=[...new Set(plates('suitBerth').map(mesh=>+mesh.getWorldPosition(new Vector3()).x.toFixed(3)))].sort((a,b)=>a-b);assert.deepEqual(xs,[...EVA_BAY.suitX]);
  assert.ok(value.suits.every(suit=>suit.rotation.y===0),'stowed square to the front, not dangling');
  assert.equal(plain.root.getObjectByName('Suit rack'),undefined);assert.equal(plain.suits.length,3);
});

test('claws, shoulder pads, dock and mats bear on the suit without running into it',()=>{
  const reach=(from,to,deepest)=>{
    const near=around.filter(([,y])=>y>from&&y<to).map(p=>[outside(...p),p]).sort((a,b)=>a[0]-b[0]);
    assert.ok(near[0][0]>-.012,`${(near[0][0]*1000).toFixed(1)} mm into the suit at ${near[0][1].map(v=>v.toFixed(3))}`);
    assert.ok(near[0][0]<deepest,`nothing holds the suit between ${from} and ${to}: ${(near[0][0]*1000).toFixed(1)} mm away`);
  };
  reach(.95,1.02,.012);reach(1.48,1.62,.012);reach(1.25,1.45,.025);
  // the mats: right under the soles
  const top=Math.max(...around.filter(([x,y,z])=>Math.abs(Math.abs(x)-.2)<.10&&y<.01&&z>.12&&z<.20).map(p=>p[1]));assert.ok(top<=0&&top>-.004,`mat at ${top}`);
  // and nothing anywhere stands inside the suit
  for(const p of around)assert.ok(outside(...p)>-.012,`${p.map(v=>v.toFixed(3))}`);
});

test('the suits stay behind the front, and helmets are seen through the openings',()=>{
  const face=new Box3();for(const p of points(plates('suitRack')))face.expandByPoint(p);
  for(const suit of value.suits){
    const box=new Box3().setFromObject(suit,true);
    assert.ok(box.max.z<-.44,'hands and boots inside');assert.ok(box.min.x>suit.position.x-.50&&box.max.x<suit.position.x+.50,'clear of the side walls');
  }
  for(const p of points(plates('suitRack')))for(const x of EVA_BAY.suitX)if(p.z>-.44)assert.ok(!(Math.abs(p.x-x)<.36&&p.y>.38&&p.y<2.27),`the opening is free: ${p.toArray()}`);
  assert.ok(face.max.x<EQUIPMENT_RACK.x-EQUIPMENT_RACK.width/2,'clear of the rifles');assert.ok(face.max.z<-.06,'no further into the lane than the old grating');
  assert.ok(face.min.y>=0&&face.min.z>-1.612,'stands on the deck, in front of the wall');
});

test('a hook reaches its rail through the gap behind the hood',()=>{
  for(const p of points([...plates('suitRack'),...plates('suitBerth')]))for(const x of EVA_BAY.suitX)
    if(Math.abs(p.x-x)<.034&&p.y>2.32&&p.z<-.955&&p.z>-1.125)assert.ok(Math.hypot(p.y-EVA_BAY.railY,p.z+1.04)<.075,`in the hook's way: ${p.toArray()}`);
});
