// Property-based tests for the bugs fixed so far where Curtis and the droid meet the rest of the
// cabin: the production cabin as a whole, the stairs, the lounge, the cat's chase and bowl, the
// crew lane beside the robot, and the sounds driven by their footfalls. Each generalises the
// example that once failed. Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {CurtisRoutine,CURTIS} from '../src/obs/curtis-routine.js';
import {CrewMotion,CatMotion,CatRoutine,Supplies,advanceCabinTraffic,ROBOT_DETOUR,FLOORS as STATE_FLOORS} from '../src/obs/state.js';
import {DroidRoutine,DROID_FLOORS,DROID_LANE} from '../src/obs/droid-routine.js';
import {CabinBrain} from '../src/obs/brain.js';
import {CabinStairs,cabinBodies} from '../src/obs/stair-traffic.js';
import {stairTrip} from '../src/obs/stair-trip.js';
import {worldActor,CREW_CLEARANCE} from '../src/obs/curtis-traffic.js';
import {AirlockPassage} from '../src/obs/airlock.js';
import {PlantBed} from '../src/obs/plant-state.js';
import {CabinSoundEvents} from '../src/obs/sound-events.js';
import {sampleDroidServicePose} from '../src/obs/droid-service.js';
import {humanTripDistance} from '../src/obs/human-stair-gait.js';
import {HUMAN_PACE,STAIRS} from '../src/obs/stair-route.js';
import {CAT_PORT,CAT_BOWL,LOUNGE_TABLE,FLOORS} from '../src/obs/layout.js';
import {DROID_WALK_CYCLE_DISTANCE} from '../src/obs/pace.js';
import {STAIR_ROUTE_LENGTH,stairContact,StairTraffic,ROBOT_ROUTE_LENGTH,stairRouteLength} from '../studies/stairs/route.js';
import walkCycle from '../src/obs/milo-walk-cycle.json' with {type:'json'};

const dt=1/60;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// The production cabin (obs/src/obs/main.js: CabinStairs({right:true}), planned crew and visitor,
// the cat with turns and the mouse chase, the droid and the brain, wired in the same tick order),
// with Math.random seeded. The view's figure is emulated turning toward Curtis's heading.
function cabin(seed,seconds,each){
  let rng=(seed*2654435761)>>>0;const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const original=Math.random;Math.random=random;
  try{
    const care=new Supplies(),stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true}),cat=new CatRoutine(care,{turns:true,mouseChase:true});
    actor.stairs=stairs;cat.motion.stairs=stairs;
    const scene={time:{delayedCall(){}},sound:{add:()=>({play(){},once(){},destroy(){}})},obsUI:new Proxy({},{get:()=>()=>{}})};
    const brain=new CabinBrain(scene,actor,{care,name:'MILO'}),airlock=new AirlockPassage();
    const crewDepth=a=>brain.smokingVisit?.pose?.depth??worldActor(a).z;
    const droid=new DroidRoutine({care,brain,actor,cat});droid.stairs=stairs;brain.droidRoutine=droid;
    const curtis=new CurtisRoutine({planned:true,opening:true});curtis.ready=true;curtis.stairs=stairs;
    stairs.bodies=cabinBodies({actor,droid,catMotion:cat.motion,curtis,crewDepth});
    droid.visitor=curtis;cat.motion.visitor=curtis;brain.catRoutine=cat;brain.beginWakeUp();
    for(let i=0;i<seconds*60;i++){
      stairs.update(dt);care.update(dt);airlock.update(dt,actor,brain.environment);
      curtis.update(dt,{actor,droid,cat,brain});
      {const y=curtis.viewYaw??curtis.yaw,d=Math.atan2(Math.sin(curtis.yaw-y),Math.cos(curtis.yaw-y));curtis.viewYaw=curtis.active?y+Math.sign(d)*Math.min(Math.abs(d),3*dt):null;}
      actor.waitingForVisitor=curtis.blocksCrew(actor,dt);
      actor.waitingForDroid=droid.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt,droid);brain.update(dt);droid.update(dt);
      each({t:i*dt,curtis,actor,droid,cat,brain});
    }
    return {curtis};
  }finally{Math.random=original;}
}

// bug: MB-04, CURTIS-09
test('in the production cabin nobody waits over 60 s, Curtis and Milo never hold each other 45 s, and visits finish (bug: MB-04, CURTIS-09)',()=>{
  forAll(gen.int(1,1e6),seed=>{
    let curtisWait=0,mutual=0,still=0,visit=null,last=null,droidWait=0;
    const {curtis}=cabin(seed,12*60,({t,curtis,actor,droid})=>{
      curtisWait=curtis.active&&curtis.waiting?curtisWait+dt:0;
      mutual=curtis.waiting&&actor.waitingForVisitor?mutual+dt:0;
      droidWait=droid.waiting?droidWait+dt:0;
      const p=curtis.trafficPosition,walking=curtis.active&&['walk','stairs'].includes(curtis.step?.kind);
      still=walking&&last&&flat(p,last)<1e-9&&p.y===last.y?still+dt:0;last=p;
      if(curtis.active)visit??=t;else if(visit!==null){assert.ok(t-visit<400,`a visit of ${(t-visit).toFixed(0)} s`);visit=null;}
      assert.ok(curtisWait<60,`Curtis waits ${curtisWait.toFixed(0)} s at ${t.toFixed(0)} s`);
      assert.ok(mutual<45,`Curtis and Milo hold each other at ${t.toFixed(0)} s`);
      assert.ok(still<60,`Curtis stands still on his way for ${still.toFixed(0)} s at ${t.toFixed(0)} s`);
      assert.ok(droidWait<60,`the droid waits ${droidWait.toFixed(0)} s at ${t.toFixed(0)} s`);
    });
    assert.ok(curtis.visits>=1);
  },{runs:2,seed:1});
});

test('in the production cabin Curtis starts down the ladder 5 to 12 s after Milo has got up: it is kept free for him',()=>{
  forAll(gen.int(1,1e6),seed=>{
    let up=null,down=null;
    cabin(seed,42,({t,curtis,brain})=>{
      if(!brain.openingWake)up??=t;
      if(curtis.active&&curtis.position.y<CURTIS.top-.01)down??=t;
    });
    assert.ok(up!==null&&down!==null,'he comes');
    assert.ok(down-up>=5-.05&&down-up<12,`${(down-up).toFixed(1)} s after Milo is up`);
  },{runs:16});
});

// bug: STAIR-08
test('Curtis and the droid meeting at a stair exit at any moment both get on (bug: STAIR-08)',()=>{
  forAll(gen.record({delay:gen.float(6,13),x:gen.float(-7,-4),droidTo:gen.float(-2,8),droidFloor:gen.pick([1,2])}),({delay,x,droidTo,droidFloor})=>{
    const stairs=new CabinStairs({quickest:false}),c=new CurtisRoutine({planned:true,random:()=>.3,firstDelay:Infinity});c.stairs=stairs;c.active=true;
    c.position={x:-8,y:3.392,z:.78};c.changeDeck(1,0);c.aisleTo(x,0);
    const droid=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null},actor:null,cat:{mode:'sleep'}});
    droid.stairs=stairs;droid.visitor=c;droid.position={x:-11.92,y:DROID_FLOORS[0],z:-.52,floor:0,yaw:Math.PI/2};droid.plan={...droid.position};droid.job='feed';
    let started=false,done=false;
    for(let i=0;i<240*60&&!(done&&c.steps.length===0);i++){
      const t=i/60;if(!started&&t>=delay){droid.travel(droidFloor,droidTo,DROID_LANE);droid.add('release',.1,()=>{done=true;droid.job=null;});started=true;}
      stairs.update(dt);c.update(dt,{droid});if(started&&!done)droid.update(dt);
      {const y=c.viewYaw??c.yaw,d=Math.atan2(Math.sin(c.yaw-y),Math.cos(c.yaw-y));c.viewYaw=y+Math.sign(d)*Math.min(Math.abs(d),3*dt);}
    }
    assert.ok(done,'the droid finishes');assert.equal(c.steps.length,0,'the visitor finishes');
  },{runs:12});
});

// bug: MB-12, MB-18, LOUNGE-01
test('Milo passes Curtis seated, sitting down or getting up, keeps clear of him and the table, never faster than his pace (bug: MB-12, MB-18, LOUNGE-01)',()=>{
  forAll(gen.record({dt:gen.pick([1/120,1/60,1/30]),from:gen.float(2,4.5),to:gen.float(9,11),back:gen.bool(),rise:gen.float(0,15),pause:gen.int(0,30),away:gen.pick([1,10.5])}),({dt:tick,from,to,back,rise,pause,away})=>{
    // (seated, he rises after `rise` s, steps out onto the aisle and walks off as on a visit)
    const curtis=new CurtisRoutine({planned:true,firstDelay:Infinity});curtis.active=true;
    curtis.position={x:CURTIS.seatX,y:3.392,z:.06};curtis.hold('relax',rise);curtis.add('stand',{x:CURTIS.seatX,y:3.392,z:.43},2.2);
    curtis.walk(CURTIS.seatX,3.392,.78);curtis.aisleTo(away,1);curtis.hold('window',120);
    const actor=new CrewMotion({floor:1,x:700+(back?to:from)/.022});actor.goTo({floor:1,x:700+(back?from:to)/.022});
    for(let i=0;i<90/tick&&actor.busy;i++){
      if(i===pause){const before=JSON.stringify([worldActor(actor),actor.walkDistance]);actor.update(0);curtis.update(0,{actor});assert.equal(JSON.stringify([worldActor(actor),actor.walkDistance]),before,'a pause moves nobody');}
      curtis.update(tick,{actor});
      {const y=curtis.viewYaw??curtis.yaw,d=Math.atan2(Math.sin(curtis.yaw-y),Math.cos(curtis.yaw-y));curtis.viewYaw=y+Math.sign(d)*Math.min(Math.abs(d),3*tick);}
      actor.waitingForVisitor=curtis.blocksCrew(actor,tick);
      const before=worldActor(actor),distance=actor.walkDistance;
      if(!actor.waitingForVisitor)actor.update(tick);
      const after=worldActor(actor),travelled=Math.hypot(after.x-before.x,after.z-before.z);
      assert.ok(travelled<=actor.walkSpeed*.022*tick*1.04+1e-9,`${(travelled/tick).toFixed(2)} m/s on the curve`);
      assert.ok(Math.abs((actor.walkDistance-distance)*.022-travelled)<1e-6,'the gait advances by the distance along the curve');
      const seated=['sit','relax'].includes(curtis.step?.kind),gap=flat(after,curtis.trafficPosition);
      // (seated, the detour keeps the full clearance; once he is up and about, short of touching)
      assert.ok(gap>(seated?CREW_CLEARANCE+.05:.45),`${gap.toFixed(2)} m from Curtis (${curtis.step?.kind})`);
      assert.ok(Math.hypot(Math.max(0,Math.abs(after.x-LOUNGE_TABLE.x)-LOUNGE_TABLE.width/2),Math.max(0,Math.abs(after.z-LOUNGE_TABLE.z)-LOUNGE_TABLE.depth/2))>.3,'clear of the table');
    }
    assert.equal(actor.busy,false,'Milo gets by');
  },{runs:30});
});

// Three of them where only one can get past another: Milo and Curtis coming towards each other in front of the lounge
// table with Lucy in between, on her way past Curtis or to the sofa. Whichever of the three waited for whichever, they
// stood there for good. (side: Curtis comes from the left, to the coffee machine, or from the right, along the deck)
test('Lucy caught between Milo and Curtis in front of the lounge table: Milo goes back out once and the men get on',()=>{
  const px=x=>700+x/.022,run=({side,gap,milo,lucy,sofa})=>{
    const stairs=new CabinStairs({right:true}),curtis=new CurtisRoutine({planned:true,firstDelay:Infinity,random:()=>.5});curtis.stairs=stairs;curtis.active=true;
    const at=x=>LOUNGE_TABLE.x+side*(x-LOUNGE_TABLE.x);
    curtis.position={x:at(LOUNGE_TABLE.x-gap),y:3.392,z:.78};
    if(side>0)curtis.coffee();else{curtis.aisleTo(-6,1);curtis.hold('coffee',30);}
    const actor=new CrewMotion({floor:1,x:px(at(milo)),planned:true}),cat=new CatRoutine(new Supplies(),{turns:true,mouseChase:true,random:()=>.5}),m=cat.motion;actor.stairs=stairs;m.stairs=stairs;
    actor.goTo({floor:1,x:px(side>0?2:11)});
    Object.assign(m,{floor:1,x:px(at(lucy)),y:STATE_FLOORS[1].y,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:side*Math.PI/2,facing:side,turn:null,visitor:curtis});
    Object.assign(cat,{mode:'walk',modeTime:0,remaining:100,hunger:90,energy:90});
    const rest=()=>{cat.mode='idle';cat.remaining=600;};
    if(sofa)m.goTo({floor:1,x:px(10.6)},rest);else{m.queue=[{type:'walk',x:px(side>0?11.9:3)}];m.onArrive=rest;}
    let time=0,backs=0,last=null,through=false;
    for(;time<110&&(actor.busy||!through);time+=dt){
      stairs.update(dt);curtis.update(dt,{actor,cat});through||=curtis.step?.kind==='coffee';
      {const y=curtis.viewYaw??curtis.yaw,d=Math.atan2(Math.sin(curtis.yaw-y),Math.cos(curtis.yaw-y));curtis.viewYaw=y+Math.sign(d)*Math.min(Math.abs(d),3*dt);}
      actor.waitingForVisitor=curtis.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt);
      if(actor.letPast&&actor.letPast!==last)backs++;last=actor.letPast??null;
      assert.ok(flat(worldActor(actor),curtis.trafficPosition)>.45,`Milo ${flat(worldActor(actor),curtis.trafficPosition).toFixed(2)} m from Curtis`);
    }
    assert.ok(time<110,`somebody is stuck: Milo ${actor.busy}, Curtis ${curtis.step?.kind}`);
    return backs;
  };
  let caught=0;
  const sample=o=>{const backs=run(o);assert.ok(backs<=2,`Milo went back ${backs} times`);caught+=backs>0;};
  // (each of these once stayed stuck in its own way)
  for(const o of [{side:1,gap:3.069,milo:8.485,lucy:7.368,sofa:false},{side:-1,gap:2.934,milo:8.155,lucy:7.075,sofa:false},{side:1,gap:2.932,milo:8.421,lucy:7.357,sofa:true},
    {side:-1,gap:2.582,milo:8.380,lucy:7.248,sofa:true},{side:-1,gap:3.176,milo:8.025,lucy:7.436,sofa:false}])sample(o);
  forAll(gen.record({side:gen.pick([1,-1]),gap:gen.float(2.1,3.2),milo:gen.float(8.0,8.5),lucy:gen.float(6.9,7.5),sofa:gen.bool()}),sample,{runs:9});
  assert.ok(caught>3,'the three do meet there');
});

// bug: MB-05
test('a chase held up by a planned Curtis standing in her way gives up after 3 s (bug: MB-05)',()=>{
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(400,1000),ahead:gen.float(.1,.69),dz:gen.float(-.6,.6),facing:gen.pick([-1,1])}),({floor,x,ahead,dz,facing})=>{
    const cat=new CatRoutine(new Supplies(),{turns:true,mouseChase:true,random:()=>.5});
    Object.assign(cat.motion,{floor,x,y:STATE_FLOORS[floor].y,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:facing*Math.PI/2,facing,turn:null});
    Object.assign(cat,{mode:'idle',modeTime:0,remaining:100,hunger:90,energy:90});
    const route=cat.mouseChase;route.appear(cat,2);
    for(let i=0;i<20*60&&!route.controlled;i++)cat.update(dt);
    if(!route.controlled)return;
    const m=cat.motion,wx=(m.x-700)*.022;
    cat.motion.visitor={active:true,planned:true,trafficPosition:{x:wx+route.direction*ahead,y:(870-m.y)*.016,z:m.z+dz},blocksCat:()=>false};
    let held=0,longest=0;
    for(let i=0;i<10*60;i++){
      cat.update(dt);
      held=route.visitorHeld>0?held+dt:0;longest=Math.max(longest,held);
    }
    assert.ok(longest<=3+2*dt,`held ${longest.toFixed(2)} s`);
    assert.equal(route.controlled&&route.visitorHeld>0,false,'the chase does not stay held');
  },{runs:40});
});

// bug: MB-08
test('Lucy at the bowl never holds Milo on the aisle, while crossing to it she does (bug: MB-08)',()=>{
  forAll(gen.record({from:gen.float(-300,-30),to:gen.float(30,300),back:gen.bool(),z:gen.float(.05,.55)}),({from,to,back,z})=>{
    const cat=new CatMotion({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX});cat.z=CAT_BOWL.depth;
    const actor=new CrewMotion({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX+(back?to:from)});actor.goTo({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX+(back?from:to)});
    assert.equal(cat.atBowl,true);
    for(let i=0;i<30*60&&actor.busy;i++){assert.equal(cat.blocksCrew(actor,dt),false,'eating behind the aisle');actor.update(dt);}
    assert.equal(actor.busy,false);
    // on her way across the aisle to it, near Milo
    const crossing=new CatMotion({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX});crossing.z=CAT_BOWL.depth+z+.05;
    const near=new CrewMotion({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX-50});near.goTo({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX+200});
    if(!crossing.atBowl&&crossing.crossing?.active)assert.equal(crossing.blocksCrew(near,dt),true,'crossing the aisle');
  },{runs:60});
});

// bug: STAIR-20 (and STAIR-21: see the note)
test('Milo walks round the robot at either galley spot at 0.6 m or more and without a sideways jump (bug: STAIR-20)',()=>{
  const cat={motion:{blocksCrew:()=>false},update(){}},px=x=>700+x/.022;
  // The real routine at the galley (planCooking): chop at -9.75, walk across to -10.25, stir there,
  // 0.12 m off the middle of the crew lane. Milo comes from either side, from outside the bend,
  // while it chops or once it stirs. (Milo passing just as it walks across, STAIR-21's moment, is
  // not covered: he then passes it at 0.12 m, before this hardening as after; state.js bends the
  // lane for a robot at work, not for one walking. See the invariants doc, DROID-MILO-CLEARANCE.)
  forAll(gen.record({stir:gen.bool(),wait:gen.float(0,6),from:gen.float(1.8,3),to:gen.float(1.8,3),west:gen.bool()}),({stir,wait,from,to,west})=>{
    from=west?-10-from:-10+from;to=west?-10+to:-10-to;
    const actor=new CrewMotion({floor:2,x:px(from)});
    const droid=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null},actor,cat:{mode:'sleep'}});
    droid.position={x:-9.75,y:DROID_FLOORS[2],z:.66,floor:2,yaw:Math.PI};droid.plan={...droid.position};droid.job='cook';droid.restUntil=Infinity;
    const chop=stir?.1:30;droid.act('cook-chop',chop);droid.walk(-10.25,.66);droid.turn(Math.PI);droid.act('cook-stir',30);
    // (he sets off `wait` s after it has begun to chop, or to stir)
    let arrived=false,closest=9,jump=0,previous=worldActor(actor).z,held=0,start=null;
    for(let i=0;i<90*60&&!arrived;i++){
      if(start===null&&droid.step?.action===(stir?'cook-stir':'cook-chop'))start=i+Math.round(wait*60);
      if(i===start)actor.goTo({floor:2,x:px(to)},()=>{arrived=true;});
      actor.waitingForDroid=droid.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt,droid);droid.update(dt);
      const p=worldActor(actor);closest=Math.min(closest,flat(p,droid.position));jump=Math.max(jump,Math.abs(p.z-previous));previous=p.z;
      held=actor.busy&&(actor.waitingForStairs||actor.waitingForDroid)?held+dt:0;assert.ok(held<10.5,'held by the robot for good');
    }
    assert.ok(arrived,'Milo arrives');
    assert.ok(closest>=ROBOT_DETOUR.clear-.02,`passes ${closest.toFixed(2)} m from the robot`);
    assert.ok(jump<.03,`a sideways jump of ${jump.toFixed(3)} m`);
  },{runs:40});
});

// bug: STAIR-22
test('the robot crossing the crew lane and Milo walking along it never come within 0.41 m (bug: STAIR-22)',()=>{
  const cat={motion:{blocksCrew:()=>false},update(){}},px=x=>700+x/.022,deckY=f=>(870-FLOORS[f].y)*.016;
  forAll(gen.record({start:gen.float(-13.2,-10.4),late:gen.float(0,4)}),({start,late})=>{
    const actor=new CrewMotion({floor:0,x:px(start)});let arrived=false;
    actor.goTo({floor:0,x:px(start<-11.92?-9.5:-13.2)},()=>{arrived=true;});
    const droid={position:{x:-11.92,y:deckY(0),z:-.52},step:{kind:'walk',to:{x:-11.92,y:deckY(0),z:1.48}},docked:false,waiting:false,onStairTrip:()=>false};
    let closest=9;
    for(let i=0;i<60*40&&(actor.busy||droid.position.z<1.48);i++){
      advanceCabinTraffic(actor,cat,dt,droid);
      // the robot crosses at 0.58 m/s (from `late` s on) unless that brings it into a Milo not already waiting for it
      const crew=worldActor(actor),next=Math.min(1.48,droid.position.z+.58/60);
      const before=Math.hypot(droid.position.x-crew.x,droid.position.z-crew.z),after=Math.hypot(droid.position.x-crew.x,next-crew.z);
      if(i/60>=late&&!(after<.5&&after<before&&!(actor.robotWait>0)))droid.position.z=next;
      if(droid.position.z>=1.48)droid.step={kind:'turn'};
      closest=Math.min(closest,flat(worldActor(actor),droid.position));
    }
    assert.ok(arrived,'Milo arrives');assert.ok(droid.position.z>=1.48,'the robot arrives');
    assert.ok(closest>=.41,`closest ${closest.toFixed(3)} m`);
  },{runs:60});
});

// bug: MB-43, CURTIS-07
test('footfalls: one per landing however the frames fall, none on a seek, a long frame or a teleport, also for side-steps (bug: MB-43, CURTIS-07)',()=>{
  const audio=()=>{const events=[];return {events,play(id){events.push(id);return {id};},setLoop(){},stopVoice(){},tone(){}};};
  for(const [surface,spacing,pattern] of [['boots',walkCycle.cycleDistance/2,/^step[123]$/],['rubber',DROID_WALK_CYCLE_DISTANCE/2,/^rubberStep[123]$/],['ladder',.28,/^ladderStep[123]$/]]){
    forAll(gen.record({frames:gen.array(gen.float(.001,1),20,120),jump:gen.int(-1,60)}),({frames,jump})=>{
      const a=audio(),sounds=new CabinSoundEvents(a);
      // the same walk, in frames of any length under one spacing
      let d=0,expected=0;sounds.stride('k',0,true,spacing,{x:0,y:0,z:0},surface,true);
      frames.forEach((f,i)=>{
        if(i===jump){d+=spacing*3;sounds.stride('k',d,true,spacing,{x:0,y:0,z:0},surface,true);return;}
        const before=Math.floor(d/spacing+(surface==='rubber'?1e-9:0));d+=f*spacing*.99;
        expected+=Math.floor(d/spacing+(surface==='rubber'?1e-9:0))-before;
        sounds.stride('k',d,true,spacing,{x:0,y:0,z:0},surface,true);
      });
      assert.equal(a.events.length,expected,`${surface}: ${a.events.length} contacts for ${expected} landings`);
      assert.ok(a.events.every(id=>pattern.test(id)));
    },{runs:60});
  }
  // Curtis side-stepping in the plain cycle sounds his steps (planned, standing, a robot in his lane):
  // over the side-step ticks the footsteps match the landings of the distance stepped aside
  let checked=0;
  forAll(gen.record({x:gen.float(-9,-4),gap:gen.float(.05,.4)}),({x,gap})=>{
    const a=audio(),sounds=new CabinSoundEvents(a);
    const c=new CurtisRoutine({planned:true,firstDelay:Infinity});c.active=true;c.position={x,y:6.784,z:.78};c.aisleTo(x+6,0);c.hold('window',30);
    const droid={position:{x:x+.64+gap,y:6.784,z:.78}};let landings=0,heard=0;
    for(let i=0;i<8*60;i++){
      const d=c.walkDistance,n=a.events.length;
      c.update(dt,{droid});sounds.curtisFootfalls(dt,c);
      if(c.sideStep&&!c.gait){landings+=Math.floor(c.walkDistance/(walkCycle.cycleDistance/2))-Math.floor(d/(walkCycle.cycleDistance/2));heard+=a.events.length-n;}
    }
    if(landings>=2){checked++;assert.ok(heard>=landings-1,`${heard} footsteps for ${landings} side-step landings`);}
  },{runs:40});
  assert.ok(checked>=3,`side-steps in ${checked} runs`);
});

// bug: MB-28
test('the droid on the rungs and its landing: height continuous and monotone, the pose a function of the climb age alone (bug: MB-28)',()=>{
  const climbing=(from,to)=>{
    const r=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null},actor:null,cat:{mode:'sleep'}});
    r.position={x:-1.15,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};r.plan={...r.position};r.job='feed';r.ladderSteps(to,1.15,1.15);
    for(let i=0;i<6000&&r.step.kind!=='climb';i++)r.update(1/60);
    return r;
  };
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),u:gen.float(0,1),chunks:gen.array(gen.float(.001,.2),1,40)}),({from,to,u,chunks})=>{
    if(from===to)return;
    const r=climbing(from,to),climb=r.step,direction=Math.sign(climb.to.y-climb.from.y);let y=r.position.y;
    while(r.step===climb){
      r.update(1/60);if(r.step!==climb)break;
      assert.ok((r.position.y-y)*direction>=-1e-9,'the height goes one way');assert.ok(Math.abs(r.position.y-y)<.05,'without a jump');y=r.position.y;
      const p=r.pose.climb;if(p.landingProgress!==null)assert.ok(p.landingProgress>=0&&p.landingProgress<=1);
    }
    assert.ok(Math.abs(r.position.y-climb.to.y)<1e-6,'and ends at the deck');
    // the same climb age reached in ticks of 1/60 s or in any other frames gives the same pose
    const target=u*climb.duration,a=climbing(from,to),b=climbing(from,to);
    for(let t=0;t<target-1e-12;){const step=Math.min(1/60,target-t);a.update(step);t+=step;}
    let t=0;for(const c of chunks){const step=Math.min(c,target-t);if(step<=1e-12)break;b.update(step);t+=step;}
    if(t<target-1e-12)b.update(target-t);
    if(a.step!==a.steps[0]||a.step?.kind!=='climb'||b.step?.kind!=='climb')return;
    for(const k of ['x','y','z','yaw'])assert.ok(Math.abs(a.position[k]-b.position[k])<1e-9,`${k} differs at the same climb age`);
    const fa=sampleDroidServicePose(a.pose).feet,fb=sampleDroidServicePose(b.pose).feet;
    fa.forEach((f,i)=>f.forEach((v,k)=>assert.ok(Math.abs(v-fb[i][k])<1e-6,'the feet differ at the same climb age')));
  },{runs:60});
});

// bug: STAIR-02
test('at any cabin walking speed the stair pace starts and ends at that speed, keeps a stair cadence, and the walk counter runs on (bug: STAIR-02)',()=>{
  forAll(gen.record({trip:gen.pick([[2,1],[1,2],[2,0],[0,2],[1,0],[0,1]]),speed:gen.float(.3,1.188),entry:gen.float(0,3)}),({trip:[from,to],speed,entry})=>{
    const trip=stairTrip(from,to),flight=trip.flights[0],mid=(flight.t0+flight.t1)/2;
    assert.equal(trip.pace(0,speed),1);assert.equal(trip.pace(trip.length,speed),1);
    const cos=Math.abs(flight.flight.b[0]-flight.flight.a[0])/flight.flight.length,perMinute=speed*trip.pace(mid,speed)*cos/STAIRS.tread*60;
    if(speed>=HUMAN_PACE.floor-1e-9){if(trip.direction>0)assert.ok(perMinute>85&&perMinute<95,`up ${perMinute.toFixed(0)}/min`);else assert.ok(perMinute>100&&perMinute<110,`down ${perMinute.toFixed(0)}/min`);}
    else assert.ok(perMinute<(trip.direction>0?95:110),`slower walkers do not climb faster: ${perMinute.toFixed(0)}/min`);
    let previous=-Infinity;
    for(let t=0;t<=trip.length;t+=.02){
      const pace=trip.pace(t,speed);assert.ok(pace>.2&&pace<=1.6,`pace ${pace.toFixed(2)}`);
      const d=humanTripDistance(trip,t,{speed,entry});assert.ok(d>=previous-1e-9,'the walk counter never runs back');previous=d;
    }
    assert.ok(Math.abs(humanTripDistance(trip,0,{speed,entry})-entry)<.05,'and goes on from where the walk was');
  },{runs:120});
});

// bug: MB-02
test('the stair-study walkers start behind the front guardrail, stay on their routes and all finish in either direction (bug: MB-02)',()=>{
  forAll(gen.record({reversed:gen.bool(),tick:gen.pick([1/240,1/120,1/60])}),({reversed,tick})=>{
    const traffic=new StairTraffic();
    if(reversed)for(const a of traffic.agents){a.s=stairRouteLength(a.id)-a.s;a.direction*=-1;}
    // (the robot comes down from the top deck: its first contact is behind the front guardrail)
    const robot=traffic.agents.find(a=>a.id==='robot');if(!reversed)assert.ok(stairContact(robot.s,robot.direction,.32).z<.20,'the robot starts behind the guardrail');
    for(let i=0;i<75/tick&&!traffic.agents.every(a=>a.wait===Infinity);i++){
      traffic.update(tick);
      for(const a of traffic.agents){assert.ok(a.s>=0&&a.s<=stairRouteLength(a.id));assert.ok(a.wait>=0);}
    }
    assert.ok(traffic.agents.every(a=>a.wait===Infinity),'everyone finishes');
    assert.equal(traffic.agents.find(a=>a.id==='robot').s,reversed?ROBOT_ROUTE_LENGTH:0);
    assert.equal(traffic.agents.find(a=>a.id==='human').s,reversed?0:STAIR_ROUTE_LENGTH);
  },{runs:6});
});

// bug: MB-42
test('two walkers changing decks by the stairs at any moments both arrive, without a jump (bug: MB-42)',()=>{
  forAll(gen.record({a:gen.tuple(gen.int(0,2),gen.int(0,2),gen.float(150,1250),gen.float(150,1250)),b:gen.tuple(gen.int(0,2),gen.int(0,2),gen.float(150,1250),gen.float(150,1250)),late:gen.float(0,15),right:gen.bool()}),({a,b,late,right})=>{
    const stairs=new CabinStairs({quickest:false,right});
    const walkers=[a,b].map(([from,to,x0,x1])=>{const w=new CrewMotion({floor:from,x:x0});w.stairs=stairs;return {w,to,x1,arrived:false};});
    walkers[0].w.goTo({floor:walkers[0].to,x:walkers[0].x1},()=>{walkers[0].arrived=true;});
    let last=walkers.map(({w})=>worldActor(w));
    for(let i=0;i<300*60&&!walkers.every(v=>v.arrived);i++){
      if(i===Math.round(late*60))walkers[1].w.goTo({floor:walkers[1].to,x:walkers[1].x1},()=>{walkers[1].arrived=true;});
      stairs.update(dt);for(const {w} of walkers)w.update(dt);
      const now=walkers.map(({w})=>w.onStairs?w.onStairs.trip.frame(w.onStairs.t):worldActor(w));
      now.forEach((p,k)=>assert.ok(Math.hypot(p.x-last[k].x,p.y-last[k].y)<.2,`walker ${k} jumps ${Math.hypot(p.x-last[k].x,p.y-last[k].y).toFixed(2)} m`));last=now;
    }
    assert.ok(walkers.every(v=>v.arrived),'both arrive');
  },{runs:20});
});

// bug: STAIR-01
test('on and after any stair trip, at any moment of it, the root only turns about the vertical (bug: STAIR-01)',async()=>{
  const {MeshStandardMaterial}=await import('three');
  const {createMilo,animateMilo}=await import('../src/obs/characters.js');
  const {poseHumanTrip}=await import('../src/obs/human-stair-gait.js');
  const material=new MeshStandardMaterial(),root=createMilo(new Proxy({},{get:()=>material}));
  forAll(gen.record({trip:gen.pick([[2,1],[1,2],[2,0],[0,2],[1,0],[0,1]]),facing:gen.pick([1,-1]),moments:gen.array(gen.float(0,1),3,12),after:gen.pick(['console','idle'])}),({trip:[from,to],facing,moments,after})=>{
    const trip=stairTrip(from,to),walk={moving:true,climbing:false,facing,walkYaw:facing*Math.PI/2,time:0,dt:1/60};
    for(const u of moments){
      const t=u*trip.length;poseHumanTrip(root,trip,t,t,{cabinPose:()=>animateMilo(root,{...walk,time:t})});
      assert.equal(root.rotation.x,0,`trip ${from}>${to} at ${t.toFixed(2)}: the root tilts`);assert.equal(root.rotation.z,0,'the root rolls');
    }
    poseHumanTrip(root,trip,trip.length,9,{cabinPose:()=>animateMilo(root,{...walk,time:9})});
    for(let i=0;i<30;i++)animateMilo(root,{moving:false,climbing:false,facing,action:after==='console'?'console':undefined,time:10+i/60,dt:1/60,actionTime:i/60,actionDuration:30});
    assert.equal(root.rotation.x,0);assert.equal(root.rotation.z,0);
  },{runs:12});
});
