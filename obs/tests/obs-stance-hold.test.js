// The foot he stands on stays where it came down as he walks into the stairs. Where the walk of the aisle goes over into the
// stairs' own it was dragged 0.11 m on and back again in 0.3 s, and 6 to 14 cm a step on the way to the first tread.
// So it does on the way out, up to 0.1 m a step before, and turned on the spot by sixty degrees.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Object3D,Quaternion,Scene,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {poseHumanTrip} from '../src/obs/human-stair-gait.js';
import {MiloWalker,cycleWalkState} from '../src/obs/milo-gait.js';
import {laneOnTrip,laneAhead} from '../src/obs/lane-walk.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {StanceHold,STANCE_HOLD} from '../src/obs/stance-hold.js';
import {CrewMotion} from '../src/obs/state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {actorWalkway} from '../src/obs/cabin-walkway.js';
import {CABIN_FLOOR_Y} from '../src/obs/layout.js';
import {HEIGHT} from '../src/obs/figure-size.js';
import {setFigureHeight} from '../src/obs/figure-scale.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {CurtisView} from '../src/obs/curtis-view.js';
import {CurtisRoutine} from '../src/obs/curtis-routine.js';

const dt=1/60,px=x=>700+x/.022,material=new MeshStandardMaterial(),create=()=>createMilo(new Proxy({},{get:()=>material}));
const reach=({leg,knee,boot})=>leg.getWorldPosition(new Vector3()).distanceTo(boot.getWorldPosition(new Vector3()))/(knee.position.length()+boot.position.length());
const SOLE=[[0,-.107,.175],[0,-.107,-.09]],soles=root=>root.userData.legs.map(({boot})=>SOLE.map(p=>boot.localToWorld(new Vector3(...p))));
const WAYS=[[0,1,-1],[1,0,-1],[1,2,-1],[2,1,-1],[1,2,1],[2,1,1]],STARTS=[1.6,2.13,2.77,3.45];   // floor, floor, which tower; m before the stairs

// Milo walks into a stair trip and on to its first flight, shown as the cabin's view shows him: the cabin goes on in steps of
// 1/60 s, and a picture is drawn hz times a second (main.js). look: called for every picture.
//   stall: so many steps in the one picture just before the hand-over; block: somebody stands before him on the stairs from there on (m), for
//   `seconds`; size: enlarged, as Curtis is
//   (block, below 0: so far before the end of the trip)
//   out: the other end of it, from the last tread to 1.2 m into the aisle, or 1 s after he has stopped; goal: m beside the stairs' end
//   where he is going; hold: he is held up in the aisle, so far from the stairs, for 1.5 s
function walkIn([from,to,side],before,look,{hz=60,stall=0,block=null,seconds=2.5,size=1,out=false,goal=2.4,hold=null}={}){
  const stairs=new CabinStairs({right:true,quickest:false}),a=new CrewMotion({floor:from,x:px(side*(11.9-before)),planned:true});a.stairs=stairs;
  a.goTo({floor:to,x:px(side*(11.9-goal))},()=>{});let trip=null;
  const root=create(),blend=new MiloPoseBlend(root),stance=new StanceHold(root),dt=1/hz;root.scale.setScalar(size);root.rotation.y=a.viewYaw=side*Math.PI/2;
  let left=0,time=0,waited=0,stalled=false,heldUp=0,stood=0;const other={};
  const step=()=>{
    const on=a.onStairs;
    if(block!==null&&on&&on.t>=(block<0?on.trip.length:0)+block&&waited<seconds){if(!waited)stairs.enter(other,'crew',on.trip,on.t+.62);waited+=1/60;if(waited>=seconds)stairs.leave(other);}
    const held=hold!==null&&trip&&!on&&(heldUp>0||a.gait?.x>=hold)&&heldUp<1.5;if(held)heldUp+=1/60;
    stairs.update(1/60);a.update(1/60,held);time+=1/60;
  };
  for(let n=0;n<40*hz;n++){
    let steps=0;left+=dt;while(left>=1/60-1e-9){step();left-=1/60;steps++;}
    // (a slow picture: right before the one in which the stairs take over)
    const seg=a.queue[0],near=stall&&!stalled&&seg?.type==='walk'&&a.queue[1]?.type==='stairs'&&Math.abs(seg.x-a.x)*.022<stall*.02+.005;
    if(near){stalled=true;while(steps<stall&&!a.poseSeam){step();steps++;}}
    const on=a.onStairs,lane=actorWalkway(a),f=on?.trip.frame(on.t);trip??=on?.trip;if(!out&&on&&on.t>on.trip.enterLength)return {waited,stalled};
    if(out&&trip&&!on&&(stood=a.gait?0:stood+dt,stood>1||a.gait?.x>1.2&&(hold===null||heldUp>=1.5)))return {waited,stalled,heldUp};
    // (on the flights he need not be shown)
    if(out&&(!trip||on&&on.t<trip.exitStart-.3)){a.viewYaw=f?.yaw??lane.yaw??a.facing*Math.PI/2;a.poseSeam=false;continue;}
    const span=near?steps/60:dt,passed=steps/60,waiting=Boolean(a.stairWaiting);
    stance.release();
    const pose={gait:a.walkPose,moving:a.busy,waiting:Boolean(a.turn)||waiting,climbing:false,facing:a.facing,walkYaw:f?.yaw??lane.yaw,action:null,time,dt:span,standing:!on&&!a.gait};
    root.position.set(f?.x??(a.x-700)*.022,f?.y??(870-a.y)*.016,f?.z??lane.z);let deck=null;
    if(on){const {handover}=poseHumanTrip(root,on.trip,on.t,time,{waiting,arrival:on.arrival,lane:ahead=>laneOnTrip(a,on,ahead),cabinPose:(walkDistance,walkStride,gait,walkYaw)=>animateMilo(root,{...pose,gait,walkYaw,walkDistance,walkStride})});if(handover<1&&!waiting)deck=f.y;}
    else animateMilo(root,pose);
    a.viewYaw=root.rotation.y;const seam=Boolean(a.poseSeam);if(seam){a.poseSeam=false;blend.begin({walking:true});}
    const walking=Boolean(on||a.gait);blend.apply(walking?passed:span,{detect:!on});root.updateMatrixWorld(true);
    // (as the walk alone has him: how far his legs reach, and a way back to it)
    const legs=root.userData.legs,walk=legs.map(reach),joints=legs.map(({leg,knee,boot})=>[leg,knee,boot].map(j=>j.quaternion.clone())),again=()=>legs.forEach(({leg,knee,boot},f)=>[leg,knee,boot].forEach((j,i)=>j.quaternion.copy(joints[f][i])));
    stance.apply(span,{floor:deck,walking,passed});root.updateMatrixWorld(true);
    if(out&&on&&on.t<trip.exitStart)continue;
    look({root,stance,on:on??(out&&a.gait?{}:null),actor:a,deck,walk,again,walking,waiting,seam,span,passed,steps,name:`${from} to ${to}${side>0?' (right)':''}, from ${before} m, ${hz} Hz, ${on?on.t.toFixed(2)+' m into the stairs':'in the aisle'}`});
  }
  assert.fail('he does not get to the stairs');
}
// how far the foot he stands on is dragged, step by step
function drags(most){
  let last=null,foot=-1,run=0;
  return ({root,on,name})=>{
    const now=soles(root);
    if(last&&on){
      // (of the two the one that moves less, and of its heel and toes likewise: it rolls from the one to the other)
      const moves=now.map((points,f)=>Math.min(...points.map((p,i)=>Math.hypot(p.x-last[f][i].x,p.z-last[f][i].z)))),f=moves[0]<moves[1]?0:1;
      if(f!==foot){foot=f;run=0;}run+=moves[f];
      assert.ok(run<most,`${name}: the foot he stands on is dragged ${(run*1000).toFixed(0)} mm`);
    }
    last=now;
  };
}

test('the foot he stands on stays where it is, from the aisle to the first tread',()=>{
  for(const way of WAYS)for(const before of STARTS)walkIn(way,before,drags(.035));
});

test('so it does on a quicker or a slower screen, and for a man of another size',()=>{
  // (before, up to 36 cm)
  for(const hz of [30,45,90,120,144])for(const way of WAYS)walkIn(way,2.77,drags(.035),{hz});
  for(const way of WAYS)walkIn(way,2.13,drags(.035),{size:1.038});
});

test('a picture that is slow to come just before the stairs take over does not throw him on',()=>{
  for(const stall of [2,3])for(const way of WAYS){
    let last=null,at=0;
    const {stalled}=walkIn(way,2.77,({root,on,seam,passed,name})=>{
      const body=root.userData.body.getWorldPosition(new Vector3());
      if(last&&on&&at++<4)assert.ok(body.distanceTo(last)<.02*passed*60+.02,`${name}: his body moves ${(body.distanceTo(last)*1000).toFixed(0)} mm in one picture`);
      last=body;
    },{stall});
    assert.ok(stalled);
  }
});

test('on the way out it stays where it is too, from the last tread to the aisle',()=>{
  // (before, up to 11 cm: held to 8 cm at most, and let go of where the trip ends)
  for(const way of WAYS)for(const before of STARTS)walkIn(way,before,drags(.038),{out:true});
  for(const hz of [30,45,90,120,144])for(const way of WAYS)walkIn(way,2.77,drags(.038),{out:true,hz});
  for(const way of WAYS)walkIn(way,2.13,drags(.038),{out:true,size:1.038});
  // (and where he stops as soon as he is off them, or goes on along the aisle)
  for(const goal of [.1,.6,5])for(const way of WAYS)walkIn(way,2.77,drags(.038),{out:true,goal});
});

test('the foot he has on the floor as he leaves the stairs stays there until he lifts it',()=>{
  // (the walk of the aisle, taking over in the middle of its stance, drew it on by 3 cm)
  let seen=0;
  for(const way of WAYS)for(const before of STARTS){
    let last=null,foot=null,slid=0;
    walkIn(way,before,({root,actor,name})=>{
      const now=soles(root),heights=now.map(points=>Math.min(...points.map(p=>p.y))-root.position.y);
      if(!actor.onStairs&&last){
        // (of the two the one behind: the other has just come down or is on its way)
        const forward=new Vector3(Math.sin(root.rotation.y),0,Math.cos(root.rotation.y));
        foot??=now[0][0].dot(forward)<now[1][0].dot(forward)?0:1;
        if(foot>=0&&heights[foot]>.017)foot=-1;
        if(foot>=0){seen++;slid+=Math.min(...now[foot].map((p,i)=>Math.hypot(p.x-last[foot][i].x,p.z-last[foot][i].z)));assert.ok(slid<.012,`${name}: it slides ${(slid*1000).toFixed(0)} mm`);}
      }
      last=now;
    },{out:true});
  }
  assert.ok(seen>100,`${seen} pictures of it`);
});

test('stopped just off the stairs he does not draw his feet over the floor',()=>{
  // (a foot still held as he stops never swings again, and was let go of on the floor: 3 to 4 cm, at every smoke beside the stairs)
  let stops=0;
  for(const way of WAYS)for(const before of [1.6,2.35,2.77])for(const o of [{goal:.2},{goal:.5},{goal:3,hold:.12},{goal:3,hold:.4}]){
    let last=null,slid=[0,0];
    walkIn(way,before,({root,actor,name})=>{
      const now=soles(root),stands=!actor.gait&&!actor.turn&&!actor.onStairs;
      if(!stands)slid=[0,0];
      else if(last){stops++;now.forEach((points,f)=>{slid[f]+=Math.min(...points.map((p,i)=>Math.hypot(p.x-last[f][i].x,p.z-last[f][i].z)));assert.ok(slid[f]<.012,`${name}, ${JSON.stringify(o)}: a foot slides ${(slid[f]*1000).toFixed(0)} mm as he stands`);});}
      last=now;
    },{out:true,...o});
  }
  assert.ok(stops>1000,`${stops} pictures of him standing`);
});

test('held up on the last of the floor he does not turn round at once as he goes on',()=>{
  // (standing he faced along the line, walking he faces where it goes: 16 degrees)
  let goes=0;
  for(const way of WAYS)for(const block of [.2,.35,.65,.8,-1.1,-.95,-.65]){
    let last=null;
    walkIn(way,2.45,({root,waiting,name})=>{
      const yaw=root.rotation.y;
      if(last&&last.waiting!==waiting){goes++;const turned=Math.abs(Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw)))*57.3;assert.ok(turned<4,`${name}: he turns ${turned.toFixed(1)} degrees as he ${waiting?'stops':'goes on'}`);}
      last={yaw,waiting};
    },{block,seconds:1.2,out:block<0});
  }
  assert.ok(goes>60,`${goes} stops and starts`);
});

test('neither his heel nor his knee nor his thigh jerks on the bends beside the stairs',()=>{
  // The heel, raised for a foot that is held, dropped at once as that swung (its speed changed by 5 m/s from one picture to the
  // next); a foot laid out along the bend beyond the leg's reach snapped the knee straight (30 rad/s); and the thigh, turned out
  // with a foot left behind, twisted back in within two pictures as that swung (14 degrees in one).
  for(const out of [false,true])for(const way of WAYS)for(let before=1.1;before<3.6;before+=.31){
    let last=null,was=null;
    walkIn(way,before,({root,on,name})=>{
      if(!on){last=was=null;return;}
      const heels=soles(root).map(([,heel])=>heel),thighs=root.userData.legs.map(({leg})=>leg.quaternion.clone()),knees=root.userData.legs.map(({knee})=>knee.quaternion.clone());
      const now=last&&{heels:heels.map((p,f)=>p.clone().sub(last.heels[f]).divideScalar(dt)),knees:knees.map((q,f)=>2*(Math.acos(Math.min(1,Math.abs(q.w)))-Math.acos(Math.min(1,Math.abs(last.knees[f].w))))/dt)};
      if(now&&was)for(const f of [0,1]){
        const heel=now.heels[f].distanceTo(was.heels[f]),knee=Math.abs(now.knees[f]-was.knees[f]);
        assert.ok(heel<3.8,`${name}: the heel's speed changes by ${heel.toFixed(1)} m/s at once`);
        assert.ok(knee<24,`${name}: the knee's by ${knee.toFixed(0)} rad/s`);
      }
      if(out&&last)thighs.forEach((q,f)=>assert.ok(q.angleTo(last.thighs[f])*57.3<9,`${name}: a thigh turns ${(q.angleTo(last.thighs[f])*57.3).toFixed(1)} degrees in one picture`));
      last={heels,knees,thighs};was=now;
    },{out});
  }
});

test('the foot he stands on comes down the way he goes, and does not turn under him where that bends',()=>{
  // (before, the feet of the aisle's walk were laid out from the body and turned with it, by up to 65 degrees)
  for(const out of [false,true])for(const way of WAYS)for(const before of STARTS){
    const stood=[null,null];let last=null;
    walkIn(way,before,({root,on,name})=>{
      const now=soles(root),floor=Math.min(...now.flat().map(p=>p.y));
      if(last&&on)now.forEach(([toe,heel],f)=>{
        const moves=Math.min(...now[f].map((p,i)=>Math.hypot(p.x-last[f][i].x,p.z-last[f][i].z)))/dt,yaw=Math.atan2(toe.x-heel.x,toe.z-heel.z);
        // (as long as the whole sole is near the floor: as his heel comes up he turns on his toes)
        if(moves>.45||Math.max(toe.y,heel.y)>floor+.03){stood[f]=null;return;}
        stood[f]??=yaw;const turned=Math.abs(Math.atan2(Math.sin(yaw-stood[f]),Math.cos(yaw-stood[f])))*57.3;
        assert.ok(turned<22,`${name}: it turns ${turned.toFixed(0)} degrees on the floor`);
      });
      last=now;
    },{out});
  }
});

test('his body does not jump round where the stairs hand him back to the aisle',()=>{
  // (up on LEVEL 1 the aisle bends out behind the pilots' chairs right there: ten degrees in one picture)
  for(const way of WAYS)for(const before of STARTS){
    let last=null;
    walkIn(way,before,({root,name})=>{
      const yaw=root.rotation.y,turned=last===null?0:Math.abs(Math.atan2(Math.sin(yaw-last),Math.cos(yaw-last)))*57.3;last=yaw;
      assert.ok(turned<4,`${name}: he turns ${turned.toFixed(1)} degrees in one picture`);
    },{out:true,goal:5});
  }
});

test('the lane he is laid along is one line across both ends of a trip',()=>{
  for(const [from,to,side] of WAYS){
    const stairs=new CabinStairs({right:true,quickest:false}),a=new CrewMotion({floor:from,x:px(side*9.5),planned:true});a.stairs=stairs;a.goTo({floor:to,x:px(side*7)},()=>{});a.viewYaw=side*Math.PI/2;
    let on=null,seen=false;
    for(let n=0;n<40*60&&!(seen&&!a.onStairs);n++){stairs.update(1/60);a.update(1/60);if(a.onStairs){on={trip:a.onStairs.trip,t:a.onStairs.trip.length};seen=true;}}
    assert.ok(seen&&a.gait);
    for(let ahead=-.5;ahead<=.5;ahead+=.05){
      const trip=laneOnTrip(a,on,ahead),aisle=laneAhead(a,ahead);
      assert.ok(Math.hypot(trip.x-aisle.x,trip.z-aisle.z)<2e-3&&Math.abs(Math.sin(trip.yaw-aisle.yaw))<.01,`${from} to ${to}, ${ahead.toFixed(2)} m on: ${JSON.stringify([trip,aisle])}`);
    }
  }
});

test('a walk that is planned anew out of the plain cycle goes on from the very pose of it',()=>{
  // (his feet jumped 9 mm to the side)
  for(let u=19;u<20;u+=.01)for(const stride of [.9,1]){
    const cycle=cycleWalkState(u,stride).feet,walk=MiloWalker.resume(u,5,.95,{stride,clean:true}).pose.feet;
    for(const foot of ['Left','Right'])for(const key of ['x','z','lift','pitch','turnout','stride'])assert.ok(Math.abs(cycle[foot][key]-walk[foot][key])<1e-6,`${foot} ${key} at ${u.toFixed(2)}: ${cycle[foot][key]} and ${walk[foot][key]}`);
  }
});

test('waiting on the last of the floor he stands on flat feet',()=>{
  const tipped=root=>root.userData.legs.map(({boot})=>{const toe=new Vector3(0,0,1).applyQuaternion(boot.getWorldQuaternion(new Quaternion()));return Math.abs(Math.asin(toe.y))*57.3;});
  let waits=0;
  for(const way of WAYS)for(const before of [2.13,2.77])for(const block of [.3,.5,.55,.6,.7]){
    let calm=0,worst=0;
    walkIn(way,before,({root,waiting})=>{calm=waiting?calm+1:0;if(calm>90){waits++;worst=Math.max(worst,...tipped(root));}},{block});
    // (he may be stopped with a heel still 30 degrees up, held or not)
    assert.ok(worst<35,`${way}, from ${before} m, stopped at ${block} m: a boot tipped by ${worst.toFixed(0)} degrees`);
  }
  assert.ok(waits>500,`${waits} pictures of him waiting`);
});

test('held so, his legs move no quicker than in the walk, and are never stretched straight for it',()=>{
  // (beside him, on a bend, a heel that is well up already does not bring the ankle nearer: raised all the same, it jumped 25 degrees)
  for(const out of [false,true])for(const way of WAYS)for(const before of STARTS){
    let last=null;
    walkIn(way,before,({root,stance,on,walk,name})=>{
      const now=root.userData.legs.map(({leg,knee,boot})=>[leg,knee,boot].map(j=>j.quaternion.clone()));
      // (17.6 rad/s: the quickest knee of the walk before)
      if(last&&on)now.forEach((joints,f)=>joints.forEach((q,i)=>assert.ok(q.angleTo(last[f][i])/dt<17.6,`${name}: ${['thigh','knee','ankle'][i]} ${(q.angleTo(last[f][i])/dt).toFixed(1)} rad/s`)));
      last=now;
      stance.feet.forEach(({rig,apart},f)=>{
        assert.ok(apart.length()<=STANCE_HOLD.most+1e-9);
        assert.ok(reach(rig)<Math.max(walk[f],STANCE_HOLD.reach)+1e-3,`${name}: the leg is stretched to ${(reach(rig)*100).toFixed(1)} %, in the walk to ${(walk[f]*100).toFixed(1)} %`);
      });
    },{out});
  }
});

test('drawn again without time passing he stands the same, and off the stairs nothing is left of it',()=>{
  let held=0;
  for(const way of WAYS)walkIn(way,2.77,({root,stance,deck,walking,again})=>{
    if(deck===null||Math.max(...stance.feet.map(f=>f.apart.length()))<.01)return;held++;
    const shown=soles(root);again();stance.apply(0,{floor:deck,walking,passed:0});root.updateMatrixWorld(true);
    soles(root).forEach((points,f)=>points.forEach((p,i)=>assert.ok(p.distanceTo(shown[f][i])<1e-4)));
  });
  assert.ok(held>40,`${held} pictures with a foot held`);
  const root=create(),stance=new StanceHold(root),pose=()=>animateMilo(root,{moving:false,waiting:false,climbing:false,facing:1,action:null,time:0,dt,standing:true});
  pose();root.updateMatrixWorld(true);const stood=soles(root);stance.feet[0].apart.set(.05,0,0);
  for(let i=0;i<120;i++){pose();stance.apply(dt);}
  root.updateMatrixWorld(true);soles(root).forEach((points,f)=>points.forEach((p,i)=>assert.ok(p.distanceTo(stood[f][i])<2e-3)));
});

test('Curtis, as the cabin shows him, keeps his feet where they come down',async()=>{
  const body=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));await loadMiloBody(`data:application/json;base64,${body.toString('base64')}`);
  for(const [from,to] of [[1,0],[0,1]])for(const before of [2.05,2.75]){
    const scene=new Scene(),root=createMilo(new Proxy({},{get:(kept,key)=>kept[key]??=new MeshStandardMaterial()}));scene.add(root);
    const stairs=new CabinStairs({right:true,quickest:false}),r=new CurtisRoutine({planned:true,random:()=>.5,firstDelay:1e9});r.ready=r.active=true;r.stairs=stairs;
    r.position={x:-(11.9-before),y:CABIN_FLOOR_Y[from],z:.78};r.yaw=r.viewYaw=-Math.PI/2;r.steps=[];r.changeDeck(from,to,-8);r.aisleTo(-8,to);r.hold('window',5);
    const view=new CurtisView(setFigureHeight(root,HEIGHT.curtis),{scene,ship:{coffeeMug:new Object3D()},width:1200,height:800});view.toon={update(){},dispose(){}};root.rotation.y=r.yaw;
    const drag=drags(.02);let last=null,trip=null,seen=0;const stood=[null,null];
    while(r.time<40){
      stairs.update(dt);r.update(dt,{});const s=r.step,on=s?.kind==='stairs'&&s.entered?s:null;trip??=on?.trip;
      if(on&&on.t>trip.enterLength+.5&&on.t<trip.exitStart-.5){view.stance?.reset();view.poseBlend?.reset();view.shownAt=r.time;root.rotation.y=r.viewYaw=trip.frame(on.t).yaw;last=null;drag({root,on:null});continue;}
      view.render(r,dt,{});root.updateMatrixWorld(true);if(!trip)continue;
      const off=!on&&r.gait?.x;if(!on&&!(off<1))break;
      const floor=on&&(on.t<trip.enterLength||on.t>=trip.exitStart)||!on,name=`Curtis ${from} to ${to}, from ${before} m, ${on?on.t.toFixed(2):'off the stairs '+off.toFixed(2)} m`;
      drag({root,on:floor&&on,name});if(!floor){last=null;stood[0]=stood[1]=null;continue;}seen++;
      const now=soles(root),yaw=root.rotation.y;
      if(last){
        assert.ok(Math.abs(Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw)))*57.3<4,`${name}: he turns at once`);
        now.forEach(([toe,heel],f)=>{
          const moves=Math.min(...now[f].map((p,i)=>Math.hypot(p.x-last.now[f][i].x,p.z-last.now[f][i].z)))/dt,way=Math.atan2(toe.x-heel.x,toe.z-heel.z);
          if(moves>.45||Math.max(toe.y,heel.y)>Math.min(...now.flat().map(p=>p.y))+.03){stood[f]=null;return;}
          stood[f]??=way;const turned=Math.abs(Math.atan2(Math.sin(way-stood[f]),Math.cos(way-stood[f])))*57.3;assert.ok(turned<22,`${name}: his foot turns ${turned.toFixed(0)} degrees on the floor`);
        });
      }
      last={now,yaw};
    }
    assert.ok(seen>200,`${seen} pictures of him beside the stairs`);
  }
});

test('both men are shown so in the cabin',()=>{
  for(const [file,stance] of [['view.js','miloStance'],['curtis-view.js','stance']]){
    const source=readFileSync(new URL(`../src/obs/${file}`,import.meta.url),'utf8');
    assert.match(source,/begin\(\{walking:true\}\)/,file);assert.match(source,new RegExp(`this\\.${stance}\\.apply\\([^;]*floor:deck[^;]*passed`),file);assert.match(source,new RegExp(`this\\.${stance}\\?\\.release\\(\\)`),file);
    // (Curtis is shown above; Milo's view needs a screen)
    assert.match(source,/cabinPose:\(walkDistance,walkStride,gait,walkYaw\)=>animateMilo\([^;]*Pose,gait,walkYaw,/,file);
    assert.match(source,/if\(handover<1&&![a-zA-Z.]*[wW]aiting\)deck=/,file);
    if(file==='view.js')assert.match(source,/lane:ahead=>laneOnTrip\(actor,stairTrip,ahead\)/);
  }
});
