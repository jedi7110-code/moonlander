// Milo's eyes stay on Curtis while he changes, and get there before his head does (incident-gaze.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {WATCH,createWatch,onTheArm,turnTo} from '../src/obs/incident-gaze.js';
import {concernAt} from '../src/obs/incident-concern.js';
import {gazeAt} from '../src/obs/crew-face.js';
import {crewHead} from './support/head.js';

const DEG=180/Math.PI,DT=1/60;
const fresh=()=>{const head=crewHead('milo');head.userData.setBlink(0);head.updateWorldMatrix(true,true);return head;};
// A place so far to his left, so far up, and so far off, from between his eyes.
const place=(head,left,up,far=16)=>{const [a,b]=head.userData.eyes;return head.localToWorld(a.position.clone().add(b.position).multiplyScalar(.5).add(new Vector3(Math.sin(left)*Math.cos(up),Math.sin(up),Math.cos(left)*Math.cos(up)).multiplyScalar(far)));};
const shown=head=>{const d=new Vector3(0,0,1).applyQuaternion(head.userData.eyes[0].quaternion);return [Math.atan2(d.x,d.z),Math.asin(d.y)];};
const off=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])*DEG;
const run=(head,watch,from,to,at,each=()=>{})=>{for(let s=from;s<to;s+=DT){head.userData.setBlink(0);watch(s,DT,at);each(s);}};

test('whatever he looks at, both eyes end up on it, wherever the head is and however it is turned',()=>{
  const head=fresh();head.rotation.set(.3,.5,.1);head.position.set(1,2,3);head.updateWorldMatrix(true,true);
  for(const aim of [[0,0],[-.25,.15],[.30,-.25],[-.35,-.05]]){
    const there=place(head,...aim);assert.ok(off(turnTo(head,there),aim)<.01);
    run(head,createWatch(head),5,6,there);assert.ok(off(shown(head),aim)<2.2,`${off(shown(head),aim).toFixed(1)} degrees beside it`);
  }
});
test('his eyes jump first and the head comes after them, to the arm and back to the face',()=>{
  assert.ok(concernAt(WATCH.from+WATCH.jump).look<.05,'before he turns his head to Curtis');
  assert.equal(onTheArm(WATCH.arm),0);assert.equal(onTheArm(WATCH.arm+WATCH.jump),1);assert.ok(concernAt(WATCH.arm+WATCH.jump).arm<.05);
  assert.equal(onTheArm(16),1);assert.equal(onTheArm(WATCH.face+WATCH.jump),0);assert.ok(concernAt(WATCH.face+WATCH.jump).arm>.95);
  const head=fresh(),watch=createWatch(head),face=place(head,-.2,.15),arm=place(head,-.1,-.3);
  run(head,watch,5,6,face);run(head,watch,6,6.2,arm);assert.ok(off(shown(head),[-.1,-.3])<3,'there within two tenths of a second');
});
test('he does not roll his eyes after what is behind him, nor let go of it with a jerk',()=>{
  const head=fresh(),watch=createWatch(head);
  run(head,watch,5,6,place(head,2.2,0));assert.ok(off(shown(head),gazeAt(6-DT))<.6,'they go where he goes');
  run(head,watch,6,7,place(head,.7,.6));const [left,up]=shown(head);assert.ok(Math.abs(left)<=WATCH.left+.05&&up<=WATCH.up+.05,'as far as eyes turn');
  // (his eyes at rest jump about as well: only what comes on top of that is measured)
  run(head,watch,7,8,place(head,.35,.2));let last=shown(head),rest=gazeAt(8-DT),most=0;
  run(head,watch,8,9,null,s=>{const now=shown(head),idle=gazeAt(s);most=Math.max(most,(off(now,last)-off(idle,rest))*60);last=now;rest=idle;});
  assert.ok(most<260,`${most.toFixed(0)} degrees a second`);assert.ok(off(shown(head),gazeAt(9-DT))<.5);
});
test('while the film stands still his eyes do too, and after a cut they are where they belong',()=>{
  const head=fresh(),watch=createWatch(head);watch(5,Infinity,place(head,-.3,.1));assert.ok(off(shown(head),[-.3,.1])<2.2);
  const before=shown(head);watch(5,0,place(head,.3,-.2));watch(5,0,null);assert.ok(off(shown(head),before)<1e-6);
});
test('the lids go with the eyes: open when he looks up, lower when he looks down, and a blink stays a blink',()=>{
  const lidAt=(up,lid)=>{const head=fresh(),watch=createWatch(head),at=place(head,0,up);let out=0;for(let s=5;s<6;s+=DT){head.userData.setBlink(lid);watch(s,DT,at);out=head.userData.growth.blink;}return out;};
  assert.ok(lidAt(.2,.2)<.07,'he does not look half asleep');assert.ok(lidAt(-.3,.2)>.24&&lidAt(-.3,.2)<.36,'nor are his eyes shut as he stares at the arm');
  for(const up of [.2,0,-.3])assert.ok(lidAt(up,1)>.99&&lidAt(up,0)>=0);
});
