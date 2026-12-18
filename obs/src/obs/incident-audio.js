// A strained breath passes into a subharmonic growl. Resonances move from
// a closed throat to an open vowel. Route all cues through the cabin mixer.
function samples(kind,rate){
  const voice=['pain','growl','snarl'].includes(kind);
  const length={pain:1.28,growl:2.36,snarl:.86,swing:.31,spray:.76,impact:.46,smash:.84,pickup:.32}[kind];
  const data=new Float32Array(Math.ceil(rate*length));
  let phase=0,breath=0,peak=.01;
  const filters=[[0,0],[0,0],[0,0]];
  function formant(i,x,hz,width){
    const f=filters[i],r=Math.exp(-Math.PI*width/rate);
    const y=(1-r)*x+2*r*Math.cos(2*Math.PI*hz/rate)*f[0]-r*r*f[1];f[1]=f[0];f[0]=y;return y;
  }
  for(let i=0;i<data.length;i++){
    const t=i/rate,u=t/length,noise=Math.random()*2-1;
    breath+=.18*(noise-breath);
    if(voice){
      const open=Math.sin(Math.PI*Math.pow(u,.72)),human=kind==='pain';
      phase+=((human?98:52)+open*(kind==='snarl'?77:35)-24*u+6*Math.sin(29*t)+7*breath)/rate;
      const pulse=Math.exp(-10*(phase%1))- .1;
      const source=pulse*(.87+.34*Math.sin(Math.PI*phase)+breath)+breath*(.18+.33*u);
      const vowel=formant(0,source,305+290*open,95)+1.25*formant(1,source,740+370*open,134)+.6*formant(2,source,2210,230);
      data[i]=Math.tanh(5*vowel)*Math.min(1,t*14)*Math.pow(1-u,.48)*(.78+.20*Math.sin(t*17));
    }else if(kind==='smash'){
      // Crumpling casing, then smaller metal strikes as the pieces land.
      for(const hit of [0,.047,.138,.326,.492]){
        const a=t-hit;if(a<0)continue;
        const tone=295+hit*1480;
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
  for(let i=0;i<data.length;i++)data[i]*=(kind==='swing'||kind==='spray'?.22:.55)/peak;
  return data;
}
// [start, duration] in the mono voice reel. Leave the intervening silence
// out of the clip so the following take can never leak into an attack.
const takes={
  pain:[[0,1.76],[16.12,1.12]],
  change:[[2,5.65]],
  lunge:[[7.85,1.11]],
  snarl:[[9.15,.82],[10.12,.79],[11.08,.94]],
  flinch:[[12.21,.62],[13,.69],[13.86,.59]],
  fall:[[14.64,1.29]],
  hurt:[[17.42,.755],[18.32,.72],[19.19,.57]],
  miloFall:[[19.96,1.32]]
};
export function incidentAudio(audio,random=Math.random){
  const cache=new Map(),playing=new Set(),last=new Map();
  let voice=null,changing=false,jet=null;
  void audio.loadDeferred('incidentVoices');
  function stopVoice(){
    if(voice&&!voice.ended&&!voice.stopping)audio.stopVoice(voice);
    voice=null;
  }
  function play(kind){
    if(!audio.audible)return;
    if(takes[kind]){
      stopVoice();
      changing=kind==='change';
      const pool=takes[kind],prev=last.get(kind);
      const index=prev===undefined?Math.floor(random()*pool.length):
        (prev+1+Math.floor(random()*(pool.length-1)))%pool.length;
      last.set(kind,index);
      const [offset,duration]=pool[index];
      // Small changes of inflection are confined to combat. The whole
      // transformation is one take locked to the cutscene clock.
      const rate=kind==='snarl'||kind==='flinch'?.95+random()*.10:1;
      voice=audio.play('incidentVoices',{offset,duration,rate});
      if(voice||audio.buffers.has('incidentVoices')||kind==='hurt'||kind==='miloFall')return;
      // The encounter remains playable when a clip fails to download.
      kind=kind==='pain'?'pain':changing?'growl':'snarl';
    }
    const ctx=audio.context;
    if(!cache.has(kind)){
      const wave=samples(kind,ctx.sampleRate),buffer=ctx.createBuffer(1,wave.length,ctx.sampleRate);
      buffer.copyToChannel(wave,0);cache.set(kind,buffer);
    }
    const node=ctx.createBufferSource();node.buffer=cache.get(kind);
    if(kind==='spray'){
      if(jet)return;
      const gain=ctx.createGain();
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.setTargetAtTime(1,ctx.currentTime,.005);
      node.loop=true;node.connect(gain);gain.connect(audio.master);jet={node,gain};
    }else node.connect(audio.master);
    const output=kind==='spray'?jet.gain:null;
    node.onended=()=>{playing.delete(node);node.disconnect();output?.disconnect();};
    playing.add(node);node.start();
  }
  return {play,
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
        voice=audio.play('incidentVoices',{offset:start+elapsed,duration:length-elapsed});
      }else changing=false;
    },
    stop(){stopVoice();for(const node of playing)node.stop();playing.clear();}
  };
}
