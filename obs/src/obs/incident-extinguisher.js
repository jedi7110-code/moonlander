import {Vector3,Quaternion,Euler,Matrix4} from 'three';
import {armPose,contactArm,gripArm,moveArm} from './arm-ik.js';
import {ease,SWING} from './curtis-incident.js';

const vec=(...v)=>new Vector3(...v);
const handle=vec(.055,.634,0),grip=vec(0,-.071,-.021);
const cradle=vec(-.154,.235,-.016),palm=vec(0,-.056,-.013);
const carry=new Quaternion().setFromEuler(new Euler(.24,.5,1.4,'ZXY')),spraying=new Quaternion().setFromEuler(new Euler(-.21,0,.24));
// Fingers reach toward the front of the cylinder. The handle hand closes
// over the lever, the supporting palm cups the underside of the tank.
const over=new Quaternion().setFromAxisAngle(vec(1,0,0),-Math.PI/2);
// Hung from the fist of an arm that has let go: the lever fore and aft, the tank below it.
const hanging=new Quaternion().setFromEuler(new Euler(0,-Math.PI/2,0));
// Where he sets it down when it is over: on the deck at his right foot (from where he stands, m).
const AT_HIS_FEET=vec(-.34,0,.17);
// While he carries it the knuckles of the handle hand lie further round the lever.
const CARRY_ROLL=-.6,BLOW_ROLL=1.6; // (and in a blow further under it: the wrist would snap round half-way)
// The hose's nozzle runs slantwise through the fist, at the height of the belt:
// held square, or up in front of the chest, it would turn the palm past its end.
const nozzle=vec(0,-.061,-.018),nozzleHand=new Quaternion().setFromEuler(new Euler(0,Math.PI/2,-.7));
const under=new Quaternion().setFromAxisAngle(vec(1,0,0),-.6).multiply(new Quaternion().setFromEuler(new Euler(0,-.16,Math.PI/2,'YZX'))).multiply(over);

export function poseArm(limb,target,pole,rotation,weight,curl,chest=null){
  takeHold(limb,contactArm(limb,target,rotation,pole,chest),weight,curl);
}
function takeHold(limb,pose,weight,curl){
  moveArm(limb,armPose(limb),pose,weight);
  for(const finger of limb.fingers){
    finger.rotation.x+=(curl-finger.rotation.x)*weight;
    for(const link of finger.userData.links)link.rotation.x+=(1.2*curl-link.rotation.x)*weight;
  }
  limb.thumb.rotation.x+=(.64*curl-limb.thumb.rotation.x)*weight;
}
function offset(limb,point,rotation){
  return point.clone().multiply(limb.hand.scale).applyQuaternion(rotation);
}

// The blow, by its age (s): with both hands he swings it up over his right shoulder, steps in, and brings it down with his
// whole body, the heavy end first; it goes on past his left hip before he has it before him again.
// step: his left foot is to go forward; lunge: his weight goes after it.
// weight: how far he is in it; both: his left hand, from under the tank to its side.
// lever: where its handle is; tilt, swerve: how it is turned about the way across and upright; twist, lean: his chest.
const STROKE=[
  {t:0,lever:[-.17,1.30,.34],tilt:-1.35,swerve:-.10,twist:0,lean:0},
  {t:.13,lever:[-.20,1.50,.24],tilt:-2.25,swerve:-.18,twist:-.34,lean:-.05},
  {t:.25,lever:[-.15,1.62,.12],tilt:-2.98,swerve:-.16,twist:-.52,lean:-.10},
  {t:.335,lever:[-.10,1.60,.36],tilt:-2.28,swerve:-.06,twist:-.10,lean:.10},
  {t:SWING.hit,lever:[-.03,1.27,.53],tilt:-1.46,swerve:.04,twist:.26,lean:.29},
  {t:.50,lever:[.01,1.05,.43],tilt:-.98,swerve:.16,twist:.40,lean:.40},
  {t:.65,lever:[.01,1.03,.37],tilt:-.82,swerve:.20,twist:.34,lean:.34},
  {t:SWING.done,lever:[-.10,1.20,.40],tilt:-1.10,swerve:.05,twist:0,lean:0}
];
// Through the marks without a corner anywhere (the speed at each is that between its neighbours).
function through(read,t){
  const at=Math.min(STROKE.length-2,Math.max(0,STROKE.findIndex(mark=>mark.t>t)-1)),[a,b]=[STROKE[at],STROKE[at+1]],h=b.t-a.t,u=(t-a.t)/h;
  const pace=k=>k>0&&k<STROKE.length-1?(read(STROKE[k+1])-read(STROKE[k-1]))/(STROKE[k+1].t-STROKE[k-1].t):0;
  return (1+2*u)*(1-u)**2*read(a)+u*(1-u)**2*h*pace(at)+u*u*(3-2*u)*read(b)-u*u*(1-u)*h*pace(at+1);
}
export function blowAt(age){
  if(!(age>=0&&age<SWING.done))return null;
  const read=key=>through(mark=>mark[key],age);
  return {weight:ease(0,.24,age)*(1-ease(.63,SWING.done,age)),both:ease(0,.29,age)*(1-ease(.60,SWING.done,age)),lever:vec(...[0,1,2].map(i=>through(mark=>mark.lever[i],age))),
    turn:new Quaternion().setFromEuler(new Euler(read('tilt'),read('swerve'),0,'YXZ')),twist:read('twist'),lean:read('lean'),
    step:age>.17&&age<.66?1:0,lunge:ease(.16,SWING.hit,age)*(1-ease(.62,.90,age))};
}
// The other hand, flat on the side of the tank below its neck, the fingers toward its foot.
const beside=vec(.145,.42,.05),flat=(()=>{const y=vec(0,1,.3).normalize(),z=vec(1,0,0);return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z),y,z));})();
// Work in the chest rig's coordinate system. A single rigid transform drives
// both contact points through walking, turns, backpedalling and recoil.
export function holdExtinguisher(milo,bottle,{t,grab,held,swing=Infinity,drift=null,aim=0,low=0,down=0,loose=0,home}){
  const {body,chest,arms}=milo.userData;
  const right=arms.find(a=>a.side<0),left=arms.find(a=>a.side>0),shoulder=vec(0,0,right.arm.position.z);
  const lift=ease(15.25,16.32,t);
  const blow=blowAt(swing),rest=lift,support=ease(15.48,16.32,t)*(1-ease(0,.35,low));
  // The lever at a point, the bottle turned a given way, the knuckles rolled round
  // it. inHand is how the bottle then sits in the fist.
  const hold=(lever,rotation,roll=0)=>{
    const pose=gripArm(right,{point:lever,axis:vec(1,0,0).applyQuaternion(rotation),held:grip,
      rotation:rotation.clone().multiply(new Quaternion().setFromAxisAngle(vec(1,0,0),roll)).multiply(over)},vec(-.7,-.9,-.28),chest);
    return{...pose,inHand:pose.upper.clone().multiply(pose.lower).multiply(pose.hand).invert().multiply(rotation)};
  };
  const idle=armPose(right),raised=new Quaternion().setFromAxisAngle(vec(1,0,0),-.53*lift);
  const lever=vec(-.205,1.60,.46).lerp(vec(-.235,1.09,.34),lift);
  lever.add(offset(right,grip,raised.clone().multiply(over)));
  if(lift<1){
    const pull=ease(15.25,15.65,t),mounted=body.worldToLocal(home.clone().add(handle));
    mounted.lerp(vec(-.215,1.64,.235).add(offset(right,grip,over)),pull);
    mounted.y+=.058*Math.sin(Math.PI*pull);
    lever.lerp(mounted,1-ease(15.49,16.32,t));
  }
  // From one hold to the next the bottle goes with the fist. Turned on its own it
  // would wring the wrist, and flip the arm half-way.
  const action=hold(lever,raised),inHand=action.inHand;let tank=null;
  // The way it stands on the deck, and where its lever is then.
  let set=null;
  if(down>0){
    milo.updateMatrixWorld(true);
    const position=milo.localToWorld(AT_HIS_FEET.clone()),turn=milo.getWorldQuaternion(new Quaternion()).multiply(hanging);
    set={position,turn,lever:body.worldToLocal(handle.clone().applyQuaternion(turn).add(position))};
  }
  moveArm(right,action,action,1);
  for(const [weight,leaves,point,rotation,roll]of [[rest,false,vec(-.265,1.41,.43).add(shoulder).add(drift??vec()),carry,CARRY_ROLL],[blow?.weight??0,true,blow?.lever,blow?.turn,BLOW_ROLL],[aim,true,vec(-.215,1.22,.285),spraying,0],[low,false,vec(-.34,.83,.05),hanging,Math.PI/2],[down,false,set?.lever,hanging,Math.PI/2]]){
    if(!(weight>0))continue;
    // (where the tank was before it came round to spray, or up for a blow: from there the other hand sets off)
    if(leaves&&support>0&&!tank){
      const pose=armPose(right),rotation=pose.upper.clone().multiply(pose.lower).multiply(pose.hand).multiply(inHand);
      body.updateWorldMatrix(true,true);tank={rotation,contact:body.worldToLocal(right.hand.localToWorld(grip.clone()))};
    }
    const next=hold(point,rotation,roll);
    moveArm(right,armPose(right),next,weight);inHand.slerp(next.inHand,weight);
  }
  const holding=armPose(right),rotation=holding.upper.clone().multiply(holding.lower).multiply(holding.hand).multiply(inHand);
  moveArm(right,idle,idle,1);takeHold(right,holding,grab*(1-loose),.98);
  if(!held)return;

  body.updateWorldMatrix(true,true);
  const contact=right.hand.localToWorld(grip.clone());
  bottle.quaternion.copy(body.getWorldQuaternion(new Quaternion())).multiply(rotation);
  // Turn the label around the cylinder's own axis as it tips. Rotating
  // about world Y here would swing the bottom through the wall.
  if(t<16.12){
    const turn=ease(15.45,16.12,t);
    const yaw=body.getWorldQuaternion(new Quaternion()).invert();
    bottle.quaternion.multiply(yaw.slerp(new Quaternion(),turn));
  }
  bottle.position.copy(contact).sub(handle.clone().applyQuaternion(bottle.quaternion));
  // On the deck it stands by itself, and the hand may go.
  if(set){const settled=ease(.92,1,down);bottle.position.lerp(set.position,settled);bottle.quaternion.slerp(set.turn,settled);}
  if(support>0){
    const idle=armPose(left),pole=vec(.8,-.95,-.27);
    tank??={rotation,contact:body.worldToLocal(contact.clone())};
    const palmRotation=(lift<1?carry.clone():tank.rotation.clone()).multiply(under);
    const wrist=tank.contact.clone().add(cradle.clone().sub(handle).applyQuaternion(tank.rotation))
      .sub(offset(left,palm,palmRotation));
    if(lift<1)wrist.lerp(vec(.23,1.11,.28),1-ease(15.87,16.32,t));
    let pose=contactArm(left,wrist,palmRotation,pole,chest);
    if(blow?.weight>0){
      const turned=rotation.clone().multiply(flat),side=body.worldToLocal(contact.clone()).add(beside.clone().sub(handle).applyQuaternion(rotation)).sub(offset(left,palm,turned));
      moveArm(left,pose,contactArm(left,side,turned,vec(.7,-1,.3),chest),blow.both);
      pose=armPose(left);moveArm(left,idle,idle,1);
    }
    if(aim>0){
      moveArm(left,pose,contactArm(left,vec(.14,1.16,.38).sub(offset(left,nozzle,nozzleHand)),nozzleHand,vec(.7,-.9,0),chest),aim);
      pose=armPose(left);moveArm(left,idle,idle,1);
    }
    takeHold(left,pose,support,.26+.72*aim);
  }
}
