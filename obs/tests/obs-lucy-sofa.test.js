// Lucy gets down from the lounge sofa: over the front edge of the seat and down right before it, without a leap (lucy-descent.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {MeshStandardMaterial,Raycaster,Scene,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabinLucy,animateCabinLucy} from '../src/obs/lucy-cabin.js';
import {readGinger,wearGinger,SIZE} from '../src/obs/lucy-ginger.js';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useRoomPlates} from '../src/obs/room-plates.js';
import {createLounge} from '../src/obs/ship.js';
import {CatMotion,CatRoutine,CrewMotion,FLOORS,Supplies} from '../src/obs/state.js';
import {CURTIS,CURTIS_WALK_SPEED,CurtisRoutine} from '../src/obs/curtis-routine.js';
import {CAT_PORT,CAT_SOFA,LOUNGE_SEAT,getStation} from '../src/obs/layout.js';
import {createCabin,bodies,DT} from '../scripts/motion-soak.mjs';

const asset=name=>fs.readFileSync(new URL('../public/assets/obs/'+name,import.meta.url)),plain=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),metres=x=>(x-700)*.022;
const seated=()=>{const m=new CatMotion({turns:true});Object.assign(m,{floor:1,y:FLOORS[1].y,x:CAT_SOFA.seatX,z:LOUNGE_SEAT.centerDepth,onSofa:true,elevation:LOUNGE_SEAT.top,heading:0});return m;};

test('from the sofa her weight only sinks, the fore paws come down first and the hind paws after them, and she walks on from there',async()=>{
  useRoomPlates(await unpackCraft(asset('rooms/rooms.bin')));const sofa=createLounge(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),parts=[];sofa.updateMatrixWorld(true);sofa.traverse(o=>{if(o.isMesh)parts.push(o);});
  const ray=new Raycaster(),down=new Vector3(0,-1,0),ground=p=>{ray.set(new Vector3(p.x,p.y+.06,p.z),down);return Math.max(0,ray.intersectObjects(parts,false)[0]?.point.y??0);};
  const root=createCabinLucy({gltf:await new GLTFLoader().parseAsync(plain(asset('lucy/lucy-cabin.glb')),''),poses:JSON.parse(asset('lucy/lucy-approved.json'))},{random:()=>.5});new Scene().add(root);
  const dress=wearGinger(root,readGinger(plain(asset('lucy/lucy-body.bin')))),{cat}=dress,{bones,rest}=cat.rig,at=n=>bones[n].getWorldPosition(new Vector3());
  const paws=['paw3_L','paw3_R','feet_L','feet_R'],joints=[...paws,'paw2_L','paw2_R','palm_L','palm_R','leg2_L','leg2_R','leg3_L','leg3_R','pelvis','Bone.002','Bone.004'];
  const m=seated(),dt=1/120,touch={};let last=null,start=null,began=null,ended=null,arrived=false;m.goTo({floor:1,x:745,z:CAT_PORT.walkZ},()=>{arrived=true;});
  for(let f=0;f<9*120;f++){
    m.update(dt);const t=f*dt,turn=m.turnPose,drop=turn?null:m.descent;root.position.set(metres(m.x),m.elevation,m.z);dress.release();
    const o={dt,time:3+t,actionTime:0,remaining:100,yaw:m.heading,headingControlled:true,moving:m.busy&&!turn&&!drop,mode:drop?'idle':'walk',turn,hop:null,descent:drop,tailUp:m.tailUp,walkDistance:metres(m.walkDistance)-metres(0)+m.depthWalkDistance};
    animateCabinLucy(root,dress.leading(o));const out=dress.update(o);root.updateMatrixWorld(true);const now=Object.fromEntries(joints.map(n=>[n,at(n)]));
    if(drop){
      began??=t;for(const n of joints){const v=now[n].distanceTo(last[n])/dt;assert.ok(v<6,`${n} at ${v.toFixed(1)} m/s, ${(t-began).toFixed(2)} s`);}
      const middle=(now.pelvis.y+now['Bone.002'].y)/2;start??=middle;assert.ok(middle<start+.008,`she rises ${((middle-start)*100).toFixed(1)} cm`);assert.ok(m.elevation<=LOUNGE_SEAT.top);
      for(const n of paws){const h=now[n].y-rest[n].y*SIZE,over=h-ground(now[n]);if(t-began>.3)assert.ok(over>-.015,`${n} ${(-over*100).toFixed(1)} cm in the seat at ${(t-began).toFixed(2)} s`);if(h<.004)touch[n]??=t;}
      assert.ok((out.descent?.over??0)*SIZE<.03,'no leg is asked to be longer than it is');
    }else if(began!==null&&ended===null){ended=t;assert.equal(m.elevation,0);assert.equal(m.onSofa,false);for(const n of paws)assert.ok(now[n].distanceTo(last[n])<.02,`${n} jumps as she walks on`);}
    // (nor does her tail go through the seat, as it did when she turned on the spot there)
    if(began!==null&&t-began>1.2)for(const n of ['tail2','tail3','tail4','tail5']){const p=at(n);ray.set(new Vector3(p.x,1.3,p.z),down);const top=ray.intersectObjects(parts,false)[0]?.point.y??0;assert.ok(top<p.y+.012,`${n} ${((top-p.y)*100).toFixed(1)} cm under the seat ${(t-began).toFixed(2)} s after she set off`);}
    last=now;
  }
  const fore=[touch.paw3_L,touch.paw3_R].sort((a,b)=>a-b),hind=[touch.feet_L,touch.feet_R].sort((a,b)=>a-b);
  assert.ok(fore[1]-fore[0]>.005&&fore[1]-fore[0]<.05,'one fore paw a moment before the other');assert.ok(hind[0]-fore[0]>.06&&hind[0]-fore[0]<.15,`the hind paws ${((hind[0]-fore[0])*1000).toFixed(0)} ms after them`);
  assert.ok(ended-began>2&&ended-began<2.8);assert.ok(m.z>1.5,'and on out to her lane');assert.ok(!arrived);
  assert.match(fs.readFileSync(new URL('../src/obs/view.js',import.meta.url),'utf8'),/const catPose=\{[^\n]*descent:atBerth\?\.descent\?\?down,tailUp:catMotion\.tailUp,/,'and the cabin draws her so');
});

test('Curtis, held up in front of the lounge seats, and Lucy getting down from the sofa do not end up in each other\'s way for good',()=>{
  // (one in 140 half-hours before: she came down 1.2 m from where she sat, in his way in; both then stood there)
  const dt=1/60,floorY=(870-FLOORS[1].y)*.016;
  for(const x of [6.32,6.41,6.5,6.59,6.65,6.77,7.1])for(const delay of [-1.5,-.9,-.3,0,.4,1])for(const goal of [745,427]){
    const c=new CurtisRoutine({planned:true,random:()=>.5});Object.assign(c,{ready:true,active:true,visits:1,age:0,passOffset:0,steps:[],position:{x:CURTIS.coffeeX,y:floorY,z:.78}});c.lounge();
    const k=c.steps.findIndex(s=>s.kind==='walk'&&(s.from.x-x)*(s.to.x-x)<=0&&s.from.x!==s.to.x),s=c.steps[k];c.steps.splice(0,k);
    s.from={x,y:floorY,z:s.from.z+(s.to.z-s.from.z)*(x-s.from.x)/(s.to.x-s.from.x)};s.duration=Math.max(.05,Math.hypot(s.to.x-x,s.to.z-s.from.z)/CURTIS_WALK_SPEED);c.position={...s.from};
    const m=seated(),actor=new CrewMotion({floor:2,x:300,planned:true});m.heading=-.588;m.visitor=c;let there=false,sits=false,still=0,was='';
    for(let i=0;i<45*60&&!(there&&sits);i++){
      const t=i*dt-1.6;if(Math.abs(t-delay)<dt/2)m.goTo({floor:1,x:goal,z:CAT_PORT.walkZ},()=>{there=true;});
      if(t>=0)c.update(dt,{actor,cat:{motion:m}});m.update(dt,actor);sits||=!c.step||c.step.kind==='sit';
      const p=c.trafficPosition,key=[p.x,p.z,m.x,m.z,m.heading,m.elevation].map(v=>v.toFixed(4)).join();still=t>1&&key===was?still+dt:0;was=key;
      assert.ok(still<8,`both stand still: Curtis from ${x}, she ${delay} s after him, to ${goal}`);
    }
    assert.ok(sits,`Curtis gets to his seat from ${x}, she ${delay} s after him`);
  }
});

// bug: CABIN-CC-04 (30-min soak seed 105, t=1041-1104 s: she waited 62.9 s at the edge of the seat, and Milo sat down into her)
test('bug: CABIN-CC-04 - while Curtis sits on the sofa, however long, Lucy gets down beside him without waiting for him to get up, and clear of him',()=>{
  const dt=1/60,floorY=(870-FLOORS[1].y)*.016,away=new CrewMotion({floor:2,x:300,planned:true});let kept=0;
  // She sets off `after` s into his rest, from the edge of the seat or from farther along it: `rest` is long (he stays as long
  // as Milo sits there too), or so short that it ends while she is on her way down: then he gets up after her.
  for(const x of [CAT_SOFA.seatX,1050,1060])for(const goal of [{floor:1,x:745},{floor:1,x:427},{floor:1,x:900}])for(const [rest,after]of [[300,.5],[300,40],[12,3],[12,8],[12,9.5],[12,11],[12,11.9],[12,13]]){
    const c=new CurtisRoutine({planned:true,random:()=>.5});Object.assign(c,{ready:true,active:true,visits:1,age:0,passOffset:0,steps:[],position:{x:CURTIS.coffeeX,y:floorY,z:.78}});c.lounge();c.coffee();
    c.steps.splice(0,c.steps.findIndex(s=>s.kind==='relax'));c.position={...c.step.from};c.step.duration=rest;c.step.painAt=undefined;
    const m=seated();Object.assign(m,{x,heading:-Math.PI/2,visitor:c});let set=null,down=null,there=false,closest=9,still=0,was='',seatedAt=null;
    for(let i=0;i<(rest>100?after+60:80)*60&&!(there&&(rest>100||c.step?.kind==='coffee'));i++){
      const t=i*dt;if(set===null&&t>=after){set=t;m.goTo({...goal,z:CAT_PORT.walkZ},()=>{there=true;});}
      c.update(dt,{actor:away,cat:{motion:m}});m.update(dt,away);
      const p=c.trafficPosition,key=[p.x,p.z,m.x,m.z,m.heading,m.elevation,c.step?.kind].map(v=>typeof v==='number'?v.toFixed(4):v).join();
      if(!m.onSofa&&down===null){down=t;seatedAt=c.step?.kind;}
      if(set!==null)closest=Math.min(closest,Math.hypot(p.x-metres(m.x),p.z-m.z));
      still=set!==null&&!there&&key===was?still+dt:0;was=key;assert.ok(still<8,`nobody moves: she from ${x} to ${goal.x}, ${after} s into his ${rest} s`);
    }
    const what=`from ${x} to ${goal.x}, ${after} s into his ${rest} s`;
    assert.ok(there,`she gets where she is going: ${what}`);
    // (along the seat at 0.4 m/s, a turn, and 2.4 s down)
    if(rest>100)assert.ok(down-set<(x-CAT_SOFA.seatX)*.022/.39+6,`down ${(down-set).toFixed(1)} s after she set off: ${what}`);else assert.equal(c.step?.kind,'coffee',`he goes on: ${what}`);
    if(after<rest&&x===CAT_SOFA.seatX){assert.equal(seatedAt,'relax',`he sits until she is down: ${what}`);if(down>rest)kept++;}
    assert.ok(closest>=.9,`${closest.toFixed(2)} m from him: ${what}`);
  }
  assert.ok(kept>3,`${kept} times he stays seated for her`);
});

test('Curtis, held up on his way in by somebody she knows nothing of, steps out before her: she walks round him, and both get where they are going',()=>{
  // (that he only steps out in front of her once she is on her way takes a start well before he is let go)
  const dt=1/60,floorY=(870-FLOORS[1].y)*.016,away=new CrewMotion({floor:2,x:300,planned:true});let round=0;
  for(const held of [5.7,5.9,6.1])for(const early of [3.3,2.6,1.2]){
    const c=new CurtisRoutine({planned:true,random:()=>.5});Object.assign(c,{ready:true,active:true,visits:1,age:0,passOffset:0,steps:[],position:{x:CURTIS.coffeeX,y:floorY,z:.78}});c.lounge();
    const m=seated(),holds=new CrewMotion({floor:1,x:700+held/.022,planned:true});m.heading=-.588;m.visitor=c;let there=false,sits=false,still=0,was='',closest=9;
    for(let i=0;i<60*60&&!(there&&sits);i++){
      const t=i*dt-12;if(Math.abs(t+early)<dt/2)m.goTo({floor:1,x:745,z:CAT_PORT.walkZ},()=>{there=true;});
      c.update(dt,{actor:t<0?holds:away,cat:{motion:m}});m.update(dt,away);sits||=!c.step||c.step.kind==='sit';if(m.queue[0]?.giveWay&&m.z<2)round++;
      const p=c.trafficPosition,key=[p.x,p.z,m.x,m.z,m.heading,m.elevation].map(v=>v.toFixed(4)).join();still=t>1&&key===was?still+dt:0;was=key;
      if(m.elevation<.3)closest=Math.min(closest,Math.hypot(p.x-metres(m.x),p.z-m.z));assert.ok(still<8,`both stand still: he was held at ${held}, she set off ${early} s before he was let go`);
    }
    assert.ok(there&&sits,`both arrive: ${held}, ${early}`);assert.ok(closest>.4,`${closest.toFixed(2)} m from him`);
  }
  assert.ok(round>0,'and she did walk round him');
});

test('she stays where she is when she gives up following: before the sofa that is her lane, not a place in the air beyond its end',()=>{
  // (she went up on the seat and along it, on past its end, to the coffee machine, and Curtis and she held each other there for good)
  const dt=1/60;
  for(const x of [CAT_SOFA.seatX,1100,1184])for(const way of ['endFollow','yield']){
    const cat=new CatRoutine(new Supplies(),{random:()=>.5,turns:true}),m=cat.motion;Object.assign(m,{floor:CAT_SOFA.floor,y:FLOORS[CAT_SOFA.floor].y,x,z:way==='yield'?1.6:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:0,queue:[],hop:null,turn:null});
    if(way==='endFollow'){cat.mode='follow';cat.endFollow();}else{cat.mode='idle';cat.remaining=9;cat.update(dt,{waitingForCat:true,floor:0,x:0,y:0});}
    let asked=way==='endFollow'||m.busy;
    for(let i=0;i<5*60;i++){m.update(dt);asked||=m.busy;assert.ok(!m.onSofa&&!m.hop&&m.elevation===0&&Math.abs(m.x-x)<1,`${way} at ${x}: she goes to ${m.x.toFixed(0)}, ${m.elevation}`);}
    assert.ok(asked);assert.ok(Math.abs(m.z-CAT_PORT.walkZ)<.01,'and stands in her lane');
  }
  // on the seat she stays on the seat
  const m=new CatRoutine(new Supplies(),{random:()=>.5,turns:true}).motion;Object.assign(m,{x:CAT_SOFA.seatX+10,onSofa:true,elevation:.48,z:-.10});m.goTo({floor:m.floor,x:m.x,stay:true});for(let i=0;i<120;i++)m.update(dt);assert.ok(m.onSofa&&!m.busy);
});

// bug: CABIN-CAT-08 (30-min soak seed 18, t=683-695 s: 0.2 m, he sat right through her)
test('bug: CABIN-CAT-08 - Lucy makes room for Milo as he comes to sit beside Curtis, he waits for that, and she stays out of his place until he has gone',()=>{
  // She lies, sits or walks anywhere on the sofa as he comes; `leave`: when she makes for the way down, which is at his place.
  let waits=0,longest=0,ate=0;
  for(const x of [CAT_SOFA.seatX,1046,1054])for(const [mode,age]of [['look',3],['sleep',.5],['stretch',2],['prone',4],['groom',1]])for(const leave of [null,1,3,4.5,6]){
    const c=createCabin({seed:1}),{actor,brain,cat,curtis,droid,care}=c,m=cat.motion,fed=mode==='look'&&leave!==null,what=`she ${mode} at ${x}, leaves at ${leave} s`;
    let sat=null,gone=false,low=9,waited=0,eaten=false;
    try{
      brain.openingWake=null;brain.bunkVisit=null;brain.placeAtBunk();cat.finishBunkWake();cat.mouseChase.enabled=false;care.catBowl=1;
      Object.assign(actor,{floor:1,x:700+3.4/.022,y:FLOORS[1].y,queue:[],onArrive:null,gait:null,turn:null});brain.state='idle';brain.health.nextIncident=brain.environment.nextFault=Infinity;
      for(const k in droid.due)droid.due[k]=Infinity;
      curtis.random=()=>.5;Object.assign(curtis,{active:true,visits:1,steps:[],age:0,position:{x:CURTIS.seatX,y:(870-FLOORS[1].y)*.016,z:.06}});curtis.hold('relax',300);
      Object.assign(m,{floor:1,y:FLOORS[1].y,x,z:LOUNGE_SEAT.centerDepth,onSofa:true,elevation:LOUNGE_SEAT.top,queue:[],hop:null,turn:null,heading:-Math.PI/2,destination:null,onDestination:null,onArrive:null});
      cat.rest(mode,20);cat.modeTime=age;
      const calm=()=>{for(const k of Object.keys(brain.needs))brain.needs[k]=90;brain.exercise=100;cat.energy=70;if(!eaten)cat.hunger=60;};
      calm();brain._go(getStation('lounge'));
      for(let i=0;i<190/DT&&!(gone&&(!fed||eaten));i++){
        calm();if(leave!==null&&i===Math.round(leave/DT)){if(fed)cat.fetch();else cat.depart(()=>{cat.mode='walk';cat.modeTime=0;m.goTo({floor:1,x:840},()=>cat.rest('look',9));},'walk');}
        c.step();const B=bodies(c),entry=brain.loungeEntry;if(entry?.waited)waited=entry.waited;
        if(B.milo.lounging&&(m.onSofa||m.hop)&&(entry?.age??1)>0)low=Math.min(low,Math.hypot(B.milo.x-B.cat.x,B.milo.z-B.cat.z));
        if(brain.isSeatedInLounge()&&!entry)sat??=i*DT;
        // (he has been and gone: off to another deck)
        if(sat!==null&&!gone&&!brain.loungeCompanion){gone=true;brain._go(getStation('gym'));}
        eaten||=cat.mode==='eat';
      }
    }finally{c.dispose();}
    assert.ok(sat!==null&&gone,`he sits and leaves: ${what}`);assert.ok(sat<18,`he sits ${sat.toFixed(1)} s on: ${what}`);
    assert.ok(low>=.55,`${low.toFixed(2)} m from him: ${what}`);
    assert.ok(waited<5.5,`he waits ${waited.toFixed(1)} s: ${what}`);if(waited>.5)waits++;longest=Math.max(longest,waited);
    if(fed){assert.ok(eaten,`she gets to her food after all: ${what}`);ate++;}
  }
  assert.ok(waits>8&&ate>8,`he waits ${waits} times, ${longest.toFixed(1)} s at most; she eats ${ate} times`);
});

// bug: LUCY-SOFA-TAIL (her tail went up to 42 cm into the backrest and came out of it again higher up, her rump 8 cm, asleep her head
// 22 cm; and beside Milo her tail up to 20 cm through him)
test('bug: LUCY-SOFA-TAIL - whichever way she rests or turns on the sofa, her tail lies along the backrest and past Milo, and she is in neither',async()=>{
  useRoomPlates(await unpackCraft(asset('rooms/rooms.bin')));const sofa=createLounge(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));sofa.updateMatrixWorld(true);
  // the front of the backrest, on a grid 1 cm wide: the depth of whatever is foremost there, above the seat
  const X=6.9,Y=.44,W=150,H=100,front=new Float32Array(W*H).fill(-9),a=new Vector3(),b=new Vector3(),c=new Vector3();
  sofa.traverse(o=>{const p=o.isMesh&&o.geometry.attributes.position,ix=o.geometry?.index;if(!p)return;const at=(v,i)=>v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld);
    for(let i=0,n=ix?ix.count:p.count;i<n;i+=3){at(a,i);at(b,i+1);at(c,i+2);const D=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.max(a.z,b.z,c.z)>.03||Math.max(a.y,b.y,c.y)<.49||Math.abs(D)<1e-12)continue;
      for(let j=Math.max(0,Math.ceil((Math.min(a.y,b.y,c.y)-Y)*100));j<=Math.min(H-1,(Math.max(a.y,b.y,c.y)-Y)*100);j++)for(let k=Math.max(0,Math.ceil((Math.min(a.x,b.x,c.x)-X)*100));k<=Math.min(W-1,(Math.max(a.x,b.x,c.x)-X)*100);k++){
        const x=X+k/100,y=Y+j/100,u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/D,v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/D;if(u<-1e-9||v<-1e-9||u+v>1+1e-9)continue;front[j*W+k]=Math.max(front[j*W+k],u*a.z+v*b.z+(1-u-v)*c.z);}}});
  assert.ok(front.filter(z=>z>-.5&&z<-.2).length>W*H*.7,'the backrest is there');
  const root=createCabinLucy({gltf:await new GLTFLoader().parseAsync(plain(asset('lucy/lucy-cabin.glb')),''),poses:JSON.parse(asset('lucy/lucy-approved.json'))},{random:()=>.5});new Scene().add(root);
  const dress=wearGinger(root,readGinger(plain(asset('lucy/lucy-body.bin')))),{skins,rig}=dress.cat,p=new Vector3(),dt=1/30;let time=3,seen=0;
  const edge=CAT_SOFA.seatX,far=1054,alone=(getStation('lounge').x-700)*.022,beside=CURTIS.seatX+1.2,ways=new Map();
  // the ways she chooses for herself there
  for(const x of [edge,far])for(const mode of ['look','groom','sleep','stretch','prone'])for(let r=0;r<1;r+=1/17){const cat=new CatRoutine(new Supplies(),{random:()=>r,turns:true});Object.assign(cat.motion,seated(),{x});cat.lastRestYaw=null;cat.rest(mode,20);const k=x+' '+mode;ways.set(k,(ways.get(k)??new Set()).add(cat.restYaw));}
  const cases=[];for(const [k,set]of ways){const [x,mode]=k.split(' ');if(mode==='groom')continue;[...set].forEach((yaw,i)=>cases.push({x:+x,mode,yaw,from:[-Math.PI/2,Math.PI/2,+x===far?0:-.588][i%3],mate:+x===far?[null,beside,alone][(i+cases.length)%3]:null}));}
  for(const mate of [beside,alone])for(const yaw of [Math.PI/2,-Math.PI/2+2*Math.PI])cases.push({x:far,mode:'sleep',yaw,from:yaw,mate});
  for(const {x,mode,yaw,from,mate}of cases){
    const cat=new CatRoutine(new Supplies(),{random:()=>.5,turns:true}),m=cat.motion,what=`${mode} at ${x}, from ${(from*57.3).toFixed(0)} to ${(yaw*57.3).toFixed(0)} degrees, Milo ${mate?.toFixed(2)??'away'}`;
    Object.assign(m,seated(),{x,heading:from,mateX:mate??NaN});cat.rest(mode,20);m.turn=null;delete m.pendingHeading;m.heading=from;cat.restYaw=yaw;m.face(yaw);const last={};
    for(let i=0;i<8*30;i++){
      time+=dt;m.update(dt);if(!m.turn)cat.modeTime+=dt;const turn=m.turnPose;root.position.set(metres(m.x),m.elevation,m.z+(m.seatOut??0));dress.release();
      const o={dt,time,moving:false,facing:m.facing,yaw:turn?.yaw??m.heading,headingControlled:true,mode,turn,hop:null,descent:null,tailUp:m.tailUp,walls:m.seatWalls,walkDistance:0,actionTime:cat.modeTime,remaining:20-cat.modeTime};
      animateCabinLucy(root,dress.leading(o));dress.update(o);root.updateMatrixWorld(true);
      for(let k=1;k<=5;k++){const v=rig.bones['tail'+k].getWorldPosition(new Vector3());if(i>15&&last[k])assert.ok(v.distanceTo(last[k])/dt<2.5,`her tail whips round at ${(v.distanceTo(last[k])/dt).toFixed(1)} m/s: ${what}`);last[k]=v;}
      if(i<(from===yaw?75:15)||i%12)continue;                        // (set down there, her tail first has to come round)
      for(const skin of skins){skin.skeleton.update();const {position,skinIndex,skinWeight}=skin.geometry.attributes,tail=skin.skeleton.bones.map(b=>/tail/.test(b.name));
        for(let v=0;v<position.count;v+=5){
          skin.getVertexPosition(v,p);p.applyMatrix4(skin.matrixWorld);if(p.y<.5)continue;let k=0;for(let q=1;q<4;q++)if(skinWeight.getComponent(v,q)>skinWeight.getComponent(v,k))k=q;const hers=tail[skinIndex.getComponent(v,k)];
          const gx=Math.round((p.x-X)*100),gy=Math.round((p.y-Y)*100);if(gx>=0&&gx<W&&gy>=0&&gy<H){const deep=front[gy*W+gx]-p.z;seen++;assert.ok(deep<(hers?.015:.03),`${hers?'her tail':'she'} is ${(deep*100).toFixed(1)} cm in the backrest: ${what}`);}
          if(mate!==null&&hers){const side=Math.sign(metres(x)-mate),deep=side*mate+.28-side*p.x;assert.ok(deep<.075,`her tail is ${(deep*100).toFixed(1)} cm in Milo: ${what}`);}
        }}
    }
  }
  assert.ok(seen>1e5&&cases.length>30,`${cases.length} ways, ${seen} points`);
  const view=fs.readFileSync(new URL('../src/obs/view.js',import.meta.url),'utf8');assert.match(view,/catMotion\.z\+catMotion\.seatOut\)/);assert.match(view,/walls:catMotion\.seatWalls,/,'and the cabin draws her so');
});
