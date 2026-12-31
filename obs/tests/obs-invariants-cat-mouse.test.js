// Implicit invariants of the cat (CatMotion / CatRoutine) and the mouse chase, one test per
// invariant id (CM-xx). docs/motion-invariants/cat-mouse.md gives each status: the proofs for
// PROVED ones, the domains of EXHAUSTIVE ones, and the counterexamples that were fixed or accepted.
// Randomised tests replay with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BERTH} from '../src/obs/bunk.js';
import fs from 'node:fs';
import {forAll,gen,mulberry32} from './support/property.js';
import {CatMotion,CatRoutine,CrewMotion,Supplies,FLOORS,CAT_WALK_SPEED,CAT_GIVE_WAY,advanceCabinTraffic} from '../src/obs/state.js';
import {CAT_PORT,CAT_SOFA,CAT_BOWL,LOUNGE_SEAT,CABIN_AISLE,CABIN_FLOOR_Y} from '../src/obs/layout.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {stairTrip} from '../src/obs/stair-trip.js';
import {BUNK_PHASE_SECONDS,CAT_WAKE_RISE} from '../src/obs/bunk-visit.js';
import {catPortOpening} from '../src/obs/cat-ports.js';
import {APPROVED_RESTS} from '../src/obs/cat-approved-rest.js';
import {MOUSE_ROUTES,OPENING_MOUSE_ROUTE} from '../src/obs/mouse-route.js';
import {mouseRunCycle,MOUSE_STRIDE} from '../src/obs/mouse-gait.js';
import {MouseChase,RUN_SPEED} from '../src/obs/lucy-run-motion.js';
import {createCatTurn,sampleCatTurn} from '../src/obs/cat-turn.js';

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const dtGen=gen.pick([1/30,1/60,1/120]);
const toPxY=y=>870-y/.016;
function laneCat({floor=1,x=500,turns=true}={}){
  const m=new CatMotion({turns});Object.assign(m,{floor,y:FLOORS[floor].y,x,z:CAT_PORT.walkZ,onSofa:false,elevation:0});return m;
}
function restingRoutine(random,{floor=1,x=600,heading=Math.PI/2,chase=true}={}){
  const cat=new CatRoutine(new Supplies(),{random,turns:true,mouseChase:chase});
  Object.assign(cat.motion,{floor,y:FLOORS[floor].y,x,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading,facing:Math.sign(Math.sin(heading))||1,turn:null});
  delete cat.motion.pendingHeading;
  Object.assign(cat,{mode:'look',modeTime:0,remaining:1e4,hunger:90,energy:90});
  return cat;
}
// A visitor standing in the cat's lane (the shape CurtisRoutine shows the cat); `on` decides when he blocks her.
const visitor=(m,{planned=true,side=1,on=()=>true}={})=>({active:true,planned,side,on,
  get trafficPosition(){return {x:(m.x-700)*.022+this.side*.5,y:(870-m.y)*.016,z:m.z};},blocksCat(cat,dt){return this.on(cat,dt);}});
const snap=m=>({x:m.x,y:m.y,z:m.z,elevation:m.elevation});
function assertContinuous(prev,m,dt,label=''){
  const dx=Math.abs(m.x-prev.x)*.022,dy=Math.abs(m.y-prev.y)*.016,dz=Math.abs(m.z-prev.z),de=Math.abs(m.elevation-prev.elevation);
  assert.ok(dx<=RUN_SPEED*dt+1e-9&&dy<=3.6*dt+1e-9&&dz<=3.6*dt+1e-9&&de<=3.6*dt+1e-9,`${label} jump dx=${dx} dy=${dy} dz=${dz} de=${de}`);
}

// ---- CM-01 / CM-02: a give-way keeps the plan's position preconditions; no teleports
const PLANS={
  sofaUp:{start:{x:CAT_SOFA.floorX-80},goal:{floor:CAT_SOFA.floor,x:1060}},
  sofaUpAtFloorX:{start:{x:CAT_SOFA.floorX},goal:{floor:CAT_SOFA.floor,x:1060}},
  bowl:{start:{floor:CAT_BOWL.floor,x:CAT_BOWL.approachX+150},goal:{floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:CAT_BOWL.depth}},
  bowlAtApproach:{start:{floor:CAT_BOWL.floor,x:CAT_BOWL.approachX},goal:{floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:CAT_BOWL.depth}},
  depth:{start:{x:640},goal:{floor:1,x:640,z:.4}},
  walk:{start:{x:500},goal:{floor:1,x:900}},
};
test('CM-01, CM-02 — a visitor holding Lucy at any moment never moves her plan off its start points, and she never jumps',()=>{
  forAll(gen.record({plan:gen.pick(Object.keys(PLANS)),from:gen.float(0,8),hold:gen.float(0,7),side:gen.pick([-1,1]),dt:dtGen}),({plan,from,hold,side,dt})=>{
    const {start,goal}=PLANS[plan],m=laneCat({floor:start.floor??1,x:start.x});let arrived=null,t=0,hops=0;
    m.goTo(goal,()=>{arrived={x:m.x,z:m.z,onSofa:m.onSofa};});
    m.visitor=visitor(m,{side,on:()=>t>=from&&t<from+hold});
    let prev=snap(m),hopSeen=null;
    for(let i=0;i<90/dt&&!arrived;i++){
      m.update(dt);t+=dt;assertContinuous(prev,m,dt,plan);prev=snap(m);
      if(m.hop&&m.hop!==hopSeen){hopSeen=m.hop;hops++;assert.equal(m.x,m.hop.up?CAT_SOFA.floorX:CAT_SOFA.seatX,'a jump starts at its take-off point');}
    }
    assert.ok(arrived,`${plan} arrives`);
    assert.equal(arrived.x,goal.x);assert.equal(arrived.z,goal.z??(goal.x>=CAT_SOFA.seatX&&goal.floor===CAT_SOFA.floor?LOUNGE_SEAT.centerDepth:CAT_PORT.walkZ));
    if(plan.startsWith('sofa'))assert.equal(hops,1);
  },{runs:900});
});

// ---- CM-03: the give-way direction is defined for every queue, including an empty one
test('CM-03 — CatMotion.update never throws, whatever the visitor position and the queue',()=>{
  forAll(gen.record({x:gen.float(40,1360),exact:gen.bool(),offset:gen.float(-2,2),queue:gen.pick(['empty','walk','depth','stairWait']),dt:dtGen}),({x,exact,offset,queue,dt})=>{
    const m=laneCat({floor:1,x});
    if(queue==='walk')m.goTo({floor:1,x:x>700?300:1100});
    if(queue==='depth')m.goTo({floor:1,x,z:.4});
    if(queue==='stairWait')m.stairWait=1;
    // (the visitor exactly level with her is the case that read the x of an empty queue)
    m.visitor={active:true,planned:true,trafficPosition:{x:exact?(x-700)*.022:(x-700)*.022+offset,y:0,z:CAT_PORT.walkZ},blocksCat:()=>true};
    for(let i=0;i<4/dt;i++)m.update(dt);
  },{runs:900});
});

// ---- CM-04: the mouse keeps running while Lucy is held by a visitor
test('CM-04 — while a visitor holds Lucy in a chase, the visible mouse still advances every tick',()=>{
  let held=0;
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(400,1100),planned:gen.bool(),start:gen.float(0,2),hold:gen.float(.1,6),seed:gen.random(),dt:dtGen}),({floor,x,planned,start,hold,seed,dt})=>{
    const cat=restingRoutine(seed,{floor,x}),m=cat.motion,chase=cat.mouseChase;
    chase.appear(cat,floor);
    for(let i=0;i<30/dt&&!(chase.controlled&&['walk','run'].includes(chase.sim.mouse.phase));i++)cat.update(dt);
    if(!chase.controlled)return;
    let t=0,previous=chase.sim.mouse.travel;
    m.visitor={active:false,planned,get trafficPosition(){return {x:(m.x-700)*.022+chase.direction*.5,y:(870-m.y)*.016,z:m.z};},blocksCat:()=>false};
    for(let i=0;i<10/dt&&chase.sim.active;i++){
      m.visitor.active=t>=start&&t<start+hold;
      cat.update(dt);t+=dt;const mouse=chase.sim.mouse;
      if(m.visitor.active&&chase.visitorHeld>0)held++;
      if(mouse.visible&&['walk','run'].includes(mouse.phase))assert.ok(mouse.travel>previous,`mouse stopped at ${mouse.travel}`);
      previous=mouse.travel;
    }
  },{runs:240});
  assert.ok(held>0,'non-vacuous: Lucy was held in some runs');
});

// ---- CM-04 follow-up: because the mouse now runs on while Lucy is held, it can escape while she is still
// in her turn. When that turn ends she must brake and finish, not chase a mouse that has gone.
test('CM-04 — a mouse that escapes while a visitor holds Lucy mid-turn still lets the chase end in bounded time',()=>{
  let escaped=0;
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(450,1050),heading:gen.float(-Math.PI,Math.PI),into:gen.float(0,1),hold:gen.float(6,10),seed:gen.random(),dt:dtGen}),
    ({floor,x,heading,into,hold,seed,dt})=>{
      const cat=restingRoutine(seed,{floor,x,heading}),m=cat.motion,chase=cat.mouseChase;
      chase.appear(cat,floor);
      for(let i=0;i<40/dt&&chase.sim.cat.phase!=='turn';i++)cat.update(dt);
      if(chase.sim.cat.phase!=='turn')return;
      for(let t=0;t<into&&chase.sim.cat.phase==='turn';t+=dt)cat.update(dt);
      if(chase.sim.cat.phase!=='turn')return;
      // (an unplanned visitor never makes her give up, so only the end of the turn can end this chase)
      m.visitor={active:true,planned:false,get trafficPosition(){return {x:(m.x-700)*.022+chase.direction*.5,y:(870-m.y)*.016,z:m.z};},blocksCat:()=>false};
      for(let t=0;t<hold;t+=dt)cat.update(dt);
      m.visitor.active=false;
      if(chase.sim.mouse.visible||chase.sim.cat.phase!=='turn')return;
      escaped++;
      let t=0;for(;t<10&&chase.sim.active;t+=dt)cat.update(dt);
      assert.ok(!chase.sim.active,`chase still ${chase.sim.cat.phase} ${t.toFixed(1)} s after the visitor left`);
      assert.ok(!chase.controlled,'Lucy was not handed back to her routine');
    },{runs:160});
  assert.ok(escaped>40,`non-vacuous: the mouse escaped mid-turn in ${escaped} runs`);
});

// ---- CM-05: the follow pace never outlives following
test('CM-05 — whenever Lucy is not following, she moves at CAT_WALK_SPEED, however following ended',()=>{
  const events=gen.record({at:gen.float(0,12),kind:gen.pick(['mouse','fetch','stop','walk','rest'])});
  forAll(gen.record({seed:gen.random(),events:gen.array(events,1,5),dt:dtGen}),({seed,events,dt})=>{
    const actor=new CrewMotion({floor:1,x:620}),cat=restingRoutine(seed,{floor:1,x:500});cat.remaining=0;
    cat.mode='look';cat.companion=actor;actor.goTo({floor:1,x:1250});cat.follow();
    const pending=[...events].sort((a,b)=>a.at-b.at);let t=0;
    const check=()=>{if(cat.mode!=='follow')assert.equal(cat.motion.walkSpeed,CAT_WALK_SPEED,`mode ${cat.mode}`);};
    for(let i=0;i<20/dt;i++){
      while(pending.length&&pending[0].at<=t){const e=pending.shift();
        if(e.kind==='mouse')cat.mouseChase.appear(cat,cat.motion.floor);
        else if(e.kind==='fetch')cat.fetch();
        else if(e.kind==='stop')actor.queue=[];
        else if(e.kind==='walk')actor.goTo({floor:1,x:300+e.at*60});
        else if(!cat.motion.busy)cat.rest('look',3);
        check();
      }
      actor.update(dt);cat.update(dt,actor);t+=dt;check();
    }
  },{runs:360});
});

// ---- CM-06: the rendered yaw is continuous when a chase is given up during its turn
test('CM-06 — giving up a chase during Lucy\'s turn never snaps her rendered heading',()=>{
  let cancelledInTurn=0;
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(450,1050),heading:gen.float(-Math.PI,Math.PI),into:gen.float(0,1.2),how:gen.pick(['fetch','visitor','bunk']),seed:gen.random(),dt:dtGen}),
    ({floor,x,heading,into,how,seed,dt})=>{
      const cat=restingRoutine(seed,{floor,x,heading}),m=cat.motion,chase=cat.mouseChase;
      chase.appear(cat,floor);
      for(let i=0;i<40/dt&&chase.sim.cat.phase!=='turn';i++)cat.update(dt);
      if(chase.sim.cat.phase!=='turn')return;
      for(let t=0;t<into&&chase.sim.cat.phase==='turn';t+=dt)cat.update(dt);
      if(chase.sim.cat.phase!=='turn')return;
      cancelledInTurn++;
      let previous=cat.poseYaw;
      if(how==='fetch'){cat.fetch();assert.ok(Math.abs(wrap(cat.poseYaw-previous))<1e-12,'fetch snapped the heading');}
      if(how==='visitor')m.visitor={active:true,planned:true,get trafficPosition(){return {x:(m.x-700)*.022+chase.direction*.5,y:(870-m.y)*.016,z:m.z};},blocksCat:()=>false};
      for(let i=0;i<6/dt;i++){
        cat.update(dt);const yaw=cat.poseYaw;
        assert.ok(Math.abs(wrap(yaw-previous))<=7*dt+1e-9,`yaw jump ${wrap(yaw-previous)} (${how})`);previous=yaw;
      }
    },{runs:450});
  assert.ok(cancelledInTurn>20,'non-vacuous: chases were given up mid-turn');
});

// ---- CM-07: the drawn chase turn goes the same way round as the chase itself, whatever the heading's winding
test('CM-07 — the rendered chase turn has exactly the simulated turn\'s delta, for headings wound up to ±1e4 rad',()=>{
  let turned=0;
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(450,1050),winding:gen.int(-1600,1600),base:gen.float(-Math.PI,Math.PI),half:gen.bool(.5),tiny:gen.float(-1e-12,1e-12),seed:gen.random()}),
    ({floor,x,winding,base,half,tiny,seed})=>{
      const cat=restingRoutine(seed,{floor,x}),chase=cat.mouseChase;
      // (a half turn is the delicate case: 2πk - d·π/2 + rounding)
      const d=(x-700)*.022-MOUSE_ROUTES[floor].center>0?-1:1;
      cat.motion.heading=2*Math.PI*winding+(half?-d*Math.PI/2+tiny:base);
      chase.appear(cat,floor);
      for(let i=0;i<40*60&&chase.sim.cat.phase!=='turn'&&chase.sim.cat.phase!=='chase';i++)cat.update(1/60);
      if(chase.sim.cat.phase!=='turn')return;
      turned++;assert.equal(cat.motion.turn.delta,chase.sim.turnDelta);
      for(let i=0;i<120&&chase.sim.cat.phase==='turn';i++){cat.update(1/60);if(cat.motion.turn)assert.ok(Math.abs(wrap(sampleCatTurn(cat.motion.turn).yaw-chase.sim.cat.yaw))<.6);}
      assert.ok(Math.abs(cat.motion.heading-(chase.sim.startYaw+chase.sim.turnDelta))<1e-9,'ends exactly where the chase faces');
    },{runs:600});
  assert.ok(turned>50,`non-vacuous: ${turned} chase turns`);
});

// ---- CM-08: braking at the route's end overruns the stop by under a millimetre (accepted)
test('CM-08 — a chasing cat that starts inside its stop passes it by less than 1 mm',()=>{
  const routes=[...MOUSE_ROUTES,OPENING_MOUSE_ROUTE];let worst=0;
  forAll(gen.record({route:gen.int(0,routes.length-1),cx:gen.float(-6,6),overtake:gen.bool(),dt:dtGen}),({route,cx,overtake,dt})=>{
    const r=routes[route],sim=new MouseChase({random:()=>.5});sim.route=r;Object.assign(sim.cat,{x:cx,floor:0,yaw:cx>0?-Math.PI/2:Math.PI/2});
    sim.appear(0,{overtake});if(overtake){sim.mouse.spotted=true;sim.mouse.phase='run';sim.cat.phase='notice';}
    const d=sim.direction,stop=r.stopX(d);if(cx*d>stop)return;
    for(let i=0;i<120/dt&&sim.active;i++){sim.update(dt);worst=Math.max(worst,sim.cat.x*d-stop);assert.ok(sim.cat.x*d<=stop+1e-3,`overrun ${sim.cat.x*d-stop}`);}
  },{runs:450});
  assert.ok(worst<1e-3);
});

// ---- CM-09: waiting between the cat and the crew is never mutual
test('CM-09 — Milo waiting for Lucy and Lucy waiting for Milo never hold at the same time',()=>{
  const order=gen.record({at:gen.float(0,40),floor:gen.int(1,2),x:gen.float(200,1250),bowl:gen.bool(.3)});
  forAll(gen.record({seed:gen.random(),orders:gen.array(order,2,8),crew:gen.array(order,2,8),dt:dtGen}),({seed,orders,crew,dt})=>{
    const cat=restingRoutine(seed,{floor:2,x:500,chase:false}),actor=new CrewMotion({floor:2,x:900});
    const cats=[...orders].sort((a,b)=>a.at-b.at),walks=[...crew].sort((a,b)=>a.at-b.at);let t=0;
    for(let i=0;i<45/dt;i++){
      while(cats.length&&cats[0].at<=t){const o=cats.shift();cat.motion.goTo(o.bowl?{floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:CAT_BOWL.depth}:{floor:o.floor,x:o.x});}
      while(walks.length&&walks[0].at<=t){const o=walks.shift();actor.goTo({floor:2,x:o.x});}
      advanceCabinTraffic(actor,cat,dt);t+=dt;
      assert.ok(!(actor.waitingForCat&&cat.motion.waitingForCrew),'mutual wait');
    }
  },{runs:240});
});

// ---- CM-10, CM-11: the chase flags agree, and nobody changes deck or lane in a chase
test('CM-10, CM-11 — chase flags agree and a chase never changes Lucy\'s deck, height, lane or elevation, under any interruption',()=>{
  const events=gen.record({at:gen.float(0,30),kind:gen.pick(['mouse','fetch','depart','goTo','none'])});
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(350,1100),seed:gen.random(),events:gen.array(events,1,6),dt:dtGen}),({floor,x,seed,events,dt})=>{
    const cat=restingRoutine(seed,{floor,x}),m=cat.motion,chase=cat.mouseChase;chase.wait=gen.float(0,10)({next:seed});
    const pending=[...events].sort((a,b)=>a.at-b.at);let t=0,frozen=null;
    const check=()=>{
      assert.equal(chase.controlled,cat.mode==='chase');assert.equal(chase.controlled,Boolean(m.chase));
      if(chase.controlled){
        frozen??={floor:m.floor,y:m.y,z:m.z,elevation:m.elevation};
        assert.deepEqual({floor:m.floor,y:m.y,z:m.z,elevation:m.elevation},frozen);
        assert.equal(chase.sim.cat.floor,m.floor);assert.equal(chase.sim.mouse.floor,m.floor);
        assert.equal(m.y,FLOORS[m.floor].y);assert.equal(m.z,CAT_PORT.walkZ);assert.equal(m.elevation,0);
      }else frozen=null;
    };
    for(let i=0;i<40/dt;i++){
      while(pending.length&&pending[0].at<=t){const e=pending.shift();
        if(e.kind==='mouse')chase.appear(cat,m.floor);else if(e.kind==='fetch')cat.fetch();
        else if(e.kind==='depart')cat.depart(()=>{cat.mode='walk';m.goTo({floor:m.floor,x:900});},'walk');
        else if(e.kind==='goTo')m.goTo({floor:m.floor,x:400});
        check();
      }
      cat.update(dt);t+=dt;check();
    }
  },{runs:360});
});

// ---- CM-12, CM-13, CM-15, CM-29: queue contents, no passage with the stairs attached, standing on a deck
test('CM-12, CM-13, CM-15, CM-29 — with the stair tower, Lucy\'s queue holds only walks, depth steps and stair trips; she never uses a passage and stands on a deck between trips',()=>{
  const order=gen.record({at:gen.float(0,80),floor:gen.int(0,2),x:gen.float(250,1250),bowl:gen.bool(.2)});
  forAll(gen.record({seed:gen.random(),orders:gen.array(order,1,6),block:gen.array(gen.tuple(gen.float(0,100),gen.float(0,6)),0,4),crowd:gen.bool(.3)}),({seed,orders,block,crowd})=>{
    const stairs=new CabinStairs({right:true}),cat=restingRoutine(seed,{floor:1,x:700,chase:false}),m=cat.motion;m.stairs=stairs;
    const other={};if(crowd)stairs.enter(other,'crew',stairTrip(1,0,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ}),.2);
    let t=0,emptySince=null;
    m.visitor=visitor(m,{on:()=>block.some(([from,hold])=>t>=from&&t<from+hold)});
    const pending=[...orders].sort((a,b)=>a.at-b.at);
    for(let i=0;i<120*60;i++){
      while(pending.length&&pending[0].at<=t){const o=pending.shift();m.goTo(o.bowl?{floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:CAT_BOWL.depth}:{floor:o.floor,x:o.x});}
      if(crowd&&t>30)stairs.leave(other);
      stairs.update(1/60);cat.update(1/60);t+=1/60;
      for(const s of m.queue)assert.ok(['walk','depth','stairs'].includes(s.type),s.type);
      assert.equal(m.climbing,false);assert.equal(m.portal,null);
      assert.ok([0,1,2].includes(m.floor));
      if(!m.onStairTrip())assert.equal(m.y,FLOORS[m.floor].y);
      // CM-29 (accepted): only a give-way walk may stand in the queue of a cat waiting by the stairs
      if(m.stairWait!=null)assert.ok(m.queue.every(s=>s.giveWay),JSON.stringify(m.queue));
      if(m.stairWait!=null&&!m.queue.length){emptySince??=t;assert.ok(t-emptySince<=1+1e-9,'asks again within CAT_STAIR_RETRY');}
      else emptySince=null;
    }
  },{runs:120});
});
test('CM-13, CM-15 — lemma (exhaustive over the three decks): the stair trip\'s cabin end converts back to the deck height exactly',()=>{
  for(let f=0;f<3;f++){
    assert.equal(toPxY(CABIN_FLOOR_Y[f]),FLOORS[f].y);
    for(let g=0;g<3;g++)if(g!==f){
      const trip=stairTrip(f,g,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ});
      for(let i=0;i<=200;i++)assert.equal(toPxY(trip.frame(trip.enterLength*i/200).y),FLOORS[f].y);
      assert.equal(toPxY(trip.frame(trip.length).y),FLOORS[g].y);
    }
  }
});

// ---- CM-14: sofa consistency
test('CM-14 — on the sofa Lucy stays on the seat at its height and depth, whoever holds her up',()=>{
  forAll(gen.record({to:gen.float(CAT_SOFA.seatX,1080),from:gen.float(0,3),hold:gen.float(0,8),side:gen.pick([-1,1]),then:gen.pick([800,1040,'deck2']),dt:dtGen}),({to,from,hold,side,then,dt})=>{
    const m=laneCat({floor:CAT_SOFA.floor,x:CAT_SOFA.seatX});Object.assign(m,{onSofa:true,elevation:LOUNGE_SEAT.top,z:LOUNGE_SEAT.centerDepth});
    let t=0;m.visitor=visitor(m,{side,on:()=>t>=from&&t<from+hold});
    m.goTo({floor:CAT_SOFA.floor,x:to},()=>m.goTo(then==='deck2'?{floor:2,x:900}:{floor:CAT_SOFA.floor,x:then}));
    for(let i=0;i<60/dt;i++){
      m.update(dt);t+=dt;
      if(m.onSofa&&!m.hop){assert.equal(m.floor,CAT_SOFA.floor);assert.ok(m.x>=CAT_SOFA.seatX,`off the seat at ${m.x}`);assert.equal(m.elevation,LOUNGE_SEAT.top);assert.equal(m.z,LOUNGE_SEAT.centerDepth);}
      if(!m.onSofa&&!m.hop)assert.equal(m.elevation,0);
    }
  },{runs:600});
});

// ---- CM-16, CM-17: turn durations and end points
test('CM-16, CM-17 — every cat turn lasts a positive time and starts and ends exactly at its end yaws (body, head, tail and feet)',()=>{
  assert.ok(BUNK_PHASE_SECONDS.waking-CAT_WAKE_RISE-.3>0,'the bunk turn has room');
  forAll(gen.record({from:gen.float(-50,50),to:gen.float(-50,50),duration:gen.pick([null,1.15,4,BUNK_PHASE_SECONDS.waking-CAT_WAKE_RISE-.3])}),({from,to,duration})=>{
    const turn=createCatTurn(from,to,duration?{duration}:{});
    assert.ok(turn.duration>0&&Math.abs(turn.delta)<=Math.PI);
    const start=sampleCatTurn({...turn,age:0}),end=sampleCatTurn({...turn,age:turn.duration});
    for(const s of [start,end])assert.ok(s.weight>=0&&s.weight<=1);
    for(const key of ['yaw','headYaw','frontYaw','rearYaw','tailYaw'])assert.equal(start[key],from);
    for(const key of ['yaw','headYaw','frontYaw','rearYaw','tailYaw'])assert.ok(Math.abs(end[key]-(from+turn.delta))<1e-12,key);
    for(const foot of Object.values(start.feet))assert.equal(foot.yaw,from);
    for(const foot of Object.values(end.feet)){assert.ok(Math.abs(foot.yaw-(from+turn.delta))<1e-12);assert.ok(Math.abs(foot.lift)<1e-12);}
    assert.ok(Math.abs(wrap(from+turn.delta-to))<1e-9,'reaches the target heading');
  },{runs:1500});
});

// ---- CM-18: passage doors
test('CM-18 — exhaustive over deck pairs, levels and phase seams: passage doors open in [0,1] without a jump',()=>{
  const phases=['turnIn','open','enter','close','transit','reopen','exit','shut','turnOut'];
  for(let from=0;from<3;from++)for(let to=0;to<3;to++)if(from!==to)for(let level=0;level<3;level++){
    for(let i=1;i<phases.length;i++){
      const end=catPortOpening({phase:phases[i-1],from,to,age:1,duration:1},level),start=catPortOpening({phase:phases[i],from,to,age:0,duration:1},level);
      assert.equal(end,start,`${phases[i-1]}->${phases[i]} level ${level} (${from}->${to})`);
    }
    for(const phase of phases)for(let k=0;k<=20;k++){const v=catPortOpening({phase,from,to,age:k/20,duration:1},level);assert.ok(v>=0&&v<=1);}
    assert.equal(catPortOpening(null,level),0);
  }
});

// ---- CM-19: approved rest plateau (data-dependent)
test('CM-19 — exhaustive over the baked frames: an early release jumps the rest clip between poses that already match',()=>{
  const poses=JSON.parse(fs.readFileSync(new URL('../public/assets/obs/lucy/lucy-approved.json',import.meta.url)));
  for(const mode of Object.keys(APPROVED_RESTS)){
    const clip=APPROVED_RESTS[mode],rest=poses.rests[mode],frame=t=>rest.frames[Math.round(t*rest.fps)];
    const target=frame(clip.duration-clip.exit);
    // a release at age a jumps from min(a,hold) to duration-exit, for any a >= entry
    for(let t=clip.entry;t<=clip.hold+1e-9;t+=1/rest.fps){
      const f=frame(t);
      for(const bone of Object.keys(target)){
        const [a,b]=[f[bone].q,target[bone].q],dot=Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]);
        assert.ok(2*Math.acos(Math.min(1,dot))<.01,`${mode} ${bone} at ${t.toFixed(2)} s`);
        assert.ok(Math.hypot(...f[bone].p.map((v,i)=>v-target[bone].p[i]))<.001,`${mode} ${bone} position at ${t.toFixed(2)} s`);
      }
    }
  }
});

// ---- CM-22: mouse gait
test('CM-22 — mouse stance paws are fixed in the world, swings only move forward, and all paws are down after the emergence',()=>{
  forAll(gen.record({d:gen.float(0,30),h:gen.float(1e-6,1e-3)}),({d,h})=>{
    const a=mouseRunCycle(d).feet,b=mouseRunCycle(d+h).feet;
    for(const key of Object.keys(a)){
      const world=(d+h+b[key].z)-(d+a[key].z);
      if(a[key].planted&&b[key].planted&&b[key].z<=a[key].z)assert.ok(Math.abs(world)<1e-12,`${key} slides ${world}`);
      assert.ok(world>=-1e-12,`${key} moves backward ${world}`);
    }
  },{runs:1500});
  for(const foot of Object.values(mouseRunCycle(3*MOUSE_STRIDE).feet))assert.equal(foot.planted,true);
  assert.equal(mouseRunCycle(.58).phase,0);
});

// ---- CM-23, CM-24: mouse route geometry and indexing
test('CM-23, CM-24 — exhaustive over the authored routes: fillets fit their segments, routes stay on the deck, one route per deck',()=>{
  assert.equal(MOUSE_ROUTES.length,FLOORS.length);
  for(const route of [...MOUSE_ROUTES,OPENING_MOUSE_ROUTE]){
    const p=route.points;
    for(let i=1;i<p.length-1;i++){
      const before=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]),after=Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1]);
      assert.ok(before>0&&after>0);
    }
    // (the opening one begins under the berth, in the room for the feet)
    for(const [x,z]of p)assert.ok((z>=CABIN_AISLE.deckBack||(route===OPENING_MOUSE_ROUTE&&Math.abs(x-BERTH.x)<BERTH.toe.half-.045&&z>BERTH.toe.rear+.045))&&z<=CABIN_AISLE.deckFront);
    for(let k=0;k<=400;k++){const s=route.sample(route.length*k/400);assert.ok(s.z>=Math.min(...p.map(q=>q[1]))-1e-9&&s.z<=Math.max(...p.map(q=>q[1]))+1e-9);}
  }
  forAll(gen.float(0,1),r=>{
    const chase=new CatRoutine(new Supplies(),{random:()=>r,mouseChase:true}).mouseChase,cat=restingRoutine(()=>r);
    assert.equal(chase.appear(cat),true);assert.ok(chase.sim.route);
  },{runs:600});
  const edge=new CatRoutine(new Supplies(),{random:()=>1-2**-53,mouseChase:true}).mouseChase;assert.equal(edge.appear(restingRoutine(()=>.5)),true);
});

// ---- CM-25: mouse travel
test('CM-25 — the visible mouse never goes back, never passes its route\'s end, and its gait distance is its travel, also while Lucy is held',()=>{
  forAll(gen.record({route:gen.int(0,3),overtake:gen.bool(),hold:gen.array(gen.bool(.3),20,20),dt:dtGen,seed:gen.random()}),({route,overtake,hold,dt,seed})=>{
    const sim=new MouseChase({random:seed});sim.route=[...MOUSE_ROUTES,OPENING_MOUSE_ROUTE][route];sim.appear(0,{overtake});
    let travel=sim.mouse.travel,distance=sim.mouse.distance;
    for(let i=0;i<40/dt&&sim.active;i++){
      sim.holdCat=hold[i%hold.length];sim.update(dt);const m=sim.mouse;
      if(!m.visible)break;
      assert.ok(m.travel>=travel&&m.travel<=sim.route.length&&m.speed>=0);
      assert.ok(Math.abs((m.distance-distance)-(m.travel-travel))<1e-12);
      travel=m.travel;distance=m.distance;
    }
  },{runs:450});
});

// ---- CM-26: determinism
test('CM-26 — the cat, her motion and the mouse chase use only the injected random stream (bounded simulation)',()=>{
  const run=seed=>{
    const random=mulberry32(seed),real=Math.random;Math.random=()=>{throw new Error('Math.random used');};
    try{
      const stairs=new CabinStairs({right:true}),cat=new CatRoutine(new Supplies(),{random,turns:true,mouseChase:true}),actor=new CrewMotion({floor:0,x:300});
      cat.motion.stairs=stairs;actor.stairs=stairs;const trace=[];
      for(let i=0;i<6*60*60;i++){stairs.update(1/60);if(i%600===0)actor.goTo({floor:Math.floor(random()*3),x:200+random()*900});advanceCabinTraffic(actor,cat,1/60);
        if(i%30===0)trace.push(cat.mode,cat.motion.x,cat.motion.z,cat.motion.floor,cat.mouseChase.sim.mouse.travel,cat.motion.heading,cat.hunger);}
      return trace;
    }finally{Math.random=real;}
  };
  for(const seed of [1,2,3])assert.deepEqual(run(seed),run(seed));
});

// ---- CM-27: needs stay in range
test('CM-27 — hunger, energy, grooming need and curiosity stay within [0, 100]',()=>{
  forAll(gen.record({seed:gen.random(),hunger:gen.float(0,100),energy:gen.float(0,100),groomNeed:gen.float(0,100),curiosity:gen.float(0,100),food:gen.bool()}),
    ({seed,hunger,energy,groomNeed,curiosity,food})=>{
      const care=new Supplies();if(!food)care.supplies.catfood=0;
      const cat=new CatRoutine(care,{random:seed,turns:true});Object.assign(cat,{hunger,energy,groomNeed,curiosity});
      for(let i=0;i<20*60*2;i++){cat.update(.5);for(const k of ['hunger','energy','groomNeed','curiosity'])assert.ok(cat[k]>=0&&cat[k]<=100,`${k}=${cat[k]}`);}
    },{runs:90});
});

// ---- CM-28: liveness against a visitor who walks as planned (randomised evidence)
test('CM-28 — a planned visitor in her lane holds Lucy at most CAT_GIVE_WAY.after (or the end of a turn on the spot) before she gives way',()=>{
  forAll(gen.record({x:gen.float(300,1100),goal:gen.float(200,1250),side:gen.pick([-1,1]),dt:dtGen,resting:gen.bool()}),({x,goal,side,dt,resting})=>{
    // (deck 2: on the sofa she does not give way at all, see CM-14)
    const m=laneCat({floor:2,x});if(!resting)m.goTo({floor:2,x:goal});
    // he holds her as CurtisRoutine.blocksCat does: when her next step ends within his 0.62 m clearance and no farther away
    const v=visitor(m,{side,on:(cat,step)=>{const s=m.queue[0],next=s?.type==='walk'?m.x+Math.sign(s.x-m.x)*Math.min(Math.abs(s.x-m.x),m.walkSpeed*step):m.x;
      const before=Math.abs((m.x-700)*.022-v.fixed),after=Math.abs((next-700)*.022-v.fixed);return after<.62&&after<before+1e-8;}});
    v.fixed=(x-700)*.022+side*.5;Object.defineProperty(v,'trafficPosition',{get:()=>({x:v.fixed,y:(870-m.y)*.016,z:m.z})});
    m.visitor=v;let still=0;
    for(let i=0;i<20/dt;i++){
      const before=m.x;m.update(dt);
      still=m.x===before&&m.visitorHold>0?still+dt:0;
      // (a turn on the spot under way is finished first: at most .75+.65π s)
      assert.ok(still<=Math.max(CAT_GIVE_WAY.after,.75+.65*Math.PI)+2*dt+1e-9||Math.abs(m.x-CAT_GIVE_WAY.min)<70||Math.abs(m.x-CAT_GIVE_WAY.max)<70,`held ${still} s at ${m.x}`);
    }
  },{runs:600});
});

// ---- CM-30: interruptions leave no stale give-way or turn state
test('CM-30 — whoever replaces Lucy\'s plan during a give-way, a hold right after it is answered by a new give-way; a pending heading only exists with a turn',()=>{
  const bound=Math.max(CAT_GIVE_WAY.after,.75+.65*Math.PI),reached={chase:0,goTo:0,bunk:0};
  forAll(gen.record({x:gen.float(400,1000),side:gen.pick([-1,1]),how:gen.pick(['chase','goTo','bunk']),seed:gen.random(),dt:dtGen}),({x,side,how,seed,dt})=>{
    const cat=restingRoutine(seed,{floor:2,x}),m=cat.motion,givingWay=()=>m.queue[0]?.giveWay===true;let blocking=true;
    m.visitor=visitor(m,{side,on:()=>blocking});
    for(let i=0;i<4/dt&&!givingWay();i++)cat.update(dt);
    assert.equal(givingWay(),true,'first give-way');
    // she sets off on it (turned round, walking away) ...
    blocking=false;for(let i=0;i<4/dt&&m.turn;i++)cat.update(dt);
    if(!givingWay())return;
    // ... when something else replaces her plan
    if(how==='goTo')m.goTo({floor:2,x:x-side*200});
    if(how==='chase'){chaseNow(cat);if(!cat.mouseChase.controlled)return;}
    if(how==='bunk')cat.beginBunkWake({phase:'done',age:0});
    blocking=true;let held=0;
    for(let i=0;i<60/dt&&(cat.mouseChase.controlled||cat.bunkWake);i++){cat.update(dt);if(m.pendingHeading!==undefined)assert.ok(m.turn,'pending heading without a turn');}
    for(let i=0;i<(bound+1)/dt&&!givingWay();i++){cat.update(dt);held+=dt;if(m.pendingHeading!==undefined)assert.ok(m.turn,'pending heading without a turn');}
    assert.equal(givingWay(),true,`no new give-way after ${held.toFixed(2)} s (${how})`);
    assert.ok(held<=bound+2*dt+1e-9);reached[how]++;
  },{runs:450});
  for(const [how,n]of Object.entries(reached))assert.ok(n>5,`non-vacuous: ${how} reached ${n} times`);
});
// start a chase at once (Lucy on her lane, a mouse already running on her deck)
function chaseNow(cat){
  const chase=cat.mouseChase;chase.appear(cat,cat.motion.floor);
  Object.assign(chase.sim.mouse,{age:20,phase:'run',spotted:true,travel:1,distance:1});chase.begin(cat);
}
