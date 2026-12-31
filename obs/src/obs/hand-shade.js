// The shade under a hand that lies on the thigh. The cabin's one shadow picture is far too coarse for a hand, and without any shade
// it seems to float over the cloth, however close it lies (the user, 2027-01-01). So the trousers darken by themselves toward the
// hand: each point of the cloth measures how far it is from the hand's palm and fingers (LAP_LINES, held-hand.js).
import {Matrix4,Vector2} from 'three';
import {LAP_LINES} from './held-hand.js';

const REACH='.012',DEPTH='.70'; // (how far the shade goes from the skin, in metres of the hand; how dark right against it)
export const createHandShade=()=>({handsAt:{value:[new Matrix4(),new Matrix4()]},handsOn:{value:new Vector2()},handLines:{value:LAP_LINES}});
// Brought up to date with the figure's matrices: how much each hand lies as on a thigh, and where it is.
export function followHands(shade,{arms,bodySkin}){
  arms.forEach((rig,i)=>{
    const on=bodySkin.morphTargetInfluences?.[arms.length+i]??0,side=rig.side<0?0:1;shade.handsOn.value.setComponent(side,on);
    if(on>0){rig.hand.updateWorldMatrix(true,false);shade.handsAt.value[side].copy(rig.hand.matrixWorld).invert();}
  });
}
export const handShadeVertex='varying vec3 vClothAt;\n',handShadePlace='\nvClothAt=(modelMatrix*vec4(transformed,1.)).xyz;';
export const handShadeHead=`
varying vec3 vClothAt;uniform mat4 handsAt[2];uniform vec2 handsOn;uniform vec4 handLines[16];
float handShade(float side){
  float on=side<0.?handsOn.x:handsOn.y;if(on<=0.)return 0.;
  vec3 p=((side<0.?handsAt[0]:handsAt[1])*vec4(vClothAt,1.)).xyz;p.x*=-side;
  float light=1.;
  for(int i=0;i<8;i++){
    vec4 a=handLines[i*2];vec3 way=handLines[i*2+1].xyz-a.xyz,off=p-a.xyz;
    float d=length(off-way*clamp(dot(off,way)/dot(way,way),0.,1.))-a.w,near=1.-smoothstep(0.,${REACH},d);light*=1.-${DEPTH}*near*near;
  }
  return on*(1.-max(light,.30));
}
`;
export const handShadeColour='\n  cloth*=1.-handShade(sign(vPattern.x));\n';
