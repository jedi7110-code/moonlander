// Whole-cabin soak in the production configuration (obs/src/obs/main.js:58-64, 386-388, 478-481):
// CabinStairs({right:true}), CrewMotion({planned:true}), CurtisRoutine({planned:true}),
// CatRoutine(care,{turns:true,mouseChase:true}), DroidRoutine, CabinBrain, AirlockPassage, with
// the same per-tick order. Math.random is replaced by a seeded LCG so a run is reproducible.
//
// usage (from obs/): node docs/motion-invariants/droid-curtis-soak.mjs . <seeds, e.g. 1-16> <minutes> [json]
// (obs/docs/motion-invariants/droid-curtis.md, section (d), lists the results)
// Reports per seed: the longest continuous wait of each agent, the longest Curtis visit, the
// longest time Curtis/Milo stood still while they had somewhere to go, and the closest approaches.
import path from 'node:path';
const root=path.resolve(process.argv[2]??'.'),R=root+'/src/obs/';
const spec=process.argv[3]??'1-16',minutes=Number(process.argv[4]??30),asJson=process.argv[5]==='json';
const seeds=spec.includes('-')?(([a,b])=>Array.from({length:b-a+1},(_,i)=>a+i))(spec.split('-').map(Number)):spec.split(',').map(Number);
const {CrewMotion,Supplies,CatRoutine,advanceCabinTraffic}=await import(R+'state.js');
const {CabinStairs,cabinBodies}=await import(R+'stair-traffic.js');
const {worldActor,worldCat}=await import(R+'curtis-traffic.js');
const {CabinBrain}=await import(R+'brain.js');
const {DroidRoutine}=await import(R+'droid-routine.js');
const {CurtisRoutine}=await import(R+'curtis-routine.js');
const {AirlockPassage}=await import(R+'airlock.js');
const {loungeWorldPose}=await import(R+'lounge-conversation.js');
const {CABIN_AISLE}=await import(R+'layout.js');

const results=[];
for(const seed of seeds){
  let rng=(seed*2654435761)>>>0;const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const original=Math.random;Math.random=random;
  const out={seed,visits:0,exception:null};
  try{
    const care=new Supplies(),stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true}),cat=new CatRoutine(care,{turns:true,mouseChase:true});
    actor.stairs=stairs;cat.motion.stairs=stairs;
    const scene={time:{delayedCall(){}},sound:{add:()=>({play(){},once(){},destroy(){}})},obsUI:new Proxy({},{get:()=>()=>{}})};
    const brain=new CabinBrain(scene,actor,{care,name:'MILO'}),airlock=new AirlockPassage();
    const crewDepth=a=>brain.smokingVisit?.pose?.depth??worldActor(a).z;
    const droid=new DroidRoutine({care,brain,actor,cat});droid.stairs=stairs;brain.droidRoutine=droid;
    const curtis=new CurtisRoutine({planned:true});curtis.ready=true;curtis.stairs=stairs;
    stairs.bodies=cabinBodies({actor,droid,catMotion:cat.motion,curtis,crewDepth});
    droid.visitor=curtis;cat.motion.visitor=curtis;brain.catRoutine=cat;brain.beginWakeUp();
    const dt=1/60,run={},max=(k,v,at)=>{if(v>(out[k]?.v??-Infinity))out[k]={v:+v.toFixed(3),at};},min=(k,v,at)=>{if(v<(out[k]?.v??Infinity))out[k]={v:+v.toFixed(4),at};};
    const hold=(k,on,t)=>{run[k]=on?(run[k]??0)+dt:0;if(on)max(k,run[k],+t.toFixed(2));};
    let visitStart=null,lastCurtis=null,lastMilo=null;
    for(let i=0;i<minutes*3600;i++){
      const t=i*dt;
      stairs.update(dt);care.update(dt);airlock.update(dt,actor,brain.environment);
      curtis.update(dt,{actor,droid,cat,brain});
      // the view's figure turns toward where he faces at a person's pace and reports it (CurtisView
      // sets viewYaw; emulated as in obs-curtis-walk.test.js), so turns on the spot take their time
      {const y=curtis.viewYaw??curtis.yaw,d=Math.atan2(Math.sin(curtis.yaw-y),Math.cos(curtis.yaw-y));curtis.viewYaw=curtis.active?y+Math.sign(d)*Math.min(Math.abs(d),3*dt):null;}
      actor.waitingForVisitor=curtis.blocksCrew(actor,dt);
      actor.waitingForDroid=droid.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt,droid);brain.update(dt);droid.update(dt);
      // waits (continuous seconds)
      hold('curtisWait',curtis.active&&curtis.waiting,t);
      hold('droidWait',droid.waiting,t);
      hold('miloWait',Boolean(actor.waitingForVisitor||actor.waitingForDroid||actor.waitingForCat||actor.waitingForStairs||actor.stairWaiting),t);
      hold('mutualCurtisMilo',curtis.waiting&&actor.waitingForVisitor,t);
      const m=cat.motion;
      hold('catWait',Boolean(m.waitingForCrew||m.waitingForDroid||(m.visitorHold??0)>0),t);
      // progress: standing still while there is somewhere to walk to
      const cp=curtis.trafficPosition,walkHead=curtis.active&&['walk','stairs'].includes(curtis.step?.kind);
      hold('curtisStill',walkHead&&lastCurtis&&Math.hypot(cp.x-lastCurtis.x,cp.y-lastCurtis.y,cp.z-lastCurtis.z)<1e-9,t);
      lastCurtis=cp;
      // Milo where he really is: the lounge pose while he settles, sits or stows there (as
      // curtis-routine.js measures him), the smoking ledge depth while he smokes
      const mp={...worldActor(actor),z:crewDepth(actor)};
      if((brain.loungeEntry||brain.loungeExit||brain.loungeStow||brain.actStation==='lounge')&&!actor.busy){const q=loungeWorldPose(brain);mp.x=q.x;mp.z=q.z;}
      hold('miloStill',actor.busy&&!actor.onStairTrip?.()&&lastMilo&&Math.hypot(mp.x-lastMilo.x,mp.y-lastMilo.y,mp.z-lastMilo.z)<1e-9,t);
      lastMilo=mp;
      // visits
      if(curtis.active&&visitStart===null)visitStart=t;
      if(!curtis.active&&visitStart!==null){max('visitSeconds',t-visitStart,+visitStart.toFixed(1));visitStart=null;}
      // close approaches (horizontal, same deck, both on the cabin floor)
      const cs=curtis.step?.kind,curtisFree=curtis.active&&!['sit','relax','stand','climb','stairs'].includes(cs);
      const miloFree=!actor.climbing&&!actor.onStairTrip?.()&&!brain.loungeEntry&&!brain.loungeExit&&!brain.isSeatedInLounge?.();
      if(curtisFree&&miloFree&&Math.abs(cp.y-mp.y)<1.4)min('curtisMilo',Math.hypot(cp.x-mp.x,cp.z-mp.z),+t.toFixed(2));
      const dp=droid.position,droidFree=!['climb','stairs'].includes(droid.step?.kind);
      if(droid.step?.kind==='walk'&&miloFree&&Math.abs(dp.y-mp.y)<.6)min('droidMiloWalking',Math.hypot(dp.x-mp.x,dp.z-mp.z),+t.toFixed(2));
      // the droid going on after giving up its wait for Milo (droid-routine.js crewWait)
      if(droid.step?.kind==='walk'&&!droid.waiting&&(droid.crewWait??0)>0&&Math.abs(dp.y-mp.y)<.6)min('droidPastMilo',Math.hypot(dp.x-mp.x,dp.z-mp.z),+t.toFixed(2)+' busy='+actor.busy+' x='+mp.x.toFixed(2));
      if(curtisFree&&droidFree&&Math.abs(cp.y-dp.y)<1.4)min('curtisDroid',Math.hypot(cp.x-dp.x,cp.z-dp.z),+t.toFixed(2));
      if(curtisFree&&!m.hidden&&!m.onStairTrip?.()&&!m.portal){const cw=worldCat(m);if(Math.abs(cp.y-cw.y)<1.4)min('curtisCat',Math.hypot(cp.x-cw.x,cp.z-cw.z),+t.toFixed(2));}
      // Curtis on the deck: inside the walkable depth and the passing lane
      if(curtis.active&&cs==='walk'&&Math.abs(cp.x-(-1.88))>.3){max('curtisZ',cp.z,+t.toFixed(2));min('curtisZmin',cp.z,+t.toFixed(2));}
    }
    if(visitStart!==null)max('visitSeconds',minutes*60-visitStart,`open since ${visitStart.toFixed(1)}`);
    out.visits=curtis.visits;
  }catch(error){out.exception=error.stack.split('\n').slice(0,3).join(' | ');}
  finally{Math.random=original;}
  results.push(out);
  if(!asJson)console.log(JSON.stringify(out));
}
if(asJson)console.log(JSON.stringify(results));
const worst=k=>results.reduce((a,r)=>r[k]&&(a===null||r[k].v>a.v)?{...r[k],seed:r.seed}:a,null);
const least=k=>results.reduce((a,r)=>r[k]&&(a===null||r[k].v<a.v)?{...r[k],seed:r.seed}:a,null);
if(!asJson){
  console.log('WORST',JSON.stringify({curtisWait:worst('curtisWait'),curtisStill:worst('curtisStill'),visitSeconds:worst('visitSeconds'),droidWait:worst('droidWait'),miloWait:worst('miloWait'),miloStill:worst('miloStill'),catWait:worst('catWait'),mutual:worst('mutualCurtisMilo'),
    curtisMilo:least('curtisMilo'),droidMiloWalking:least('droidMiloWalking'),curtisDroid:least('curtisDroid'),curtisCat:least('curtisCat'),curtisZ:worst('curtisZ'),curtisZmin:least('curtisZmin'),exceptions:results.filter(r=>r.exception).length}));
}
