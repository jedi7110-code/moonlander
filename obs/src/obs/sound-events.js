import {FLOORS,EVA_PASSAGE,CAT_PORT,CAT_BOWL,WASTE_INCINERATOR,CABIN_AISLE,getStation} from './layout.js';
import {cabinAlarmActive} from './environment.js';
import {hatchOpening} from './delivery.js';
import {catPortOpening} from './cat-ports.js';
import {DROID_WALK_CYCLE_DISTANCE} from './pace.js';
import {BUNK_PHASE_SECONDS} from './bunk-visit.js';
import {CABIN_SOUNDS,DROID_POWER_SOUND_IDS} from './sound-library.js';
import {KIBBLE_STREAM,KIBBLE_CONTACT_DELAY} from './kibble-timing.js';
import {diningPhase,MEAL_SPOON_CONTACTS} from './dining-timing.js';
import {DroidWorkAudio} from './droid-work-audio.js';
import {LoungeConversationAudio} from './lounge-conversation-audio.js';
import {curtisCoffeePose} from './curtis-coffee.js';
import walkCycle from './milo-walk-cycle.json' with {type:'json'};

const station=(id,z=-1.5)=>{const s=getStation(id);return{x:(s.x-700)*.022,y:(870-FLOORS[s.floor].y)*.016+1,z};};
const locations={shower:station('shower',-2.8),toilet:station('toilet',-2.8),hatch:station('hatch'),inner:{x:(EVA_PASSAGE.x-700)*.022,y:(870-FLOORS[EVA_PASSAGE.floor].y)*.016+1,z:.78},washer:{x:-2.34,y:(870-FLOORS[1].y)*.016+.8,z:-3.73}};
const wasteLocation={x:WASTE_INCINERATOR.x,y:(870-FLOORS[WASTE_INCINERATOR.floor].y)*.016+.6,z:WASTE_INCINERATOR.z};
const bowlLocation={x:(CAT_BOWL.x-700)*.022,y:(870-FLOORS[CAT_BOWL.floor].y)*.016+CAT_BOWL.foodHeight,z:CAT_BOWL.depth};
// Permanent saucepan in createDroidServiceRig, at its liquid surface, not the robot.
const potLocation={x:-10.56,y:1.075+.23,z:-.17};
const catDoorLocations=FLOORS.map(floor=>({x:(CAT_PORT.x-700)*.022,y:(870-floor.y)*.016+.045+CAT_PORT.height/2,z:CAT_PORT.wallZ+.055}));
const catVocalModes=new Set(['look','prone','walk','follow','fetch','idle']);
const chaseMouseCues=[{age:.65,id:'mouseSqueak1'},{age:2.8,id:'mouseSqueak2'}];
const bedStrokes={opening:'bedPiston',closing:'bedPiston',waking:'bedPiston',sealing:'bedPiston',extending:'bedSlide',entering:'bedSlide',leaving:'bedSlide',retracting:'bedSlide'};
const bedLocation={x:(getStation('bunk').x-700)*.022,y:(870-FLOORS[getStation('bunk').floor].y)*.016+.7,z:-.26};

// Read only simulation state. This advances while muted, so turning sound on
// never replays a backlog. Rendering, mirrors and multiple XR eyes cannot emit.
export class CabinSoundEvents {
  constructor(audio,{random=Math.random}={}){this.audio=audio;this.random=random;this.conversation=new LoungeConversationAudio(audio,{random});this.droidWork=new DroidWorkAudio(audio,{random});this.catVoiceTime=0;this.catVoice=null;this.doors=new Map();this.lids=new Map();this.steps=new Map();this.beats=new Map();this.previousBathroom=null;this.previousBathroomPhase=null;this.previousDroidStep=null;this.previousDelivery=null;this.deliveryAge=0;this.variant=0;}
  meal(dt,actor,brain){
    // (the meal's own clock: the visit also has the steps up to the counter and back)
    const {duration,time:age}=brain.workClock??{duration:brain.curDurSec,time:brain.curDurSec-brain.performT};
    const active=brain.state==='performing'&&brain.cur?.id==='galley'&&!actor.busy&&!actor.climbing&&
      Number.isFinite(duration)&&duration>0&&Number.isFinite(age)&&age>=0&&age<=duration;
    const progress=active?diningPhase(age,duration).progress:0,previous=this.previousMeal;
    this.previousMeal={brain,station:brain.cur,duration,age,progress,active};
    // First snapshots, seeks, interrupted visits and repeated frames are silent.
    // Consume contacts while muted/unloaded; never replay them on resume.
    if(!active||!previous?.active||previous.brain!==brain||previous.station!==brain.cur||previous.duration!==duration||
      dt>.1||age<=previous.age||age-previous.age>dt+1e-6)return;
    for(const contact of MEAL_SPOON_CONTACTS)if(previous.progress<contact&&progress>=contact){
      const variant=this.cutleryVariant??0;this.cutleryVariant=(variant+1)%3;
      // Bowl held in Milo's left hand while facing the counter (yaw PI).
      const position={x:(actor.x-700)*.022+.095,y:(870-actor.y)*.016+1.243,z:CABIN_AISLE.crewZ-.32-.285};
      this.audio.play(`cutlery${variant+1}`,{position});
    }
  }
  grooming(actor,visit){
    // Use the visible visit pose, including its entry turn and slowed tool
    // return. The raw visit age is not the authored animation clock.
    const pose=visit?.pose,active=Boolean(pose&&!visit.done&&!actor.busy&&!actor.climbing);
    const clipping=active&&['cutRight','transfer','cutLeft'].includes(pose.phase);
    const shaving=active&&pose.phase==='shave';
    const station=getStation('grooming');
    const position=pose?{x:(station.x-700)*.022+pose.x,y:(870-FLOORS[station.floor].y)*.016+pose.floor+1.55,z:pose.z}:null;
    // One reused voice per motor; never a buzz per stroke or render frame.
    this.audio.setLoop('grooming-clipper','clipper',Boolean(clipping),{position});
    this.audio.setLoop('grooming-shaver','shaver',Boolean(shaving),{position});
  }
  bunk(dt,visit){
    const previous=this.previousBunk,phase=visit?.phase,age=visit?.age??0;
    const changed=previous?.visit!==visit||previous?.phase!==phase;
    const discontinuity=dt>.1||(previous&&previous.visit===visit&&previous.phase===phase&&age<previous.age);
    if((changed||discontinuity)&&this.bedVoice){this.audio.stopVoice(this.bedVoice);this.bedVoice=null;}
    const id=bedStrokes[phase];
    // One finite stroke per new mechanical phase, never per render/frame.
    // Joining mid-stroke, seeking, muted/late loading or unpausing cannot replay it.
    if(previous&&changed&&!discontinuity&&id&&age<=dt+1e-6){
      const seconds=visit.seconds?.[phase]??BUNK_PHASE_SECONDS[phase];
      // The lid sound is a natural-speed stroke, not a fill for the whole
      // animation. Never slow it down to match a longer opening/closing.
      const rate=id==='bedPiston'?1:CABIN_SOUNDS[id].duration/seconds;
      this.bedVoice=this.audio.play(id,{position:bedLocation,rate});
    }
    this.previousBunk={visit,phase,age};
  }
  droidPower(dt,droid){
    if(this.droidPowerVoice?.ended||this.droidPowerVoice?.stopping)this.droidPowerVoice=null;
    const previous=this.previousDroidPower,step=droid?.step,age=droid?.age??0;
    const sameRobot=Boolean(previous&&previous.droid===droid),sameStep=sameRobot&&previous.step===step;
    if(droid&&!sameRobot)for(const id of DROID_POWER_SOUND_IDS)void this.audio.loadDeferred?.(id);
    const discontinuity=dt>.1||(sameStep&&(age<previous.age||age-previous.age>dt+1e-6));
    const leavingVoice=Boolean(this.droidPowerStep&&sameRobot&&previous.step===this.droidPowerStep&&step!==this.droidPowerStep);
    const finished=leavingVoice&&previous.age+dt>=this.droidPowerStep.duration-1e-6;
    // Keep the natural decay when a two-second sleep pose completes. A
    // cancelled/replaced robot or a seek cannot leave its cue playing.
    if(this.droidPowerVoice&&(!droid||droid!==this.droidPowerRobot||discontinuity||(leavingVoice&&!finished))){
      this.audio.stopVoice(this.droidPowerVoice);this.droidPowerVoice=null;
    }
    if(leavingVoice)this.droidPowerStep=null;
    const id=step?.kind==='wake'?'droidStartup':step?.kind==='sleep'?'droidSleep':null;
    let consumed=sameStep?previous.consumed:!(sameRobot&&age<=dt+1e-6&&dt<=.1);
    if(discontinuity)consumed=true;
    // Initial snapshots / late loads establish state silently. A cue armed
    // at the phase boundary may wait at age zero for an actual movement.
    if(id&&!consumed&&!droid.waiting){
      consumed=true;
      if(this.droidPowerVoice)this.audio.stopVoice(this.droidPowerVoice);
      const p=droid.position;
      this.droidPowerVoice=this.audio.play(id,{position:{x:p.x,y:p.y+.65,z:p.z}});
      this.droidPowerStep=step;this.droidPowerRobot=droid;
    }
    this.previousDroidPower={droid,step,age,consumed};
  }
  startledCat(cat){
    const encounter=cat?.curtisEncounter;
    const fleeing=encounter?.phase==='flee'?encounter:null;
    if(fleeing&&this.fleeingCat!==fleeing){
      // The close-up cuts to Lucy as she twists to run. The cabin overview
      // listener stays on the previous room during the film.
      const m=cat.motion;
      const position=encounter.story?.active?null:{x:(m.x-700)*.022,y:(870-m.y)*.016+(m.elevation??0)+.3,z:m.z};
      this.audio.play('catChirp',{position,rate:1.14,volume:1.45});
    }
    this.fleeingCat=fleeing;
  }
  hungryCat(dt,cat){
    const now=this.catVoiceTime+=dt,motion=cat?.motion;
    if(this.catVoice?.cat!==cat)this.catVoice=cat?{cat,due:null,cooldown:0}:null;
    const voice=this.catVoice;if(!voice)return;
    // CatRoutine.hunger is fullness: 100 after eating, zero when starving.
    // Do not consume CatRoutine.random or change her needs / behaviour.
    const eligible=Number.isFinite(cat.hunger)&&cat.hunger<=35&&catVocalModes.has(cat.mode)&&motion&&
      !cat.bunkWake&&!cat.mouseChase?.controlled&&!motion.hidden&&!motion.portal&&!motion.hop;
    if(!eligible){voice.due=null;return;}
    // Waking / emerging from the lift never releases an overdue cry. Keep the
    // longer cooldown even if hunger or activity briefly crosses a threshold.
    if(voice.due===null){voice.due=Math.max(now+8+this.random()*10,voice.cooldown);return;}
    if(now+1e-9<voice.due)return;
    this.audio.play('catMeow',{position:{x:(motion.x-700)*.022,y:(870-motion.y)*.016+(motion.elevation??0)+.3,z:motion.z},volume:1});
    // No catch-up loop, including after mute or a large simulation step.
    voice.cooldown=voice.due=now+45+this.random()*45;
  }
  chaseVocals(dt,cat){
    const route=cat?.mouseChase,sim=route?.sim,motion=cat?.motion;
    if(!sim||!motion){this.chaseVoice=null;return;}
    const mouse=route.mouse,pose=route.pose,previous=this.chaseVoice;
    // The route and mouse pose are reused; sim.events identifies a crossing.
    // First snapshots taken during a run must not replay its earlier calls.
    const same=previous?.route===route&&previous.event===sim.events;
    const voice=this.chaseVoice={route,event:sim.events,active:sim.active,
      controlled:route.controlled,mouseAge:mouse.age,runAge:mouse.phase==='run'?mouse.phaseTime:0,
      catPhase:pose?.phase,catSpoken:same?previous.catSpoken:false,cues:same?previous.cues:0,
      blocked:same?previous.blocked:mouse.phase==='run'};
    if(!same)return;
    if(dt>.1||mouse.age<previous.mouseAge||previous.controlled&&!route.controlled)voice.blocked=true;
    if(voice.blocked||!sim.active||!mouse.visible)return;
    const eligible=route.controlled&&!motion.hidden&&!motion.portal&&!motion.hop&&!cat.bunkWake;
    if(!voice.catSpoken&&pose?.phase==='notice'&&previous.catPhase!=='notice'){
      voice.catSpoken=true;
      if(eligible)this.audio.play('catChirp',{position:{x:(motion.x-700)*.022,y:(870-motion.y)*.016+(motion.elevation??0)+.3,z:motion.z}});
    }
    for(let i=0;i<chaseMouseCues.length;i++){
      const cue=chaseMouseCues[i],bit=1<<i;
      if(!(voice.cues&bit)&&previous.runAge<cue.age&&voice.runAge>=cue.age){
        // Consume even muted/unloaded/hidden events, with no delayed retry.
        voice.cues|=bit;
        if(eligible&&FLOORS[mouse.floor])this.audio.play(cue.id,{position:{x:mouse.x,y:(870-FLOORS[mouse.floor].y)*.016+.08,z:mouse.z}});
      }
    }
  }
  door(key,opening,position,volume=1){
    const previous=this.doors.get(key);let direction=0;
    if(previous){
      const delta=opening-previous.opening;direction=Math.abs(delta)>1e-6?Math.sign(delta):0;
      if(direction&&direction!==previous.direction)this.audio.play(direction>0?'doorOpen':'doorClose',{position,volume});
      if(opening<=.00001&&previous.opening>.00001)this.audio.play('latch',{position,volume:volume*.65});
    }
    this.doors.set(key,{opening,direction});
  }
  applianceLid(key,opening,position,dt,volume=1){
    if(!Number.isFinite(opening)){this.lids.delete(key);return;}
    const previous=this.lids.get(key);
    // Follow the visible hinge, not the next work-step token. First snapshots,
    // late frames and muted cycles establish state without catching up later.
    if(previous!==undefined&&dt<=.1){
      if(previous===0&&opening>0)this.audio.play('latch',{position,volume:volume*.5});
      if(previous>0&&opening===0)this.audio.play('applianceLid',{position,volume});
    }
    this.lids.set(key,opening);
  }
  // contactOnly: a footfall only where the cycle's own phase lands a foot (index +1), never on a
  // walk/resume or after a seek/teleport. Rubber soles (the droid) count an exact landing at once.
  stride(key,distance,moving,spacing,position,surface='boots',contactOnly=false){
    const previous=this.steps.get(key),index=Math.floor(distance/spacing+(surface==='rubber'?1e-9:0));
    const contact=previous&&(contactOnly?previous.moving&&index===previous.index+1&&distance-previous.distance<spacing:!previous.moving||index!==previous.index);
    if(previous&&moving&&distance>previous.distance&&distance-previous.distance<1.2&&contact){
      this.variant=(this.variant+1)%3;
      const id=`${{ladder:'ladderStep',rubber:'rubberStep'}[surface]??'step'}${this.variant+1}`;
      this.audio.play(id,{position,volume:1,rate:1});
    }
    this.steps.set(key,{distance,index,moving});
  }
  curtisFootfalls(dt,curtis){
    const point=curtis?.trafficPosition;
    if(!curtis?.active||!point){
      this.steps.delete('curtis');this.steps.delete('curtis-rungs');this.previousCurtis=null;this.curtisLadderDistance=0;return;
    }
    const previous=this.previousCurtis,step=curtis.step;
    const continuous=dt<=.1&&previous?.routine===curtis;
    const position={x:point.x,y:point.y+.1,z:point.z};
    // (a planned walk sounds where a foot lands, from the cycle's own phase)
    const walking=curtis.planned?Boolean(curtis.gait)||Boolean(curtis.sideStep):step?.kind==='walk'&&!curtis.waiting;
    this.stride('curtis',curtis.walkDistance??0,walking&&continuous,walkCycle.cycleDistance/2,position,'boots',true);
    const climbing=continuous&&step?.kind==='climb'&&previous.step===step&&!curtis.waiting&&
      curtis.age>previous.age&&curtis.age-previous.age<=dt+1e-6&&Math.abs(point.y-previous.y)<.2;
    if(climbing)this.curtisLadderDistance=(this.curtisLadderDistance??0)+Math.abs(point.y-previous.y);
    this.stride('curtis-rungs',this.curtisLadderDistance??0,Boolean(climbing),.28,position,'ladder',true);
    this.previousCurtis={routine:curtis,step,age:curtis.age,y:point.y};
  }
  curtisPain(dt,curtis,brain){
    const step=curtis?.active?curtis.step:null,age=curtis?.age;
    const previous=this.painStep===step?this.painAge:null;
    this.painStep=step;this.painAge=age;
    if(step?.painAt==null||previous==null||dt>.1||age-previous>dt+1e-6)return;
    // The breath builds as his left hand closes on the bandage.
    const at=step.painAt+.8,seated=step.kind==='relax';
    if(previous>=at||age<at||(seated&&brain?.loungeCompanion?.peer===curtis))return;
    const point=curtis.trafficPosition;
    const position={x:point.x,y:point.y+(seated?1.13:1.55),z:point.z};
    const take=this.shortGroan?{offset:1,duration:.58}:{offset:0,duration:.80};
    this.shortGroan=!this.shortGroan;
    this.audio.play('curtisGroan',{position,...take});
  }
  curtisCoffee(dt,curtis){
    const step=curtis?.step,age=curtis?.age??0,previous=this.previousCoffee;
    const pose=step?.kind==='coffee'?curtisCoffeePose(age):null;
    const active=Boolean(curtis?.active&&pose?.machineActive&&!curtis.waiting&&dt<=.1);
    const changed=previous&&(previous.routine!==curtis||previous.step!==step||age<previous.age||age-previous.age>dt+1e-5);
    if(this.coffeeVoice&&(!active||changed||this.coffeeVoice.stopping)){
      if(!this.coffeeVoice.stopping)this.audio.stopVoice(this.coffeeVoice);
      this.coffeeVoice=null;
    }
    if(active&&!this.coffeeVoice)this.coffeeVoice=this.audio.play('coffeeMachine',{position:{x:10.135,y:4.6,z:-.9},offset:pose.machineTime});
    this.previousCoffee={routine:curtis,step,age};
  }
  beat(key,token,index,active,id,position,volume=1){
    const previous=this.beats.get(key);
    if(active&&previous&&previous.token===token&&index>previous.index)this.audio.play(id,{position,volume});
    this.beats.set(key,{token,index});
  }
  // A single cabin-wide loop follows the active warning across decks.
  alarm(environment,sprayAlarm){
    this.audio.setLoop('hatch-alarm','hatchAlarm',cabinAlarmActive(environment,sprayAlarm));
  }
  update(dt,{actor,brain,droid,airlock,care,cat,curtis}){
    if(!(dt>0))return;
    const audio=this.audio,bathroom=brain.bathroom,pose=bathroom?.pose;
    this.alarm(brain.environment);
    for(const id of ['shower','toilet'])this.door(id,bathroom?.id===id?(pose?.opening??0):droid?.door===id?droid.opening:0,locations[id],.75);
    this.door('inner',airlock?.opening??0,locations.inner);
    this.door('supply',care.phase==='unloading'?hatchOpening(care.delivery?.age??0):0,locations.hatch,1.1);
    // Use the same opening as the visible leaves; sound stays on each deck,
    // not on Lucy as she travels behind the closed doors. Small, quiet motors.
    for(let level=0;level<catDoorLocations.length;level++)this.door(`cat-${level}`,catPortOpening(cat?.motion?.portal,level),catDoorLocations[level],.40);
    this.startledCat(cat);
    this.hungryCat(dt,cat);
    this.chaseVocals(dt,cat);
    this.bunk(dt,brain.bunkVisit);
    this.meal(dt,actor,brain);
    this.grooming(actor,brain.grooming);
    this.droidPower(dt,droid);
    this.droidWork.update(dt,droid);
    const feedStep=droid?.step,feedRate=feedStep?.actionRate??1,feedAge=(droid?.age??0)*feedRate;
    const pouring=feedStep?.action==='food-pour'&&Boolean(droid.carriedFood)&&!droid.waiting&&
      feedAge>=KIBBLE_STREAM.start+KIBBLE_CONTACT_DELAY&&feedAge<feedStep.duration*feedRate-KIBBLE_STREAM.finishLead+KIBBLE_CONTACT_DELAY;
    // One recorded stream at the bowl, independent of the approved bag rustle.
    // Reuse the voice while active; no source or random sound per visible grain.
    audio.setLoop('kibble-pour','kibblePour',Boolean(pouring),{position:bowlLocation});
    // One shared recording while stirring; chopping, serving and a removed or
    // interrupted robot cannot leave a simmer loop running on the idle hob.
    audio.setLoop('pot-simmer','simmer',droid?.step?.action==='cook-stir'&&!droid.waiting,{position:potLocation});
    audio.setLoop('shower','shower',bathroom?.id==='shower'&&bathroom.phase==='use',{position:locations.shower});
    if(bathroom===this.previousBathroom&&bathroom?.id==='toilet'&&this.previousBathroomPhase==='use'&&bathroom.phase==='reopen')audio.play('flush',{position:locations.toilet});
    this.previousBathroom=bathroom;this.previousBathroomPhase=bathroom?.phase;
    const stairs=actor.onStairs,onStair=stairs?.trip.frame(stairs.t);
    const milo=onStair?{x:onStair.x,y:onStair.y+.1,z:onStair.z}:{x:(actor.x-700)*.022,y:(870-actor.y)*.016+.1,z:pose?.depth??.78};
    const walking=actor.busy&&!actor.climbing&&!actor.waitingForHatch&&!actor.waitingForCat&&!actor.waitingForDroid&&!actor.waitingForStairs&&!actor.stairWaiting;
    // (a planned walk counts the cycle's own phase: a footfall sounds where a foot lands, not where the walk starts)
    const planned=actor.planned&&!stairs;
    this.stride('milo',(actor.walkDistance??0)*.022,planned?Boolean(actor.gait):walking,walkCycle.cycleDistance/2,milo,'boots',Boolean(planned));
    this.stride('bathroom',pose?.walkDistance??0,Boolean(pose?.moving),walkCycle.cycleDistance/2,milo,'boots',Boolean(pose?.gait));
    // Count ladder rungs from height, not time; waiting on the ladder is silent.
    // Height can increase or decrease; use travelled height for rung contacts.
    if(actor.climbing&&this.lastY!==undefined&&Math.abs(actor.y-this.lastY)<20){
      this.ladderDistance=(this.ladderDistance??0)+Math.abs(actor.y-this.lastY)*.016;
      this.stride('rungs',this.ladderDistance,true,.28,milo,'ladder');
    }else this.stride('rungs',this.ladderDistance??0,false,.28,milo,'ladder');
    this.lastY=actor.y;
    this.curtisFootfalls(dt,curtis);
    this.curtisPain(dt,curtis,brain);
    this.curtisCoffee(dt,curtis);
    this.conversation.update(dt,brain);
    if(droid!==this.lidDroid){this.lids.clear();this.lidDroid=droid;}
    if(droid){
      const step=droid.step,p=droid.position,position={x:p.x,y:p.y+.65,z:p.z};
      const moving=(step?.kind==='walk'||step?.kind==='stairs')&&!droid.waiting;
      // (each half-cycle wraps one visible foot from swing to planted)
      this.stride('droid',droid.walkDistance??0,moving,DROID_WALK_CYCLE_DISTANCE/2,position,'rubber',true);
      // One quiet stroke per pivot pair / rung, with silence between strokes.
      // Climbing follows travelled height, never a running buzz or wall clock.
      const driveProgress=step?.kind==='turn'&&step.turn?droid.age/step.duration*(step.turn.steps/2):
        step?.kind==='climb'&&step.from?Math.abs(p.y-step.from.y)/.28:-1;
      this.beat('droid-drive',step,Math.floor(driveProgress-.12),!droid.waiting&&driveProgress>=0,'servo',position);
      audio.setLoop('washer','washer',droid.washingUntil>droid.time,{position:locations.washer});
      this.applianceLid('washer',droid.washerOpening,locations.washer,dt);
      this.applianceLid('waste',droid.incineratorOpen,wasteLocation,dt,.75);
      // The case meets the shelf halfway through cargo-place in droid-service.
      // Do not play a heavy case impact for greens, plates or at the next step.
      this.beat('cargo-place',step,droid.age>(step?.duration??0)*.5?1:0,step?.action==='cargo-place'&&!droid.waiting&&dt<=.1,'metal',position,.45);
      if(step!==this.previousDroidStep&&step){
        if(step.action==='washer-start')audio.tone(740,.07,.009);
        if(step.action==='food-pick')audio.play('bag',{position});
      }
      const age=droid.age*(step?.actionRate??1);
      this.beat('bag',step,Math.floor((age-1.5)/.7),step?.action==='food-pour'&&Boolean(droid.carriedFood)&&age>1.5&&age<(step.duration*(step.actionRate??1)-1),'bag',position,.7);
      // The knife's authored y = 1.19 + .045*sin(age*6); contact is its low point.
      this.beat('chop',step,Math.floor((age*6+Math.PI/2)/(2*Math.PI)),step?.action==='cook-chop'&&!droid.waiting,'chop',position);
      this.previousDroidStep=step;
    }else{this.steps.delete('droid');this.beats.delete('droid-drive');this.beats.delete('cargo-place');audio.setLoop('washer','washer',false);}
    if(care.phase==='unloading'&&care.delivery===this.previousDelivery){
      const age=care.delivery.age;
      for(const impact of [1.35,1.53,1.71])if(this.deliveryAge<impact&&age>=impact&&age-this.deliveryAge<.2)audio.play('metal',{position:locations.hatch,volume:.85});
    }
    this.previousDelivery=care.delivery;this.deliveryAge=care.delivery?.age??0;
  }
}
