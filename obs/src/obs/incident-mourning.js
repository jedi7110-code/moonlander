import {ease} from './curtis-incident.js';
import {MOURNING,OVER_HIM} from './incident-lines.js';

// When the extinguisher stands on the deck, from the last blow on (s).
export const SET_DOWN=3.1;
// Milo, when it is over: he stands above Curtis and gets his breath back. With his name on his lips he bends down and sets
// the extinguisher on the deck, and he is up again as he asks him why. He says what he has to say to him. His eyes are on the dead face; before "infected" he looks up, past everything, and after it he
// shuts his eyes. From then on he looks at him, whatever he says: that he cannot leave him here, that he has to put him out,
// that he will not go through the hatch. t: the clock of the film that follows (incident-ending.js).
export function mournAt(t){
  const s=t+MOURNING,{why,infected,leave}=OVER_HIM,within=(from,to,rise=.6)=>ease(from,from+rise,s)*(1-ease(to-rise,to,s));
  // Panting at first, four breaths in five seconds, then slower and slower.
  const spent=Math.exp(-Math.max(0,s)/6),breath=Math.sin(2.0*s+16*(1-spent));
  const up=within(infected-1.5,infected+1.9,.8),sigh=within(infected+2.2,leave+.7,.9),bend=ease(1.6,3.0,s)*(1-ease(3.3,5.1,s));
  return {
    since:Math.max(0,s),
    low:ease(.2,2.1,s),bend,                                                // the extinguisher, down at his side,
    down:ease(1.9,SET_DOWN,s),loose:ease(SET_DOWN+.12,SET_DOWN+.95,s),      // on the deck, and out of his hand
    lean:.21*ease(.6,2.6,s)+.36*bend+(.012+.050*spent)*breath-.07*up-.03*sigh,rise:.008*spent*breath+.010*sigh,
    look:ease(.5,1.5,s)*(1-up),up,                                          // his head: to him, or before him
    // No, he says without a word, twice, slowly; and once more, hardly, that he cannot leave him.
    shake:.085*Math.sin(3.1*(s-why-.4))*within(why+.4,why+4.4,1.1)+.055*Math.sin(3.1*(s-leave))*within(leave,leave+2.5,.9),
    worry:.45*ease(0,.6,s)+.55*ease(.8,2.2,s),
    shut:within(infected+2.0,leave-.2,.45),
    near:ease(4.4,9.2,s)                                                   // the camera: slowly up to him
  };
}
