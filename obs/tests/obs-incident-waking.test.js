import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group,Matrix4,PerspectiveCamera,Scene,Vector3} from 'three';
import {loadActor,surface,SCALE} from './creature-rig.js';
import {depths} from './support/creature-depths.js';
import {CabinFight,CONTROL_AT,CREATURE,MAX_HP,WAKING,incidentFrame} from '../src/obs/curtis-incident.js';
import {WAKING_LINES,WAKING_SHOTS,hope,saying,wakingCamera,wakingLine,wakingShot} from '../src/obs/incident-waking.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {BattleCalls,CALLS,WORDS,goneAt,wordAt} from '../src/obs/incident-battle.js';
import {voiceOf} from '../src/obs/incident-lines.js';
import {CABIN_FLOOR_Y} from '../src/obs/layout.js';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {cabinPlate,cabinShapes,useCabinPlate} from '../src/obs/cabin-plate.js';
import {cablesOver,createIncidentCables} from '../src/obs/incident-cables.js';
import {NODES,SlungBundle,SlungCables,slungBundles} from '../src/obs/slung-cables.js';
import {viewingWallFaceZ} from '../src/obs/viewing-wall-profile.js';

const dt=1/60;
// Milo goes up to him and strikes whenever he can, until he has hit him so many times.
function beaten(hits,{side=1}={}){
  const f=new CabinFight({x:0,y:-30,z:0}),heard=[];f.update(dt,{right:true});Object.assign(f,{side,facing:side,miloX:side,curtisX:side*3.4});
  for(let i=0;i<60*60&&f.hits<hits&&!f.result;i++){f.life=MAX_HP.milo;const near=f.gap<CREATURE.reach-.15;f.update(dt,{left:side<0&&!near,right:side>0&&!near,attack:near},id=>heard.push(id));}
  assert.equal(f.hits,hits);return {f,heard};
}

test('half beaten he comes to himself, once, when he has done reeling; nobody moves meanwhile, and then the fight goes on',()=>{
  assert.equal(WAKING.hits,3);
  for(const side of [1,-1]){
    const {f}=beaten(2,{side});for(let i=0;i<120;i++){f.life=3;f.cooldown=9;f.update(dt,{});}assert.equal(f.waking,null,'not before');
    const {f:g}=beaten(3,{side}),heard=[];let wait=0;while(g.waking===null&&wait<3){g.update(dt,{},id=>heard.push(id));wait+=dt;}
    assert.ok(wait>.5&&wait<1.2,`${wait.toFixed(2)} s after the blow`);assert.equal(g.stun,0);
    const {miloX,curtisX,life,remaining}=g;let seconds=0;heard.length=0;
    while(g.waking!==null){g.update(dt,{left:true,right:side>0,attack:true,spray:true},id=>heard.push(id));seconds+=dt;assert.equal(g.miloX,miloX);assert.equal(g.curtisX,curtisX);assert.equal(g.jet,false);assert.ok(seconds<20);}
    assert.ok(Math.abs(seconds-WAKING.over)<.05);assert.deepEqual([g.life,g.hits,g.remaining],[life,3,remaining]);assert.equal(g.facing,side);
    assert.deepEqual(heard,['gasp','strain','heave','slump','cry','roar','stomp','stomp']);
    // Milo has a moment to take up the fight again; it does not come a second time.
    for(let i=0;i<60;i++){g.update(dt,{});assert.equal(g.pounce,0);}
    for(let i=0;i<60*40&&!g.result;i++){g.life=3;const near=g.gap<CREATURE.reach-.15;g.update(dt,{left:side<0&&!near,right:side>0&&!near,attack:near});assert.equal(g.waking,null);}
    assert.equal(g.result,'defeated');assert.equal(g.hits,6);
  }
});

test('one who only strikes, as fast as he can, does not beat him down past it',()=>{
  const f=new CabinFight({x:0,y:-30,z:0});let seen=0;
  for(let i=0;i<60*60&&!f.result;i++){f.life=3;f.update(dt,{right:f.gap>CREATURE.reach-.15,attack:true});if(f.waking!==null){seen++;assert.equal(f.hits,3);}}
  assert.equal(f.result,'defeated');assert.ok(Math.abs(seen*dt-WAKING.over)<.1);
});

// The second half of a fight in which Milo keeps away for eight seconds in ten.
function afterwards(seed,{keeps=8,seconds=70}={}){
  let r=seed;const random=()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296),calls=new BattleCalls(random),f=new CabinFight({x:0,y:-30,z:0}),said=[];let was=null,out=0;
  for(let i=0;i<60*seconds&&!f.result;i++){
    // (never as far as the stairs: he says nothing there)
    if(f.miloX<-5){f.miloX+=9;f.curtisX+=9;}
    f.life=3;const second=f.woke&&f.waking===null;if(second)out+=dt;const rests=second&&out%10<keeps,begun=f.pounce;
    f.update(dt,rests?{left:f.gap<3.2,shift:true}:{right:f.gap>CREATURE.reach-.15,attack:f.gap<CREATURE.reach-.15},kind=>calls.hear(kind,f));
    const begins=calls.mutter(f);f.holds=Boolean(calls.words);
    if(!f.woke||f.waking!==null)assert.equal(calls.words,null,'not before he has come to himself');
    if(begins)said.push({id:calls.words.word.id,take:calls.words.line[5],from:f.time,read:new Set()});
    if(was&&calls.words)assert.ok(!f.pounce||begun,'he does not go for Milo while he has words to say');
    if(was&&!calls.words){const s=said.at(-1);s.to=f.time-was.line[1]>-.02?'end':'cut';s.lasts=f.time-s.from;s.rested=s.from-(said.at(-2)?.ended??s.from);s.ended=f.time;}
    if(calls.words){const line=calls.now(f);assert.equal(line,calls.words.line);assert.equal(calls.voiced(f),line);assert.equal(line[2],'CURTIS');said.at(-1).read.add(line[3]);}
    was=calls.words;
  }
  return said;
}
test('from then on he gets out a few words now and then, whichever comes first, and never the same twice running',()=>{
  assert.deepEqual(WORDS.map(w=>w.ja),['マイロ……　苦しい……　ころ……　して……','マイロ……　タスケ……　てぇえぇぇあぁがぁがぁ！']);
  const first=new Set(),takes=new Set();let whole=0,all=0;
  for(let seed=1;seed<=9;seed++){
    const said=afterwards(seed,{keeps:10,seconds:70});assert.ok(said.length>=4,`${said.length} times`);
    for(let i=1;i<said.length;i++){assert.notEqual(said[i].id,said[i-1].id);assert.ok(said[i].from-said[i-1].from>3);}
    for(const s of said.filter(s=>s.to)){all++;whole+=s.to==='end';takes.add(s.take);const word=WORDS.find(w=>w.id===s.id);if(s.to==='end')assert.deepEqual([...s.read],word.then?[word.ja,word.then[1]]:[word.ja]);}
  }
  let talks=0,span=0;for(let seed=1;seed<=9;seed++)for(const [i,s]of afterwards(seed,{keeps:10,seconds:70}).entries())if(i&&s.to){talks+=s.lasts;span+=s.lasts+s.rested;}
  assert.ok(talks<.5*span,`he speaks for ${(100*talks/span).toFixed()} % of the time`);
  for(let seed=1;seed<=24;seed++)first.add(afterwards(seed*977,{seconds:24})[0].id);
  assert.deepEqual([...takes].sort(),['helpme1','helpme2','killme'],'both recordings of the same words are used');
  assert.equal(first.size,2,'either may come first');assert.ok(whole>.9*all,`${whole} of ${all} said to the end`);
  assert.ok(Array.from({length:4},(_,k)=>afterwards(k+1,{keeps:3,seconds:45})).flat().some(s=>s.to==='cut'),'a blow takes the words from him');
});
test('his jaw goes with the words, and what he says is never put to Milo',()=>{
  for(const word of WORDS)for(const id of word.takes??[word.id]){
    const line=[0,0,'CURTIS',word.ja,word.en,id],words={word,line},voice=voiceOf(line),{seconds}=voice;let most=0,last=0;
    // (where the creature screams on with him it is still in the word, and the line does not end there)
    if(word.takes)assert.ok(voice.breaks>1.5&&voice.breaks<seconds-1,id);else assert.equal(voice.breaks,undefined);
    if(word.then)assert.ok(word.then[0]>.4*seconds&&word.then[0]<.7*seconds);
    for(let t=-.2;t<=seconds+.3;t+=dt){const now=wordAt(words,t);assert.ok(Math.abs(now-last)<.35);most=Math.max(most,now);last=now;}
    assert.equal(goneAt(words,seconds),word.takes?1:0,id);assert.equal(goneAt(words,.5),0);assert.ok(most>.6&&last<.05,id);assert.ok(!CALLS.some(call=>call.id===word.id));
  }
});
test('on the stairs it waits until both are off them',()=>{
  const {f}=beaten(3,{side:1});let began=null;
  Object.assign(f,{stun:.4,miloX:-11.4,curtisX:-8.2});
  for(let i=0;i<60*40&&began===null;i++){f.life=3;f.update(dt,{left:true});if(f.waking!==null)began=[Boolean(f.stairs),Boolean(f.curtisStairs)];}
  assert.deepEqual(began,[false,false]);
});

test('every line lies within one shot, and each shot is held long enough to be seen',()=>{
  const cuts=[...WAKING_SHOTS.map(([at])=>at),WAKING.over];
  for(let i=1;i<cuts.length;i++)assert.ok(cuts[i]-cuts[i-1]>=1,`${WAKING_SHOTS[i-1][1]} lasts ${(cuts[i]-cuts[i-1]).toFixed(2)} s`);
  const shots={inhere:'eyes',curtis:'milo',cantstop:'plead'};
  assert.deepEqual(WAKING_LINES.map(line=>line[5]),Object.keys(shots));
  for(const line of WAKING_LINES){
    const [from,to,who,,,id]=line;assert.equal(wakingShot(from).shot,shots[id]);assert.equal(wakingShot(to-.01).shot,shots[id]);assert.equal(wakingLine((from+to)/2),line);
    const voice=voiceOf(line);assert.ok(voice.seconds<=to-from,`${id} takes ${voice.seconds} s`);
    if(who==='CURTIS')assert.ok(Array.from({length:60},(_,i)=>saying(from+(to-from)*i/60)).some(x=>x>.7),'his jaw moves');
  }
  assert.equal(saying(1),0);assert.equal(saying(10.8),0);assert.equal(hope(4.5),0);assert.equal(hope(9.1),1);assert.equal(hope(WAKING.over),0);
});

const actor=await loadActor(),c=actor.creature,frame=incidentFrame(CONTROL_AT);
const play=(age,milo=new Vector3(0,1.62,3.5),out=1,under=2.42)=>{actor.pose(50+age,{gait:pursuitGait(frame,CONTROL_AT+age,{stride:1.33,stepWeight:0,time:9,side:-1,waking:age}),menace:.2,look:actor.toLocal(milo),acts:{wake:{age,say:saying(age),out,under}}});};
const at=name=>c.P[name].clone().multiplyScalar(SCALE).add(c.group.position);
const nose=()=>new Vector3(0,0,1).applyQuaternion(c.D.head);

test('his hands lock before his chest and shake, his face goes up, then to Milo; he stands by himself all the while, and ends on his fists',()=>{
  actor.last=1e9;let last=null,shaking=0,turns=0,was=0;
  const index=c.body.geometry.index.array,o=new Vector3(0,1,.3);
  for(let i=0;i<=60*WAKING.over;i++){
    const age=i/60;play(age);const hands=['R','L'].map(s=>at(s+'_wrist'));
    if(age>1&&age<WAKING.lost){
      for(const [k,h]of hands.entries())assert.ok(Math.abs(h.x)<.42&&h.y>1.05&&h.y<1.98&&h.z>.40&&h.z<1.05,`${'RL'[k]} hand at ${h.toArray().map(x=>x.toFixed(2))} at ${age.toFixed(2)} s`);
      if(last){const step=hands[0].y-last;if(Math.sign(step)!==was)turns++;was=Math.sign(step);shaking=Math.max(shaking,Math.abs(step));}last=hands[0].y;
    }
    const up=Math.asin(nose().y)*180/Math.PI;
    if(age>WAKING.lifts+1.05&&age<WAKING.sees)assert.ok(up>38,`his face at ${up.toFixed()} degrees at ${age.toFixed(2)} s`);
    if(age>WAKING.sees+1.1&&age<WAKING.lost-.2)assert.ok(up>-22&&up<22,`he looks at Milo: ${up.toFixed()} degrees at ${age.toFixed(2)} s`);
    if(i%60===45&&age<WAKING.lost){
      const p=surface(actor),sum=new Vector3();let all=0;
      for(let t=0;t<index.length;t+=3){const [a,b,d]=[0,1,2].map(n=>p[index[t+n]]),v=a.clone().sub(o).dot(b.clone().sub(o).cross(d.clone().sub(o)))/6;all+=v;sum.addScaledVector(a.clone().add(b).add(d).add(o),v/4);}
      const z=sum.z/all,toes=Math.max(...p.filter(q=>/_(ankle|ball)/.test(q.bone)&&q.y<.06).map(q=>q.z));
      if(age>1)assert.ok(z<toes-.05,`his weight lies ${(100*(z-toes)).toFixed()} cm before his toes at ${age.toFixed(2)} s`);
      for(const [where,deep]of Object.entries(depths(actor,41).deep))assert.ok(deep<.03,`${where} by ${(deep*1000).toFixed()} mm at ${age.toFixed(2)} s`);
    }
  }
  assert.ok(turns>120&&shaking>.004,`${turns} turns, ${(1000*shaking).toFixed()} mm`);
  for(const s of ['R','L'])assert.ok(at(s+'_wrist').y<.6);
});

useCabinPlate('deck',await unpackCraft(await readFile(new URL('../public/assets/obs/deck/frame.bin',import.meta.url))));
const ship=new Group();[0,1,2].forEach(floor=>ship.add(...cabinPlate('deck',['ceil'+(floor+1)],'ceiling '+(floor+1)).children));

test('every bundle of cables along the open side is found, hangs as it was made to, and is as heavy and stiff as copper in rubber',()=>{
  for(const floor of [0,1,2]){
    const bundles=slungBundles(floor);assert.deepEqual(bundles.map(b=>b.cables.length),[7,5,7,5]);
    for(const b of bundles){
      const sim=new SlungBundle(b);assert.ok(b.low>2.3&&b.low<2.6&&Math.abs(sim.lowest()-b.low)<.01,`it hangs ${b.low.toFixed(2)} m over the deck`);
      sim.step(.5);assert.ok(sim.stir.far<1e-6,'left alone it stays where it is');
    }
  }
  // Thrown aside, it goes a little way, and is still again before long.
  const sim=new SlungBundle(slungBundles(2)[2]);for(let c=0;c<sim.count;c++)for(let i=1;i<NODES-1;i++)sim.speed[(c*NODES+i)*3+2]=1.2*Math.sin(Math.PI*i/(NODES-1));
  let first=0,late=0;for(let i=0;i<60*4;i++){sim.step(1/60);const {far}=sim.stir;first=Math.max(first,far);if(i>=60*3)late=Math.max(late,far);}
  assert.ok(first>.04&&first<.14,`${(100*first).toFixed(1)} cm`);assert.ok(late<.012,`${(1000*late).toFixed()} mm after three seconds`);
  // Lifted in the middle it does not fold over what lifts it: a third of the way to its ends it has come up as well.
  sim.still();const o=(NODES>>1)*3,lowest=Array.from({length:sim.count},(_,c)=>c).sort((a,b)=>sim.rest[a*NODES*3+o+1]-sim.radius[a]-sim.rest[b*NODES*3+o+1]+sim.radius[b])[0],at=lowest*NODES*3;
  const ball={reach:.3,touch(p,thick,out){const l=p.length();out.copy(p).divideScalar(l);return .13+thick-l;}},top=sim.rest[at+o+1]-sim.radius[lowest]-.13,place=y=>new Matrix4().makeTranslation(sim.rest[at+o],y,sim.rest[at+o+2]);
  for(let i=0;i<90;i++){const y=t=>top+.10*Math.min(1,t/60);sim.step(1/60,[{...ball,from:place(y(i)),to:place(y(i+1))}]);}
  const up=i=>sim.at[at+i*3+1]-sim.rest[at+i*3+1];assert.ok(up(NODES>>1)>.08&&up(Math.round(NODES/3))>.3*up(NODES>>1),`${(100*up(NODES>>1)).toFixed(1)} cm, and ${(100*up(Math.round(NODES/3))).toFixed(1)}`);
});

test('once, as his face goes up, his head heaves the cables up; he sinks clear of them; and they hang still while he is in convulsions',()=>{
  // (nothing else that is fixed up there comes as low as he gets)
  let fixed=9;for(const [floor,node]of ['ceil1','ceil2','ceil3'].entries()){
    const hung=new Set(slungBundles(floor).flatMap(b=>b.taken.flatMap(t=>t.points.map(i=>`${t.geometry.uuid},${i}`))));
    for(const g of cabinShapes('deck',node)){const p=g.attributes.position;for(let i=0;i<p.count;i++)if(p.getZ(i)>1.4&&!hung.has(`${g.uuid},${i}`))fixed=Math.min(fixed,p.getY(i)-CABIN_FLOOR_Y[floor]);}
  }
  const index=()=>ship.children.map(m=>m.geometry.index.array.reduce((sum,x,i)=>(sum*31+x+i)%2147483647,7)).join(),whole=index();
  for(const [floor,side,x]of [[1,1,6.5],[1,-1,.3],[0,-1,-5.6],[2,1,9.5],[2,1,5.9]]){
    const scene=new Scene(),carrier=new Group();carrier.add(actor.group);scene.add(carrier);
    carrier.position.set(x,CABIN_FLOOR_Y[floor],WAKING.lane);carrier.rotation.y=-side*Math.PI/2;carrier.updateMatrixWorld(true);
    const hung=createIncidentCables({scene,ship:{staticMesh:ship},shadowProxy:null,cabinToon:null},actor),fight={waking:0,time:9,floor,side,curtisX:x,y:CABIN_FLOOR_Y[floor],finished:false},under=cablesOver(fight);
    const label=`deck ${floor}, ${side>0?'right':'left'}, at ${x} m, under ${under.toFixed(2)} m`;assert.ok(Math.abs(SlungCables.over(floor,x-side*.75).shift)<4.8,label);
    actor.last=1e9;let begins=null,ends=null,low=0,all=0,quick=0,after=0;
    for(let i=0;i<60*24&&(i<60*WAKING.over||hung.cables.sim);i++){
      const age=i/60;fight.time=9+age;fight.waking=age<WAKING.over?age:null;
      if(fight.waking!==null)play(age,new Vector3(0,1.62,2.3),side,under);
      hung.update(fight,carrier);const {sim,mesh}=hung.cables;if(!sim){after=age;break;}
      if(i===0){assert.notEqual(index(),whole,'not there twice');assert.ok(Math.abs(sim.lowest()-under)<.01,`${label}: as high as in the ship`);}
      if(sim.touching){begins??=age;ends=age;}
      const {far,fast}=sim.stir,up=Array.from({length:sim.count},(_,q)=>{let most=0;for(let n=0;n<NODES;n++)most=Math.max(most,sim.at[(q*NODES+n)*3+1]-sim.rest[(q*NODES+n)*3+1]);return most;});
      if(age<WAKING.fits){low=Math.max(low,...up);all=Math.max(all,Math.min(...up));quick=Math.max(quick,fast);}
      if(age>WAKING.fits)assert.ok(far<.022,`${label}: off by ${(1000*far).toFixed()} mm at ${age.toFixed(2)} s`);
      if(age>4.5)assert.ok(far<.006,`${label}: still ${(1000*far).toFixed()} mm off at ${age.toFixed(2)} s`); // (where his face is in the picture)
      if(i%20===7&&fight.waking!==null){
        const skin=surface(actor,{step:5}).filter(p=>p.y>1.75);if(!skin.length)continue;assert.ok(Math.max(...skin.map(p=>p.y))<fixed-.02,`${label}: he reaches ${Math.max(...skin.map(p=>p.y)).toFixed(2)} m at ${age.toFixed(2)} s, and ${fixed.toFixed(2)} is iron`);
        let deep=0;for(const p of skin){p.applyMatrix4(carrier.matrixWorld);p.x-=mesh.position.x;for(let q=0;q<sim.count;q++)for(let n=0;n<NODES-1;n++){const o=(q*NODES+n)*3;if(Math.abs(sim.at[o]-p.x)>.12)continue;
          const a=new Vector3().fromArray(sim.at,o),e=new Vector3().fromArray(sim.at,o+3).sub(a),u=Math.min(1,Math.max(0,p.clone().sub(a).dot(e)/e.lengthSq()));deep=Math.max(deep,sim.radius[q]-a.addScaledVector(e,u).distanceTo(p));}}
        assert.ok(deep<.018,`${label}: a cable lies ${(1000*deep).toFixed()} mm in him at ${age.toFixed(2)} s`);
      }
    }
    assert.ok(begins>WAKING.lifts&&begins<2.4&&ends-begins>.8&&ends<WAKING.fits-.1,`${label}: he has them on his head from ${begins?.toFixed(2)} to ${ends?.toFixed(2)} s`);
    assert.ok(low>.07&&low<.19&&all>.03,`${label}: heaved up ${(100*low).toFixed()} cm, all of them ${(100*all).toFixed()}`);assert.ok(quick<2,`${label}: ${quick.toFixed(1)} m/s`);
    assert.ok(after>=WAKING.over&&after<WAKING.over+2,`${label}: the ship has them back at ${after.toFixed(1)} s`);assert.equal(index(),whole);
    actor.group.removeFromParent();
  }
});

test('no jerk goes through him before he has let go of the cables',()=>{
  actor.last=1e9;let last=null,before=null;const most={lifting:0,fits:0};
  for(let i=0;i<=60*WAKING.sees;i++){const age=i/60;play(age);const h=at('head');if(before){const jolt=h.clone().addScaledVector(last,-2).add(before).length()*3600;if(age>1&&age<WAKING.fits)most.lifting=Math.max(most.lifting,jolt);if(age>WAKING.fits)most.fits=Math.max(most.fits,jolt);}before=last;last=h;}
  assert.ok(most.fits>6*most.lifting,`${most.lifting.toFixed()} and ${most.fits.toFixed()} m/s2`);
});

test('while he speaks to Milo the convulsions go slowly, and come back as he loses himself again',()=>{
  actor.last=1e9;let last=null;const turned={before:[],speaking:[],after:[]};
  for(let i=0;i<=60*(WAKING.lost-.2);i++){
    const age=i/60;play(age);const head=c.D.head.clone(),part=age>WAKING.fits+.1&&age<WAKING.sees?'before':age>WAKING.sees+.85&&age<WAKING.answers?'speaking':age>WAKING.answers+1.4?'after':null;
    if(last){const speed=head.angleTo(last)*60;if(part)turned[part].push(speed);assert.ok(speed<16,`${speed.toFixed(1)} rad/s at ${age.toFixed(2)} s`);}last=head;
  }
  const mean=x=>x.reduce((a,b)=>a+b)/x.length,[before,speaking,after]=Object.values(turned).map(mean);
  assert.ok(speaking>.12&&speaking<.25*before&&speaking<.6*after,[before,speaking,after].map(x=>x.toFixed(2)).join());assert.ok(Math.max(...turned.speaking)<1.2);
});

test('he is in every picture that is meant to show him, from within the cabin or from well outside it, and always from the open side of the two',()=>{
  const view={camera:new PerspectiveCamera(),width:1280,height:720},cast={hideCurtis(){this.hidden=true;},hideMilo(){this.alone=true;}};
  for(const side of [1,-1])for(const floor of [0,1,2])for(const milo of [-2,5])for(const gap of [2.0,2.4,3.6,4.6]){
    const f=new CabinFight({x:0,y:-30,z:0});f.update(dt,{right:true});Object.assign(f,{floor,side,facing:side,miloX:milo,curtisX:milo+side*gap});
    actor.last=1e9;
    for(const [k,[from,shot]]of WAKING_SHOTS.entries()){
      for(const age of [from+.45,(WAKING_SHOTS[k+1]?.[0]??WAKING.over)-.25]){for(let t=Math.max(0,age-.4);t<age;t+=1/30)play(t,new Vector3(0,1.62,gap),side,cablesOver(f));play(age,new Vector3(0,1.62,gap),side,cablesOver(f));f.waking=age;cast.hidden=cast.alone=false;wakingCamera(view,cast,f);
      const {position:eye}=view.camera,y=eye.y-CABIN_FLOOR_Y[floor],label=`${shot}, ${side>0?'right':'left'}, deck ${floor}, ${gap} m`;
      assert.ok(y>.2&&y<2.7,label);assert.ok(['seized','lift','beast'].includes(shot)?eye.z>viewingWallFaceZ(y)+.5:eye.z<viewingWallFaceZ(y)-.12,`${label}: ${eye.z.toFixed(2)}`);assert.ok(eye.z>1.3,label);
      const lane=Math.min(2,f.curtisZ),world=name=>{const p=at(name);return new Vector3(f.curtisX-side*p.z,CABIN_FLOOR_Y[floor]+p.y,lane+side*p.x);},see=p=>p.project(view.camera);
      if(shot==='milo'){assert.ok(cast.hidden);const p=see(new Vector3(f.miloX,CABIN_FLOOR_Y[floor]+1.62,f.miloZ));assert.ok(Math.abs(p.x)<.5&&Math.abs(p.y)<.6&&p.z<1,label);continue;}
      assert.ok(!cast.hidden);
      for(const name of shot==='hands'?['R_wrist','L_wrist']:shot==='plead'?['head','L_wrist']:['head']){const p=see(world(name));assert.ok(Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&p.z<1,`${label}: ${name} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`);}
      // Milo is never between him and the camera.
      assert.ok(cast.alone||['seized','eyes'].includes(shot),label);}
    }
  }
});

test('no part of him jumps as he begins to speak, or is cut short',()=>{
  actor.last=1e9;let last=null,t=0;
  // (each of them as it was recorded; now one is said to the end, now it is taken from him in the middle)
  for(const [n,[word,id]]of WORDS.flatMap(word=>(word.takes??[word.id]).map(id=>[word,id])).entries()){
    const line=[1,0,'CURTIS',word.ja,word.en,id],words={word,line},seconds=voiceOf(line).seconds*(n%2?.45:1),from=t;
    for(;t-from<seconds+2;t+=dt){
      const at=t-from,on=at>1&&at<1+seconds;
      actor.pose(80+t,{gait:pursuitGait(frame,CONTROL_AT+t,{stride:1.2*t,stepWeight:1,time:9,side:-1}),menace:.6,look:new Vector3(0,1.4,3),acts:{talk:on?{say:wordAt(words,at),gone:goneAt(words,at)}:null}});
      const now=['head','chest','L_wrist'].map(n=>c.D[n].clone());if(last)now.forEach((q,n)=>assert.ok(q.angleTo(last[n])*60<16,`${id}: ${['head','chest','L_wrist'][n]} at ${(q.angleTo(last[n])*60).toFixed()} rad/s at ${at.toFixed(2)} s`));last=now;
    }
  }
});
