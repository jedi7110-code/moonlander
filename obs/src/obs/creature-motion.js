// How the changed Curtis moves. Every pose is a function of the clocks the
// fight already keeps, so pausing, retrying or a dropped frame cannot tear it.
//
// Timings from measured animals are marked; the rest is animation judgement.
// Walk: gorilla limb phase .525, duty .60 near 1.5 m/s (hippo regression).
// Blows: 69% raising, 31% falling, down in about .23 s (capuchin pounding).
// Blink: gorillas, 29 a minute, 335 ms (PMC3669291); shutting is faster.
import {Group,Quaternion,Euler,MathUtils} from 'three';
import {v} from './creature-model.js';
import {CREATURE,GUARD,WAKING,ease} from './curtis-incident.js';
import {FIST_LANE,TUCKED_LANE} from './incident-gait.js';

const {lerp,clamp}=MathUtils,TAU=Math.PI*2;
export const SCALE=1.12;
// The sculpt's hind feet stand this far behind its origin; the game measures from them.
const BEHIND=.46;
const FIST=[.85,1.70,.95],GRIP=[1.35,.95,.65],SPLAY=[-.12,.18,.14];
export const CLAW=[-.10,.85,.70];
const LIMB=/shoulder|elbow|wrist|hip|knee|ankle|ball|_f\d|_t[abc]/;
export const turnTo=(x,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'));
const hash=n=>{const s=Math.sin(n*12.9898)*43758.5453;return s-Math.floor(s);};

// Smooth curve through rows of [time, ...values]; it rests at both ends.
export function track(rows,t){
  if(t<=rows[0][0])return rows[0].slice(1);
  if(t>=rows.at(-1)[0])return rows.at(-1).slice(1);
  let i=0;while(t>rows[i+1][0])i++;
  const a=rows[i],b=rows[i+1],h=b[0]-a[0],u=(t-a[0])/h;
  const slope=(k,c)=>k<=0||k>=rows.length-1?0:(rows[k+1][c]-rows[k-1][c])/(rows[k+1][0]-rows[k-1][0]);
  const f0=(1+2*u)*(1-u)*(1-u),f1=u*(1-u)*(1-u)*h,g0=u*u*(3-2*u),g1=u*u*(u-1)*h;
  return a.slice(1).map((x,k)=>f0*x+f1*slope(i,k+1)+g0*b[k+1]+g1*slope(i+1,k+1));
}

// ------------------------------------------------------------------ blows
// Right wrist from its shoulder, then hand pitch yaw roll. Contact with Milo at .57 s.
const SWIPE_HAND=[
  [0,-.10,-1.12,.34,0,0,0],[.18,-.62,-.42,.10,-.7,-.3,.5],[.33,-.76,.32,-.14,-1.6,-.5,.6],
  [.45,-.52,.42,.56,-1.15,-.1,.2],[.57,.06,-.02,1.14,-.45,.35,-.45],[.66,.52,-.56,.94,.05,.8,-.8],
  [.77,.34,-.96,.60,.2,.5,-.4],[.88,-.05,-1.10,.42,0,0,0]
];
// Hips lead, the ribs follow 40 ms later: pelvis pitch yaw, back pitch yaw roll, root y z.
const SWIPE_BODY=[
  [0,0,0,0,0,0,0,0],[.18,-.06,-.08,-.05,-.16,-.06,0,-.04],[.33,-.16,-.16,-.10,-.38,-.14,.05,-.08],
  [.45,-.06,.12,.02,-.10,-.04,.03,.06],[.57,.05,.18,.10,.34,.12,-.03,.13],[.67,.07,.10,.10,.38,.12,-.05,.09],[.88,0,0,0,0,0,0,0]
];
// Both fists over the head (not behind it: there his own hump is), then down through the robot. Contact at .54 s.
const SMASH_HAND=[
  [0,.10,-1.12,.34,0],[.16,.12,-.40,.84,-1.0],[.30,.01,.04,.38,-2.6],[.36,-.01,.04,.42,-2.7],[.46,-.24,.32,.84,-1.3],
  [.54,-.22,-.16,1.14,-.45],[.60,-.20,-.50,1.02,-.15],[.72,-.10,-.90,.78,.1],[.84,0,-1.02,.60,.1],[1.03,.10,-1.10,.36,0]
];
const SMASH_BODY=[
  [0,0,0,0,0],[.16,-.12,-.06,.01,-.03],[.30,-.33,-.13,.01,-.10],[.36,-.35,-.14,.01,-.11],[.54,0,.12,0,.06],[.66,.18,.22,-.12,.10],[.82,.14,.16,-.10,.07],[1.03,0,0,0,0]
];
// One fist on the lounge table, from the sculpt's origin; the top gives way
// at .54 s and the fist follows it down. Pelvis pitch yaw, back pitch yaw roll, root y.
const TABLE_HAND=[
  [0,.62,.45,.66,0],[.17,.95,1.40,.62,-.8],[.32,.92,2.02,.42,-1.7],[.38,.92,2.03,.42,-1.75],[.47,.90,1.68,.92,-.9],
  [.54,.88,.97,1.12,-.1],[.62,.88,.62,1.14,0],[.78,.84,.46,1.08,.05],[1.03,.66,.45,.70,0]
];
const TABLE_BODY=[
  [0,0,0,0,0,0,0],[.20,-.08,.06,-.05,.14,-.08,.02],[.34,-.16,.10,-.08,.26,-.14,.04],[.54,.05,-.10,.10,-.16,.12,-.05],[.66,.08,-.12,.14,-.20,.15,-.09],[1.03,0,0,0,0,0,0]
];
// Curtis comes to himself inside it, and it locks: up off his hands, both of them drawn in before his chest, the wrists bent
// down and the fingers set, his face to the ceiling. Wrist from its shoulder (x: towards the middle), hand pitch, yaw, roll,
// the fingers' three joints. The two sides are never alike, nor quite in time: as in a dystonia, or a catatonic posture.
const LOCKED={
  RF:{at:[.36,-.40,.44],turn:[.22,.62,-.30],fingers:[-.22,1.15,1.05],fan:.34,from:0,took:.46},
  LF:{at:[.25,-.35,.51],turn:[.10,-.80,.42],fingers:[.30,1.35,.35],fan:.42,from:.10,took:.50}
};
// A jerk goes through him: up within 45 ms, gone in about 200. When they come, and how hard, follows no beat.
const JERKS=Array.from({length:60},(_,k)=>({at:.40+k*.215+.17*hash(k+3.7),hard:.35+.65*hash(k*1.7+11)**1.5,way:[0,1,2,3,4].map(i=>2*hash(k*3.1+i*7.3)-1)}));
function jerks(age,until){
  const out=[0,0,0,0,0,0];
  for(const {at,hard,way}of JERKS){
    const a=age-at;if(a<=0||at>until)continue;
    const s=hard*ease(0,.045,a)*Math.exp(-Math.max(0,a-.045)/.085);out[0]+=s;way.forEach((x,i)=>{out[i+1]+=x*s;});
  }
  return out;
}
// The clock of the convulsions: while he has Milo before his eyes they come at not half their pace (the user, 2026-12-31).
const PACE=.45,past=(a,b,t)=>{const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return (b-a)*(u**3-u**4/2)+Math.max(0,t-b);};
const fitful=age=>age-(1-PACE)*(past(WAKING.sees,WAKING.sees+.5,age)-past(WAKING.answers,WAKING.answers+.3,age));
// Struck on the skull: head pitch yaw roll, back pitch roll, root z.
const STUN=[
  [0,0,0,0,0,0,0],[.055,.50,.10,.20,.10,.05,.01],[.15,.18,-.10,.36,-.10,.13,-.06],[.30,-.24,-.18,.22,-.20,.10,-.10],
  [.47,.10,.16,-.12,-.08,.02,-.05],[.60,.02,-.15,.10,-.03,0,-.02],[.74,.03,.07,-.04,0,0,0],[.92,0,0,0,0,0,0]
];
// Knees, then elbows, chest and the head last. Root y z, pelvis pitch roll,
// back pitch yaw roll, neck pitch, head pitch, turn and roll towards the camera.
const FALL=[
  [0,0,0,0,0,0,0,0,0,0,0,0],[.10,-.05,.02,-.05,.03,-.04,0,.02,.06,.10,.05,0],[.28,-.28,.06,.02,.07,.04,.03,.04,-.05,-.02,.10,.04],
  [.46,-.52,.12,.24,.10,.06,.05,.06,-.05,-.12,.24,.05],[.60,-.71,.18,.38,.12,.05,.06,.07,.10,-.20,.55,.06],[.67,-.67,.19,.36,.11,.04,.06,.06,.20,-.20,.75,.05],
  [.80,-.71,.20,.40,.12,.05,.06,.07,.52,-.26,1.10,.10],[.88,-.71,.20,.40,.12,.05,.06,.07,.44,-.28,1.14,.08],[1.0,-.71,.20,.40,.12,.05,.06,.07,.52,-.26,1.18,.12],[1.32,-.71,.20,.40,.12,.05,.06,.07,.52,-.26,1.18,.12]
];

// Where his hands and feet come to rest as he lies: wrist (his face turned to his right, to his left), how the hand is
// turned, which way the elbow or the knee goes. Sought by measuring how deep one part of him lies in another.
export const LYING={
  RF:{at:[[-.70,.130,.60],[-.63,.135,.74]],yaw:-.07,open:SPLAY,pole:[.75,.84,-2.8]},
  LF:{at:[[.62,.085,.88],[.62,.085,.88]],yaw:-.06,open:[.25,.45,.35],pole:[.05,.10,-2.4]},
  RH:{at:[.45,-.81],pole:[.49,.46]},LH:{at:[.44,-.77],pole:[1.56,.25]}
};

// And in a passage hardly broader than his trunk (incident-path.js): elbows and knees drawn in before and behind it.
export const LYING_NARROW={
  RF:{at:[[-.61,.130,.97],[-.61,.130,.97]],yaw:.10,open:SPLAY,pole:[.90,1.10,-1.7]},
  LF:{at:[[.42,.098,1.07],[.42,.098,1.07]],yaw:-.25,open:[.25,.45,.35],pole:[-.60,1.50,-1.4]},
  RH:{at:[.33,-.96],pole:[-.07,.30]},LH:{at:[.21,-1.05],pole:[.08,-.15]}
};
const drawnIn=(limb,narrow)=>{
  const a=LYING[limb],b=LYING_NARROW[limb],mix=(x,y)=>Array.isArray(x)?x.map((v,i)=>mix(v,y[i])):lerp(x,y,narrow);
  return Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k])]));
};

// What a wrist and a sole do through one step: planted until .60, then in the air.
const fistRoll=({step,moving=0})=>{
  const s=clamp((step-.60)/.40,0,1),air=Math.sin(Math.PI*s);
  return [moving*(s>0?lerp(.36,0,ease(.15,.95,s))+.50*air:.36*ease(.42,.60,step)),
    1-.45*moving*Math.sin(Math.PI*ease(.05,1,s)),.12*moving*air,1-clamp(moving*air*3,0,1)];
};
const soleRoll=({step,moving=0})=>{
  const s=clamp((step-.60)/.40,0,1),k=clamp(step/.60,0,1);
  return [moving*(s>0?lerp(.80,-.12,ease(.10,.85,s)):.80*ease(.68,1,k)-.12*(1-ease(0,.14,k))),
    moving*(s>0?-.80*(1-ease(0,.25,s))+.40*Math.sin(Math.PI*ease(.2,.9,s))-.10*s:-.80*ease(.72,1,k)-.10*(1-ease(0,.10,k))),
    1-clamp(moving*Math.sin(Math.PI*s)*3,0,1)];
};
// Between the deck and a flight a limb is partly in both rhythms.
const roll=(limb,shape)=>(limb.onto??[]).reduce((now,next)=>shape(next).map((x,i)=>lerp(now[i],x,next.blend)),shape(limb));

const neutral=()=>({
  root:v(),pelvis:[0,0,0],back:[0,0,0],clavicle:{R:[0,0],L:[0,0]},neck:[0,0,0],head:[0,0,0],
  jaw:0,open:0,cheek:0,sneer:0,brow:0,throat:0,lids:.0,shut:0,hands:{},feet:{}
});
const add=(a,...d)=>d.forEach((x,i)=>{a[i]+=x;});

export class CreatureActor{
  constructor(creature){
    this.creature=creature;this.group=new Group();this.group.name='Curtis / changed';this.group.add(creature.group);
    creature.group.scale.setScalar(SCALE);creature.group.position.z=BEHIND*SCALE;
    this.shield=this.talking=0;this.last=0;
  }
  // Carrier metres (from the hind feet) to the sculpt's own space.
  local(x,y,z){return v(x/SCALE,y/SCALE,z/SCALE-BEHIND);}
  toLocal(world){return this.creature.group.worldToLocal(world.clone());}

  /* gait: footprints and weight from incident-gait. acts: ages in seconds of
     whatever he is doing. look: a point in the sculpt's space. */
  pose(t,{gait=null,acts={},look=v(0,1.4,5),menace=0,adjust}={}){
    const p=neutral(),dt=clamp(t-this.last,0,.1),cut=t<this.last||t-this.last>.5;
    if(cut){this.shield=this.talking=0;this.from=null;this.shown=null;}
    // A blow stopped halfway: carry on from where the limbs really are.
    const broke=['swipe','smash','table'].some(k=>{const was=this.doing?.[k];return was!=null&&acts[k]==null&&(was.age??was)<(k==='swipe'?.80:.95);});
    if(broke&&this.shown)this.from={at:t,...this.shown};
    this.doing=acts;
    this.mix=this.from?ease(0,.36,t-this.from.at):1;if(this.mix===1)this.from=null;
    this.last=t;
    // Up in about .4 s, down more warily.
    this.shield+=((acts.spray?1:0)-this.shield)*(1-Math.exp(-dt*(acts.spray?8:4.5)));
    this.breathe(p,t,menace,gait);
    this.stand(p);
    if(gait)this.walk(p,gait);
    if(acts.swipe!=null)this.swipe(p,acts.swipe);
    if(acts.smash!=null)this.smash(p,acts.smash,gait);
    if(acts.table)this.table(p,acts.table);
    // (into it and out of it over a moment, also where he is cut short)
    this.talking+=((acts.talk?1:0)-this.talking)*(1-Math.exp(-dt*9));if(acts.talk)this.words=acts.talk;
    if(this.talking>.002&&acts.fall==null)this.talk(p,this.talking,this.words,t);
    if(acts.wake)this.wake(p,acts.wake);
    if(acts.stun!=null)this.stun(p,acts.stun);
    if(this.shield>.002)this.cover(p,this.shield,t);
    if(acts.feed)this.feed(p,acts.feed);
    if(acts.fall!=null)this.fall(p,acts.fall,acts.toward,acts.aside,acts.narrow,acts.lift);
    this.solve(p,t,look,acts,adjust);
    return p;
  }

  breathe(p,t,menace,gait){
    const run=gait?.weight??0,rate=1/(3.4-1.5*Math.max(menace,run)),b=Math.sin(t*TAU*rate),B=.5+.5*b,still=1-run;
    const drift=Math.sin(t*.47)+.6*Math.sin(t*.83+1.3);
    p.root.set(still*.022*drift,.005*b-.012,still*.010*drift);
    add(p.pelvis,-.03*menace*still,0,-still*.018*drift);
    add(p.back,-.040*b-.05*menace*still,0,still*.02*drift);
    for(const s of ['R','L']){const q=s==='R'?-1:1;p.clavicle[s][1]+=q*(.035*B+.05*menace);}
    p.neck[0]-=.03*b+.06*menace;
    p.open=.30+.16*B*Math.max(menace,run)+.20*menace;
    p.sneer=.35+.45*menace;p.brow=.45+.45*menace;p.throat=.04*B;
    // Lids ride low while he stares; the stare holds off the next blink.
    p.lids=.10+.20*menace;
    // 29 blinks a minute in a gorilla; nearly none while he glares at close range.
    const every=lerp(2.07,4.6,menace),n=Math.floor(t/every),age=t-(n+.15+.7*hash(n))*every;
    p.shut=Math.max(p.shut,ease(0,.11,age)-ease(.15,.335,age));
  }

  stand(p){
    for(const [limb,x,z] of [['RF',-.64,.68],['LF',.53,.50]])p.hands[limb]={at:v(x,0,z),pitch:0,yaw:0,curl:1,fan:.05,thumb:.8,free:[],down:1,pole:v()};
    for(const [limb,x,z] of [['RH',-.46,-.42],['LH',.46,-.50]])p.feet[limb]={at:v(x,0,z),pitch:0,yaw:0,curl:0,down:1,pole:v()};
  }

  walk(p,g){
    const w=g.weight??0,c=(g.cycle??0)+.325,wave=(k,o)=>Math.sin(TAU*(c*k+o)),climb=g.rise??0;
    const tuck=g.armTuck??0,slope=Math.atan(climb*CREATURE.height/1.12);
    p.root.x+=g.sway*1.5;
    p.root.y+=(g.bob+.018)*CREATURE.height*.62/SCALE+w*.012*wave(2,.10)+climb*.10;
    // The heavy right arm drags the body down over it and hauls it back up.
    add(p.pelvis,.42*g.hip-.90*slope+w*.030*wave(2,.30),w*.085*wave(1,.27),.45*g.lean+w*.035*wave(1,.10));
    add(p.back,.72*g.forward+.10*g.hip+.030*w*wave(2,.62),-w*.15*wave(1,.17),.75*g.lean-w*.03*wave(1,.04));
    p.clavicle.R[0]-=.10*w*wave(1,.225);p.clavicle.L[0]+=.10*w*wave(1,.725);
    p.neck[0]+=.45*(g.headPitch+.08);p.head[0]+=.45*(g.headPitch+.08);
    p.neck[1]+=.5*(g.headYaw??0);p.head[1]+=.4*(g.headYaw??0);
    p.open+=.10*w;
    for(const [i,limb] of ['RF','LF'].entries()){
      const h=g.hands[i],hand=p.hands[limb],side=i?1:-1,base=i?.68:.72;
      const wide=h.x!=null?h.x*CREATURE.width:side*lerp(FIST_LANE[i],TUCKED_LANE,tuck);
      hand.at=this.local(wide,h.lift*CREATURE.height,(base+h.z)*CREATURE.depth);
      // Roll off the knuckles, let the wrist hang through the swing, then square up.
      const [pitch,curl,yaw,down]=roll(h,fistRoll);
      hand.pitch=pitch;hand.curl=curl;hand.yaw=-side*yaw;hand.down=down;
      hand.pole.x=-side*.75*tuck;hand.pole.z=.35*tuck;
      if(h.rail){
        // Palm over the tube, fingers hooked round the outside of it.
        const q=turnTo(-1.10-(h.slope??0),side*.95,0);
        hand.grip={weight:h.rail,point:hand.at.clone(),q,on:v(0,-.150,.030)};
        hand.pole.x+=side*.35*h.rail;hand.pole.y+=.25*h.rail;
      }
    }
    for(const [i,limb] of ['RH','LH'].entries()){
      const f=g.feet[i],foot=p.feet[limb],side=i?1:-1,brace=f.brace??0;
      const x=side*(.46-.13*(g.tuck??0)+.03*brace);
      foot.at=this.local(x*SCALE,f.lift*CREATURE.height,f.z*CREATURE.depth+(i?0:.05));
      [foot.pitch,foot.curl,foot.down]=roll(f,soleRoll);
      foot.pole.x=side*(.10*brace-.35*(g.tuck??0));
    }
  }

  // Each action takes the hand over from whatever the last one left.
  free(hand,weight,at,q,fingers,fan=.10,hung=false){
    hand.free.push({weight,at,q,fingers,fan,hung});hand.down*=1-weight;
  }

  swipe(p,age){
    const [x,y,z,pitch,yaw,roll]=track(SWIPE_HAND,age),b=track(SWIPE_BODY,age),w=ease(0,.13,age)*(1-ease(.72,.88,age));
    this.free(p.hands.RF,w,v(x,y,z),turnTo(pitch,yaw,roll),CLAW,.22,true);
    p.hands.RF.pole.x-=.35*w;
    add(p.pelvis,b[0],b[1],0);add(p.back,b[2],b[3],b[4]);p.root.y+=b[5];p.root.z+=b[6];
    p.clavicle.R[0]+=.35*(ease(.38,.56,age)-ease(.66,.86,age))-.20*(ease(.08,.3,age)-ease(.36,.48,age));
    const roar=ease(.10,.36,age)*(1-ease(.62,.88,age));
    p.open=lerp(p.open,1.0,roar);p.sneer=lerp(p.sneer,1,roar);p.brow=lerp(p.brow,1,roar);p.cheek+=.6*roar;p.shut*=1-roar;
    p.head[0]-=.16*roar;
  }

  smash(p,age,gait){
    const w=ease(0,.15,age)*(1-ease(.84,GUARD.recovery,age)),[x,y,z,pitch]=track(SMASH_HAND,age),b=track(SMASH_BODY,age);
    const stairs=gait?.rise!=null;
    for(const limb of ['RF','LF']){
      if(limb==='LF'&&stairs)continue;             // one hand keeps hold of the steps
      const s=limb==='RF'?-1:1;
      this.free(p.hands[limb],w,v(s*x,y,z),turnTo(pitch,s*-.18*w,0),FIST,0,true);
      p.hands[limb].pole.x+=s*.45*w;
    }
    const k=stairs?.45:1;
    add(p.pelvis,k*b[0],0,0);add(p.back,k*b[1],0,0);p.root.y+=k*b[2];p.root.z+=k*b[3];
    const roar=ease(.06,.30,age)*(1-ease(.60,.95,age));
    p.open=lerp(p.open,.95,roar);p.sneer=lerp(p.sneer,1,roar);p.cheek+=.5*roar;p.brow=lerp(p.brow,1,roar);
    p.neck[0]+=.35*(ease(.40,.56,age)-ease(.80,1,age));
  }

  // The arm closest to the tabletop takes the blow on either approach.
  table(p,{age,side}){
    const near=side>0?'RF':'LF',q=side>0?-1:1,w=ease(0,.16,age)*(1-ease(.80,GUARD.recovery,age));
    const [x,y,z,pitch]=track(TABLE_HAND,age),b=track(TABLE_BODY,age);
    this.free(p.hands[near],w,v(q*x,y,z),turnTo(pitch,-q*.15*w,0),FIST,0);p.hands[near].pole.x+=q*.5*w;
    add(p.pelvis,b[0],q*b[1],0);add(p.back,b[2],q*b[3],q*b[4]);p.root.y+=b[5];
    const roar=ease(.05,.30,age)*(1-ease(.6,.95,age));
    p.open=lerp(p.open,.9,roar);p.sneer=lerp(p.sneer,1,roar);p.cheek+=.4*roar;
  }

  // waking: all of it by the one clock (WAKING): the hands lock, his face goes up; he sees Milo and speaks to him; then it has
  // him again. say: how far his mouth opens for a word, 0 to 1.
  // out: on which of his sides the bundle of cables hangs that he gets up under (1: his left); under: how high (m).
  wake(p,{age,say=0,out=0,under=2.42}){
    const {locks,lifts,lets,fits,sees,lost,slam,over}=WAKING,held=ease(locks,locks+.42,age)*(1-ease(lost+.12,slam,age));
    // One long stretch of the neck, from where he stands to the ceiling; then a little down again, and in convulsions.
    const clear=ease(lets,fits-.12,age),up=ease(locks+.15,lifts+1.05,age)*(1-ease(sees,sees+.72,age)),face=up*(1-.10*clear),seen=ease(sees+.12,sees+.80,age)*(1-ease(lost,lost+.14,age));
    const wild=ease(lost,lost+.10,age)*(1-ease(over-.45,over,age)),calm=1-.52*seen,[jolt,a,b,d,e,f]=jerks(fitful(age)-fits+.36,fitful(lost-.12)-fits+.36).map(x=>x*calm);
    // Under it all a tremor, ten in a second, that swells and ebbs; hardly any as long as he heaves.
    const swell=held*(.55+.45*Math.sin(age*2.9+.6))*(1-.35*seen)*(.30+.70*ease(fits-.2,fits+.2,age)),beat=fitful(age)*TAU,shiver=k=>swell*(Math.sin(beat*(9.6+.5*k)+k*1.9)+.55*Math.sin(beat*(12.7-.4*k)+k*4.1));
    // His head comes to the cables, goes slower, and then takes them up with it, a hand's breadth, with all their weight. (T: how
    // high he reaches with his face up and his legs as they are. All of it in the sculpt's own measure.)
    const T=2.21,to=y=>(y-T)/SCALE,rise=lerp(to(under-.015)*ease(locks+.25,lifts+.10,age)+.135/SCALE*ease(lifts-.05,lets-.15,age),to(under-.09),clear)*(1-ease(sees,sees+.80,age));
    const g=out||1,off=out*held*up,rear=ease(lost-.02,lost+.17,age)*(1-ease(lost+.30,slam,age));
    const land=ease(slam-.05,slam+.03,age)*(1-ease(slam+.06,slam+.42,age)),thrash=wild*Math.exp(-Math.max(0,age-lost)*2.6)*Math.sin((age-lost)*23);
    // Off his hands and back over his hind legs, so that he does not go over, and out over the edge of the aisle: there his head
    // comes up under the cables slung along the ceiling (incident-cables.js). Every jerk pulls him together.
    add(p.pelvis,-.24*held+.05*jolt+.006*shiver(0)+.06*land,.05*a,.05*b-.08*off);
    add(p.back,-.03*held+.13*jolt+.010*shiver(1)+.05*seen*held+.16*land,.10*b+.05*held+.16*thrash,.07*a+.06*held-.08*off);
    p.root.y+=-.46*held+rise+.15*rear-.035*jolt+.003*shiver(2)-.07*land;p.root.z+=-.38*held+.06*land;
    // His face goes up, and a little aside, as if to get out from under it; then it comes down to Milo, still aslant.
    add(p.neck,-.60*face+.16*jolt+.016*shiver(3)+.02*seen+.20*land-.12*wild,g*.30*up+.13*d+.30*thrash,.10*e+.10*seen);
    add(p.head,-.52*face+.12*f+.020*shiver(4)-.20*seen-.10*wild,g*.12*up+.13*e+.26*thrash,.12*d+.13*seen+.12*thrash);
    for(const [s,q]of [['R',-1],['L',1]]){p.clavicle[s][1]+=q*(.20*held+.07*jolt);p.clavicle[s][0]-=q*.16*held;}
    for(const [k,limb]of ['RF','LF'].entries()){
      const {at:[x,y,z],turn:[tx,ty,tz],fingers,fan,from,took}=LOCKED[limb],s=k?-1:1,w=ease(locks+from,locks+from+took,age)*(1-ease(lost+.14+.05*k,slam+.05*k,age)),j=k?b:a;
      this.free(p.hands[limb],w,v(s*x+.035*j+.007*shiver(5+k),y+.05*jolt*(k?.7:1)+.008*shiver(7+k),z-.05*jolt+.006*shiver(9+k)),
        turnTo(tx+.16*j+.030*shiver(6+k),ty+.10*d,tz+.14*e),fingers.map((x,i)=>x+.10*jolt+.035*shiver(8+k+i)),fan,true);
      p.hands[limb].pole.x-=s*(s===out?.55:.20)*w;p.hands[limb].pole.y-=.35*w;
    }
    // A cry that hardly comes out: the mouth open and set, the lids pressed together, the eyes rolled up. Then the brows go
    // up and there is somebody behind the eyes. Then teeth.
    const mouth=lerp(.30+.05*shiver(1),.85,say);
    p.open=lerp(lerp(lerp(p.open,.92-.55*Math.min(1,jolt)+.05*shiver(1),up),mouth,seen),1.12,wild);
    p.sneer=lerp(lerp(lerp(p.sneer,.55,up),-.15,seen),1,wild);p.brow=lerp(lerp(lerp(p.brow,1.25,up),-1.05,seen),1.35,wild);
    p.cheek+=.55*up+.6*wild;p.throat+=.10*jolt*up+.05*say*seen;
    p.lids=lerp(lerp(p.lids,.42+.30*Math.min(1,jolt)+.05*shiver(2),up),.13+.20*Math.min(1,jolt),seen)*(1-.7*wild);p.shut*=1-Math.max(up,wild,.6*seen);
    p.steady=Math.max(p.steady??0,up);p.rolled=up;
  }

  // A few words, on his way after Milo: the head to one side, the brows up, small jerks through the neck. gone: it is a roar already.
  talk(p,w,{say,gone=0},t){
    const n=Math.floor(t/.31),a=t-(n+.5*hash(n+5))*.31,twitch=a>0?ease(0,.045,a)*Math.exp(-Math.max(0,a-.045)/.07)*(2*hash(n*1.9)-1):0;
    const his=w*(1-gone),beast=w*gone;
    add(p.neck,-.10*his-.16*beast,(.12*his+.22*beast)*twitch,.14*his);add(p.head,-.10*his-.10*beast,(.16*his+.26*beast)*twitch,.20*his+.10*his*twitch);
    for(const [s,q]of [['R',-1],['L',1]])p.clavicle[s][1]+=q*.10*w;
    p.brow=lerp(lerp(p.brow,-1.05,his),1.3,beast);p.sneer=lerp(lerp(p.sneer,-.10,his),1,beast);p.cheek+=.55*beast;
    p.lids=lerp(p.lids,.12,his);p.shut*=1-w;p.open=lerp(lerp(p.open,.20+.62*say,his),.80+.30*say,beast);
  }

  stun(p,age){
    const [hp,hy,hr,bp,br,z]=track(STUN,age);
    add(p.neck,hp*.45,hy*.45,hr*.4);add(p.head,hp*.55,hy*.55,hr*.6);add(p.back,bp,0,br);add(p.pelvis,.4*bp,0,.3*br);p.root.z+=z;
    // Lids first, then the jaw, before the neck has even finished moving.
    p.shut=Math.max(p.shut,ease(0,.05,age)-.75*ease(.30,.52,age)-.25*ease(.6,.8,age));
    const clack=ease(0,.04,age)-ease(.10,.24,age),groan=ease(.12,.30,age)-ease(.55,.9,age);
    p.open=lerp(lerp(p.open,0,clack),.75,groan);p.brow=lerp(p.brow,1,clack);
  }

  cover(p,w,t){
    // Eyes shut at once, the head turns off the jet, and an arm comes up last.
    const late=ease(.35,1,w),shake=Math.sin(t*14)*.05*w;
    add(p.neck,-.10*w,-.34*w+shake,.10*w);add(p.head,.16*w,-.30*w+shake,.12*w);
    add(p.back,-.14*w,-.10*w,-.05*w);p.root.z-=.09*w;p.root.y-=.03*w;
    // Forearm across the face, palm to the jet, fingers over the brow.
    const across=new Quaternion().setFromAxisAngle(v(0,0,1),.75).multiply(turnTo(-2.05,-.30,0));
    this.free(p.hands.LF,late,v(.06+.025*Math.sin(t*9),1.50+.03*Math.sin(t*11),1.13),across,SPLAY,.20);
    p.hands.LF.pole.y-=.7*late;p.hands.LF.pole.x+=.9*late;p.hands.LF.pole.z+=.5*late;
    p.shut=Math.max(p.shut,ease(0,.22,w));p.open=lerp(p.open,.62,w);p.brow=lerp(p.brow,1,w);p.sneer=lerp(p.sneer,.9,w);
  }

  // He goes down within his own width, since the aisle is little wider, and
  // rolls `aside` metres to his left where the open edge is closer than that.
  fall(p,age,toward=-1,aside=0,narrow=0,lift={}){
    const [y,z,pp,pr,bp,by,br,np,hp,turn,roll]=track(FALL,age),limp=ease(.30,1.0,age),over=aside/SCALE*ease(.10,.78,age);
    p.root.y=lerp(p.root.y,0,limp)+y;p.root.z=lerp(p.root.z,0,limp)+z;p.root.x=lerp(p.root.x,0,limp)+over;
    for(const part of [p.pelvis,p.back,p.neck,p.head])part.forEach((x,i)=>{part[i]=x*(1-limp);});
    add(p.pelvis,pp,0,pr);add(p.back,bp,by,br);// (where there is no room beside him his face goes straight down)
    const aim=turn*(1-.75*narrow),lie=Object.fromEntries(Object.keys(LYING).map(limb=>[limb,narrow?drawnIn(limb,narrow):LYING[limb]]));
    add(p.neck,np,.40*aim*toward,0);add(p.head,hp,.60*aim*toward,-roll*toward);
    // The elbows fold .15 to .25 s after the knees. Both arms give way where they stood: the elbows along his ribs, the
    // hands beside his face, nothing flung out ahead (the user, 2026-12-30), and no part of him in another (LYING).
    const give=ease(.14,.62,age),out=ease(.34,.86,age),lay=(limb,w,from,{at,yaw,open})=>{
      // (the fingers open while the wrist comes down: it is held a hand's breadth higher until they lie flat)
      const flat=ease(.30,.66,age),hop=.13*Math.sin(Math.PI*clamp(w,0,1))+.075*ease(.38,.50,age)*(1-ease(.58,.74,age)),[x,y,z]=from.map((a,i)=>lerp(a,at[toward>0?1:0][i],i===1?give:out));
      this.free(p.hands[limb],w,v(x+over,y+hop+(lift[limb]??0)/SCALE*give,z),turnTo(-1.0*flat,yaw*out,0),FIST.map((a,i)=>lerp(a,open[i],ease(.42,.74,age))),.12);
    };
    lay('RF',give,[-.68,.36,.62],lie.RF);
    lay('LF',ease(.18,.66,age),[.56,.34,.45],lie.LF);
    for(const limb of ['RF','LF'])lie[limb].pole.forEach((k,i)=>{p.hands[limb].pole[['x','y','z'][i]]+=k*give;});
    for(const [limb,s] of [['RH',-1],['LH',1]]){
      const f=p.feet[limb],u=ease(.04,.70,age),{at:[x,z],pole:[px,py]}=lie[limb];
      f.at.lerp(v(s*x+over,0,z),ease(.10,.78,age));f.at.y=(lift[limb]??0)/SCALE*ease(.30,.70,age);
      f.pitch=lerp(f.pitch,.95,u);f.curl=lerp(f.curl,-.45,u);f.yaw=s*.35*u;f.pole.x=s*px*u;f.pole.y=py*u;f.down=1;
    }
    p.open=lerp(p.open,.42,ease(.2,.9,age));p.sneer*=1-limp;p.brow*=1-limp;p.cheek*=1-limp;
    p.shut=lerp(p.shut,.45,ease(.5,1.1,age));p.lids*=1-limp;p.limp=limp;
  }

  feed(p,{stoop,high,bite,open,lift,swallowed,angle}){
    // Down to the deck, then up on the hind legs with the weight overhead.
    add(p.pelvis,.10*stoop-.50*high,0,0);add(p.back,.16*stoop-.16*high+.05*bite,0,0);
    p.root.y+=-.10*stoop-.04*high-.03*bite;p.root.z+=.04*stoop-.06*high;
    p.neck[0]+=.10*stoop;p.head[0]+=.05*stoop;
    p.open=lerp(p.open,1.0+1.0*open-.38*bite,Math.max(open,.6*lift));
    p.gape=open;p.cheek+=1.1*open;p.sneer=lerp(p.sneer,.9,open);p.brow=lerp(p.brow,.7,open);
    const gulp=open*(.20+.55*Math.sin(Math.PI*clamp(swallowed/2.1,0,1))+.28*bite);
    p.throat+=gulp;p.steady=Math.max(high,open);
    // The mouth lines up with the body it is taking in.
    p.aim={angle:Math.min(angle,1.0),weight:Math.max(open,ease(.55,1,lift)*(high>0?1:0))*ease(0,.35,high)};
  }

  solve(p,t,look,acts,adjust){
    const c=this.creature,R=c.rest,limp=p.limp??0;c.limp=acts.fall!=null;const from=this.from,k=this.mix;
    if(from){
      p.root.lerpVectors(from.root,p.root,k);
      for(const part of ['pelvis','back','neck','head'])p[part]=p[part].map((x,i)=>lerp(from[part][i],x,k));
      for(const part of ['open','sneer','cheek'])p[part]=lerp(from[part],p[part],k);
    }
    // Bend the trunk until every hand and foot that carries weight can reach.
    let sink=0,stoop=0;
    for(let n=0;n<5;n++){
      c.P.pelvis.copy(R.pelvis).add(p.root);c.P.pelvis.y-=sink;
      c.D.pelvis.copy(turnTo(p.pelvis[0]+stoop,p.pelvis[1],p.pelvis[2]));
      const [bp,by,br]=p.back;
      c.turn('spine1',.25*bp,.25*by,.25*br);c.turn('spine2',.35*bp,.35*by,.35*br);c.turn('chest',.40*bp,.40*by,.40*br);
      for(const s of ['R','L'])c.turn(s+'_clavicle',0,...p.clavicle[s]);
      if(n===4)break;
      let legs=0,arms=0;
      for(const [limb,f] of Object.entries(p.feet)){
        this.footGoal(limb,f);c.place(limb[0]+'_hip');
        legs=Math.max(legs,f.down*(f.goal.distanceTo(c.P[limb[0]+'_hip'])-.985*c.span(limb)));
      }
      for(const [limb,h] of Object.entries(p.hands)){
        this.handGoal(limb,h);c.place(limb[0]+'_shoulder');
        arms=Math.max(arms,h.down*(h.goal.distanceTo(c.P[limb[0]+'_shoulder'])-.975*c.span(limb)));
      }
      if(legs<=.0005&&arms<=.0005)break;
      sink+=legs*1.05;stoop+=arms*.95;
    }
    this.headPose(p,t,look,limp);
    adjust?.(this,p);
    this.limbs(p);
    // Flesh spreads a little where the weight comes down, then stops.
    if(acts.fall!=null){
      for(let n=0;n<4;n++){
        const under=c.lowest()+.012;if(Math.abs(under)<.002||under>0&&limp<1)break;
        c.P.pelvis.y-=under;for(const name of c.order)if(name!=='pelvis'&&!LIMB.test(name))c.place(name);
        this.headPose(p,t,look,limp);this.limbs(p);
      }
      // The neck gives until the cheek is down, and no further.
      const neck=p.neck[0];
      for(let n=0,a=neck-.7,b=neck+.35*limp;n<8;n++){
        p.neck[0]=(a+b)/2;this.headPose(p,t,look,limp);
        if(c.lowest('skull')<-.004)b=p.neck[0];else a=p.neck[0];
      }
    }
    this.shown={root:p.root,pelvis:p.pelvis,back:p.back,neck:p.neck,head:p.head,open:p.open,sneer:p.sneer,cheek:p.cheek,
      hands:Object.fromEntries(Object.entries(p.hands).map(([k,h])=>[k,{goal:h.goal,turn:h.turn}]))};
    c.commit();
  }
  limbs(p){
    const c=this.creature;
    for(const [limb,h] of Object.entries(p.hands)){
      const side=limb[0]+'_';this.handGoal(limb,h);
      c.reach(limb,h.goal,h.turn,h.pole);
      const holds=[...(h.grip?[{weight:h.grip.weight,fingers:GRIP,fan:.04}]:[]),...h.free].filter(x=>x.weight);
      if(!holds.length){c.curl(side,h.curl,h.fan,h.thumb);continue;}
      let bend=FIST.map(x=>x*h.curl),{fan,thumb}=h;
      for(const {weight:w,fingers,fan:spread} of holds){bend=bend.map((x,i)=>lerp(x,fingers[i],w));fan=lerp(fan,spread,w);thumb=lerp(thumb,fingers[1]/1.7,w);}
      this.fingers(side,bend,fan,thumb);
    }
    for(const [limb,f] of Object.entries(p.feet)){
      this.footGoal(limb,f);c.reach(limb,f.goal,f.turn,f.pole);c.turn(limb[0]+'_ball',f.curl);
    }
  }

  handGoal(limb,h){
    const c=this.creature,q=turnTo(h.pitch,h.yaw,0),yaw=turnTo(0,h.yaw,0);
    h.goal=h.at.clone().sub(c.contact(limb,h.pitch,h.curl).applyQuaternion(yaw));h.turn=q;
    if(h.grip){
      const {weight,point,q:hold,on}=h.grip,size=limb==='RF'?1:.78;
      h.goal.lerp(point.clone().sub(on.clone().multiplyScalar(size).applyQuaternion(hold)),weight);h.turn=q.slerp(hold,weight);
    }
    for(const {weight,at,q:free,hung} of h.free){
      const to=at.clone();if(hung){c.place(limb[0]+'_shoulder');to.add(c.P[limb[0]+'_shoulder']);}
      h.goal.lerp(to,weight);h.turn=h.turn.slerp(free,weight);
    }
    const was=this.from?.hands[limb];
    if(was){h.goal.lerpVectors(was.goal,h.goal,this.mix);h.turn=was.turn.clone().slerp(h.turn,this.mix);}
  }
  footGoal(limb,f){
    const yaw=turnTo(0,f.yaw,0);
    f.goal=f.at.clone().sub(this.creature.contact(limb,f.pitch,f.curl).applyQuaternion(yaw));f.turn=turnTo(f.pitch,f.yaw,0);
  }
  fingers(side,[a,b,d],fan,thumb){
    const c=this.creature;
    ['f0','f1','f2','f3'].forEach((f,j)=>{const u=(j-1.5)/1.5;c.turn(side+f+'a',a,u*fan,0);c.turn(side+f+'b',b);c.turn(side+f+'c',d);});
    const s=side==='R_'?-1:1;
    ['a','b','c'].forEach((k,i)=>c.turn(side+'t'+k,[.25,.45,.50][i]*thumb,s*(i?.30:.12)*thumb,0));
  }

  headPose(p,t,look,limp){
    const c=this.creature,tilt=new Euler().setFromQuaternion(c.D.chest,'YXZ'),hold=1-limp;
    c.turn('neck');c.turn('head');
    const eye=c.P.head.clone().add(v(0,.05,.25)),to=look.clone().sub(eye);
    // He gives up on whatever is right behind him instead of snapping round.
    const bearing=Math.atan2(to.x,to.z);
    const yaw=clamp(bearing,-.75,.75)*(1-ease(2.0,3.1,Math.abs(bearing)))*hold*(1-(p.steady??0)),down=clamp(-Math.atan2(to.y,Math.hypot(to.x,to.z)),-.40,.35)*hold*(1-(p.steady??0));
    const tic=hold*Math.pow(Math.max(0,Math.sin(t*1.13+2*Math.sin(t*.31))),24);
    // The head hangs level while the shoulders work underneath it.
    c.turn('neck',(-tilt.x*.55+down*.35)*hold+p.neck[0],(-tilt.y*.5+yaw*.40)*hold+p.neck[1],-tilt.z*.5*hold+p.neck[2]);
    c.turn('head',(-tilt.x*.38+down*.45+.035*tic)*hold+p.head[0],(-tilt.y*.4+yaw*.38)*hold+p.head[1],(-tilt.z*.45+.05*tic-.05)*hold+p.head[2]);
    const jaw=-.34+.46*p.open;
    if(p.aim?.weight){
      const {angle,weight}=p.aim,pitch=angle-.16-jaw*.5;
      c.D.neck.slerp(turnTo(pitch*.55),weight*.8);c.place('head');c.D.head.slerp(turnTo(pitch),weight);
    }
    // The sculpt's mouth is half open: 0 shuts it, 1 is a full roar, 2 unhinges.
    const g=p.gape??0;
    c.turn('jaw',jaw+.035*tic,0,.012*Math.sin(t*2.1)*hold);
    c.girth.jaw.set(1+.42*g,1+.10*g,1+.08*g);
    c.girth.head.set(1+.16*g,1+.10*g,1+.06*g);c.stretch.head=1+.08*g;c.stretch.jaw=1+.10*g;
    c.turn('throat');const swell=1+p.throat;c.girth.throat.set(swell,swell,1+.6*p.throat);c.P.throat.y-=.10*p.throat;
    c.girth.neck.setScalar(1+.35*Math.max(0,p.throat-.1));
    for(const [s,q] of [['R_',-1],['L_',1]]){
      c.turn(s+'cheek');c.P[s+'cheek'].add(v(q*.016,.004,-.014).multiplyScalar(p.cheek).applyQuaternion(c.D.head));
      c.turn(s+'brow');c.P[s+'brow'].add(v(-q*.006,-.011,.004).multiplyScalar(p.brow-.45).applyQuaternion(c.D.head));
      const shut=clamp(Math.max(p.lids,p.shut),0,1),wide=q>0?1:.92;
      // The upper lid does most of the travel and meets the lower one below centre.
      c.turn(s+'up',(.60*shut-.10*(1-shut)*p.sneer)*wide);c.turn(s+'low',-.17*shut-.07*p.sneer*(1-shut));
    }
    c.turn('sneer');c.P.sneer.add(v(0,.010,-.003).multiplyScalar(p.sneer-.2).applyQuaternion(c.D.head));
    this.gaze(look,t,limp,p.rolled??0);
  }
  gaze(look,t,limp,rolled=0){
    // Eyes lead the head and jump rather than slide.
    const c=this.creature,beat=Math.floor(t*1.7),inverse=c.D.head.clone().invert(),to=look.clone().sub(c.P.head).normalize();
    for(const side of ['R','L']){
      const g=c.eyes[side]?.gaze.value;if(!g)continue;
      g.copy(to).applyQuaternion(inverse);
      g.x+=(hash(beat)-.5)*.09+(side==='R'?-.10:0);g.y+=(hash(beat+99)-.5)*.05+(side==='R'?.03:0);
      if(limp)g.lerp(v(.18,-.25,.95),limp);
      if(rolled)g.lerp(v(.04,.34,.93),rolled);
      g.x=clamp(g.x,-.5,.5);g.y=clamp(g.y,-.35,.35);g.z=Math.max(g.z,.80);g.normalize();
    }
  }
  // Middle of the open mouth, and the way out of it, in the sculpt's space.
  mouth(){
    const c=this.creature,upper=c.point('head',v(0,1.505,1.035)),lower=c.point('jaw',v(0,1.44,1.01));
    return {at:upper.lerp(lower,.5),out:v(0,-.16,.98).normalize().applyQuaternion(c.D.head.clone().slerp(c.D.jaw,.5))};
  }
}
