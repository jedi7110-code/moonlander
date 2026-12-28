// The shower and the toilet behind the sliding doors, built in studies/washrooms/build.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Group,MeshStandardMaterial,Vector3} from 'three';
import './support/droid.js';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useCabinPlate} from '../src/obs/cabin-plate.js';
import {animateBathroom} from '../src/obs/bathroom.js';
import {createBathroom,FLOOR_Y} from '../src/obs/ship.js';
import {createDroid} from '../src/obs/droid-model.js';
import {createDroidServiceRig} from '../src/obs/droid-service.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import {doubledFaces} from './helpers/doubled-faces.js';

const X={shower:-10.12,toilet:-7.04},FLOOR=FLOOR_Y[1],IDS=['shower','toilet'];
function build(id){
  const material=new MeshStandardMaterial(),m=new Proxy({},{get:()=>material}),fixed=new Group(),animated=new Group();
  const c=new Proxy({measureText:text=>({width:text.length*20})},{get:(o,k)=>o[k]??(()=>{}),set:()=>true});
  globalThis.document={createElement:()=>({getContext:()=>c})};
  try{return {...createBathroom(fixed,animated,m,X[id],FLOOR,id),fixed,animated};}finally{delete globalThis.document;}
}
const plain=Object.fromEntries(IDS.map(id=>[id,build(id)]));
const bin=path=>readFile(new URL('../public/assets/obs/'+path,import.meta.url)),file=await bin('wash/wash.bin'),data=await unpackCraft(file);
useCabinPlate('rooms',await unpackCraft(await bin('rooms/rooms.bin')));useCabinPlate('wash',data);
const rooms=Object.fromEntries(IDS.map(id=>[id,build(id)]));
const names=({fixed,animated})=>{const out=[];for(const root of [fixed,animated])root.traverse(o=>out.push(o.name));return out;};
// every point of a room's own body, from the middle of its floor
function*points(id){for(const {geometry:{attributes:{position}},centre,scale}of data.nodes[id+'Room'])for(let i=0;i<position.count;i++)yield [0,1,2].map(k=>position.getComponent(i,k)*scale+centre[k]);}

test('both rooms and the window ring come from the file, and the plain fittings give way to them',()=>{
  assert.deepEqual(Object.keys(data.nodes).sort(),['showerRoom','toiletRoom','washWindow']);
  assert.ok(file.length<450e3,`${file.length} bytes to download`);
  for(const id of IDS){
    const before=names(plain[id]),now=names(rooms[id]);
    for(const old of [`${id} sill`,`${id} window fastener`]){assert.ok(before.includes(old),`${old}: without the file it is there`);assert.ok(!now.includes(old),`${old} is still there`);}
    for(const kept of ['pressure window glass','space view'])assert.ok(now.some(name=>name.includes(kept)),`${id}: ${kept} is gone`);
    assert.equal(plain[id].room,null);assert.ok(rooms[id].room);
  }
});

test('a shut, empty room is not drawn; it is there as soon as the door moves or somebody is inside',()=>{
  for(const id of IDS){
    const fixture=rooms[id],seen=pose=>{animateBathroom(fixture,pose,1);return fixture.room.visible;};
    assert.equal(seen({opening:0,inside:false}),false);assert.equal(seen({opening:.01,inside:false}),true);
    assert.equal(seen({opening:0,inside:true}),true);assert.equal(seen(null),false);
  }
});

test('no two faces of a piece share one place: nothing flickers',()=>{
  assert.deepEqual(Object.entries(data.nodes).flatMap(([name,pieces])=>doubledFaces(pieces).map(({view,cm2,at})=>`${name}, ${view}: ${cm2} cm2 near ${at.join(' ')}`)),[]);
});

test('one walks in and stands there without touching anything, on a level floor',()=>{
  for(const id of IDS){
    let floor=-Infinity,width=Infinity,above=Infinity;
    for(const [x,y,z]of points(id)){
      if(z>-3.05&&z<-1.6&&Math.abs(x)<.70&&y<.10)floor=Math.max(floor,y);
      if(z>-3.05&&y>.07&&y<2.30)width=Math.min(width,Math.abs(x));
      if(z>-3.05&&Math.abs(x)<.45&&y>1)above=Math.min(above,y);
    }
    assert.ok(Math.abs(floor-.05)<.003,`${id}: the floor is at ${floor}`);
    assert.ok(width>.47,`${id}: ${width} m to either side`);assert.ok(above>2.3,`${id}: ${above} m of headroom`);
  }
});

test('the door slides past the lining',()=>{
  for(const id of IDS){
    const {door}=rooms[id],box=new Box3();let back=Infinity;
    for(let k=1;k<=40;k++){
      animateBathroom(rooms[id],{opening:k/40,inside:false},1);door.updateWorldMatrix(true,true);box.setFromObject(door,true);back=Math.min(back,box.min.z);
      assert.ok(box.min.y>FLOOR+.052,`${id}: its foot is ${box.min.y-FLOOR} above the deck`);
    }
    // whatever stands further out than the leaf ever comes lies flat at the walls, floor or ceiling
    for(const [x,y,z]of points(id))if(z>back)assert.ok(Math.abs(x)>.765||y<.053||y>2.40,`${id}: ${[x,y,z].map(q=>q.toFixed(3))} is in the way of the door (it comes back to ${back.toFixed(3)})`);
  }
});

test('the droid scrubs inside the bowl and wipes the window, and bumps into nothing',()=>{
  const material=new MeshStandardMaterial(),droid=createDroid({detail:'obs'}),rig=createDroidServiceRig({droid,cable:new Group(),root:new Group()},{cargo:[],catFoodPackage:material});
  for(const id of IDS){
    const routine=new DroidRoutine({care:{},brain:{plants:{}},actor:{x:0},cat:null});routine.steps=[];
    const at=[];routine.walk=(x,z)=>at.push([x,z]);routine.act=()=>{};routine.turn=()=>{};routine.travel=()=>{};routine.guard=()=>{};routine.planCleaning(id);
    const [x,z]=at[0],p=new Vector3(),box=new Box3();
    for(let age=0;age<=22;age+=age<2||age>20?.1:.43){
      const busy=age>1.55&&age<20.4;
      rig.update({...routine,time:0,care:{},completed:{},stored:[],washingUntil:0,incineratingUntil:0,washerOpening:0,pose:{mode:'act',x,y:FLOOR+.05,z,yaw:Math.PI,action:'scrub-'+id,age,duration:22,time:age,rest:0,carrying:null,walkDistance:0}});
      rig.root.updateMatrixWorld(true);
      const tool=rig.props[id==='toilet'?'brush':'sponge'];assert.ok(tool.visible);box.setFromObject(tool,true);
      const [lo,hi]=[box.min,box.max].map(q=>[q.x-x,q.y-FLOOR,q.z]);
      if(id==='toilet'){
        if(busy)assert.ok(lo[1]>.29&&lo[1]<.42,`the brush ends ${lo[1]} above the deck, the water stands at .29, the rim at .45`);
        const head=tool.children.at(-1);box.setFromObject(head,true);
        const inside=box.min.x-x>-.125&&box.max.x-x<.125&&box.min.z>-3.47&&box.max.z<-3.17;
        assert.ok(inside||!busy&&(box.min.y>FLOOR+.476||box.min.z>-3.10),`${age.toFixed(2)} s: the brush is in the rim: ${box.min.toArray()} ${box.max.toArray()}`);
      }else{
        assert.ok(lo[2]>-3.849);if(!busy)continue;
        assert.ok(Math.abs(lo[2]+3.848)<.012,`the sponge is at ${lo[2]}, the pane at -3.848`);
        assert.ok(lo[1]>1.12&&hi[1]<2.1&&lo[0]>-.45&&hi[0]<.45,'within the window');
      }
      rig.actorRoot.traverse(mesh=>{
        if(!mesh.isMesh||!mesh.visible)return;const {position}=mesh.geometry.attributes;
        for(let i=0;i<position.count;i+=3){
          p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);const u=p.x-x,y=p.y-FLOOR;
          if(id==='toilet')assert.ok(!(y>.06&&y<.476&&Math.abs(u)<.186&&p.z<-3.10),`${mesh.name} is in the bowl at ${u} ${y} ${p.z}`);
          else assert.ok(!(u>.515&&y>1.17&&y<1.34&&p.z<-2.885),`${mesh.name} is in the shelf at ${u} ${y} ${p.z}`);
        }
      });
    }
  }
});
