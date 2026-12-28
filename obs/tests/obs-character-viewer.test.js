import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {posedPoints,wearClothes} from './support/clothes.js';
import {character} from './support/arm-motions.js';
import {CREW_GESTURES,STANDING,createCrewIdle,createStance} from '../src/obs/crew-idle.js';
import {armExcess} from '../src/obs/arm-limits.js';
import {APPROVED_RESTS,approvedRestTime} from '../src/obs/cat-approved-rest.js';
import {LUCY_GESTURES,createLucyIdle} from '../src/obs/lucy-idle.js';
import {DROID_GESTURES,createDroidIdle} from '../src/obs/droid-idle.js';
import {SUBJECTS,observationPage} from '../src/obs/observation-nav.js';

wearClothes();
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
// The same row of numbers every time.
const dice=(seed=7)=>()=>(seed=(seed*16807)%2147483647)/2147483647;
const V=()=>new T.Vector3();

// What was counted of 250 people who did not know they were watched: studies/standing/README.md.
test('he changes the way he stands as often as people do, a fifth of the time on both legs',()=>{
  for(const seed of [1,2,3]){
    const stance=createStance({random:dice(seed*7919)}),spells=[];let last=null,from=0,both=0,away=0,one=0;const dt=.05,n=20*3600*6;
    for(let i=0;i<n;i++){
      const {on,feet,moving}=stance.update(dt);
      if(last!==null&&on!==last){spells.push({on:last,seconds:(i-from)*dt});from=i;if(last)assert.notEqual(on,last);}
      last=on;assert.ok(feet.filter(f=>f.swing>0).length<=1,'never both feet in the air');
      if(on===0)both++;else if(!moving){one++;if(feet.find(f=>f.side===-on).away)away++;assert.equal(feet.find(f=>f.side===on).away,false,'the foot that carries him is under him');}
    }
    const mean=spells.reduce((a,s)=>a+s.seconds,0)/spells.length,share=f=>spells.filter(f).length/spells.length;
    assert.ok(Math.abs(mean-STANDING.mean)<2.5,`${mean} s`);
    assert.ok(Math.abs(share(s=>s.seconds<60)-.93)<.04,`${share(s=>s.seconds<60)} within a minute`);
    assert.ok(Math.abs(share(s=>s.on===0)-.21)<.04,`${share(s=>s.on===0)} on both`);assert.ok(Math.abs(both/n-.21)<.05,`${both/n} of the time`);
    assert.ok(Math.abs(share(s=>s.on===1)-share(s=>s.on===-1))<.08,'neither leg is the favourite');
    assert.ok(away/one>.6&&away/one<.95,`the idle foot put aside ${away/one} of the time`);
  }
});
test('left alone, a man stands on one leg or both, puts a foot elsewhere and stirs a little, and nothing slides or jumps',()=>{
  const root=character(),idle=createCrewIdle(root,{random:dice(),rest:[1.5,4]}),{arms,legs,head,chest}=root.userData,dt=1/30;
  const parts=[head,...arms.flatMap(a=>[a.arm,a.elbow,a.hand]),...legs.flatMap(l=>[l.knee,l.boot])],joints=[...arms.flatMap(a=>[a.arm,a.elbow,a.hand]),head,chest];
  const seen=new Set(),knees={carries:[],idle:[]};let still=0,longest=0,before=null,steps=0;
  for(let i=0;i<30*150;i++){
    const now=idle.update(dt),{on,feet,moving}=now.stance;if(now.gesture)seen.add(now.gesture);
    const turns=joints.map(j=>j.quaternion.clone()),at=parts.map(p=>p.getWorldPosition(V()));
    const boots=legs.map(({boot,side})=>({side,at:boot.getWorldPosition(V()),swing:feet.find(f=>f.side===side).swing}));
    for(const {side,at}of boots)assert.ok(at.distanceTo(idle.feet.find(f=>f.side===side).position)<.0005,'the leg reaches its foot');
    if(before){
      still=Math.max(...turns.map((q,k)=>q.angleTo(before.turns[k])))<1e-6?still+1:0;longest=Math.max(longest,still);
      at.forEach((p,k)=>assert.ok(p.distanceTo(before.at[k])/dt<.9,`part ${k} at ${p.distanceTo(before.at[k])/dt} m/s, ${i*dt} s`));
      boots.forEach((b,k)=>{if(!b.swing&&!before.boots[k].swing)assert.ok(b.at.distanceTo(before.boots[k].at)<.0005,'a foot on the deck stays there');if(b.swing&&!before.boots[k].swing)steps++;});
    }
    before={turns,at,boots};
    for(const arm of arms){assert.ok(arm.hand.getWorldPosition(V()).y<1.12,'no hand goes to the face or the waist');for(const [k,v]of Object.entries(armExcess(arm)))assert.ok(v<1e-6,`${k} ${v}`);}
    for(const {boot}of legs)for(const p of [[0,-.107,-.09],[0,-.107,.175]])assert.ok(boot.localToWorld(V().set(...p)).y>-.002,'no sole goes through the deck');
    if(on&&!moving)for(const {knee,side}of legs)knees[side===on?'carries':'idle'].push(knee.rotation.x);
  }
  assert.deepEqual([...seen].sort(),[...CREW_GESTURES].sort());assert.ok(!CREW_GESTURES.some(g=>/cheek|nose|ear|waist|face/.test(g)));
  assert.ok(steps>=2,`${steps} steps`);assert.ok(longest<2,`he stood like a statue for ${longest} frames`);
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;assert.ok(mean(knees.idle)-mean(knees.carries)>.05,'the knee that carries him is the straighter');
});
test('seen from the side his weight is over the middle of the foot that carries him, not behind his heels',()=>{
  const root=character(),idle=createCrewIdle(root,{random:dice(5)}),{bodySkin:skin,legs,arms}=root.userData,index=skin.userData.wholeBody.array,x=V(),seen=new Set(),leads=[];root.rotation.y=0;
  for(let k=0;k<16;k++){
    let now;for(let i=0;i<120;i++)now=idle.update(1/10);
    while(now.stance.moving||now.gesture)now=idle.update(1/10);
    const p=posedPoints(skin).map(q=>root.worldToLocal(q)),mid=V(),at=o=>root.worldToLocal(o.getWorldPosition(V()));let size=0;
    // the middle of the whole body, taken as equally heavy throughout
    for(let i=0;i<index.length;i+=3){const a=p[index[i]],b=p[index[i+1]],c=p[index[i+2]],v=a.dot(x.crossVectors(b,c))/6;size+=v;mid.addScaledVector(a.clone().add(b).add(c),v/4);}
    mid.divideScalar(size);const {on}=now.stance;seen.add(on);
    // (on both legs, between the two)
    const carry=legs.filter(l=>!on||l.side===on),ahead=mid.z-carry.reduce((s,l)=>s+at(l.boot).z,0)/carry.length;leads.push(ahead);
    assert.ok(ahead>.020&&ahead<.070,`${(ahead*100).toFixed(1)} cm before the ankle, on ${on}`);
    const hips=(at(legs[0].leg).z+at(legs[1].leg).z)/2,shoulders=(at(arms[0].arm).z+at(arms[1].arm).z)/2;assert.ok(shoulders-hips>.005&&shoulders-hips<.045,`shoulders ${((shoulders-hips)*100).toFixed(1)} cm before the hips`);
  }
  assert.ok(seen.size>=2);const mean=leads.reduce((a,b)=>a+b)/leads.length;assert.ok(Math.abs(mean-.045)<.008,`${(mean*100).toFixed(1)} cm on the whole`);
});
test('all in all something changes every twenty seconds, at no fixed time: most of the while he merely stands',()=>{
  const root=character(),idle=createCrewIdle(root,{random:dice(11)}),starts=[],dt=.25,n=40*60/dt;let busy=0,shifts=0,before=null,on=null;
  for(let i=0;i<n;i++){
    const {gesture,stance}=idle.update(dt);if(gesture)busy++;if(gesture&&!before)starts.push(i*dt);before=gesture;
    if(on!==null&&stance.on!==on)shifts++;on=stance.on;
  }
  const gaps=starts.slice(1).map((t,i)=>t-starts[i]),every=n*dt/(starts.length+shifts);
  assert.ok(every>17&&every<24,`one change every ${every} s: ${starts.length} small ones, ${shifts} of stance`);
  assert.ok(busy/n<.12,`busy ${busy/n}`);assert.ok(Math.min(...gaps)>32);assert.ok(Math.max(...gaps)-Math.min(...gaps)>15,'not like clockwork');
});
test('Lucy does everything in her own time, stands between two poses, and comes when asked',()=>{
  const idle=createLucyIdle({random:dice(3)}),order=[];
  for(let i=0;i<60*600;i++){
    const now=idle.update(1/60);if(order.at(-1)!==now.gesture)order.push(now.gesture);
    assert.ok(now.pose.remaining>=0&&Math.abs(now.yaw)<1&&Math.abs(now.pitch)<.5&&now.ears>=0&&now.ears<=.7);
    if(now.gesture==='stretch')assert.ok(Math.abs(now.yaw)<.8);
  }
  assert.deepEqual([...new Set(order)].sort(),[...LUCY_GESTURES].sort());
  order.forEach((name,i)=>{if(i&&name!=='look')assert.equal(order[i-1],'look');});
  for(const name of ['groom','stretch','sit','look']){
    idle.ask(name);let t=0;while(idle.update(1/60).gesture!==name&&t<12)t+=1/60;assert.ok(t<12,`${name} is not kept waiting`);
  }
  // Asked to sit while she is getting up from sitting: she sits down again.
  const again=createLucyIdle({random:dice(4)});
  again.ask('sit');while(again.update(1/60).gesture!=='sit');again.ask('look');for(let i=0;i<30;i++)again.update(1/60);again.ask('sit');
  const next=[];for(let i=0;i<180;i++)next.push(again.update(1/60).gesture);assert.ok(next.every(g=>g==='sit'),next.join());
  assert.throws(()=>idle.ask('fly'));
});
test('Lucy gets up out of a stretch the way she went down into it, not from one moment to the next',()=>{
  const {exit}=APPROVED_RESTS.stretch;
  for(const calledAt of [null,1,6]){
    const idle=createLucyIdle({random:dice(5)});let now=idle.update(1/60);idle.ask('stretch');
    for(let i=0;now.gesture!=='stretch'&&i<1200;i++)now=idle.update(1/60);
    let clip=0,jump=0,length=0;
    for(let i=0;now.gesture==='stretch'&&i<1200;i++){
      if(calledAt!==null&&i===calledAt*60)idle.ask('sit');
      const at=approvedRestTime('stretch',now.pose.actionTime,now.pose.remaining);jump=Math.max(jump,Math.abs(at-clip));clip=at;length=now.pose.actionTime;now=idle.update(1/60);
    }
    assert.ok(jump<.04,`called at ${calledAt}: the clip jumps by ${jump.toFixed(2)} s`);
    assert.ok(clip>APPROVED_RESTS.stretch.duration-.05,`called at ${calledAt}: she stops getting up ${(APPROVED_RESTS.stretch.duration-clip).toFixed(2)} s early`);assert.ok(length>exit);
  }
});
test('3817 shifts his weight, looks at a hand and changes face, without a jump',()=>{
  const idle=createDroidIdle({random:dice(5)}),faces=new Set();let before=null,hands=0;
  for(let i=0;i<60*400;i++){
    const now=idle.update(1/60);faces.add(now.expression);if(now.gesture==='hand')hands++;
    if(before){
      for(const k of ['yaw','pitch','tilt'])assert.ok(Math.abs(now[k]-before[k])<.08,`${k} jumps at ${i/60}`);
      assert.ok(Math.abs(now.pose.bodyX-before.pose.bodyX)<.002);assert.ok(Math.abs(now.weight-before.weight)<.05);
    }
    before=now;
  }
  assert.ok(hands>0);assert.ok(faces.size>=3);
  for(const name of DROID_GESTURES)idle.ask(name);assert.throws(()=>idle.ask('fly'));
});

test('the observation mode is one key of the cabin, and its pages are built and served',async()=>{
  const html=await read('../src/obs.html'),main=await read('../src/obs/main.js'),config=await read('../vite.config.js'),vercel=JSON.parse(await read('../../vercel.json'));
  assert.doesNotMatch(html+main,/obs-characters/,'the crew are reached from the ship, not by a second key');
  const handler=main.match(/\$\('obs-exterior'\)\.addEventListener\([\s\S]*?\n\}\);/)?.[0];
  assert.match(handler,/if\(games\.open\|\|exterior\.open\)return;/);assert.match(handler,/exterior\.show\(\)/);
  assert.match(config,/characterViewer: .*character-viewer\.html/);
  const routes=vercel.rewrites.filter(r=>r.source==='/obs/character-viewer.html');assert.deepEqual(routes.map(r=>r.destination),['/obs/dist/character-viewer.html']);
  // Nobody is given orders: there are keys for who and into what, none for what they do, and none for the angle: that is the hand's.
  const page=await read('../src/character-viewer.html')+await read('../src/character-viewer.js');assert.doesNotMatch(page,/gesture|\.ask\(|id="views"/);
});
test('from the ship to anybody on board and back, with the language and the way out kept',async()=>{
  const {CAST}=await import('../src/obs/character-cast.js');
  assert.deepEqual(SUBJECTS.map(s=>s.id),['ship','milo','curtis','lucy','droid','mouse']);
  assert.deepEqual(CAST.map(c=>c.id),['milo','curtis','lucy','droid','mouse'],'the creature is not one of them: Curtis turns into it');
  for(const {label}of SUBJECTS)assert.ok(label.ja&&label.en);
  const start='?embedded=1&core=2.6&phase=12&viewer=free&panelLines=soft&planetScale=enhanced&lang=en';
  const out=new URL(observationPage('curtis',start),'http://x/obs/'),query=Object.fromEntries(out.searchParams);
  assert.equal(out.pathname,'/obs/character-viewer.html');assert.equal(query.who,'curtis');assert.equal(query.lang,'en');assert.equal(query.embedded,'1');
  const back=new URL(observationPage('ship',out.search),'http://x/obs/');
  assert.equal(back.pathname,'/obs/ship-exterior-study.html');assert.deepEqual(Object.fromEntries(back.searchParams),Object.fromEntries(new URLSearchParams(start)));
  // Straight from a bookmark of somebody's own page.
  const bare=new URL(observationPage('ship','?who=milo'),'http://x/obs/').searchParams;
  assert.equal(bare.get('viewer'),'free');assert.equal(bare.get('panelLines'),'soft');assert.equal(bare.has('who'),false);
  for(const path of ['../src/character-viewer.html','../src/ship-exterior-study.html'])assert.match(await read(path),/observation-nav\.css[\s\S]*<div id="subjects">/);
});
