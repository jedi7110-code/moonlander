// The maker's name on what the Mashimoto works built: on the metal, inside its field, clear of what stands before it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {MAKER,craftMarks} from '../src/obs/exterior-craft-marks.js';
import {cabinShapes,useCabinPlate} from '../src/obs/cabin-plate.js';
import {useFixtures} from '../src/obs/fixtures.js';
import {createCoffeeMachine} from '../src/obs/coffee-machine.js';
import {furniture} from '../src/obs/furniture.js';
import {mashimotoLogo} from '../src/obs/mashimoto-logo.js';

const unpack=async name=>unpackCraft(await readFile(new URL(`../public/assets/obs/${name}`,import.meta.url)));
useFixtures(await unpack('fixtures/fixtures.bin'));useCabinPlate('rooms',await unpack('rooms/rooms.bin'));
const bare=new MeshBasicMaterial({side:DoubleSide});
const solid=list=>list.map(({geometry=null,centre=[0,0,0],scale=1,...rest})=>{const mesh=new Mesh(geometry??rest.shape,bare);mesh.position.fromArray(centre);mesh.scale.setScalar(scale);mesh.updateMatrixWorld();return mesh;});
// How far each corner stands off whatever lies behind it, seen from `away` in front.
function heights(corners,out,meshes,away=.3){return corners.map(p=>{const hit=new Raycaster(p.clone().addScaledVector(out,away),out.clone().negate(),0,away*2).intersectObjects(meshes,false)[0];return hit?hit.distance-away:-Infinity;});}
const corners=(mesh,from=0,count=4)=>Array.from({length:count},(_,i)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,from+i).applyMatrix4(mesh.matrixWorld));
const off=(list,most)=>{for(const h of list)assert.ok(h>0&&h<most,list.map(v=>`${(v*1000).toFixed(1)} mm`).join(', '));};
const wide=list=>Math.max(...list.map(p=>p.x))-Math.min(...list.map(p=>p.x)),tall=list=>Math.max(...list.map(p=>p.y))-Math.min(...list.map(p=>p.y));
const inShape=(list,kind)=>{const logo=mashimotoLogo(kind);assert.ok(Math.abs(wide(list)/tall(list)/(logo.width/logo.height)-1)<.08,'neither stretched nor squeezed');};

test('coffee machine: a plate on the bare end of the drip tray',()=>{
  const machine=createCoffeeMachine();machine.updateMatrixWorld(true);
  const plate=machine.getObjectByName('Coffee / maker print');assert.ok(plate);
  const at=corners(plate);inShape(at,'plate');off(heights(at,new Vector3(0,0,1),solid(cabinShapes('fixtures','coffeeMachine').map(shape=>({shape})))),.004);
  const notice=corners(machine.getObjectByName('Coffee / tray print'));assert.ok(Math.min(...at.map(p=>p.x))>Math.max(...notice.map(p=>p.x))+.01,'beside the notice, not over it');
});

test('drinking water: a plate low on the right, under the filters',()=>{
  const station=furniture('waterStation');station.updateMatrixWorld(true);let words=null;station.traverse(o=>{if(o.isMesh&&o.name.startsWith('Furniture lettering'))words=o;});assert.ok(words);
  const count=words.geometry.attributes.position.count,at=corners(words,count-4);assert.ok(at.every(p=>p.y>.11&&p.y<.19&&p.x>-3.784&&p.x<-3.784+.625));
  inShape(at,'plate');off(heights(at,new Vector3(0,0,1),solid(cabinShapes('rooms','waterStation').map(shape=>({shape})))),.006);
});

test('hull: the yard\'s name under T / 03 on both sides, flat on the plate',async()=>{
  const data=await unpack('exterior/tarairon.bin'),numbers=data.marks.filter(mark=>mark.key==='number');assert.equal(numbers.length,2);
  const hull=solid(['hull','machinery'].flatMap(name=>data.nodes[name]));
  for(const mark of numbers){
    const painted=craftMarks([mark],mark.on,bare);assert.equal(painted.geometry.index.count,12,'one draw, two fields');painted.updateMatrixWorld();
    const number=corners(painted),name=corners(painted,4),out=new Vector3(mark.at[2],mark.at[6],mark.at[10]);
    assert.ok(Math.max(...name.map(p=>p.y))<Math.min(...number.map(p=>p.y))+.30&&Math.max(...name.map(p=>p.y))<-.5,'below the figures');
    assert.ok(Math.abs(name[0].distanceTo(name[1])-MAKER.width)<1e-4);off(heights(name,out,hull,.6),.02);
    // Read from outside the first corner is the left one on either side of the ship.
    assert.ok(name[1].clone().sub(name[0]).cross(name[3].clone().sub(name[0])).dot(out)>0);
  }
  assert.equal(craftMarks([{...numbers[0],key:'wordmark'}],numbers[0].on,bare).geometry.index.count,6,'nothing under any other word');
});
