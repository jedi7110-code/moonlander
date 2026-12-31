import {crewPassages,CONSOLE_PASSAGE} from './cabin-walkway.js';
import {FLOORS,LADDER_X,CAT_BOWL,WASTE_INCINERATOR as WASTE,ACCESS_LADDER,CABIN_AISLE,ladderApproachDepth} from './layout.js';
import {planDroidTurn,sampleDroidTurn,planDroidOpening,sampleDroidTurnIn,droidWalkOn} from './droid-turn.js';
import {DROID_STARTUP_SECONDS} from './droid-startup.js';
import {crewLadderPath,ladderPathsConflict} from './ladder-traffic.js';
import {worldActor,nextActor,nextDroid,ladderHoldsCrew,approaches} from './curtis-traffic.js';
import {DROID_LADDER_LANDING,LADDER_ENTRY,DROID_GAIT} from './pace.js';
import {ROBOT_DETOUR} from './state.js';
import {STAIR_TRAFFIC,tripSecondsLeft} from './stair-traffic.js';

export const DROID_JOBS=Object.freeze({
  cargo:'支援物資を倉庫へ運搬',harvest:'野菜を収穫',laundry:'衣類を洗濯',
  toilet:'トイレを清掃',shower:'シャワー室を清掃',cook:'料理',feed:'ルーシーの餌を補充'
});
export const DROID_HOME={x:-11.92,y:6.804,z:-.52,floor:0,yaw:0};
export const DROID_FLOORS=FLOORS.map(f=>(870-f.y)*.016);
// Metres from the shaft centre, with separate side holds for the two aisle depths.
export const DROID_LADDER_TRAFFIC=Object.freeze({droidWaitX:1.15,crewWaitX:1.35,crewClearX:1.5});
const STATIONS={cargo:'hatch',harvest:'plant',laundry:'grooming',toilet:'toilet',shower:'shower',cook:'galley'};
export const DROID_PACE=1.6;
export const DROID_LANE=1.48;
// s: a walk shorter than this it does not set off into while still turning
const TURN_IN=1.1;
const LANE=DROID_LANE,SPEED=DROID_GAIT.speed*DROID_PACE,CLIMB_SPEED=.40*DROID_PACE;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
// m: how far along his walk the robot looks past Milo (as far as Milo looks along its stretch, state.js)
const CREW_WAY_PAST=2.5;
// m: as near as it comes behind a visitor on his way into the ladder
const DROID_BEHIND_VISITOR=1.1;
// m: with Milo on his way to the left stairs and nearer to them than `bound`, or walking within `there` of the spot, it does not
// cross his lane between its dock and its own (with him farther off it is across before it would stop for him: CREW_WAY_PAST)
const DROID_CROSSING=Object.freeze({bound:5.6,there:.9});
// Points every 5 cm along the crew lane from where Milo is, `metres` on along his walk.
function crewWay(actor,metres){
  const walk=actor.queue?.[0],n=Math.ceil(metres/.05),dx=Math.sign((walk?.x??actor.x)-actor.x)*metres/.022;
  return [worldActor(actor),...Array.from({length:n},(_,i)=>worldActor({...actor,x:actor.x+dx*(i+1)/n}))];
}

// Scene-independent schedule. All inventory changes happen once, at the end
// of the corresponding hand action, never while travelling or while paused.
export class DroidRoutine {
  constructor({care,brain,actor,cat}={}){
    this.care=care;this.brain=brain;this.actor=actor;this.cat=cat;
    this.position={...DROID_HOME};this.time=0;this.steps=[];this.age=0;this.battery=1;
    this.job=null;this.carrying=null;this.door=null;this.opening=0;
    this.washerOpening=0;this.washerLoaded=false;this.washingUntil=0;this.completed={};this.harvestRow=0;
    // Begin the first wake-up three simulation seconds after the cabin appears.
    this.due={laundry:100,toilet:180,shower:270,cook:70};this.restUntil=3;
    this.stored=[];this.lastDelivery=null;this.walkDistance=0;this.returning=false;this.ladderClaim=false;
    this.wasteKind=null;this.binWaste=null;this.disposedWaste=0;this.incineratorOpen=0;this.incineratingUntil=0;
  }
  get step(){return this.steps[0]??null;}
  onStairTrip(){return this.step?.kind==='stairs';}
  get docked(){return !this.job&&!this.steps.length;}
  disable(){
    this.disabled=true;this.battery=0;this.ladderClaim=false;this.stairs?.leave(this);
    this.steps=[];this.job=null;this.crewRequest=null;this.door=null;this.opening=0;
  }
  get label(){return this.disabled?'通信途絶':this.docked?'充電休止':this.waiting&&this.step?.ladderEntry?'ハシゴの空き待ち':this.returning?'充電台へ戻る':this.carrying==='waste'||this.step?.action?.startsWith('waste-')?'ごみを焼却ボックスへ':DROID_JOBS[this.job];}
  get station(){return this.returning?null:STATIONS[this.job];}
  get ladderPath(){return this.ladderClaim&&this.ladderRoute?{from:this.position.y,to:this.ladderRoute.to}:null;}
  get pose(){
    const s=this.step,u=s?smooth(this.age/s.duration):0;
    return {...this.position,mode:this.docked?'charging':s?.kind??'idle',returning:this.returning,
      // Keep authored gesture/contact timings together while shortening real time.
      action:s?.action??null,age:this.age*(s?.actionRate??1),duration:(s?.duration??1)*(s?.actionRate??1),time:this.time,
      carrying:this.carrying,walkDistance:this.walkDistance,harvestRow:s?.harvestRow??this.harvestRow,cargoIndex:s?.cargoIndex??this.cargoIndex??0,
      wasteKind:s?.wasteKind??this.wasteKind,battery:this.battery,waiting:Boolean(this.waiting),
      mouseVisible:Boolean(this.cat?.mouseChase?.mouse?.visible),
      walking:s?.kind==='walk'&&!this.waiting,
      turn:s?.turn??null,
      turnIn:s?.turnIn?{turn:s.turnIn.turn,waited:s.turnIn.waited,age:this.age,walked:this.age>0?this.walkDistance-s.turnIn.start:0}:null,
      rest:this.docked?1:s?.kind==='wake'?1-u:s?.kind==='sleep'?u:0,
      stairs:s?.kind==='stairs'&&s.decided?{trip:s.trip,t:s.t}:null,
      climb:s?.kind==='climb'?{from:s.from.y,to:s.to.y,startDepth:s.from.z,endDepth:s.to.z,progress:u,
        landingProgress:s.landingDuration&&this.age>=s.duration-s.landingDuration?
          (this.age-s.duration+s.landingDuration)/s.landingDuration:null}:null};
  }
  occupied(job){
    const station=STATIONS[job];
    if(station&&(this.brain?.actStation===station||this.brain?.bathroom?.id===station))return true;
    if(job!=='feed')return false;
    const fetching=this.cat?.mode==='fetch'||this.cat?.pendingMove?.kind==='fetch';
    // A cat waiting outside our crossing is queued, not occupying the bowl.
    // Finish the current refill and leave so Lucy can enter; an active crossing
    // or a cat already eating keeps priority over the droid.
    const yielding=this.job==='feed'&&this.cat?.motion?.waitingForDroid&&!this.cat.motion.crossing?.active;
    // With food in hand at the bowl, only a cat already eating holds the pour. A
    // cat still on its way (possibly decks away) queues at the approach, and
    // blocksDroid still keeps an active crossing clear.
    const delivering=this.job==='feed'&&this.carriedFood;
    return this.cat?.mode==='eat'||(fetching&&!yielding&&!delivering);
  }
  reserveForCrew(station,callback){
    if(this.station!==station){this.crewRequest=null;return false;}
    this.crewRequest=callback;return true;
  }
  blocksCrew(actor,dt=1/60){
    if(this.disabled)return false;
    // (a bend round the robot itself is not a route the robot has to keep out of; and standing outside to let him by it does not hold him)
    if(!this.lettingCrewPass)for(const route of crewPassages(actor))if(route.floor===actor.floor&&!(route.laneOnly&&(this.position.z<LANE-.5||!this.step))){
      const from=worldActor(actor),to=nextActor(actor,dt);
      // Let a robot already passing the sofa clear the detour before Milo
      // leaves his usual aisle, where the two original lanes stay separate.
      // (Coming to a stop he may end a little way in. While his lane there is still well apart from the robot's he waits all the same.)
      const off=Math.abs(from.x-route.x),next=Math.abs(to.x-route.x);
      if((off>=route.halfWidth||next<off&&from.z<LANE-ROBOT_DETOUR.space)&&next<route.halfWidth&&
        Math.abs(this.position.y-from.y)<1.4&&Math.abs(this.position.x-route.x)<route.halfWidth+.70)return true;
    }
    return this.ladderClaim&&ladderHoldsCrew(this.ladderPath,actor,DROID_LADDER_TRAFFIC.crewWaitX,dt);
  }
  // Is the robot about to walk into a passing section of the crew's lane (cabin-walkway.js) that is Milo's just now?
  // It waits outside while he is in it. Already in it, it walks on out of it: standing there for a Milo who has come in
  // after it, it would be in his way, and he in its. And it waits outside while he comes up the left stairs: their top is
  // at the very edge of the one behind the pilots' chairs, and walking off them he cannot stop short of it.
  crewHasPassage(dt){
    const a=this.actor,x=this.position.x,next=nextDroid(this,dt).x;
    for(const route of crewPassages(a)){
      const from=Math.abs(x-route.x),to=Math.abs(next-route.x);
      if(from<route.halfWidth||to>=route.halfWidth+.70||to>=from)continue;
      // (stepping off the stairs he is still a centimetre short of it)
      const crew=worldActor(a),reach=route.halfWidth+(this.lettingCrewPass?.05:0);
      if(route.floor===a.floor&&Math.abs(crew.x-route.x)<reach&&Math.abs(crew.y-this.position.y)<1.4)return true;
    }
    // (On the stairs he still counts to the deck he comes from.) It goes first only if it is through before he is up.
    const up=a?.onStairs,route=CONSOLE_PASSAGE,from=Math.abs(x-route.x),to=Math.abs(next-route.x);
    if(!up||up.floor!==route.floor||this.position.floor!==route.floor||from<route.halfWidth||to>=route.halfWidth+.70||to>=from)return false;
    return tripSecondsLeft(up.trip,up.t,up.arrival.speed)<(from+route.halfWidth+.70)/SPEED;
  }
  // Is Milo coming by where the robot is about to cross his lane, between its dock and its own? The top of the left stairs is
  // right there: half way across it would stand in front of them, waiting for him as he waits for it. So it waits before that.
  crewComesBy(){
    const a=this.actor,{from,to}=this.step,walk=a?.queue?.[0],left=CABIN_AISLE.crewZ-this.position.z;
    if(this.position.floor!==0||a?.floor!==0||walk?.type!=='walk'||to.x!==DROID_HOME.x||Math.abs(to.z-from.z)<1)return false;
    if(left*(to.z-from.z)<0||Math.abs(left)<STAIR_TRAFFIC.body.start)return false;
    const away=x=>Math.abs((x-700)*.022-to.x);
    return away(a.x)<DROID_CROSSING.there||a.queue[1]?.type==='stairs'&&away(walk.x)<.1&&away(a.x)<DROID_CROSSING.bound;
  }
  available(job){
    if(this.occupied(job))return false;
    if(job==='cargo')return this.care.lastDelivery!==null&&this.care.phase!=='unloading'&&this.stored.length<3;
    if(job==='harvest')return this.brain.plants.ready>0&&this.care.supplies.food<this.care.capacity.food;
    if(job==='feed')return this.care.catBowl===0&&this.care.has('catfood');
    if(job==='cook')return this.care.has('food')&&!this.care.preparedMeals;
    return true;
  }
  observeDelivery(){
    if(this.lastDelivery===this.care.lastDelivery)return;
    this.lastDelivery=this.care.lastDelivery;this.stored=[];
    this.care.cargoHandling={delivery:this.lastDelivery,picked:[],stored:[]};
  }
  choose(){
    if(this.available('cargo'))return 'cargo';
    if(this.available('feed'))return 'feed';
    if(this.available('harvest'))return 'harvest';
    return Object.keys(this.due).filter(job=>this.time>=this.due[job]&&this.available(job))
      .sort((a,b)=>this.due[a]-this.due[b])[0]??null;
  }
  request(job){
    this.observeDelivery();
    if(!this.docked||!Object.hasOwn(DROID_JOBS,job)||!this.available(job))return false;
    // (turns add up over a job: the docked robot's heading is taken back into (-pi, pi], which
    // looks the same, so it cannot grow from one job to the next)
    this.position.yaw=angle(0,this.position.yaw);
    this.job=job;this.returning=false;this.plan={...this.position};
    this.add('wake',DROID_STARTUP_SECONDS);this.walk(DROID_HOME.x,LANE,0);
    if(job==='cargo')this.planCargo();
    if(job==='harvest')this.planHarvest();
    if(job==='laundry')this.planLaundry();
    if(job==='toilet'||job==='shower')this.planCleaning(job);
    if(job==='cook')this.planCooking();
    if(job==='feed')this.planFeed();
    this.add('release',.1,()=>{
      this.returning=true;this.carrying=null;this.care.catBowlFilling=false;
      this.completed[job]=(this.completed[job]??0)+1;
      this.due[job]=this.time+({laundry:660,toilet:540,shower:720,cook:480}[job]??90);
      const resume=this.crewRequest;this.crewRequest=null;resume?.();
    });
    this.travel(0,DROID_HOME.x,LANE);this.walk(DROID_HOME.x,DROID_HOME.z,0,DROID_HOME.y);
    this.turn(0);this.add('sleep',2,()=>{
      this.job=null;this.returning=false;this.restUntil=this.time+24;
    });
    return true;
  }
  add(kind,duration,finish=null,extra={}){this.steps.push({kind,duration,finish,...extra});}
  act(action,duration,finish=null,extra={}){this.add('work',duration/DROID_PACE,finish,{action,actionRate:DROID_PACE,...extra});}
  // onward: it goes on that way, and comes round as it sets off (droid-turn.js); returns that turn
  turn(yaw,{onward=false}={}){
    const d=angle(this.plan.yaw,yaw);if(Math.abs(d)<.01)return null;
    const turn=(onward?planDroidOpening:planDroidTurn)(this.plan.yaw,this.plan.yaw+d);
    turn.duration/=DROID_PACE;
    this.add('turn',turn.duration,null,{from:{...this.plan},to:{...this.plan,yaw:this.plan.yaw+d},turn});
    this.plan.yaw+=d;return turn;
  }
  walk(x,z,floor=this.plan.floor,y=DROID_FLOORS[floor]){
    const to={x,y,z,floor,yaw:this.plan.yaw};if(distance(this.plan,to)<.005)return;
    const seconds=distance(this.plan,to)/SPEED,turn=this.turn(Math.atan2(x-this.plan.x,z-this.plan.z),{onward:seconds>TURN_IN});to.yaw=this.plan.yaw;
    this.add('walk',seconds,null,{from:{...this.plan},to,...(turn?.walk?{turnIn:{turn,waited:0}}:{})});this.plan={...to};
  }
  travel(floor,x,z){
    this.walk(this.plan.x,LANE);
    // The robot goes by the stairs, also where the ladder would be quicker (the user, 2026-12-30): the ladder is left to
    // the men, and only taken when the stairs are not usable as it gets there.
    const trip=floor!==this.plan.floor&&this.stairs?this.stairs.trip(this.plan.floor,floor,this.plan.x,x,{fromZ:LANE,toZ:LANE}):null;
    if(trip){
      // By the nearer stair tower; if that is not usable then, the step expands into the ladder route below (same end).
      const out=-(trip.side??-1);
      // From the dock (2 cm short of the trip start) just turn toward the tower.
      if(Math.abs(this.plan.x-trip.from.x)>.05)this.walk(trip.from.x,LANE);
      this.turn(-out*Math.PI/2);
      this.add('stairs',Infinity,null,{trip,t:0,floor,decided:false});
      this.plan={x:trip.to.x,y:DROID_FLOORS[floor],z:LANE,floor,yaw:out*Math.PI/2};
    }else if(floor!==this.plan.floor)this.ladderSteps(floor,x);
    this.walk(x,LANE);this.walk(x,z,floor);
  }
  followsToLadder(s,dt){
    const v=this.visitor,wait=this.steps[1];
    if(s.kind!=='walk'||wait?.kind!=='ladder-wait'||!v?.active||!v.ladderClaim||v.step?.kind!=='walk')return false;
    const at=this.position,p=v.trafficPosition;
    if(Math.abs(p.y-at.y)>=1.4||p.x*at.x<=0||Math.abs(p.x)>Math.abs(at.x)-.2)return false;
    return approaches(at,nextDroid(this,dt),p,DROID_BEHIND_VISITOR);
  }
  // Ladder route from the current plan position to (endX, lane) on `floor`.
  ladderSteps(floor,x,endX=null){
    {
      const side=Math.sign(this.plan.x)||Math.sign(x)||-1;
      this.walk(side*DROID_LADDER_TRAFFIC.droidWaitX,LANE);
      this.add('ladder-wait',.1,null,{ladderEntry:true,ladderPath:{from:this.plan.y,to:DROID_FLOORS[floor]}});
      this.walk(0,LANE);this.walk(0,ladderApproachDepth(this.plan.floor,true));this.turn(Math.PI);
      const descending=DROID_FLOORS[floor]<this.plan.y;
      const to={...this.plan,floor,y:DROID_FLOORS[floor],z:ladderApproachDepth(floor,true)};
      // At an upper deck the rung plane is over an open well. Keep the climb
      // active until both feet have transferred backwards onto the bridge.
      const landingDuration=DROID_LADDER_LANDING.seconds,landingHeight=descending?DROID_LADDER_LANDING.height:0;
      const climbDuration=(Math.abs(to.y-this.plan.y)-LADDER_ENTRY.droidHeight-landingHeight)/CLIMB_SPEED+LADDER_ENTRY.seconds+landingDuration;
      this.add('climb',climbDuration,null,{from:{...this.plan},to,landingDuration,landingHeight});this.plan={...to};
      this.walk(0,LANE);
      this.walk((Math.sign(x)||side)*DROID_LADDER_TRAFFIC.droidWaitX,LANE);
      this.add('ladder-release',.01,()=>{this.ladderClaim=false;this.ladderRoute=null;});
      if(endX!==null)this.walk(endX,LANE);
    }
  }
  // Replace the stairs step at the head with a ladder route. The aisle walk
  // planned after the trip (along the lane on the arrival deck) is folded into
  // it, so the droid goes straight to where that walk ended instead of back
  // to the tower, and finally faces the way the next planned step expects.
  stairsToLadder(s){
    let n=1,end=null;
    for(;n<this.steps.length;n++){
      const next=this.steps[n];
      if(!['walk','turn'].includes(next.kind)||next.action||!next.to||next.to.floor!==s.floor||Math.abs(next.to.z-LANE)>1e-6)break;
      end=next.to;
    }
    const saved=this.steps,plan=this.plan;
    this.steps=[];this.plan={...this.position};this.ladderSteps(s.floor,end?.x??s.trip.to.x,end?.x??s.trip.to.x);
    if(end)this.turn(end.yaw);else this.turn(-(s.trip.side??-1)*Math.PI/2);
    const ladder=this.steps;this.steps=saved;this.plan=plan;
    this.steps.splice(0,n,...ladder);this.age=0;
  }
  // The ladder as others see it (CabinStairs.ladderBusy): the stretch it holds or climbs, or
  // waits at the ladder for; otherwise null.
  ladderUse(){
    if(this.docked)return null;
    const s=this.step;
    if(this.ladderClaim)return this.ladderPath??s?.ladderPath??null;
    if(s?.kind==='climb')return {from:s.from.y,to:s.to.y};
    return s?.ladderEntry&&this.waiting?s.ladderPath:null;
  }
  stairsStep(s,dt){
    if(!s.decided){
      s.decided=true;
      if(!this.stairs.available(this,s.trip)){this.stairsToLadder(s);return;}
      this.stairs.enter(this,'droid',s.trip,0);
    }
    const want=SPEED*Math.min(1,s.trip.pace(s.t))*dt,{travel,waiting,stuck}=this.stairs.advance(this,want,dt);
    if(stuck){this.stairs.giveUp(this);this.stairsToLadder(s);return;}
    this.waiting=waiting;s.t=this.stairs.walker(this).t;this.walkDistance+=travel;
    const f=s.trip.frame(Math.min(s.t,s.trip.length));
    Object.assign(this.position,{x:f.x,y:f.y,z:f.z,yaw:f.yaw});
    if(s.t>=s.trip.length){
      this.stairs.leave(this);
      // (facing back into the cabin, away from the tower)
      Object.assign(this.position,{x:s.trip.to.x,y:DROID_FLOORS[s.floor],z:LANE,floor:s.floor,yaw:-(s.trip.side??-1)*Math.PI/2});
      this.steps.shift();this.age=0;
    }
  }
  enterRear(floor,x,z){
    this.travel(floor,-1.88,-1.22);this.walk(-1.88,-2.70,floor,DROID_FLOORS[floor]+.122);
    this.walk(x,z,floor,DROID_FLOORS[floor]+.122);this.turn(Math.PI);
  }
  leaveRear(){this.walk(-1.88,-2.70,this.plan.floor,DROID_FLOORS[this.plan.floor]+.122);this.walk(-1.88,-1.22);this.walk(-1.88,LANE);}
  guard(){this.add('guard',.1,null,{guard:true});}
  planCargo(){
    const delivery=this.lastDelivery;
    for(let i=0;i<3;i++){
      if(this.stored.includes(i))continue;
      this.travel(2,9.02+(i-1)*.70,1.05);this.turn(Math.PI);this.guard();
      this.act('cargo-pick',2.6,()=>{this.carrying='cargo';this.cargoIndex=i;if(this.lastDelivery===delivery)this.care.cargoHandling.picked.push(i);},{cargoIndex:i});
      this.enterRear(2,-1.20,-3.15);
      this.act('cargo-place',2.8,()=>{this.carrying=null;if(this.lastDelivery===delivery){this.stored.push(i);this.care.cargoHandling.stored.push(i);}},{cargoIndex:i});
      // Store sealed supplies as delivered; there is no unpacking or refuse.
      this.leaveRear();
    }
  }
  planHarvest(){
    this.harvestRow=Math.max(0,this.brain.plants.rows.findIndex(row=>row.growth>=1));
    this.travel(2,-7.27,-.04);this.turn(Math.PI);this.guard();
    this.brain.plants.rows.forEach((row,i)=>{
      if(row.growth<1)return;
      this.act('harvest',8,()=>{
        if(row.growth>=1&&this.care.supplies.food<this.care.capacity.food){row.growth=.05;this.care.supplies.food++;this.carrying='greens';}
      },{harvestRow:i});
    });
    this.travel(2,-10.6,.66);this.turn(Math.PI);this.act('greens-place',2.4,()=>{this.carrying=null;});
  }
  planLaundry(){
    this.enterRear(1,-1.04,-2.91);this.turn(Math.PI);
    this.act('laundry-pick',3,()=>{this.carrying='cloth';});
    this.walk(-2.34,-3.73,1,DROID_FLOORS[1]+.122);this.turn(Math.PI);this.guard();
    this.act('washer-open',1.8,()=>{this.washerOpening=1;});
    this.act('laundry-load',4,()=>{this.carrying=null;});
    this.act('washer-close',1.8,()=>{this.washerOpening=0;});
    this.act('washer-start',2,()=>{this.washingUntil=this.time+24/DROID_PACE;});
    this.act('wash',24);
    this.act('washer-open',1.8,()=>{this.washerOpening=1;});
    this.act('laundry-unload',4,()=>{this.carrying='cloth';});
    this.act('washer-close',1.8,()=>{this.washerOpening=0;});
    this.walk(-1.38,-3.90,1,DROID_FLOORS[1]+.122);this.turn(Math.PI);
    this.act('laundry-fold',7,()=>{this.carrying=null;});this.leaveRear();
  }
  planCleaning(job){
    const x=job==='toilet'?-7.04:-10.12;
    this.travel(1,x,.48);this.turn(Math.PI);this.guard();
    this.act('door-open',1.1,()=>{this.opening=1;},{door:job});
    this.walk(x,job==='toilet'?-2.74:-3.22,1,DROID_FLOORS[1]+.05);this.turn(Math.PI);
    this.act(job==='toilet'?'scrub-toilet':'scrub-shower',22);
    // Back out through the same open aperture before closing the door.
    this.walk(x,.48);this.turn(Math.PI);this.act('door-close',1.1,()=>{this.opening=0;this.door=null;},{door:job});
    this.walk(x,LANE);
  }
  planCooking(){
    // Chop beside the permanently placed saucepan, then step over to the hob.
    this.travel(2,-9.75,.66);this.turn(Math.PI);this.guard();
    this.act('cook-chop',9);
    this.walk(-10.25,.66);this.turn(Math.PI);this.act('cook-stir',16);
    this.act('cook-serve',3,()=>{if(this.care.has('food'))this.care.preparedMeals=1;});
    this.act('cook-cleanup',2.6,()=>{this.wasteKind='scraps';this.carrying='waste';},{wasteKind:'scraps'});
    this.planDisposal();
  }
  planFeed(){
    this.enterRear(2,-2.34,-3.90);this.act('food-pick',2,()=>{this.carriedFood=this.care.take('catfood');this.carrying=this.carriedFood?'food':null;});this.leaveRear();
    this.travel(2,(CAT_BOWL.x-700)*.022+.40,CAT_BOWL.depth+.48);this.turn(Math.atan2(-.40,-.48));this.guard();
    this.act('food-pour',6,()=>{
      this.carrying=null;
      if(this.carriedFood){
        if(this.care.catBowl===0){this.care.catBowl=1;this.wasteKind='wrapper';this.carrying='waste';}
        else this.care.supplies.catfood=Math.min(this.care.capacity.catfood,this.care.supplies.catfood+1);
      }
      this.carriedFood=false;this.care.catBowlFilling=false;
    });
    this.planDisposal();
  }
  planDisposal(){
    this.travel(WASTE.floor,WASTE.x,WASTE.approachZ);this.turn(Math.PI);
    this.act('waste-open',.9,()=>{this.incineratorOpen=1;});
    this.act('waste-insert',WASTE.insertDuration);
    this.act('waste-close',.9,()=>{
      this.incineratorOpen=0;if(this.binWaste)this.incineratingUntil=this.time+WASTE.burnDuration/DROID_PACE;
    });
    this.act('waste-burn',WASTE.burnDuration,()=>{this.binWaste=null;this.wasteKind=null;});
  }
  update(dt){
    if(this.disabled||!(dt>0))return;this.observeDelivery();
    // Small substeps also make accelerated studies and tests follow live timing.
    while(dt>1e-8){const tick=Math.min(dt,1/30);dt-=tick;this.advance(tick);}
  }
  advance(dt){
    this.time+=dt;
    // Simulated charge: ten minutes of use, 45 seconds for a full dock recharge.
    this.battery=Math.max(0,Math.min(1,this.battery+dt*(this.docked?1/45:-1/600)));
    this.waiting=false;this.waitingForCat=false;this.behindVisitor=false;
    if(this.docked){if(this.time>=this.restUntil&&!this.visitor?.expected){const job=this.choose();if(job)this.request(job);}return;}
    const s=this.step;if(!s)return;
    // (still coming round as its walk begins, held up or not)
    if(s.turnIn&&!(this.age>0)){s.turnIn.waited+=dt;this.position.yaw=sampleDroidTurnIn(s.turnIn.turn,{waited:s.turnIn.waited}).yaw;}
    this.lettingCrewPass=s.kind==='walk'&&(this.crewHasPassage(dt)||this.crewComesBy());
    if(this.lettingCrewPass){this.waiting=true;return;}
    // On the stair tower only the stair traffic holds the droid.
    if(s.kind==='stairs'&&s.decided){this.stairsStep(s,dt);return;}
    if(this.visitor?.blocksDroid?.(this,dt)){this.waiting=true;return;}
    // On its way to wait for the ladder it stays behind the visitor who has the ladder and is still walking up to it, clear
    // of his way in from where he stood aside: beside the ladder the two would stand in each other's way for good.
    if(this.behindVisitor=this.followsToLadder(s,dt)){this.waiting=true;return;}
    // walking in the cabin, the droid gives way to anyone on a stair trip
    if(s.kind==='walk'&&s.to&&this.stairs?.blocksBystander(this,this.position,nextDroid(this,dt),dt)){this.waiting=true;return;}
    // ... and does not walk into Milo: it stops at arm's length while he is
    // still walking (clearing its way), and goes on past him, without
    // touching, when he has stopped to wait for it; for at most 10 s
    if(s.kind==='walk'&&s.to&&this.actor&&!this.actor.onStairTrip?.()){
      const a=this.actor,crew=worldActor(a),next=nextDroid(this,dt),r=a.robotWait>0?.4:.5;
      const gap=(way,p)=>Math.min(...way.map(q=>Math.hypot(p.x-q.x,p.z-q.z)));
      const toward=way=>{const after=gap(way,next);return after<r&&after<gap(way,this.position)-1e-9;};
      const walk=a.planned&&a.queue?.[0]?.type==='walk'?a.queue[0]:null,left=walk?Math.abs(walk.x-a.x)*.022:0;
      // Where he is, and as far as a walk under way goes before it can stop (nextActor: it
      // cannot stop on the spot) ...
      const reach=crewWay(a,walk&&a.gait?Math.min(left,Math.abs(nextActor(a,dt).x-crew.x)):0);
      // ... and, while he walks or stands in the robot's way (state.js: he walks on to clear
      // it), on along his walk past the robot (as far as its stretch reaches, ROBOT_DETOUR):
      // the robot stops short of that while it still leaves him room to pass it at brush
      // distance, so that he can go by (it would otherwise stand in the lane, and both wait).
      const past=walk&&(a.gait||a.inRobotWay)?crewWay(a,Math.min(left,CREW_WAY_PAST)):null;
      const blocked=Math.abs(this.position.y-crew.y)<.6&&(toward(reach)||Boolean(past&&gap(past,this.position)>=ROBOT_DETOUR.brush&&toward(past)));
      this.crewWait=blocked?(this.crewWait??0)+dt:0;
      // (when Milo is held up by something else he will not move out of the way: only a moment then)
      const held=a.waitingForVisitor||a.waitingForHatch||a.waitingForCat||a.waitingForDroid||!a.busy;
      if(blocked&&this.crewWait<(held?1.5:10)){this.waiting=true;return;}
    }else this.crewWait=0;
    // (not for a cat that waits for it: she does not wait for a droid that waits for her either,
    // state.js, so the two never hold each other; her wait can be a tick old when her plan changes)
    this.waitingForCat=Boolean(this.cat?.motion?.blocksDroid(this,dt)&&!this.cat.motion.waitingForDroid);
    if(this.waitingForCat){this.waiting=true;return;}
    if(s.guard&&this.occupied(this.job)){this.waiting=true;return;}
    if(s.kind==='stairs'){this.stairsStep(s,dt);return;}
    if(s.ladderEntry&&!this.ladderClaim){
      if(this.visitor?.ladderClaim&&ladderPathsConflict(s.ladderPath,this.visitor.ladderPath)){this.waiting=true;return;}
      // (the visitor queued longer for a stretch it shares, waiting only for the crew, goes first)
      s.since??=this.time;
      const queue=this.visitor?.active?this.visitor.ladderQueue:null;
      if(queue&&ladderPathsConflict(s.ladderPath,queue.path)&&this.visitor.time-queue.since>=this.time-s.since){this.waiting=true;return;}
      const crewNear=this.actor?.climbing||Math.abs((this.actor?.x??0)-LADDER_X)*.022<DROID_LADDER_TRAFFIC.crewClearX;
      if(crewNear&&ladderPathsConflict(s.ladderPath,crewLadderPath(this.actor))){this.waiting=true;return;}
      // Reserve only this remaining route. Separate decks can be used together,
      // and a vacated segment is reusable before the other climber has finished.
      this.ladderClaim=true;this.ladderRoute=s.ladderPath;
    }
    if(s.action==='food-pour')this.care.catBowlFilling=Boolean(this.carriedFood);
    // (its feet go on from where they stand)
    if(s.turnIn&&!(this.age>0)){s.turnIn.waited-=dt;this.walkDistance=s.turnIn.start=droidWalkOn(s.turnIn.turn,this.walkDistance);}
    this.age=Math.min(s.duration,this.age+dt);const u=this.age/s.duration;
    if(s.action==='waste-open')this.incineratorOpen=smooth(u);
    if(s.action==='waste-close')this.incineratorOpen=1-smooth(u);
    if(s.action==='waste-insert'&&!s.deposited&&this.age*s.actionRate>=WASTE.depositAt){
      s.deposited=true;
      if(this.carrying==='waste'){
        this.binWaste=this.wasteKind;this.wasteDroppedAt=this.time;this.carrying=null;this.disposedWaste++;
      }
    }
    if(s.from){
      for(const k of ['x','y','z','yaw'])this.position[k]=mix(s.from[k],s.to[k],u);
      if(s.kind==='climb'){
        const direction=Math.sign(s.to.y-s.from.y),entry=this.age/LADDER_ENTRY.seconds,transferAt=s.duration-s.landingDuration;
        this.position.y=this.age<LADDER_ENTRY.seconds?s.from.y+direction*LADDER_ENTRY.droidHeight*entry:
          s.landingDuration&&this.age>=transferAt?s.to.y-direction*s.landingHeight*(1-(this.age-transferAt)/s.landingDuration):
          s.from.y+direction*(LADDER_ENTRY.droidHeight+(this.age-LADDER_ENTRY.seconds)*CLIMB_SPEED);
        this.position.z=s.landingDuration&&this.age>=transferAt?
          mix(ACCESS_LADDER.droidClimbZ,s.to.z,smooth((this.age-transferAt)/s.landingDuration)):
          mix(s.from.z,ACCESS_LADDER.droidClimbZ,smooth((entry-.4)/.6));
      }
      if(s.turn)this.position.yaw=sampleDroidTurn(s.turn,this.age).yaw;
      if(s.turnIn)this.position.yaw=sampleDroidTurnIn(s.turnIn.turn,{waited:s.turnIn.waited,age:this.age}).yaw;
      if(s.kind==='walk')this.walkDistance+=SPEED*dt;
      if(u>=1)this.position.floor=s.to.floor;
    }
    if(s.action==='door-open'){this.door=s.door;this.opening=smooth(u);}
    if(s.action==='door-close')this.opening=1-smooth(u);
    if(s.action==='washer-open')this.washerOpening=smooth(u);
    if(s.action==='washer-close')this.washerOpening=1-smooth(u);
    if(!s.transferred&&((s.action==='laundry-load'&&u>=.65)||(s.action==='laundry-unload'&&u>=.35))){
      s.transferred=true;
      this.washerLoaded=s.action==='laundry-load';
      this.carrying=this.washerLoaded?null:'cloth';
    }
    if(this.age>=s.duration){
      // Carry the last walking footprints into the first pivot step.
      if(s.kind==='walk'&&this.steps[1]?.turn)this.steps[1].turn.entryWalk={distance:this.walkDistance,age:s.duration};
      this.steps.shift();this.age=0;s.finish?.();
    }
  }
}
