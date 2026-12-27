import {MathUtils,Vector3} from 'three';
import {NECK_Y} from './figure-size.js';
import {captureMiloFeet,placeMiloTurnLegs} from './milo-turn.js';

// Anyone standing leans a little forward from the ankles: the weight comes down some 4 to 5 cm in front of them,
// over the middle of the foot (studies/standing/README.md). The figure's plain standing pose has the hips straight
// over the ankles and so the weight behind the heels: seen from the side he looks about to fall over backwards.
export const STANDING_BALANCE=Object.freeze({
  hips:.068,         // m the hips go forward, the feet staying where they are
  chest:.045,waist:1.05, // rad the trunk comes forward with them, and the height it bends at
  soft:.0009,        // m lower than legs braced straight
  settle:1.3,leave:.7,   // s to come forward once he stands, and to give it up for something else
  setOff:.55,        // s of a walk's beginning over which its first step catches up with the hips
});
const v=(x,y,z)=>new Vector3(x,y,z);

// Lean the figure, as it is posed now, by `weight` (0..1) of it. The feet stay where they are.
export function applyStandingBalance(root,weight){
  if(!(weight>0))return;
  const {body,chest,head,arms,legs}=root.userData,B=STANDING_BALANCE,feet=captureMiloFeet(root);
  const bend=B.chest*weight,shift=v(0,B.waist,0).sub(v(0,B.waist,0).applyAxisAngle(v(1,0,0),bend));
  body.position.z+=B.hips*weight;
  // shoulders and head go with the chest, the head staying level
  chest.updateMatrix();const before=chest.matrix.clone().invert();
  chest.rotation.x+=bend;chest.position.add(shift);chest.updateMatrix();
  for(const {arm}of arms)arm.position.applyMatrix4(before).applyMatrix4(chest.matrix);
  head.position.add(v(0,NECK_Y,0).applyMatrix4(chest.matrix)).sub(v(0,NECK_Y,0).applyMatrix4(before.invert()));
  // Legs do not stretch: the hips come down until both reach.
  root.updateWorldMatrix(true,true);let drop=0;
  for(const rig of legs){
    const target=body.worldToLocal(feet.find(foot=>foot.side===rig.side).position.clone()).sub(rig.leg.position),length=rig.knee.position.length()+rig.boot.position.length();
    drop=Math.max(drop,-target.y-Math.sqrt(Math.max(.01,length*length-target.x*target.x-target.z*target.z)));
  }
  body.position.y-=drop+B.soft*weight;root.updateWorldMatrix(true,true);placeMiloTurnLegs(root,feet);
}

// Frame by frame. standing: he merely stands (true) or does something else (false); undefined: a figure posed by
// others, left alone. gait: the walk's pose while he walks; the lean is given up as the walk gathers way.
export function updateStandingBalance(root,standing,gait,dt){
  const data=root.userData;
  if(standing===undefined){data.standingBalance=0;return;}
  const B=STANDING_BALANCE,was=data.standingBalance??(standing&&!gait?1:0);
  // (setting off he is already leaning the way he goes: the feet come after, the hips do not go back)
  const change=!standing?-1/B.leave:!gait?1/B.settle:gait.walk>0?-1/B.setOff:.55;
  const now=data.standingBalance=MathUtils.clamp(was+change*dt,0,1);
  applyStandingBalance(root,MathUtils.smootherstep(now,0,1));
}
