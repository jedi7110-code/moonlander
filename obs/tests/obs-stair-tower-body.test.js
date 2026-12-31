import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {createStairTowerBody,useStairTowerBody,stairTowerBodyReady} from '../src/obs/stair-tower-body.js';
import {createStairTowerSigns} from '../src/obs/stair-tower-signs.js';
import {createStairTowerGroup,createRightStairTowerGroup,STAIR_TOWER} from '../src/obs/stair-tower.js';
import {STAIRS,STAIR_RAIL,STAIR_FLIGHTS} from '../src/obs/stair-route.js';
import {stairTrip,rightStairTrip} from '../src/obs/stair-trip.js';
import {batchStatic} from '../src/obs/materials.js';

const DECK=3.392,file=await readFile(new URL('../public/assets/obs/stairs/tower.bin',import.meta.url));
const kept={},plain=new Proxy({},{get:(_,key)=>typeof key==='string'?kept[key]??=new MeshStandardMaterial({name:key}):undefined});
useStairTowerBody(await unpackCraft(file));

// Every triangle of a tower, in the place where it stands on the left side.
function triangles(side){
  const out=[];
  for(const mesh of createStairTowerBody(side).children){
    const {position}=mesh.geometry.attributes,index=mesh.geometry.index,name=mesh.name.replace('Cabin plate / ','');
    for(let i=0;i<index.count;i+=3){
      const p=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,index.getX(i+k)));
      out.push({name,p,min:p[0].clone().min(p[1]).min(p[2]),max:p[0].clone().max(p[1]).max(p[2])});
    }
  }
  return out;
}
const towers={left:triangles('left'),right:triangles('right')};
const grid=list=>{
  const cells=new Map(),size=.25,key=(x,y,z)=>`${x},${y},${z}`,span=(a,b)=>{const out=[];for(let i=Math.floor(a/size);i<=Math.floor(b/size);i++)out.push(i);return out;};
  for(const t of list)for(const x of span(t.min.x,t.max.x))for(const y of span(t.min.y,t.max.y))for(const z of span(t.min.z,t.max.z)){const k=key(x,y,z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(t);}
  return (min,max)=>{const found=new Set();for(const x of span(min.x,max.x))for(const y of span(min.y,max.y))for(const z of span(min.z,max.z))for(const t of cells.get(key(x,y,z))??[])found.add(t);return found;};
};
// A triangle clipped by a box: what is left of it is inside.
function reaches(t,min,max){
  let shape=t.p;
  for(const axis of ['x','y','z'])for(const [side,limit]of [[1,min[axis]],[-1,max[axis]]]){
    const next=[];
    for(let i=0;i<shape.length;i++){
      const a=shape[i],b=shape[(i+1)%shape.length],da=(a[axis]-limit)*side,db=(b[axis]-limit)*side;
      if(da>=0)next.push(a);if(da*db<0)next.push(a.clone().lerp(b,da/(da-db)));
    }
    shape=next;if(!shape.length)return null;
  }
  return shape;
}

test('the baked towers load, one material, and stay light enough',()=>{
  assert.ok(stairTowerBodyReady());assert.ok(file.length<2.2e6,`${file.length} bytes to download`);
  assert.ok(towers.left.length<190000&&towers.right.length<115000,`${towers.left.length} and ${towers.right.length} triangles`);
  const materials=new Set();for(const side of ['left','right'])for(const mesh of createStairTowerBody(side).children)materials.add(mesh.material);
  assert.equal(materials.size,1);
});

test('Lucy\'s blanket lies in her carton and comes out by the door alone',()=>{
  // The carton in its own directions (dress.py: carton): turned by 14 degrees, its door towards the viewer.
  const c=Math.cos(14*Math.PI/180),s=Math.sin(14*Math.PI/180),own=p=>{const x=p.x+16.62,z=p.z-1.72;return new Vector3(x*c-z*s,p.y,x*s+z*c);};
  const near=[...grid(towers.left)(new Vector3(-17.1,0,1.2),new Vector3(-16.1,.6,2.2))].map(t=>({...t,p:t.p.map(own)}));
  const inside=(min,max)=>near.filter(t=>reaches(t,new Vector3(...min),new Vector3(...max))).length;
  assert.ok(inside([-.11,.001,.215],[.11,.10,.29])>20,'a corner of it hangs out of the door');
  for(const way of [-1,1])assert.equal(inside(way<0?[-.245,.01,.2125]:[.125,.01,.2125],way<0?[-.125,.30,.265]:[.245,.30,.265]),0,`nothing sticks through the front beside the door, side ${way}`);
  for(const way of [-1,1])assert.equal(inside(way<0?[-.30,.01,-.19]:[.2525,.01,-.19],way<0?[-.2525,.30,.19]:[.30,.30,.19]),0,`nothing sticks through side ${way}`);
  assert.equal(inside([-.10,.385,-.15],[.08,.50,.15]),0,'and its floor lies flat: nothing stands up out of the open top');
});

test('treads, landings and decks lie where the walkers put their feet',()=>{
  const near=grid(towers.left),height=(x,z,y)=>{
    // highest surface within a hand's breadth of the expected one
    let best=-Infinity;const min=new Vector3(x-.02,y-.10,z-.02),max=new Vector3(x+.02,y+.10,z+.02);
    for(const t of near(min,max)){
      if(!reaches(t,min,max))continue;
      const n=t.p[1].clone().sub(t.p[0]).cross(t.p[2].clone().sub(t.p[0]));if(n.y<=.3*n.length())continue;
      best=Math.max(best,Math.min(y+.10,t.p[0].y-((x-t.p[0].x)*n.x+(z-t.p[0].z)*n.z)/n.y));
    }
    return best;
  };
  for(const flight of STAIR_FLIGHTS)for(let i=1;i<=9;i++)for(const across of [-.5,-.32,0,.32,.5]){
    const x=flight.a[0]+flight.sign*(i-.5)*STAIRS.tread,y=flight.a[1]+i*STAIRS.rise,found=height(x,flight.a[2]+across,y);
    assert.ok(Math.abs(found-y)<.008,`tread ${i} at x=${x.toFixed(2)}, z=${(flight.a[2]+across).toFixed(2)}: ${found.toFixed(3)} instead of ${y.toFixed(3)}`);
  }
  for(const y of [0,DECK,2*DECK]){
    for(const [x,z]of [[-13.1,-.3],[-13.1,1.2],[-12.95,2.2],[-13.2,.1]])assert.ok(Math.abs(height(x,z,y)-y)<.008,`deck at y=${y}, x=${x}, z=${z}: ${height(x,z,y).toFixed(3)}`);
    if(y<2*DECK)for(const [x,z]of [[-16.4,-.4],[-16.9,.7],[-16.3,1.7]])assert.ok(Math.abs(height(x,z,y+DECK/2)-y-DECK/2)<.008,`landing over y=${y}, x=${x}, z=${z}`);
  }
});

test('the hand rails run where hands reach for them',()=>{
  const near=grid(towers.left);
  for(const flight of STAIR_FLIGHTS)for(const side of [-1,1])for(let d=.35;d<STAIRS.tread*9-.3;d+=.2){
    const at=new Vector3(flight.a[0]+flight.sign*d,flight.a[1]+d*STAIRS.rise/STAIRS.tread+STAIR_RAIL.height,flight.a[2]+side*STAIR_RAIL.offset),pad=new Vector3(.02,.045,.045);
    const found=[...near(at.clone().sub(pad),at.clone().add(pad))].filter(t=>reaches(t,at.clone().sub(pad),at.clone().add(pad)));
    assert.ok(found.length>3,`rail missing at ${at.toArray().map(v=>v.toFixed(2))}`);
    for(const t of found)for(const p of t.p)if(Math.abs(p.x-at.x)<.02)assert.ok(Math.hypot(p.y-at.y,p.z-at.z)<STAIR_RAIL.radius+.02||p.y<at.y,`something bulges over the rail at ${p.toArray().map(v=>v.toFixed(2))}`);
  }
});

test('the rail is worn bare where hands slide along it, and only knocked where it stands',()=>{
  const points=createStairTowerBody('left').children.flatMap(({geometry:{attributes:{position,craftSurface,craftTint}}})=>Array.from({length:position.count},(_,i)=>[position.getX(i),position.getY(i),position.getZ(i),craftSurface.getW(i),craftTint.getX(i)-craftTint.getZ(i)])).filter(p=>p[4]>.4);    // yellow paint only
  const mean=list=>list.reduce((sum,v)=>sum+v,0)/list.length,length=STAIRS.tread*9,slope=STAIRS.rise/STAIRS.tread;
  for(const flight of STAIR_FLIGHTS)for(const side of [-1,1]){
    const z=flight.a[2]+side*STAIR_RAIL.offset,near=points.filter(p=>Math.abs(p[2]-z)<.032&&Math.abs(p[1]-flight.a[1]-.9)<2.2).map(([x,y,,wear])=>({d:(x-flight.a[0])*flight.sign,h:y-flight.a[1],wear}));
    for(const d of [.055,length-.055]){
      const foot=near.filter(p=>Math.abs(p.d-d)<.032&&p.h-d*slope>.2&&p.h-d*slope<.8).map(p=>p.wear);
      assert.ok(Math.max(...foot)<.34,`standing part worn ${Math.max(...foot).toFixed(2)} at ${foot.length} points`);
    }
    const palm=near.filter(p=>p.d>.4&&p.d<length-.4&&p.h-p.d*slope>STAIR_RAIL.height+.02&&p.h-p.d*slope<STAIR_RAIL.height+.04).map(p=>p.wear);
    assert.ok(palm.length>8&&mean(palm)>.5,`top of the rail worn ${mean(palm).toFixed(2)} at ${palm.length} points`);
  }
});

test('nobody walks through a belonging, a pipe or a bracket',()=>{
  // A body is an upright cylinder of 33 cm radius round the walker's line, from the knee up;
  // below that the next two treads in front of the shins are the stair itself.
  const RADIUS=.33,min=new Vector3(),max=new Vector3();
  const gap=(shape,x,z)=>Math.min(...shape.map((a,i)=>{
    const b=shape[(i+1)%shape.length],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/Math.max(1e-12,dx*dx+dz*dz)));
    return Math.hypot(a.x+dx*t-x,a.z+dz*t-z);
  }));
  for(const [side,trips]of [['left',[0,1,2].flatMap(from=>[0,1,2].filter(to=>to!==from).flatMap(to=>[.78,2.2].map(fromZ=>stairTrip(from,to,{fromZ}))))],['right',[[2,1],[1,2]].flatMap(([from,to])=>[.78,1.48,2.2].map(z=>rightStairTrip(from,to,{fromZ:z,toZ:z})))]]){
    const near=grid(towers[side]),mirror=side==='right'?-1:1;
    for(const trip of trips)for(let s=0;s<=trip.length;s+=.08){
      const p=trip.frame(s),x=p.x*mirror;
      if(x>-12.9)continue;
      min.set(x-RADIUS,p.y+.37,p.z-RADIUS);max.set(x+RADIUS,p.y+1.95,p.z+RADIUS);
      for(const t of near(min,max)){
        const shape=reaches(t,min,max);
        assert.ok(!shape||gap(shape,x,p.z)>RADIUS,`${side}: ${t.name} in the way at ${s.toFixed(2)} m of ${trip.length.toFixed(1)}, ${t.p[0].toArray().map(v=>v.toFixed(2))}`);
      }
    }
  }
});

test('the entrance stays as wide and as high as the aisle',()=>{
  for(const [side,decks]of [['left',[0,DECK,2*DECK]],['right',[0,DECK]]])for(const y of decks){
    const min=new Vector3(STAIRS.right+.04,y+.05,-1.15),max=new Vector3(STAIR_TOWER.cabinEdgeX,y+2.40,2.45);
    for(const t of towers[side])if(t.max.x>min.x&&t.min.x<max.x&&t.max.y>min.y&&t.min.y<max.y&&t.max.z>min.z&&t.min.z<max.z)
      assert.ok(!reaches(t,min,max),`${side} deck at ${y}: ${t.name} at ${t.p[0].toArray().map(v=>v.toFixed(2))}`);
  }
});

test('the right tower is a mirror, faces outwards after merging, and its writing is not reversed',()=>{
  const right=createRightStairTowerGroup(plain),left=createStairTowerGroup(plain);
  assert.ok(left.getObjectByName('Stair tower body')&&right.getObjectByName('Stair tower body'));
  const merged=batchStatic(right),body=merged.children.find(mesh=>/baked casting and pipe/.test(mesh.material.name));
  assert.ok(body.geometry.attributes.craftTint&&body.geometry.attributes.craftSurface&&body.geometry.attributes.craftNormal);
  const {position,normal}=body.geometry.attributes,index=body.geometry.index,p=[0,1,2].map(()=>new Vector3()),n=new Vector3();let agree=0,count=0;
  for(let i=0;i<index.count;i+=99){
    p.forEach((v,k)=>v.fromBufferAttribute(position,index.getX(i+k)));n.fromBufferAttribute(normal,index.getX(i));
    const face=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));if(face.length()<1e-9)continue;
    count++;if(face.dot(n)>0)agree++;
  }
  assert.ok(agree/count>.985,`${(agree/count*100).toFixed(1)} % of the faces look outwards`);
  // On both sides, across a sign from its left to its right edge the drawing runs from left to right for the viewer.
  for(const [side,mirror]of [['left',1],['right',-1]]){
    const {position,normal,uv}=createStairTowerSigns(side).geometry.attributes;
    for(let i=0;i<position.count;i+=4){
      const a=new Vector3().fromBufferAttribute(position,i),b=new Vector3().fromBufferAttribute(position,i+1),out=new Vector3().fromBufferAttribute(normal,i);
      for(const v of [a,b,out])v.x*=mirror;
      const across=b.sub(a).normalize(),toRight=new Vector3(0,1,0).cross(out),reads=uv.getX(i+1)>uv.getX(i)?1:-1;
      const up=new Vector3().fromBufferAttribute(position,i+3).sub(new Vector3().fromBufferAttribute(position,i));up.x*=mirror;
      // (a tag on an upright pipe is written up the pipe: judge it in its own frame)
      assert.ok(across.dot(up.normalize().cross(out))*reads>.99||across.dot(toRight)*reads>.99,`${side} sign ${i/4} reads backwards`);
    }
  }
});
