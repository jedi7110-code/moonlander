import {CURTIS_VOICE,MILO_VOICE} from './milo-voice.js';

// [from, to, who, words, words in English, id of what he says (milo-voice.js), s of silence before it]
// By what has run on the screen (screenTime in curtis-incident.js), not by the film's own clock.
export const lines=[
  [1.40,4.02,'CURTIS','ぐあっ！　腕が！　痛い！','Aagh! My arm! It hurts!','arm'],
  [4.11,6.42,'MILO','カーティス？　どうした、痛むのか？','Curtis? What’s wrong? Is it your arm?','hurt'],
  [6.43,11.43,'CURTIS','膨らんでる！　脈が……速い！　焼けるようだ！','It’s swelling! My pulse, it’s pounding! It’s burning!','swelling'],
  [13.37,15.50,'CURTIS','う……ぐあああっ！','Ugh… aaaargh!'],
  // (backing away, his hands up: incident-panic.js)
  [17.75,20.57,'MILO','おいおいおい、なんだ！？　待て、待て！','Whoa, whoa, whoa! What the hell?! Wait, wait, wait!','wait'],
  // (as the blow comes)
  [24.10,25.35,'MILO','よせ！','Stop!','stop',.05]
];
// What he says over Curtis, from the last blow on (s): long silences between, as the user recorded it. The film after it
// goes by its own clock (MOURNING is its nought): that passes nought during his last words, and is dark just after them.
export const OVER_HIM=Object.freeze({name:1.5,why:4.2,moon:8.4,infected:14.6,leave:18.8,out:22,fit:26.5}),MOURNING=28.5;
const over=(id,seconds,...words)=>[OVER_HIM[id]-MOURNING,OVER_HIM[id]+seconds-MOURNING,'MILO',...words,id];
export const subtitles=[
  over('name',1.5,'カーティス……','Curtis…'),
  over('why',2.9,'なんでこんな事に……','How did it come to this…?'),
  over('moon',4.8,'月面で、あの怪物にやられた傷口から……','That thing on the Moon… the wound it gave him…'),
  over('infected',2.4,'感染していたのか……','He was infected all along…'),
  over('leave',2.8,'カーティスを、このままにはしておけない……','I can’t leave him here…'),
  over('out',3.9,'ハッチから、外に捨てなきゃならない……','I have to put him out… through the hatch.'),
  over('fit',4.4,'でも……この体じゃ、通らない。','But… he won’t fit. Not like this.'),
  [19.81,21.79,'SYSTEM','船外待機室、減圧。','Depressurizing the outer chamber.'],
  [25.95,28.25,'MILO','……すまない。','…I’m sorry.','sorry',.45]
];
// They speak English, whatever language the cabin is shown in: only the words on the screen follow it.
// Once the change has him, Curtis has no words left, only the recorded cries (incident-audio.js).
export const voiceOf=line=>(line?.[2]==='CURTIS'?CURTIS_VOICE:MILO_VOICE)[line?.[5]]??null;
