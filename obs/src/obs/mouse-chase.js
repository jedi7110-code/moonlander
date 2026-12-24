import {MouseChase} from './lucy-run-motion.js';
import {CAT_PORT,DECK,FLOORS} from './layout.js';
import {createCatTurn,sampleCatTurn,angleDelta} from './cat-turn.js';
import {MOUSE_ROUTES,OPENING_MOUSE_ROUTE} from './mouse-route.js';

const toWorld=x=>(x-700)*.022,toCabin=x=>700+x/.022;
const INTERRUPTIBLE=new Set(['idle','look','sleep','groom','stretch','prone','walk','follow']);

// Neither animal changes decks during pursuit.
export class CabinMouseChase {
  constructor({random=Math.random}={}){
    this.random=random;this.sim=new MouseChase({random});this.sim.wait=Infinity;
    this.wait=75+random()*85;this.center=0;this.controlled=false;this.overtaking=false;
    this.enabled=true;                                  // false while there is no mouse to show yet: Lucy must not chase thin air
  }
  get mouse(){return {...this.sim.mouse,x:this.center+this.sim.mouse.x};}
  get direction(){return this.sim.direction;}
  get pose(){return this.controlled?this.sim.cat:null;}
  canReact(cat){
    const m=cat.motion;
    // (not on the stair tower: the chase takes over her plan on a floor only)
    return !cat.curtisEncounter?.requested&&!cat.curtisEncounter?.active&&!cat.bunkWake&&!cat.pendingMove&&!cat.playHost&&!m.onSofa&&!m.hop&&!m.portal&&!m.turn&&!m.onStairTrip?.()
      &&!m.waitingForCrew&&!m.waitingForDroid&&m.elevation===0&&Math.abs(m.z-CAT_PORT.walkZ)<.001
      &&cat.hunger>25&&cat.energy>20&&INTERRUPTIBLE.has(cat.mode);
  }
  sync(cat){
    const m=cat.motion,c=this.sim.cat;
    Object.assign(c,{x:toWorld(m.x)-this.center,floor:m.floor,z:m.z,yaw:cat.poseYaw??m.facing*Math.PI/2,speed:0});
  }
  appear(cat,floor=Math.min(FLOORS.length-1,Math.floor(this.random()*FLOORS.length))){
    if(!this.enabled||this.sim.active||!FLOORS[floor])return false;
    this.sim.route=MOUSE_ROUTES[floor];
    this.center=this.sim.route.center;this.sync(cat);
    this.sim.appear(floor);this.sim.cat.floor=-1;
    if(floor===cat.motion.floor&&this.canReact(cat)){
      cat.depart(()=>this.begin(cat),'mouse');
    }
    return true;
  }
  begin(cat){
    if(!this.sim.active||!this.sim.mouse.visible||this.sim.mouse.floor!==cat.motion.floor||!this.canReact(cat))return;
    this.sync(cat);
    const c=this.sim.cat,m=cat.motion;
    this.sim.startYaw=c.yaw;this.sim.turnDelta=angleDelta(c.yaw,this.direction*Math.PI/2);this.sim.turnAge=0;
    c.phase=this.sim.mouse.phase==='run'?'notice':'watch';c.age=0;c.distance=0;
    this.controlled=true;m.chase=c;m.queue=[];m.onArrive=null;m.destination=null;m.onDestination=null;
    delete m.pendingHeading;m.waitingForCrew=false;m.waitingForDroid=false;
    cat.mode='chase';cat.modeTime=0;cat.remaining=0;cat.restYaw=null;
  }
  appearOpening(cat){
    if(!this.enabled||this.sim.active||cat.motion.floor!==DECK.HABITATION||cat.mode!=='walk'||cat.motion.facing!==1||!this.canReact(cat))return false;
    this.sim.route=OPENING_MOUSE_ROUTE;this.center=this.sim.route.center;this.sync(cat);
    this.sim.appear(DECK.HABITATION,{overtake:true});this.sim.cat.floor=-1;
    this.overtaking=true;
    return true;
  }
  cancel(cat){
    // (a turn under way is finished by her own motion: the rendered heading never jumps)
    if(this.controlled){const m=cat.motion;m.chase=null;if(m.turn)m.heading=sampleCatTurn(m.turn).yaw;cat.mode='idle';cat.modeTime=0;cat.remaining=0;}
    if(cat.pendingMove?.kind==='mouse')cat.pendingMove=null;
    this.controlled=false;this.overtaking=false;this.sim.cat.floor=-1;this.sim.cat.speed=0;this.sim.cat.phase='idle';
  }
  update(dt,cat){
    if(!(dt>0))return false;
    if(!this.sim.active){
      this.wait-=dt;
      if(this.wait<=0)this.appear(cat);
      return this.controlled;
    }
    const wasControlled=this.controlled,previous=this.sim.cat.distance;
    // Chasing bypasses CatMotion.update, so reserve its running clearance too.
    // Only Lucy stands; the mouse runs on.
    let held=false;
    if(this.controlled&&cat.motion.visitor?.active){
      const p=cat.motion.visitor.trafficPosition,m=cat.motion,x=toWorld(m.x);
      if(Math.abs(p.y-(870-m.y)*.016)<1.4&&Math.abs(p.z-m.z)<.65&&(p.x-x)*this.direction>0&&Math.abs(p.x-x)<.7+Math.max(2,this.sim.cat.speed??0)*dt){
        // (a visitor who walks as planned waits for her in turn: after a moment she gives up the chase)
        this.visitorHeld=(this.visitorHeld??0)+dt;
        if(cat.motion.visitor.planned&&this.visitorHeld>3){this.cancel(cat);this.visitorHeld=0;cat.mode='idle';cat.modeTime=0;cat.remaining=2.5;}
        else held=true;
      }
    }
    if(!held)this.visitorHeld=0;
    this.sim.holdCat=held;
    this.sim.update(dt);
    if(this.overtaking&&this.mouse.x>=toWorld(cat.motion.x)+.65){
      this.overtaking=false;
      if(this.sim.mouse.visible&&this.sim.mouse.floor===cat.motion.floor&&this.canReact(cat)){
        // Lucy keeps walking until the mouse clears her nose, then reacts.
        Object.assign(this.sim.mouse,{spotted:true,phase:'run',phaseTime:0});this.begin(cat);
      }
    }
    if(this.controlled){
      const c=this.sim.cat,m=cat.motion;
      m.x=toCabin(this.center+c.x);m.heading=c.yaw;m.facing=this.direction;
      m.walkDistance+=(c.distance-previous)/.022;
      if(c.phase==='turn'){
        // (built toward the same target as the sim's own turn, so a half turn goes the same way round)
        m.turn=createCatTurn(this.sim.startYaw,this.direction*Math.PI/2,{duration:1.15});m.turn.age=this.sim.turnAge;
      }else m.turn=null;
    }
    if(!this.sim.active){
      this.cancel(cat);this.wait=75+this.random()*85;
      if(wasControlled){
        // Hold the final heading through the stop, then let ordinary needs pick
        // the next action. Do not immediately turn to a random resting heading.
        cat.mode='idle';cat.modeTime=0;cat.remaining=2.5;
      }
    }
    return wasControlled||this.controlled;
  }
}
