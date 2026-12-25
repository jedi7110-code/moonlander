import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseEVAGear} from '../src/obs/eva-gear.js';
import {parseCrewHead} from '../src/obs/crew-head.js';

const file=name=>readFileSync(new URL('../public/assets/obs/'+name,import.meta.url)),whole=name=>{const f=file(name);return f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength);};
const madeFrom=JSON.parse(readFileSync(new URL('../studies/light-copies/made-from.json',import.meta.url)));
const sets={eva:['eva/','gear',['colour','red','normal','orm']],boots:['crew/','boots',['brown','black','normal','orm']],
  droid:['droid/','droid',['colour','normal','orm']],milo:['crew/','milo',['colour','normal','orm']],curtis:['crew/','curtis',['colour','normal','orm']]};
const shaped=['eva','boots'];
// Width and height of a lossy WebP picture.
const sizeOf=name=>{const f=file(name);assert.equal(f.toString('latin1',12,16),'VP8 ',name);return [f.readUInt16LE(26)&0x3fff,f.readUInt16LE(28)&0x3fff];};

test('the light copies were made from the originals as they are now',()=>{
  assert.deepEqual(Object.keys(madeFrom).sort(),Object.keys(sets).sort());
  for(const [set,[folder,stem,kinds]]of Object.entries(sets)){
    const from=madeFrom[set];
    assert.deepEqual(Object.keys(from),[...shaped.includes(set)?[stem+'.bin']:[],...kinds.map(kind=>`${stem}-${kind}.webp`)]);
    for(const [name,mark]of Object.entries(from))assert.equal(createHash('sha256').update(file(folder+name)).digest('hex').slice(0,16),mark,`${name} has changed: run studies/light-copies/build.py`);
  }
});

test('they have the same parts in the same places, with far fewer triangles',()=>{
  const full=parseEVAGear(whole('eva/gear.bin')),light=parseEVAGear(whole('eva/gear-light.bin'));
  const reach=({position})=>[0,1,2].flatMap(k=>{let lo=Infinity,hi=-Infinity;for(let i=k;i<position.length;i+=3){lo=Math.min(lo,position[i]);hi=Math.max(hi,position[i]);}return [lo/full.unit,hi/full.unit];});
  assert.deepEqual(Object.keys(light.parts),Object.keys(full.parts));assert.equal(light.unit,full.unit);
  for(const [name,part]of Object.entries(light.parts)){
    assert.ok(part.triangles<=full.parts[name].triangles);assert.equal(Math.max(...[part.index].flatMap(a=>[a.reduce((m,v)=>Math.max(m,v),0)])),part.vertices-1);
    const a=reach(part),b=reach(full.parts[name]);a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<.004,`${name}: ${v}, ${b[i]}`));
  }
  assert.ok(light.parts.suit.triangles<50000,`${light.parts.suit.triangles} in a suit`);assert.ok(light.parts.rifle.triangles<10000);
  const boot=name=>parseCrewHead(whole(`crew/${name}.bin`)).meshes.boot.index.length/3;assert.ok(boot('boots-light')<boot('boots')*.55);
});

test('their pictures take a quarter of the memory, and all of it loads in under 3.2 MB',()=>{
  let bytes=0;
  for(const [set,[folder,stem,kinds]]of Object.entries(sets)){
    if(shaped.includes(set))bytes+=file(`${folder}${stem}-light.bin`).byteLength;
    for(const kind of kinds){assert.deepEqual(sizeOf(`${folder}${stem}-light-${kind}.webp`),[1024,1024]);bytes+=file(`${folder}${stem}-light-${kind}.webp`).byteLength;}
  }
  assert.ok(bytes<3.2e6,`${bytes}`);
});
