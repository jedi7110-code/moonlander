import {MathUtils} from 'three';
import {LOUNGE_VOICES} from './lounge-voices.js';

// What Milo and Curtis talk about side by side on the lounge sofa. They speak English in every language of the cabin; the words on
// the screen follow it, without the name of who speaks. A new conversation: studies/audio/lounge-talk.py, then its words here.
const WORDS={
  film:[['金曜の映画、もう決めたぞ。','Friday’s movie? I already picked it.'],['頼むから、サメはやめてくれ。','Please. Not another shark.'],['サメじゃない。……ワニだ。','It’s not a shark. …It’s a crocodile.'],
    ['宇宙まで来て、ワニか。','We come all the way out here… for a crocodile.'],['宇宙で見るから、安心なんだろ。','That’s the whole point. It can’t get us up here.']],
  mugs:[['3817のやつ、またマグカップを数えてたぞ。','3817’s counting the mugs again.'],['一つ足りないからだ。','That’s because one’s missing.'],['……俺の部屋にはない。','Well… it’s not in my room.'],['まだ何も聞いてないぞ。','I didn’t ask.'],['……二つある。','Okay… two. There’s two.']],
  island:[['あの島、本当にあると思うか。','You think that island’s real?'],['どこかにはあるだろ。','It’s gotta be somewhere.'],['帰ったら行く。砂浜で、三日は動かない。','First thing I do when we get home. Three days on that beach. Not moving.'],
    ['お前が、三日もじっとしていられるのか。','You? Sit still for three days?'],['……腕が治ったら、泳ぎたいんだ。','Soon as this arm heals up… I wanna swim.']],
  itch:[['腕、まだ痛むか。','That arm still hurting?'],['いや。ただ、かゆい。','No. It just itches.'],['治りかけだろ。','Means it’s healing.'],['だといいが。……夜になると、熱いんだ。','I hope so. …It runs hot, though. At night.'],['明日、もう一度診よう。','We’ll take another look tomorrow.'],['ああ。明日な。','Yeah. Tomorrow.']],
  // Milo went down to the Moon to bring back Curtis and the woman of the crew (the user, 2027-01-01).
  aliens:[['……なんだったんだ、あいつらは。','What the hell were those things?'],['さあな。撃っても撃っても、地面から湧いてきた。','Beats me. I kept shooting, and they kept coming up out of the ground.'],['足の下だぞ。俺たち、あの上で二日も寝てたんだ。','Right under our feet. We slept on top of them for two days.'],
    ['司令部は知ってたんだ。地面の下に、何かいるって。','Command knew. They knew something was down there.'],['……先に言えよ、そういうことは。','Yeah, well… they could’ve mentioned it.']],
  thanks:[['まだ、礼を言ってなかったな。','I never said thank you.'],['何の。','For what?'],['月だよ。俺と彼女を、迎えに来てくれただろ。','The Moon. You came down there for us. For her and me.'],['命令だったからな。','Those were my orders.'],['通信が切れて、二日だぞ。普通は諦める。','Two days without a signal. Anybody else would’ve given up.'],['……金曜の映画、まだ見てなかったからな。','Well… we still had a movie to watch.']]
};
// Where they look besides at each other, by the line [who, from, to (s within the line), how far away from the other 0-1, to his left (rad), down (rad)].
const LOOKS={
  film:[[2,'MILO',1.4,4.4,.5,0,.05],[3,'MILO',.6,3.9,1,.10,-.03],[4,'CURTIS',.2,1.4,.6,0,-.10]],
  mugs:[[2,'CURTIS',0,2.5,1,-.30,-.05],[3,'MILO',-.5,.1,.5,0,.10],[4,'CURTIS',0,2.2,.8,-.10,.24]],
  island:[[0,'CURTIS',-.7,1.5,0,.13,-.20],[1,'MILO',-.75,.9,1,.48,-.14],[2,'CURTIS',2.0,5.4,1,-.05,-.12],[4,'CURTIS',0,1.8,1,-.36,.36]], // (the poster hangs behind Milo's left shoulder)
  itch:[[0,'MILO',0,1.6,.12,0,.20],[1,'CURTIS',.6,2.8,1,-.36,.36],[3,'CURTIS',1.3,4.3,1,-.30,.28],[3,'MILO',2.6,4.8,.12,0,.20],[5,'CURTIS',.9,1.9,1,0,.04]],
  aliens:[[0,'CURTIS',-.9,1.9,1,-.10,.04],[1,'MILO',1.2,4.3,1,.08,.14],[2,'CURTIS',-.5,1.5,1,.05,.38],[3,'MILO',-.3,2.0,.9,.05,.08],[4,'CURTIS',-.6,1.3,1,-.12,-.04]],
  thanks:[[0,'CURTIS',-.8,.5,1,0,.16],[3,'MILO',-.2,1.7,.9,.10,.12],[5,'MILO',-.7,.9,.9,.10,.02]]
};
export const TALK_BEGINS=1.8; // s side by side before either says a word
export const LOUNGE_TALKS=Object.freeze(Object.fromEntries(Object.entries(LOUNGE_VOICES).map(([id,{seconds,lines}])=>[id,{id,seconds,sound:'loungeTalk'+id[0].toUpperCase()+id.slice(1),
  lines:lines.map((line,i)=>({...line,ja:WORDS[id][i][0],en:WORDS[id][i][1]})),looks:LOOKS[id]??[]}])));

const {smoothstep}=MathUtils,TAIL=.55; // s a line stays on the screen after its last word
const time=age=>age-TALK_BEGINS;
export const talkEnds=id=>TALK_BEGINS+LOUNGE_TALKS[id].seconds;
// The line that is being said, or was a moment ago, and how far into it (s).
export function lineOf(id,age){
  const lines=LOUNGE_TALKS[id]?.lines,t=time(age);if(!lines)return null;
  const i=lines.findLastIndex(line=>t>=line.at);if(i<0)return null;
  const line=lines[i],since=t-line.at;
  return since<line.seconds+Math.min(TAIL,(lines[i+1]?.at??Infinity)-line.at-line.seconds-.08)?{...line,since,speaking:since<line.seconds}:null;
}
// 0 to 1: how far he is the one who speaks, and how much his hand has to say (little in a word or two).
export function speaks(id,age,who){
  const t=time(age);let voice=0,hand=0;
  for(const line of LOUNGE_TALKS[id].lines)if(line.who===who){
    const from=line.at,to=from+line.seconds;
    voice=Math.max(voice,smoothstep(t,from-.15,from+.35)*(1-smoothstep(t,to-.1,to+.5)));
    hand=Math.max(hand,smoothstep(t,from-.05,from+.95)*(1-smoothstep(t,to-.55,to+.65))*smoothstep(line.seconds,1.3,3));
  }
  return{voice,hand};
}
// Where his head goes: away from the other, to his left and down. And how much they still mind each other once all is said.
export function looks(id,age,who){
  const {lines,looks:all,seconds}=LOUNGE_TALKS[id],t=time(age);let away=0,left=0,down=0;
  for(const [i,he,from,to,far,yaw,pitch]of all)if(he===who){
    const a=lines[i].at+from,w=smoothstep(t,a,a+.55)*(1-smoothstep(t,lines[i].at+to,lines[i].at+to+.7));
    away+=far*w;left+=yaw*w;down+=pitch*w;
  }
  const over=smoothstep(t,seconds+.8,seconds+2.6);
  return{away:Math.max(away,.72*over),left,down};
}
// Every conversation comes once before one comes again, over all visits to the ship.
const KEPT='barramundi-lounge-talks',kept=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
export class LoungeTalks{
  constructor({random=Math.random,storage=kept(),only=null}={}){this.random=random;this.storage=storage;this.only=only;this.heard=null;}
  next(){
    const all=Object.keys(LOUNGE_TALKS);if(all.includes(this.only))return this.only;
    if(!this.heard){this.heard=[];try{this.heard=JSON.parse(this.storage?.getItem(KEPT)??'[]');}catch{}if(!Array.isArray(this.heard))this.heard=[];this.heard=this.heard.filter(id=>all.includes(id));}
    let left=all.filter(id=>!this.heard.includes(id));
    if(!left.length){const last=this.heard.at(-1);this.heard=[];left=all.filter(id=>id!==last);}
    return left[Math.min(left.length-1,Math.floor(this.random()*left.length))];
  }
  // (told to have been heard once they have begun it: a visit that comes to nothing uses none up)
  told(id){if(!this.heard||this.heard.includes(id)||this.only)return;this.heard.push(id);try{this.storage?.setItem(KEPT,JSON.stringify(this.heard));}catch{}}
}
