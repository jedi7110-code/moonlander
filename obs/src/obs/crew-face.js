import {MathUtils} from 'three';

// Small life in the face: blinks, and eyes that settle on one thing after another. Everything
// follows from the clock alone, so a pose shown twice shows the same face.
const {smoothstep,lerp}=MathUtils,DEG=Math.PI/180;
const chance=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s);};
export const BLINK=Object.freeze({every:3.5,down:.075,shut:.04,up:.16}); // seconds; about 17 a minute at rest

export function blinkAt(time){
  const cell=Math.floor(time/BLINK.every);let shut=0;
  for(const k of [cell-1,cell]){
    const twice=chance(k+.5)<.12,start=k*BLINK.every+.3+chance(k)*(BLINK.every-1);
    for(const at of twice?[start,start+.34]:[start]){
      const t=time-at;if(t<0||t>BLINK.down+BLINK.shut+BLINK.up)continue;
      shut=Math.max(shut,t<BLINK.down?smoothstep(t,0,BLINK.down):1-smoothstep(t,BLINK.down+BLINK.shut,BLINK.down+BLINK.shut+BLINK.up));
    }
  }
  return shut;
}
// Where he looks, in radians to his left and up from straight ahead: jumps of a few degrees, then a rest.
export function gazeAt(time){
  const step=1.45,cell=Math.floor(time/step),jump=smoothstep(time-cell*step,0,.055),at=k=>[(chance(k*1.7+3)-.5)*13*DEG,(chance(k*2.3+9)-.5)*6*DEG];
  const from=at(cell-1),to=at(cell);return [lerp(from[0],to[0],jump),lerp(from[1],to[1],jump)];
}
// asleep: 0 awake, 1 eyes shut
export function updateCrewFace(root,time,asleep=0){
  const user=root.userData.head?.userData;if(!user?.setBlink)return;
  user.setBlink(Math.max(blinkAt(time),asleep));
  const [left,up]=gazeAt(time);user.setGaze(left*(1-asleep),up*(1-asleep));
}
