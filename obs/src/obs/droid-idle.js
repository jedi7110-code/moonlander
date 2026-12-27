// Droid 3817 with nothing to do, in the character viewer: weight from one leg to the other, a look round
// in the short, exact moves of a machine, a hand held up and turned over, a change of face.
// Gives the pose droid-model.js takes, and what the head does on top of it.
import {Euler,MathUtils,Quaternion,Vector3} from 'three';
const {lerp,clamp}=MathUtils,eased=u=>{u=clamp(u,0,1);return u*u*u*(u*(u*6-15)+10);};
export const DROID_GESTURES=Object.freeze(['look','hand','face']);
const FACES=['happy','surprised','neutral','sleepy','sad','neutral','angry','strained'];
const HAND={in:1.1,hold:3.4,out:1.0};
// Before his face, elbow bent, the palm toward him; then turned over and back.
const HELD=[.135,1.40,.34];

export function createDroidIdle({random=Math.random}={}){
  const between=(a,b)=>lerp(a,b,random()),q=new Quaternion(),e=new Euler(0,0,0,'YXZ'),at=new Vector3();
  let time=between(1,30),weight=0,from=0,to=1,shift=0,shiftFor=4;
  const head={from:[0,0,0],to:[0,0,0],age:9,over:.5,wait:.8};
  let hand=null,next=between(12,30),faces=0,faceAge=0,expression='neutral',faceFor=6;
  function turn(yaw,pitch,tilt){
    const u=eased(head.age/head.over);head.from=head.from.map((x,i)=>lerp(x,head.to[i],u));head.to=[yaw,pitch,tilt];
    head.age=0;head.over=.28+.5*Math.abs(yaw-head.from[0]);head.wait=head.over+between(2,7);
  }
  const wear=name=>{expression=name;faceAge=0;faceFor=name==='neutral'?between(12,28):between(2.6,4);};
  const raise=()=>{hand??={side:random()<.5?-1:1,age:0};};
  return {
    ask(name){
      if(name==='look')turn((random()<.5?-1:1)*between(.5,.85),between(-.1,.12),0);
      else if(name==='hand')raise();
      else if(name==='face'){let to;do to=FACES[faces++%FACES.length];while(to===expression);wear(to);}
      else throw new Error(`Unknown gesture: ${name}`);
    },
    update(dt){
      time+=dt;head.age+=dt;shift+=dt;faceAge+=dt;
      if(shift>1.5+shiftFor){shift=0;from=to;to=(to>0?-1:1)*between(.5,1);shiftFor=between(3,7);}
      weight=lerp(from,to,eased(shift/1.5));
      if(!hand&&(next-=dt)<=0){raise();next=between(25,55);}
      if((head.wait-=dt)<=0&&!hand){const ahead=random()<.35;turn(ahead?0:between(-.75,.75),between(-.08,.14),ahead?between(-.12,.12):0);}
      if(faceAge>faceFor)wear(expression==='neutral'?(random()<.6?'happy':'sleepy'):'neutral');
      const pose={bodyX:.026*weight,hipHeight:.902-.007*Math.abs(weight)+.0015*Math.sin(time*1.1),lean:.125+.012*Math.sin(time*.7)};
      let look=head.to.map((x,i)=>lerp(head.from[i],x,eased(head.age/head.over))),lifted=0;
      if(hand){
        const {side}=hand;hand.age+=dt;
        const t=hand.age,w=eased(t/HAND.in)*(1-eased((t-HAND.in-HAND.hold)/HAND.out)),over=eased((t-HAND.in-.7)/.7)*(1-eased((t-HAND.in-2.3)/.7));
        lifted=w;at.set(side*HELD[0]+pose.bodyX,HELD[1],HELD[2]);
        // Fingers up, the palm toward him; over: its back. The ladder grip is the one that keeps his elbow down.
        q.setFromEuler(e.set(Math.PI-.30,side*(-.35+2.5*over),0));
        const i=side<0?0:1,pick=v=>[0,1].map(k=>k===i?v:null);
        Object.assign(pose,{hands:pick(at.toArray()),handWeight:w,handGripWeights:[0,0],gripKinds:pick('ladder'),wristQuaternions:pick(q.toArray())});
        look=look.map((x,k)=>lerp(x,[side*.30,.34,-side*.06][k],w));
        if(t>=HAND.in+HAND.hold+HAND.out){hand=null;head.from=look;head.to=[0,0,0];head.age=0;head.over=.6;head.wait=1.8;}
      }
      return {time,pose,yaw:look[0],pitch:look[1],tilt:look[2],expression,gesture:hand?'hand':null,weight:lifted};
    }
  };
}
