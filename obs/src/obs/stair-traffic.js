// Shared traffic on the left stair tower.
//
// Walkers (crew, droid, cat, visitor) register while they follow a stair
// trip (stair-trip.js). Each step they ask how far they may advance: a
// walker keeps its distance behind anyone in front of it in its own lane;
// opposite traffic keeps right on the separate lane and passes. Where the
// tower meets a deck, one kind of stream (entering, leaving, passing) crosses
// at a time; if two walkers still hold each other, the walker that entered
// first goes on once the other has stopped.
//
// Before a walker starts a trip it asks whether the stairs are usable. They
// are not when someone stands at its entrance, when two others already walk
// the same way on its part of the stairs, or when someone has been stopped
// on its path for a while. A walker that waits at its entrance for
// STAIR_TRAFFIC.stuck seconds gives up, avoids the stairs for a while and
// takes the central ladder instead (the cat takes its wall passage).
//
// Between the ladder and the stairs a walker takes the quicker way, except
// that while somebody else is using the ladder (climbing it, holding it or
// waiting at it) on a stretch it shares, it takes the stairs, however much
// longer the way round (ladderBusy, prefersLadder). Walkers that set off for
// the ladder and find it taken on the way, or standing at it, go round by the
// stairs in the same way when they are usable. Only when the stairs are not
// usable either does a walker wait for the ladder.
//
// The cabin also tells the stairs where everybody is (`bodies`), so that
// trips and people who are not on a trip keep off each other: the robot at
// work next to an entrance, someone crossing a trip on the way to a station.
// - Someone standing where a trip starts makes the stairs crowded.
// - A walker on a trip does not step closer than STAIR_TRAFFIC.body.space
//   to such a bystander (for at most `limit` seconds: standing work can
//   take longer than anyone should wait).
// - A bystander does not walk closer than `giveWay` to a walker on a trip,
//   nor closer than `clear` to the stretch of the trip just ahead of it
//   (blocksBystander, asked by the cabin's own walking). Where two paths
//   cross, the bystander therefore stops short and the walker on the trip
//   goes by without stopping.
import {nearestStairTrip,stairTrip,rightStairTrip,servedByRightTower} from './stair-trip.js';
import {CABIN_FLOOR_Y} from './layout.js';
import {ladderPathsConflict} from './ladder-traffic.js';

export const STAIR_TRAFFIC=Object.freeze({
  clearance:{default:1.0,cat:.7}, // distance kept behind the walker in front (m)
  width:.42,          // lateral distance below which two walkers share a lane
  height:1.2,         // vertical distance beyond which walkers are on other flights
  entrance:1.5,       // someone this close to an entrance makes the stairs crowded
  sameWay:2,          // this many others on the same stretch, same direction: crowded
  stopped:1.5,        // someone stopped this long on the path makes it crowded (s)
  stuck:2.5,          // waiting this long at the entrance: take the ladder (s)
  turnBack:1.0,       // ... while no further than this into the trip (m)
  patience:20,        // a walker that has stood this long goes on whatever is in the way (s)
  yieldAfter:.5,      // a walker stopped this long lets earlier walkers pass (s)
  crossing:3,         // wait this long outside a deck crossing used by another stream (s)
  crossingLimit:8,    // ... and no longer than this, whoever is in it (s)
  // people who are not on a trip (m, s); a trip is crowded when someone is within `start` of its first `reach` metres
  body:{space:.5,giveWay:.8,brush:.4,clear:.62,path:2.5,cat:.38,start:.6,reach:2.6,limit:10},
  avoid:12,           // then keep off the stairs for this long (s)
  merge:2.5,          // m of the way ahead of an earlier walker going the same way kept clear of the lane just in front of a later one (blockers)
});

const T=STAIR_TRAFFIC;
// distance in plan from p to the segment a-b
const segmentGap=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,u=l>0?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l)):0;return Math.hypot(p.x-a.x-dx*u,p.z-a.z-dz*u);};
// Where the tower meets each deck, paths cross: walkers entering the stairs
// from the aisle, walkers leaving them for the aisle and (on the middle deck)
// walkers passing between the outer decks. One kind of stream uses a deck's
// crossing at a time; walkers of the same kind follow each other in file.
const DECKS=CABIN_FLOOR_Y.map((y,deck)=>[deck,y]);
// (the crossing of a deck at either tower: `${side}:${deck}`, side -1 left, 1 right)
const crossingDeck=p=>{const x=Math.abs(p.x),side=Math.sign(p.x);if(x<11.6||x>13.45)return null;for(const [deck,y] of DECKS)if(Math.abs(p.y-y)<.06)return `${side}:${deck}`;return null;};
// (on the middle deck the up and the down ways into the stairs, and out of them, run head-on
// along the same landing line: each direction is a stream of its own there)
const role=(trip,crossing)=>{const deck=+crossing.split(':')[1];return `${trip.fromFloor===deck?'enter':trip.toFloor===deck?'exit':'through'}${trip.direction}`;};
// both trips by the same tower (their route distances are comparable)
const sameTower=(a,b)=>(a.side??-1)===(b.side??-1);
const near=(a,b,r)=>Math.abs(a.y-b.y)<T.height&&Math.hypot(a.x-b.x,a.z-b.z)<r;
const routeSpan=trip=>{const a=trip.routeS(trip.enterLength),b=trip.routeS(trip.exitStart);return [Math.min(a,b),Math.max(a,b)];};

export class CabinStairs {
  // `right`: the cabin also has the right stair tower (LEVEL 3 <-> LEVEL 2).
  // quickest: walkers take the ladder when it is the quicker way (false: the stairs whenever usable, for the stair studies)
  constructor({right=false,quickest=true}={}){this.walkers=new Map();this.time=0;this.order=0;this.avoid=new Map();this.bodies=null;this.gaveWay=new Map();this.right=right;this.quickest=quickest;}
  // Is the central ladder in use on the stretch `path` ({from, to}: heights, m) by anybody the
  // cabin reports other than `agent`: climbing it, holding it or waiting for it (their ladderUse())?
  ladderBusy(agent,path){
    return (this.bodies?.()??[]).some(({agent:other})=>{
      if(other===agent)return false;
      const use=other?.ladderUse?.();
      return Boolean(use)&&ladderPathsConflict(path,use);
    });
  }
  // Does a walker take the ladder for `trip`? When it is the quicker way, unless (given `agent`)
  // somebody else is using it on that stretch: then the stairs, however much longer the way round.
  prefersLadder(trip,fromX,toX,walker,agent=null){
    return this.quickest&&ladderQuicker(trip,fromX,toX,walker)&&!(agent&&this.ladderBusy(agent,tripLadderPath(trip)));
  }
  // The trip between two floors for a walk from x `fromX` to x `toX` (world
  // metres): by the nearer tower that serves both floors.
  trip(fromFloor,toFloor,fromX,toX,options={}){return nearestStairTrip(fromFloor,toFloor,fromX,toX,{right:this.right,...options});}
  // The nearer trip by a tower on the same side of the central ladder as `fromX`, or null. (Round a
  // busy ladder only by such a tower: the way to one beyond it passes the ladder, where anyone using
  // it holds a walker going by.)
  tripBeside(fromFloor,toFloor,fromX,toX,options={}){
    const trips=[stairTrip(fromFloor,toFloor,options)];
    if(this.right&&servedByRightTower(fromFloor,toFloor))trips.push(rightStairTrip(fromFloor,toFloor,options));
    const cost=trip=>Math.abs(fromX-trip.from.x)+trip.length+Math.abs(trip.to.x-toX);
    return trips.filter(trip=>Math.sign(trip.from.x)===Math.sign(fromX)&&fromX!==0).sort((a,b)=>cost(a)-cost(b))[0]??null;
  }
  // everybody the cabin reports who is not on a stair trip (and is not `agent`)
  bystanders(agent){return this.bodies?this.bodies().filter(b=>b.agent!==agent&&!this.walkers.has(b.agent)):[];}
  // May the walker `agent` step back along its trip to `t` (giving the stairs up)? Not closer than
  // its body space to someone off the trips, nor than its stair clearance to another walker: a step
  // back has nobody's way kept clear for it.
  backHeld(agent,t){
    const walker=this.walkers.get(agent);if(!walker)return false;
    const from=walker.trip.frame(walker.t),to=walker.trip.frame(t);
    const nearer=(p,r)=>{if(Math.abs(p.y-to.y)>T.height)return false;
      const before=Math.hypot(from.x-p.x,from.z-p.z),after=Math.hypot(to.x-p.x,to.z-p.z);return after<r&&after<before-1e-9;};
    for(const b of this.bystanders(agent))if(nearer(b,b.small?T.body.cat:T.body.space))return true;
    for(const o of this.walkers.values())if(o!==walker&&nearer(this.position(o),walker.kind==='cat'||o.kind==='cat'?T.clearance.cat:T.clearance.default))return true;
    return false;
  }
  // May someone who is not on a trip walk from `from` to `to` this step? Not
  // when that brings them closer than T.body.giveWay to a walker on a trip,
  // or closer than T.body.clear to the next T.body.path metres of its way
  // (so the walker's way stays open and it need not stop for them). A walker
  // that has itself stopped for a bystander is only kept at T.body.space.
  // Nobody gives way for more than T.body.limit seconds in a row.
  blocksBystander(agent,from,to,dt){
    let held=false;
    const last=this.gaveWay.get(agent),giving=Boolean(last&&this.time-last.at<.25);
    if(!this.walkers.has(agent)){
      const gaps=p=>Math.abs(p.y-to.y)>T.height?null:[Math.hypot(from.x-p.x,from.z-p.z),Math.hypot(to.x-p.x,to.z-p.z)];
      for(const w of this.walkers.values()){
        const g=gaps(this.position(w));if(!g)continue;
        // its way ahead: someone already in it walks on to get out of it, someone outside stays out
        // (measured to the way's segments between samples, not to the samples: as the walker goes on
        // they slide along the way, and a bystander stopped at its edge would read in and out of it)
        let before=Infinity,after=Infinity,prev=null;
        for(let d=.1;d<=T.body.path+1e-9;d+=.1){
          const q=w.trip.frame(w.t+d);
          if(Math.abs(q.y-to.y)<=T.height){
            before=Math.min(before,prev?segmentGap(from,prev,q):Math.hypot(from.x-q.x,from.z-q.z));
            after=Math.min(after,prev?segmentGap(to,prev,q):Math.hypot(to.x-q.x,to.z-q.z));
            prev=q;
          }else prev=null;
        }
        const inWay=before<T.body.clear,stopped=(w.bodyWait??0)>T.yieldAfter;
        if(!inWay&&!stopped&&after<T.body.clear)held=true;
        // the walker itself: at giveWay; at arm's length when it has stopped for a bystander; and someone
        // clearing its way may brush past (the walker waits for them at arm's length meanwhile)
        const r=inWay?T.body.brush:stopped?T.body.space:T.body.giveWay;
        if(g[1]<r&&g[1]<g[0]-1e-9)held=true;
      }
    }
    // (a count that was not asked about for a while starts again)
    const waited=held?(giving?last.waited:0)+dt:0;
    if(held)this.gaveWay.set(agent,{waited,at:this.time});else this.gaveWay.delete(agent);
    return held&&waited<T.body.limit;
  }
  // Is someone who is not on a trip standing where `trip` starts?
  blockedAtStart(agent,trip){
    const others=this.bystanders(agent);
    if(others.length)for(let t=0;t<=T.body.reach;t+=.2){const q=trip.frame(t);if(others.some(b=>near(b,q,T.body.start)))return true;}
    return false;
  }
  update(dt){
    this.time+=dt;
    // Forget a walker whose own plan no longer has it on the stairs (e.g. a
    // scripted wake-up that clears the crew queue).
    for(const [agent] of this.walkers)if(agent.onStairTrip&&!agent.onStairTrip())this.walkers.delete(agent);
  }
  walker(agent){return this.walkers.get(agent)??null;}
  position(walker){return walker.trip.frame(walker.t);}
  avoiding(agent){return (this.avoid.get(agent)??-Infinity)>this.time;}

  // May `agent` start `trip` now? (false: crowded or recently stuck)
  available(agent,trip){
    if(this.avoiding(agent))return false;
    const start=trip.frame(0),entry=trip.frame(trip.enterLength),[lo,hi]=routeSpan(trip);
    const samples=[];for(let t=0;t<=trip.length;t+=.5)samples.push(trip.frame(t));
    if(this.blockedAtStart(agent,trip))return false;
    let sameWay=0;
    for(const w of this.walkers.values()){
      if(w.agent===agent)continue;
      const p=this.position(w);
      if(near(p,start,T.entrance)||near(p,entry,T.entrance))return false;
      const s=w.trip.routeS(w.t);
      if(sameTower(w.trip,trip)&&w.trip.direction===trip.direction&&s!==null&&s>=lo-1e-9&&s<=hi+1e-9)sameWay++;
      if(w.waiting>=T.stopped&&samples.some(q=>near(p,q,.6)))return false;
    }
    return sameWay<T.sameWay;
  }
  enter(agent,kind,trip,t=0){
    const walker={agent,kind,trip,t,from:t,waiting:0,order:this.order++};
    this.walkers.set(agent,walker);return walker;
  }
  leave(agent){this.walkers.delete(agent);}
  giveUp(agent){this.leave(agent);this.avoid.set(agent,this.time+T.avoid);}

  // Walkers in front of `walker` within its lane: [{other, gap}] (gap along
  // the walking direction, from the walker's next position).
  blockers(walker,want){
    const me=walker.trip.frame(walker.t+want),out=[];
    for(const other of this.walkers.values()){
      if(other===walker)continue;
      const p=this.position(other);if(Math.abs(p.y-me.y)>T.height)continue;
      const dx=p.x-me.x,dz=p.z-me.z,along=dx*me.dx+dz*me.dz,across=Math.abs(dx*me.dz-dz*me.dx);
      const clearance=walker.kind==='cat'||other.kind==='cat'?T.clearance.cat:T.clearance.default;
      // (on the stairs themselves the two directions keep to their own lanes)
      if(other.trip.direction!==walker.trip.direction&&other.trip.routeS(other.t)!==null&&Math.abs(p.y-me.y)>.05)continue;
      if(along>-.05&&along<clearance&&across<T.width){out.push({other,gap:along,clearance});continue;}
      // Where two entry stretches meet the flight, a walker going the same way that set off
      // before this one can be about to cross the lane just in front of it: keep the clearance
      // from the next T.merge metres of its way too, so that it passes in front without
      // coming closer, and follow it. (The earlier walker goes first, as in a ring below; and
      // not from one behind in this lane: it follows, and its way ahead is this lane. Nor once
      // this walker stands in that way itself, where the other will keep its clearance behind it:
      // stopping there would only hold the other, so it walks on out of it.)
      if(other.order>walker.order||other.trip.direction!==walker.trip.direction||!sameTower(other.trip,walker.trip)||(along<=0&&across<T.width))continue;
      const here=this.position(walker);let gap=Infinity;
      for(let d=0;d<=T.merge+1e-9;d+=.05){
        const q=other.trip.frame(other.t+d);if(Math.abs(q.y-me.y)>T.height)continue;
        const hx=here.x-q.x,hz=here.z-q.z,h=hx*q.dx+hz*q.dz;
        if(Math.abs(here.y-q.y)<T.height&&h>-.05&&h<clearance&&Math.abs(hx*q.dz-hz*q.dx)<T.width){gap=Infinity;break;}
        const qx=q.x-me.x,qz=q.z-me.z,a=qx*me.dx+qz*me.dz;
        if(a>-.05&&a<clearance&&Math.abs(qx*me.dz-qz*me.dx)<T.width)gap=Math.min(gap,a);
      }
      if(gap<Infinity)out.push({other,gap,clearance});
    }
    return out;
  }
  // Walkers of another kind of stream in the deck crossing that `walker` is
  // about to enter after `travel` (none once it is inside it).
  // (Trips from the aisle start inside the crossing. A walker that has not yet taken a step of
  // its trip there waits for anyone in it going the other way: on the middle deck the up and the
  // down ways in and out run head-on along the same landing line. Of two setting off at once the
  // earlier goes.)
  crossingUsers(walker,travel){
    if(this.unstarted(walker)){
      const deck=crossingDeck(walker.trip.frame(walker.t));if(deck===null)return [];
      return [...this.walkers.values()].filter(o=>o!==walker&&crossingDeck(this.position(o))===deck
        &&o.trip.direction!==walker.trip.direction&&!(this.unstarted(o)&&o.order>walker.order));
    }
    const here=crossingDeck(walker.trip.frame(walker.t)),ahead=crossingDeck(walker.trip.frame(walker.t+travel+.35));
    return ahead!==null&&here!==ahead?[...this.walkers.values()].filter(o=>
      o!==walker&&crossingDeck(this.position(o))===ahead&&role(o.trip,ahead)!==role(walker.trip,ahead)):[];
  }
  unstarted(walker){return walker.t<=walker.from+1e-9&&walker.t<walker.trip.enterLength;}
  // Is `other` held by `walker`, in its lane or outside a crossing, directly
  // or through others who have stopped? (a ring: `other` waits for `walker`)
  // (judged for the step `other` last asked to take, as its own advance did)
  holds(walker,other,seen=new Set()){
    if(seen.has(other))return false;seen.add(other);
    const next=[...this.blockers(other,other.want??0).map(b=>b.other),...(other.crossingWait>0?this.crossingUsers(other,0):[])];
    return next.some(o=>o===walker||o.waiting>=T.yieldAfter&&this.holds(walker,o,seen));
  }
  // Advance `agent` by up to `want` metres of travel; returns
  // {travel, waiting, stuck} where `stuck` asks the walker to take the ladder.
  advance(agent,want,dt){
    const walker=this.walkers.get(agent);if(!walker)return {travel:want,waiting:false,stuck:false};
    let travel=Math.max(0,want);walker.want=travel;
    // A walker that has stood T.patience seconds stops waiting for anyone, so
    // no ring of walkers holding each other can last. It stays so while
    // anyone would still hold it: moving on resets `waiting`, and without the
    // latch it would stand another T.patience after every step.
    const impatient=walker.waiting>=T.patience||walker.pushing===true;let overridden=false;
    // Wait outside a deck's crossing while another kind of stream uses it.
    // After T.crossing seconds the walker goes on (and keeps going until it
    // is in the crossing) if those in it have stopped and it entered the
    // stairs before them; it gives way longer to walkers still moving and
    // to earlier ones, but never beyond T.crossingLimit.
    const using=this.crossingUsers(walker,travel);
    if(using.length&&impatient)overridden=true;
    if(!using.length||impatient)walker.crossingWait=0;
    else{
      const wait=walker.crossingWait??0,giveWay=using.some(o=>o.waiting<T.yieldAfter||o.order<walker.order);
      if(wait<T.crossing||(giveWay&&wait<T.crossingLimit)){travel=0;walker.crossingWait=wait+dt;}
    }
    // (one waiting at its entrance for a walker coming the other way only stands until that one has
    // gone by, while it is moving; one stopped, for this walker perhaps, is a jam: see `stuck`)
    const headOn=travel===0&&this.unstarted(walker)&&using.some(o=>o.waiting<T.yieldAfter);
    for(const {other,gap,clearance} of this.blockers(walker,travel)){
      // Where paths cross on a landing two walkers may hold each other. A
      // walker that has already stopped yields to anyone who entered before
      // it: the earliest walker in any such ring goes on, so none can lock.
      // (not through someone who can still turn back at its entrance: it does so by itself;
      // nor through someone who stopped for another reason, such as a walker ahead of it)
      if(other.waiting>=T.yieldAfter&&other.order>walker.order&&other.t>=Math.min(other.trip.enterLength,T.turnBack)&&this.holds(walker,other))continue;
      // (nobody stands on the stairs for good: see T.patience)
      if(impatient){overridden=true;continue;}
      travel=Math.min(travel,Math.max(0,travel-(clearance-gap)));
    }
    // Do not step closer to someone who is not on a trip.
    if(travel>0){
      const from=walker.trip.frame(walker.t),to=walker.trip.frame(walker.t+travel);let held=false;
      for(const b of this.bystanders(agent)){
        if(Math.abs(b.y-to.y)>T.height)continue;
        // (closer only to a small body, which never asks to pass: someone who gives way
        // keeps T.body.brush from the walker, and a walker stopping inside that would hold them both)
        const r=b.small?T.body.cat:T.body.space;
        const before=Math.hypot(from.x-b.x,from.z-b.z),after=Math.hypot(to.x-b.x,to.z-b.z);
        if(after<r&&after<before-1e-9)held=true;
      }
      // (a wait that ended while the walker stood for another reason starts again)
      const wait=held&&this.time-(walker.bodyAt??-1)<.25?walker.bodyWait??0:0;
      if(impatient)overridden||=held;
      else if(held){walker.bodyAt=this.time;walker.bodyWait=wait+dt;if(wait<T.body.limit)travel=0;}else walker.bodyWait=0;
    }
    walker.pushing=impatient&&overridden;
    walker.t+=travel;
    const waiting=travel<want*.3;
    walker.waiting=waiting?walker.waiting+dt:0;
    // only give up before reaching the stair itself; once on it, keep going
    // (and only near the aisle: further in, a walker that turned back would stand in the way of those coming out)
    const stuck=waiting&&!headOn&&walker.waiting>=T.stuck&&walker.t<Math.min(walker.trip.enterLength,T.turnBack);
    return {travel,waiting,stuck};
  }
}

// Positions of everybody in the cabin for CabinStairs.bodies (world metres).
// The robot on its charging dock is left out: the trips are laid out around it.
// Which way is quicker between two places on different decks: the stair trip (with the walk to
// its start and from its end) or the central ladder at x 0 (the walk to it and from it, the climb at
// `climb` m/s, and `transfer` s getting on and off). The towers stand at the ends of the cabin, so
// from the middle of it the ladder is often the quicker way; everybody then takes the ladder.
export function stairSeconds(trip,fromX,toX,speed){
  return tripSecondsLeft(trip,0,speed)+(Math.abs(fromX-trip.from.x)+Math.abs(trip.to.x-toX))/speed;
}
// s from `from` metres along a stair trip to its end, walked at the cabin speed `speed` without a stop
export function tripSecondsLeft(trip,from,speed){
  let t=0;const step=.1;
  for(let s=from;s<trip.length;s+=step)t+=Math.min(step,trip.length-s)/(speed*Math.max(.2,trip.pace(s+step/2,speed)));
  return t;
}
// m the walk in to the ladder and out to the aisle again is longer than the way along the aisle (cabin-walkway.js), both ends together
export const LADDER_DETOUR=2.2;
export function ladderSeconds(trip,fromX,toX,{speed,climb,transfer}){
  return (Math.abs(fromX)+Math.abs(toX)+LADDER_DETOUR)/speed+Math.abs(trip.to.y-trip.from.y)/climb+transfer;
}
export const ladderQuicker=(trip,fromX,toX,walker)=>ladderSeconds(trip,fromX,toX,walker)<stairSeconds(trip,fromX,toX,walker.speed);
// The stretch of the ladder that the same change of decks would use (heights, m).
export const tripLadderPath=trip=>({from:trip.from.y,to:trip.to.y});

export function cabinBodies({actor,droid=null,catMotion=null,curtis=null,crewDepth}){
  return ()=>{
    const out=[{agent:actor,x:(actor.x-700)*.022,y:(870-actor.y)*.016,z:crewDepth(actor)}];
    if(droid&&!droid.docked)out.push({agent:droid,x:droid.position.x,y:droid.position.y,z:droid.position.z});
    if(catMotion&&!catMotion.hidden)out.push({agent:catMotion,small:true,x:(catMotion.x-700)*.022,y:(870-catMotion.y)*.016+(catMotion.elevation??0),z:catMotion.z});
    if(curtis?.active||curtis?.expected){const p=curtis.trafficPosition;out.push({agent:curtis,x:p.x,y:p.y,z:p.z});}
    return out;
  };
}
