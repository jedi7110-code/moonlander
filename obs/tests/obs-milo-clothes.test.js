import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,MeshStandardMaterial,Quaternion,Ray,Texture,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloClothes,useMiloClothes,sleeveTurn} from '../src/obs/milo-clothes.js';
import {createMiloToon} from '../src/obs/milo-toon.js';
import {MILO_MOTIONS,character} from './support/arm-motions.js';
import {wearClothes,posedPoints,trianglesOf} from './support/clothes.js';
import {pullOnBoots} from './support/boots.js';

wearClothes();pullOnBoots();
await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
const dressed=wear=>createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),undefined,{wear});
const still={moving:false,climbing:false,facing:1,time:0,action:null};
const PART={shell:0,inside:1,rib:2,pocket:3,flap:4,belt:5,buckle:6,turned:7};
const of=(mesh,...parts)=>{const {part}=mesh.geometry.attributes;return Array.from({length:part.count},(_,i)=>i).filter(i=>parts.includes(part.getX(i)));};
// The points with the middles of the faces' sides between them: a wide leg has too few points of its own to go round it.
const filled=(points,mesh)=>[...points,...trianglesOf(mesh).flatMap(t=>t.map((i,k)=>points[i].clone().lerp(points[t[(k+1)%3]],.5)))];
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
  const trousers=filled(posedPoints(clothes.trousers),clothes.trousers);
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
    assert.ok(low>.105&&low<upper.max.y-.02,`the turn-up ends above the ankle, over the top of the boot, and lies on nothing: ${low}, ${upper.max.y}`);
    // The hem is not quite level: the band is looked at eighth by eighth round the ankle.
    const middle=turned.reduce((a,p)=>a.add(p),new Vector3()).divideScalar(turned.length),sector=p=>Math.floor((Math.atan2(p.x-middle.x,p.z-middle.z)/(Math.PI*2)+1)*8)%8,shell=own(PART.shell);
    for(let k=0;k<8;k++){
      const band=turned.filter(p=>sector(p)===k),ys=band.map(p=>p.y),a=Math.min(...ys),b=Math.max(...ys);
      assert.ok(b-a>.036&&b-a<.080,`a band two fingers high: ${b-a} in the ${k}. eighth`);
      // It stands off the leg by two layers of cloth, all the way round (a fold may press it on).
      const reach=list=>Math.max(...list.filter(p=>sector(p)===k&&Math.abs(p.y-(a+b)/2)<.014).map(p=>Math.hypot(p.x-middle.x,p.z-middle.z))),off=reach(band)-reach(shell);
      assert.ok(off>.0005&&off<.018,`off the leg by ${off} in the ${k}. eighth`);
    }
    // Not a skirt round the ankle: no wider than the leg above it needs.
    const span=Math.max(...turned.map(p=>p.x*side))-Math.min(...turned.map(p=>p.x*side));assert.ok(span<.200,`the hem is ${span} wide`);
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
      const girth=d=>{const s=own.filter(p=>Math.abs(down(p)-d)<.008);assert.ok(s.length>12);const w=k=>Math.max(...s.map(p=>p[k]))-Math.min(...s.map(p=>p[k]));return [w('x'),w('z')];};
      // from just inside the opening to a hand's breadth below it
      const rings=[];for(let d=m-.006;d<m+.07;d+=.006)rings.push(girth(d));
      rings.slice(1).forEach((r,i)=>r.forEach((w,k)=>assert.ok(Math.abs(w-rings[i][k])<.0055,`${name} ${side}: the arm steps by ${((w-rings[i][k])*1000).toFixed(1)} mm, ${i*6} mm under the hem`)));
    }
  }
});

test('the shirts rest on the shoulders, not on a cushion of air',()=>{
  for(const [name,wear,most]of [['tee',undefined,.008],['jacket',{backPrint:null,openShirt:new Texture()},.018]]){
    const root=dressed(wear),{clothes,bodySkin:skin}=root.userData;
    for(const [pose,motion,seconds]of [['standing','idle',.5],['arms forward','console',1]]){
      for(const t of MILO_MOTIONS[motion](root,1/10))if(t>=seconds)break;root.updateMatrixWorld(true);
      const {part,pattern,region}=clothes[name].geometry.attributes,cloth=posedPoints(clothes[name]),flesh=posedPoints(skin),rest=skin.geometry.attributes.position,near=flesh.filter((p,i)=>rest.getY(i)>1.38&&rest.getY(i)<1.62);
      // on top, from beside the collar to the tip of the shoulder
      const off=[];for(let i=0;i<part.count;i++){const x=Math.abs(pattern.getX(i));if(!part.getX(i)&&region.getX(i)<.5&&x>.125&&x<.185&&pattern.getY(i)>1.50)off.push(Math.min(...near.map(p=>p.distanceTo(cloth[i]))));}
      assert.ok(off.length>40,`${name}: ${off.length} points`);off.sort((a,b)=>a-b);const middle=off[off.length>>1],high=off[Math.floor(off.length*.9)];
      assert.ok(middle<most&&high<most+.007,`${name}, ${pose}: ${(middle*1000).toFixed(1)} mm off the shoulder, in places ${(high*1000).toFixed(1)}`);assert.ok(off[0]>.0005&&off[Math.floor(off.length*.05)]>.0025,`${name}, ${pose}: it does not sink in, ${(off[0]*1000).toFixed(1)} mm`);
    }
  }
});

test('with an arm raised high the sleeve goes round it: no skin at the armpit, and no dark hole',()=>{
  const root=character(),{clothes:{tee},bodySkin:skin,arms}=root.userData,{armRegion}=skin.geometry.attributes,{part,region,pattern,normal}=tee.geometry.attributes,rest=skin.geometry.attributes.position,at=new Vector3(),e=new Vector3(),n=new Vector3();
  const tris=trianglesOf(tee),flesh=[...skin.userData.wholeBody.array],near=Array.from({length:rest.count},(_,i)=>i).filter(i=>rest.getY(i)>1.1&&rest.getY(i)<1.6&&Math.abs(rest.getX(i))<.42);
  const facing=(points,index)=>{const out=points.map(()=>new Vector3());for(let i=0;i<index.length;i+=3){const [a,b,c]=[index[i],index[i+1],index[i+2]];n.subVectors(points[b],points[a]).cross(e.subVectors(points[c],points[a]));out[a].add(n);out[b].add(n);out[c].add(n);}return out.map(v=>v.normalize());};
  const sleeve=trianglesOf(tee,i=>!part.getX(i)&&pattern.getY(i)>1.24&&Math.abs(pattern.getX(i))>.13),drawn=[...new Set(trianglesOf(skin).flat())].filter(i=>armRegion.getX(i)>.3&&rest.getY(i)>1.33&&rest.getY(i)<1.6);
  // washing, his right arm and his left, thrown back or straight up; [seconds, side, straight up]
  const moments=[[14,-1],[15.2,-1],[17.4,-1,true],[25.1,1,true],[27.4,1],[28.2,1],[29.3,1]]; // (the last two: his left arm behind his head, turned past half a turn)
  for(const t of MILO_MOTIONS.grooming(root,1/10)){
    if(!moments.length)break;if(t<moments[0][0]-1e-6)continue;const [seconds,side,upright]=moments.shift();root.updateMatrixWorld(true);
    const cloth=posedPoints(tee),body=posedPoints(skin),out=facing(body,flesh),face=facing(cloth,tris.flat()),arm=arms.find(a=>a.side===side).arm.getWorldPosition(new Vector3());let sunk=0,dark=0,count=0;
    for(let i=0;i<part.count;i++){
      if(part.getX(i)||pattern.getX(i)*side<.15||region.getX(i)<.5)continue;count++;
      let best=9,k=0;for(const j of near){const d=body[j].distanceToSquared(cloth[i]);if(d<best){best=d;k=j;}}
      if(e.subVectors(body[k],cloth[i]).dot(out[k])>.004)sunk++;
      // where the light meets it must be where it faces
      at.fromBufferAttribute(tee.geometry.attributes.position,i);n.fromBufferAttribute(normal,i);const {position:P,normal:N}=tee.geometry.morphAttributes;
      tee.morphTargetInfluences.forEach((w,m)=>{if(w){at.addScaledVector(e.fromBufferAttribute(P[m],i),w);if(N)n.addScaledVector(e.fromBufferAttribute(N[m],i),w);}});
      const p=tee.applyBoneTransform(i,at.clone()).applyMatrix4(tee.matrixWorld),q=tee.applyBoneTransform(i,at.addScaledVector(n.normalize(),.001)).applyMatrix4(tee.matrixWorld);if(q.sub(p).normalize().dot(face[i])<.2)dark++;
    }
    // no skin outside the cloth: just under it, on the way into the flesh, there must be none (past the hem the arm is bare)
    const sheets=sleeve.map(t=>t.map(i=>cloth[i])),under=new Ray();let through=0;
    for(const i of drawn){under.origin.copy(body[i]);under.direction.copy(out[i]).negate();if(sheets.some(([a,b,c])=>{const hit=under.intersectTriangle(a,b,c,false,at);return hit&&hit.distanceTo(body[i])<.02&&n.subVectors(b,a).cross(e.subVectors(c,a)).dot(out[i])>0;}))through++;}
    assert.ok(drawn.length>150&&through<=6,`${through} points of the arm show through the sleeve at ${seconds} s`);
    assert.ok(count>400);assert.ok(dark<count*.05,`${dark} of ${count} points of the sleeve take the light from the wrong side at ${seconds} s`);
    // (thrown back, the top of the shoulder sinks in too, where nobody can see it)
    if(upright)assert.ok(sunk<50,`${sunk} points of the sleeve lie in the arm at ${seconds} s`);
  }
  assert.equal(moments.length,0);
});

test('an arm that turns about its own length does not wring the sleeve, and the shoulder is not crushed',()=>{
  // at rest he holds the arm out; then only the arm turns, as when he washes his hair
  const root=dressed(),{clothes:{tee},arms,bodySkin:skin}=root.userData,{part,pattern,region,rim}=tee.geometry.attributes,twist=new Quaternion(),up=new Vector3(0,1,0);
  assert.equal(tee.skeleton,skin.skeleton);
  const held=turn=>{animateMilo(root,still);for(const {arm,side}of arms){arm.rotation.set(-.1,0,side*1.9);arm.quaternion.multiply(twist.setFromAxisAngle(up,turn));}root.updateMatrixWorld(true);return posedPoints(tee);};
  const plain=held(0),mean=(points,own)=>own.reduce((s,i)=>s.add(points[i]),new Vector3()).divideScalar(own.length);
  const sleeve=Array.from({length:part.count},(_,i)=>i).filter(i=>!part.getX(i)&&region.getX(i)>.75),girth=points=>[-1,1].map(side=>{const own=sleeve.filter(i=>pattern.getX(i)*side>0&&rim.getX(i)<.012),c=mean(points,own);return own.reduce((s,i)=>s+points[i].distanceTo(c),0)/own.length;}),wide=girth(plain);
  for(const turn of [-3,-1.5,1.5,3])girth(held(turn)).forEach((g,k)=>assert.ok(Math.abs(g/wide[k]-1)<.12,`turned by ${turn}, the cuff is ${(g/wide[k]).toFixed(2)} of its width`));
  // How sharply the cloth is folded over shoulder and sleeve: the share of its threads that are bent by more than a right angle.
  const key=i=>[0,1,2].map(k=>Math.round(pattern.array[i*3+k]*16000)).join(),first=new Map(),id=Array.from({length:part.count},(_,i)=>{const k=key(i)+part.getX(i);if(!first.has(k))first.set(k,i);return first.get(k);});
  const faces=trianglesOf(tee,i=>!part.getX(i)).map(t=>t.map(i=>id[i])),threads=new Map();
  faces.forEach((t,f)=>t.forEach((a,k)=>{const b=t[(k+1)%3],s=a<b?a+'_'+b:b+'_'+a;if(!threads.has(s))threads.set(s,[]);threads.get(s).push(f);}));
  const pairs=[...threads].filter(([s,f])=>{const i=+s.split('_')[0];return f.length===2&&pattern.getY(i)>1.22&&Math.abs(pattern.getX(i))>.09;}).map(([,f])=>f);
  for(const [motion,seconds]of [['grooming',[14,17.4]],['ladder, up from deck 0',[2.7]],['music',[2]]]){
    const man=character(),shirt=man.userData.clothes.tee,left=[...seconds];
    for(const t of MILO_MOTIONS[motion](man,1/10)){
      if(!left.length)break;if(t<left[0]-1e-6)continue;left.shift();man.updateMatrixWorld(true);const p=posedPoints(shirt),n=faces.map(([a,b,c])=>new Vector3().subVectors(p[b],p[a]).cross(new Vector3().subVectors(p[c],p[a])).normalize());
      const sharp=pairs.filter(([a,b])=>n[a].dot(n[b])<0).length/pairs.length;assert.ok(sharp<.009,`${motion} at ${t.toFixed(1)} s: ${(sharp*100).toFixed(2)} % of the threads are folded over`);
    }
    assert.equal(left.length,0);
  }
});

test('a sleeve turns with a raised arm that is turned past half a turn, and never jumps',()=>{
  const d=x=>x*Math.PI/180,raised=d(120),hanging=d(40),little=a=>.4*Math.sin(d(a));
  // hanging at any turn, and raised up to 174 degrees, the sleeve takes a little of the arm's turn and no more
  for(const a of [-80,0,90,170,200,260])assert.ok(Math.abs(sleeveTurn(d(a),hanging)-little(a))<1e-9,`hanging, turned by ${a}`);
  for(const a of [-80,0,90,170,174])assert.ok(Math.abs(sleeveTurn(d(a),raised)-little(a))<1e-9,`raised, turned by ${a}`);
  // beyond that it goes with the arm (his left arm behind his head goes on to 213 degrees: the hem stood in the arm and off it)
  const went=(sleeveTurn(d(213),raised)-sleeveTurn(d(180),raised))/d(1);assert.ok(went>30&&went<33.1,`from 180 to 213 degrees the sleeve turns by ${went.toFixed(1)}`);
  // and nowhere in a step: not as the arm turns, the wrap of the angle included, nor as it is raised
  let worst=0;for(const lift of [hanging,d(85),d(95),raised])for(let a=-360;a<360;a+=.05)worst=Math.max(worst,Math.abs(sleeveTurn(d(a+.05),lift)-sleeveTurn(d(a),lift)));
  for(let l=40;l<130;l+=.05)worst=Math.max(worst,Math.abs(sleeveTurn(d(213),d(l+.05))-sleeveTurn(d(213),d(l))));
  assert.ok(worst<d(.2),`the sleeve jumps by ${(worst/d(1)).toFixed(2)} degrees for a twentieth of a degree of the arm`);
});

test('no flesh is taken away to make room for a sleeve: the arm in it is the arm of the bare body',async()=>{
  const {positions}=JSON.parse(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url),'utf8'));
  for(const wear of [undefined,{backPrint:null,openShirt:new Texture()}]){
    const {position}=dressed(wear).userData.bodySkin.geometry.attributes;let most=0;
    for(let i=0;i<position.count;i++)if(position.getY(i)>1.2)most=Math.max(most,Math.hypot(position.getX(i)-positions[i*3],position.getY(i)-positions[i*3+1],position.getZ(i)-positions[i*3+2]));
    assert.ok(most<1e-4,`the skin was moved by ${(most*1000).toFixed(1)} mm`);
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
