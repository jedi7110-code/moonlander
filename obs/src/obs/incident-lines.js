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
// The film after it, by its own clock.
export const subtitles=[
  [0,1.09,'MILO','……カーティス。','…Curtis.','dead',.1],
  [1.1,3.04,'MILO','このままじゃ、ハッチを通らない。','He won’t fit through the hatch.','hatch'],
  [6.4,9.12,'MILO','三つに分けた。全部、密封した。','Three pieces. All sealed.','sealed'],
  [19.81,21.79,'SYSTEM','船外待機室、減圧。','Depressurizing the outer chamber.'],
  [22.04,24.3,'MILO','……すまない。','…I’m sorry.','sorry',.45]
];
// They speak English, whatever language the cabin is shown in: only the words on the screen follow it.
// Once the change has him, Curtis has no words left, only the recorded cries (incident-audio.js).
export const voiceOf=line=>(line?.[2]==='CURTIS'?CURTIS_VOICE:MILO_VOICE)[line?.[5]]??null;
