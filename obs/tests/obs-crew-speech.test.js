import test from 'node:test';
import assert from 'node:assert/strict';
import {speechTrack,mouthAt,speakLine} from '../src/obs/crew-speech.js';
import {lines,subtitles} from '../src/obs/incident-lines.js';
import {MILO_VOICE} from '../src/obs/milo-voice.js';
import {incidentAudio} from '../src/obs/incident-audio.js';
import {CABIN_SOUNDS} from '../src/obs/sound-library.js';
import {crewHead,crewHeadData} from './support/head.js';

const spoken=[...lines,...subtitles].filter(line=>line[2]==='MILO');
// The mouth over a whole line, 120 times a second.
const sample=(mouth,seconds)=>{const keys=speechTrack(mouth),out=[];for(let t=0;t<=seconds;t+=1/120)out.push({t,...mouthAt(keys,t)});return out;};

test('every line Milo speaks has a voice in both languages that is done before its caption goes',()=>{
  assert.equal(spoken.length,8);assert.equal(new Set(spoken.map(line=>line[5])).size,Object.keys(MILO_VOICE).length);
  const clips=[];
  for(const [from,to,,words,,id,wait=0]of spoken)for(const language of ['ja','en']){
    const clip=MILO_VOICE[id][language];clips.push(clip);
    assert.ok(clip.seconds+wait<=to-from+.01,`${words} (${language}) takes ${clip.seconds+wait} s of ${(to-from).toFixed(2)}`);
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
test('captions do not run into each other',()=>{
  for(const film of [lines,subtitles])for(let i=1;i<film.length;i++)assert.ok(film[i][0]>=film[i-1][1]);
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
  const head=crewHead('milo'),root={userData:{head}},morph=head.userData.face.morphTargetInfluences,{mouth}=MILO_VOICE.hurt.ja;
  speakLine(root,mouth,.2);const first=[...morph];speakLine(root,mouth,1.1);speakLine(root,mouth,.2);
  assert.deepEqual([...morph],first);assert.ok(first[1]>.02);
  speakLine(root,mouth,-1);assert.equal(morph[1],0);
  speakLine(root,null);assert.equal(morph[1],0);assert.equal(morph[2],0);
});
test('his voice starts with the line, is never doubled, and goes on from where the film is after a pause',()=>{
  const calls=[],audio={audible:true,loadDeferred:async()=>{},stopVoice(v){v.stopping=true;},play(id,o){const v={id,...o};calls.push(v);return v;}};
  const sound=incidentAudio(audio),clip=MILO_VOICE.hurt.ja,next=MILO_VOICE.lucy.ja;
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
