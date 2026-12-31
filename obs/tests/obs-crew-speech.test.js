import test from 'node:test';
import assert from 'node:assert/strict';
import {speechTrack,mouthAt,shoutAt,speakLine} from '../src/obs/crew-speech.js';
import {lines,subtitles,voiceOf} from '../src/obs/incident-lines.js';
import {CURTIS_VOICE,MILO_VOICE} from '../src/obs/milo-voice.js';
import {incidentAudio} from '../src/obs/incident-audio.js';
import {BattleCalls,CALLS} from '../src/obs/incident-battle.js';
import {WAKING_LINES} from '../src/obs/incident-waking.js';
import {CabinFight} from '../src/obs/curtis-incident.js';
import {CABIN_SOUNDS} from '../src/obs/sound-library.js';
import {crewHead,crewHeadData} from './support/head.js';

const spoken=[...lines,...subtitles,...WAKING_LINES].filter(line=>line[2]==='MILO');
// The mouth over a whole line, 120 times a second.
const sample=(mouth,seconds)=>{const keys=speechTrack(mouth),out=[];for(let t=0;t<=seconds;t+=1/120)out.push({t,...mouthAt(keys,t)});return out;};

test('every line Milo speaks has a voice that is done before its caption goes',()=>{
  // (in the film, where Curtis comes to himself, and in the fight what he calls out now and then)
  assert.equal(spoken.length,12);assert.deepEqual(new Set([...spoken.map(line=>line[5]),...CALLS.flatMap(call=>call.takes??[call.id])]),new Set(Object.keys(MILO_VOICE)));
  // (a caption in the fight lasts as long as its voice: BattleCalls)
  const clips=[],called=CALLS.flatMap(call=>(call.takes??[call.id]).map(id=>[0,MILO_VOICE[id].seconds,,,call.en,id]));
  for(const [from,to,,,words,id,wait=0]of [...spoken,...called]){
    const clip=MILO_VOICE[id];if(!clips.includes(clip))clips.push(clip);
    assert.ok(clip.seconds+wait<=to-from+.01,`${words} takes ${clip.seconds+wait} s of ${(to-from).toFixed(2)}`);
    const all=sample(clip.mouth,clip.seconds);
    assert.ok(Math.max(...all.map(m=>m.open))>.25,`${words}: the mouth opens`);
    assert.equal(all[0].open,0);assert.ok(all.at(-1).open<.05,`${words}: shut at the end`);
    for(let i=1;i<all.length;i++)assert.ok(Math.abs(all[i].open-all[i-1].open)<.35,`${words}: no snap at ${all[i].t.toFixed(2)}`);
  }
  // behind the cries, one after another, all inside the reel
  clips.sort((a,b)=>a.at-b.at);assert.ok(clips[0].at>=21.45);
  for(let i=1;i<clips.length;i++)assert.ok(clips[i].at>=clips[i-1].at+clips[i-1].seconds+.1);
  assert.ok(clips.at(-1).at+clips.at(-1).seconds<=CABIN_SOUNDS.incidentVoices.duration);
});
test('he speaks English in every language of the cabin, and nobody is given a voice he has not got',()=>{
  for(const line of spoken)assert.equal(voiceOf(line),MILO_VOICE[line[5]],line[4]);
  assert.equal(voiceOf(undefined),null);
  // Curtis has words until the change takes him; after that his cries are the recorded ones (incident-audio.js)
  const his=lines.filter(line=>line[2]==='CURTIS'),end=Math.max(...Object.values(MILO_VOICE).map(c=>c.at+c.seconds));
  assert.deepEqual(his.map(voiceOf),[CURTIS_VOICE.arm,CURTIS_VOICE.swelling,null]);
  for(const [from,to,,,words,id]of his.slice(0,2)){
    const clip=CURTIS_VOICE[id],mouth=sample(clip.mouth,clip.seconds);
    assert.ok(clip.seconds<=to-from,`${words} takes ${clip.seconds} s`);assert.ok(clip.at>end+.1&&clip.at+clip.seconds<=CABIN_SOUNDS.incidentVoices.duration);
    assert.ok(Math.max(...mouth.map(m=>m.open))>.8,'he screams with his mouth open');assert.ok(mouth.at(-1).open<.05);
    let most=0,step=0,last=0;for(let t=-.15;t<=clip.seconds+.25;t+=1/60){const now=shoutAt(clip.mouth,t);most=Math.max(most,now);step=Math.max(step,Math.abs(now-last));last=now;}
    assert.equal(last,0);assert.ok(most>.6&&most<=1&&step<.16,`his body goes with it: ${most.toFixed(2)}, ${step.toFixed(2)} a frame`);
  }
  for(const line of subtitles)if(line[2]!=='MILO')assert.equal(voiceOf(line),null);
});
test('captions do not run into each other',()=>{
  for(const film of [lines,subtitles,WAKING_LINES])for(let i=1;i<film.length;i++)assert.ok(film[i][0]>=film[i-1][1]);
});
test('the vowels can be told apart, and m, b and p close the lips when they are heard',()=>{
  const at=sound=>sample(`0.10${sound} 0.40.`,.6).reduce((a,b)=>b.open>a.open?b:a);
  const [a,i,u,e,o]=[...'aiueo'].map(at);
  assert.ok(a.open>o.open&&o.open>i.open&&e.open>i.open);
  assert.ok(u.round>.5&&o.round>.5&&i.round<-.4&&e.round<-.2);
  const all=sample('0.10a 0.30m 0.38a 0.60.',.8),near=t=>all.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);
  assert.ok(near(.22).open>.8&&near(.30).open<.05&&near(.50).open>.8);
});
test('the same moment shows the same mouth, and silence shuts it',()=>{
  const head=crewHead('milo'),root={userData:{head}},morph=head.userData.face.morphTargetInfluences,{mouth}=MILO_VOICE.hurt;
  speakLine(root,mouth,.2);const first=[...morph];speakLine(root,mouth,1.1);speakLine(root,mouth,.2);
  assert.deepEqual([...morph],first);assert.ok(first[1]>.02);
  speakLine(root,mouth,-1);assert.equal(morph[1],0);
  speakLine(root,null);assert.equal(morph[1],0);assert.equal(morph[2],0);
});
test('his voice starts with the line, is never doubled, and goes on from where the film is after a pause',()=>{
  const calls=[],audio={audible:true,loadDeferred:async()=>{},stopVoice(v){v.stopping=true;},play(id,o){const v={id,...o};calls.push(v);return v;}};
  const sound=incidentAudio(audio),clip=MILO_VOICE.hurt,next=MILO_VOICE.stop;
  sound.syncSpeech(clip,-.1);assert.equal(calls.length,0,'a silence first');
  for(let t=0;t<.5;t+=1/60)sound.syncSpeech(clip,t);
  assert.equal(calls.length,1);assert.ok(Math.abs(calls[0].offset-clip.at)<1e-9&&Math.abs(calls[0].duration-clip.seconds)<1e-9);
  audio.audible=false;calls[0].stopping=true;sound.syncSpeech(clip,.5);assert.equal(calls.length,1);
  audio.audible=true;sound.syncSpeech(clip,.5);sound.syncSpeech(clip,.52);
  assert.equal(calls.length,2);assert.ok(Math.abs(calls[1].offset-clip.at-.5)<1e-9);
  calls[1].ended=true;sound.syncSpeech(clip,1.9);sound.syncSpeech(null,0);assert.equal(calls.length,2,'said once');
  sound.syncSpeech(next,0);assert.equal(calls.length,3);sound.stop();assert.ok(calls[2].stopping);
  // the same line in a second showing
  sound.syncSpeech(null,0);sound.syncSpeech(next,0);assert.equal(calls.length,4);
});
for(const who of ['milo','curtis'])test(`${who}: the opened mouth keeps its corners and is dark within, the face outside is not`,()=>{
  const head=crewHead(who),g=head.userData.face.geometry,{position,inside,normal}=g.attributes,jaw=g.morphAttributes.position[1],[mx,my,mz]=crewHeadData(who).mouth;
  let middle=0,corner=0,dark=0;
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)-mx),y=position.getY(i)-my,z=position.getZ(i);
    if(y<.02&&y>-.15&&z>mz-.5){if(x<.08)middle=Math.min(middle,jaw.getY(i));if(x>.55&&x<.62&&y>-.06)corner=Math.min(corner,jaw.getY(i));}
    if(inside.getX(i)>.9)dark++;
    // cheeks, lips, the angle of the jaw: whatever faces out at the sides, or lies in front
    if(z>mz-.05||x>.60&&normal.getX(i)*Math.sign(position.getX(i)-mx)>0)assert.ok(inside.getX(i)<.5,`skin at ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`);
  }
  assert.ok(middle<-.25,`the lower lip drops ${middle}`);assert.ok(corner>.6*middle,`the corner ${corner} stays behind`);
  assert.ok(dark>50,`${dark} points within`);
});

// A fight in which he only stands there or runs a little, until he falls, if not before `endures` s; what he calls out, and when.
function fought(seed,endures=0){
  let r=seed;const random=()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296);
  const fight=new CabinFight(),calls=new BattleCalls(random),heard=[],said=[];let last=null;
  for(let i=0;i<60*90&&!fight.finished;i++){
    const run=Math.floor(i/60)%4<2;if(fight.time<endures)fight.life=3;fight.update(1/60,{right:run},kind=>{heard.push([kind,fight.time]);calls.hear(kind,fight);});
    const line=calls.now(fight);if(line&&line!==last)said.push([line[5],line[0],line[1]]);last=line;
    if(fight.result)assert.equal(line,null,'nothing once he is down');
  }
  return {fight,heard,said};
}
test('attacked, he shouts now and then, never over his own groan; Curtis by his name he calls only where he comes to himself',()=>{
  let shouts=0,attacks=0,silent=0,pleas=0;
  for(let seed=1;seed<=120;seed++){
    const {heard,said}=fought(seed,seed%2?25:0);attacks+=heard.filter(([kind])=>kind==='snarl'||kind==='hurt').length;const count=id=>said.filter(call=>call[0]===id).length,stops=count('stop');shouts+=stops;silent+=!stops;pleas+=count('itsme');
    assert.ok(count('itsme')>=1&&count('itsme')<=2,'"It’s me!" the first time Curtis goes for him, and once more if a blow cuts it short');assert.equal(said.length,stops+count('itsme'));
    said.forEach(([id,from],i)=>{
      assert.ok(heard.some(([kind,t])=>['snarl','hurt'].includes(kind)&&from-t>=.09&&from-t<.8),'as he is attacked');
      for(const [kind,t]of heard)if(kind==='hurt')assert.ok(from<t||from-t>=.72,'after the groan');
      if(i&&id==='stop')assert.ok(from-said[i-1][2]>=6,'a while after the last time');
    });
  }
  assert.ok(shouts>60&&shouts<.5*attacks,`${shouts} shouts in ${attacks} attacks`);assert.ok(silent>5,`${silent} fights without`);assert.ok(!CALLS.some(call=>call.id==='curtis'));
});
test('words without a voice are never put on the screen; one that comes once comes once; a blow cuts him short',()=>{
  const fight={time:5,result:null},calls=new BattleCalls(()=>0,[{id:'nobody',on:'spray',after:0,chance:1,ja:'',en:''},{id:'stop',on:'spray',after:0,chance:1,once:true,ja:'よせ！',en:'Stop!'}]);
  calls.hear('spray',fight);assert.equal(calls.now(fight)?.[5],'stop');fight.time=5.4;calls.hear('hurt',fight);assert.ok(calls.cut);
  // (what he began to say can still be read, for a second in all)
  assert.equal(calls.now(fight)?.[5],'stop');fight.time=6.2;assert.equal(calls.now(fight),null);
  fight.time=40;calls.hear('spray',fight);assert.equal(calls.now(fight),null);
  const next={time:1,result:null};calls.hear('spray',next);assert.equal(calls.now(next)?.[5],'stop','a new fight starts afresh');
});
test('Lucy is heard once in a fight, on her own deck at once or else after a while, and he shouts at her to run: never in the middle of an attack',()=>{
  const at=(props,floor=2)=>{const fight={time:0,floor:1,stairs:null,hurt:0,pounce:0,result:null,life:3,curtisLife:6,...props};return {fight,calls:new BattleCalls(()=>0),floor};};
  const near=at({time:2,floor:2});assert.equal(near.calls.lucy(near.fight,2),true);near.fight.time=3;
  assert.equal(near.calls.now(near.fight)?.[5],'run');assert.equal(near.calls.lucy(near.fight,2),false,'once');
  const far=at({time:2});assert.equal(far.calls.lucy(far.fight,2),false);far.fight.time=7.5;
  for(const busy of [{pounce:.4},{hurt:.3},{stairs:{}},{result:'defeated'}]){const kept={...far.fight};Object.assign(far.fight,busy);assert.equal(far.calls.lucy(far.fight,2),false,JSON.stringify(busy));Object.assign(far.fight,kept);}
  assert.equal(far.calls.lucy(far.fight,2),true);
  // struck before he has got half of it out, he tries once more; the second time it stays at that
  for(const more of [true,false]){
    far.fight.time=far.calls.line[0]+.6;far.calls.hear('hurt',far.fight);assert.ok(far.calls.cut);far.fight.time+=20;
    assert.equal(far.calls.lucy(far.fight,2),more);
  }
});
test('a blow before he has begun puts his words off until the groan is over; one that cuts him short does not swallow what he says next',()=>{
  const fight={time:8,floor:1,stairs:null,hurt:0,pounce:0,result:null,life:2,curtisLife:6},calls=new BattleCalls(()=>0,[{id:'curtis',on:'hurt',after:.95,chance:1,once:true,always:true,ready:f=>f.life===1,ja:'……カーティス？',en:'…Curtis?'},...CALLS]);
  calls.lucy(fight,2);fight.time=8.6;calls.hear('hurt',fight);
  for(;fight.time<9.4;fight.time+=1/60)assert.equal(calls.now(fight),null);
  fight.time=9.6;assert.equal(calls.now(fight)?.[5],'run');assert.ok(!calls.cut);
  // struck again in the middle of that, and nearly dead: the words he began stay to be read, then he calls him by his name
  fight.time=10;fight.life=1;calls.hear('hurt',fight);assert.ok(calls.cut);assert.equal(calls.now(fight)?.[5],'run');
  fight.time=10.96;assert.equal(calls.now(fight)?.[5],'curtis');assert.ok(!calls.cut);
});
test('what he says for lack of any other way comes when Curtis weakens, in one recording or the other, once',()=>{
  const heard=new Set();
  for(const pick of [0,.99]){
    const fight={time:9,result:null,life:3,curtisLife:4},calls=new BattleCalls(()=>calls.count++?0:pick);calls.count=0;
    fight.curtisLife=3;calls.hear('impact',fight);fight.time=10;heard.add(calls.now(fight)?.[5]);
    fight.time=30;fight.curtisLife=2;calls.hear('impact',fight);fight.time=31;assert.notEqual(calls.now(fight)?.[3],'こんなこと、させないでくれ！');
  }
  assert.deepEqual([...heard].sort(),['dont1','dont2']);
});

test('while Milo speaks, the long cry of the change is held under his words, and comes back after them',()=>{
  const levels=[],audio={audible:true,context:null,loadDeferred:async()=>{},stopVoice(){},play:(id,o)=>({id,volume:.52,gain:{gain:{setTargetAtTime:v=>levels.push(v)}},...o,volume:.52})};
  const sound=incidentAudio(audio);sound.play('change');audio.context={currentTime:0};
  const {wait,curtis}=MILO_VOICE;sound.syncSpeech(null,0);sound.syncSpeech(wait,.02);assert.deepEqual(levels,[],'not before he begins');
  for(let t=.1;t<wait.seconds;t+=.1)sound.syncSpeech(wait,t);assert.equal(levels.length,1);assert.ok(levels[0]<.2);
  sound.syncSpeech(curtis,-.05);for(let t=0;t<curtis.seconds;t+=.1)sound.syncSpeech(curtis,t);assert.equal(levels.length,1,'and not up and down between two lines');
  sound.syncSpeech(null,9);assert.equal(levels.length,2);assert.ok(Math.abs(levels[1]-.52)<1e-9);
  sound.play('lunge');sound.syncSpeech(MILO_VOICE.stop,.2);assert.ok(levels[2]<.3,'nor the growl over his "Stop!"');
  sound.play('hurt');sound.syncSpeech(MILO_VOICE.stop,.3);assert.equal(levels.length,3,'(his own groan is his)');
});
