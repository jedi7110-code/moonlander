import {CONSOLE_SEAT} from './layout.js';
import {CONSOLE_PASSAGE} from './cabin-walkway.js';
import {angleDelta,headingEase,smooth} from './heading.js';

// Sitting down at the middle pilot's desk of LEVEL 1 and getting up again. Its chair turns on its foot: it swings round
// to the aisle while he turns his back to it, he backs up to it and sits down, and chair and man turn to the desk
// together. Getting up is the same way back; the chair goes back to its desk once he has left it.
// One clock runs through all of it, forwards to sit down and backwards to get up, so that he can change his mind anywhere.
export const CONSOLE_SEATING=Object.freeze({
  stand:.333,        // m from the chair's middle he stands with his back to it: his feet stay there while he sits down
  turn:1.65,back:1.45,sit:1.45,swing:2.20,reach:.70,   // s of each part, in this order
  late:.35,          // s the chair is still turning when he starts to back up to it
  reverse:.30,       // s in which the clock turns round
  chair:1.9,         // rad/s the empty chair turns at most
  leave:1.05,        // m he has to be away before it goes back to its desk
  patience:14,       // s he waits at most for the lane behind him to clear before he gets up all the same
});
const S=CONSOLE_SEATING,parts=['turn','back','sit','swing','reach'];
const starts=Object.fromEntries(parts.map((part,i)=>[part,parts.slice(0,i).reduce((sum,p)=>sum+S[p],0)]));
export const CONSOLE_SEATING_SECONDS=parts.reduce((sum,part)=>sum+S[part],0);
export const CONSOLE_BACKING=CONSOLE_PASSAGE.depth-CONSOLE_SEAT.z-S.stand;
const clamp=t=>Math.max(0,Math.min(1,t)),mix=(a,b,t)=>a+(b-a)*t;

// Backing up to the chair: four small steps, right, left, right, and the left foot set down beside it. u: 0..1 of the
// way back. fraction: of the way, for the hips; feet: how far each has come, how high it is off the floor (0..1).
const PLACES=[[1,1/3],[-1,2/3],[1,1],[-1,1]];
export function consoleBacking(u){
  const p=clamp(u)*PLACES.length,feet=[-1,1].map(side=>({side,along:0,lift:0}));
  PLACES.forEach(([side,to],i)=>{
    const foot=feet[(side+1)/2],t=clamp((p-i-.06)/.94);if(t<=0)return;
    const from=foot.along;foot.along=mix(from,to,headingEase(t));foot.lift=t<1?Math.sin(Math.PI*t)**2:0;
  });
  return {u:clamp(u),feet,fraction:.45*(feet[0].along+feet[1].along)/2+.55*headingEase(u)};
}

export class ConsoleVisit {
  // seated: he sits at the keys (each time he comes to); exited: he stands in the aisle again.
  // chair: the way the chair stands as he comes; clear: may he turn round and get up now? (somebody in the lane behind him)
  constructor({seated=()=>{},exited=()=>{},chair=CONSOLE_SEAT.yaw,clear=()=>true}={}){
    this.time=0;this.rate=0;this.direction=1;this.startYaw=null;this.chairFrom=chair;
    this.seated=seated;this.exited=exited;this.clear=clear;this.waited=0;this.done=false;this.arrived=false;
  }
  requestExit(){this.direction=-1;}
  get exiting(){return this.direction<0;}
  get atDesk(){return this.arrived&&!this.exiting;}
  // the lane behind the chair is free: he sits, turned to the desk, and does not mean to get up yet
  get aside(){return this.time>=starts.reach&&!(this.exiting&&this.rate<0);}
  update(dt){
    if(!(dt>0)||this.done)return;
    if(this.atDesk)return;
    if(this.exiting&&this.time>=starts.reach&&this.rate>=0&&this.waited<S.patience&&!this.clear()){this.waited+=dt;this.rate=0;return;}
    while(dt>1e-9&&!this.done&&!this.atDesk){
      const step=Math.min(dt,1/60);dt-=step;
      this.rate=Math.max(-1,Math.min(1,this.rate+this.direction*step/S.reverse));
      this.time+=this.rate*step;
      // (turning back before he has turned round he goes on from where he stood; later he ends with his back to the chair)
      const end=this.exiting&&this.turned?S.turn:0;
      if(this.time>S.turn)this.turned=true;
      if(this.time>=CONSOLE_SEATING_SECONDS){
        this.time=CONSOLE_SEATING_SECONDS;
        if(!this.exiting){this.arrived=true;this.rate=0;this.seated();}
        else this.rate=Math.min(0,this.rate);
      }
      if(this.exiting&&this.rate<0&&this.time<=end){this.time=end;this.done=true;this.exited();}
      if(this.time<0){this.time=0;if(this.rate<0)this.rate=0;}
    }
  }
  // Which part of it he is in, and how far through that (0..1).
  get part(){return parts.findLast(part=>this.time>=starts[part])??'turn';}
  through(part){return clamp((this.time-starts[part])/S[part]);}
  get pose(){
    const start=this.startYaw??Math.PI/2,turn=this.through('turn'),swing=headingEase(this.through('swing'));
    const chair=this.time<starts.swing?this.chairFrom+angleDelta(this.chairFrom,0)*headingEase(this.time/(S.turn+S.late)):CONSOLE_SEAT.yaw*swing;
    const steps=consoleBacking(this.through('back'));
    const sit=smooth(this.through('sit')),stand=CONSOLE_SEAT.z+S.stand;
    const depth=this.time<starts.sit?stand+CONSOLE_BACKING*(1-steps.fraction):mix(stand,CONSOLE_SEAT.z,sit);
    return {part:this.part,x:CONSOLE_SEAT.x,z:depth,yaw:this.time<starts.back?start+angleDelta(start,0)*headingEase(turn):CONSOLE_SEAT.yaw*swing,
      turn:this.time<starts.back?{from:start,to:start+angleDelta(start,0),progress:turn}:null,
      steps:this.time>=starts.back&&this.time<starts.sit?steps:null,
      sitting:this.through('sit'),sit,swing,swinging:this.through('swing'),reach:smooth(this.through('reach')),chair};
  }
}

// The chair itself, whoever sits in it or not: `yaw` is how its seat stands on its foot.
export class ConsoleChair {
  constructor(){this.yaw=CONSOLE_SEAT.yaw;this.speed=0;}
  // away: how far he is from it (m), Infinity from another deck
  update(dt,visit,away=Infinity){
    if(!(dt>0))return;
    if(visit&&!visit.done){this.yaw=visit.pose.chair;this.speed=0;return;}
    const left=angleDelta(this.yaw,CONSOLE_SEAT.yaw);
    if(Math.abs(left)<1e-4){this.yaw=CONSOLE_SEAT.yaw;this.speed=0;return;}
    if(away<S.leave&&!this.speed)return;
    // off gently, and gently to a stop
    this.speed=Math.min(S.chair,this.speed+3*dt,Math.sqrt(2*2.4*Math.abs(left))+.05);
    this.yaw=Math.abs(left)<=this.speed*dt?CONSOLE_SEAT.yaw:this.yaw+Math.sign(left)*this.speed*dt;
  }
}
