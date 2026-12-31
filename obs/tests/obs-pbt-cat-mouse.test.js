// Property-based regression tests for the cat (Lucy's CatMotion / CatRoutine) and the mouse chase.
// Each test generalises one or more fixed bugs (ids in the test names; see
// docs/motion-invariants/cat-mouse.md). Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BERTH} from '../src/obs/bunk.js';
import {forAll,gen} from './support/property.js';
import {CatMotion,CatRoutine,CrewMotion,Supplies,FLOORS,advanceCabinTraffic} from '../src/obs/state.js';
import {CAT_PORT,CAT_SOFA,CAT_BOWL,CABIN_AISLE} from '../src/obs/layout.js';
import {CabinBrain} from '../src/obs/brain.js';
import {MOUSE_ROUTES,OPENING_MOUSE_ROUTE} from '../src/obs/mouse-route.js';
import {mouseRunCycle,MOUSE_STRIDE} from '../src/obs/mouse-gait.js';
import {MouseChase,RUN_SPEED,RUN_STRIDE,runCycle} from '../src/obs/lucy-run-motion.js';
import {createCatTurn,sampleCatTurn} from '../src/obs/cat-turn.js';

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Fastest any cat turn may rotate the rendered yaw (rad/s): the half turn of a chase in 1.15 s
// peaks at about 6.7 rad/s (sampleCatTurn: quintic ease through 77% of the turn).
const TURN_RATE=7;
const dtGen=gen.pick([1/30,1/60,1/120]);
const yawOf=m=>m.turnPose?.yaw??m.heading;
function laneCat({floor=1,x=500,turns=true}={}){
  const m=new CatMotion({turns});Object.assign(m,{floor,y:FLOORS[floor].y,x,z:CAT_PORT.walkZ,onSofa:false,elevation:0});return m;
}
function restingRoutine(random,{floor=1,x=600,heading=Math.PI/2}={}){
  const cat=new CatRoutine(new Supplies(),{random,turns:true,mouseChase:true});
  Object.assign(cat.motion,{floor,y:FLOORS[floor].y,x,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading,facing:Math.sign(Math.sin(heading))||1,turn:null});
  delete cat.motion.pendingHeading;
  Object.assign(cat,{mode:'look',modeTime:0,remaining:1e4,hunger:90,energy:90});
  return cat;
}
// distance from a point to the polyline through `points` ([x,z] pairs, cabin metres)
function polylineDistance(points,x,z){
  let best=Infinity;
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;
    const u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l));
    best=Math.min(best,Math.hypot(x-ax-dx*u,z-az-dz*u));
  }
  return best;
}

// bug: MB-31 (route through furniture gaps instead of an overshooting, wall-clipped spline)
test('bug: MB-31 — every mouse route stays in its authored corridor and on the deck, with heading equal to its tangent',()=>{
  const routes=[...MOUSE_ROUTES,OPENING_MOUSE_ROUTE];
  forAll(gen.record({route:gen.int(0,routes.length-1),d:gen.pick([-1,1]),u:gen.float(0,1)}),({route,d,u})=>{
    const r=routes[route],s=u*r.length,p=r.sample(s,d);
    // the rounded corners cut a corner by less than their 0.12 m radius; nothing overshoots
    assert.ok(polylineDistance(r.points,p.x+r.center,p.z)<=.12,`off the corridor by ${polylineDistance(r.points,p.x+r.center,p.z)}`);
    // (the opening one begins under the berth, in the room for the feet)
    assert.ok((p.z>=CABIN_AISLE.deckBack||(r===OPENING_MOUSE_ROUTE&&Math.abs(p.x+r.center-BERTH.x)<BERTH.toe.half-.045&&p.z>BERTH.toe.rear+.045))&&p.z<=CABIN_AISLE.deckFront);
    // heading is the direction of travel (central difference, both ends clamped)
    const e=.01,a=r.sample(Math.max(0,s-e),d),b=r.sample(Math.min(r.length,s+e),d);
    assert.ok(Math.abs(wrap(Math.atan2(b.x-a.x,b.z-a.z)-p.yaw))<.03,`heading ${p.yaw} vs travel ${Math.atan2(b.x-a.x,b.z-a.z)}`);
  },{runs:1600});
});

// bug: MB-31 (gait and heading driven by the actual curved travel; planted paws never slide)
test('bug: MB-31 — in a simulated crossing the gait distance is the travel, the heading follows the motion and stance paws stay put',()=>{
  const routes=[...MOUSE_ROUTES,OPENING_MOUSE_ROUTE];
  forAll(gen.record({route:gen.int(0,routes.length-1),overtake:gen.bool(),dts:gen.array(dtGen,40,40),seed:gen.random()}),({route,overtake,dts,seed})=>{
    const sim=new MouseChase({random:seed});sim.route=routes[route];sim.appear(0,{overtake});
    let previous={...sim.mouse};
    for(let i=0;i<60*12&&sim.active;i++){
      sim.update(dts[i%dts.length]);const m=sim.mouse;
      if(!m.visible)break;
      const step=Math.hypot(m.x-previous.x,m.z-previous.z),travel=m.travel-previous.travel;
      assert.ok(Math.abs((m.distance-previous.distance)-travel)<1e-12,'gait distance is the travel');
      assert.ok(travel>=-1e-12&&step<=travel+1e-3&&step>=travel*.85-1e-3,`moved ${step} for travel ${travel}`);
      // the chord of this step points along the route's tangent at the middle of the step
      const middle=sim.route.sample((m.travel+previous.travel)/2,sim.direction).yaw;
      if(step>2e-3)assert.ok(Math.abs(wrap(Math.atan2(m.x-previous.x,m.z-previous.z)-middle))<.1,'heading follows the motion');
      previous={...m};
    }
  },{runs:160});
  for(const [cycle,stride,duty] of [[mouseRunCycle,MOUSE_STRIDE,.52],[d=>runCycle(d/RUN_STRIDE),RUN_STRIDE,.24]])
    forAll(gen.record({d:gen.float(0,20),delta:gen.float(1e-4,.05)}),({d,delta})=>{
      const a=cycle(d).feet,b=cycle(d+delta*stride*duty).feet;
      for(const key of Object.keys(a))if(a[key].planted&&b[key].planted&&(b[key].z<a[key].z)){
        // world position = body travel + foot offset; constant while the paw is planted
        assert.ok(Math.abs(d+a[key].z-(d+delta*stride*duty+b[key].z))<1e-9,`${key} slides`);
      }
    },{runs:1200});
});

// bug: MB-32 (a mouse on another floor moved Lucy or started a chase; pursuit onset jumped)
test('bug: MB-32 — a chase starts only on Lucy\'s own deck, never changes her deck, and never moves her faster than a run',()=>{
  forAll(gen.record({catFloor:gen.int(0,2),mouseFloor:gen.int(0,2),x:gen.float(300,1150),heading:gen.pick([Math.PI/2,-Math.PI/2,0,Math.PI]),dts:gen.array(dtGen,30,30),seed:gen.random()}),
    ({catFloor,mouseFloor,x,heading,dts,seed})=>{
      const cat=restingRoutine(seed,{floor:catFloor,x,heading}),m=cat.motion,chase=cat.mouseChase;
      chase.appear(cat,mouseFloor);
      let prev={x:m.x,y:m.y,z:m.z},chased=false;
      for(let i=0;i<60*40&&chase.sim.active;i++){
        const dt=dts[i%dts.length];cat.update(dt);
        chased||=chase.controlled;
        if(chase.controlled)assert.equal(chase.sim.mouse.floor,m.floor);
        assert.equal(m.floor,catFloor,'her deck never changes during the crossing');
        assert.equal(m.y,prev.y);assert.equal(m.z,prev.z);
        assert.ok(Math.abs(m.x-prev.x)*.022<=RUN_SPEED*dt+1e-9,`jump of ${Math.abs(m.x-prev.x)*.022} m`);
        prev={x:m.x,y:m.y,z:m.z};
      }
      if(mouseFloor!==catFloor)assert.equal(chased,false);
      else assert.equal(chased,true,'a mouse on her deck is chased');
    },{runs:160});
  // the opening mouse overtakes a walking Lucy and is chased once it clears her nose
  let overtaken=0;
  forAll(gen.record({x:gen.float(-200,350),goal:gen.float(850,990),wait:gen.float(0,3),dts:gen.array(dtGen,30,30),seed:gen.random()}),({x,goal,wait,dts,seed})=>{
    const cat=restingRoutine(seed,{floor:1,x:700+x}),m=cat.motion,chase=cat.mouseChase;cat.mode='walk';m.goTo({floor:1,x:goal});
    let prev={x:m.x,y:m.y,z:m.z},t=0,started=false;
    for(let i=0;i<60*40;i++){
      const dt=dts[i%dts.length];
      if(!started&&t>=wait&&!m.turn)started=chase.appearOpening(cat);
      cat.update(dt);t+=dt;overtaken+=chase.controlled&&started?1:0;
      assert.ok(Math.abs(m.x-prev.x)*.022<=RUN_SPEED*dt+1e-9,`jump of ${Math.abs(m.x-prev.x)*.022} m (${chase.controlled?'chasing':'walking'})`);
      assert.equal(m.floor,1);assert.equal(m.z,prev.z);prev={x:m.x,y:m.y,z:m.z};
      if(started&&!chase.sim.active)break;
    }
  },{runs:160});
  assert.ok(overtaken>0,'non-vacuous: an opening mouse was chased');
});

// bug: MB-33 (grooming chosen before the grooming correction cache had loaded)
test('bug: MB-33 — while grooming is unavailable no decision path ever grooms; once available it is chosen',()=>{
  let groomedOnce=false;
  forAll(gen.record({seed:gen.random(),hunger:gen.float(0,100),groomNeed:gen.float(0,100),available:gen.bool(.3)}),({seed,hunger,groomNeed,available})=>{
    const care=new Supplies(),cat=new CatRoutine(care,{random:seed});cat.groomAvailable=available;
    Object.assign(cat,{hunger,groomNeed});
    for(let i=0;i<10*60*4;i++){
      cat.update(.25);
      if(!available)assert.notEqual(cat.mode,'groom');
      else groomedOnce||=cat.mode==='groom';
    }
  },{runs:120});
  assert.ok(groomedOnce,'non-vacuous: an available groom is chosen in some run');
});

// bug: MB-34 (headings snapped at action boundaries; turns restarted, took the long arc, or depended on dt)
test('bug: MB-34 — cat headings stay continuous under any retarget timing and frame rate, and pauses freeze them',()=>{
  const target=gen.record({at:gen.float(0,14),floor:gen.int(0,2),x:gen.float(200,1250),pause:gen.int(0,3)});
  forAll(gen.record({x:gen.float(300,1150),heading:gen.float(-Math.PI,Math.PI),orders:gen.array(target,1,6),dt:dtGen}),({x,heading,orders,dt})=>{
    const m=laneCat({floor:1,x});m.heading=heading;
    const pending=[...orders].sort((a,b)=>a.at-b.at);let t=0,previous=yawOf(m);
    for(let i=0;i<16/dt;i++){
      while(pending.length&&pending[0].at<=t){const o=pending.shift();m.goTo({floor:o.floor,x:o.x});
        for(let k=0;k<o.pause;k++){const frozen=[m.x,m.y,m.z,yawOf(m)];m.update(0);assert.deepEqual([m.x,m.y,m.z,yawOf(m)],frozen,'pause');}
      }
      const hidden=m.hidden,turning=Boolean(m.turn),at=[m.x,m.z];m.update(dt);t+=dt;const yaw=yawOf(m);
      // (a planted turn finishes before she travels)
      if(turning&&m.turn&&!m.portal&&!m.hop)assert.deepEqual([m.x,m.z],at,'travel during a turn');
      // (inside the wall she is not drawn: the passage turns her there)
      if(!hidden&&!m.hidden)assert.ok(Math.abs(wrap(yaw-previous))<=TURN_RATE*dt+1e-9,`yaw jump ${wrap(yaw-previous)} at ${t.toFixed(3)}`);
      previous=yaw;
    }
  },{runs:240});
  // turns take the short arc and their pose depends only on elapsed time, not on frame partitioning
  forAll(gen.record({from:gen.float(-30,30),to:gen.float(-Math.PI,Math.PI),total:gen.float(0,3),a:gen.array(gen.float(.001,.1),1,40),b:gen.array(gen.float(.001,.1),1,40)}),({from,to,total,a,b})=>{
    const run=steps=>{const m=laneCat();m.heading=from;m.face(to);let left=total;for(let i=0;left>1e-12;i++){const dt=Math.min(left,steps[i%steps.length]);if(m.turn)m.advanceTurn(dt);left-=dt;}return yawOf(m);};
    const turn=createCatTurn(from,to);assert.ok(Math.abs(turn.delta)<=Math.PI);
    assert.ok(Math.abs(run(a)-run(b))<1e-9);
  },{runs:800});
});

// bug: HEAD-01 (Lucy's facing reset at rest entry and when a rest was requested mid-turn)
test('bug: HEAD-01 — rests, feeding orders and pauses at any moment keep the cat\'s rendered heading continuous',()=>{
  const command=gen.record({at:gen.float(0,25),kind:gen.pick(['look','sleep','groom','stretch','prone','eat','fetch','walk']),pause:gen.int(0,2)});
  forAll(gen.record({seed:gen.random(),commands:gen.array(command,1,6),dt:dtGen}),({seed,commands,dt})=>{
    const cat=restingRoutine(seed,{floor:1,x:700});cat.mouseChase=null;cat.remaining=2;
    const pending=[...commands].sort((a,b)=>a.at-b.at);let t=0,previous=cat.poseYaw;
    for(let i=0;i<30/dt;i++){
      // (the routine starts a rest where she stands or turns on the spot: never on the way, in a jump or in a wall passage)
      const m=cat.motion,canRest=!m.portal&&!m.hop&&!m.queue.length;
      while(pending.length&&pending[0].at<=t&&(canRest||['fetch','walk'].includes(pending[0].kind))){const c=pending.shift();
        if(c.kind==='fetch')cat.fetch();else if(c.kind==='walk')m.goTo({floor:1,x:300+c.at*30});else cat.rest(c.kind,6);
        const after=cat.poseYaw;assert.ok(Math.abs(wrap(after-previous))<1e-12,`${c.kind} snapped the heading`);
        for(let k=0;k<c.pause;k++){cat.update(0);assert.equal(cat.poseYaw,after,'pause');}
      }
      const hidden=cat.motion.hidden;cat.update(dt);t+=dt;const yaw=cat.poseYaw;
      // (inside the wall she is not drawn: the passage turns her there)
      if(!hidden&&!cat.motion.hidden)assert.ok(Math.abs(wrap(yaw-previous))<=TURN_RATE*dt+1e-9,`yaw jump ${wrap(yaw-previous)} in ${cat.mode}`);
      previous=yaw;
    }
  },{runs:160});
});

// bug: MB-35 (waking with Milo: heading snap on landing, or a second release)
test('bug: MB-35 — the bunk wake releases Lucy exactly once and her heading never snaps, at any frame rate',()=>{
  forAll(gen.record({r:gen.float(0,.999),dts:gen.array(gen.float(1/240,1/20),20,20),extraAt:gen.float(0,1)}),({r,dts,extraAt})=>{
    const actor=new CrewMotion(),care=new Supplies(),cat=new CatRoutine(care,{random:()=>r,turns:true});
    const brain=new CabinBrain({obsUI:{hideWant(){}}},actor,{care,random:()=>r});brain.catRoutine=cat;brain.beginWakeUp();
    let releases=0,previous=cat.poseYaw,version=null,frames=0,last=0;
    for(let i=0;i<4000&&brain.bunkVisit;i++){
      // (the bunk visit's clock advances in brain.update after the cat's: a cat step may show the previous step's time)
      const dt=dts[i%dts.length],held=Boolean(cat.bunkWake),bound=Math.max(dt,last);last=dt;
      cat.update(dt,actor);brain.update(dt);frames++;
      if(held&&!cat.bunkWake){releases++;version=cat.motion.commandVersion;}
      // a further release request (as the opening preview sends) after the first must do nothing
      if(version!==null&&releases===1&&frames%Math.max(1,Math.round(extraAt*40))===0){cat.finishBunkWake();assert.equal(cat.motion.commandVersion,version,'second release');}
      const yaw=cat.poseYaw;assert.ok(Math.abs(wrap(yaw-previous))<=4.8*bound+1e-9,`heading snap ${wrap(yaw-previous)}`);previous=yaw;
    }
    assert.equal(releases,1);
  },{runs:100});
});

// Per-tick motion bounds of the cat outside the scripted bunk wake (cabin metres).
function assertContinuous(prev,m,dt,label=''){
  const dx=Math.abs(m.x-prev.x)*.022,dy=Math.abs(m.y-prev.y)*.016,dz=Math.abs(m.z-prev.z),de=Math.abs((m.elevation??0)-prev.elevation);
  assert.ok(dx<=RUN_SPEED*dt+1e-9&&dy<=3.6*dt+1e-9&&dz<=3.6*dt+1e-9&&de<=3.6*dt+1e-9,`${label} jump dx=${dx} dy=${dy} dz=${dz} de=${de}`);
}
const snap=m=>({x:m.x,y:m.y,z:m.z,elevation:m.elevation});

// bug: MB-38, MB-41 (orders during a cat jump: reversing mid-air, early arrival, wrong phase order)
test('bug: MB-38, MB-41 — an order during a sofa jump lets it land first, then runs once, with continuous motion',()=>{
  const targets=[{floor:CAT_SOFA.floor,x:800},{floor:2,x:800},{floor:0,x:500},{floor:CAT_SOFA.floor,x:1060},{floor:CAT_SOFA.floor,x:CAT_SOFA.floorX}];
  forAll(gen.record({up:gen.bool(),into:gen.float(0,.9),target:gen.int(0,targets.length-1),pause:gen.int(0,3),dt:dtGen}),({up,into,target,pause,dt})=>{
    const m=laneCat({floor:CAT_SOFA.floor,x:up?CAT_SOFA.floorX:CAT_SOFA.seatX,turns:true});
    if(!up)Object.assign(m,{onSofa:true,elevation:.48,z:-.1});
    let old=0,latest=0;m.goTo({floor:CAT_SOFA.floor,x:up?1060:CAT_SOFA.floorX},()=>old++);
    for(let i=0;i<20/dt&&!m.hop;i++)m.update(dt);
    assert.ok(m.hop,'the jump starts');
    let prev=snap(m),t=0;
    while(t<into&&m.hop){m.update(dt);assertContinuous(prev,m,dt,'before');prev=snap(m);t+=dt;}
    const hop=m.hop;if(!hop)return;
    const first=`${hop.up}`,goal=targets[target];
    m.goTo(goal,()=>latest++);
    for(let k=0;k<pause;k++){const frozen=snap(m);m.update(0);assert.deepEqual(snap(m),frozen,'pause freezes the jump');}
    const phases=[];
    for(let i=0;i<150/dt&&m.busy;i++){
      if(m.hop){const p=`${m.hop.up}:${m.hop.phase}`;if(phases.at(-1)!==p)phases.push(p);assert.equal(latest,0,'no arrival during a jump');}
      m.update(dt);assertContinuous(prev,m,dt,'after');prev=snap(m);
    }
    assert.equal(m.busy,false,'the new order completes');
    assert.equal(old,0);assert.equal(latest,1);
    // the interrupted jump finishes in its own direction (phases only move forward) ...
    const order=['prepare','flight','land'],split=phases.findIndex(q=>!q.startsWith(first+':'));
    const own=split<0?phases:phases.slice(0,split),rest=split<0?[]:phases.slice(split);
    assert.ok(own.length>0,`first phase ${phases[0]} of a ${first} jump`);
    for(let i=1;i<own.length;i++)assert.ok(order.indexOf(own[i].split(':')[1])>order.indexOf(own[i-1].split(':')[1]),`phase order ${phases}`);
    // ... and a second jump, when there is one, runs prepare -> flight -> land in full
    if(rest.length)assert.deepEqual(rest.map(p=>p.split(':')[1]),order,`phases ${phases}`);
    const wantsSofa=goal.floor===CAT_SOFA.floor&&goal.x>=CAT_SOFA.seatX;
    assert.equal(m.onSofa,wantsSofa);assert.equal(m.floor,goal.floor);assert.equal(m.x,goal.x);
  },{runs:240});
});

// bug: MB-38 (an order inside a wall passage: the passage is finished in order, then the latest order runs once)
test('bug: MB-38 — an order during a wall passage lets the passage finish in phase order, then runs exactly once',()=>{
  const PHASES=['turnIn','open','enter','close','transit','reopen','exit','shut','turnOut'];
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),into:gen.float(0,20),goal:gen.record({floor:gen.int(0,2),x:gen.float(200,1250)}),pause:gen.int(0,3),dt:dtGen}),({from,to,into,goal,pause,dt})=>{
    if(from===to)to=(from+1)%3;
    const m=laneCat({floor:from,x:CAT_PORT.x+40});let old=0,latest=0;m.goTo({floor:to,x:900},()=>old++);
    for(let i=0;i<20/dt&&!m.portal;i++)m.update(dt);
    assert.ok(m.portal,'the passage starts');
    let prev=snap(m),t=0;
    while(t<into&&m.portal){m.update(dt);t+=dt;prev=snap(m);}
    if(!m.portal)return;
    const seen=[m.portal.phase];let first=true;m.goTo(goal,()=>latest++);
    for(let k=0;k<pause;k++){const frozen=[...Object.values(snap(m)),m.portal.age];m.update(0);assert.deepEqual([...Object.values(snap(m)),m.portal.age],frozen,'pause');}
    for(let i=0;i<200/dt&&m.busy;i++){
      const hidden=m.hidden;m.update(dt);
      // (phases only move forward; a later passage starts again from turnIn)
      if(m.portal&&seen.at(-1)!==m.portal.phase){const p=m.portal.phase,q=seen.at(-1);assert.ok(PHASES.indexOf(p)>PHASES.indexOf(q)||(p==='turnIn'&&!first),`phase ${p} after ${q}`);seen.push(p);}
      if(!m.portal)first=false;
      if(!hidden&&!m.hidden)assertContinuous(prev,m,dt,'passage');prev=snap(m);
      if(m.portal)assert.equal(latest,0,'no arrival inside the wall');
    }
    assert.equal(m.busy,false);assert.equal(old,0);assert.equal(latest,1);
    assert.equal(m.floor,goal.floor);assert.equal(m.x,goal.x);assert.equal(m.y,FLOORS[goal.floor].y);
  },{runs:160});
});

// bug: MB-40 (the gait clock advanced with time or non-horizontal travel, also hidden in a passage)
test('bug: MB-40 — every walk counter grows by exactly the travel it measures, whatever the speed, retargets or passages',()=>{
  const order=gen.record({at:gen.float(0,30),floor:gen.int(0,2),x:gen.float(200,1250),z:gen.pick([undefined,CAT_BOWL.depth,.4])});
  forAll(gen.record({speed:gen.float(6,30),orders:gen.array(order,1,5),dt:dtGen}),({speed,orders,dt})=>{
    const m=laneCat({floor:1,x:600,turns:true});m.walkSpeed=speed;
    const pending=[...orders].sort((a,b)=>a.at-b.at);let t=0;
    for(let i=0;i<60/dt;i++){
      while(pending.length&&pending[0].at<=t){const o=pending.shift();m.goTo({floor:o.floor,x:o.x,z:o.z});}
      const before={x:m.x,z:m.z,walk:m.walkDistance,depth:m.depthWalkDistance,portal:m.portalWalkDistance,hop:Boolean(m.hop),portalOn:Boolean(m.portal)};
      m.update(dt);t+=dt;
      const dx=Math.abs(m.x-before.x),dz=Math.abs(m.z-before.z);
      // (a step can end a walk and begin a jump or a passage, or end a jump and walk on)
      if(before.portalOn){
        assert.equal(m.walkDistance,before.walk,'no gait while in a passage');
        assert.ok(Math.abs(m.portalWalkDistance-before.portal-dz)<1e-9,'the passage counts its depth travel');
      }else if(before.hop&&m.hop){assert.equal(m.walkDistance,before.walk,'no gait in a jump');assert.equal(m.depthWalkDistance,before.depth);}
      else{
        assert.equal(m.portalWalkDistance,before.portal);
        assert.ok(Math.abs(m.walkDistance-before.walk-dx)<1e-9,`walk counter ${m.walkDistance-before.walk} for ${dx}`);
        assert.ok(Math.abs(m.depthWalkDistance-before.depth-dz)<1e-9,`depth counter ${m.depthWalkDistance-before.depth} for ${dz}`);
      }
    }
  },{runs:240});
});

// bug: TRAFFIC-04 (Lucy eating in the galley corner held Milo on the aisle)
test('bug: TRAFFIC-04 — a cat at the bowl never holds the crew; a cat crossing the aisle does hold an approaching walker',()=>{
  forAll(gen.record({x:gen.float(100,600),dir:gen.pick([-1,1]),dt:dtGen,depth:gen.float(.05,.95)}),({x,dir,dt,depth})=>{
    const actor=new CrewMotion({floor:CAT_BOWL.floor,x});actor.goTo({floor:CAT_BOWL.floor,x:x+dir*400});
    const cat=laneCat({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX});cat.z=CAT_BOWL.depth;
    assert.equal(cat.atBowl,true);assert.equal(cat.blocksCrew(actor,dt),false);
    // the same cat on her way across the aisle (a depth step under way): an approaching walker in the crossing waits
    const crossing=laneCat({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX});crossing.z=CAT_BOWL.depth+(CAT_PORT.walkZ-CAT_BOWL.depth)*depth;
    crossing.queue=[{type:'depth',z:CAT_PORT.walkZ,started:true}];
    const near=new CrewMotion({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX-dir*30});near.goTo({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX+dir*300});
    assert.equal(crossing.blocksCrew(near,dt),true);
  },{runs:800});
});

// bug: MOUSE-01 (chase teleports, deadlocks with passing crew, wall-clipped heading, instant respawn)
test('bug: MOUSE-01 — with crew walking past, every chase ends in bounded time, Lucy moves continuously, and no mouse respawns at once',()=>{
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(350,1100),crewFrom:gen.float(150,1250),crewTo:gen.float(150,1250),crewAt:gen.float(0,10),seed:gen.random(),dt:dtGen}),
    ({floor,x,crewFrom,crewTo,crewAt,seed,dt})=>{
      const cat=restingRoutine(seed,{floor,x}),m=cat.motion,chase=cat.mouseChase,actor=new CrewMotion({floor,x:crewFrom});
      chase.appear(cat,floor);let prev=snap(m),t=0,sent=false;
      while(chase.sim.active){
        if(!sent&&t>=crewAt){actor.goTo({floor,x:crewTo});sent=true;}
        advanceCabinTraffic(actor,cat,dt);t+=dt;
        assertContinuous(prev,m,dt,'chase');prev=snap(m);
        assert.ok(t<60,'the chase ends within a minute');
      }
      assert.ok(chase.wait>=75,'the next mouse waits');
    },{runs:160});
});
