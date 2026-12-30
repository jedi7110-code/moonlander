// Milo at the middle pilot's desk of LEVEL 1: round the chairs, the chair turns to him, he sits down, both turn to the desk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {ConsoleVisit,ConsoleChair,CONSOLE_SEATING,CONSOLE_SEATING_SECONDS,consoleBacking} from '../src/obs/console-visit.js';
import {CONSOLE_PASSAGE,crewPassages,crewWalkway} from '../src/obs/cabin-walkway.js';
import {CABIN_AISLE,CONSOLE_SEAT,DECK,getStation} from '../src/obs/layout.js';
import {CrewMotion,Supplies,currentAction} from '../src/obs/state.js';
import {CabinBrain} from '../src/obs/brain.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {angleDelta} from '../src/obs/heading.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';

const DT=1/60,data=await unpackCraft(await readFile(new URL('../public/assets/obs/rooms/rooms.bin',import.meta.url)));
const points=node=>data.nodes[node].flatMap(({geometry:{attributes:{position}},centre,scale})=>Array.from({length:position.count},(_,i)=>new Vector3(...[0,1,2].map(k=>position.getComponent(i,k)*scale+centre[k]))));
const seat=points('pilotSeat'),foot=points('seatBase'),desk=points('pilotDesk');
const material=new MeshStandardMaterial(),create=()=>createMilo(new Proxy({},{get:()=>material}));
function pose(root,visit,time=1,dt=DT){
  animateMilo(root,{action:'console',moving:false,climbing:false,facing:1,time,actionTime:time,dt,gait:null,consoleVisit:visit,standing:false});root.updateMatrixWorld(true);
}
const at=node=>node.getWorldPosition(new Vector3());
function joints(root){
  const {body,head,arms,legs}=root.userData,out={hips:body.localToWorld(new Vector3(0,.988,0)),head:at(head)};
  for(const {side,arm,elbow,hand}of arms)Object.assign(out,{['shoulder'+side]:at(arm),['elbow'+side]:at(elbow),['hand'+side]:at(hand)});
  for(const {side,leg,knee,boot}of legs)Object.assign(out,{['hip'+side]:at(leg),['knee'+side]:at(knee),['ankle'+side]:at(boot),['toe'+side]:boot.localToWorld(new Vector3(0,-.107,.175)),['heel'+side]:boot.localToWorld(new Vector3(0,-.107,-.09))});
  return out;
}
// m any joint may travel in a sixtieth of a second: 2.4 m/s, a hand's or a foot's ordinary pace
const STEP=.040;
function smoothly(before,now,why){for(const key in now){const d=now[key].distanceTo(before[key]);assert.ok(d<STEP,`${why}: ${key} jumps ${(d*1000).toFixed(0)} mm`);}}
// The whole way there and back; each(visit, root, joints) after every tick.
function play(each,{startYaw=Math.PI/2,leaveAt=Infinity,stay=.5}={}){
  const root=create(),visit=new ConsoleVisit();visit.startYaw=startYaw;let t=0,sat=0;pose(root,visit,t);
  while(!visit.done&&t<40){
    if(t>=leaveAt||sat>stay)visit.requestExit();if(visit.atDesk)sat+=DT;
    visit.update(DT);t+=DT;pose(root,visit,t);each(visit,root,joints(root),t);
  }
  assert.ok(visit.done,'he gets up again');return{root,visit,t};
}

test('nothing jumps on the way down to the keys and up again, whichever way he came',()=>{
  for(const startYaw of [-Math.PI/2,Math.PI/2]){
    let last=null;const {visit,root}=play((visit,root,now)=>{if(last)smoothly(last,now,`${visit.part} at ${visit.time.toFixed(2)} s`);last=now;},{startYaw});
    assert.ok(Math.abs(visit.pose.z-CONSOLE_PASSAGE.depth)<1e-9&&Math.abs(angleDelta(root.rotation.y,0))<1e-9,'he ends in the aisle with his back to the chair');
  }
});

test('he may change his mind at any moment: no jump then either, and he is out of it soon',()=>{
  for(let leaveAt=.1;leaveAt<CONSOLE_SEATING_SECONDS+.6;leaveAt+=.37){
    let last=null,yaw=null;const {t,visit}=play((visit,root,now,t)=>{
      if(last){smoothly(last,now,`leaving at ${leaveAt.toFixed(2)} s, ${visit.part}`);assert.ok(Math.abs(angleDelta(yaw,visit.pose.chair))<.075,'the chair');}last=now;yaw=visit.pose.chair;
    },{leaveAt,stay:Infinity});
    assert.ok(t<2*leaveAt+1.2,`${t.toFixed(1)} s for ${leaveAt.toFixed(1)}`);assert.ok(Math.abs(visit.pose.z-CONSOLE_PASSAGE.depth)<1e-6);
  }
});

test('no joint snaps round either: the cabin\'s guard against jumps finds nothing to take up, from the aisle to the aisle',()=>{
  for(const fps of [30,60])for(const leaveAt of [2.2,3.9,Infinity]){
    const root=create(),guard=new MiloPoseBlend(root),visit=new ConsoleVisit();let t=0,sat=0;const stand=()=>{animateMilo(root,{action:null,moving:false,climbing:false,facing:1,time:t+=1/fps,dt:1/fps,gait:null,standing:true});return guard.apply(1/fps);};
    root.position.set(CONSOLE_SEAT.x,0,CONSOLE_PASSAGE.depth);root.rotation.y=Math.PI/2;for(let i=0;i<fps*2;i++)stand();visit.startYaw=root.rotation.y;
    while(!visit.done){if(t>=leaveAt+2||visit.atDesk&&(sat+=1/fps)>.6)visit.requestExit();visit.update(1/fps);if(visit.done)break;pose(root,visit,t+=1/fps,1/fps);assert.equal(guard.apply(1/fps),false,`${fps} frames a second, ${visit.part} at ${visit.time.toFixed(2)} s`);}
    for(let i=0;i<fps*2;i++)assert.equal(stand(),false,'standing again');
  }
});

test('feet on the floor stay where they stand: backing up, sitting down, getting up',()=>{
  const planted={};let checked=0;
  play((visit,root,now)=>{
    const {part}=visit,p=visit.pose;
    for(const side of [-1,1]){
      const ankle=now['ankle'+side],lifted=part==='back'?consoleBacking(visit.through('back')).feet.find(f=>f.side===side).lift>0:part==='turn'||p.swinging>0;
      assert.ok(now['toe'+side].y>-.004&&now['heel'+side].y>-.004,`${part}: a sole is ${Math.min(now['toe'+side].y,now['heel'+side].y).toFixed(3)} m under the floor`);
      if(lifted||!planted[side]){planted[side]=lifted?null:ankle.clone();continue;}
      checked++;assert.ok(ankle.distanceTo(planted[side])<.0015,`${part}: a foot slides ${(ankle.distanceTo(planted[side])*1000).toFixed(1)} mm`);
    }
  });
  assert.ok(checked>300,`${checked} moments`);
});

// how far a chair's or a desk's points are from the middle of a limb
const p=new Vector3(),d=new Vector3();
function nearest(cloud,a,b){
  d.subVectors(b,a);const l=d.lengthSq();let best=Infinity,where=null;
  for(const q of cloud){const u=Math.max(0,Math.min(1,p.subVectors(q,a).dot(d)/l)),gap=p.copy(a).addScaledVector(d,u).distanceTo(q);if(gap<best){best=gap;where=q;}}
  return{gap:best,where};
}
const stood=(cloud,yaw)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return cloud.map(q=>new Vector3(CONSOLE_SEAT.x+q.x*c+q.z*s,q.y,CONSOLE_SEAT.z-q.x*s+q.z*c));};
const legs=[-1,1].flatMap(side=>[['shin',side,'knee','ankle',.052],['foot',side,'heel','toe',.030]]),arms=[-1,1].flatMap(side=>[['upper arm',side,'shoulder','elbow',.040],['forearm',side,'elbow','hand',.030]]);

test('legs and arms are never in the chair, its foot or the desk',()=>{
  const table=desk.map(q=>new Vector3(q.x-8.57,q.y,q.z)).filter(q=>Math.abs(q.x-CONSOLE_SEAT.x)<.75&&q.y<1.0&&q.z>-.35),base=stood(foot,CONSOLE_SEAT.yaw);let count=0,least={};
  play((visit,root,now)=>{
    if(count++%5)return;const chair=stood(seat,visit.pose.chair);
    // (what he sits on is under his thighs; everything he must not touch: the rest)
    for(const [name,side,from,to,r]of [...legs,...arms])for(const [what,cloud]of [['chair',chair],['foot of the chair',base],['desk',table]]){
      if(name==='forearm'&&what==='desk'&&visit.pose.reach>0)continue;
      const a=now[from+side].clone(),b=now[to+side].clone();if(name==='shin')a.lerp(b,.12);if(name==='foot'){a.y+=.035;b.y+=.035;}
      const {gap,where}=nearest(cloud,a,b),key=`${name} / ${what}`;if(gap<(least[key]??9))least[key]=gap;
      assert.ok(gap>r,`${visit.part} at ${visit.time.toFixed(2)} s: ${name} ${side} is ${(gap*1000).toFixed(0)} mm from the ${what} at ${where.toArray().map(q=>q.toFixed(2))}`);
    }
  },{stay:.1});
  assert.ok(count>600);
});

test('he comes down on the cushion from above and in front, not through the seat',()=>{
  // (beside the buckle of the belts, which lie on it)
  const top=x=>Math.max(...seat.filter(q=>Math.abs(q.x)>.06&&Math.abs(q.x)<.14&&Math.abs(q.z-x)<.03&&q.y<.70).map(q=>q.y));let on=0;
  play((visit,root,now)=>{
    if(visit.pose.sitting<=0)return;const c=Math.cos(visit.pose.chair),s=Math.sin(visit.pose.chair),dx=now.hips.x-CONSOLE_SEAT.x,dz=now.hips.z-CONSOLE_SEAT.z,ahead=dx*s+dz*c;
    if(ahead>.24)return;const over=now.hips.y-.134-top(Math.max(-.15,ahead));
    assert.ok(over>-.014,`${visit.part} at ${visit.time.toFixed(2)} s: his weight is ${(-over*1000).toFixed(0)} mm in the cushion, ${ahead.toFixed(2)} m from the middle`);if(over<.02)on++;
  });
  assert.ok(on>60,'and he does sit on it');
});

test('chair and man turn as one; the chair is at its desk again once he has left it, at an easy pace',()=>{
  play((visit,root)=>{if(visit.pose.swinging>0)assert.ok(Math.abs(angleDelta(root.rotation.y,visit.pose.chair))<1e-9);});
  const chair=new ConsoleChair(),visit=new ConsoleVisit();chair.update(DT,visit,0);for(let i=0;i<300;i++){visit.update(DT);chair.update(DT,visit,0);}visit.requestExit();
  while(!visit.done){visit.update(DT);if(!visit.done)chair.update(DT,visit,0);}
  const left=chair.yaw;assert.ok(Math.abs(left)<.12,`it stands as he left it, towards the aisle: ${left}`);for(let i=0;i<120;i++)chair.update(DT,null,.5);assert.equal(chair.yaw,left,'and does not turn into him while he is still beside it');
  let last=chair.yaw,seconds=0;while(chair.yaw!==CONSOLE_SEAT.yaw&&seconds<6){chair.update(DT,null,1.4);assert.ok(Math.abs(chair.yaw-last)<=CONSOLE_SEATING.chair*DT+1e-9);last=chair.yaw;seconds+=DT;}
  assert.ok(seconds>1&&seconds<4,`${seconds} s`);
});

test('the aisle of LEVEL 1 goes round all three chairs, without a kink, and is straight again before stairs and ladder',()=>{
  const left=[...seat,...points('jacket')],right=[...seat,...points('headset')],place=(cloud,x,z,yaw)=>cloud.map(q=>[x+q.x*Math.cos(yaw)+q.z*Math.sin(yaw),z-q.x*Math.sin(yaw)+q.z*Math.cos(yaw)]);
  const chairs=[...place(left,-10.2,.80,Math.PI*1.03),...place(seat,CONSOLE_SEAT.x,CONSOLE_SEAT.z,CONSOLE_SEAT.yaw),...place(right,-6.94,.80,Math.PI*.97)];let least=9;
  for(let x=-11.95;x<-5.1;x+=.02){
    const {z}=crewWalkway(x,DECK.OPERATIONS,1);for(const q of chairs)least=Math.min(least,Math.hypot(q[0]-x,q[1]-z));
    for(const facing of [-1,1]){const {yaw}=crewWalkway(x,DECK.OPERATIONS,facing),h=.0005,dz=crewWalkway(x+h,DECK.OPERATIONS).z-crewWalkway(x-h,DECK.OPERATIONS).z,line=Math.atan2(facing*2*h,facing*dz);
      if(yaw!==undefined)assert.ok(Math.abs(angleDelta(yaw,line))<.01,`x ${x.toFixed(2)}: he looks ${yaw}, walks ${line}`);else assert.ok(Math.abs(dz)<1e-9);}
  }
  // (shoulders and arms are .30 m to either side)
  assert.ok(least>.31,`${least.toFixed(3)} m from a chair`);
  for(const x of [-11.90,-5.24])assert.equal(crewWalkway(x,DECK.OPERATIONS).z,CABIN_AISLE.crewZ);
  assert.equal(crewWalkway(CONSOLE_SEAT.x,DECK.OPERATIONS).z,CONSOLE_PASSAGE.depth);
  for(const floor of [DECK.HABITATION,DECK.LIFE_SUPPORT])assert.equal(crewWalkway(CONSOLE_SEAT.x,floor).z,CABIN_AISLE.crewZ);
});

const ui=new Proxy({},{get:()=>()=>{}});
function crew({x=getStation('console').x-260,floor=DECK.OPERATIONS}={}){
  const care=new Supplies(),actor=new CrewMotion({floor,x,planned:true}),brain=new CabinBrain({obsUI:ui,sound:{add:()=>({play(){},once(){}})},time:{delayedCall(){}}},actor,{care,random:()=>.42});
  brain.health.nextIncident=Infinity;brain.environment.nextFault=Infinity;for(const need in brain.needs)brain.needs[need]=90;brain.exercise=90;brain.socialT=-1e9;brain.wantCoolT=1e9;
  const advance=(seconds,each=()=>{})=>{for(let t=0;t<seconds;t+=DT){care.update(DT);actor.update(DT);brain.update(DT);each();}};
  const until=(done,limit=60)=>{let t=0;while(!done()&&t<limit){advance(DT);t+=DT;}assert.ok(done(),`not within ${limit} s: ${brain.state}`);return t;};
  return{care,actor,brain,advance,until};
}

test('an order goes out only once he sits at the keys; then he gets up and stands in the aisle',()=>{
  const {care,actor,brain,until,advance}=crew();care.take('food');assert.ok(brain.requestSupplies());
  until(()=>brain.consoleVisit);assert.equal(care.phase,'queued');assert.equal(actor.x,getStation('console').x);assert.equal(currentAction(brain),'console');
  while(!brain.consoleVisit.atDesk){assert.equal(care.phase,'queued','not on his way into the chair');assert.equal(brain.state,'sittingAtConsole');advance(DT);}
  advance(DT);assert.equal(care.phase,'transmitting');assert.equal(brain.state,'orderingSupply');
  assert.ok(Math.abs(worldActor(actor).z-CONSOLE_SEAT.z)<1e-6,'for the others he is where he sits');
  until(()=>care.phase==='inbound');until(()=>brain.state==='leavingConsole',1);until(()=>!brain.consoleVisit,12);
  assert.equal(brain.state,'idle');assert.equal(actor.aside,null);assert.equal(worldActor(actor).z,CONSOLE_PASSAGE.depth);assert.equal(care.deliveryCount,1);
});

test('a message is read sitting, for its ten seconds; an order can be added from the same seat',()=>{
  const {brain,until,care}=crew();assert.ok(brain.requestCommand());assert.equal(brain.requestCommand(),false);until(()=>brain.state==='reading');assert.ok(brain.consoleVisit.atDesk);
  assert.ok(Math.abs(until(()=>brain.state!=='reading',12)-10)<.1);assert.equal(brain.state,'leavingConsole');until(()=>brain.state==='idle',12);
  assert.ok(brain.requestCommand());until(()=>brain.state==='reading');care.take('water');const seat=brain.consoleVisit;assert.ok(brain.requestSupplies());assert.equal(brain.state,'orderingSupply');assert.equal(brain.consoleVisit,seat,'he stays where he is');
});

test('sent elsewhere at any moment he drops an unsent order at once, gets up and goes',()=>{
  for(const after of [.4,1.9,3.6,5.2,7.2,8.4]){
    const {care,brain,actor,advance,until}=crew({x:getStation('console').x});care.take('food');brain.requestSupplies();until(()=>brain.consoleVisit,1);advance(after);
    const sent=care.phase==='inbound';brain._go(getStation('gym'));assert.equal(care.phase,sent?'inbound':'idle',`${after} s`);assert.equal(brain.state,'leavingConsole');
    until(()=>!brain.consoleVisit,12);assert.equal(brain.state,'goingTo');assert.equal(brain.cur.id,'gym');assert.ok(actor.busy);assert.equal(actor.aside,null);
  }
});

test('critically ill he leaves the chair for the medical bay',()=>{
  const {care,brain,until}=crew();care.take('food');brain.requestSupplies();until(()=>brain.state==='orderingSupply');
  Object.defineProperty(brain.health,'critical',{get:()=>true});until(()=>brain.actStation==='medical',14);assert.equal(brain.consoleVisit,null);
});

test('with nothing to do he does not stand about in the bend by the chairs',()=>{
  const {brain,actor,until}=crew({x:getStation('console').x});until(()=>actor.busy,6);until(()=>!actor.busy,12);
  assert.ok(Math.abs((actor.x-700)*.022-CONSOLE_PASSAGE.x)>CONSOLE_PASSAGE.halfWidth);assert.equal(brain.state,'idle');
});

test('the robot has the lane behind the chair while he sits, keeps out of it while he turns, and neither waits for ever',()=>{
  const {care,brain,actor}=crew(),droid=new DroidRoutine({care,brain,actor,cat:null});brain.droidRoutine=droid;
  // docked beside the first desk it is not in anybody's way
  assert.equal(droid.blocksCrew({...actor,x:actor.x,floor:DECK.OPERATIONS,y:actor.y,queue:[{type:'walk',x:getStation('console').x}],walkSpeed:actor.walkSpeed}),false);
  const passage=()=>crewPassages(actor).includes(CONSOLE_PASSAGE);care.take('food');brain.requestSupplies();let seated=0,moving=0;
  for(let t=0;t<60&&!(seated&&!brain.consoleVisit);t+=DT){
    care.update(DT);actor.update(DT);brain.update(DT);
    if(!brain.consoleVisit)continue;const swinging=brain.consoleVisit.pose.swinging;
    if(brain.consoleVisit.atDesk){seated++;assert.equal(passage(),false,'the lane is free');}else if(swinging<1&&brain.consoleVisit.time>0){moving++;assert.equal(passage(),true);}
  }
  assert.ok(seated>60&&moving>300);
  // somebody in the lane: he waits in his seat, but not for ever
  assert.ok(brain.requestCommand());for(let t=0;t<60&&!brain.consoleVisit?.atDesk;t+=DT){actor.update(DT);brain.update(DT);}assert.ok(brain.consoleVisit?.atDesk);
  droid.steps=[{kind:'turn',duration:1e9}];droid.position={x:CONSOLE_SEAT.x+1,y:FLOOR(actor),z:1.48,yaw:0,floor:DECK.OPERATIONS};
  Object.defineProperty(droid,'docked',{value:false,configurable:true});assert.equal(brain.consoleLaneClear(),false);
  brain._go(getStation('gym'));const seat=brain.consoleVisit;for(let t=0;t<5;t+=DT)brain.update(DT);assert.equal(brain.consoleVisit,seat);assert.ok(seat.time>=CONSOLE_SEATING_SECONDS-CONSOLE_SEATING.reach-.01);
  droid.position.x=2;for(let t=0;t<1;t+=DT)brain.update(DT);assert.ok(seat.rate<0,'the lane is clear: up he gets');
});
function FLOOR(actor){return(870-actor.y)*.016;}
