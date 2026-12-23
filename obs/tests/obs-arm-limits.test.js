import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {forAll,gen} from './support/property.js';
import {character} from './support/arm-motions.js';
import {ARM_LIMITS,measureArm,armExcess,limitElbow,limitHand,turnHand,planElbow,easeArm,settleArms} from '../src/obs/arm-limits.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {armPose,contactArm,gripArm,moveArm} from '../src/obs/arm-ik.js';

const rigOf=(()=>{const root=character();return side=>root.userData.arms.find(a=>a.side===side);})();
const chest=(()=>{const root=character();return root.userData.chest;})();
const hold=(side,{flexion,turn,palmar,sideways,arm})=>{
  const rig=rigOf(side);rig.arm.quaternion.set(...arm,1).normalize();rig.elbow.rotation.set(-flexion*Math.PI/180,0,0);
  // through the measured angles themselves
  const q=new Quaternion();turnHand(q,side,rig.hand.quaternion,rig.hand.quaternion,0);
  const y=side*(turn+90)*Math.PI/180,p=palmar*Math.PI/180,s=sideways*side*Math.PI/180;
  rig.hand.quaternion.setFromAxisAngle(new Vector3(0,1,0),y).multiply(new Quaternion().setFromUnitVectors(new Vector3(Math.sin(s),-Math.cos(s)*Math.cos(p),Math.cos(s)*Math.sin(p)),new Vector3(0,-1,0)));
  return rig;
};
const within=gen.record({side:gen.pick([-1,1]),flexion:gen.float(5,140),turn:gen.float(-84,84),palmar:gen.float(-69,74),sideways:gen.float(-29,29),arm:gen.tuple(gen.float(-.9,.4),gen.float(-.4,.4),gen.float(-.3,.3))});
const anywhere=gen.record({side:gen.pick([-1,1]),flexion:gen.float(5,140),turn:gen.float(-170,170),palmar:gen.float(-110,110),sideways:gen.float(-60,60),arm:gen.tuple(gen.float(-.9,.4),gen.float(-.4,.4),gen.float(-.3,.3))});
const wristOf=rig=>rig.hand.position.clone().applyQuaternion(rig.elbow.quaternion).add(rig.elbow.position).applyQuaternion(rig.arm.quaternion).add(rig.arm.position);
const facing=rig=>rig.arm.quaternion.clone().multiply(rig.elbow.quaternion).multiply(rig.hand.quaternion);

test('the angles read off an arm are the ones it was posed with',()=>forAll(anywhere,c=>{
  const m=measureArm(hold(c.side,c));
  for(const angle of ['flexion','turn','palmar','sideways'])assert.ok(Math.abs(m[angle]-c[angle])<1e-3,`${angle}: ${m[angle]} for ${c[angle]}`);
},{runs:200}));
test('a pose within the limits is shown exactly as authored',()=>forAll(within,c=>{
  const rig=hold(c.side,c);if(Math.abs(c.turn)>79||c.palmar>69||c.palmar<-64||Math.abs(c.sideways)>25)return;
  const before=armPose(rig);easeArm(rig,chest);assert.equal(limitHand(rig),0);const after=armPose(rig);
  for(const joint of ['upper','lower','hand'])assert.ok(before[joint].angleTo(after[joint])<1e-7,joint);
},{runs:200}));
test('swinging the elbow leaves the hand where it is and facing the way it does',()=>forAll(anywhere,c=>{
  for(const swing of [planElbow,easeArm]){
    const rig=hold(c.side,c),wrist=wristOf(rig),way=facing(rig);swing(rig,chest);
    assert.ok(wristOf(rig).distanceTo(wrist)<1e-6);assert.ok(facing(rig).angleTo(way)<1e-5);
  }
},{runs:200}));
test('whatever was asked for, the settled arm is one a person could hold, and settles once',()=>forAll(anywhere,c=>{
  const rig=hold(c.side,c);rig.settled=null;const arms={arms:[rig],chest};settleArms(arms);
  for(const [joint,degrees]of Object.entries(armExcess(rig)))assert.ok(degrees<1e-3,`${joint} ${degrees}`);
  const shown=armPose(rig);settleArms(arms);assert.deepEqual(armPose(rig),shown);
},{runs:200}));
test('an elbow bent backwards, too far or sideways is brought back to its hinge, and only then touched',()=>forAll(gen.record({side:gen.pick([-1,1]),x:gen.float(-3,1),y:gen.float(-.1,.1),z:gen.float(-.6,.6)}),c=>{
  const rig=hold(c.side,{flexion:20,turn:0,palmar:0,sideways:0,arm:[0,0,0]});rig.elbow.rotation.set(c.x,c.y,c.z);rig.settled=null;
  const {elbow,askew}=armExcess(rig),before=rig.elbow.quaternion.clone(),forced=limitElbow(rig);
  if(elbow+askew<1e-6)assert.ok(forced===0&&rig.elbow.quaternion.equals(before));
  assert.ok(Math.abs(rig.elbow.quaternion.length()-1)<1e-9);
  rig.elbow.quaternion.copy(before);settleArms({arms:[rig],chest});
  for(const [joint,degrees]of Object.entries(armExcess(rig)))assert.ok(degrees<1e-3,`${joint} ${degrees}`);
  // the nearest allowed bend: nothing within the limits lies much closer to what was asked for
  assert.ok(rig.elbow.quaternion.angleTo(before)*180/Math.PI<=elbow+askew+1e-3);
},{runs:300}));
test('a reach straight along its pole, or to the shoulder itself, still gives a whole arm',()=>{
  for(const side of [-1,1])for(const way of [[0,-1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,0]]){
    const rig=rigOf(side),reach=new Vector3(...way).multiplyScalar(.4),pose=contactArm(rig,reach.clone().add(rig.arm.position),new Quaternion(),way.some(Boolean)?reach:new Vector3(0,-1,0));
    for(const joint of ['upper','lower','hand'])assert.ok(Math.abs(pose[joint].length()-1)<1e-6,`${way} ${joint} ${pose[joint].length()}`);
  }
});
test('on the way from one hold to another, joints stay between the two',()=>forAll(gen.record({from:within,to:within,weight:gen.float(.05,.95)}),({from,to,weight})=>{
  const start=armPose(hold(from.side,from)),rig=hold(from.side,{...to,side:from.side}),end=armPose(rig);
  moveArm(rig,start,end,weight);const m=measureArm(rig);
  for(const angle of ['turn','palmar','sideways'])assert.ok(m[angle]>Math.min(from[angle],to[angle])-1e-3&&m[angle]<Math.max(from[angle],to[angle])+1e-3,`${angle} ${m[angle]} between ${from[angle]} and ${to[angle]}`);
},{runs:200}));
test('a cut between any two poses is taken up through poses a person could hold, without a jerk',()=>{
  const root=character(),rig=root.userData.arms[0],dt=1/60;
  forAll(gen.record({from:within,to:within}),({from,to})=>{
    const pose=c=>{const other=hold(rig.side,{...c,side:rig.side});for(const joint of ['arm','elbow','hand'])rig[joint].quaternion.copy(other[joint].quaternion);};
    const blend=new MiloPoseBlend(root);pose(from);blend.apply(dt);pose(from);blend.apply(dt);
    let last=null;
    for(let i=0;i<60;i++){
      pose(to);const active=blend.apply(dt);
      for(const [joint,degrees]of Object.entries(armExcess(rig)))assert.ok(degrees<1,`${joint} ${degrees} past its limit after ${i} frames`);
      if(last)assert.ok(rig.hand.quaternion.angleTo(last)/dt<27,`hand at ${rig.hand.quaternion.angleTo(last)/dt} rad/s`);
      last=rig.hand.quaternion.clone();if(!active)break;
    }
  },{runs:150});
});
test('a hand rolls about the bar it holds and never leaves it',()=>forAll(gen.record({side:gen.pick([-1,1]),x:gen.float(.05,.35),y:gen.float(1.05,1.7),z:gen.float(.25,.42),roll:gen.float(-3,3)}),c=>{
  const rig=rigOf(c.side),point=new Vector3(c.side*c.x,c.y,c.z),axis=new Vector3(1,0,0),held=new Vector3(0,-.07,-.035);
  const rotation=new Quaternion().setFromAxisAngle(axis,c.roll),pose=gripArm(rig,{point,axis,held,rotation},new Vector3(c.side*.4,-1,0),chest);
  if(pose.forced>1e-6)return;
  moveArm(rig,pose,pose,1);if(wristOf(rig).distanceTo(pose.wrist)>1e-6)return; // (a bar further off than the arm is long)
  const at=held.clone().multiply(rig.hand.scale).applyQuaternion(facing(rig)).add(wristOf(rig));
  assert.ok(at.distanceTo(point)<1e-5,`${at.distanceTo(point)*1000} mm off the bar`);
  assert.ok(axis.clone().applyQuaternion(facing(rig)).distanceTo(axis)<1e-4,'the bar lies in the fingers as before');
},{runs:150}));
test('a wrist out of reach is pointed at with a straight arm, not reached with an elbow bent backwards',()=>forAll(gen.record({side:gen.pick([-1,1]),way:gen.tuple(gen.float(-1,1),gen.float(-1,1),gen.float(.1,1)),far:gen.float(.6,1.5)}),c=>{
  const rig=rigOf(c.side),wrist=new Vector3(...c.way).normalize().multiplyScalar(c.far).add(rig.arm.position);
  const pose=contactArm(rig,wrist,new Quaternion(),new Vector3(c.side*.4,-1,0));moveArm(rig,pose,pose,1);
  assert.ok(measureArm(rig).flexion>-ARM_LIMITS.hyperextension);
},{runs:150}));
