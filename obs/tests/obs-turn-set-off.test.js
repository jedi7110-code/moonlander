// He sets off another way than he faces (studies/milo/turn-research.md), measured on the posed figure as the cabin shows it. His
// second boot went 5 cm through the one he stood on, his foot 7 cm through the deck where the stairs were near, and on walks
// of a single step his pelvis jumped: nothing looked at the figure itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {StanceHold} from '../src/obs/stance-hold.js';
import {CrewMotion} from '../src/obs/state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {actorWalkway} from '../src/obs/cabin-walkway.js';
import {laneAhead,laneFacing} from '../src/obs/lane-walk.js';
import {legExcess} from './support/legs.js';
import {bootsOverlap} from './support/boots-apart.js';

const dt=1/60,DEG=180/Math.PI,px=x=>700+x/.022,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),material=new MeshStandardMaterial();
const SOLE=[[-.04,-.107,-.09],[.04,-.107,-.09],[-.055,-.107,.105],[.055,-.107,.105],[-.02,-.107,.175],[.02,-.107,.175]];

// Milo at x on a floor, facing `turn` (rad) short of the way to `to`; seconds: how long he is watched. Ends as the stairs take over.
//   then: a farther goal {to, at}, given so many seconds after he was sent off; yaw: he faces that way, whatever his way is
function setOff({floor=2,x=-8,turn,to,toFloor=floor,stairs=null,seconds,then=null,yaw=null,drag=.06,past=8},name){
  const a=new CrewMotion({floor,x:px(x),planned:true}),root=createMilo(new Proxy({},{get:()=>material})),blend=new MiloPoseBlend(root),stance=new StanceHold(root);
  if(stairs)a.stairs=stairs;
  a.gaitDirection=a.facing=Math.sign(to-x)||-1;const way=laneFacing(ahead=>laneAhead(a,ahead));root.rotation.y=a.viewYaw=yaw??way-turn;turn??=way-yaw;
  const worst={boots:0,low:Infinity,drag:0,past:0,joint:'',jump:0,jerk:0};let last=null,pace=null,time=0;const run=[0,0],order={};
  for(let i=0;i<seconds*60;i++){
    if(i===12)a.goTo({floor:toFloor,x:px(to)},()=>{});
    if(then&&i===12+Math.round(then.at*60))a.goTo({floor,x:px(then.to)},()=>{});
    stairs?.update(dt);a.update(dt);time+=dt;if(a.onStairs)break;
    stance.release();const lane=actorWalkway(a),ground=(870-a.y)*.016;root.position.set((a.x-700)*.022,ground,lane.z);
    animateMilo(root,{gait:a.walkPose,moving:a.busy,waiting:Boolean(a.turn),climbing:false,facing:a.facing,walkYaw:lane.yaw,action:null,time,dt,standing:true});
    a.viewYaw=root.rotation.y;blend.apply(dt);stance.apply(dt,{floor:null,walking:Boolean(a.gait),passed:dt});root.updateMatrixWorld(true);
    const feet=root.userData.legs.map(leg=>{
      const f=new Vector3(0,0,1).applyQuaternion(leg.boot.getWorldQuaternion(new Quaternion()));
      for(const [joint,past]of Object.entries(legExcess(leg)))if(past>worst.past){worst.past=past;worst.joint=`${joint} at ${time.toFixed(2)} s`;}
      return {points:SOLE.map(p=>leg.boot.localToWorld(new Vector3(...p))),yaw:Math.atan2(f.x,f.z)};
    });
    worst.boots=Math.max(worst.boots,bootsOverlap(root));
    const pelvis=root.userData.body.localToWorld(new Vector3(0,.97,0));
    feet.forEach(({points},f)=>{
      worst.low=Math.min(worst.low,...points.map(p=>p.y-ground));
      // (how far the foot he stands on is pushed over the floor: every point of its sole at least so far)
      if(last&&a.gait){const moved=points.map((p,k)=>Math.hypot(p.x-last.feet[f].points[k].x,p.z-last.feet[f].points[k].z)),other=last.feet[1-f].points.map((p,k)=>p.distanceTo(feet[1-f].points[k]));
        if(Math.min(...moved)<=Math.min(...other)){run[f]+=Math.min(...moved);run[1-f]=0;worst.drag=Math.max(worst.drag,run[f]);}}
    });
    // (how much the speed of its toes and heel changes from one picture to the next)
    const now=last&&feet.map(({points},f)=>[4,0].map(k=>points[k].clone().sub(last.feet[f].points[k]).divideScalar(dt)));
    if(now&&pace)now.forEach((ends,f)=>ends.forEach((v,k)=>{worst.jerk=Math.max(worst.jerk,v.distanceTo(pace[f][k]));}));pace=now;
    if(last)worst.jump=Math.max(worst.jump,pelvis.distanceTo(last.pelvis)/dt);
    // who comes round first: past a quarter of the way
    const share=yaw=>Math.abs(wrap(yaw-(way-turn)))/Math.abs(turn),inner=turn>0?1:0,legs=root.userData.legs,at=side=>legs.findIndex(l=>l.side===(side?1:-1));
    if(share(feet[at(inner)].yaw)>.4)order.inside??=time;if(share(root.rotation.y)>.4)order.body??=time;if(share(feet[at(1-inner)].yaw)>.4)order.other??=time;
    last={feet,pelvis};
  }
  const mm=v=>`${(v*1000).toFixed(0)} mm`;
  assert.ok(worst.boots<.004,`${name}: one boot stands ${mm(worst.boots)} in the other`);
  assert.ok(worst.low>-.003,`${name}: a sole is ${mm(-worst.low)} under the deck`);
  assert.ok(worst.drag<drag,`${name}: the foot he stands on is pushed ${mm(worst.drag)}`);
  assert.ok(worst.past<past,`${name}: ${worst.joint}, ${worst.past.toFixed(1)} degrees past what a leg can do`);
  assert.ok(worst.jump<1.75,`${name}: his pelvis moves at ${worst.jump.toFixed(1)} m/s`);
  assert.ok(worst.jerk<(stairs||floor===0?4:3),`${name}: a foot's speed changes by ${worst.jerk.toFixed(1)} m/s at once`);
  return {actor:a,root,order,way};
}

for(const [part,turns]of [['a quarter turn and less',[30,60,90]],['more than a quarter',[110,135,-120]],['right about',[160,180,-179]]])
  test(`setting off turning, ${part}: boots clear of each other and the deck, the foot he stands on stays, no joint past its range`,()=>{
    for(const degrees of turns)for(const distance of [.36,.5,.8,3]){
      const name=`${degrees} degrees, ${distance} m to go`,{actor,root,order,way}=setOff({turn:degrees/DEG,to:-8+distance,seconds:2.4+distance*1.1+Math.abs(degrees)/90},name);
      assert.ok(!actor.busy||distance>2,`${name}: he is there`);assert.ok(Math.abs(wrap(root.rotation.y-way))<.01,`${name}: and faces the way he went`);
      if(Math.abs(degrees)>=90&&distance>.45)assert.ok(order.inside<order.body&&order.body<order.other,`${name}: the inside foot, the body, the other foot: ${JSON.stringify(order)}`);
    }
  });

test('so on the bend behind the pilots\' chairs, and into the stairs from close by',()=>{
  for(const degrees of [90,170,-90,-170])setOff({floor:0,x:-6.6,turn:degrees/DEG,to:-4.1,seconds:3.6},`the bend, ${degrees} degrees`);
  for(const off of [.3,1.2,1.8])for(const degrees of [60,-99,170]){
    const stairs=new CabinStairs({right:true}),from=stairs.trip(1,0,-8,-8).from.x;
    setOff({floor:1,x:from+off,turn:degrees/DEG,to:from+off,toFloor:0,stairs,seconds:5},`${off} m before the stairs, ${degrees} degrees`);
  }
});

test('given a farther goal while he still comes round, his steps stay as short as they were; and he does not turn into a bend he only sees ahead',()=>{
  // (the next step was planned at full length: the foot he stood on went 18 to 25 cm along)
  for(const degrees of [100,150,-170])for(const at of [.4,.7,1])setOff({turn:degrees/DEG,to:-5.5,then:{to:-1,at},seconds:4},`${degrees} degrees, a farther goal ${at} s on`);
  // (LEVEL 2, beside the lounge table: all but in line with the aisle there, he took the bend for a turn of 35 degrees; the bend itself asks a lot of his ankle, turning or not)
  for(const yaw of [86,80,95])setOff({floor:1,x:6.9,yaw:yaw/DEG,to:7.24,seconds:3.2,drag:.08,past:16},`beside the table, facing ${yaw} degrees`);
});
