import {MathUtils} from 'three';

export const CAT_RISE_TIME=1.2;
const smooth=value=>{const t=MathUtils.clamp(value,0,1);return t*t*(3-2*t);};
export const restWeight=(age,remaining,enter)=>smooth(age/enter)*smooth(remaining/CAT_RISE_TIME);
