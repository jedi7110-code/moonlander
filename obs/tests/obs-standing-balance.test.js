import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {character} from './support/arm-motions.js';
import {posedPoints} from './support/clothes.js';
import {animateMilo} from '../src/obs/characters.js';
import {MiloWalker} from '../src/obs/milo-gait.js';

const V=()=>new Vector3(),dt=1/60;
// A figure in the cabin: standing true, or (as he was before) false for the plain pose.
function crew(standing){
  const root=character(),u=root.userData;let time=0;root.rotation.y=0;
  const pose=(more={})=>{time+=dt;animateMilo(root,{moving:false,climbing:false,facing:1,walkYaw:0,action:null,time,dt,gait:null,standing,...more});root.updateMatrixWorld(true);};
  const at=o=>o.getWorldPosition(V()),feet=()=>u.legs.map(({boot})=>at(boot));
  return {root,u,pose,at,feet};
}
// How far the middle of the whole body, taken as equally heavy throughout, lies before the ankles (m).
function lead({root,u,feet}){
  const skin=u.bodySkin,index=(skin.userData.wholeBody??skin.geometry.index).array,p=posedPoints(skin),mid=V(),x=V();let size=0;
  for(let i=0;i<index.length;i+=3){const a=p[index[i]],b=p[index[i+1]],c=p[index[i+2]],v=a.dot(x.crossVectors(b,c))/6;size+=v;mid.addScaledVector(a.clone().add(b).add(c),v/4);}
  root.worldToLocal(mid.divideScalar(size));return mid.z-feet().reduce((s,f)=>s+root.worldToLocal(f).z,0)/2;
}

test('standing about the cabin his weight is over the middle of his feet, which stay where they were',()=>{
  const plain=crew(false),him=crew(true);
  for(let i=0;i<90;i++){plain.pose();him.pose();}
  const ahead=lead(him);assert.ok(ahead>.030&&ahead<.060,`${(ahead*100).toFixed(1)} cm before the ankles`);
  assert.ok(lead(plain)<0,'the plain pose alone has it behind them');
  him.feet().forEach((foot,i)=>assert.ok(foot.distanceTo(plain.feet()[i])<.001,`the foot moved ${(foot.distanceTo(plain.feet()[i])*1000).toFixed(1)} mm`));
  // the head stays level, and the arms on their shoulders
  assert.ok(him.u.head.quaternion.angleTo(plain.u.head.quaternion)<1e-6);
});

test('he comes forward and goes back over a moment, and turns on the spot on the same feet',()=>{
  const plain=crew(false),him=crew(true),hips=()=>him.at(him.u.body);
  for(let i=0;i<30;i++){plain.pose();him.pose();}
  let last=hips(),fastest=0;
  const go=(n,more)=>{for(let i=0;i<n;i++){plain.pose({...more,standing:false});him.pose(more);const now=hips();fastest=Math.max(fastest,now.distanceTo(last)/dt);last=now;}};
  go(70,{standing:false});assert.ok(him.u.standingBalance===0);
  go(100,{});assert.ok(him.u.standingBalance===1);assert.ok(fastest<.25,`${fastest.toFixed(2)} m/s`);
  let apart=0,turned=0;
  for(let i=0;i<240;i++){
    go(1,{waiting:true,walkYaw:Math.PI/2});turned=him.root.rotation.y;
    him.feet().forEach((foot,k)=>apart=Math.max(apart,foot.distanceTo(plain.feet()[k])));
  }
  assert.ok(Math.abs(turned-Math.PI/2)<.02,'he has turned');assert.ok(apart<.004,`feet ${(apart*1000).toFixed(1)} mm from where the turn puts them`);
});

test('setting off, the hips do not draw back first, and no joint is hurried',()=>{
  const walk=(standing,distance,first)=>{
    const him=crew(standing),{u,root}=him,joints=u.legs.flatMap(l=>[l.leg,l.knee,l.boot]);for(let i=0;i<60;i++)him.pose();
    const walker=MiloWalker.start(distance,54*.022,{first});let last=him.at(u.body),before=null,back=0,turn=0;
    for(let i=0;i<300;i++){
      if(!walker.done)walker.step(dt);const gait=walker.done?null:walker.pose;root.position.z=walker.x;him.pose({gait,moving:Boolean(gait)});
      const now=him.at(u.body),q=joints.map(j=>j.quaternion.clone());if(i<75)back=Math.min(back,(now.z-last.z)/dt);last=now;
      if(before)q.forEach((x,k)=>turn=Math.max(turn,x.angleTo(before[k])/dt));before=q;
    }
    return {back,turn,end:u.standingBalance};
  };
  for(const distance of [.5,1,2.5])for(const first of ['Left','Right']){
    const was=walk(false,distance,first),now=walk(true,distance,first),said=`${distance} m, ${first} first`;
    assert.ok(now.back>was.back-.02,`${said}: ${now.back.toFixed(3)} m/s, without ${was.back.toFixed(3)}`);
    assert.ok(now.turn<was.turn+.5,`${said}: ${now.turn.toFixed(1)} rad/s, without ${was.turn.toFixed(1)}`);assert.equal(now.end,1);
  }
});

test('a figure others pose, and one at work, is left as it is',()=>{
  const [plain,other]=[crew(undefined),crew(false)];for(let i=0;i<5;i++){plain.pose();other.pose();}
  for(const {body,chest}of [plain.u,other.u]){assert.equal(body.position.z,0);assert.equal(chest.rotation.x,0);}
});

test('with the extinguisher on his arms he never looks as if he went over backwards: bent forward, the hips over his feet, at every pace',async()=>{
  const {Footwork,Heading,twistChest}=await import('../src/obs/incident-footwork.js'),{holdExtinguisher}=await import('../src/obs/incident-extinguisher.js'),{applyLoungeSpine,updateMiloSpine}=await import('../src/obs/milo-spine.js');
  const {centreOfMass}=await import('./support/balance.js'),{animateMilo}=await import('../src/obs/characters.js'),{Object3D,Vector3}=await import('three'),{character}=await import('./support/arm-motions.js');
  const milo=character(),bottle=new Object3D(),at=o=>o.getWorldPosition(new Vector3()),middle=(a,b)=>at(a).add(at(b)).multiplyScalar(.5),{legs,arms,head}=milo.userData;
  // to and fro: getting up speed, running, stopping, backing off, stopping, short steps
  const plan=[[.4,0],[1.3,2.58],[.5,0],[1.2,-1.55],[.5,0],[.2,2.58],[.3,0],[.2,-1.55],[.4,0]];
  const feet=new Footwork(milo),means=new Map();let x=0,speed=0,t=0;
  for(const [seconds,to]of plan)for(let i=0;i<seconds*60;i++){
    t+=1/60;speed+=Math.max(-14/60,Math.min(12/60,to-speed));x+=speed/60;
    milo.position.set(x,0,1.52);milo.rotation.set(0,Math.PI/2,0);animateMilo(milo,{time:18,dt:0});
    const steps=feet.body(1/60);applyLoungeSpine(milo,steps.lean,steps.curl);twistChest(milo,steps.twist);updateMiloSpine(milo);feet.legs();holdExtinguisher(milo,bottle,{t:18,grab:1,held:true,drift:steps.drift});
    milo.updateMatrixWorld(true);bottle.updateMatrixWorld(true);if(t<.4)continue;
    const hips=middle(legs[0].leg,legs[1].leg),shoulders=middle(arms[0].arm,arms[1].arm),lean=Math.atan2(shoulders.x-hips.x,shoulders.y-hips.y)*180/Math.PI;
    assert(lean>11&&lean<30,`his trunk leans ${lean.toFixed(0)} degrees forward at ${t.toFixed(2)} s`);
    assert(at(head).x>hips.x+.10,`his head is behind his hips at ${t.toFixed(2)} s`);
    const down=feet.feet.filter(foot=>!foot.swing);if(!down.length)continue;
    const weight=centreOfMass(milo,[11,bottle.localToWorld(new Vector3(0,.32,0))]).x-down.reduce((sum,foot)=>sum+foot.at.x+.04,0)/down.length;
    const key=to>0?'runs':to<0?'backs off':'stands';(means.get(key)??means.set(key,[]).get(key)).push(weight);
  }
  for(const [key,list]of means){const mean=list.reduce((a,b)=>a+b,0)/list.length;assert(mean>.02&&mean<.24,`${key}: his weight is ${(100*mean).toFixed(0)} cm before the feet that carry him`);}
  assert.equal(means.size,3);
});

