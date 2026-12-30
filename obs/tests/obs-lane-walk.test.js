// The foot he stands on stays where it is: round the bends of the aisles, and however suddenly he has to stop.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {CrewMotion} from '../src/obs/state.js';
import {MiloWalker} from '../src/obs/milo-gait.js';
import {laneAhead} from '../src/obs/lane-walk.js';
import {actorWalkway,CONSOLE_PASSAGE,LOUNGE_TABLE_PASSAGE} from '../src/obs/cabin-walkway.js';
import {DECK,LADDER_WAY} from '../src/obs/layout.js';
import {angleDelta} from '../src/obs/heading.js';

const HZ=60,material=new MeshStandardMaterial(),create=()=>createMilo(new Proxy({},{get:()=>material}));
const SOLE=[[0,-.107,.175],[0,-.107,-.09]],px=x=>700+x/.022;
const soles=root=>{root.updateMatrixWorld(true);return root.userData.legs.map(({boot})=>SOLE.map(p=>boot.localToWorld(new Vector3(...p))));};
// How far (m) the sole is dragged over the floor while a foot is down, and how far of that backwards.
function drags(){
  let last=null;const run=[0,0],back=[0,0],most={slide:0,back:0};
  return {most,look(root){
    const now=soles(root),ahead=new Vector3(0,0,1).applyQuaternion(root.quaternion);
    if(last)for(const f of [0,1]){
      const k=now[f][0].y<now[f][1].y?0:1;if(now[f][k].y>=.012||last[f][k].y>=.012){run[f]=back[f]=0;continue;}
      const way=now[f][k].clone().sub(last[f][k]).setY(0);run[f]+=way.length();back[f]+=Math.max(0,-way.dot(ahead));
      most.slide=Math.max(most.slide,run[f]);most.back=Math.max(most.back,back[f]);
    }
    last=now;
  }};
}
// Milo walks from one place on a deck to another, shown as the cabin's view shows him.
function walk(floor,from,to,{access=false,ladderSide=0}={}){
  const actor=new CrewMotion({floor,x:px(from),planned:true}),root=create(),seen=drags(),turns=[];actor.loungeTableAccess=access;
  if(ladderSide){actor.x=px(from);actor.ladderSide=ladderSide;}
  root.rotation.y=actorWalkway({...actor,x:actor.x,floor,facing:Math.sign(to-from)}).yaw??Math.sign(to-from)*Math.PI/2;actor.viewYaw=root.rotation.y;
  actor.queue=[{type:'walk',x:px(to)}];let yaw=null;
  for(let i=0;i<HZ*30&&(actor.busy||!i);i++){
    actor.update(1/HZ);const lane=actorWalkway(actor),gait=actor.walkPose;root.position.set((actor.x-700)*.022,0,lane.z);
    animateMilo(root,{gait,moving:actor.busy,waiting:Boolean(actor.turn),climbing:false,facing:actor.facing,walkYaw:lane.yaw,action:null,time:0,dt:1/HZ,standing:!gait});
    actor.viewYaw=root.rotation.y;if(gait)seen.look(root);
    if(yaw!==null&&gait)turns.push(Math.abs(angleDelta(yaw,root.rotation.y))*HZ);yaw=root.rotation.y;
  }
  assert.ok(Math.abs(actor.x-px(to))<1,'he gets there');return {...seen.most,turn:Math.max(...turns)};
}

test('round the bends the foot he stands on stays where it is, as on a straight aisle',()=>{
  const c=CONSOLE_PASSAGE,l=LOUNGE_TABLE_PASSAGE,straight=walk(DECK.LIFE_SUPPORT,-6,-1),most=straight.slide+.006;
  assert.ok(straight.slide<.050,`straight on: ${(straight.slide*1000).toFixed(0)} mm`);
  for(const [name,...way]of [
    ['away from the pilot\'s chair, to the right',c.floor,c.x,c.x+c.halfWidth+2.5],['away from it, to the left',c.floor,c.x,c.x-c.halfWidth-.5],['back to it',c.floor,c.x+c.halfWidth+2.5,c.x],
    ['past the lounge table',l.floor,l.x-l.halfWidth-1.2,l.x+l.halfWidth+1.2],['and back',l.floor,l.x+l.halfWidth+1.2,l.x-l.halfWidth-1.2],
    ['out from the ladder',DECK.OPERATIONS,.02,LADDER_WAY.outer+2,{ladderSide:1}],
  ]){
    const [floor]=way,{slide,turn}=walk(...way);
    assert.ok(slide<most,`${name}: a foot is dragged ${(slide*1000).toFixed(0)} mm`);assert.ok(turn<(floor===l.floor?5:2),`${name}: he turns at ${turn.toFixed(1)} rad/s`);
  }
});

test('the lane ahead is the lane he will be on',()=>{
  for(const [floor,x,facing]of [[CONSOLE_PASSAGE.floor,-6.4,1],[CONSOLE_PASSAGE.floor,-5.6,-1],[LOUNGE_TABLE_PASSAGE.floor,LOUNGE_TABLE_PASSAGE.x-1.4,1]]){
    const actor=new CrewMotion({floor,x:px(x),planned:true});actor.facing=actor.gaitDirection=facing;
    const seen=[.2,.5,.8].map(ahead=>[ahead,laneAhead(actor,ahead)]);let gone=0;
    for(const [ahead,place]of seen){while(gone<ahead-1e-9){actor.moveAlong(.01,facing);gone+=.01;}
      assert.ok(Math.hypot(place.x-(actor.x-700)*.022,place.z-actorWalkway(actor).z)<.006,`${ahead} m on`);}
    const back=laneAhead(actor,-gone);assert.ok(Math.hypot(back.x-x,back.z-actorWalkway(actor,x).z)<.006,'and back again');
  }
});

test('stopped at any moment, he does not draw the foot under way back over the floor',()=>{
  const root=create();
  for(let at=.4;at<3.2;at+=.05){
    const walker=MiloWalker.start(9,1.188,{vary:1,clean:true}),seen=drags();let x=0,t=0;
    while(!walker.done&&t<9){
      t+=1/HZ;if(t>=at)walker.halt();x+=walker.step(1/HZ);root.position.set(x,0,0);root.rotation.y=Math.PI/2;
      animateMilo(root,{gait:walker.done?null:walker.pose,moving:false,climbing:false,facing:1,walkYaw:Math.PI/2,action:null,time:0,dt:1/HZ,standing:false});seen.look(root);
    }
    // (35 mm of it is any step's: the boot rolls off its toe; it was up to 240 mm)
    assert.ok(walker.done);assert.ok(seen.most.back<.050,`stopped at ${at.toFixed(2)} s: ${(seen.most.back*1000).toFixed(0)} mm backwards`);
  }
});
