import {Brain} from '../../../js/obs/brain.js?v=15';
import {getStation,FLOORS,SOFA_ROOM} from './state.js';
import {getLang} from '../../../js/obs/i18n.js?v=15';
import {medicalReadings,medicalEntryTime,medicalDuration,MED_BED} from './medical.js';
import {CrewHealth} from './health.js';
import {HARVEST_PLACING,stationWrap,stationVisit} from './station-step.js';
import {BathroomVisit,BATHROOM_TURN_DECAY} from './bathroom.js';
import {PlantBed} from './plant-state.js';
import {CABIN_PACE,CREW_WALK_SPEED,DROID_GAIT} from './pace.js';
import {LOUNGE_EXIT_SECONDS,LOUNGE_ENTRY_SECONDS,LOUNGE_TRANSITION_DECAY,LOUNGE_COMPANION_SECONDS,loungeApproachX} from './lounge-exit.js';
import {LOUNGE_STOW_SECONDS} from './lounge-handling.js';
import {reclineProgress,RECLINE_EXIT_SECONDS} from './recline.js';
import {GymVisit,GYM_TURN_SECONDS,GYM_TURN_DECAY} from './gym-visit.js';
import {BunkVisit,BUNK_PHASE_SECONDS,BUNK_TRANSITION_DECAY} from './bunk-visit.js';
import {HairGrowthClock,GroomingVisit} from './grooming-visit.js';
import {SmokingClock,SmokingVisit,LOUNGE_SMOKING_SECONDS} from './smoking-visit.js';
import {CabinEnvironment} from './environment.js';
import {EVA_PASSAGE,LADDER_WAY} from './layout.js';
import {HatchRepairVisit} from './hatch-repair.js';
import {ConsoleChair,ConsoleVisit} from './console-visit.js';
import {CONSOLE_PASSAGE,inConsolePassage} from './cabin-walkway.js';
import {worldActor,worldCat} from './curtis-traffic.js';
import {DROID_PACE} from './droid-routine.js';
import {loungeActorX,loungeCompanionAvailable,LOUNGE_COMPANION_GAP} from './lounge-conversation.js';
import {LoungeTalks,TALK_BEGINS,talkEnds} from './lounge-talk.js';

const words=(ja,en)=>getLang()==='ja'?ja:en;
// (from when the lamps are switched on: they take 1.6 s to come up, and nobody is awake the moment they do)
export const OPENING_SLEEP_SECONDS=3;
export const requestedGame=text=>/ポーカー|poker/i.test(text)?'poker':/リバーシ|オセロ|reversi|othello/i.test(text)?'reversi':/チェス|chess/i.test(text)?'chess':null;
export const isChessRequest=text=>Boolean(requestedGame(text))||/ゲーム|\bgame\b|\bplay\b|遊ぼ|遊び|遊んで/i.test(text);
export const isGameAcceptance=text=>/^(?:yes|yeah|sure|ok|okay|はい|うん|いいよ|いいね|やろう|やる|お願い|それで|了解|付き合う)[!！。\s]*$/i.test(text.trim());

// Keep the 2D behavior intact; the cabin uses local reserves and bulk deliveries.
export class CabinBrain extends Brain {
  constructor(...args){
    super(...args);
    const random=args[2]?.random??Math.random;
    this.random=random;this.loungeTalks=new LoungeTalks();this.loungeCompanion=null;this.leisure=null;this.lastLeisure=null;this.catRoutine=null;
    for(const need of Object.keys(this.needs))this.needs[need]=35+Math.floor(random()*56);
    this.exercise=35+Math.floor(random()*56);this.gamePending=false;this.medicalSample=null;this.lastMedicalReport=null;
    this.health=new CrewHealth({random,onEvent:event=>this.scene.obsUI?.healthEvent?.(event)});
    this.baseWalkSpeed=this.actor.walkSpeed;this.baseClimbSpeed=this.actor.climbSpeed;
    this.bathroom=null;this.afterActivity=null;
    this.plants=new PlantBed();
    this.harvestDelivery=null;this.kitchenGreens=0;
    this.dayMs=CABIN_PACE.dayMs;this.clock=8*this.dayMs/24;
    this.openingWake=null;
    this.hairGrowth=new HairGrowthClock();this.grooming=null;
    this.smokingClock=new SmokingClock(random);this.smokingVisit=null;
    this.environment=new CabinEnvironment({random,onEvent:event=>this.scene.obsUI?.environmentEvent?.(event)});
    this.hatchRepair=null;
    this.consoleVisit=null;this.consoleChair=new ConsoleChair();
  }
  beginWakeUp({waitForActivation=false}={}){
    if(this.bunkVisit)return false;
    // The opening follows a full night's rest, not a random mid-day reserve.
    // Leave other needs and ordinary sleep/recovery behaviour unchanged.
    this.needs.energy=100;
    const station=getStation('bunk');
    this.actor.floor=station.floor;this.actor.x=station.x;this.actor.y=FLOORS[station.floor].y;
    this.actor.queue=[];this.actor.onArrive=null;this.actor.facing=1;
    // (put there from wherever he was: nothing of a walk, a turn, a stair trip or a lounge lane goes with him)
    this.actor.stairs?.leave(this.actor);this.actor.gait=null;this.actor.turn=null;this.actor.loungeTableAccess=false;this.consoleVisit=null;this.actor.aside=null;
    this.cur=station;this.state='wakingBunk';this.actKey='perform';this.actStation='bunk';this.recoverNeed=null;
    this.openingWake={age:0,waiting:waitForActivation};
    this.bunkVisit=new BunkVisit({startAsleep:true,clear:()=>this.bunkLaneClear(),
      exited:()=>{
        this.catRoutine?.finishBunkWake();this.openingWake=null;this.bunkVisit=null;this.placeAtBunk();
        super._endPerform();this.finishDeparture();
      }
    });
    this.bunkVisit.startYaw=0;this.placeAtBunk();
    this.catRoutine?.beginBunkWake(this.bunkVisit);
    return true;
  }
  releaseOpeningSleep(){
    if(!this.openingWake?.waiting)return false;
    this.openingWake.waiting=false;this.openingWake.age=0;
    return true;
  }
  get statusNeeds(){return{...this.needs,exercise:this.exercise,health:this.health.value};}
  _decayMul(need){
    // Give the added entry/exit animation a small needs budget, without rushing its motion.
    const boarding=this.bunkVisit&&this.bunkVisit.phase!=='sleeping';
    const medicalBoarding=this.reclineExit?.id==='medical'||(this.cur?.id==='medical'&&this.state==='performing'&&medicalEntryTime(this.curDurSec-this.performT,this.curDurSec)<MED_BED.transition);
    const loungeTransition=this.loungeEntry||this.loungeStow||this.loungeExit;
    const seating=this.consoleVisit&&!this.consoleVisit.atDesk;
    const turning=BATHROOM_TURN_DECAY[this.bathroom?.phase]??(this.gymVisit?.phase==='mount'&&this.gymVisit.age<GYM_TURN_SECONDS?GYM_TURN_DECAY:1);
    // (the turn and the steps up to a shelf or counter and back are added to the visit: the
    // visit as a whole keeps the needs budget of the work alone)
    const wrap=this.state==='performing'?stationWrap(this.cur?.id):null,stepping=wrap?Math.max(0,this.curDurSec-wrap.lead-wrap.tail)/this.curDurSec:1;
    // (the walk in to the ladder's doorway and out again spends what the straight aisle spent)
    const aside=this.actor?.ladderSide&&this.actor.besideLadder&&this.actor.busy&&!this.actor.climbing?LADDER_WAY.straight:1;
    return super._decayMul(need)*CABIN_PACE.needDecay*(boarding ? BUNK_TRANSITION_DECAY : medicalBoarding ? .14 : loungeTransition||seating ? LOUNGE_TRANSITION_DECAY : turning*stepping*aside);
  }
  update(dt){
    if(this.state==='playingGame')return;
    if(this.openingWake?.waiting){
      // Keep ship time and plants live, but start the maintenance clock only
      // when the cabin lights are activated. Both sleepers stay in the bunk.
      this.clock=(this.clock+dt*1000)%this.dayMs;
      this.plants.update(dt);
      return;
    }
    const companion=this.loungeCompanion;
    if(companion){
      const talking=this.isSeatedInLounge()&&this.leisure==='conversation'&&loungeCompanionAvailable(companion.peer)&&companion.peer.step.kind==='relax';
      companion.weight+=((talking?1:0)-companion.weight)*(1-Math.exp(-3*dt));
      if(talking){if(companion.age<TALK_BEGINS&&companion.age+dt>=TALK_BEGINS)this.loungeTalks.told(companion.talk);companion.age+=dt;}
    }
    const harvest=this.harvestDelivery;
    const grooming=this.grooming;
    const smoking=this.smokingVisit;
    const repair=this.hatchRepair;
    const previousFault=this.environment.fault?.serial;
    this.environment.update(dt,{bayOccupied:this.actor.floor===EVA_PASSAGE.floor&&this.actor.x>=EVA_PASSAGE.x-EVA_PASSAGE.clearance});
    if(this.environment.fault&&this.environment.fault.serial!==previousFault)this.chooseHatchRepair();
    this.smokingClock.update(dt,Boolean(smoking)||this.actStation==='smoking');
    this.hairGrowth.update(dt,Boolean(grooming));
    const exit=this.loungeExit,stow=this.loungeStow;
    const gym=this.gymVisit;
    const bunk=this.bunkVisit;
    const desk=this.consoleVisit;
    let bunkDt=dt;
    if(this.openingWake&&!bunk?.exitRequested){
      const sleeping=Math.max(0,OPENING_SLEEP_SECONDS-this.openingWake.age),step=Math.min(dt,sleeping);
      this.openingWake.age+=step;bunkDt-=step;
      if(this.openingWake.age>=OPENING_SLEEP_SECONDS)bunk.requestExit();
    }
    const entry=this.loungeEntry,recline=this.reclineExit;
    this.plants.update(dt);
    this.bathroom?.update(dt);
    const medicalActive=this.state==='performing'&&this.cur?.id==='medical';
    const medicalTime=medicalActive?this.curDurSec-this.performT:0;
    const treatmentTime=medicalActive?Math.max(0,Math.min(medicalTime+dt,this.curDurSec-MED_BED.transition)-Math.max(medicalTime,MED_BED.transition)):0;
    const smokingTime=smoking?.update(dt)??0;
    this.health.update(dt,{needs:this.needs,activity:this.state==='performing'?this.cur?.id:null,moving:this.actor.busy,climbing:this.actor.climbing||Boolean(this.actor.onStairs?.trip.flightGap(this.actor.onStairs.t)===0),treatmentTime,smokingTime});
    this.actor.walkSpeed=this.baseWalkSpeed*this.health.speedFactor;this.actor.climbSpeed=this.baseClimbSpeed*this.health.speedFactor;
    const exercising=this.state==='performing'&&this.cur?.id==='gym';
    this.exercise=Math.max(0,Math.min(100,this.exercise+dt*(exercising?100/16:-.20*CABIN_PACE.needDecay)));
    if(exercising){
      for(const [need,rate]of [['energy',.6],['thirst',.35],['hygiene',.55]])this.needs[need]=Math.max(0,this.needs[need]-dt*rate);
    }
    super.update(dt);
    // One point of enjoyment per second actually spent smoking, capped at 100.
    if(smokingTime>0)this.needs.fun=Math.min(100,this.needs.fun+smokingTime);
    if(harvest&&this.harvestDelivery===harvest){
      if(harvest.phase==='pickup'){
        harvest.age+=dt;
        if(harvest.age>=1.4){harvest.phase='carrying';harvest.age=0;this.deliverHarvest();}
      }else if(harvest.phase==='placing'){
        harvest.age=Math.min(HARVEST_PLACING.seconds,harvest.age+dt);
        if(harvest.age>=4.1&&!harvest.deposited){this.kitchenGreens=harvest.count;harvest.deposited=true;}
        if(harvest.age>=HARVEST_PLACING.seconds){this.harvestDelivery=null;super._endPerform();this.finishDeparture();}
      }
    }
    if(grooming&&this.grooming===grooming){
      grooming.update(dt);
      if(grooming.done){this.hairGrowth.reset();this.grooming=null;super._endPerform();this.finishDeparture();}
    }
    if(smoking&&this.smokingVisit===smoking){
      if(smoking.done){
        this.smokingVisit=null;this.smokingClock.reset();
        if(smoking.seated){this.leisure=null;this.beginLoungeExit();}
        else{super._endPerform();this.finishDeparture();}
      }
    }
    if(repair&&this.hatchRepair===repair){
      repair.update(dt,{canVerify:this.environment.readyToVerify});
      if(['inspect','repair','verify'].includes(repair.phase))this.environment.setStage(repair.serial,repair.phase);
      if(repair.cancelled&&!repair.repaired)this.environment.setStage(repair.serial,'detected');
      if(repair.repaired&&!repair.reported){repair.reported=true;this.environment.resolve(repair.serial);}
      if(repair.done){this.hatchRepair=null;super._endPerform();this.finishDeparture();}
    }
    if(!this.openingWake&&this.bunkVisit?.phase==='sleeping'&&this.needs.energy>=100)this._endPerform();
    if(gym&&this.gymVisit===gym)gym.update(dt);
    if(bunk&&this.bunkVisit===bunk)bunk.update(bunkDt);
    this.placeAtBunk();
    this.updateConsole(dt,desk);
    if(entry&&entry===this.loungeEntry&&!this.waitsForLucy(entry,dt)){
      const seconds=entry.transitionSeconds??LOUNGE_ENTRY_SECONDS;
      entry.age=Math.min(seconds,entry.age+dt);
      if(entry.age===seconds){
        this.actor.x=this.loungeCompanion?loungeActorX(this.loungeCompanion.seatX):getStation('lounge').x;
        this.loungeEntry=null;
        if(this.gamePending&&!this.afterActivity)this._startPerform(this.cur,true);
        else{this.state='performing';if(this.afterActivity){this.leisure=this.leisure==='smoking'?null:this.leisure;this.beginLoungeExit();}else if(this.leisure==='smoking')this.smokingVisit=new SmokingVisit({seated:true});else if(this.leisure==='cat')this.catRoutine?.inviteLounge(this);}
      }
    }
    if(recline&&recline===this.reclineExit){
      const duration=recline.duration??RECLINE_EXIT_SECONDS;
      recline.age=Math.min(duration,recline.age+dt);
      if(recline.age===duration){this.reclineExit=null;super._endPerform();this.finishDeparture();}
    }
    if(exit&&this.loungeExit===exit){
      const seconds=exit.transitionSeconds??LOUNGE_EXIT_SECONDS;
      exit.age=Math.min(seconds,exit.age+dt);
      if(exit.age>=seconds){
        const sharedVisit=Boolean(this.loungeCompanion);
        this.actor.x=this.loungeCompanion?loungeActorX(this.loungeCompanion.seatX):loungeApproachX();
        this.actor.facing=-1;this.loungeExit=null;this.leisure=null;this.loungeCompanion=null;
        const directed=Boolean(this.afterActivity);
        super._endPerform();this.finishDeparture();
        // The exit already includes the pause and turn into the aisle.
        if(!directed&&this.state==='idle'&&!this.want){
          this._choose();
          // A shared visit must hand off to the normal routine even when the
          // low-needs threshold would otherwise leave Milo standing here.
          if(sharedVisit&&this.state==='idle'&&!this.want&&!this.groomingQueued)super._choose();
        }
      }
    }
    if(stow&&this.loungeStow===stow){
      stow.age=Math.min(LOUNGE_STOW_SECONDS,stow.age+dt);
      if(stow.age===LOUNGE_STOW_SECONDS){
        this.loungeStow=null;this.leisure=null;
        if(stow.next==='game'&&!this.afterActivity)this._startPerform(getStation('lounge'),true);
        else this.beginLoungeExit();
      }
    }
    if(this.health.needsCare){this.sick=true;this.mood='sick';}
    if((this.health.critical||(this.health.needsCare&&(this.gymVisit||this.smokingVisit)))&&this.actStation!=='medical')this._go(getStation('medical'));
    if(this.state==='orderingSupply'&&this.care.phase!=='transmitting')this._toIdle();
  }
  // ---- The berth in the wall (bunk-visit.js): the others keep clear of where he really is, not of his place in the aisle,
  // and before he walks back out into it he lets pass whoever is about to go by.
  placeAtBunk(){
    if(this.bunkVisit)this.actor.aside={z:this.bunkVisit.pose.depth,bunk:true};
    else if(this.actor.aside?.bunk)this.actor.aside=null;
    // (on the lounge seat, neither on his way in nor out: his place in the aisle in front of the table is free, for Lucy to
    // walk through. Taken to stand there he held her up while Curtis waited for her to go by, and neither could)
    this.actor.settled=this.isSeatedInLounge()&&!this.loungeEntry&&!this.loungeExit;
    // (the seat beside the visitor, from when he makes for it until he has left it: CatRoutine.makeRoom)
    this.actor.seatX=this.loungeCompanion?.seatX??null;
    // (and wherever he sits on the sofa: her tail keeps clear of him, CatMotion.seatWalls)
    this.actor.sofaX=this.loungeEntry||this.loungeExit||this.isSeatedInLounge()?this.actor.seatX??(getStation('lounge').x-700)*.022:null;
  }
  // Before he sits down beside the visitor he waits, standing there, until Lucy has made room for him; for 10 s at most.
  waitsForLucy(entry,dt){
    const m=this.catRoutine?.motion;
    if(!entry.companion||entry.age>0||!m?.onSofa||Math.abs((m.x-700)*.022-this.loungeCompanion.seatX)>=SOFA_ROOM)return false;
    entry.waited=(entry.waited??0)+dt;return entry.waited<10;
  }
  bunkLaneClear(){
    // (coming: somebody who walks towards him gets as far as this in the time he takes to walk out)
    const at=worldActor(this.actor),seconds=BUNK_PHASE_SECONDS.departing,coming=(who,speed)=>{const s=who.step;return s?.kind==='walk'&&s.to&&(s.to.x-who.position.x)*(at.x-who.position.x)>0?speed*seconds:0;};
    const near=(p,reach)=>Boolean(p)&&Math.abs(p.y-at.y)<1.4&&p.z>at.z&&Math.abs(p.x-at.x)<reach;
    const droid=this.droidRoutine,visitor=droid?.visitor,cat=this.catRoutine?.motion;
    return !(droid&&!droid.disabled&&!droid.docked&&near(droid.position,1.2+coming(droid,DROID_GAIT.speed*DROID_PACE)))&&!(visitor?.active&&near(visitor.trafficPosition??visitor.position,1.2+coming(visitor,CREW_WALK_SPEED*.022)))&&
      !(cat&&!cat.hidden&&!cat.onSofa&&near(worldCat(cat),.7));
  }
  // ---- The pilot's chair on LEVEL 1 (console-visit.js): he sits down in it to order supplies or to read a message, does
  // that once he sits at the keys, and gets up before anything else.
  sitAtConsole(seated){
    const visit=this.consoleVisit=new ConsoleVisit({chair:this.consoleChair.yaw,seated:()=>visit.task?.(),clear:()=>this.consoleLaneClear(),
      exited:()=>{this.consoleVisit=null;this.actor.aside=null;this._toIdle();this.finishDeparture();}});
    visit.task=seated;
    this.state='sittingAtConsole';this.actKey='perform';this.actStation='console';
  }
  leaveConsole(){
    this.consoleVisit.requestExit();this.recoverNeed=null;
    this.state='leavingConsole';this.actKey='perform';this.actStation='console';this.actor.setSymbol('');
  }
  // Behind the chair he turns out into the lane the robot and the visitor use: not into them.
  consoleLaneClear(){
    const deck=(870-FLOORS[CONSOLE_PASSAGE.floor].y)*.016,near=(p,reach)=>Boolean(p)&&Math.abs(p.y-deck)<1.4&&p.z>.95&&Math.abs(p.x-CONSOLE_PASSAGE.x)<reach;
    const droid=this.droidRoutine,visitor=droid?.visitor;
    return !(droid&&!droid.disabled&&!droid.docked&&near(droid.position,CONSOLE_PASSAGE.halfWidth+.70))&&!(visitor?.active&&near(visitor.trafficPosition??visitor.position,2.2));
  }
  updateConsole(dt,visit){
    if(visit&&this.consoleVisit===visit){
      visit.update(dt);
      if(this.consoleVisit===visit)this.actor.aside={z:visit.pose.z,clear:visit.aside};
    }
    const away=this.actor.floor===CONSOLE_PASSAGE.floor&&Math.abs(this.actor.y-FLOORS[CONSOLE_PASSAGE.floor].y)<20?Math.abs((this.actor.x-700)*.022-CONSOLE_PASSAGE.x):Infinity;
    this.consoleChair.update(dt,this.consoleVisit,away);
  }
  // (the 2D brain draws these from Math.random: the cabin draws them again from its own random,
  // so that a run with a seeded random is reproducible; where that is Math.random, as on the
  // page, the 2D brain's draw stands)
  get ownRandom(){return this.random!==Math.random;}
  _toIdle(){
    if(this.consoleVisit){this.leaveConsole();return;}
    super._toIdle();if(this.ownRandom)this.idleDelay=1.4+this.random()*2.4;
  }
  _setWant(kind,...rest){return super._setWant(this.ownRandom&&['play','social'].includes(kind)?(this.random()<.5?'play':'social'):kind,...rest);}
  _maybeWant(){
    if(this.health.urgent){this._go(getStation('medical'));return;}
    if(this.chooseHatchRepair())return;
    if(this.groomingQueued)return;
    if(this.care.depleted&&!this.care.delivery){this.requestSupplies();return;}
    if(this.care.delivery)return;
    super._maybeWant();
  }
  _choose(){
    if(this.health.urgent){this._go(getStation('medical'));return;}
    if(this.chooseHatchRepair())return;
    if(this.groomingQueued)return;
    if(['goingToSupplyConsole','orderingSupply'].includes(this.state))return;
    if(this.plants.ready&&this.care.supplies.food<this.care.capacity.food&&Math.min(...Object.values(this.needs))>30&&!this.health.needsCare){this._go(getStation('plant'));return;}
    const ready=!this.health.needsCare&&this.needs.energy>30&&this.needs.thirst>25&&this.needs.hunger>25&&this.needs.hygiene>25&&this.needs.bladder>25;
    if(ready&&this.hairGrowth.due){this.requestGrooming();return;}
    if(ready&&this.exercise<48&&(this.exercise<25||this.exercise<=Math.min(...Object.values(this.needs)))){this._go(getStation('gym'));return;}
    if(ready&&this.smokingClock.due&&Math.min(...Object.values(this.needs))>45&&this.exercise>=48){
      if(this.random()<.5){this.nextLeisure='smoking';this._go(getStation('lounge'));}else this._go(getStation('smoking'));return;
    }
    if(Math.min(...Object.values(this.needs))>CABIN_PACE.autonomousNeedThreshold&&this.exercise>=48){
      // (nothing to do: he does not stand about where the robot has to get past the chairs)
      if(!this.actor.busy&&this.actor.y===FLOORS[this.actor.floor].y&&inConsolePassage(this.actor.floor,(this.actor.x-700)*.022))
        this.actor.goTo({floor:this.actor.floor,x:700+(CONSOLE_PASSAGE.x+CONSOLE_PASSAGE.halfWidth+.05)/.022});
      this.idleT=0;return;
    }
    super._choose();
  }
  _usable(station){return station.id!=='stereo'&&!(station.id==='gym'&&this.health.needsCare)&&super._usable(station);}
  chooseHatchRepair(){
    if(!this.environment.fault||this.hatchRepair)return false;
    if(this.health.needsCare){this._go(getStation('medical'));return true;}
    if(Math.min(this.needs.energy,this.needs.hunger,this.needs.thirst,this.needs.bladder)<20)return false;
    this._go(getStation(this.environment.fault.serviceStation??this.environment.fault.id));return true;
  }
  _go(station){
    station=getStation(station?.id);if(!station)return false;
    if(this.environment.fault&&station.id==='eva')station=getStation('airlock');
    if(station.id===this.cur?.id&&this.hatchRepair)return true;
    if(station.id==='smoking'&&this.actStation==='smoking')return true;
    if(station.id==='grooming'&&(this.actStation==='grooming'||this.groomingQueued))return true;
    this.cancelQueuedGrooming();
    // (while a harvest waits for the robot at the galley, the robot holds its hand-over: an
    // order then waits for the delivery, see deferDeparture, and does not take the robot's turn)
    if(!this.harvestDelivery&&this.droidRoutine?.reserveForCrew(station.id,()=>{this.groomingQueued=false;this._go(station);})){this.groomingQueued=station.id==='grooming';return true;}
    if(station.id==='medical'&&this.state==='performing'&&this.cur?.id==='medical')return true;
    if(this.deferDeparture(()=>this._go(station)))return true;
    this.loungeCompanion=null;this.companionApproach=false;
    if(station.id!=='lounge')this.nextLeisure=null;
    if(station.id==='medical'&&this.actStation==='medical'&&!this.reclineExit)return true;
    if((this.health.critical&&station.id!=='medical')||(this.health.needsCare&&['gym','smoking'].includes(station.id))){
      this.scene.obsUI?.healthEvent?.({type:'restricted',stage:this.health.stage,kind:this.health.condition.kind});
      if(this.actStation!=='medical')this._go(getStation('medical'));return false;
    }
    this.health.cancelTreatment();
    this.gamePending=false;
    this.care.cancel();this.want=null;this.scene.obsUI?.hideWant();
    this.cur=station;this.recoverNeed=null;this.state='goingTo';
    this.actKey='going';this.actStation=station.id;this.actor.setSymbol('');
    this.actor.goTo(station.id==='lounge'?{floor:station.floor,x:loungeApproachX()}:station,()=>this._startPerform(station));
    return true;
  }
  _startPerform(station,seated=false){
    if(station.id===(this.environment.fault?.serviceStation??this.environment.fault?.id)){
      this.cur=station;this.state='repairingHatch';this.actKey='perform';this.actStation=station.id;this.recoverNeed=null;
      this.hatchRepair=new HatchRepairVisit(this.environment.fault.serial,{hatch:station.id==='airlock'?'outer':'inner'});return;
    }
    if(station.id==='smoking'){
      this.cur=station;this.state='smoking';this.actKey='perform';this.actStation='smoking';this.recoverNeed=null;
      this.smokingVisit=new SmokingVisit();return;
    }
    if(station.id==='grooming'){
      this.cur=station;this.state='grooming';this.actKey='perform';this.actStation='grooming';this.recoverNeed=null;
      this.grooming=new GroomingVisit(this.hairGrowth.progress);return;
    }
    if(station.id==='bunk'&&!this.bunkVisit){
      this.cur=station;this.state='enteringBunk';this.actKey='perform';this.actStation='bunk';this.recoverNeed=null;
      this.bunkVisit=new BunkVisit({
        entered:()=>super._startPerform(station),clear:()=>this.bunkLaneClear(),
        exited:()=>{this.bunkVisit=null;this.placeAtBunk();super._endPerform();this.finishDeparture();}
      });return;
    }
    const enteringLounge=station.id==='lounge'&&!seated&&!this.isSeatedInLounge();
    if(enteringLounge){
      const peer=this.droidRoutine?.visitor;
      if(!this.gamePending&&loungeCompanionAvailable(peer)){
        this.loungeCompanion??={peer,seatX:peer.position.x+LOUNGE_COMPANION_GAP,age:0,weight:0,talk:this.loungeTalks.next()};
      }else this.loungeCompanion=null;
      const x=this.loungeCompanion?loungeActorX(this.loungeCompanion.seatX):loungeApproachX();
      // Finish the normal avoidance route, then enter directly beside Curtis.
      if((this.loungeCompanion||this.companionApproach)&&Math.abs(this.actor.x-x)>.01){
        this.companionApproach=true;
        this.actor.goTo({floor:station.floor,x,loungeAccess:true},()=>this._startPerform(station));return;
      }
    }
    this.companionApproach=false;
    if(station.id==='gym'&&!this.gymVisit){
      this.cur=station;this.state='mountingGym';this.actKey='perform';this.actStation='gym';this.recoverNeed=null;
      this.gymVisit=new GymVisit({pedalTime:this.gymPedalTime??0,
        entered:()=>super._startPerform({...station,need:null}),
        exited:()=>{this.gymPedalTime=this.gymVisit.pedalTime;this.gymVisit=null;super._endPerform();this.finishDeparture();}
      });return;
    }
    if(station.id==='lounge'&&!this.gamePending){
      const options=['tablet','music',...(this.catRoutine?.canPlayLounge()?['cat']:[]),...(this.smokingClock.due&&!this.health.needsCare?['smoking']:[])].filter(mode=>mode!==this.lastLeisure);
      this.leisure=this.loungeCompanion?'conversation':this.nextLeisure??options[Math.floor(this.random()*options.length)];this.nextLeisure=null;this.lastLeisure=this.leisure;
      station={...station,dur:this.leisure==='smoking'?(LOUNGE_SMOKING_SECONDS+1)*1000:this.leisure==='cat'?40000:['tablet','conversation'].includes(this.leisure)?32000:36000};this.cur=station;
      if(Math.min(this.needs.hunger,this.needs.thirst,this.needs.energy,this.needs.hygiene,this.needs.bladder)<45)station.dur=8000;
      if(this.loungeCompanion)station.dur=Math.max(station.dur,(talkEnds(this.loungeCompanion.talk)+2.5)*1000); // (what they have begun they finish)
    }
    if(['shower','toilet'].includes(station.id)&&!this.bathroom){
      this.state='enteringBathroom';this.actKey='perform';
      this.bathroom=new BathroomVisit(station.id,{
        entered:()=>super._startPerform(station),
        exited:()=>{this.bathroom=null;super._endPerform();this.finishDeparture();}
      });return;
    }
    if(this.gamePending&&station.id==='lounge'&&!enteringLounge){
      this.gamePending=false;this.state='playingGame';this.actKey='perform';this.actStation='lounge';this.cur=station;
      this.actor.setSymbol('');this.scene.obsUI?.openGame?.(this.gameKind);return;
    }
    if(station.supply&&!this.care.take(station.supply)){
      this.cur=null;this._toIdle();this.requestSupplies();return;
    }
    // The shared brain owns six needs; exercise is maintained only in the 3D cabin.
    if(station.id==='medical'){
      station={...station,dur:medicalDuration(this.health.duration)*1000};this.cur=station;this.health.beginTreatment();
      this.medicalSample=medicalReadings(this.needs,this.health);
    }
    // Stepping up to the shelf or the counter and back takes its own time (station-step.js).
    const wrap=stationWrap(station.id);
    if(wrap){station={...station,dur:station.dur+(wrap.lead+wrap.tail)*1000};this.cur=station;}
    super._startPerform(station.id==='gym'?{...station,need:null}:station);
    if(enteringLounge){this.cur=station;this.loungeEntry={age:0,...(this.loungeCompanion?{companion:true,transitionSeconds:LOUNGE_COMPANION_SECONDS}:{})};this.state='enteringLounge';}
    else if(station.id==='lounge'&&this.leisure==='smoking')this.smokingVisit=new SmokingVisit({seated:true});
    else if(station.id==='lounge'&&this.leisure==='cat')this.catRoutine.inviteLounge(this);
    if(['eva','airlock','innerHatch'].includes(station.id))this.scene.obsUI?.inspectEVA?.(station.id);
  }
  // In the opening nobody is woken before his time, neither in the dark nor while the lamps come up: orders wait.
  get sleepsOn(){return Boolean(this.openingWake&&this.bunkVisit&&!this.bunkVisit.exitRequested);}
  _endPerform(){
    if(this.sleepsOn)return;
    if(this.hatchRepair){this.hatchRepair.requestExit();return;}
    if(this.smokingVisit){this.smokingVisit.requestExit();return;}
    if(this.bunkVisit){this.state='leavingBunk';this.recoverNeed=null;this.bunkVisit.requestExit();return;}
    if(this.loungeEntry){this.afterActivity??=()=>{};return;}
    if(this.gymVisit){this.state='leavingGym';this.recoverNeed=null;this.gymVisit.requestExit();return;}
    if(this.cur?.id==='lounge'){this.beginLoungeExit();return;}
    if(this.cur?.id==='plant'&&this.plantAborted)this.plantAborted=false;
    else if(this.cur?.id==='plant'){
      const count=this.plants.harvest(this.care);this.plants.tend();
      this.scene.obsUI?.plantResult?.(count);
      if(count){
        this.harvestDelivery={phase:'pickup',age:0,count,deposited:false};
        this.state='harvestDelivery';this.recoverNeed=null;return;
      }
    }
    if(this.bathroom){this.state='leavingBathroom';this.recoverNeed=null;this.bathroom.requestExit();return;}
    if(this.cur?.id==='medical'){
      const treated=this.health.finishTreatment();
      this.lastMedicalReport=treated?{...medicalReadings(this.needs,this.health),treated:true}:{...this.medicalSample};
      this.scene.obsUI?.medicalResult?.(this.lastMedicalReport);
    }
    super._endPerform();
    this.finishDeparture();
  }
  deferDeparture(callback){
    if(this.sleepsOn){this.afterActivity=callback;return true;}
    this.cancelQueuedGrooming();
    if(this.hatchRepair){this.afterActivity=callback;this.hatchRepair.requestExit();return true;}
    if(this.smokingVisit){this.afterActivity=callback;this.smokingVisit.requestExit();return true;}
    if(this.loungeStow){this.afterActivity=callback;this.loungeStow.next='exit';this.gamePending=false;return true;}
    if(this.harvestDelivery){this.afterActivity=callback;return true;}
    if(this.consoleVisit){
      // (an order not yet sent is dropped at once; he gets up before he goes)
      this.care.cancel();this.afterActivity=callback;this.leaveConsole();return true;
    }
    if(this.grooming){this.afterActivity=callback;return true;}
    if(this.bunkVisit){this.afterActivity=callback;this.state='leavingBunk';this.recoverNeed=null;this.bunkVisit.requestExit();return true;}
    if(this.loungeEntry){this.afterActivity=callback;return true;}
    if(this.reclineExit){this.afterActivity=callback;return true;}
    if(this.state==='performing'&&['bunk','medical'].includes(this.cur?.id)){
      const time=this.curDurSec-this.performT;
      this.reclineExit={id:this.cur.id,age:0,actionTime:time,progress:reclineProgress(time,this.curDurSec)};
      if(this.cur.id==='medical'){
        const entryTime=medicalEntryTime(time,this.curDurSec);
        Object.assign(this.reclineExit,{entryTime,actionDuration:this.curDurSec,duration:entryTime});
      }
      this.afterActivity=callback;this.state='leavingRecline';this.recoverNeed=null;this.health.cancelTreatment();return true;
    }
    if(this.gymVisit){this.afterActivity=callback;this.state='leavingGym';this.recoverNeed=null;this.gymVisit.requestExit();return true;}
    if(this.loungeExit||this.isSeatedInLounge()){
      this.afterActivity=callback;this.beginLoungeExit();return true;
    }
    // (at the counter or the shelf he first steps back into the aisle)
    if(!this.bathroom&&!(this.state==='performing'&&['galley','hydro','plant'].includes(this.cur?.id)))return false;
    this.afterActivity=callback;
    // (work at the shelf is broken off: nothing is harvested, and he only steps back)
    // (from wherever he is on the way to the shelf: only as long as it takes to walk that back)
    if(this.cur?.id==='plant'){this.plantAborted=true;this.performT=Math.min(this.performT,stationVisit('plant',this.curDurSec-this.performT,this.curDurSec).walked);}
    if(this.bathroom){this.state='leavingBathroom';this.recoverNeed=null;this.bathroom.requestExit();}
    return true;
  }
  // The clock of the work at a station ({time, duration} in seconds). At the shelf and the
  // counters a visit also has the turn and the steps up to the fitting and back around it.
  get workClock(){
    const duration=this.curDurSec,time=duration-this.performT,visit=this.state==='performing'&&Number.isFinite(time)?stationVisit(this.cur?.id,time,duration):null;
    return visit?{time:visit.time,duration:visit.duration}:{time,duration};
  }
  finishDeparture(){const callback=this.afterActivity;this.afterActivity=null;callback?.();}
  deliverHarvest(){
    if(!this.harvestDelivery)return;
    const go=()=>{
      if(!this.harvestDelivery)return;
      this.harvestDelivery.phase='carrying';this.actKey='going';this.actStation='galley';
      // Put the greens on the clear right-hand preparation counter, not the hob.
      this.actor.goTo({floor:2,x:(-10.0/.022)+700},()=>{
        if(!this.harvestDelivery)return;
        this.harvestDelivery.phase='placing';this.harvestDelivery.age=0;
        this.actKey='perform';this.actStation='galley';
      });
    };
    if(this.droidRoutine?.reserveForCrew('galley',go)){this.harvestDelivery.phase='waiting';return;}
    go();
  }
  requestGrooming(){
    if(this.health.critical){this._go(getStation('medical'));return false;}
    return this._go(getStation('grooming'));
  }
  cancelQueuedGrooming(){if(this.groomingQueued){this.groomingQueued=false;if(this.droidRoutine)this.droidRoutine.crewRequest=null;}}
  beginLoungeExit(){
    if(this.loungeStow){this.loungeStow.next='exit';return;}
    if(this.leisure&&this.leisure!=='conversation'){this.beginLoungeStow('exit');return;}
    if(!this.loungeExit)this.loungeExit={age:0,leisure:this.leisure,actionTime:Math.max(0,(this.curDurSec??0)-(this.performT??0)),duration:this.curDurSec??32,...(this.loungeCompanion?{companion:true,transitionSeconds:LOUNGE_COMPANION_SECONDS,conversation:{age:this.loungeCompanion.age,weight:this.loungeCompanion.weight,talk:this.loungeCompanion.talk},seatedYaw:.15+(-.32-.15)*this.loungeCompanion.weight}:{})};
    this.state='leavingLounge';this.actKey='perform';this.actStation='lounge';this.recoverNeed=null;
  }
  beginLoungeStow(next){
    this.loungeStow={age:0,next,leisure:this.leisure,actionTime:Math.max(0,this.curDurSec-this.performT)};
    this.state='stowingLounge';this.actKey='perform';this.actStation='lounge';this.recoverNeed=null;
  }
  requestSupplies(){
    // sitting at the keys, or about to: from where he sits
    if(this.consoleVisit&&!this.consoleVisit.exiting&&!this.health.critical){
      if(!this.care.request())return false;
      this.gamePending=false;this.want=null;this.scene.obsUI?.hideWant();this.actor.setSymbol('');
      const order=()=>this.transmitOrder(),visit=this.consoleVisit;
      if(visit.atDesk)order();else visit.task=order;
      return true;
    }
    if(this.deferDeparture(()=>this.requestSupplies()))return true;
    if(this.health.critical){this._go(getStation('medical'));return false;}
    if(!this.care.request())return false;
    this.health.cancelTreatment();
    this.gamePending=false;
    this.want=null;this.scene.obsUI?.hideWant();this.recoverNeed=null;this.cur=null;
    this.state='goingToSupplyConsole';this.actKey='going';this.actStation='console';this.actor.setSymbol('');
    this.actor.goTo(getStation('console'),()=>{
      if(this.care.phase==='queued')this.sitAtConsole(()=>this.transmitOrder());else this._toIdle();
    });
    return true;
  }
  transmitOrder(){
    if(!this.care.transmit()){this._toIdle();return;}
    this.state='orderingSupply';this.actKey='reading';this.actStation='console';
  }
  requestCommand(){
    if(['goingToSupplyConsole','orderingSupply','goingToConsole','reading'].includes(this.state)||this.isCalling())return false;
    // (about to sit down for one or the other: that first)
    if(this.consoleVisit&&!this.consoleVisit.exiting)return false;
    if(this.deferDeparture(()=>this.requestCommand()))return true;
    if(this.health.critical){this._go(getStation('medical'));return false;}
    this.health.cancelTreatment();
    this.gamePending=false;
    this.state='goingToConsole';this.actKey='going';this.actStation='console';this.actor.setSymbol('');
    this.actor.goTo(getStation('console'),()=>this.sitAtConsole(()=>{
      this.state='reading';this.performT=10;this.actKey='reading';this.actStation=null;
    }));
    return true;
  }
  requestGame(kind=null){
    if(this.gamePending||this.state==='playingGame')return false;
    if(this.loungeCompanion&&this.deferDeparture(()=>this.requestGame(kind)))return true;
    if(this.smokingVisit){this.afterActivity=()=>this.requestGame(kind);this.smokingVisit.requestExit();return true;}
    if(!this.isSeatedInLounge()&&this.deferDeparture(()=>this.requestGame(kind)))return true;
    if(this.health.urgent){this.scene.obsUI?.healthEvent?.({type:'restricted',kind:this.health.condition.kind,stage:this.health.stage});this._go(getStation('medical'));return false;}
    this.gameKind=['chess','poker','reversi'].includes(kind)?kind:null;
    if(this.isSeatedInLounge()){
      this.gamePending=true;this.recoverNeed=null;this.want=null;this.socialT=0;this.wantCoolT=30;
      this.scene.obsUI?.hideWant();
      if(this.leisure)this.beginLoungeStow('game');else this._startPerform(getStation('lounge'),true);return true;
    }
    this._go(getStation('lounge'));this.gamePending=true;this.socialT=0;this.wantCoolT=30;return true;
  }
  isSeatedInLounge(){return this.state==='performing'&&this.cur?.id==='lounge'&&!this.actor.busy;}
  clickLounge(){
    if(this.loungeStow||this.loungeExit||this.loungeEntry)return 'pending';
    if(this.isSeatedInLounge())return this.requestGame()?'chess':'blocked';
    if(this.gamePending||this.state==='playingGame')return 'pending';
    if(this.state==='goingTo'&&this.cur?.id==='lounge')return 'moving';
    return this._go(getStation('lounge'))?'relax':'blocked';
  }
  finishGame(){
    if(this.state!=='playingGame')return;
    this.leisure=null;this.actor.setSymbol('');this.wantCoolT=30;this.beginLoungeExit();
  }
  acknowledge(){
    if(this.isCalling()&&this.want?.kind==='play'){
      if(!this.requestGame())return this.health.urgent?words('今は先に手当てを受けたい。','I need treatment first.'):words('ラウンジで会おう。','I will meet you in the lounge.');
      this.rapport=Math.min(100,this.rapport+10);
      return words('ラウンジで遊ぼう。何にするか選んでくれ。','Let’s play in the lounge. Pick a game.');
    }
    return super.acknowledge();
  }
  declineGame(){
    if(this.want?.kind!=='play')return;
    this.want=null;this.actor.onArrive=null;this.scene.obsUI?.hideWant();this.wantCoolT=30;this._toIdle();
    return words('わかった。また今度にしよう。','All right. Another time.');
  }
  handleChat(text){
    if(/医療|医務|診察|健診|検診|健康診断|治療|手当|体調.*(?:調べ|確認)|medical|medbay|sickbay|check.?up|treat|first.?aid/i.test(text)){
      this._go(getStation('medical'));return this.health.needsCare?words('医療区画で手当てを受けてくる。','I will get treatment in the medical bay.'):words('医療区画で健診を受けてくる。','I will run a checkup in the medical bay.');
    }
    if(this.health.critical){this._go(getStation('medical'));return words('先に医療区画へ行く。もう作業を続けられない。','I need medical care first. I cannot keep working.');}
    if(/一服|喫煙|たばこ|タバコ|煙草|\bsmok(?:e|ing)\b|cigarette/i.test(text)){
      if(/ラウンジ|lounge/i.test(text)||this.isSeatedInLounge()){
        if(this.health.needsCare){this._go(getStation('medical'));return words('先に医療区画で手当てを受けてくる。','I will get treatment first.');}
        if(this.smokingVisit?.seated)return words('ラウンジで一服している。','I am taking a smoke break in the lounge.');
        this.nextLeisure='smoking';this._go(getStation('lounge'));
        return words('ラウンジの灰皿で一服してくる。','I will take a smoke break at the lounge ashtray.');
      }
      const accepted=this._go(getStation('smoking'));
      return accepted?words('シャワー左の灰皿で一服してくる。','I will take a smoke break by the ashtray beside the shower.'):words('先に医療区画で手当てを受けてくる。','I will get treatment first.');
    }
    if(/散髪|バリカン|髭剃|ひげ剃|髪を切|髪を刈|haircut|shave|grooming/i.test(text)){
      this.requestGrooming();return words('2階の洗面台で髪と髭を整えてくる。','I will cut my hair and trim my beard at the washbasin on the second deck.');
    }
    if(/野菜|菜園|栽培|収穫|プラント|plant|harvest|garden|vegetable/i.test(text)){
      this._go(getStation('plant'));return words('栽培棚を見てくる。育った野菜は収穫しよう。','I will check the plants and harvest any mature greens.');
    }
    if(/music|音楽|曲|レコード|stereo|オーディオ|tune/i.test(text)){
      this.nextLeisure='music';this._go(getStation('lounge'));
      return words('ヘッドホンで少し聴いてくる。','I will listen on my headphones for a while.');
    }
    if(/修理|故障|環境異常|ロック.*(?:確認|点検)|repair|fix (?:the )?(?:door|hatch)/i.test(text)){
      this._go(getStation('airlock'));
      return words('漏れが続いている。奥の船外ハッチを修理してくる。','The leak is still active. I will repair the outer hatch inside the suit bay.');
    }
    if(/内扉|船内ハッチ|左.*ハッチ|inner (?:hatch|door)|cabin hatch/i.test(text)){
      this._go(getStation('innerHatch'));return words('船内側のハッチを点検してくる。','I will inspect the inner hatch.');
    }
    if(/エアロック|船外|外へ出|airlock|spacewalk/i.test(text)){
      this._go(getStation('airlock'));return words('船外ハッチの閉鎖状態を見てくる。','I will check the EVA hatch seals.');
    }
    if(/宇宙服|スーツ|ラック|spacesuit|suit rack|\beva\b/i.test(text)){
      this._go(getStation('eva'));return words('宇宙服のラックを点検してくる。','I will check the suit rack.');
    }
    if(isChessRequest(text)){
      if(!this.requestGame(requestedGame(text)))return this.health.urgent?words('今は先に手当てを受けたい。','I need treatment first.'):words('ラウンジで会おう。','I will meet you in the lounge.');
      return words('一局やろう。ラウンジへ行くよ。','Let’s play a round. I will head to the lounge.');
    }
    if(/運動|ジム|筋トレ|トレーニング|エアロバイク|exercise|work\s?out|gym|cycling/i.test(text)){
      if(!this._go(getStation('gym')))return words('運動は控えて、先に手当てを受ける。','I will skip exercise and get treatment first.');
      return words('少し身体を動かしてくる。','I will get some exercise.');
    }
    if(this.cur?.id==='gym'&&/what are you doing|what're you|なにして|何して/i.test(text))return words('エアロバイクを漕いでいる。','I am using the exercise bike.');
    if(/補給|配送|物資|配達|resupply|deliver|supplies/i.test(text)){
      if(this.requestSupplies())return words('コンソールから配送を頼んでくる。','I will order supplies at the console.');
      return this.care.delivery?words('配送は手配中だ。','The delivery is already being arranged.'):words('備蓄はまだ十分にある。','The reserves are full.');
    }
    for(const [pattern,type]of [[/eat|food|hungry|食べ|食事|腹|めし|ごはん/i,'food'],[/drink|water|thirst|水|喉|のど/i,'water']]){
      if(pattern.test(text)&&!this.care.has(type)){
        if(this.requestSupplies())return words('在庫が切れている。コンソールから配送を頼んでくる。','We are out. I will order supplies at the console.');
        return words('補給便を待っている。届いたら用意しよう。','The shipment is on its way. We can have some when it arrives.');
      }
    }
    return super.handleChat(text);
  }
}
