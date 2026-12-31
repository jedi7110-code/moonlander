import {Vector3} from 'three';
import {WAKING,ease} from './curtis-incident.js';
import {lens,roomFor} from './incident-disposal.js';
import {voiceOf} from './incident-lines.js';
import {shoutAt} from './crew-speech.js';
import {cablesOver} from './incident-cables.js';

// Half beaten, Curtis comes to himself inside the creature, for as long as it takes to say two things to Milo; then it has
// him again and the fight goes on. Shown as a film (the user, 2026-12-31), in straight cuts, everything by one clock:
// fight.waking (WAKING in curtis-incident.js). What he does in it is CreatureActor.wake.
const v=(x,y,z)=>new Vector3(x,y,z);
// [from, to, who, words, words in English, id of the recording]
export const WAKING_LINES=[
  [6.50,9.95,'CURTIS','まだ……　ここに……　いる……','I’m… still… in here…','inhere'],
  [10.25,11.25,'MILO','……カーティス？','…Curtis?','curtis'],
  [11.65,13.95,'CURTIS','止め……　られ……　ナイ……','I can’t… stop it…','cantstop']
];
export const wakingLine=t=>WAKING_LINES.find(([from,to])=>t>=from&&t<to)??null;
export function saying(t){
  const line=WAKING_LINES.find(([from,to,who])=>who==='CURTIS'&&t>from-.2&&t<to+.3);
  return line?shoutAt(voiceOf(line).mouth,t-line[0]):0;
}
// Milo: how far he lets the extinguisher sink, for he is being spoken to.
export const hope=t=>ease(6.75,7.95,t)*(1-ease(WAKING.lost,WAKING.lost+.22,t));

// Each shot from where it begins (s). All of them from the open side of the line between the two, so that he keeps looking
// to the same side of the picture. Where he heaves up the cables, and where it has him again, he is seen from outside the
// ship, as the fight is: from within they run towards the camera, and his head is before them.
export const WAKING_SHOTS=[[0,'seized'],[1.25,'lift'],[WAKING.fits-.05,'hands'],[4.50,'agony'],[5.90,'eyes'],[WAKING.answers,'milo'],[11.45,'plead'],[WAKING.lost-.10,'beast']];
export function wakingShot(t){const at=WAKING_SHOTS.findLast(([from])=>t>=from)??WAKING_SHOTS[0];return {shot:at[1],since:t-at[0]};}
export function wakingCamera(view,cast,f){
  const {shot,since}=wakingShot(f.waking),s=f.side,lane=Math.min(2,f.curtisZ),high=cablesOver(f)-2.37; // (he gets up as high as they hang)
  // By him: to his left, up, before him (m, from his hind feet), and so much further out to the open side.
  const by=(x,y,z,out=0)=>v(f.curtisX-s*z,f.y+y,lane+s*x+out);
  // Where only he is to be seen, Milo is left out: the two may stand so close that he would be in the way.
  if(['lift','hands','agony','plead','beast'].includes(shot))cast.hideMilo();
  switch(shot){
    // Low and from the open side, Milo to one side: it stops before him, and its hands come up.
    case 'seized':return lens(view,by(0,1.25,2.50-.08*since,2.35),by(0,1.62,1.15),52);
    // His face goes up and up, and the camera with it as far as the cables. There it stands still: what moves is the whole
    // bundle, heaved up on his head, and let down again.
    case 'lift':{const up=ease(WAKING.lifts-.1,WAKING.lifts+.75,f.waking);return lens(view,by(0,1.56,1.62,2.1),by(.12*s,1.98+(.26+high)*up,.78),43-4*up);}
    case 'hands':return lens(view,by(0,1.24+high,2.18-.12*ease(0,1.1,since),.60),by(.06*s,1.27+high,.62),36);
    // From before him and below: nothing moves but he.
    case 'agony':return lens(view,by(0,1.52+high,2.24-.14*ease(0,1.4,since),.90),by(.16*s,2.0+high,.72),42);
    // What Milo sees: a face that comes down out of the cables, and somebody in it.
    case 'eyes':{
      const above=1-ease(WAKING.sees-.02,WAKING.sees+.62,f.waking),eye=v(f.miloX+s*.30,f.y+1.66,f.miloZ+.16),at=by(.22*s*above,1.545+(.425+high)*above,.90-.10*above),near=ease(0,4,since);
      return lens(view,eye,at,2*Math.atan((.47-.055*near)/eye.distanceTo(at))*180/Math.PI);
    }
    case 'milo':{
      const at=v(f.miloX+.05*s,f.y+1.59,f.miloZ),eye=v(f.miloX+1.72*s,f.y+1.30,f.miloZ+.34).lerp(at,.05*ease(0,1.4,since));
      cast.hideCurtis();return lens(view,eye,at,20,eye.distanceTo(at)-.72);
    }
    case 'plead':return lens(view,by(0,1.24,2.30-.16*ease(0,2.6,since),.66),by(0,1.57,.78),31);
    // From near the deck: it rears up into the cables, and both fists come down before it.
    case 'beast':return lens(view,by(0,.92,2.70,2.2),by(0,1.72,.85),52);
  }
}
