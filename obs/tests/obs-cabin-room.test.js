// The narrow cabin the voices sound in (cabin-room.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import {ROOM_LEVEL,createCabinRoom,roomResponse} from '../src/obs/cabin-room.js';
import {incidentAudio} from '../src/obs/incident-audio.js';
import {MILO_VOICE} from '../src/obs/milo-voice.js';

const node=()=>({to:[],gain:{value:0},connect(n){this.to.push(n);return n;},disconnect(){this.to=[];}});
const context=(rate=44100)=>({sampleRate:rate,rooms:[],createGain:node,
  createBuffer:(channels,length)=>({channels:[],length,copyToChannel(a,k){this.channels[k]=a;}}),
  createConvolver(){const n={...node(),normalize:true,buffer:null};this.rooms.push(n);return n;}});

test('the echoes come at once, thick and close, and are gone within half a second: a small room, not a hall',()=>{
  for(const rate of [44100,48000]){
    const sides=roomResponse(rate);assert.equal(sides.length,2);assert.equal(roomResponse(rate),sides,'made once');
    for(const a of sides){
      let energy=0;const left=new Float64Array(a.length);for(let i=a.length-1;i>=0;i--){assert.ok(Number.isFinite(a[i]));energy+=a[i]**2;left[i]=energy;}
      assert.ok(Math.abs(energy-1)<1e-3,'as loud as it went in');
      const within=s=>1-left[Math.floor(s*rate)]/energy,below=db=>left.findIndex(v=>10*Math.log10(v/energy)<=db)/rate;
      const first=a.findIndex(v=>Math.abs(v)>.02)/rate;assert.ok(first>.001&&first<.008,`first echo after ${(first*1000).toFixed(1)} ms`);
      assert.ok(within(.05)>.6,'most of it in the first twentieth of a second');
      const dies=2*(below(-35)-below(-5));assert.ok(dies>.2&&dies<.5,`dies away in ${dies.toFixed(2)} s`);
      assert.ok(Math.abs(a.at(-1))<1e-3,'no step at the end');
    }
    let alike=0;sides[0].forEach((v,i)=>alike+=v*sides[1][i]);assert.ok(Math.abs(alike)<.6,'a room round him, not a second voice');
  }
});
test('it stands beside the voice, quieter than it, and a browser without a convolver goes without',()=>{
  assert.ok(ROOM_LEVEL>.1&&ROOM_LEVEL<.8);
  const ctx=context(),out=node(),room=createCabinRoom(ctx,out),[convolver]=ctx.rooms,voice={gain:node(),pan:node()};
  assert.equal(convolver.normalize,false);assert.equal(convolver.buffer.channels.length,2);assert.equal(convolver.to[0].gain.value,ROOM_LEVEL);assert.equal(convolver.to[0].to[0],out);
  assert.equal(room.hear(voice),voice);assert.deepEqual(voice.pan.to,[convolver]);assert.equal(voice.gain.to.length,0,'once only');
  assert.equal(room.hear(null),null);room.close();assert.equal(convolver.to.length,0);
  assert.equal(createCabinRoom({},out),null);assert.equal(createCabinRoom(null,out),null);
});
test('Milo\'s words and Curtis\'s cries are heard in the same room; the machines are not sent through it',()=>{
  const ctx=context(),voices=[],audio={audible:true,context:ctx,master:node(),loadDeferred:async()=>{},stopVoice(v){v.stopping=true;},play(id,o){const v={id,...o,gain:node(),pan:node()};voices.push(v);return v;}};
  const sound=incidentAudio(audio,()=>0);assert.equal(ctx.rooms.length,0,'made when the first of them speaks');
  sound.play('lunge');sound.syncSpeech(MILO_VOICE.hurt,0);sound.play('change');voices.at(-1).stopping=true;sound.syncChange(2);
  assert.equal(voices.length,4);assert.equal(ctx.rooms.length,1);for(const v of voices)assert.deepEqual(v.pan.to,[ctx.rooms[0]]);
  sound.play('catStartled');sound.play('catFleeing');assert.deepEqual(voices.slice(4).map(v=>v.id),['catMeow','catMeow']);for(const v of voices.slice(4))assert.deepEqual(v.pan.to,[ctx.rooms[0]]);
  sound.stop();
  // (where the page has no audio yet, or a voice could not start)
  const mute=incidentAudio({audible:true,loadDeferred:async()=>{},stopVoice(){},play:()=>null});mute.play('lunge');mute.syncSpeech(MILO_VOICE.stop,0);mute.stop();
});
