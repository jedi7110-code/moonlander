import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LoungeConversationAudio} from '../src/obs/lounge-conversation-audio.js';
import {LOUNGE_TALKS,LoungeTalks,TALK_BEGINS,lineOf,looks,speaks,talkEnds} from '../src/obs/lounge-talk.js';
import {CABIN_SOUNDS,LOUNGE_VOICE_IDS} from '../src/obs/sound-library.js';
import {speechTrack,mouthAt} from '../src/obs/crew-speech.js';

const TALKS=Object.values(LOUNGE_TALKS);
function harness(talk='film'){
  const calls=[],loads=[],moved=[],audio={enabled:true,playable:true,
    loadDeferred(id){loads.push(id);return Promise.resolve(true);},
    play(id,options){if(!this.playable)return null;const voice={id,stopping:false,...options};calls.push({voice,id,...options,position:{...options.position}});return voice;},
    stopVoice(voice){voice.stopping=true;},positionVoice(voice){moved.push(voice.position.x);}};
  const brain={state:'goingTo',leisure:'conversation',performT:32,loungeCompanion:{talk,age:0,seatX:7.25,peer:{active:true,step:{kind:'relax'},position:{x:6.05,y:3.392}}}};
  const driver=new LoungeConversationAudio(audio);
  const tick=(age,dt=1/60)=>{brain.loungeCompanion.age=age;driver.update(dt,brain);};
  return{audio,brain,driver,calls,loads,moved,tick};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ${b}`);

test('every conversation has its words in both languages, its lines in turn, and is over before they get up',()=>{
  assert.deepEqual(TALKS.map(talk=>talk.id),['film','mugs','island','itch','aliens','thanks']);
  for(const {id,seconds,lines}of TALKS){
    assert.ok(talkEnds(id)+2<=32,`${id} fits into the visit`);
    lines.forEach((line,i)=>{
      assert.ok(line.ja&&line.en&&['MILO','CURTIS'].includes(line.who));assert.ok(line.at+line.seconds<=seconds+.01);
      if(i){assert.notEqual(line.who,lines[i-1].who);assert.ok(line.at>=lines[i-1].at+lines[i-1].seconds+.3,`${id}: a breath before line ${i+1}`);}
      const keys=speechTrack(line.mouth);let most=0,last=0;
      for(let t=0;t<=line.seconds+.2;t+=1/120){const {open}=mouthAt(keys,t);most=Math.max(most,open);assert.ok(Math.abs(open-last)<.35,`${id} ${i+1}: no snap at ${t.toFixed(2)}`);last=open;}
      assert.ok(most>.25&&last<.05,`${id} ${i+1}: the mouth opens, and is shut in the end`);
    });
  }
});
test('the words stay a little longer than the voice, never into the next line, and no line has two speakers',()=>{
  for(const {id,lines}of TALKS){
    assert.equal(lineOf(id,TALK_BEGINS-.01),null);assert.equal(lineOf(id,talkEnds(id)+1),null);
    lines.forEach((line,i)=>{
      const from=TALK_BEGINS+line.at;assert.equal(lineOf(id,from+.01).ja,line.ja);assert.equal(lineOf(id,from+line.seconds-.01).speaking,true);
      const after=lineOf(id,from+line.seconds+.1);assert.equal(after.ja,line.ja);assert.equal(after.speaking,false);
      if(lines[i+1])assert.equal(lineOf(id,TALK_BEGINS+lines[i+1].at-.02),null);
      const middle=from+line.seconds/2;assert.ok(speaks(id,middle,line.who).voice>.9);assert.ok(speaks(id,middle,line.who==='MILO'?'CURTIS':'MILO').voice<.2);
    });
  }
});
test('heads and hands move without a jump from one line to the next',()=>{
  for(const {id}of TALKS)for(const who of ['MILO','CURTIS']){
    let last=null;for(let age=0;age<34;age+=1/60){
      const {voice,hand}=speaks(id,age,who),{away,left,down}=looks(id,age,who),now=[voice,hand,away,left,down];
      for(const v of now)assert.ok(Number.isFinite(v));assert.ok(away>=0&&away<=1&&Math.abs(left)<.5&&Math.abs(down)<.5);
      if(last)now.forEach((v,k)=>assert.ok(Math.abs(v-last[k])<.06,`${id} ${who} at ${age.toFixed(2)}`));last=now;
    }
  }
});
test('each conversation is heard once before one comes again, also over several visits to the ship',()=>{
  const kept=new Map(),storage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)};
  for(const draw of [0,.4,.99]){
    kept.clear();const seen=[];
    for(let visit=0;visit<18;visit++){const talks=new LoungeTalks({random:()=>draw,storage}),id=talks.next();assert.equal(talks.next(),id,'a visit that comes to nothing uses none up');talks.told(id);seen.push(id);}
    for(let k=0;k<18;k+=6)assert.equal(new Set(seen.slice(k,k+6)).size,6);
    for(let k=1;k<18;k++)assert.notEqual(seen[k],seen[k-1]);
  }
  kept.set('barramundi-lounge-talks','not json');assert.ok(LOUNGE_TALKS[new LoungeTalks({storage}).next()]);
  const shut={getItem(){throw Error('no');},setItem(){throw Error('no');}},talks=new LoungeTalks({storage:shut});talks.told(talks.next());
  assert.equal(new LoungeTalks({storage,only:'itch'}).next(),'itch');
});
test('the voices load once on the approach, this one first, and are heard only when both are seated',()=>{
  const h=harness('mugs');h.driver.update(1/60,{});assert.equal(h.loads.length,0);
  for(let i=0;i<20;i++)h.tick(0);assert.equal(h.loads[0],'loungeTalkMugs');assert.deepEqual([...h.loads].sort(),[...LOUNGE_VOICE_IDS].sort());
  h.brain.state='enteringLounge';h.tick(3);assert.equal(h.calls.length,0);
  h.brain.state='performing';h.tick(TALK_BEGINS-.1);assert.equal(h.calls.length,0);
  h.tick(TALK_BEGINS+.05);assert.equal(h.calls.length,1);close(h.calls[0].offset,.05);assert.deepEqual(h.calls[0].position,{x:6.05,y:4.692,z:.06});
  for(let i=0;i<20;i++)h.tick(TALK_BEGINS+.05);assert.equal(h.calls.length,1);
});
test('the voice comes from whoever speaks',()=>{
  const h=harness('film'),[first,second]=LOUNGE_TALKS.film.lines;h.brain.state='performing';
  h.tick(TALK_BEGINS+first.at+.1);h.tick(TALK_BEGINS+second.at+.1);assert.deepEqual(h.moved,[7.25]);h.tick(TALK_BEGINS+second.at+.2);assert.equal(h.moved.length,1);
});
test('mute, pause and late loading come in where they are by now, without a backlog',()=>{
  const h=harness();h.brain.state='performing';h.audio.playable=false;h.tick(TALK_BEGINS+.1);assert.equal(h.calls.length,0);
  h.audio.playable=true;h.tick(TALK_BEGINS+3);assert.equal(h.calls.length,1);close(h.calls[0].offset,3);
  h.audio.stopVoice(h.driver.voice);h.audio.playable=false;h.tick(TALK_BEGINS+4);h.audio.playable=true;h.tick(TALK_BEGINS+5);assert.equal(h.calls.length,2);close(h.calls[1].offset,5);
  const n=h.calls.length;h.driver.update(0,h.brain);assert.equal(h.calls.length,n);
});
test('it is said once, stops when either gets up, and does not start again when the sound has run ahead',()=>{
  for(const interrupt of ['milo','curtis']){
    const h=harness();h.brain.state='performing';h.tick(TALK_BEGINS+1);const voice=h.driver.voice;
    if(interrupt==='milo')h.brain.state='leavingLounge';else h.brain.loungeCompanion.peer.step.kind='stand';
    h.tick(TALK_BEGINS+1.1);assert.equal(voice.stopping,true);assert.equal(h.driver.voice,null);
  }
  const h=harness();h.brain.state='performing';h.tick(TALK_BEGINS+1);h.driver.voice.ended=true;h.tick(TALK_BEGINS+18);h.tick(TALK_BEGINS+30);assert.equal(h.calls.length,1);
});
test('the clips are small MP3s, as long as their lines say, and stay out of startup',async()=>{
  let total=0;
  for(const {sound,seconds}of TALKS){
    const definition=CABIN_SOUNDS[sound],data=await readFile(new URL('../public/assets/obs/audio/'+definition.file,import.meta.url));total+=data.length;
    assert.equal(definition.duration,seconds);assert.ok(Math.abs(data.length/8000-seconds)<.3);assert.notEqual(definition.loop,true);
  }
  assert.ok(total<1_100_000);assert.deepEqual(TALKS.map(talk=>talk.sound),[...LOUNGE_VOICE_IDS]);
  const main=await readFile(new URL('../src/obs/main.js',import.meta.url),'utf8');assert.match(main,/defer:\['coffeeMachine',\.\.\.LOUNGE_VOICE_IDS,/);
});
