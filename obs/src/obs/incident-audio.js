import {pursuitContact} from './incident-gait.js';
import {createCabinRoom} from './cabin-room.js';
import {CONTROL_AT,incidentFrame} from './curtis-incident.js';
import {EFFECTS} from './incident-effects.js';

const startDistance=incidentFrame(CONTROL_AT).advance;

// The light mechanical effects. What is heavy comes from a reel of its own (incident-effects.js, made from recordings by
// studies/audio/incident-effects.py): the capsules, what Curtis weighs, and the robot he breaks. All character vocals use the recorded reel.
// The whole scene is held back by 4 dB (the user, 2026-12-28): these here, and the reel by its gain in sound-library.js.
const SCENE=.63;
function samples(kind,rate){
  const length={bite:.5,hatch:.85,vent:1.84,swing:.31,spray:.76,impact:.46,table:.74,pickup:.32}[kind];
  const data=new Float32Array(Math.ceil(rate*length));
  let breath=0,peak=.01;
  const filters=[[0,0],[0,0],[0,0]];
  function formant(i,x,hz,width){
    const f=filters[i],r=Math.exp(-Math.PI*width/rate);
    const y=(1-r)*x+2*r*Math.cos(2*Math.PI*hz/rate)*f[0]-r*r*f[1];f[1]=f[0];f[0]=y;return y;
  }
  for(let i=0;i<data.length;i++){
    const t=i/rate,u=t/length,noise=Math.random()*2-1;
    breath+=.18*(noise-breath);
    if(kind==='bite'){
      const crunch=formant(0,noise,1070-700*u,310);
      const throat=formant(1,breath,124+55*Math.sin(9*u),69);
      const rasp=Math.max(0,Math.sin(107*t)+Math.sin(151*t));
      data[i]=crunch*(.38+rasp)*Math.exp(-10*t)+1.7*throat*Math.sin(Math.PI*u)**2;
    }else if(kind==='vent'){
      data[i]=(.67*breath+.18*noise)*Math.min(1,t*7)*(1-u);
    }else if(kind==='hatch'){
      const bolt=Math.max(0,t-.68);
      data[i]=(.27*noise+.19*Math.sin(695*t))*Math.sin(Math.PI*u)+
        (bolt>0?Math.exp(-28*bolt)*(Math.sin(440*bolt)+.45*noise):0);
    }else if(kind==='table'){
      // Crumpling casing, then smaller metal strikes as the pieces land.
      for(const hit of [0,.047,.138,.326,.492]){
        const a=t-hit;if(a<0)continue;
        const tone=172+hit*1480;
        data[i]+=(hit===0?1:.35)*((noise*.48+breath*2)*Math.exp(-25*a)+
          Math.sin(6.283*(84-50*a)*a)*.54*Math.exp(-16*a)+
          (.20*Math.sin(6.283*tone*a)+.12*Math.sin(6.283*2.33*tone*a))*Math.exp(-10*a));
      }
    }else if(kind==='spray'){
      const air=.58*breath+.12*noise;
      data[i]=air*(.85+.1*Math.sin(u*12*Math.PI));
    }else if(kind==='swing')data[i]=breath*Math.sin(u*Math.PI)**2;
    else{
      const clang=kind==='pickup'?930:312;
      data[i]=(.42*breath+.35*Math.sin(2*Math.PI*(108-58*u)*t))*Math.exp(-12*u)+
        (.14*Math.sin(2*Math.PI*clang*t)+.062*Math.sin(2*Math.PI*clang*2.69*t))*Math.exp(-6*u);
    }
    peak=Math.max(peak,Math.abs(data[i]));
  }
  const volume={hatch:.27,vent:.23,bite:.37,swing:.22,spray:.22}[kind]??.55;
  for(let i=0;i<data.length;i++)data[i]*=SCENE*volume/peak;
  return data;
}
// [start, duration] in the mono voice reel. Leave the intervening silence
// out of the clip so the following take can never leak into an attack.
const takes={
  change:[[2,5.65]],
  lunge:[[7.85,1.11]],
  growl:[[7.85,1.11]],
  snarl:[[9.15,.82],[10.12,.79],[11.08,.94]],
  flinch:[[12.21,.62],[13,.69],[13.86,.59]],
  fall:[[14.64,1.29]],
  hurt:[[17.42,.755],[18.32,.72],[19.19,.57]],
  miloFall:[[19.96,1.32]]
};
// What goes on under Milo's words, not over them, and how far it is held back.
const UNDER={change:.24,lunge:.4,snarl:.45,spray:.55};
// Lucy, startled and then running: her one recorded cry (cat-meow.wav), quicker and higher than when she is hungry.
// [start, duration] in it, rate, volume. As the picture comes down to her, and as she bolts; and from where she hides.
const lucy={catStartled:[.15,.61,1.3,2.8],catFleeing:[.15,1.12,1.2,2.6],catHidden:[.15,.80,1.18,2.4]};
export function incidentAudio(audio,random=Math.random){
  const cache=new Map(),playing=new Set(),heavy=new Set(),last=new Map();
  let voice=null,changing=false,jet=null,speech=null,said=null;
  void audio.loadDeferred('incidentVoices');void audio.loadDeferred('incidentEffects');
  // Words, groans and cries are all heard in the same narrow cabin.
  let room;
  const utter=(options,id='incidentVoices')=>{
    const heard=audio.play(id,options);
    if(room===undefined&&audio.context)room=createCabinRoom(audio.context,audio.master);
    return room?.hear(heard)??heard;
  };
  function stopVoice(){
    if(voice&&!voice.ended&&!voice.stopping)audio.stopVoice(voice);
    voice=null;
  }
  function play(kind,{pursuit=false,volume=1,pitch=1}={}){
    if(!audio.audible)return;
    if(lucy[kind]){
      const [offset,duration,rate,loud]=lucy[kind];utter({offset,duration,rate,volume:loud*volume},'catMeow');return;
    }
    if(EFFECTS[kind]){
      // Never the same take twice running.
      const pool=EFFECTS[kind],prev=last.get(kind)??-1,index=pool.length<2?0:(prev+1+(pool.length>2?Math.floor(random()*(pool.length-1)):0))%pool.length;last.set(kind,index);
      const [offset,duration]=pool[index],heard=utter({offset,duration,rate:pitch,volume},'incidentEffects');if(heard)heavy.add(heard);
      for(const voice of heavy)if(voice.ended)heavy.delete(voice);
      // With the robot its wires are torn open: heard for as long as the sparks are seen (incident-droid.js).
      if(kind==='smash')play('sparks',{volume});
      return;
    }
    if(takes[kind]){
      // A distant chase call must never cut off pain, a hit or a fall.
      if(pursuit&&voice&&!voice.ended&&!voice.stopping)return;
      stopVoice();
      changing=kind==='change';
      const pool=takes[kind],prev=last.get(kind);
      const index=prev===undefined?Math.floor(random()*pool.length):
        (prev+1+Math.floor(random()*(pool.length-1)))%pool.length;
      last.set(kind,index);
      const [offset,duration]=pool[index];
      // Small changes of inflection are confined to combat. The whole
      // transformation is one take locked to the cutscene clock.
      const rate=kind==='growl'?.69:pursuit?.78+random()*.10:kind==='snarl'||kind==='flinch'?.95+random()*.10:1;
      voice=utter({offset,duration,rate,volume});if(voice)voice.yields=UNDER[kind];
      return;
    }
    const ctx=audio.context;
    if(!cache.has(kind)){
      const wave=samples(kind,ctx.sampleRate),buffer=ctx.createBuffer(1,wave.length,ctx.sampleRate);
      buffer.copyToChannel(wave,0);cache.set(kind,buffer);
    }
    const node=ctx.createBufferSource();node.buffer=cache.get(kind);
    if(pitch!==1)node.playbackRate.value=pitch;
    if(kind==='spray'){
      if(jet)return;
      const gain=ctx.createGain();
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.setTargetAtTime(1,ctx.currentTime,.005);
      node.loop=true;node.connect(gain);gain.connect(audio.master);jet={node,gain};
    }
    let output=kind==='spray'?jet.gain:null;
    if(volume!==1&&!output){
      output=ctx.createGain();output.gain.value=volume;
      node.connect(output);output.connect(audio.master);
    }else if(!output)node.connect(audio.master);
    node.onended=()=>{playing.delete(node);node.disconnect();output?.disconnect();};
    playing.add(node);node.start();
  }
  function under(speaking){
    if(jet&&Boolean(jet.under)!==speaking){jet.under=speaking;jet.gain.gain.setTargetAtTime(speaking?UNDER.spray:1,audio.context.currentTime,speaking?.06:.20);}
    const level=voice?.gain?.gain;if(!voice?.yields||!level||voice.ended||voice.stopping||Boolean(voice.under)===speaking)return;
    voice.full??=voice.volume;voice.under=speaking;voice.volume=voice.full*(speaking?voice.yields:1);
    level.setTargetAtTime(voice.volume,audio.context.currentTime,speaking?.06:.20);
  }
  let chase=null,nextCall=0;
  return {play,
    syncPursuit(fight,previous,route){
      if(fight!==chase){chase=fight;nextCall=0;}
      if(fight.down||fight.stride<=previous)return;
      // The route belongs to Curtis and spans the approach and both
      // landings. Milo can be on a different floor, or already moving on.
      const contact=pursuitContact(route,startDistance+previous,startDistance+fight.stride);
      const volume=route?Math.max(.5,1-.045*Math.max(0,fight.gap-3)):1;
      if(contact){
        const {cue,right}=contact;
        play(cue,{volume:volume*(right?1:.82),pitch:(right?.95:1.03)+random()*.05});
        if(cue!=='scrape')fight.thudAt=fight.time;
      }
      if(route&&fight.time>=nextCall){
        play('snarl',{pursuit:true,volume:.74*volume});
        nextCall=fight.time+3.4+1.25*random();
      }
    },
    syncSpray(active){
      if(active&&audio.audible){if(!jet)play('spray');return;}
      if(!jet)return;
      const {node,gain}=jet,now=audio.context.currentTime;
      jet=null;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0,now,.012);
      node.stop(now+.06);
    },
    syncChange(elapsed){
      // CabinAudio fades and stops its sources on pause / loss of focus.
      // Resume inside the current vowel instead of replaying the human cry.
      if(!changing||!audio.audible||!voice?.stopping)return;
      const [start,length]=takes.change[0];
      if(elapsed>=0&&elapsed<length-.05){
        voice=utter({offset:start+elapsed,duration:length-elapsed});if(voice)voice.yields=UNDER.change;
      }else changing=false;
    },
    // What is being said (milo-voice.js), and how far into it the film is. Paused, muted or loaded late, it goes on
    // from there: the words stay with the mouth.
    syncSpeech(clip,elapsed){
      const silence=()=>{if(speech&&!speech.ended&&!speech.stopping)audio.stopVoice(speech);speech=null;};
      if(clip!==said){if(clip)silence();said=clip;if(clip)speech=null;}
      // (and it stays there from one line to the next)
      under(Boolean(clip)&&elapsed>(voice?.under?-.5:.10)&&elapsed<clip.seconds+.15);
      if(!clip||!audio.audible||elapsed<0||elapsed>clip.seconds-.08)return;
      if(speech&&!speech.stopping)return;
      speech=utter({offset:clip.at+elapsed,duration:clip.seconds-elapsed});
    },
    // He is cut off in the middle of a word.
    hush(){if(speech&&!speech.ended&&!speech.stopping)audio.stopVoice(speech);speech=said=null;},
    stop(){stopVoice();if(speech&&!speech.ended&&!speech.stopping)audio.stopVoice(speech);speech=null;for(const node of playing)node.stop();playing.clear();
      for(const voice of heavy)if(!voice.ended&&!voice.stopping)audio.stopVoice(voice);heavy.clear();
      const left=room;room=undefined;if(left)setTimeout(()=>left.close(),900)?.unref?.();} // (once it has rung out)
  };
}
