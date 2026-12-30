// Milo goes to Curtis's side, worried, and is about to lay a hand on his back (incident-concern.js, crew-expression.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import {ANSWER,CURTIS_CAT_X,incidentFrame,screenTime,CONTROL_AT,MEET_X} from './support/incident-places.js';
import {CONCERN,concernAt} from '../src/obs/incident-concern.js';
import {lines} from '../src/obs/incident-lines.js';
import {giveWorry} from '../src/obs/crew-expression.js';
import {crewHead} from './support/head.js';

test('he walks up while he asks, stops short of Curtis, and is back where he stood before he has to run',()=>{
  const asks=lines.find(line=>line[5]==='hurt');let last=concernAt(1),near=9;
  assert.deepEqual([last.x,last.z,last.reach,last.worry],[0,0,0,0]);
  for(let s=1+1/60;s<CONCERN.gone+4;s+=1/60){
    const now=concernAt(s);
    assert.ok(Math.hypot(now.x-last.x,now.z-last.z)*60<1.1,`he goes at a walk at ${s.toFixed(2)} s`);
    for(const what of ['reach','close','lean','start','look','worry'])assert.ok(now[what]>=0&&now[what]<=1&&Math.abs(now[what]-last[what])<.16,`${what} at ${s.toFixed(2)} s`);
    near=Math.min(near,Math.hypot(CURTIS_CAT_X-MEET_X-now.x,1.52-.78-now.z));last=now;
  }
  assert.ok(near>.6&&near<1,`he comes within ${near.toFixed(2)} m`);assert.deepEqual([last.x,last.z,last.reach],[0,0,0]);
  assert.ok(CONCERN.sets<asks[1]&&CONCERN.arrives<ANSWER.from,'there before Curtis answers');
  assert.ok(concernAt(ANSWER.from).close>.8,'the hand is near his back');assert.ok(concernAt(7.25).close<concernAt(6.8).close,'he hesitates as he screams');
  assert.ok(concernAt(asks[0]+.5).worry>.9);assert.ok(CONCERN.gone+4<screenTime(CONTROL_AT)&&CONCERN.gone<screenTime(9.5),'before he backs off for good');
  assert.equal(concernAt(screenTime(CONTROL_AT)),null);assert.equal(incidentFrame(CONTROL_AT).miloX,incidentFrame(CONTROL_AT).miloX);
});
test('his hand comes gently, waits in the air by itself, and keeps clear of the back in front of it',()=>{
  // What Curtis's right shoulder does meanwhile, from where he stands (m; measured in the cabin): it never comes nearer
  // than this, bent over his arm, and at the end as he straightens up.
  const shoulder=s=>s<12.1?[-.245,1.51,.120]:[-.22,1.53,.054],BACK=.10,FINGERS=.17;let last=null,fastest=0,wander=0;
  for(let s=CONCERN.sets;s<13.3;s+=1/60){
    const {hand,reach,close}=concernAt(s);if(!reach)continue;
    if(last){const pace=Math.hypot(...hand.map((v,k)=>v-last[k]))*60;fastest=Math.max(fastest,pace);if(s>10.5&&s<11.3)wander=Math.max(wander,pace);}last=hand;
    assert.ok(Math.hypot(...hand.map((v,k)=>v-shoulder(s)[k]))-BACK-FINGERS>.04,`it would touch him at ${s.toFixed(2)} s`);
  }
  assert.ok(fastest<.40,`gently: ${fastest.toFixed(2)} m/s`);assert.ok(wander<.03,`then it only hovers: ${wander.toFixed(3)} m/s`);
});
for(const who of ['milo','curtis'])test(`${who}: his brows draw together and up, his eyes stay where they are, and the look comes off again`,()=>{
  const head=crewHead(who),{face,eyes}=head.userData,list=face.morphTargetInfluences,wear=giveWorry(head),shapes=face.geometry.morphAttributes.position,at=shapes.findIndex(a=>a.name==='worry');
  assert.ok(at>=3);assert.equal(face.morphTargetInfluences,list,'the outline goes on sharing his weights');assert.equal(list.length,shapes.length);assert.equal(face.geometry.morphAttributes.normal.length,shapes.length);
  assert.equal(giveWorry(head)&&shapes.filter(a=>a.name==='worry').length,1,'given once');
  wear(.7);assert.equal(list[at],.7);assert.equal(list[1],0);wear(0);assert.equal(list[at],0);
  const p=face.geometry.attributes.position,d=shapes[at],mm=55;let most=0,up=0,inward=0,n=0;
  for(let i=0;i<p.count;i++){
    const move=Math.hypot(d.getX(i),d.getY(i),d.getZ(i))*mm;assert.ok(Number.isFinite(move));most=Math.max(most,move);
    for(const {position:{x,y,z}}of eyes){
      const side=Math.sign(x),across=(p.getX(i)-x)*side,above=p.getY(i)-y;
      if(p.getZ(i)>z+.1&&Math.abs(across)<.3&&above>-.08&&above<.12)assert.ok(move<.7,`the opening of the eye moves ${move.toFixed(1)} mm`);
      if(p.getZ(i)>z+.2&&Math.abs(across+.34)<.08&&Math.abs(above-.32)<.08){up+=d.getY(i)*mm;inward-=d.getX(i)*side*mm;n++;}
    }
    if(p.getY(i)<-.3||p.getZ(i)<0)assert.equal(move,0,'nothing but the face');
  }
  assert.ok(most>1.5&&most<6,`at most ${most.toFixed(1)} mm`);assert.ok(n>4&&up/n>.8&&inward/n>.8,`the inner ends go up ${(up/n).toFixed(1)} and in ${(inward/n).toFixed(1)} mm`);
});
