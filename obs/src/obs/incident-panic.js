import {ease} from './curtis-incident.js';

// Milo, as Curtis turns into something else in front of him: he backs away with both hands up before him, "whoa, wait,
// wait", pushing at the air with every word of it, and once more at the blow that comes: "Stop!" By what has run on the screen (screenTime in curtis-incident.js).
// (his hands begin to rise at the sight of the arm, before he finds a word)
export const PANIC=Object.freeze({from:15.00,says:17.75,up:18.10,off:24.75,gone:25.20});
// The words he pushes with, in seconds from the first of them (their voices: `wait` and `stop` in milo-voice.js), and how hard.
const PUSHES=[[.42,.6],[.74,.8],[1.40,.7],[1.93,.8],[2.36,.7],[2.56,1],[6.66,1]];
export function panicAt(clock){
  if(clock<PANIC.from||clock>PANIC.gone)return null;
  const said=clock-PANIC.says,hands=(.50*ease(PANIC.from,PANIC.from+1.1,clock)+.50*ease(PANIC.says+.10,PANIC.up+.15,clock))*(1-ease(PANIC.off,PANIC.gone,clock));
  const push=PUSHES.reduce((sum,[at,hard])=>Math.max(sum,hard*ease(at-.09,at+.05,said)*(1-ease(at+.07,at+.30,said))),0);
  const shake=k=>Math.sin(clock*(17+3.1*k)+k*1.9)*.5+Math.sin(clock*(11.3+k)+k)*.5;
  return {
    hands,push,
    // his wrists, from where he stands, he facing along z (m): before his chest, the left a little higher
    wrist:side=>[side*(.205-.02*push)+.004*shake(side+2),1.245+.035*side+.03*push+.004*shake(side+4),.36+.085*push-.03*(1-hands)],
    // drawn back from the hips, his head low between his shoulders
    lean:-.11*hands-.03*push,duck:.10*hands,
    // brows up and drawn together, eyes wide open
    fear:hands*(.75+.25*push)
  };
}
