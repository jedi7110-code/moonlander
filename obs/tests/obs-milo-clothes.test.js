import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,MeshStandardMaterial,Texture,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloClothes,useMiloClothes} from '../src/obs/milo-clothes.js';
import {createMiloToon} from '../src/obs/milo-toon.js';
import {MILO_MOTIONS} from './support/arm-motions.js';
import {wearClothes,posedPoints,trianglesOf} from './support/clothes.js';
import {pullOnBoots} from './support/boots.js';

wearClothes();pullOnBoots();
await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
const dressed=wear=>createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),undefined,{wear});
const still={moving:false,climbing:false,facing:1,time:0,action:null};
const PART={shell:0,inside:1,rib:2,pocket:3,flap:4,belt:5,buckle:6,turned:7};
const of=(mesh,...parts)=>{const {part}=mesh.geometry.attributes;return Array.from({length:part.count},(_,i)=>i).filter(i=>parts.includes(part.getX(i)));};
// The farthest point of a ring round an axis, by direction.
function outline(points,y,{x=0,z=0,sectors=16,thick=.012}={}){
  const far=Array(sectors).fill(0);
  for(const p of points){
    if(Math.abs(p.y-y)>thick)continue;
    const dx=p.x-x,dz=p.z-z,k=Math.floor((Math.atan2(dx,dz)/(Math.PI*2)+1)*sectors)%sectors;far[k]=Math.max(far[k],Math.hypot(dx,dz));
  }
  return far;
}

test('the clothes are shells of their own, standing off a plain body all the way round',()=>{
  const root=dressed(),{clothes,bodySkin:skin}=root.userData;animateMilo(root,still);root.updateMatrixWorld(true);
  assert.deepEqual(Object.keys(clothes).sort(),['tee','trousers']);
  for(const mesh of Object.values(clothes)){assert.notEqual(mesh,skin);assert.equal(mesh.skeleton,skin.skeleton,'they move with the same joints');}
  const body=posedPoints(skin),{armRegion}=skin.geometry.attributes,trunk=body.filter((p,i)=>armRegion.getX(i)<.1),shirt=posedPoints(clothes.tee),region=clothes.tee.geometry.attributes.region,cloth=shirt.filter((p,i)=>region.getX(i)<.1);
  for(const y of [1.12,1.18,1.24]){
    const inner=outline(trunk,y),outer=outline(cloth,y),ease=outer.map((r,i)=>r-inner[i]);
    assert.ok(Math.min(...ease)>-.002,`the T-shirt lies outside the body at ${y}: ${Math.min(...ease)}`);
    assert.ok(ease.reduce((a,b)=>a+b)/ease.length>.006,'and hangs loose on it');
  }
  const trousers=posedPoints(clothes.trousers);
  for(const side of [-1,1])for(const y of [.30,.45,.60]){
    const at={x:side*.092,z:0},inner=outline(body.filter((p,i)=>armRegion.getX(i)<.1&&p.x*side>0),y,at),outer=outline(trousers.filter(p=>p.x*side>0),y,at),ease=outer.map((r,i)=>r-inner[i]);
    assert.ok(Math.min(...ease)>0,`the trousers lie outside the leg at ${y}`);assert.ok(Math.max(...ease)>.02,'straight legs, not tights');
  }
});

test('hems and collar have thickness, and the trousers are turned up twice over the boots',()=>{
  const root=dressed(),{clothes}=root.userData;animateMilo(root,still);root.updateMatrixWorld(true);
  for(const mesh of Object.values(clothes))assert.ok(of(mesh,PART.inside).length>200,'the hems are turned in');
  assert.ok(of(clothes.tee,PART.rib).length>120,'the collar is a ribbed band of its own');
  const trousers=posedPoints(clothes.trousers);
  for(const {boot,side}of root.userData.legs){
    const own=(...parts)=>of(clothes.trousers,...parts).map(i=>trousers[i]).filter(p=>p.x*side>0),turned=own(PART.turned),low=Math.min(...turned.map(p=>p.y)),high=Math.max(...turned.map(p=>p.y));
    const upper=new Box3().setFromObject(boot.getObjectByName('Laced work boot')),at={x:side*.1,z:-.018};
    assert.ok(low>.09&&low<upper.max.y-.02,`the turn-up covers the top of the boot and shows the rest of it: ${low}, ${upper.max.y}`);
    assert.ok(high-low>.040&&high-low<.060,`a band two fingers high: ${high-low}`);
    // It stands off the leg by two layers of cloth, all the way round.
    const y=(low+high)/2,leg=outline(own(PART.shell),y,at),band=outline(turned,y,at),off=band.map((r,i)=>r-leg[i]);
    assert.ok(Math.min(...off)>.002&&Math.max(...off)<.013,`off the leg by ${Math.min(...off)}..${Math.max(...off)}`);
    // Not a skirt round the ankle: no wider than the leg above it needs.
    const span=Math.max(...turned.map(p=>p.x*side))-Math.min(...turned.map(p=>p.x*side));assert.ok(span<.165,`the hem is ${span} wide`);
  }
});

test('the sleeves end in an even hem, clear of an arm that has no step under it',()=>{
  for(const [name,wear]of [['tee',undefined],['jacket',{backPrint:null,openShirt:new Texture()}]]){
    const root=dressed(wear),{clothes,bodySkin:skin,arms}=root.userData;animateMilo(root,still);root.updateMatrixWorld(true);
    const mesh=clothes[name],{rim,part,region}=mesh.geometry.attributes,cloth=posedPoints(mesh),{armRegion}=skin.geometry.attributes,flesh=posedPoints(skin);
    for(const {side,arm,elbow}of arms){
      // along the arm, from the shoulder down, and across it
      const top=arm.getWorldPosition(new Vector3()),way=elbow.getWorldPosition(new Vector3()).sub(top).normalize(),down=p=>p.clone().sub(top).dot(way);
      const hem=[];for(let i=0;i<part.count;i++)if(!part.getX(i)&&rim.getX(i)===0&&region.getX(i)>.75&&cloth[i].x*side>0)hem.push(cloth[i]);
      const mid=hem.reduce((s,p)=>s.add(p),new Vector3()).divideScalar(hem.length),at=hem.map(p=>({d:down(p),x:p.x-mid.x,z:p.z-mid.z}));
      // (the hem may lie aslant, but in one plane: least squares over x and z)
      const sum=f=>at.reduce((s,p)=>s+f(p),0),n=at.length,xx=sum(p=>p.x*p.x),zz=sum(p=>p.z*p.z),xz=sum(p=>p.x*p.z),dx=sum(p=>p.d*p.x),dz=sum(p=>p.d*p.z),det=xx*zz-xz*xz,m=sum(p=>p.d)/n,a=(dx*zz-dz*xz)/det,b=(dz*xx-dx*xz)/det;
      const off=Math.max(...at.map(p=>Math.abs(p.d-m-a*p.x-b*p.z)));assert.ok(off<.008,`${name} ${side}: the hem strays ${(off*1000).toFixed(1)} mm`);
      const own=flesh.filter((p,i)=>armRegion.getX(i)>.5&&p.x*side>0);
      const girth=d=>{const s=own.filter(p=>Math.abs(down(p)-d)<.006);assert.ok(s.length>12);const w=k=>Math.max(...s.map(p=>p[k]))-Math.min(...s.map(p=>p[k]));return [w('x'),w('z')];};
      // from just inside the opening to a hand's breadth below it
      const rings=[];for(let d=m-.006;d<m+.07;d+=.006)rings.push(girth(d));
      rings.slice(1).forEach((r,i)=>r.forEach((w,k)=>assert.ok(Math.abs(w-rings[i][k])<.0055,`${name} ${side}: the arm steps by ${((w-rings[i][k])*1000).toFixed(1)} mm, ${i*6} mm under the hem`)));
    }
  }
});

test('the upper arm keeps its thickness inside the sleeve: the biceps is no ball under a thin neck',async()=>{
  const body=JSON.parse(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url),'utf8')),{positions:p,armRegions:r}=body;
  for(const side of [-1,1]){
    const inner=y=>{let least=9;for(let i=0;i<r.length;i++)if(r[i]>.5&&p[i*3]*side>0&&Math.abs(p[i*3+1]-y)<.009)least=Math.min(least,p[i*3]*side);return least;};
    const stands=inner(1.33)-inner(1.28);assert.ok(stands<.010,`it stands out by ${(stands*1000).toFixed(1)} mm on the inside`);
  }
});

test('belt, loops and pockets lie on the cloth',()=>{
  const root=dressed(),{trousers}=root.userData.clothes;animateMilo(root,still);root.updateMatrixWorld(true);
  const p=posedPoints(trousers),shell=of(trousers,PART.shell).map(i=>p[i]);
  for(const [name,least,most]of [['belt',.002,.012],['buckle',.004,.018],['pocket',.002,.022],['flap',.003,.026]]){
    const own=of(trousers,PART[name]);assert.ok(own.length>15,name);
    const off=own.map(i=>Math.min(...shell.map(q=>q.distanceTo(p[i]))));
    assert.ok(Math.max(...off)>least&&Math.max(...off)<most+.012,`${name} stands ${Math.max(...off)} off the cloth`);
  }
});

test('what lies hidden under a layer is not drawn, the skin in the openings is',()=>{
  const drawn=mesh=>new Set(trianglesOf(mesh).flat());
  const root=dressed(),{bodySkin:skin,clothes}=root.userData,{position,armRegion}=skin.geometry.attributes,seen=drawn(skin);
  let arms=0;
  for(const i of seen)if(armRegion.getX(i)<.1)assert.ok(position.getY(i)<.30||position.getY(i)>1.44,`trunk skin at ${position.getY(i)}`);else arms++;
  for(let i=0;i<position.count;i++)if(armRegion.getX(i)>.95&&position.getY(i)<1.32)assert.ok(seen.has(i),'the arm goes on inside the sleeve');
  assert.ok(arms>3000);
  const curtis=dressed({backPrint:null,openShirt:new Texture()}).userData.clothes;
  assert.deepEqual(Object.keys(curtis).sort(),['jacket','tee','trousers']);
  assert.ok(drawn(curtis.tee).size<drawn(clothes.tee).size*.5,'under the open shirt only the front of the T-shirt is drawn');
  const {pattern,region}=curtis.tee.geometry.attributes;for(const i of drawn(curtis.tee))if(region.getX(i)>.9)assert.ok(pattern.getY(i)<1.25,'no second sleeve');
});

test('the folds come and go with the joints, without a jump and without tearing the cloth',()=>{
  const curtis=dressed({backPrint:null,openShirt:new Texture()}),{clothes}=curtis.userData;
  const bend=mesh=>mesh.morphTargetInfluences.map(v=>+v.toFixed(3));
  animateMilo(curtis,still);curtis.updateMatrixWorld(true);
  for(const mesh of Object.values(clothes))assert.ok(Math.max(...bend(mesh))<.12,`standing, the cloth hangs: ${mesh.name} ${bend(mesh)}`);
  const edges=Object.values(clothes).map(mesh=>{
    const rest=posedPoints(mesh),pairs=[];for(const [a,b]of trianglesOf(mesh)){const length=rest[a].distanceTo(rest[b]);if(length>.006)pairs.push([a,b,length]);}
    return{mesh,pairs:pairs.filter((_,i)=>i%5===0)};
  });
  let sat=0;
  for(const [motion,seconds]of [['walk',1.2],['ladder, up from deck 0',4],['tablet',4],['extinguisher, swinging',1.2],['gym',6]]){
    let before=null,frame=0;
    for(const t of MILO_MOTIONS[motion](curtis,1/60)){
      if(t>seconds)break;
      curtis.updateMatrixWorld(true);const now=Object.values(clothes).flatMap(mesh=>[...mesh.morphTargetInfluences]);
      assert.ok(now.every(v=>v>=0&&v<=1.15));
      // (the gym and the ladder begin with a change of station: no frame before it to compare)
      if(before&&frame>2)now.forEach((v,i)=>assert.ok(Math.abs(v-before[i])<.32,`${motion} at ${t.toFixed(2)}: fold ${i} jumps from ${before[i]} to ${v}`));
      before=now;sat=Math.max(sat,...clothes.trousers.morphTargetInfluences);
      if(frame++%24)continue;
      for(const {mesh,pairs}of edges){
        const p=posedPoints(mesh);
        const wide=pairs.reduce((n,[a,b,length])=>n+(p[a].distanceTo(p[b])>length*3.2),0);
        assert.ok(p.every(q=>Number.isFinite(q.x+q.y+q.z)));assert.ok(wide/pairs.length<.01,`${motion} at ${t.toFixed(2)}: ${wide} of ${pairs.length} threads of ${mesh.name} are stretched`);
      }
    }
  }
  assert.ok(sat>.8,'the sitting folds are used');
});

test('the prints can be found for uploading ahead, outlined or not',()=>{
  const print=new Texture(),shirt=new Texture(),root=dressed({backPrint:print}),{tee}=root.userData.clothes;
  assert.equal(tee.material.clothPrint,print);const toon=createMiloToon(root);
  assert.equal(tee.material.clothPrint,print);toon.dispose();
  assert.equal(dressed({backPrint:null,openShirt:shirt}).userData.clothes.jacket.material.clothPrint,shirt);
});

test('a clothes file that is missing, cut short or a page instead is named in the error, and can be asked for again',async()=>{
  const file=await readFile(new URL('../public/assets/obs/milo/clothes.bin',import.meta.url)),own=globalThis.fetch;
  const answers=[()=>new Response('no',{status:404}),()=>new Response('<!DOCTYPE html><p>not here'),()=>new Response(file.subarray(0,5e5)),()=>{throw new TypeError('network');}];
  try{
    useMiloClothes(null);
    for(const answer of answers){globalThis.fetch=async()=>answer();await assert.rejects(loadMiloClothes('x'),{assetName:'clothes.bin'});}
    globalThis.fetch=async()=>new Response(file);assert.deepEqual(Object.keys(await loadMiloClothes('x')).sort(),['jacket','tee','trousers']);
  }finally{globalThis.fetch=own;wearClothes();}
});

test('the clothes are sewn from flat pieces: cloth keeps its cut size and prints break at the seams',()=>{
  const {clothes}=dressed().userData;
  // Measured where the bind pose does not itself bend the cloth: the trunk, the thighs. (More stretch only where it is caught, under an arm.)
  for(const [name,low,high,width,pieces,seams]of [['tee',1.12,1.30,.7,[-1,0,1,2],250],['trousers',.45,.85,.6,[-2,-1,0,1,2],500]]){
    const {cut,seam,part,pattern,region,position:p}=clothes[name].geometry.attributes,index=clothes[name].geometry.index.array,ratio=[];
    for(let k=0;k<index.length;k+=3){
      const a=index[k],b=index[k+1];if(part.getX(a)||part.getX(b))continue;
      const flat=Math.hypot(cut.getX(a)-cut.getX(b),cut.getY(a)-cut.getY(b)),worn=Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));
      assert.ok(flat<.06,`${name}: no triangle reaches from one piece to another`);
      const y=pattern.getY(a);if(flat>.008&&y>low&&y<high&&region.getX(a)<.01)ratio.push(worn/flat);
    }
    ratio.sort((x,y)=>x-y);const at=q=>ratio[Math.floor(ratio.length*q)];
    assert.ok(at(.5)>.93&&at(.5)<1.05,`${name} is neither stretched nor shrunk: ${at(.5).toFixed(3)}`);assert.ok(at(.85)<1.15,`${name}: ${at(.85)}`);
    // each piece in a place of its own on the bolt; seams between them
    const places=new Set();let count=0;for(let i=0;i<cut.count;i++)if(!part.getX(i)){places.add(Math.round(cut.getX(i)/width-(name==='trousers'?Math.sign(cut.getX(i))*.2:0)));if(seam.getX(i)<.0005)count++;}
    assert.deepEqual([...places].sort((a,b)=>a-b),pieces,name);assert.ok(count>seams,`${name}: ${count} points on seams`);
  }
});

test('no part of the trousers reaches from one leg to the other',()=>{
  const {clothes}=dressed().userData,{pattern}=clothes.trousers.geometry.attributes,index=clothes.trousers.geometry.index.array;
  for(let k=0;k<index.length;k+=3){
    const three=[index[k],index[k+1],index[k+2]];if(Math.max(...three.map(i=>pattern.getY(i)))>.84)continue;
    const xs=three.map(i=>pattern.getX(i));assert.ok(Math.max(...xs)-Math.min(...xs)<.07,`a strand between the legs at ${pattern.getY(three[0]).toFixed(2)}`);
  }
});
