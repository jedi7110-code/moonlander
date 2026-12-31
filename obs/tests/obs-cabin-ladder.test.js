import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {applyCabinLadder,CABIN_LADDER,ladderStanceDepth} from '../src/obs/cabin-ladder.js';
import {LADDER,ladderGripPoint} from '../src/obs/ladder-pose.js';
import {createAccessLadder,positionY} from '../src/obs/ship.js';
import {CrewMotion} from '../src/obs/state.js';
import {LADDER_PACE,LADDER_ENTRY,LADDER_LANDING} from '../src/obs/pace.js';
import {FLOORS,LADDER_X,ladderApproachDepth} from '../src/obs/layout.js';
await loadMiloBody(`data:application/json;base64,${(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64')}`);
// Where the ball of a foot stands when its sole is flat. On his haunches the heel is up and only the toe
// (or, on a rung, the ball) keeps its place: that is the point measured. (He faces the ladder, -z.)
const flatSole=(rig,holds)=>{const p=rig.boot.localToWorld(new Vector3(0,-.107,holds));p.z+=holds-.12;return p;};
const create=()=>createMilo(new Proxy({},{get:()=>new MeshStandardMaterial()}));
test('ascent and descent run twenty percent faster without speeding up walking',()=>{
  assert.equal(LADDER_PACE,1.2);
  for(const [from,to]of [[2,0],[0,2]]){
    const actor=new CrewMotion({floor:from,x:LADDER_X}),start=actor.y;
    actor.goTo({floor:to,x:LADDER_X});actor.update(LADDER_ENTRY.seconds);
    assert.ok(Math.abs(Math.abs(actor.y-start)*.016-LADDER_ENTRY.miloHeight)<1e-8);
    const mounted=actor.y;actor.update(1);
    assert.ok(Math.abs(Math.abs(actor.y-mounted)-38*1.2)<1e-8);
    assert.equal(Math.sign(actor.y-start),Math.sign(FLOORS[to].y-start));
    assert.equal(actor.walkSpeed,54);
  }
  assert.equal(new CrewMotion({climbSpeed:10}).climbSpeed,10);
});

test('mounting keeps soles on the deck until both hands grip, then transfers one foot at a time',()=>{
  const root=create();
  for(const [start,end,depth]of [[0,3.392,ladderApproachDepth(2)],[3.392,0,ladderApproachDepth(1)],[3.392,6.784,ladderApproachDepth(1)],[6.784,0,ladderApproachDepth(1)]]){
    for(let i=0;i<120;i++){
      const u=i/120,height=start+Math.sign(end-start)*CABIN_LADDER.transfer*u;
      root.position.set(0,height,depth);animateMilo(root,{time:0,moving:false});
      const {entry}=applyCabinLadder(root,{height,startHeight:start,endHeight:end,startYaw:Math.PI,endYaw:Math.PI,startDepth:depth});root.updateMatrixWorld(true);
      assert.ok(entry.reachError<1e-6,`legs retain their lengths at ${start}->${end}, ${u}`);
      for(const rig of root.userData.legs){
        const target=entry.feet.find(f=>f.side===rig.side),sole=flatSole(rig,target.holds);
        assert.ok(sole.distanceTo(target.point)<1e-5,'actual sole meets its support');
        if(u<=.4||rig.side===1&&u<=.62){
          // Over a well, without a turn, the right sole steps (lifted) from the aisle
          // stance to the edge stance between u=.25 and .31; the left one stays. On
          // the deck no sole slides.
          const aisle=depth-.133,edge=ladderStanceDepth(depth)-.133,onDeck=Math.abs(sole.y-start-.003)<1e-5;
          if(u<=.25||u>=.31||aisle===edge||rig.side===-1){
            assert.ok(onDeck,'foot remains on the floor until its turn');
            assert.ok(Math.abs(sole.z-(u>=.31&&rig.side===1?edge:aisle))<1e-5,'planted foot does not slide into the opening');
          }else if(onDeck)assert.ok([aisle,edge].some(z=>Math.abs(sole.z-z)<1e-5),'a foot on the deck stands at the aisle or the edge stance');
          else assert.ok(sole.y>start+.003&&sole.z<aisle&&sole.z>edge,'a moving foot is lifted between the two stances');
        }
        if(rig.side===-1&&u>=.61&&u<=.81){
          const rung=(sole.y-LADDER.radius-CABIN_LADDER.rungBase)/LADDER.spacing;
          assert.ok(Math.abs(rung-Math.round(rung))<1e-5&&Math.abs(sole.z-CABIN_LADDER.depth)<1e-5,'first foot supports weight on a real rung');
        }
      }
      if(u>=.38)for(const c of entry.contacts){
        const wrist=ladderGripPoint(root.userData.arms.find(a=>a.side===c.side).hand),target=root.localToWorld(c.point.clone());
        assert.ok(wrist.distanceTo(target)<.001,`hand remains on its intended rung at ${start}->${end}, ${u}: ${wrist.distanceTo(target)}`);
      }
    }
  }
});
const SOLE_SUPPORT=[[-.04,-.107,-.09],[.04,-.107,-.09],[-.055,-.107,.105],[.055,-.107,.105],[-.02,-.107,.175],[.02,-.107,.175],[0,-.107,.183]];
function mountFeet(root,deck){
  root.updateMatrixWorld(true);
  return root.userData.legs.map(rig=>({side:rig.side,toe:rig.boot.localToWorld(new Vector3(0,-.107,.183)),ball:rig.boot.localToWorld(new Vector3(0,-.107,.105)),way:new Vector3(0,0,1).applyQuaternion(rig.boot.getWorldQuaternion(new Quaternion())).setY(0).normalize(),
    clearance:Math.min(...SOLE_SUPPORT.map(p=>rig.boot.localToWorld(new Vector3(...p)).y))-deck-.003}));
}
test('turning from the aisle to face the ladder steps around planted soles instead of skating',()=>{
  const root=create(),loaded=.0005;
  for(const [start,end,depth]of [[0,3.392,ladderApproachDepth(2)],[3.392,0,ladderApproachDepth(1)]])for(const startYaw of [Math.PI/2,-Math.PI/2]){
    const label=`${start}->${end}, from ${startYaw.toFixed(2)}`,drift={'-1':0,'1':0},spin={'-1':0,'1':0},lifted=new Set();let previous=null;
    // Sample the deck part of the mount, before the first foot is raised to a rung.
    for(let i=0;i<=240;i++){
      const u=.4*i/240,height=start+Math.sign(end-start)*CABIN_LADDER.transfer*u;
      root.position.set(0,height,depth);animateMilo(root,{time:0,moving:false});
      const {entry}=applyCabinLadder(root,{height,startHeight:start,endHeight:end,startYaw,endYaw:startYaw,startDepth:depth});
      const feet=mountFeet(root,start);
      assert.ok(entry.reachError<1e-6,`${label}: legs retain their lengths at ${u}`);
      assert.ok(feet.some(f=>f.clearance<loaded),`${label}: one sole carries the body at ${u}`);
      for(const foot of feet){
        assert.ok(foot.clearance>-1e-6,`${label}: no floor penetration at ${u}`);
        if(foot.clearance>.008)lifted.add(foot.side);
        const prior=previous?.find(f=>f.side===foot.side);
        if(prior&&prior.clearance<loaded&&foot.clearance<loaded){
          // (up on its toe the heel swings over that; and it turns on its ball while the other foot is in the air, as people do: milo-turn.js)
          drift[foot.side]+=Math.min(...['toe','ball'].map(p=>Math.hypot(foot[p].x-prior[p].x,foot[p].z-prior[p].z)));
          const turned=foot.way.angleTo(prior.way);spin[foot.side]+=turned;
          if(turned>.002)assert.ok(Math.max(...feet.map(f=>f.clearance),...previous.map(f=>f.clearance))>loaded,`${label}: a boot turns on the floor with both feet down at ${u}`);
        }
      }
      previous=feet;
    }
    for(const side of [-1,1]){
      assert.ok(drift[side]<.003,`${label}: a loaded boot slides ${(drift[side]*1000).toFixed(1)} mm while turning`);
      assert.ok(spin[side]<.35,`${label}: a loaded boot spins ${spin[side].toFixed(3)} rad while turning`);
    }
    assert.equal(lifted.size,2,`${label}: both feet step into the ladder-facing stance`);
    assert.ok(Math.abs(Math.sin(root.rotation.y))<1e-9&&Math.cos(root.rotation.y)<0,`${label}: faces the ladder before the first rung step`);
    // Over a well the right foot ends at the edge stance, and the left foot too
    // when the turn's last step carried it there; otherwise it waits at the aisle.
    for(const rig of root.userData.legs){
      const sole=flatSole(rig,.183),edge=ladderStanceDepth(depth)-.133;
      const expected=rig.side===1||startYaw>0?edge:depth-.133;
      assert.ok(Math.abs(sole.x+rig.side*.1)<1e-5&&Math.abs(sole.z-expected)<1e-5,`${label}: ends in the mounting stance`);
    }
  }
});
function pose(root,height,startHeight=0,endHeight=6.784){
  root.position.set(0,height,.78);animateMilo(root,{time:0,moving:false});
  const sample=applyCabinLadder(root,{height,startHeight,endHeight,startYaw:Math.PI/2,endYaw:-Math.PI/2});
  root.updateMatrixWorld(true);root.userData.bodySkin.skeleton.update();return sample;
}

test('shared ladder motion grips the actual cabin rung plane and spacing in both directions',()=>{
  const ladder=createAccessLadder(new Proxy({},{get:()=>new MeshStandardMaterial()}));
  const rungs=[];ladder.traverse(o=>{if(o.name==='Ladder rung')rungs.push(o);});
  ladder.updateMatrixWorld(true);
  const first=rungs[0].getWorldPosition(new Vector3()),second=rungs[1].getWorldPosition(new Vector3());
  assert.ok(Math.abs(first.y-CABIN_LADDER.rungBase)<1e-8);
  assert.ok(Math.abs(first.z-CABIN_LADDER.depth)<1e-8);
  assert.ok(Math.abs(second.y-first.y-LADDER.spacing)<1e-8);
  for(const [start,end]of [[0,6.784],[6.784,0]]){
    const root=create();
    for(let i=0;i<=120;i++){
      const height=.5+(6.784-1)*(start<end?i:120-i)/120,sample=pose(root,height,start,end);
      assert.equal(sample.weight,1);assert.ok(sample.contacts.filter(c=>!c.moving).length>=3);
      for(const c of sample.contacts){
        const target=root.localToWorld(c.point.clone());
        if(!c.moving){assert.ok(Math.abs(target.z-first.z)<1e-8);assert.ok(Math.abs((target.y-first.y)/LADDER.spacing-Math.round((target.y-first.y)/LADDER.spacing))<1e-8);}
        if(c.hand){
          const hand=root.userData.arms.find(a=>a.side===c.side).hand;
          assert.ok(ladderGripPoint(hand).distanceTo(target)<.001);
        }else{
          const boot=root.userData.legs.find(a=>a.side===c.side).boot;
          target.y+=LADDER.radius;
          assert.ok(boot.localToWorld(new Vector3(0,-.107,.12)).distanceTo(target)<.001);
        }
      }
    }
  }
});

test('first cabin grip correction is independent of world height and facing',()=>{
  const root=create(),fresh=create();pose(root,4.12);pose(root,2.36);pose(fresh,2.36);
  const a=root.userData.bodySkin.geometry.attributes.position.array,b=fresh.userData.bodySkin.geometry.attributes.position.array;
  for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<2e-6,'transformed grip must not distort the hand');
});

test('deck transfers stay continuous and ladder mesh resets on seated, tablet and medical poses',()=>{
  const root=create(),original=root.userData.bodySkin.geometry;
  for(const [start,end]of [[0,3.392],[3.392,0]]){
    let previous;
    const actor=new CrewMotion({floor:start===0?2:1,x:LADDER_X});actor.goTo({floor:end===0?2:1,x:LADDER_X});
    for(let i=0;i<2400;i++){
      const height=positionY(actor.y);pose(root,height,start,end);
      const points=[root.userData.head,...root.userData.arms.map(a=>a.hand),...root.userData.legs.map(l=>l.boot)].map(n=>n.getWorldPosition(new Vector3()));
      if(previous)points.forEach((p,j)=>assert.ok(p.distanceTo(previous[j])<.05,`no teleport at a deck transfer: ${start}->${end}, frame ${i}, joint ${j}, delta ${p.distanceTo(previous[j])}`));
      previous=points;
      if(Math.abs(height-end)<1e-9)break;
      actor.update(1/120);
    }
    assert.ok(Math.abs(root.position.z-ladderApproachDepth(end===0?2:1))<1e-8);
  }
  for(const action of ['lounge','medical',null]){
    pose(root,1.7);animateMilo(root,{action,time:12,moving:false});
    // (on the couch he has his flat hands, fitted anew from the source hand)
    if(action==='medical')assert.ok(root.userData.diningHandFit.original===original);
    else assert.ok(root.userData.bodySkin.geometry===original);
  }
  pose(root,1.7);animateMilo(root,{action:'lounge',leisure:'tablet',time:3,moving:false});
  assert.equal(root.userData.tabletHandFit.original,original);
});

test('descending onto either deck steps straight backwards with planted feet and held hands',()=>{
  const root=create();
  for(const [end,depth]of [[0,ladderApproachDepth(2)],[3.392,ladderApproachDepth(1)]]){
  let planted=null,firstAt=null,secondAt=null;
  for(let i=0;i<=200;i++){
    const u=i/200,height=end+CABIN_LADDER.transfer*(1-u);
    root.position.set(0,height,.78);animateMilo(root,{time:0,moving:false});
    const {landing}=applyCabinLadder(root,{height,startHeight:6.784,endHeight:end,startYaw:Math.PI,endYaw:-Math.PI/2,endDepth:depth});root.updateMatrixWorld(true);
    assert.ok(landing&&landing.reachError<1e-6,'both legs can reach without stretching');
    const soles=root.userData.legs.map(r=>({side:r.side,p:flatSole(r,landing.feet.find(f=>f.side===r.side).holds)}));
    const first=soles.find(f=>f.side===1).p,second=soles.find(f=>f.side===-1).p;
    const aisle=depth-.133,edge=ladderStanceDepth(depth)-.133;
    for(const {side,p}of soles){
      assert.ok(p.y>=end+.003-1e-6,'no floor penetration');
      assert.ok(Math.abs(p.x+side*.1)<1e-6,'step backwards, without a sideways drift');
      assert.ok(p.distanceTo(landing.feet.find(f=>f.side===side).point)<1e-6,'actual boot meets the target');
      // A sole on the deck stands at the edge stance of a well or at the aisle stance, never in between.
      if(Math.abs(p.y-end-.003)<1e-6)assert.ok([aisle,edge].some(z=>Math.abs(p.z-z)<1e-6),'a foot on the deck does not slide');
      if(u>=.75)assert.ok(Math.abs(p.z-aisle)<1e-6&&Math.abs(p.y-end-.003)<1e-6,'steps back from the edge to the aisle before walking');
    }
    if(u>=.14&&u<=.39){
      const rung=(second.y-CABIN_LADDER.rungBase-LADDER.radius)/LADDER.spacing;
      assert.ok(Math.abs(rung-Math.round(rung))<1e-6&&Math.abs(second.z-CABIN_LADDER.depth)<1e-6,'following foot supports weight on a real rung');
    }
    // Over a well the first foot stays planted at the edge until u=.69, then steps back to the aisle.
    if(u>=.38&&(aisle===edge||u<=.69)){planted??=first.clone();assert.ok(first.distanceTo(planted)<1e-6,'planted foot must not slide while the second descends');}
    if(firstAt===null&&first.y<end+.00301)firstAt=u;
    if(secondAt===null&&second.y<end+.00301)secondAt=u;
    if(u>=.21&&u<=.62)for(const c of landing.contacts){
      const hand=root.userData.arms.find(a=>a.side===c.side).hand;
      const target=root.localToWorld(c.point.clone());
      assert.ok(ladderGripPoint(hand).distanceTo(target)<.001,'hold the ladder until both feet have landed');
      const grip=root.localToWorld(c.point.clone());
      assert.ok(Math.abs(grip.z-CABIN_LADDER.depth)<1e-6,'body movement does not drag the hands off the ladder');
    }
    assert.equal(root.rotation.y,Math.PI,'do not turn away before landing');
  }
  assert.ok(secondAt-firstAt>.2,'two distinct footfalls with a supported weight transfer');
  assert.ok(Math.abs(planted.z-(ladderStanceDepth(depth)-.133))<1e-6,'land on the bridge behind the opening, at its edge stance');
  }
});

test('bottom landing uses the same planted-foot pose when paused or scrubbed backwards',()=>{
  const root=create(),fresh=create();
  for(const u of [.8,.2,.6,.45])pose(root,CABIN_LADDER.transfer*(1-u),3.392,0);
  pose(fresh,CABIN_LADDER.transfer*.55,3.392,0);
  for(let i=0;i<2;i++)assert.ok(root.userData.legs[i].boot.getWorldPosition(new Vector3()).distanceTo(fresh.userData.legs[i].boot.getWorldPosition(new Vector3()))<1e-8);
  const actor=new CrewMotion({floor:1,x:LADDER_X});actor.y=FLOORS[2].y-CABIN_LADDER.transfer/.016;
  actor.goTo({floor:2,x:LADDER_X});const before=actor.y;actor.update(.1);
  assert.ok(Math.abs(actor.y-before-LADDER_LANDING.height/.016/LADDER_LANDING.seconds*.1)<1e-8,'the final transfer takes three seconds');
});
