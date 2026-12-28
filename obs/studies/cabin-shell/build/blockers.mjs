// Everything that stands in the rooms, as triangles in metres: WORK/blockers.f32. The bake of the walls and floors
// (build.py --shade) then knows where a cupboard, a pipe or the sofa keeps the light away. Run again when furniture moves.
//   node studies/cabin-shell/build/blockers.mjs WORK
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {Box3,Group,Vector3} from 'three';
import {unpackCraft} from '../../../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../../../src/obs/cabin-plate.js';
import {buildSurfaceFixture} from '../../../tests/helpers/cabin-surface-fixture.js';

const assets=new URL('../../../public/assets/obs/',import.meta.url);
for(const [name,file]of [['stairs','stairs/tower.bin'],['deck','deck/frame.bin'],['rooms','rooms/rooms.bin'],['ladder','ladder/bay.bin']])useCabinPlate(name,await unpackCraft(await readFile(new URL(file,assets))));
useCabinPlate('shell',{nodes:{}});                         // the rooms without wall lining and deck plates
const ship=buildSurfaceFixture({stairTower:true,floorBuilder:()=>new Group()}),size=new Vector3(),point=new Vector3(),out=[];
let parts=0;
for(const root of [ship.staticMesh,ship.animated]){
  root.updateMatrixWorld(true);
  root.traverse(mesh=>{
    // (the boxes that catch clicks are invisible: they shade nothing)
    const {material}=mesh;if(!mesh.isMesh||material.transparent||material.visible===false||material.colorWrite===false||material.opacity<1)return;
    for(let o=mesh;o;o=o.parent)if(!o.visible)return;
    const box=new Box3().setFromObject(mesh);if(box.isEmpty()||box.max.x<-13.4||box.min.x>13.4||box.min.z>2.7||box.max.z<-1.75||box.getSize(size).length()<.12)return;
    const {position}=mesh.geometry.attributes,index=mesh.geometry.index,count=index?.count??position.count;parts++;
    for(let i=0;i<count;i++){point.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);out.push(point.x,point.y,point.z);}
  });
}
await writeFile(join(process.argv[2],'blockers.f32'),new Float32Array(out));
console.log(parts,'parts',out.length/9,'triangles');
