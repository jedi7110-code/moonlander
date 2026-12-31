import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group,Matrix3,Matrix4,Mesh,MeshStandardMaterial,Quaternion,Raycaster,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {SHOULDER,ELBOW_HEIGHT,FOREARM,BIND_ARM_X} from '../src/obs/figure-size.js';
import {MILO_HEAD_FORWARD} from '../src/obs/head.js';
import {crewHead} from './support/head.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {FOREARM_JOINTS,WRIST_DROP} from '../src/obs/milo-forearm.js';
import {wearClothes} from './support/clothes.js';

wearClothes();

const data=JSON.parse(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url)));
await loadMiloBody(`data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`);
function character(head){
  const materials={};return createMilo(new Proxy(materials,{get:(o,k)=>o[k]??=(new MeshStandardMaterial())}),head);
}
test('tattoos stay attached to the forearm skin and away from clothing and hands',async()=>{
  const root=character(),skin=root.userData.bodySkin;
  const {position,tattooUv,tattooMask,armRegion}=skin.geometry.attributes;
  assert.equal(tattooUv.count,position.count);assert.equal(tattooMask.count,position.count);
  const sides=[0,0],vertices=[];
  for(let i=0;i<position.count;i++){
    const u=tattooUv.getX(i),v=tattooUv.getY(i),mask=tattooMask.getX(i);
    assert.ok(Number.isFinite(u)&&Number.isFinite(v)&&mask>=0&&mask<=1);
    if(mask<=.1||u<0||u>1||v<0||v>1)continue;
    assert.ok(armRegion.getX(i)>.9);
    assert.ok(position.getY(i)>.94&&position.getY(i)<1.17);
    sides[position.getX(i)<0?0:1]++;vertices.push(i);
  }
  assert.ok(sides.every(n=>n>3),'both forearms contain tattoo surface vertices');
  const uvBefore=tattooUv.array.slice(),maskBefore=tattooMask.array.slice();
  for(const time of [0,.3,.7]){
    animateMilo(root,{moving:true,climbing:false,facing:1,time,walkDistance:time,action:null});
    root.updateMatrixWorld(true);skin.skeleton.update();
    for(const i of vertices){
      const p=skin.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i));
      assert.ok(p.toArray().every(Number.isFinite));
    }
  }
  assert.deepEqual(tattooUv.array,uvBefore);assert.deepEqual(tattooMask.array,maskBefore);
  for(const name of ['cosmo-atomic-bold','cat-red']){
    const image=await readFile(new URL(`../public/assets/obs/milo/tattoo-${name}.png`,import.meta.url));
    assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a','original color PNG is packaged');
    assert.equal(image.readUInt32BE(16)*3,image.readUInt32BE(20),'keep the supplied 1:3 aspect ratio');
    if(name==='cosmo-atomic-bold')assert.equal(image[25],6,'cosmos artwork retains its RGBA transparency');
  }
});
test('the supplied human surface is one connected mesh across every body joint',()=>{
  const root=character(),skin=root.userData.bodySkin;
  assert.ok(skin?.isSkinnedMesh);assert.equal(root.userData.bodySource,'studies/crew-figures/body.py');
  assert.equal(skin.skeleton.bones.length,107,'four spine levels, two elbow supports, seven for the flesh of each shoulder, two for each sleeve of the T-shirt, five joints along each forearm down to the wrist and fifteen in each hand preserve the bends');
  const parent=Array.from({length:data.positions.length/3},(_,i)=>i),used=new Set();
  function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
  for(let i=0;i<data.indices.length;i+=3){
    const [a,b,c]=data.indices.slice(i,i+3);used.add(a);used.add(b);used.add(c);parent[find(b)]=find(a);parent[find(c)]=find(a);
  }
  assert.equal(new Set([...used].map(find)).size,1,'shoulders, arms, hands, hips and legs cannot be separate objects');
  for(let i=0;i<skin.geometry.attributes.position.count;i++){
    const weights=skin.geometry.attributes.skinWeight.array.slice(i*4,i*4+4);
    assert.ok(Math.abs(weights.reduce((a,b)=>a+b,0)-1)<1e-5);
  }
  assert.equal(root.userData.neck.visible,false,'the old separate torso is not drawn');
});
test('walking, sitting, climbing and eating deform the connected surface without broken joints',()=>{
  const root=character(),skin=root.userData.bodySkin,p=skin.geometry.attributes.position,a=new Vector3(),b=new Vector3();
  const pairs=[];
  // (the skin that is drawn: what the clothes hide is left out)
  const drawn=skin.geometry.index.array;
  for(let i=0;i<drawn.length;i+=3){
    const x=drawn[i],y=drawn[i+1];a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);
    const length=a.distanceTo(b);if(length>.003)pairs.push([x,y,length]);
  }
  const poses=[{}, {moving:true}, {moving:true,climbing:true}, {action:'lounge'}, {action:'hydro',actionTime:2,actionDuration:5}, {action:'galley',actionTime:2,actionDuration:6}, {action:'gym',actionTime:2}, {action:'bunk',actionTime:23,actionDuration:46}, {action:'medical',actionTime:20,actionDuration:40}];
  for(const pose of poses)for(const time of [0,.4,.8]){
    animateMilo(root,{moving:false,climbing:false,facing:1,time,walkDistance:time,action:null,...pose});root.updateMatrixWorld(true);skin.skeleton.update();
    for(let i=0;i<p.count;i+=13){a.fromBufferAttribute(p,i);skin.applyBoneTransform(i,a);assert.ok(a.toArray().every(Number.isFinite));}
    let maxRatio=0,worst;
    for(const [x,y,length]of pairs){a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);skin.applyBoneTransform(x,a);skin.applyBoneTransform(y,b);const ratio=a.distanceTo(b)/length;if(ratio>maxRatio){maxRatio=ratio;worst=[x,y,new Vector3().fromBufferAttribute(p,x).toArray(),data.joints.slice(x*4,x*4+4),data.joints.slice(y*4,y*4+4)];}}
    assert.ok(maxRatio<9,`excessive skin stretching in ${pose.action??(pose.climbing?'climbing':pose.moving?'walking':'idle')}: ${maxRatio}, ${JSON.stringify(worst)}`);
  }
});
test('the sample fingers follow the existing grasp controllers',()=>{
  const root=character(),skin=root.userData.bodySkin,p=skin.geometry.attributes.position;
  root.updateMatrixWorld(true);skin.skeleton.update();
  const fingerIndex=data.bones.findIndex(b=>b.name==='R_finger2_1');
  let vertex=-1;
  for(let i=0;i<p.count;i++)if(data.joints.slice(i*4,i*4+4).some((id,k)=>id===fingerIndex&&data.weights[i*4+k]>.3)){vertex=i;break;}
  assert.ok(vertex>=0,'the sample finger must have joint weights');
  const before=skin.applyBoneTransform(vertex,new Vector3().fromBufferAttribute(p,vertex));
  root.userData.arms[1].fingers[2].userData.links[0].rotation.x=-.8;root.updateMatrixWorld(true);skin.skeleton.update();
  const after=skin.applyBoneTransform(vertex,new Vector3().fromBufferAttribute(p,vertex));
  assert.ok(before.distanceTo(after)>.002,'grasping must deform the visible fingers, not hidden old parts');
});
test('thumb IP flexion moves the distal skin without rotating the thumb base',()=>{
  const root=character(),skin=root.userData.bodySkin,{position,skinIndex,skinWeight}=skin.geometry.attributes;
  root.updateMatrixWorld(true);skin.skeleton.update();
  for(const {thumb,side} of root.userData.arms){
    const id=skin.skeleton.bones.findIndex(b=>b.name===`Milo skin ${side<0?'L':'R'}_thumbIP`);
    assert.ok(id>=0);
    const affected=[];
    for(let i=0;i<position.count;i++)for(let k=0;k<4;k++){
      if(skinIndex.array[i*4+k]===id&&skinWeight.array[i*4+k]>.5)affected.push(i);
    }
    assert.ok(affected.length>5);
    const before=affected.map(i=>skin.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i)));
    const base=thumb.quaternion.clone();thumb.userData.ip.rotation.x=.28;
    root.updateMatrixWorld(true);skin.skeleton.update();
    const movement=affected.map((i,k)=>before[k].distanceTo(skin.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i))));
    assert.ok(Math.max(...movement)>.003,'the visible distal phalanx must bend');
    assert.deepEqual(thumb.quaternion.toArray(),base.toArray());
    thumb.userData.ip.rotation.x=0;root.updateMatrixWorld(true);skin.skeleton.update();
    for(const [k,i] of affected.entries())assert.ok(before[k].distanceTo(skin.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i)))<1e-7);
  }
});
test('the skeleton has the proportions of a man of 1.82 m',()=>{
  const root=character(crewHead()),{arms,legs,head,bodySkin:skin}=root.userData;animateMilo(root,{moving:false,climbing:false,facing:1,time:0});root.rotation.set(0,0,0);
  root.updateMatrixWorld(true);skin.skeleton.update();const at=o=>o.getWorldPosition(new Vector3()),face=head.userData.face,top=new Vector3();
  let crown=0,chin=9;for(let i=0;i<face.geometry.attributes.position.count;i++){top.fromBufferAttribute(face.geometry.attributes.position,i);const front=top.z>1.95+MILO_HEAD_FORWARD/.055;top.applyMatrix4(face.matrixWorld);crown=Math.max(crown,top.y);if(front)chin=Math.min(chin,top.y);}
  const boots=.035,H=crown-boots;assert.ok(H>1.78&&H<1.84,`${H.toFixed(3)} m tall`);
  const near=(got,want,slack,what)=>assert.ok(Math.abs(got/H-want)<slack,`${what}: ${(got/H).toFixed(3)} of his height, not ${want}`);
  // Drillis & Contini's fractions of body height
  near(SHOULDER.y-boots,.818,.02,'shoulder joint');near(ELBOW_HEIGHT-boots,.630,.02,'elbow');near(at(arms[0].hand).y-boots,.485,.02,'wrist');near(at(legs[0].leg).y-boots,.530,.03,'hip');near(at(legs[0].knee).y-boots,.285,.02,'knee');
  near(crown-chin,.130,.012,'head');near(SHOULDER.x*2,.205,.015,'between the shoulder joints');
  // across the deltoids: ANSUR men of this height measure 48 to 53 cm
  let wide=0;const p=skin.geometry.attributes.position,q=new Vector3();
  for(let i=0;i<p.count;i++){if(Math.abs(p.getY(i)-1.45)>.05)continue;skin.applyBoneTransform(i,q.fromBufferAttribute(p,i));wide=Math.max(wide,Math.abs(q.x));}
  assert.ok(wide*2>.46&&wide*2<.54,`${(wide*200).toFixed()} cm across the shoulders`);
  // The arms hang clear of the ribs, not through them.
  const inner=new Map(),flank=new Map();
  for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<1.10||y>1.32)continue;skin.applyBoneTransform(i,q.fromBufferAttribute(p,i));const k=Math.round(q.y/.02);if(data.armRegions[i]>.95)inner.set(k,Math.min(inner.get(k)??9,Math.abs(q.x)));else if(data.armRegions[i]<.1&&Math.abs(q.z+.05)<.04)flank.set(k,Math.max(flank.get(k)??0,Math.abs(q.x)));}
  for(const [k,x]of inner)if(flank.has(k))assert.ok(x>flank.get(k)-.022,`arm in the ribs at ${(k*.02).toFixed(2)} m: ${x.toFixed(3)} against ${flank.get(k).toFixed(3)}`);
});
test('the lighter build is slighter all over but for the hands',()=>{
  const p=data.positions,d=data.lean;let arm=0,n=0;
  for(let i=0;i<p.length/3;i++){const move=Math.hypot(d[i*3],d[i*3+1],d[i*3+2])*1e-5;assert.ok(move<.009);if(data.armRegions[i]>.95&&p[i*3+1]<.90)assert.equal(move,0);if(data.armRegions[i]>.95&&p[i*3+1]>1.0){arm+=move;n++;}}
  assert.ok(arm/n>.002,'thinner arms');assert.ok(Math.abs(p[0])<1&&BIND_ARM_X>SHOULDER.x);
});
test('under the clothes the figure has a plain build of ordinary girths',()=>{
  const p=character().userData.bodySkin.geometry.attributes.position;
  // girth of a section, from the farthest points round its middle
  const girth=(y,keep,cx)=>{
    // (the middle of the section, front to back)
    let front=-9,back=9;for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-y)<.016&&keep(i)){front=Math.max(front,p.getZ(i));back=Math.min(back,p.getZ(i));}
    const cz=(front+back)/2,far=Array(24).fill(0),at=k=>[Math.sin(k/24*Math.PI*2)*far[k%24],Math.cos(k/24*Math.PI*2)*far[k%24]];
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-y)<.016&&keep(i)){const x=p.getX(i)-cx,z=p.getZ(i)-cz,k=Math.round((Math.atan2(x,z)/(Math.PI*2)+1)*24)%24;far[k]=Math.max(far[k],Math.hypot(x,z));}
    assert.ok(far.every(r=>r>0),`closed section at ${y}`);
    return far.reduce((sum,_,k)=>{const [ax,az]=at(k),[bx,bz]=at(k+1);return sum+Math.hypot(bx-ax,bz-az);},0);
  };
  const trunk=i=>data.armRegions[i]<.3,waist=girth(1.12,trunk,0);
  assert.ok(waist>.76&&waist<.92,`waist ${waist}`);
  assert.ok(girth(1.33,trunk,0)>waist+.10,'the chest is wider than the waist');
  for(const side of [-1,1]){
    const leg=i=>trunk(i)&&p.getX(i)*side>0;
    for(const [name,y,least,most]of [['thigh',.72,.46,.60],['knee',.535,.34,.42],['calf',.375,.33,.42]]){const g=girth(y,leg,side*.092);assert.ok(g>least&&g<most,`${name} ${g}`);}
  }
});
test('the crotch has no folded bridge between the legs below the true seam',()=>{
  const p=character().userData.bodySkin.geometry.attributes.position;
  let lowestCrossing=Infinity,checked=0;
  for(let j=0;j<data.indices.length;j+=3){
    const ids=data.indices.slice(j,j+3),xs=ids.map(i=>p.getX(i));
    if(Math.min(...xs)<-1e-6&&Math.max(...xs)>1e-6)lowestCrossing=Math.min(lowestCrossing,...ids.map(i=>p.getY(i)));
  }
  assert.ok(lowestCrossing>.895&&lowestCrossing<.925,'legs join at the original crotch, not a second bridge beneath it');
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<=.80||p.getY(i)>=.885||Math.abs(p.getX(i))>=.050||data.armRegions[i]>=.05)continue;
    const anatomicalX=Math.cos((data.uvs[i*2]-.5)*Math.PI*2);
    assert.ok(p.getX(i)*anatomicalX>=0,'each inner-thigh vertex stays on its own anatomical side');checked++;
  }
  assert.ok(checked>60);
});
test('the Milo study renders the production character modules directly',async()=>{
  const [html,script]=await Promise.all([
    readFile(new URL('../studies/milo/index.html',import.meta.url),'utf8'),
    readFile(new URL('../studies/milo/study.js',import.meta.url),'utf8'),
  ]);
  assert.match(html,/マイロ・スタディー/);assert.match(html,/正面/);assert.match(html,/背面/);assert.match(html,/ズボン拡大/);
  assert.match(script,/src\/obs\/characters\.js/);assert.match(script,/src\/obs\/milo-body\.js/);assert.match(script,/createMilo/);assert.match(script,/animateMilo/);
});
test('both wrists retain thickness while the palms turn and grasp',()=>{
  const root=character(),skin=root.userData.bodySkin,p=skin.geometry.attributes.position;
  const poses=[{}, {moving:true}, {moving:true,climbing:true}, {action:'lounge'}, {action:'hydro',actionTime:2,actionDuration:5}, {action:'galley',actionTime:2,actionDuration:6}];
  for(const pose of poses){
    animateMilo(root,{moving:false,climbing:false,facing:1,time:.4,walkDistance:.4,action:null,...pose});root.updateMatrixWorld(true);skin.skeleton.update();
    for(const {side,hand}of root.userData.arms){
      const points=[];
      for(let i=0;i<p.count;i++){
        if(p.getX(i)*side<.14||Math.abs(p.getY(i)-.904)>.009||data.armRegions[i]<.95)continue;
        const q=skin.applyBoneTransform(i,new Vector3().fromBufferAttribute(p,i)).applyMatrix4(skin.matrixWorld);hand.worldToLocal(q);points.push(q);
      }
      assert.ok(points.length>20);
      // Measure in the ring's own 3D plane: a bent wrist is oblique to the
      // hand axes, so a projected XZ measurement falsely reports flattening.
      const mean=points.reduce((s,q)=>s.add(q),new Vector3()).divideScalar(points.length);
      const covariance=Array.from({length:3},()=>[0,0,0]);
      for(const q of points){const d=q.clone().sub(mean).toArray();for(let a=0;a<3;a++)for(let b=0;b<3;b++)covariance[a][b]+=d[a]*d[b]/points.length;}
      for(let iteration=0;iteration<20;iteration++){
        const [a,b]=[[0,1],[0,2],[1,2]].sort((p,q)=>Math.abs(covariance[q[0]][q[1]])-Math.abs(covariance[p[0]][p[1]]))[0];
        if(Math.abs(covariance[a][b])<1e-12)break;
        const angle=.5*Math.atan2(2*covariance[a][b],covariance[b][b]-covariance[a][a]),c=Math.cos(angle),s=Math.sin(angle);
        const aa=covariance[a][a],bb=covariance[b][b],ab=covariance[a][b];
        for(let k=0;k<3;k++)if(k!==a&&k!==b){const ka=covariance[k][a],kb=covariance[k][b];covariance[k][a]=covariance[a][k]=c*ka-s*kb;covariance[k][b]=covariance[b][k]=s*ka+c*kb;}
        covariance[a][a]=c*c*aa-2*s*c*ab+s*s*bb;covariance[b][b]=s*s*aa+2*s*c*ab+c*c*bb;covariance[a][b]=covariance[b][a]=0;
      }
      const minor=[0,1,2].map(i=>covariance[i][i]).sort((a,b)=>b-a)[1],diameter=2*Math.sqrt(2*minor);
      assert.ok(diameter>.028,`wrist must not collapse into a thin strip: ${side}, ${pose.action||'locomotion'}, ${diameter}`);
    }
  }
});
test('the palm\'s turn passes up the forearm, its fold stays at the wrist',()=>{
  const root=character();
  animateMilo(root,{moving:false,climbing:false,facing:1,time:0,action:null});
  const skin=root.userData.bodySkin;
  for(const {side,hand}of root.userData.arms){
    const elbow=root.userData.arms.find(r=>r.hand===hand).elbow;
    assert.ok(Math.abs(elbow.position.z+hand.position.z+.025)<1e-9,'the shifted elbow retains the original resting wrist location');
    assert.equal(hand.position.y,-FOREARM);
    assert.deepEqual(hand.scale.toArray(),[1.16,1.05,1.08].map(value=>value*1.08));
    const prefix=side<0?'L':'R';
    const drivers=FOREARM_JOINTS.map(joint=>({...joint,driver:skin.skeleton.bones.find(b=>b.name===`Milo skin ${prefix}_${joint.name}`).parent}));
    for(const {driver,y,turn,fold,middle}of drivers){
      // Each joint rolls about the middle of the forearm there, which so keeps its place whatever the palm
      // does; only what the wrist moves by, turning about the hand's own joint, passes up the arm evenly.
      const share=(1.178-y)/.274,m=new Vector3(side*middle[0],0,middle[1]),at=driver.position.clone();at.z+=elbow.position.z;
      const roll=angle=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle),w=new Vector3(side*.012,0,0);
      const kept=m.clone().applyQuaternion(roll(side*Math.PI/2*turn)).add(at),was=new Vector3(m.x,-FOREARM,m.z-.025*share).addScaledVector(w.clone().applyQuaternion(roll(side*Math.PI/2)).sub(w),share);
      if(!fold)assert.ok(kept.distanceTo(was)<1e-6,`the forearm turns about its own middle, not beside it: ${kept.distanceTo(was)}`);
      for(const axis of ['x','y','z'])assert.ok(Math.abs(driver.scale[axis]-(1+(hand.scale[axis]-1)*fold))<1e-9);
    }
    hand.quaternion.setFromAxisAngle(new Vector3(1,0,0),.9).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),side*(Math.PI/2+1)));
    root.userData.updateWristTwists();
    for(const {driver,turn,fold}of drivers){
      // (the forearm goes to the joint of the wrist, WRIST_DROP below the hand's own: over 26 cm that is a lean of 4 degrees)
      const along=new Vector3(0,-1,0).applyQuaternion(driver.quaternion),most=Math.atan(WRIST_DROP*Math.sin(.9)/(FOREARM+WRIST_DROP))+.004;
      assert.ok(Math.abs(along.angleTo(new Vector3(0,-1,0))-.9*fold)<most,'nothing above the wrist folds');
      if(!fold)assert.ok(Math.abs(2*Math.atan2(driver.quaternion.y,driver.quaternion.w)-side*(Math.PI/2+1)*turn)<.003,'the forearm takes its share of the turn');
    }
  }
});
function relaxedArms(){
  const root=character(),skin=root.userData.bodySkin;
  for(const {arm,elbow,hand,side}of root.userData.arms){
    arm.rotation.set(0,0,0);elbow.rotation.set(0,0,0);hand.rotation.set(0,side*Math.PI/2,0);
  }
  root.userData.updateWristTwists();root.updateMatrixWorld(true);skin.skeleton.update();
  const geometry=skin.geometry.clone(),p=geometry.attributes.position,q=new Vector3();
  for(let i=0;i<p.count;i++){
    skin.applyBoneTransform(i,q.fromBufferAttribute(p,i));p.setXYZ(i,q.x,q.y,q.z);
  }
  geometry.computeVertexNormals();return {skin,geometry};
}
test('both forearms taper continuously without repeated wrist bulges',()=>{
  const {geometry}=relaxedArms(),p=geometry.attributes.position;
  for(const side of [-1,1]){
    const sections=[];
    for(let step=0;step<=15;step++){
      const height=.950+step*.010,points=[]; // from the wrist up to the belly of the forearm, 1.10
      for(let k=0;k<data.indices.length;k+=3){
        const ids=data.indices.slice(k,k+3);
        if(ids.some(i=>p.getX(i)*side<.14||data.armRegions[i]<.95))continue;
        for(let edge=0;edge<3;edge++){
          const a=ids[edge],b=ids[(edge+1)%3],ya=p.getY(a),yb=p.getY(b);
          if((ya-height)*(yb-height)>=0)continue;
          const t=(height-ya)/(yb-ya);
          points.push([p.getX(a)+(p.getX(b)-p.getX(a))*t,p.getZ(a)+(p.getZ(b)-p.getZ(a))*t]);
        }
      }
      assert.ok(points.length>20,'cross-sections must span the complete arm');
      sections.push([0,1].flatMap(axis=>[Math.min(...points.map(q=>q[axis])),Math.max(...points.map(q=>q[axis]))]));
    }
    for(let k=1;k<sections.length;k++){
      for(const axis of [0,2]){
        const width=sections[k][axis+1]-sections[k][axis],before=sections[k-1][axis+1]-sections[k-1][axis];
        assert.ok(width>=before-.0008,'the wrist-to-forearm taper must not form successive beads');
      }
      if(k>1)for(let edge=0;edge<4;edge++){
        const bend=sections[k][edge]-2*sections[k-1][edge]+sections[k-2][edge];
        assert.ok(Math.abs(bend)<.0025,`abrupt contour change on side ${side}, section ${k}: ${bend}`);
      }
    }
  }
  geometry.dispose();
});
test('twisted wrist shading follows the relaxed surface rather than the bind-space creases',()=>{
  const {skin,geometry}=relaxedArms(),expected=geometry.attributes.normal;
  const normal=new Vector3(),sum=new Vector3(),matrix=new Matrix4(),linear=new Matrix3();let checked=0;
  for(let i=0;i<expected.count;i++){
    const y=data.positions[i*3+1];if(data.armRegions[i]<.95||y<.885||y>1.13)continue;
    sum.set(0,0,0);
    for(let k=0;k<4;k++){
      matrix.fromArray(skin.skeleton.boneMatrices,skin.geometry.attributes.skinIndex.getComponent(i,k)*16);linear.setFromMatrix4(matrix);
      normal.fromBufferAttribute(skin.geometry.attributes.normal,i).applyMatrix3(linear);
      sum.addScaledVector(normal,skin.geometry.attributes.skinWeight.getComponent(i,k));
    }
    normal.fromBufferAttribute(expected,i);
    assert.ok(sum.normalize().dot(normal)>.985,'skinned normals must agree with the actual unbroken forearm surface');checked++;
  }
  assert.ok(checked>300);geometry.dispose();
});

test('pointer bounds follow new poses without being rebuilt every frame',()=>{
  const root=character(),skin=root.userData.bodySkin,ray=new Raycaster();
  const settle=()=>{root.updateMatrixWorld(true);skin.skeleton.update();};
  const pick=point=>{ray.set(new Vector3(point.x,point.y,point.z+3),new Vector3(0,0,-1));return ray.intersectObject(skin,false).length>0;};
  animateMilo(root,{action:'idle',moving:false,time:1,actionTime:1});settle();
  assert.ok(pick(new Vector3(0,1.2,0)),'standing torso is pickable');
  // The renderer's depth sort rebuilds a missing sphere by skinning every vertex.
  const bounds=skin.boundingSphere;
  animateMilo(root,{action:'idle',moving:false,time:1.1,actionTime:1.1});settle();
  assert.equal(skin.boundingSphere,bounds,'posing keeps the cached bounds');
  assert.ok(pick(new Vector3(0,1.2,0)));
  // A raised hand leaves the standing bounds; the elbow update alone must refresh them.
  root.userData.arms[0].arm.rotation.set(Math.PI,0,0);root.userData.updateWristTwists();settle();
  assert.ok(pick(root.userData.arms[0].hand.getWorldPosition(new Vector3())),'raised hand is pickable');
});

test('his back is a man\'s: full at the shoulder blades, hollow in the small of it, full again at the seat',()=>{
  const p=character().userData.bodySkin.geometry.attributes.position;
  const back=(y,x)=>{let z=9;for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-y)<.012&&Math.abs(Math.abs(p.getX(i))-x)<.018&&data.armRegions[i]<.3)z=Math.min(z,p.getZ(i));assert.ok(z<0,`back at ${y}`);return -z;};
  const blades=back(1.40,.075),small=back(1.14,.075),seat=back(.95,.075),nape=back(1.56,.0);
  assert.ok(blades>small+.035,`the shoulder blades stand ${((blades-small)*100).toFixed(1)} cm behind the small of the back`);
  assert.ok(blades>nape+.02,`and ${((blades-nape)*100).toFixed(1)} cm behind the nape`);
  assert.ok(seat>small+.02,`the seat ${((seat-small)*100).toFixed(1)} cm`);
  // the spine lies in a furrow between the muscles
  assert.ok(back(1.25,.045)>back(1.25,0)+.004,'the furrow of the spine');
});
