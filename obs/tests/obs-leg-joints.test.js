import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {character,MILO_MOTIONS,curtisMotions} from './support/arm-motions.js';
import {legExcess,measureLeg} from './support/legs.js';
import {solveHingeLeg,solveStandingLeg} from '../src/obs/leg-ik.js';

test('a leg reaches its target with the knee as a pure hinge, whichever way it points',()=>{
  const rig=character().userData.legs[0],{leg,knee,boot}=rig,at=()=>boot.position.clone().applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(leg.quaternion).add(leg.position);
  for(let i=0;i<400;i++){
    const a=i*2.4,target=leg.position.clone().add(new Vector3(.3*Math.sin(a),-.3-.45*((i*.618)%1),.35*Math.cos(a*1.7))),pole=new Vector3(.5*Math.sin(i),.3*Math.cos(i*.7),1);
    assert.equal(solveHingeLeg(rig,target,pole),0);
    assert(at().distanceTo(target)<1e-9,'the ankle is where it should be');
    assert(Math.abs(knee.quaternion.y)<1e-12&&Math.abs(knee.quaternion.z)<1e-12,'the knee only bends fore and aft');
    assert(knee.rotation.x>=0,'and never backwards');
    const joint=knee.position.clone().applyQuaternion(leg.quaternion),axis=target.clone().sub(leg.position).normalize();
    assert(joint.dot(pole.clone().addScaledVector(axis,-pole.dot(axis)))>=-1e-9,'it points the way it was asked to');
  }
});

test('a heel comes up off the toe, without a jerk, when the shin leans further than an ankle folds',()=>{
  const rig=character().userData.legs[0],flat=new Quaternion(),toe=()=>new Vector3(0,-.107,.183).applyQuaternion(rig.boot.quaternion).add(rig.boot.position).applyQuaternion(rig.knee.quaternion).add(rig.knee.position).applyQuaternion(rig.leg.quaternion).add(rig.leg.position);
  let last=null,lifted=0;
  for(let i=0;i<=200;i++){
    const ankle=rig.leg.position.clone().add(new Vector3(0,-.8+.5*i/200,-.02));solveStandingLeg(rig,ankle,flat,new Vector3(0,0,1));
    assert(toe().distanceTo(ankle.clone().add(new Vector3(0,-.107,.183)))<1e-9,'the toe stays where it stood');
    const foot=measureLeg(rig).ankle;assert(foot>-40,`the ankle folds ${foot.toFixed(0)} degrees`);
    const way=rig.leg.quaternion.clone().multiply(rig.knee.quaternion).multiply(rig.boot.quaternion);lifted=way.angleTo(flat);
    if(last)assert(way.angleTo(last)<.03,'the heel does not jump');last=way;
  }
  assert(lifted>.3,'deep down the heel is up');
});

// Degrees past what a leg can do that are left where a man really squats down on his toes or steps
// round a corner: weight on a bent ankle takes it some ten degrees further than a hanging foot.
const LEFT_OVER={knee:0,sideways:.01,out:0,across:0,turn:7,hip:4,ankle:13,roll:4},HIGH_STEP={...LEFT_OVER,hip:20}; // (Curtis leaves by the ceiling: his first rung is 75 cm up)
const root=character(),dt=1/30;
const check=(name,frames,left=LEFT_OVER)=>{for(const t of frames)for(const rig of root.userData.legs)for(const [joint,past]of Object.entries(legExcess(rig)))assert(past<=left[joint],`${name} at ${t.toFixed(2)} s: ${joint} ${past.toFixed(1)} degrees past what a leg can do`);};
for(const name of Object.keys(MILO_MOTIONS))if(!/grooming/.test(name))test(`Milo, ${name}: knees are hinges and no hip or ankle is wrung`,()=>check(name,MILO_MOTIONS[name](root,dt)));
test('Curtis: knees are hinges and no hip or ankle is wrung',()=>{for(const [name,frames]of curtisMotions(root,dt))check(name,frames,name==='curtis, climb out'?HIGH_STEP:LEFT_OVER);});

test('he walks on his leg, not on bent knees: the one that carries him is all but straight',()=>{
  // Measured walking: 10 to 20 degrees as the weight comes on, nearly straight after that, 60 to 70 in the swing.
  const knees=root.userData.legs.map(()=>[]),low=root.userData.legs.map(()=>[]),at=new Vector3();
  for(const t of MILO_MOTIONS.walk(root,1/60)){
    root.updateMatrixWorld(true);if(t<.5)continue;
    root.userData.legs.forEach(({knee,boot},i)=>{knees[i].push(knee.rotation.x*180/Math.PI-1.75);low[i].push(Math.min(...[-.098,.183].map(z=>boot.localToWorld(at.set(0,-.107,z)).y-root.position.y)));});
  }
  knees.forEach((bend,i)=>{
    const flat=bend.filter((_,k)=>low[i][k]<.012&&low[1-i][k]>.02); // (alone on this foot)
    assert(flat.length>20);const mean=flat.reduce((a,b)=>a+b,0)/flat.length;
    assert(mean<17,`he stands on a knee bent by ${mean.toFixed(0)} degrees`);assert(Math.max(...flat)<27&&Math.min(...flat)>4,`${Math.min(...flat).toFixed(0)} to ${Math.max(...flat).toFixed(0)}`);
    assert(Math.max(...bend)>58&&Math.max(...bend)<75,'and bends it to swing it through');
  });
});
