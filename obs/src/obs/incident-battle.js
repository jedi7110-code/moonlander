import {voiceOf} from './incident-lines.js';

// What Milo calls out in the fight, now and then. `on`: what has just been heard in it (the sounds of CabinFight):
//   hurt    he has been hit             snarl   Curtis goes for him
//   spray   he opens the extinguisher   impact  he has struck Curtis
// after: s until he says it (a groan comes first); chance: how often; once: a single time in a fight;
// ready: only then; always: however shortly after the last. Words without a voice in the reel are never said (milo-voice.js).
export const CALLS=[
  // (barely a voice: hurt so badly that the next blow is the last; or as the other reels, and might be himself again)
  {id:'curtis',on:'hurt',after:.95,chance:1,once:true,always:true,ready:fight=>fight.life===1,ja:'……カーティス？',en:'…Curtis?'},
  {id:'curtis',on:'impact',after:.55,chance:.35,once:true,ready:fight=>fight.curtisLife>0,ja:'……カーティス？',en:'…Curtis?'},
  {id:'stop',on:'hurt',after:.74,chance:.5,ja:'よせ！',en:'Stop!'},
  {id:'stop',on:'snarl',after:.10,chance:.22,ja:'よせ！',en:'Stop!'},
];
const REST=6; // s between two of them, at least
export class BattleCalls {
  constructor(random=Math.random,calls=CALLS){this.random=random;this.calls=calls;this.fight=null;this.line=null;this.cut=false;}
  follow(fight){if(fight!==this.fight){this.fight=fight;this.line=null;this.cut=false;this.free=0;this.said=new Set();}}
  hear(kind,fight){
    this.follow(fight);if(!fight)return;
    // (nothing more once either of them is down. A blow takes the words out of his mouth: they stay to be read)
    if(fight.result||kind==='miloFall'||kind==='fall'){this.line=null;this.free=Infinity;return;}
    if(this.line&&fight.time<this.line[1]){this.cut||=kind==='hurt'&&fight.time>=this.line[0];return;}
    for(const call of this.calls){
      if(call.on!==kind||(fight.time<this.free&&!call.always)||(call.once&&this.said.has(call.id))||(call.ready&&!call.ready(fight)))continue;
      const from=fight.time+call.after,line=[from,from,'MILO',call.ja,call.en,call.id],voice=voiceOf(line);
      if(!voice||this.random()>=call.chance)continue;
      line[1]=from+Math.max(1.1,voice.seconds+.25);this.line=line;this.cut=false;this.free=line[1]+REST;this.said.add(call.id);return;
    }
  }
  // The line that is on now, if any (in the form of incident-lines.js, by the fight's clock).
  now(fight){this.follow(fight);const {line}=this;return line&&fight&&!fight.result&&fight.time>=line[0]&&fight.time<line[1]?line:null;}
}
