import {voiceOf} from './incident-lines.js';
import {CREATURE,ease} from './curtis-incident.js';
import {shoutAt} from './crew-speech.js';

// What Milo calls out in the fight, now and then. `on`: what has just been heard in it (the sounds of CabinFight):
//   hurt    he has been hit             snarl   Curtis goes for him
//   spray   he opens the extinguisher   impact  he has struck Curtis
//   lucy    his cat mews (lucy() below)
// after: s until he says it (a groan comes first); chance: how often; once: a single time in a fight;
// ready: only then; always: however shortly after the last; takes: recordings of the same words, one or the other.
// Words without a voice in the reel are never said (milo-voice.js).
export const CALLS=[
  // (the first time Curtis goes for him: he still believes that he can be reached)
  {id:'itsme',on:'snarl',after:.25,chance:1,once:true,always:true,ja:'カーティス！　俺だ！　マイロだ！',en:'Curtis! It’s me! It’s Milo!'},
  // (his friend is weakening, and he has to strike him again)
  {id:'dont',takes:['dont1','dont2'],on:'impact',after:.70,chance:1,once:true,always:true,ready:fight=>fight.curtisLife===3||fight.curtisLife===2,ja:'こんなこと、させないでくれ！',en:'Don’t make me do this!'},
  {id:'run',on:'lucy',after:.70,chance:1,once:true,always:true,ja:'ルーシー、こっちに来るな！　逃げろ！！',en:'Lucy! Don’t come any closer! Run!'},
  // (`curtis`, barely a voice, is kept for the moment when he is himself again: incident-waking.js)
  {id:'back',on:'spray',after:.30,chance:.5,ja:'来るな！　下がれ！',en:'Stay back! Get back!'},
  {id:'stop',on:'hurt',after:.74,chance:.5,ja:'よせ！',en:'Stop!'},
  {id:'stop',on:'snarl',after:.10,chance:.22,ja:'よせ！',en:'Stop!'},
];
// What Curtis gets out himself, once he has come to himself (incident-waking.js): now and then, whichever comes first, and never
// the same twice running (the user, 2026-12-31). He holds back from Milo as long as it lasts; a blow takes it from him.
// takes: recordings of the same words, one or the other. then: he begs once more [s, words, words in English]. Where the word
// breaks and the creature screams on, the recording knows (`breaks` in milo-voice.js).
export const WORDS=[
  {id:'killme',ja:'マイロ……　苦しい……　ころ……　して……',en:'Milo… it hurts… kill… me…',then:[4.30,'ころ……　して……！','Kill… me!']},
  {id:'helpme',takes:['helpme1','helpme2'],ja:'マイロ……　タスケ……　てぇえぇぇあぁがぁがぁ！',en:'Milo… help… meeeaaAAGH!'}
];
// How far his mouth opens for it, 0 to 1.
export const wordAt=({line},t)=>shoutAt(voiceOf(line).mouth,t-line[0]);
// How far the creature has taken the word from him, 0 to 1.
export function goneAt({line},t){const breaks=voiceOf(line)?.breaks;return breaks?ease(breaks,breaks+.35,t-line[0]):0;}
const REST=6; // s between two of them, at least
const GROAN=.95; // s after a blow until he has the breath for a word
const MEWS=7; // s into the fight, at the latest, until Lucy is heard from where she hides
export class BattleCalls {
  constructor(random=Math.random,calls=CALLS){this.random=random;this.calls=calls;this.fight=null;this.line=null;this.cut=false;}
  follow(fight){
    if(fight!==this.fight){this.fight=fight;this.line=this.call=this.next=null;this.cut=this.mewed=false;this.free=0;this.said=new Set();this.again=new Set();this.words=this.wordsAt=null;this.left=[];}
    // (what he says after he was cut short: until then those words stay to be read)
    if(fight&&this.next&&fight.time>=this.next.line[0]){({line:this.line,call:this.call}=this.next);this.next=null;this.cut=false;}
  }
  hear(kind,fight){
    this.follow(fight);if(!fight)return;
    // (nothing more once either of them is down. A blow takes the words out of his mouth)
    if(fight.result||kind==='miloFall'||kind==='fall'){this.line=this.next=null;this.free=Infinity;return;}
    if(this.next)return;
    const on=this.line&&fight.time<this.line[1];
    if(on&&!this.cut){
      if(kind!=='hurt')return;
      // Struck before he has begun: first the groan.
      if(fight.time<this.line[0]){const wait=Math.max(0,fight.time+GROAN-this.line[0]);this.line[0]+=wait;this.line[1]+=wait;return;}
      this.interrupt(fight);
    }
    for(const call of this.calls){
      if(call.on!==kind||(fight.time<this.free&&!call.always)||(call.once&&this.said.has(call.id))||(call.ready&&!call.ready(fight)))continue;
      const id=call.takes?call.takes[Math.floor(this.random()*call.takes.length)]:call.id;
      const from=fight.time+call.after,line=[from,from,'MILO',call.ja,call.en,id],voice=voiceOf(line);
      if(!voice||this.random()>=call.chance)continue;
      line[1]=from+Math.max(1.1,voice.seconds+.25);this.free=line[1]+REST;this.said.add(call.id);
      if(on)this.next={line,call};else{this.line=line;this.call=call;this.cut=false;}
      return;
    }
  }
  // Struck in the middle of it. What comes once in a fight, and was hardly begun, he tries once more.
  interrupt(fight){
    this.cut=true;const {id,once}=this.call;
    if(!once||fight.time-this.line[0]>.5*voiceOf(this.line).seconds||this.again.has(id))return;
    this.again.add(id);this.said.delete(id);if(id==='run')this.mewed=false;
  }
  // Lucy mews, and he shouts at her to stay away: as he comes to the deck where she hides (floor; null: she is still on
  // her way there), or she is heard from there after a while. Between two attacks. True at that moment.
  lucy(fight,floor){
    this.follow(fight);
    if(!fight||fight.result||this.mewed||this.next||fight.stairs||fight.hurt||fight.pounce||fight.waking!=null||(this.line&&fight.time<this.line[1]))return false;
    if(fight.floor!==floor&&fight.time<MEWS)return false;
    this.mewed=true;this.hear('lucy',fight);return true;
  }
  // Curtis's own words: goes on with them, or begins some. True at that moment.
  mutter(fight){
    this.follow(fight);if(!fight?.woke||fight.waking!==null||fight.result){this.words=null;return false;}
    const {time}=fight,rest=(least,more)=>{this.words=null;this.wordsAt=time+least+more*this.random();return false;};
    if(this.wordsAt===null)return rest(.5,.7);
    const shouting=this.next||this.line&&time<this.line[1]+.3,struck=fight.stun||fight.hurt||fight.pushed||fight.smash||fight.tableStrike||fight.stairs||fight.curtisStairs;
    if(this.words){
      const {line,word}=this.words;if(shouting||struck||fight.pounce)return rest(2.5,2.5);
      if(time>=line[1])return rest(6,3.5); // (the longest takes him seven seconds: he is to be fought for more of the time than not)
      if(word.then&&time>=line[0]+word.then[0])[,line[3],line[4]]=word.then;
      return false;
    }
    if(time<this.wordsAt||shouting||struck||fight.pounce||fight.gap<CREATURE.stop+.5&&fight.cooldown<1)return false;
    if(!this.left.length)this.left=WORDS.filter(word=>word!==this.lastWord);
    const word=this.left.splice(Math.floor(this.random()*this.left.length),1)[0],id=word.takes?word.takes[Math.floor(this.random()*word.takes.length)]:word.id;
    const line=[time,time,'CURTIS',word.ja,word.en,id];line[1]+=voiceOf(line).seconds+.3;
    this.lastWord=word;this.words={word,line};return true;
  }
  // The line that is on now, if any (in the form of incident-lines.js, by the fight's clock); what is heard of it, for a blow
  // leaves Milo's words to be read.
  voiced(fight){const line=this.now(fight);return line&&(line[2]==='CURTIS'||!this.cut)?line:null;}
  now(fight){this.follow(fight);return [this.line,this.words?.line].find(line=>line&&fight&&!fight.result&&fight.time>=line[0]&&fight.time<line[1])??null;}
}
