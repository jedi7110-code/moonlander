import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {finishes,character} from './support/arm-motions.js';
import {crewHead} from './support/head.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {HEIGHT} from '../src/obs/figure-size.js';
import {growPose,setFigureHeight} from '../src/obs/figure-scale.js';
import {applyCabinLadder,climbingHold} from '../src/obs/cabin-ladder.js';
import {applyThighHands} from '../src/obs/seated-pose.js';
import {LOUNGE_SEAT} from '../src/obs/layout.js';
import {armExcess} from '../src/obs/arm-limits.js';

const v=(...p)=>new Vector3(...p),still={moving:false,climbing:false,facing:1,time:0,dt:0},SOLE=.035;
character(); // (loads body and heads)
const man=who=>setFigureHeight(createMilo(finishes(),crewHead(who)),HEIGHT[who]);
const at=(o,p=v())=>o.localToWorld(p);
const touching=({arms,legs})=>[...legs.map(l=>at(l.boot,v(0,-.110,0))),...arms.map(a=>at(a.hand,v(0,-.071,-.021)))];

test('barefoot Milo stands 1.82 m tall and Curtis 1.88 m, with the limbs of measured men',()=>{
  for(const who of ['milo','curtis']){
    const root=man(who),{head,arms,legs,bodySkin:skin}=root.userData;animateMilo(root,still);root.updateMatrixWorld(true);skin.skeleton.update();
    const face=head.userData.face,p=v();let crown=0;for(let i=0;i<face.geometry.attributes.position.count;i++)crown=Math.max(crown,face.getVertexPosition(i,p).applyMatrix4(face.matrixWorld).y);
    const k=root.scale.y,H=crown-SOLE*k-.003;assert.ok(Math.abs(H-HEIGHT[who])<.006,`${who} is ${H.toFixed(3)} m tall`);
    const long=(a,b)=>at(a).distanceTo(at(b))/H,near=(got,want,slack,what)=>assert.ok(Math.abs(got-want)<slack,`${who}: ${what} ${got.toFixed(3)} of his height, not ${want}`);
    // shares of body height (Drillis & Contini; ANSUR for crotch and hand)
    near(long(arms[0].arm,arms[0].elbow),.180,.010,'upper arm');near(long(arms[0].elbow,arms[0].hand),.146,.010,'forearm');
    near(long(legs[0].leg,legs[0].knee),.243,.010,'thigh');near(long(legs[0].knee,legs[0].boot),.240,.010,'shin');
    let tip=9,crotch=9;const a=skin.geometry.attributes,index=(skin.userData.wholeBody??skin.geometry.index).array,q=i=>skin.getVertexPosition(i,v()).applyMatrix4(skin.matrixWorld);
    for(let i=0;i<a.position.count;i++)if(a.armRegion.getX(i)>.95&&a.position.getX(i)*arms[0].side>0)tip=Math.max(tip===9?0:tip,at(arms[0].hand).distanceTo(q(i))*(a.position.getY(i)<.9?1:0));
    near(tip/H,.115,.010,'hand');
    for(let i=0;i<index.length;i+=3){const ys=[q(index[i]),q(index[i+1]),q(index[i+2])];if(Math.min(...ys.map(p=>p.x))<-1e-6&&Math.max(...ys.map(p=>p.x))>1e-6)crotch=Math.min(crotch,...ys.map(p=>p.y));}
    near((crotch-SOLE*k)/H,.482,.010,'inside leg');
  }
});
test('enlarged, he keeps his boots on the floor, treads and rungs and his hands on the rungs',()=>{
  const root=man('curtis'),size=root.userData.size,{arms,legs}=root.userData;
  let previous=null,held=0;
  for(let i=0;i<=200;i++){
    const height=3.392+3.392*i/200;root.scale.setScalar(1);root.position.set(-14,height,0);root.rotation.y=0;animateMilo(root,{...still,climbing:false});
    const climb={height,startHeight:3.392,endHeight:6.784},hold=climbingHold(applyCabinLadder(root,{...climb,startYaw:0,endYaw:0}),climb);root.updateMatrixWorld(true);
    const joints=[...arms.flatMap(a=>[a.arm,a.elbow,a.hand]),...legs.flatMap(l=>[l.leg,l.knee])],plain=joints.map(o=>o.quaternion.clone());
    const before=touching(root.userData),bent=legs.map(l=>2*Math.atan2(l.knee.quaternion.x,l.knee.quaternion.w));
    growPose(root,size,hold);const firm=[1,1,...arms.map(a=>hold.grips[a.side]??0)];held+=firm[2]===1;
    touching(root.userData).forEach((p,k)=>assert.ok(firm[k]<1||p.distanceTo(before[k])<.004,`contact ${k} moves ${(p.distanceTo(before[k])*1000).toFixed(1)} mm at ${height.toFixed(2)} m`));
    for(const rig of arms)for(const [name,over]of Object.entries(armExcess(rig)))assert.ok(over<4,`${name} ${over.toFixed(1)} past its limit at ${height.toFixed(2)} m`);
    legs.forEach((l,k)=>assert.ok(2*Math.atan2(l.knee.quaternion.x,l.knee.quaternion.w)>Math.min(-.02,bent[k]-.02),'no knee bends backwards'));
    // The enlarged man moves as evenly as the pose he was given.
    const now=joints.map(o=>o.quaternion.clone());
    if(previous)now.forEach((q,k)=>{const own=q.angleTo(previous.now[k]),given=plain[k].angleTo(previous.plain[k]);assert.ok(own<given*1.3+.12,`joint ${k} moves ${own.toFixed(2)} for ${given.toFixed(2)} at ${height.toFixed(2)} m`);});
    previous={now,plain};
  }
  assert.ok(held>120,'he holds on for most of the climb');
});
test('he sits on the same cushion with his boots on the deck and his hands on his own thighs',()=>{
  const low=[];
  for(const who of ['milo','curtis']){
    const root=man(who);animateMilo(root,{...still,action:'lounge',actionTime:4,time:4});applyThighHands(root,1);root.userData.updateWristTwists();root.updateMatrixWorld(true);
    const {body,legs,bodySkin:skin}=root.userData;skin.skeleton.update();
    assert.ok(Math.abs(body.localToWorld(v(0,.988-.134,0)).y-LOUNGE_SEAT.top)<.004,`${who} sits at ${body.localToWorld(v(0,.854,0)).y}`);
    for(const {boot}of legs)assert.ok(Math.abs(at(boot,v(0,-.107,0)).y)<.012,'boots stay on the deck');
    const a=skin.geometry.attributes,p=v();let gap=9;for(let i=0;i<a.position.count;i++)if(a.armRegion.getX(i)>.95&&a.position.getY(i)<.9){skin.getVertexPosition(i,p).applyMatrix4(skin.matrixWorld);gap=Math.min(gap,p.y);}
    low.push(gap);
  }
  assert.ok(low[1]>low[0]-.01&&low[1]<low[0]+.05,'his hands rest at the height of his thighs');
});
test('they carry their heads over their shoulders, standing and walking, not stooped as over a phone',()=>{
  const deg=180/Math.PI;
  for(const who of ['milo','curtis']){
    const root=setFigureHeight(man(who),HEIGHT.milo),{head,chest,arms}=root.userData,face=head.userData.face,rest=face.geometry.attributes.headRestPosition;
    const ears=[-1,1].map(s=>{const want=v(s*1.40,1.07,.13);let near=0,d=9;for(let i=0;i<rest.count;i++){const e=v().fromBufferAttribute(rest,i).distanceTo(want);if(e<d){d=e;near=i;}}return near;});
    const posture=()=>{
      root.updateMatrixWorld(true);const back=root.getWorldQuaternion(new Quaternion()).invert(),here=p=>p.sub(root.position).applyQuaternion(back);
      const ear=ears.map(i=>here(face.getVertexPosition(i,v()).applyMatrix4(face.matrixWorld))).reduce((a,b)=>a.add(b)).multiplyScalar(.5);
      const c7=here(chest.localToWorld(v(0,1.575,-.098))),shoulder=arms.map(a=>here(at(a.arm))).reduce((a,b)=>a.add(b)).multiplyScalar(.5).add(v(0,0,-.026));
      return{angle:Math.atan2(ear.y-c7.y,ear.z-c7.z)*deg,ahead:ear.z-shoulder.z,look:Math.asin(v(0,0,1).applyQuaternion(head.getWorldQuaternion(new Quaternion())).applyQuaternion(back).y)*deg};
    };
    // Craniovertebral angle: 50 to 60 degrees is upright, under 48 a forward head.
    animateMilo(root,still);const stand=posture();
    assert.ok(stand.angle>51&&stand.angle<61,`${who} stands with his neck at ${stand.angle.toFixed(0)} degrees`);assert.ok(stand.ahead<.035,`his ear is ${(stand.ahead*100).toFixed(1)} cm ahead of his shoulder`);
    let angle=0,look=0,n=0;for(let d=0;d<3;d+=.05){animateMilo(root,{...still,moving:true,walkDistance:d,time:d});const p=posture();assert.ok(p.angle>45);angle+=p.angle;look+=p.look;n++;}
    assert.ok(angle/n>48.5,`${who} walks with his neck at ${(angle/n).toFixed(0)} degrees`);assert.ok(Math.abs(look/n)<7,`${who} walks looking ${(look/n).toFixed(0)} degrees up`);
  }
});
