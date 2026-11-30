// Whole-cabin soak in the production configuration (obs/src/obs/main.js:58-60, 386-388, 470-484).
// usage: node obs/docs/motion-invariants/cat-mouse-soak.mjs [seeds=1..16] [minutes=30] [src/obs root=this checkout's]
// Prints one JSON line per seed: the longest waits of every agent, close approaches between the
// cat and the others, and violations of the cat/mouse invariants.
const R=process.argv[4]?new URL(process.argv[4].replace(/\/?$/,'/'),'file://'+process.cwd()+'/').href:new URL('../../src/obs/',import.meta.url).href;
const seeds=(process.argv[2]??'1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16').split(',').map(Number),minutes=+(process.argv[3]??30);
const {CrewMotion,Supplies,CatRoutine,advanceCabinTraffic,FLOORS,CAT_WALK_SPEED}=await import(R+'state.js');
const {CurtisRoutine}=await import(R+'curtis-routine.js');
const {DroidRoutine}=await import(R+'droid-routine.js');
const {CabinBrain}=await import(R+'brain.js');
const {CabinStairs,cabinBodies}=await import(R+'stair-traffic.js');
const {worldActor,worldCat}=await import(R+'curtis-traffic.js');
const {CAT_SOFA,LOUNGE_SEAT,CAT_BOWL}=await import(R+'layout.js');
const {RUN_SPEED}=await import(R+'lucy-run-motion.js');
for(const seed of seeds){
  let rng=seed*7919+1;const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const original=Math.random;Math.random=random;
  const care=new Supplies(),stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true}),cat=new CatRoutine(care,{random,turns:true,mouseChase:true});
  actor.stairs=stairs;cat.motion.stairs=stairs;
  const scene={time:{delayedCall(){}},sound:{add:()=>({play(){},once(){},destroy(){}})},obsUI:new Proxy({},{get:()=>()=>{}})};
  const brain=new CabinBrain(scene,actor,{care,random});brain.beginWakeUp();brain.catRoutine=cat;
  const droid=new DroidRoutine({care,brain,actor,cat});droid.stairs=stairs;brain.droidRoutine=droid;
  const curtis=new CurtisRoutine({random,planned:true});curtis.ready=true;curtis.stairs=stairs;
  const crewDepth=a=>brain.smokingVisit?.pose?.depth??worldActor(a).z;
  stairs.bodies=cabinBodies({actor,droid,catMotion:cat.motion,curtis,crewDepth});
  droid.visitor=curtis;cat.motion.visitor=curtis;
  const m=cat.motion,dt=1/60,out={seed,violations:{},waits:{},close:{milo:0,curtis:0,droid:0},minDistance:{milo:Infinity,curtis:Infinity,droid:Infinity},chases:0};
  const note=(k,v)=>{const list=out.violations[k]??=[];if(list.length<3)list.push(v);else list.count=(list.count??3)+1;};
  const run={},wait=(key,on,t)=>{run[key]=on?(run[key]??0)+dt:0;if(run[key]>(out.waits[key]?.s??0))out.waits[key]={s:+run[key].toFixed(2),t:+t.toFixed(2)};};
  let prev={x:m.x,y:m.y,z:m.z},prevYaw=cat.poseYaw,prevTravel=null,stillCat=0,closeState={};
  try{
    for(let i=0;i<minutes*3600;i++){
      const t=i*dt;
      stairs.update(dt);care.update(dt);
      curtis.update(dt,{actor,droid,cat,brain});
      actor.waitingForVisitor=curtis.blocksCrew(actor,dt);actor.waitingForDroid=droid.blocksCrew(actor,dt);
      advanceCabinTraffic(actor,cat,dt,droid);brain.update(dt);droid.update(dt);
      // waits
      wait('milo',Boolean(actor.waitingForCat||actor.waitingForVisitor||actor.waitingForDroid||actor.waitingForStairs||actor.waitingForHatch),t);
      wait('miloForCat',Boolean(actor.waitingForCat),t);
      wait('catForCrewOrDroid',Boolean(m.waitingForCrew||m.waitingForDroid),t);
      wait('catVisitorHold',(m.visitorHold??0)>0,t);
      wait('curtis',Boolean(curtis.waiting),t);
      wait('droid',Boolean(droid.waiting),t);
      const dx=Math.abs(m.x-prev.x)*.022,dy=Math.abs(m.y-prev.y)*.016,dz=Math.abs(m.z-prev.z);
      stillCat=m.busy&&!(dx||dy||dz)&&!m.turn&&!m.hop&&!m.portal&&!cat.bunkWake&&!m.chase?stillCat+dt:0;
      if(stillCat>(out.waits.catStill?.s??0))out.waits.catStill={s:+stillCat.toFixed(2),t:+t.toFixed(2)};
      // close approaches (horizontal distance between body centres on the same level)
      if(!m.hidden){
        const c=worldCat(m);c.y+=m.elevation??0;
        const others={milo:{...worldActor(actor),z:crewDepth(actor)},curtis:curtis.active?curtis.position:null,droid:droid.docked?null:droid.position};
        for(const [k,p]of Object.entries(others)){
          if(!p||Math.abs(p.y-c.y)>.6){closeState[k]=false;continue;}
          const d=Math.hypot(p.x-c.x,p.z-c.z);out.minDistance[k]=Math.min(out.minDistance[k],d);
          const near=d<.3;if(near&&!closeState[k])out.close[k]++;closeState[k]=near;
        }
      }
      // invariants (CM-02, -03, -04, -05, -06, -08, -09, -10, -11, -12, -13, -14, -15, -27, -29)
      const tag=`t=${t.toFixed(2)}`;
      if(!cat.bunkWake&&dx>RUN_SPEED*dt+1e-6)note('CM-02 dx',`${tag} ${dx.toFixed(4)}`);
      if(!cat.bunkWake&&(dz>.06+1e-9||dy>.06+1e-9))note('CM-02 dyz',`${tag} ${dy.toFixed(4)} ${dz.toFixed(4)}`);
      const yaw=cat.poseYaw;if(m.turns&&!cat.bunkWake&&prevYaw!=null&&yaw!=null&&Math.abs(Math.atan2(Math.sin(yaw-prevYaw),Math.cos(yaw-prevYaw)))>7*dt)note('CM-06 yaw',`${tag} ${prevYaw}->${yaw} mode=${cat.mode}`);prevYaw=yaw;
      if(m.walkSpeed!==CAT_WALK_SPEED&&cat.mode!=='follow')note('CM-05',`${tag} ${m.walkSpeed} ${cat.mode}`);
      const ch=cat.mouseChase,sim=ch.sim;
      if(ch.controlled!==(cat.mode==='chase')||ch.controlled!==Boolean(m.chase))note('CM-10',tag);
      if(ch.controlled&&(sim.cat.floor!==m.floor||sim.mouse.floor!==m.floor||m.elevation!==0||m.y!==FLOORS[m.floor].y))note('CM-11',tag);
      if(sim.active&&sim.mouse.visible){
        if(prevTravel!==null&&!(sim.mouse.travel>prevTravel)&&sim.mouse.phase!=='survey'&&sim.mouse.phase!=='settle'&&sim.mouse.travel<sim.route.length)note('CM-04 frozen mouse',`${tag} ${sim.mouse.phase}`);
        prevTravel=sim.mouse.travel;
      }else prevTravel=null;
      if(ch.controlled&&sim.cat.x*sim.direction>sim.route.stopX(sim.direction)+1e-3)note('CM-08',tag);
      if(actor.waitingForCat&&m.waitingForCrew)note('CM-09 crew',tag);
      if(droid.waitingForCat&&m.waitingForDroid)note('CM-09 droid',tag);
      for(const s of m.queue)if(!['walk','depth','stairs'].includes(s.type))note('CM-12',`${tag} ${s.type}`);
      if(m.portal)note('CM-13',`${tag} ${m.portal.phase}`);
      if(m.onSofa&&!m.hop&&(m.floor!==CAT_SOFA.floor||m.x<CAT_SOFA.seatX-1e-9||m.elevation!==LOUNGE_SEAT.top||m.z!==LOUNGE_SEAT.centerDepth))note('CM-14 sofa',tag);
      if(!m.onSofa&&!m.hop&&m.elevation!==0)note('CM-14 elevation',tag);
      if(!m.onStairTrip()&&!m.portal&&(m.y!==FLOORS[m.floor]?.y))note('CM-15',`${tag} floor=${m.floor} y=${m.y}`);
      for(const k of ['hunger','energy','groomNeed','curiosity'])if(!(cat[k]>=0&&cat[k]<=100))note('CM-27',`${tag} ${k}`);
      if(m.stairWait!=null&&m.queue.length&&!m.queue[0].giveWay)note('CM-29',tag);
      if(m.hop&&m.hop.phase==='prepare'&&!m.hop.started){const want=m.hop.up?CAT_SOFA.floorX:CAT_SOFA.seatX;if(Math.abs(m.x-want)>.5)note('CM-01 hop x',`${tag} ${m.x}`);}
      if(cat.mode==='eat'&&cat.modeTime===0&&!(Math.abs(m.x-CAT_BOWL.approachX)<1&&Math.abs(m.z-CAT_BOWL.depth)<.05))note('CM-01 bowl',`${tag} x=${m.x} z=${m.z}`);
      prev={x:m.x,y:m.y,z:m.z};
    }
  }catch(error){note('exception',error.stack.split('\n').slice(0,3).join(' | '));}
  Math.random=original;out.chases=cat.mouseChase.sim.events;out.visits=curtis.visits;
  for(const k in out.minDistance)out.minDistance[k]=+out.minDistance[k].toFixed(3);
  console.log(JSON.stringify(out));
}
