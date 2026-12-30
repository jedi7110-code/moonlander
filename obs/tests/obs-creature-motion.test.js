import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {loadActor,surface,SCALE} from './creature-rig.js';
import {depths} from './support/creature-depths.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {CabinFight,incidentFrame,CONTROL_AT,FALL_SECONDS,CREATURE,GUARD} from '../src/obs/curtis-incident.js';
import {feedingFrame,FEED_END} from '../src/obs/incident-feeding.js';

const actor=await loadActor(),c=actor.creature,frame=incidentFrame(CONTROL_AT),look=new Vector3(0,1.4,3);
const CEILING=2.875;
const walk=(stride,time=0,weight=1)=>pursuitGait(frame,CONTROL_AT+time,{stride,stepWeight:weight,time,side:-1});
const at=name=>actor.group.worldToLocal(c.group.localToWorld(c.P[name].clone()));
const knuckles=s=>['f0','f1','f2','f3'].reduce((sum,f)=>sum.add(at(s+'_'+f+'b')),new Vector3()).multiplyScalar(.25);
const low=(points,test)=>points.reduce((y,p)=>test(p.bone)?Math.min(y,p.y):y,9);
const fresh=()=>{actor.last=1e9;};

test('standing still, both fists and both soles carry the weight on the deck',()=>{
  for(const t of [1,3.3,7.9]){
    fresh();actor.pose(t,{gait:walk(0,t,0),look,menace:1});
    const points=surface(actor,{step:2});
    for(const part of [/^R_(f|t|wrist)/,/^L_(f|t|wrist)/,/^R_(ankle|ball)/,/^L_(ankle|ball)/]){
      const y=low(points,b=>part.test(b));
      assert.ok(y>-.018&&y<.012,part+' at '+y.toFixed(3)+' m');
    }
  }
});

test('planted hands and feet hold their place on the deck through every gait',()=>{
  for(const speed of [.92,1.34,1.9]){
    fresh();
    let last=null;
    for(let i=0;i<150;i++){
      const t=i/60,gait=walk(speed*t,t);
      actor.pose(t,{gait,look,menace:.5});actor.group.updateMatrixWorld(true);
      const now={R:knuckles('R'),L:knuckles('L'),r:at('R_ball'),l:at('L_ball')};
      const steps=[gait.hands[0].step,gait.hands[1].step,gait.feet[0].step,gait.feet[1].step];
      if(last)Object.keys(now).forEach((k,n)=>{
        // The knuckles roll, so allow for the arc they make over the ground.
        if(steps[n]>.10&&steps[n]<.42&&last.steps[n]>.10){
          const slip=Math.abs(now[k].z-last.now[k].z+speed/60);
          assert.ok(slip<.010,k+' slides '+(slip*1000).toFixed(1)+' mm in one frame at '+speed+' m/s, step '+steps[n].toFixed(2));
        }
      });
      if(i%10===0){
        const points=surface(actor,{step:5});
        assert.ok(low(points,()=>true)>-.03,'a limb sinks into the deck');
        assert.ok(Math.max(...points.map(p=>p.y))<2.45);
      }
      last={now,steps};
    }
  }
});

test('no joint jumps while he strikes, recoils, shields his face or falls',()=>{
  const cases={
    swipe:t=>({acts:t<.88?{swipe:t}:{}}),smash:t=>({acts:t<GUARD.recovery?{smash:t}:{}}),
    table:t=>({acts:t<GUARD.recovery?{table:{age:t,side:-1}}:{}}),
    stun:t=>({acts:t<.92?{stun:t}:{}}),spray:t=>({acts:{spray:t>.3&&t<1}}),
    // Struck halfway through his own blow, and sprayed while reaching up.
    interrupted:t=>({acts:t<.42?{swipe:t}:t<1.34?{stun:t-.42}:{}}),
    doused:t=>({acts:t<.35?{smash:t}:{spray:t<.9}}),
    fall:t=>({acts:{fall:Math.min(FALL_SECONDS,t)}})
  };
  for(const [name,at] of Object.entries(cases)){
    fresh();let last=null;const settle=.3;
    for(let i=0;i<=150;i++){
      const t=i/75-settle,o=t<0?{acts:{}}:at(t);
      actor.pose(10+t,{gait:walk(0,t+1,0),look,menace:.6,...o});
      const now=Object.fromEntries(c.order.map(n=>[n,{p:c.P[n].clone(),q:c.D[n].clone()}]));
      if(last)for(const n of ['pelvis','chest','head','R_elbow','L_elbow','R_wrist','L_wrist','R_knee','L_knee']){
        const speed=now[n].p.distanceTo(last[n].p)*75,turn=now[n].q.angleTo(last[n].q)*75;
        assert.ok(speed<(/wrist|elbow/.test(n)?17:9),name+': '+n+' moves at '+speed.toFixed(1)+' m/s at '+t.toFixed(2));
        assert.ok(turn<(/wrist|elbow/.test(n)?42:26),name+': '+n+' turns at '+turn.toFixed(0)+' rad/s at '+t.toFixed(2));
      }
      last=now;
    }
  }
});

test('blows land where the fight says, below the ceiling',()=>{
  const strike=(acts,age)=>{fresh();actor.pose(5,{gait:walk(0,1,0),look,menace:.6,acts});return surface(actor,{step:4});};
  const claws=strike({swipe:.57}).filter(p=>/^R_f/.test(p.bone));
  const reach=Math.max(...claws.map(p=>p.z));
  assert.ok(reach>CREATURE.reach-.1,'claws reach '+reach.toFixed(2)+' m');
  assert.ok(claws.some(p=>Math.abs(p.x)<.3&&p.y>.9&&p.y<1.75));
  const fists=strike({smash:GUARD.impact}).filter(p=>/^[RL]_f/.test(p.bone));
  assert.ok(fists.some(p=>p.z>GUARD.reach&&p.y<1.75&&p.y>.9));
  for(const side of [-1,1]){
    const hand=strike({table:{age:GUARD.impact,side}}).filter(p=>(side>0?/^R_f/:/^L_f/).test(p.bone));
    const y=Math.min(...hand.map(p=>p.y));
    assert.ok(Math.abs(y-.78)<.14,'fist meets the tabletop at '+y.toFixed(2));
    assert.ok(hand.every(p=>p.x*side<-.5));
  }
  for(const [name,end] of [['swipe',.88],['smash',GUARD.recovery],['table',GUARD.recovery]])for(let age=.04;age<end;age+=.04){
    const top=Math.max(...strike({[name]:name==='table'?{age,side:1}:age}).map(p=>p.y));
    assert.ok(top<CEILING-.03,name+' reaches '+top.toFixed(2)+' m at '+age.toFixed(2));
  }
});

test('the body comes down on the deck from any stride and rests there',()=>{
  for(const stride of [0,.32,.65,.95,1.23])for(const toward of [-1,1]){
    fresh();
    for(let i=0;i<=22;i++){
      const age=FALL_SECONDS*i/22;
      actor.pose(20+age,{gait:walk(stride,1+age,Math.max(0,1-6*age)),look,acts:{fall:age,toward}});
      if(i%2)continue;
      const points=surface(actor,{step:4}),y=low(points,()=>true);
      assert.ok(y>-.06,'below the deck by '+(-y).toFixed(3)+' m at '+age.toFixed(2)+' s, stride '+stride);
      if(i<22)continue;
      assert.ok(y>-.04);
      assert.ok(low(points,b=>/^spine|^chest|hip$/.test(b))<.03,'trunk hangs over the deck');
      assert.ok(Math.abs(low(points,b=>/^head|^jaw/.test(b)))<.03,'skull hangs over the deck');
      assert.ok(Math.max(...points.map(p=>p.y))<1.45);
      // His face is turned to the side the cabin is watched from.
      const face=new Vector3(0,0,1).applyQuaternion(c.D.head);
      assert.ok(face.x*toward>.55,'face turned away');
    }
  }
});

test('he takes Milo in with his own jaws, in line with the body and clear of the ceiling',()=>{
  fresh();
  for(let i=0;i<=FEED_END*20;i++){
    const t=i/20,pose=feedingFrame(t);
    actor.pose(t,{gait:walk(1.8,t,0),look,acts:{feed:pose}});
    if(pose.open>.99){
      const {at,out}=actor.mouth(),angle=Math.atan2(-out.y,out.z);
      assert.ok(Math.abs(angle-Math.min(1,pose.angle))<.12,'mouth is off the line at '+t);
      assert.ok(at.y*SCALE>1.4);
    }
    if(i%8===0)assert.ok(Math.max(...surface(actor,{step:7}).map(p=>p.y))<CEILING-.22,'he meets the overhead beam at '+t);
  }
});

test('limbs stay continuous through real pursuits, past furniture and over every flight',()=>{
  const chase=(up,gap)=>f=>f.gap>gap?{}:{left:f.side===1,right:f.side===-1,up};
  let flights=0,tucks=0;
  for(const keys of [()=>({left:true}),chase(false,99),chase(true,99),chase(false,4.2),chase(true,4.2)]){
    const f=new CabinFight();fresh();
    let last=null,step={},stride=-1;
    for(let i=0;i<60*60&&!f.finished&&f.life>0;i++){
      f.update(1/60,keys(f),()=>{});
      const t=CONTROL_AT+f.time,gait=pursuitGait(frame,t,f);
      actor.pose(t,{gait,look,menace:.3});
      if(f.curtisStairs)flights++;if(gait.tuck>.1&&!f.curtisStairs)tucks++;
      const now=Object.fromEntries(['R_ankle','L_ankle','R_wrist','L_wrist'].map(n=>[n,{p:c.P[n].clone().multiplyScalar(SCALE),q:c.D[n].clone()}]));
      // The route holds him for a single tick as he enters a stairwell.
      if(f.stride===stride)last=null;
      if(last)for(const n in now){
        const move=now[n].p.clone().sub(last[n].p),turn=now[n].q.angleTo(last[n].q);
        if(step[n]){
          const kick=move.distanceTo(step[n].move),twist=Math.abs(turn-step[n].turn);
          assert.ok(kick<.15&&twist<.17,n+' jumps '+(100*kick).toFixed(0)+' cm, '+(57.3*twist).toFixed(0)+' degrees at '+f.time.toFixed(2)+' s');
        }
        step[n]={move,turn};
      }else step={};
      last=now;stride=f.stride;
    }
  }
  assert.ok(flights>2000&&tucks>100);
});

test('the jet raises his arm over his face, and letting go of it does not cancel the next blow',()=>{
  const hold=(t,o)=>actor.pose(t,{gait:walk(0,t,0),look,menace:.6,...o});
  fresh();hold(1,{});
  const rest=at('L_wrist').y;
  for(let i=1;i<=60;i++)hold(1+i/60,{acts:{spray:true}});
  const face=at('head'),guard=at('L_wrist');
  assert.ok(guard.y>rest+.9&&Math.abs(guard.y-face.y)<.45&&guard.z>face.z&&Math.abs(guard.x-face.x)<.45,'arm is not across the face');
  // The spray stops as the smash or the table blow begins.
  for(const acts of [age=>({smash:age}),age=>({table:{age,side:-1}})]){
    const reach=spray=>{
      fresh();let t=1;hold(t,{});
      for(let i=0;i<60;i++)hold(t+=1/60,{acts:{spray}});
      for(let age=1/60;age<GUARD.impact;age+=1/60)hold(t+=1/60,{acts:acts(age)});
      return at('L_wrist');
    };
    assert.ok(reach(true).distanceTo(reach(false))<.30,'the fading shield holds back the left fist');
  }
});

test('a hit snaps his head back, and he looks round for Milo without flipping',()=>{
  const nose=()=>new Vector3(0,0,1).applyQuaternion(c.D.head),hold=(to,acts={})=>{fresh();actor.pose(4,{gait:walk(0,1,0),look:to,menace:1,acts});return nose();};
  assert.ok(hold(look,{stun:.055}).angleTo(hold(look))>.3);
  assert.ok(hold(new Vector3(3,1.4,3)).x>.35&&hold(new Vector3(-3,1.4,3)).x<-.35);
  let last=null;
  for(let a=-Math.PI*1.2;a<Math.PI*1.2;a+=.02){
    const now=hold(new Vector3(4*Math.sin(a),1.4,4*Math.cos(a)));
    if(last)assert.ok(now.angleTo(last)<.05,'head flips at '+a.toFixed(2));
    last=now;
  }
});

test('both palms hold the tube on the way up',()=>{
  for(const side of [-1,1]){
    const f=new CabinFight({x:0,y:-30,z:0});
    Object.assign(f,{floor:2,side,curtisX:side*3,miloX:0});fresh();
    let held=[0,0];
    for(let i=0;i<2400&&held.some(n=>n<20);i++){
      f.update(1/60,{left:side>0,right:side<0,up:true});
      const t=CONTROL_AT+f.time,gait=pursuitGait(frame,t,f);actor.pose(t,{gait,look});
      for(const [j,limb] of ['RF','LF'].entries()){
        const h=gait.hands[j];if(!(h.rail>.99))continue;
        const palm=c.P[limb[0]+'_wrist'].clone().add(new Vector3(0,-.150,.030).multiplyScalar(j?.78:1).applyQuaternion(c.D[limb[0]+'_wrist'])).multiplyScalar(SCALE);
        assert.ok(Math.abs(palm.y-h.lift*CREATURE.height)<.05,'palm is off the rail by '+(palm.y-h.lift*CREATURE.height).toFixed(3));
        assert.ok(Math.abs(palm.x-h.x*CREATURE.width)<.05);
        held[j]++;
      }
    }
    assert.ok(held.every(n=>n>=20));
  }
});

test('in none of his blows, nor shielding his face, does an arm go into him, and no elbow folds up flat',()=>{
  const angle=s=>{const [a,b,d]=['shoulder','elbow','wrist'].map(n=>c.P[s+'_'+n]);return a.clone().sub(b).angleTo(d.clone().sub(b))*180/Math.PI;};
  for(const [name,times,acts]of [['smash',[.22,.33,.42],t=>({smash:t})],['swipe',[.2,.45,.62],t=>({swipe:t})],['right on the table',[.32],t=>({table:{age:t,side:1}})],['left on the table',[.32],t=>({table:{age:t,side:-1}})],['shield',[1.2],()=>({spray:true})]]){
    fresh();let k=0;for(let t=0;k<times.length;t+=1/60){actor.pose(t,{gait:walk(0,t,0),acts:acts(t),look,menace:.6});if(t<times[k])continue;k++;
      for(const s of ['R','L'])assert.ok(angle(s)>33,`${name}: an elbow at ${angle(s).toFixed()} degrees`);
      for(const [where,d]of Object.entries(depths(actor,29).deep))assert.ok(d<.015,`${name} at ${t.toFixed(2)} s: ${where} by ${(d*1000).toFixed()} mm`);}
  }
});
