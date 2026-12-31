import {MathUtils} from 'three';

export const CAT_RISE_TIME=1.2;
const smooth=value=>{const t=MathUtils.clamp(value,0,1);return t*t*(3-2*t);};
// How much of the rest is left when she is so far (0 up, 1 at rest) in it.
export const restRemaining=weight=>CAT_RISE_TIME*(.5-Math.sin(Math.asin(MathUtils.clamp(1-2*weight,-1,1))/3));
export const restWeight=(age,remaining,enter)=>smooth(age/enter)*smooth(remaining/CAT_RISE_TIME);
