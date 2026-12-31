// Moves the trial cat (studies/lucy-ginger) after today's Lucy, in the trial cat's own proportions.
//
// Today's Lucy is the driver: her approved clips say when and how. The trunk and the head take over how far each
// bone has turned since she stood; the paws take over the way they go over the floor, metre for metre, so that a
// planted paw stays planted; knees, hocks and elbows are solved for the trial cat's own bones. The seat is drawn
// for her, since a turned bone of another length would leave her rump in the air.
import {Matrix4,Quaternion,Vector3} from 'three';
import {smooth,breastLine,napeLine,shapeRest,shutEyes,layEars} from './lucy-ginger-shapes.js';
import {createStairs,tipped} from './lucy-ginger-stairs.js';
import {createSill} from './lucy-ginger-sill.js';
import {STRIDE,swayOf,turnBy,faceTo,dipOf} from './lucy-ginger-stride.js';
import {curl} from './lucy-curl.js';
import {descend} from './lucy-descent.js';
import {LUCY} from './lucy.js';

const V=(x,y,z)=>new Vector3(x,y,z),UP=V(0,1,0),LEFT=V(1,0,0);
// The driver's breast and neck turn as one bone; here the breast is a bone of its own (Bone.002) and the neck another.
const TRUNK=['pelvis','Bone.001','neck'],LED={neck:'Bone.002'},SIDES=[['L',1],['R',-1]];

// The two rests that are drawn for her, in metres of the model: the hip joint of the trunk, how far each part of the
// back is pitched up (degrees), where paws and feet stand (x from the middle), and how the hocks lie.
export const SEAT={
  pelvis:[.049,-.110],pitch:{'pelvis':60,'Bone.001':44,'Bone.002':26},shoulder:[null,.1545,.037],elbow:null,
  paw:[.023,.008,.036],foot:[.044,.008,-.029],hock:[.041,.016,-.0865],knee:V(.45,.55,1),
  // Over which part of sitting down each foot takes its step, and how high.
  steps:{L:[.04,.60],R:[.30,.88]},fore:{L:[.62,.95],R:[.42,.76]},lift:.012,seconds:1.4,late:.62,
  shape:{
    // The flesh a seated cat shows: a round haunch that hides the knee, a belly down to the feet. Middle and radii,
    // x to either side; `on` names the bones whose skin it may move.
    masses:[
      {at:[.026,.060,-.046],r:[.036,.053,.062],on:['pelvis','leg1_','leg2_','Bone.001']},
      {at:[0,.072,-.016],r:[.040,.066,.050],on:['pelvis','Bone.001','Bone.002','leg1_']},
      {at:[0,.046,-.118],r:[.044,.046,.040],on:['pelvis','leg1_','tail1']},
    ],line:{low:.100,high:.232,apart:true},
  },
};
export const LIE={
  pelvis:[.070,-.137],pitch:{'pelvis':13,'Bone.001':3,'Bone.002':4},shoulder:[.037,.0605,.0595],elbow:V(.16,-.10,-1),
  paw:[.025,.008,.119],foot:[.044,.008,-.080],hock:[.044,.016,-.136],knee:V(.55,.60,1),
  steps:{L:[.12,.55],R:[.38,.82]},fore:{L:[.26,.66],R:[.04,.44]},lift:.010,seconds:1.8,late:.45,
  shape:{
    masses:[
      {at:[.034,.052,-.100],r:[.030,.053,.062],on:['pelvis','leg1_','leg2_','Bone.001']},
      {at:[0,.058,-.040],r:[.055,.058,.090],on:['pelvis','Bone.001']},
      {at:[0,.056,-.150],r:[.042,.055,.040],on:['pelvis','leg1_','tail1']},
    ],line:{low:.045,high:.134,order:2},press:.010,rounds:4,
  },
};
// The line from throat to fore legs. Asleep, her flank gives a little.
const LOW={line:{low:.100,high:.212,turn:50,back:-.06,order:2,apart:true}};      // the neck carried low on the move
// Neck forward, the head's skin is drawn afresh from the breast to the jaw: where it starts and ends along the neck.
const SHEET={nape:[.056,.100],throat:[.036,.122]};
// Head low, her back is one hollow line from the ears to the loin: how deep.
export const NAPE={sag:.010};
// Half way down into a stretch, seen from below: the hollow between chin and breast is filled.
export const DIP={line:{low:.050,high:.114,turn:90,back:-.150,order:2,apart:true},sheet:SHEET,nape:NAPE,at:.93,from:.012,over:.030};
// Right down in it the hollow goes on: from the chin back to the breast her throat is one straight line. at: seconds into the clip.
export const DEEP={line:{low:.028,high:.104,turn:90,back:-.150,apart:true,taut:true},sheet:SHEET,nape:NAPE,at:3.6};
const PRESSED=.009;
// On the move she carries her head low, its crown in line with her back, as today's Lucy does: degrees by which back and
// neck bow, and how far the skull itself sinks between the shoulders (more bowing would hollow her nape).
export const BOW={'Bone.001':2,neck:4,sink:.0265,forward:.003};
// Stretched out in front, as cats are on photographs (studies/lucy-ginger/README.md): the rump is the highest point, her back hangs in
// one hollow line down to the ears, the head is drawn in before the shoulders with the chin just over the fore legs, and those lie
// flat, far ahead of the nose, and rise only behind the elbow. blade, give: metres the shoulder joint sinks and slides after its paw;
// chest, arch, breast, neck, skull: degrees by which breast, pelvis and loin, breast, neck and skull tip; out, far, shift: how far the paws
// go ahead and the hip with them; sink, forward: how far the skull sinks and moves (minus: is drawn in); rest: past that depth the chin
// would go through her fore legs, so the head is held up by as much; neckAt, skullAt: how far the breast must have come down for either;
// step, lift: over which part of reaching out each fore paw makes its step, the left one first, and how high.
export const REACH={blade:.018,chest:10,give:.022,out:.022,arch:[22,-18],shift:.010,breast:22,neck:66,skull:8,sink:.012,rest:[.088,.104,.008],forward:-.024,neckAt:[.015,.060],skullAt:[.035,.080],step:{L:[0,.60],R:[.40,1]},lift:.009,far:.0525};
// How much of a bowing neck the breast goes along with, once it bows by so many degrees.
const BREAST={keep:.2,from:[0,12]};
// Afraid of what is in front of her, as on photographs of frightened cats: she draws back over her hind paws and sinks, the loin is her
// highest point, the head comes lower than the back and close to the shoulders, the fore legs brace forward and the tail goes down. It
// begins with a flinch: all of her goes back at once, the head up for a moment. Metres of the model: hips down and back; degrees: how the
// parts of her back are pitched, and the way the tail points, joint by joint, below the level. flinch: up to its height, and over. sink:
// when, after the start. hide: lying where nobody sees her, she keeps her head down too.
export const FEAR={hip:[-.034,-.044],pitch:{'pelvis':20,'Bone.001':-8,'neck':-28},skull:8,draw:.014,blade:.006,tail:[18,46,52,34,8],sink:[-.03,.26],
  flinch:{over:[.08,.12,.34],up:.006},hide:{duck:.9,neck:-26,skull:5},pupil:[.30,.45],
  // The belly would hang in a fold before the thighs; the line of the throat is drawn for the crouch and for the height of the flinch.
  shape:{masses:[{at:[0,.138,-.070],r:[.048,.054,.080],on:['pelvis','Bone.001']}],line:{low:.045,high:.174,turn:50,back:-.10,order:2,apart:true},rounds:4},
  recoil:{line:{low:.046,high:.176,turn:30,back:-.10,order:2,apart:true},at:.2,cower:.22,over:[.12,.24,.52]}};
// Before a low opening she goes lower still, and over its sill she rises with her paws, by so much of its height.
const DOOR={sink:.012,neck:6,rise:.75};
const WALK={forward:.012,sink:.005};                        // the fore paws land under the shoulder; she goes a little lower

const noseOf=skin=>{const pos=skin.geometry.attributes.position;let k=0;for(let i=0;i<pos.count;i++)if(pos.getZ(i)>pos.getZ(k))k=i;return out=>skin.getVertexPosition(k,out).applyMatrix4(skin.matrixWorld);};
// The bones of today's Lucy, in metres on board, seen from the spot she stands on and facing the way she does;
// and how far she is into each rest. How deep she lies, and where her nose is, her fur knows (skin, and the names of its
// shapes) or whoever moves her without it: worn(shape) and nose(out), a point of the world.
export function createDriver(today,{skin,shapes,worn=name=>skin.morphTargetInfluences[shapes[name]],nose=noseOf(skin)}){
  const bones={},m=new Matrix4(),inverse=new Matrix4(),size=new Vector3(),turn=new Quaternion(),one=V(1,1,1);
  today.userData.model.traverse(b=>{if(b.isBone&&!b.name.startsWith('Lucy contact'))bones[b.name.replace(/^Bone0/,'Bone.0')]=b;});
  return ()=>{
    today.updateWorldMatrix(true,true);
    const out={at:today.position.clone(),yaw:today.rotation.y,pitch:today.rotation.x},w=today.userData.weights;
    inverse.compose(out.at,turn.setFromAxisAngle(UP,out.yaw),one).premultiply(today.parent.matrixWorld).invert();
    for(const name in bones){const o=out[name]={p:new Vector3(),q:new Quaternion()};m.multiplyMatrices(inverse,bones[name].matrixWorld).decompose(o.p,o.q,size);}
    out.nose={p:nose(new Vector3()).applyMatrix4(inverse)};
    return Object.assign(out,{sit:Math.min(1,(w.Sit??0)+(w.Groom??0)+(w.Play??0)),busy:(w.Groom??0)+(w.Play??0),eat:w.Eat??0,walk:today.userData.walkAmount??0,beat:(today.userData.actions?.Walk?.time??0)/LUCY.cycle,
      lie:worn('Lying'),side:worn('Sleeping'),blink:Math.min(1,worn('Blink')/.94)});
  };
}

// A turn that lays bone direction `from` on `to`, and her left on `left`.
const frame=(d,left,out)=>{const x=left.clone().addScaledVector(d,-d.dot(left)).normalize(),z=new Vector3().crossVectors(x,d);return out.makeBasis(x,d,z);};
const A=new Matrix4(),B=new Matrix4();
const lay=(from,to,left=LEFT)=>new Quaternion().setFromRotationMatrix(frame(to,left,A).multiply(frame(from,LEFT,B).transpose()));

// Toe and heel under each paw, from its joint: a paw that tips over stands on them and does not dip into the floor.
const SOLE={paw3_:[V(0,-.0050,.0193),V(0,-.0030,.0240),V(0,-.0055,-.010)],feet_:[V(0,-.0045,.026),V(0,-.0025,.032),V(0,-.0045,-.004)]};
function clear(paw,q,sole,ground){let low=Infinity;for(const v of sole)low=Math.min(low,v.clone().applyQuaternion(q).y);paw.y=Math.max(paw.y,ground-low);}

// From direction `was` towards `now`, but by no more than `most` radians.
function follow(was,now,most){const angle=was.angleTo(now);return angle<=most?now:was.clone().applyQuaternion(new Quaternion().slerp(new Quaternion().setFromUnitVectors(was,now),most/angle)).normalize();}
// The joint between a and c for bones la and lc, bending towards `way`; `held` may have a say in the direction.
function middle(a,c,la,lc,way,held){
  const u=c.clone().sub(a),d=Math.max(u.length(),Math.abs(la-lc)+1e-4);u.normalize();
  const n=Math.min(d,(la+lc)*.9998),k=(la*la-lc*lc+n*n)/(2*n),side=way.clone().addScaledVector(u,-way.dot(u)).normalize();
  if(held){side.copy(held(side));side.addScaledVector(u,-side.dot(u)).normalize();}
  return a.clone().addScaledVector(u,k).addScaledVector(side,Math.sqrt(Math.max(0,la*la-k*k)));
}
// `way` is meant for a leg that hangs down from a level body: turn it with the body and with the leg.
const DOWN=V(0,-1,0);
function bend(way,a,c,body){
  const back=body.clone().invert(),d=c.clone().sub(a).normalize().applyQuaternion(back);
  return way.clone().applyQuaternion(new Quaternion().setFromUnitVectors(DOWN,d)).applyQuaternion(body);
}

// The palm, from the toes up to the wrist. Standing it goes half the way with the forearm that leans over it: at the end of
// a step the wrist gives and the heel comes up. Lifted, it hangs half as far as the toes do. Under a forearm laid far over
// the two are in one line, and so they are for a paw that is hard to reach.
const WRIST={lean:.5,hang:.5,flat:[35,75],gone:[12,50],thick:.0135,haste:[560,240,900]};      // haste, degrees a second: on the stairs, at rest, over a sill
function wristOf({paw,tip,up,stem,lp,shoulder,elbow,most,ground,tuck=0,ahead,held}){
  const hang=up.clone().applyQuaternion(new Quaternion().slerp(tip,WRIST.hang)),over=new Quaternion().setFromUnitVectors(stem,elbow.clone().sub(paw).normalize());
  const far=2*Math.acos(Math.min(1,Math.abs(over.w)))*180/Math.PI,lifted=smooth(...WRIST.gone,2*Math.acos(Math.min(1,Math.abs(tip.w)))*180/Math.PI),flat=smooth(...WRIST.flat,far)*(1-lifted)*(1-tuck);
  const k=(WRIST.lean+(1-WRIST.lean)*flat)*(1-.8*lifted*(1-flat)),d=hang.lerp(up.clone().applyQuaternion(over),k).normalize(),to=shoulder.clone().sub(paw).normalize();
  if(tuck)d.lerp(ahead,tuck).normalize();                   // a leg folded right up: the paw hangs back from a wrist that goes first
  if(held)d.copy(held(d));
  const at=q=>paw.clone().addScaledVector(q,lp),off=q=>at(q).distanceTo(shoulder);
  if(off(d)>most){const own=d.clone();let a=0,b=1;for(let i=0;i<12;i++){const m=(a+b)/2;if(off(d.copy(own).lerp(to,m).normalize())>most)a=m;else b=m;}d.copy(own).lerp(to,b).normalize();}
  const low=(ground+WRIST.thick-paw.y)/lp;                  // on the floor it lies on its own flesh
  if(d.y<low&&low<1){const h=Math.sqrt((1-low*low)/Math.max(1e-9,d.x*d.x+d.z*d.z));d.set(d.x*h,low,d.z*h);}
  return at(d);
}

// How far a shoulder slides after a paw that is hard to reach.
const GIVE=.007,FOLD={near:.060,give:.016,tuck:[.110,.070],curl:.75,reach:.018};      // the last four: on the stairs
const CALM=.55;                                              // metres a second, on board, over the stairs
const PAWS=['paw3_L','paw3_R','feet_L','feet_R'];
// Which way the driver's own joint k stands off the line from a to c, and how clearly.
function off(s,a,k,c){const u=s[c].p.clone().sub(s[a].p).normalize(),v=s[k].p.clone().sub(s[a].p);v.addScaledVector(u,-v.dot(u));return {way:v.clone().normalize(),sure:smooth(.010,.035,v.length())};}
// As she rolls over a leg folds right up, and only the body and the driver's joint can tell which way it bends.
const fold=(pole,own,{way,sure},k)=>pole.normalize().lerp(own.normalize().lerp(way,.7*sure),k);
// How far a round trunk or head reaches down from its middle, whichever way it is turned.
const HULL=[['pelvis',V(0,-.034,.010),V(.056,.056,.055)],['Bone.001',V(0,-.030,.010),V(.054,.064,.060)],['Bone.002',V(0,-.036,.012),V(.054,.064,.050)]];
function lowOf(at,turn,middle,r){const d=DOWN.clone().applyQuaternion(turn.clone().invert());return middle.clone().applyQuaternion(turn).add(at).y-Math.hypot(d.x*r.x,d.y*r.y,d.z*r.z);}

export function createGingerMotion(cat,driver,size){
  const {bones,rest,tailTip}=cat.rig,at=n=>rest[n],long=(a,b)=>at(a).distanceTo(at(b)),way=(a,b)=>at(b).clone().sub(at(a)).normalize();
  const none=new Quaternion(),still=V(0,0,0),mid=at('pelvis').x;
  // left: what is left of the driver's own moves while she rests; free: how far she is back on her feet.
  // palm, elbow: which way they pointed last: at rest and on the stairs they turn no faster than a cat's do.
  // blade: how far her shoulders keep the height of the driver's, the blades sliding on the chest, whichever way that leans.
  // aside: how far from where the leader has it each paw stands, since she walks on one line; kept in the ship's directions, so that a paw
  // on the floor stays where it is whichever way she turns. It changes only while the paw is in the air. hollow: how far her back hangs.
  // on: how far each paw goes by the stairs' own gait. It changes hands only while it is in the air, over the first part of the step; stood: as it left the floor.
  const fresh=()=>({low:0,rise:[0,0],afraid:0,flinch:0,recoil:0,cower:0,duck:0,scare:null,ears:0,wide:0,seat:0,lie:0,left:{},free:1,swing:[],tall:0,lean:[],led:[],on:{},stood:{},aside:{},haste:0,hollow:0,bow:0,blade:0,palm:{},elbow:{}});
  const steps=createStairs(rest,size),sills=createSill();
  let stood=null,seatedDriver=null,state=fresh(),last=null,sunk=0,dipped=.06;
  const pitch=deg=>new Quaternion().setFromAxisAngle(LEFT,-deg*Math.PI/180);
  const put=(name,p,q)=>{bones[name].position.copy(p);bones[name].quaternion.copy(q);};
  // What driver bone n has done since she stood.
  const turned=(s,b,n=LED[b]??b)=>s[n].q.clone().multiply(stood[n].q.clone().invert()),moved=(s,n)=>s[n].p.clone().sub(stood[n].p).divideScalar(size);
  // How driver joint n has slid along the part of the trunk that carries it.
  const slid=(s,n,by)=>s[n].p.clone().sub(s[by].p).sub(stood[n].p.clone().sub(stood[by].p).applyQuaternion(turned(s,by))).divideScalar(size);
  // Where a paw stands: as far from the driver's as it stood at first, turned the way the paw itself is.
  function stand(s,n,turning){
    if(!turning)return at(n).clone().add(moved(s,n));
    const l=LEFT.clone().applyQuaternion(turned(s,n)),face=new Quaternion().setFromAxisAngle(UP,Math.atan2(-l.z,l.x));
    return at(n).clone().sub(stood[n].p.clone().divideScalar(size)).applyQuaternion(face).add(s[n].p.clone().divideScalar(size));
  }
  // The driver's leg, joint to paw, on her own length of leg.
  const loose=(s,names)=>{const len=p=>names.slice(1).reduce((sum,n,i)=>sum+p(names[i]).distanceTo(p(n)),0);return s[names.at(-1)].p.clone().sub(s[names[0]].p).multiplyScalar(len(at)/len(n=>stood[n].p));};

  // `sample` stands in for the driver when a pose is only being looked up.
  // stairs, while she is on them: {plan,later,up}, what sampleCatPath says of this moment and of 2 cm farther on, and whether she goes up.
  // fright: how frightened she stands there; alarm: how frightened she is, whatever she is doing.
  // stride: how far she is in her own long walk (lucy-ginger-stride.js).
  // low: how low the opening before her makes her go. sill: {way,stride} while she steps over one (lucy-ginger-sill.js).
  function update(dt=1/60,{turn:turning=null,stairs=null,fright=0,alarm=fright,low=0,sill=null,stride=0,tailUp=false,walls=null,run=false,hop=null}={},sample=null){
    const s=sample??driver();
    if(!stood)stood=s;                                        // the first call must find her standing
    // She sits and lies down as the driver does, but never faster than a cat can.
    const near=(now,want,seconds)=>now+Math.max(-dt/seconds,Math.min(dt/seconds,want-now)),before=state.seat+state.lie;
    if(!sample){state.seat=near(state.seat,s.sit,SEAT.seconds);state.lie=near(state.lie,s.lie,LIE.seconds*(1-.45*state.ears));}
    const rests=[[SEAT,state.seat],[LIE,state.lie]].filter(r=>r[1]>0),down=Math.min(1,state.seat+state.lie),up=1-down,side=s.side,walk=s.walk*up;
    const resting=s.sit>0||s.lie>0||down>0,{left}=state;
    if(!resting&&before===0)state.left={};
    const fade=Math.exp(-dt/.12);
    state.free=resting?0:Math.min(1,state.free+dt/.35);
    // While the driver rests, only what was left of the walk goes on, and dies away.
    const own=(key,now,none)=>{
      if(resting){const v=left[key]??none.clone();if(v.isQuaternion)v.slerp(none,1-fade);else v.multiplyScalar(fade);return (left[key]=v).clone();}
      // Up again: what the driver does by now comes in over a moment, not all at once.
      if(state.free<1){const k=smooth(0,1,state.free);now=now.isQuaternion?none.clone().slerp(now,k):now.clone().multiplyScalar(k);}
      state.left[key]=now.clone();return now;
    };

    // Her own walk: every paw goes farther than the leader's, about a middle that is moved forward.
    const longer=stride*walk*(stairs?1-stairs.plan.weight:1),reaching=(n,p)=>{if(longer)p.z+=(p.z-at(n).z)*(STRIDE.long-1)*stride+(n[0]==='p'?STRIDE.fore:STRIDE.hind)*longer;return p;};
    const pawAt=n=>reaching(n,stand(s,n,turning));
    // On the move left and right come down almost on one line, also on the floor before the stairs and after them.
    // lined: how far she is in this walk. Handed back: how far aside of the leader's way paw n goes, p being that; raised: how high it is besides.
    if(!sample&&dt>0&&last){const v=last.at.distanceTo(s.at)/dt;state.haste+=((dt>1||v*dt>.25?0:smooth(...STRIDE.haste,v))-state.haste)*(1-Math.exp(-dt/.15));}
    const striding=!turning&&!sill&&!run&&!hop,lined=sample||!striding?0:walk*(stairs?1-stairs.plan.weight:1)*(1-state.haste),lines=lined>.5&&!resting,settled=dt>1;
    const asideOf=(n,p,raised=0)=>{
      const own=state.aside[n]??=new Vector3(),out=n.endsWith('L')?1:-1,pair=n[0]==='p'?'fore':'hind',up=Math.max(0,Math.min(1,(p.y-at(n).y)/.022)),air=Math.max(up,raised);
      const go=(x,k)=>own.lerp(V(x,0,0).applyAxisAngle(UP,s.yaw),k);
      if(!sample){
        if(down>=1)own.set(0,0,0);
        // It lands on the line; turning, running, jumping, stretching and climbing she takes it back under her as she lifts it.
        else if(settled||air>.06&&(lines||raised||!striding||stairs))go(lines?mid+out*STRIDE.line[pair]-p.x:0,settled?1:1-Math.exp(-dt*(air-.06)/(lines?.042:.08)));
        // Coming to a stand her paws slip a little as the walk dies away: far enough apart by then, they stay as they are.
        else if(striding&&!stairs&&s.walk<.5&&s.walk>.02&&own.lengthSq()>1e-8&&(at(n).x-mid)*out+own.clone().applyAxisAngle(UP,-s.yaw).x*out<STRIDE.rest)go(mid+out*STRIDE.rest-at(n).x,1-Math.exp(-dt/.08));
      }
      const by=own.clone().applyAxisAngle(UP,-s.yaw);
      // Round a sharp bend it must not come to lie far before her or behind.
      if(striding&&Math.abs(by.z)>.008){by.z=Math.sign(by.z)*.008;own.copy(by).applyAxisAngle(UP,s.yaw);}
      by.x+=out*STRIDE.pass[pair]*smooth(0,.6,up)*lined;return by;
    };
    // Fear: the flinch, then down. Turning away she keeps low, but her weight comes back over all four paws.
    if(!sample){
      const ease=(now,want,t)=>now+(want-now)*(1-Math.exp(-dt/t));
      if(fright>.02&&state.afraid<=.02)state.scare=0;else if(state.scare!==null)state.scare+=dt;
      state.afraid=fright;if(fright<=.02)state.scare=null;
      state.cower=ease(state.cower,turning||stairs?0:fright*up*(1-s.walk)*smooth(...FEAR.sink,state.scare??9),.07);
      state.ears=ease(state.ears,alarm,alarm>state.ears?.05:.5);state.wide=ease(state.wide,alarm,alarm>state.wide?.12:1.2);
    }
    if(!sample){const jolt=([a,b,c])=>state.scare===null?0:fright*up*smooth(0,a,state.scare)*(1-smooth(b,c,state.scare));state.flinch=jolt(FEAR.flinch.over);state.recoil=jolt(FEAR.recoil.over);}
    const {cower,flinch}=state;
    // How far she is into a stretch: her hind end up in the air and both fore paws out in front of her.
    const tipping=n=>-Math.asin(Math.max(-1,Math.min(1,V(0,0,1).applyQuaternion(turned(s,n)).y)))*180/Math.PI,ahead=n=>moved(s,n).z/.034;
    const leans=Math.min(tipping('pelvis'),tipping('Bone.001')),standing=(turning||stairs?0:1)*up*(1-side);
    const span=smooth(3,22,leans)*Math.max(0,Math.min(1,ahead('paw3_L'),ahead('paw3_R')))*standing,paces=smooth(2,10,leans)*standing,lower=-moved(s,'Bone.002').y,bows=span*smooth(...REACH.neckAt,lower),sinks=span*smooth(...REACH.skullAt,lower);
    // Trunk: hips first, then along the back.
    const place={},turn={},climb=stairs?.plan.weight??0,ground={};
    // On the stairs her joints may turn faster the faster she goes: fleeing she takes them at five times her calm pace.
    const pace=climb&&last&&dt>0?Math.max(1,Math.min(8,s.at.distanceTo(last.at)/dt/CALM)):1,flight=climb>0||stairs&&state.climbed&&PAWS.some(n=>state.on[n]>0)?steps.sample(stairs,s.at,s.yaw,dt*pace):null;      // to the last paw that steps off them
    if(flight){
      if(!last||last.at.distanceTo(s.at)>.25||!state.climbed){steps.forget();state.stood={};for(const n of PAWS)state.on[n]=climb;}      // set down somewhere else
      for(const f of stairs.plan.feet){
        const n=(f.leg.rear?'feet_':'paw3_')+(f.leg.side>0?'L':'R');ground[n]=((f.base??f.y)-s.at.y)/size;
        if(f.planted)state.stood[n]=state.on[n];else{const from=state.stood[n]??state.on[n];state.on[n]=from+(climb-from)*smooth(0,.6,f.swing);}
      }
    }
    state.climbed=!!flight;
    for(const n of TRUNK){turn[n]=own('q'+n,turned(s,n),none);for(const [r,w] of rests)turn[n].slerp(pitch(r.pitch[LED[n]??n]),w);}
    const hip=at('pelvis').clone().add(own('pelvis',moved(s,'pelvis'),still));if(!sample)state.low+=(low-state.low)*(1-Math.exp(-dt/.12));
    const sink=WALK.sink*walk*(1-climb)+DOOR.sink*state.low;hip.y-=sink-STRIDE.rise[0]*longer;if(state.low>.01)turn.neck.premultiply(pitch(-DOOR.neck*state.low));
    for(const [r,w] of rests)hip.lerp(V(mid,...r.pelvis),w);
    if(cower){for(const n of TRUNK)turn[n].slerp(pitch(FEAR.pitch[n]),cower);hip.lerp(V(hip.x,at('pelvis').y+FEAR.hip[0],at('pelvis').z+FEAR.hip[1]),cower);}
    const hid=sample?0:state.lie*state.ears;if(hid)turn.neck.slerp(pitch(FEAR.hide.neck),hid);
    const carried=(n,by)=>at(n).clone().sub(at(by)).applyQuaternion(turn[by]).add(place[by]);
    let sway=null;
    const spine=()=>{
      // To lower or lift her head she bends the neck; the breast hardly tips with it, or it would hang out in front and hollow the belly behind.
      const back=turn['Bone.001'],over=back.clone().invert().multiply(turn.neck),nod=Math.abs(Math.asin(Math.max(-1,Math.min(1,V(0,0,1).applyQuaternion(over).y)))*180/Math.PI);
      turn['Bone.002']=back.clone().slerp(turn.neck,1-(1-BREAST.keep)*smooth(...BREAST.from,nod)*up*(1-side)).slerp(pitch(-REACH.breast),span);if(sway)faceTo(turn['Bone.002'],sway.breast,0,longer);
      place.pelvis=hip;place['Bone.001']=carried('Bone.001','pelvis');place['Bone.002']=carried('Bone.002','Bone.001');place.neck=carried('neck','Bone.002');place['Bone.004']=carried('Bone.004','neck');
      if(sway)for(const n of ['Bone.002','neck','Bone.004'])place[n].x+=(mid-place[n].x)*longer;
    };
    // Walking she looks where she goes: neither neck nor head turns or leans with her steps.
    turn['Bone.004']=turned(s,'Bone.004');if(walk&&!turning)for(const n of ['neck','Bone.004'])faceTo(turn[n],0,0,walk);
    if(cower)turn['Bone.004'].slerp(pitch(FEAR.skull),.7*cower);if(hid)turn['Bone.004'].slerp(pitch(FEAR.hide.skull),.7*hid);
    if(span){for(const [i,n] of ['pelvis','Bone.001'].entries())turn[n].premultiply(pitch(-REACH.arch[i]*bows));turn['Bone.001'].premultiply(pitch(-REACH.chest*bows*(1-.75*smooth(REACH.rest[0],REACH.rest[1],lower))));hip.z+=REACH.shift*bows;turn.neck.slerp(pitch(-REACH.neck),bows);turn['Bone.004'].slerp(pitch(-REACH.skull),sinks);}
    spine();
    if(flight){                                               // hips and shoulders ride over the line of the stairs, her back between them
      const mean=(a,b)=>at(a).clone().add(at(b)).multiplyScalar(.5),low=mean('leg1_L','leg1_R'),high=mean('paw1_L','paw1_R'),reach=high.clone().sub(low);
      const tilt=Math.asin(Math.max(-.9,Math.min(.9,(flight.shoulder.y-flight.hip.y)/reach.length())))-Math.atan2(reach.y,reach.z);
      const level=new Quaternion().setFromAxisAngle(LEFT,-s.pitch),lean=pitch(tilt*180/Math.PI);
      for(const n of TRUNK)turn[n].slerp(lean.clone().multiply(level).multiply(turn[n]),climb);
      const to=V(0,flight.hip.y,flight.hip.z).sub(low.sub(at('pelvis')).applyQuaternion(turn.pelvis));
      hip.y=hip.y+(to.y-hip.y)*climb;hip.z=hip.z+(to.z-hip.z)*climb;spine();
    }
    if(longer){                                                 // hips and breast go with their paws, against each other
      const ahead={},lift={};for(const n of PAWS){const p=pawAt(n).sub(at(n));ahead[n]=p.z;lift[n]=Math.max(0,p.y);}
      sway=swayOf({ahead,lift});hip.x+=sway.x*longer;turnBy(turn.pelvis,sway.hips*longer,sway.roll*longer);
      // The loin bends back against the hips, so that breast, neck and head stay over the line she walks on.
      const loin=hip.x-mid+Math.sin(sway.hips*longer)*long('pelvis','Bone.001');faceTo(turn['Bone.001'],-Math.asin(loin/long('Bone.001','Bone.002')),sway.roll*.4*longer,longer);spine();
    }
    const [front,rear]=state.rise;
    if(front||rear){const lean=pitch(Math.asin((front-rear)/.17)*180/Math.PI);for(const n of TRUNK)turn[n].premultiply(lean);hip.y+=rear;spine();}
    if(!sill)sills.forget();const heights={};
    // Puts a paw where it can stand, and tells how high that is.
    const stepped=(n,p)=>{if(!sill)return 0;const q=sills.step(n,s.at.z+sill.way*p.z*size,sill,dt);p.z+=q.d/size;p.y+=q.h/size-q.low*Math.max(0,p.y-at(n).y);return heights[n]=q.h/size;};
    if(side){                                                 // rolling over, she comes down on her own round flank
      const need=cat.floor-sunk-Math.min(...HULL.map(([n,c,r])=>lowOf(place[n],turn[n],c,r)));
      hip.y+=need>0?need:need*smooth(.55,1,side);spine();
    }
    // Turning on the spot her paws stand far out: the trunk leans over to where they can be reached.
    if(turning)for(let i=0;i<4;i++){
      const lean=new Vector3();
      for(const [name] of SIDES)for(const [by,...n] of [['Bone.002','paw1_','paw2_','palm_','paw3_'],['pelvis','leg1_','leg2_','leg3_','feet_']]){
        const chain=n.map(b=>b+name),a=chain[0],to=stand(s,chain.at(-1),turning).sub(carried(a,by).add(slid(s,a,by))),far=to.length(),most=chain.slice(1).reduce((sum,b,k)=>sum+long(chain[k],b),0)*.975;
        if(far>most)lean.addScaledVector(to,(far-most)/far);
      }
      if(!lean.lengthSq())break;hip.addScaledVector(lean,.6);spine();
    }
    // The neck bows; the fore legs hang where they hung, on a chest that has not turned with it.
    const breast={p:place['Bone.002'],q:turn['Bone.002'].clone()};
    if(!sample){const k=1-Math.exp(-dt/.28);state.bow+=(walk*(stairs&&!stairs.up?1-climb:1)-state.bow)*k;}
    if(state.bow>.001){for(const n of ['Bone.001','neck'])turn[n].premultiply(pitch(-BOW[n]*state.bow));spine();place['Bone.004'].add(V(0,-BOW.sink,BOW.forward).multiplyScalar(state.bow));}
    // Afraid she carries it as low, standing, turning away or lying in hiding.
    if(!sample)state.duck+=(Math.max(cower,turning||s.walk>.3?state.ears:0,FEAR.hide.duck*hid)-state.duck)*(1-Math.exp(-dt/.08));
    const duck=(1-state.bow)*state.duck;
    if(duck)place['Bone.004'].add(V(0,-BOW.sink,BOW.forward).multiplyScalar(duck));
    if(cower||flinch)place['Bone.004'].add(V(0,FEAR.flinch.up*flinch,-FEAR.draw*cower));
    if(span)place['Bone.004'].add(V(0,(REACH.rest[2]*smooth(REACH.rest[0],REACH.rest[1],lower)-REACH.sink)*sinks,REACH.forward*sinks));
    const ride=up*(1-climb)*(1-side)*(1-s.eat)*(turning?0:1)*(1-cower);state.blade=sample?ride:state.blade+(ride-state.blade)*(1-Math.exp(-dt/.09));
    const hung=n=>at(n).clone().sub(at('Bone.002')).applyQuaternion(breast.q).add(breast.p);
    const mouth=()=>cat.nose.clone().sub(at('Bone.004')).applyQuaternion(turn['Bone.004']).add(place['Bone.004']);
    if(s.eat)for(let i=0;i<2;i++){                            // the bowl stands where the driver's mouth is: down to it with shoulders and neck
      const low=(mouth().y-s.nose.p.y/size)*s.eat,bow=pitch(-.45*low/(place['Bone.004'].z-hip.z)*180/Math.PI),nod=pitch(-.55*low/(place['Bone.004'].z-place.neck.z)*180/Math.PI);
      for(const n of TRUNK)turn[n].premultiply(bow);turn.neck.premultiply(nod);spine();
    }
    // Her head is shorter than the driver's: she stretches her neck as far as the food.
    if(s.eat)place['Bone.004'].z+=Math.max(0,s.nose.p.z/size-mouth().z)*s.eat;
    // With every step of a fore paw her neck gives and her head dips; to the side it does not go, and she keeps looking ahead.
    if(lined){const up=dipOf(s.beat)*lined;turn.neck.premultiply(pitch(Math.asin(.65*up/long('neck','Bone.004'))*180/Math.PI));place.neck.y+=.35*up;place['Bone.004'].y+=up;}
    for(const n of [...TRUNK,'Bone.002','Bone.004'])put(n,place[n],turn[n]);
    // Her back hangs between the hips and the blades: the hips tip into it, the loin sinks and leads up again to the breast, which stays.
    if(!sample)state.hollow+=(lined-state.hollow)*(1-Math.exp(-dt/STRIDE.hollow.seconds));
    if(state.hollow>.001){
      const {deep,tip}=STRIDE.hollow,k=state.hollow,rise=Math.asin(deep*k/long('Bone.001','Bone.002'))*180/Math.PI;
      put('pelvis',place.pelvis,pitch(-tip*k).multiply(turn.pelvis));put('Bone.001',place['Bone.001'].clone().add(V(0,-deep*k,0)),pitch(rise).multiply(turn['Bone.001']));
    }
    const chest=s.eat?turn['Bone.002']:breast.q,loin=turn.pelvis,nose=mouth();

    let over=0;const folded=smooth(0,.3,side),rolled=smooth(0,.35,side);
    for(const [name,x] of SIDES){
      const beside=([a,b,c])=>V(mid+a*x,b,c),mirror=v=>V(v.x*x,v.y,v.z);
      // Fore leg.
      {
        const [a,b,j,c]=['paw1_','paw2_','palm_','paw3_'].map(n=>n+name),la=long(a,b),lc=long(b,j),lp=long(j,c),leg=la+lc+lp;
        const from=s.eat?carried(a,'Bone.002'):hung(a),level=at(a).clone().add(moved(s,a)).sub(from);level.y+=front-sink+STRIDE.rise[1]*longer;
        const slide=slid(s,a,'Bone.002').lerp(level,state.blade);
        slide.y+=FEAR.blade*cower-REACH.blade*bows;
        if(flight)slide.lerp(V(at(a).x,flight.shoulder.y,flight.shoulder.z).sub(from),climb);      // on the stairs they ride where the gait has them
        const shoulder=from.clone().add(own(a,slide,still)),paw=at(c).clone().add(own(c,pawAt(c).sub(at(c)),still));paw.z+=WALK.forward*walk;
        const all=paces?Math.max(0,Math.min(1,moved(s,c).z/REACH.far)):0,gone=smooth(...REACH.step[name],all);      // stretching: how far both have gone out, and this one
        paw.add(asideOf(c,paw,REACH.lift/.022*Math.sin(Math.PI*gone)*paces));
        if(longer){const out=paw.z-shoulder.z,up=Math.min(1,Math.max(0,paw.y-at(c).y)/.022);shoulder.z+=STRIDE.glide*out*longer;shoulder.y-=(STRIDE.vault*Math.min(1,(out/.078)**2)*(1-up)+STRIDE.bob*up)*longer;}
        let hop=0,pole=null,tuck=0;
        for(const [r,w] of rests){
          const u=smooth(...r.fore[name],w);shoulder.lerp(r.shoulder[0]===null?V(at(a).x,r.shoulder[1],r.shoulder[2]):beside(r.shoulder),w);
          paw.lerp(beside(r.paw),u);hop+=r.lift*Math.sin(Math.PI*u);
        }
        paw.y+=.6*hop;
        if(paces){                                          // stretching, one paw goes out after the other, and comes back the other way about
          paw.z+=((gone-all)*REACH.far+gone*REACH.out)*paces;paw.y+=REACH.lift*Math.sin(Math.PI*gone)*paces;
        }
        const tip=own('q'+c,turned(s,c),none),rung=stepped(c,paw);
        // Seated, a paw may come up: to play, or to be licked. Then it goes where the driver's is from the driver's mouth.
        let raised=0;
        if(s.busy&&seatedDriver){
          const by=s[c].p.clone().sub(seatedDriver[c].p).divideScalar(size),from=s[c].p.clone().sub(s.nose.p).divideScalar(size).add(V(0,0,-.006));
          raised=smooth(.004,.030,by.length())*smooth(.55,1,state.seat);
          paw.lerp(beside(SEAT.paw).add(by).lerp(from.clone().add(nose),smooth(.115,.050,from.length())),raised);tip.slerp(turned(s,c),raised);
          // Its way down leads round before the breast, not close by the shoulder, where the elbow would whip about.
          const v=paw.clone().sub(shoulder),wide=.074**2-v.x*v.x-v.y*v.y;if(wide>0)paw.z+=(Math.max(v.z,Math.sqrt(wide))-v.z)*raised;
        }
        if(side){paw.lerp(loose(s,[a,b,c]).add(shoulder),side);paw.y=Math.max(paw.y,cat.floor+.0165*rolled);}
        clear(paw,tip,SOLE.paw3_,cat.floor+rung+(ground[c]??0)-1e-4-(state.on[c]??0)*climb);
        if(flight){
          const step=flight.paws[c](shoulder,leg*.965),k=state.on[c];paw.lerp(step.p,k);tip.slerp(tipped(none,step.tip),k);
          const near=paw.distanceTo(shoulder);tuck=k*step.tuck*(1-smooth(FOLD.tuck[1],FOLD.tuck[0],near));if(tuck)tip.premultiply(new Quaternion().setFromAxisAngle(LEFT,FOLD.curl*tuck));if(near<FOLD.near)shoulder.y+=FOLD.give*Math.tanh((FOLD.near-near)/FOLD.give)*k;      // the blade slides up over a leg that is folded right under it, or its elbow would stand out above the back
        }
        // Nearly straight, the leg straightens ever more slowly: the shoulder slides after the paw, up to a centimetre.
        const d=paw.distanceTo(shoulder),most=leg*.9995,ease=most*.965;
        if(d>ease){
          const straight=ease+(most-ease)*(1-Math.exp(-(d-ease)/(most-ease))),give=Math.min(GIVE+(FOLD.reach-GIVE)*climb+REACH.give*bows,d-straight),far=d-straight-give;over=Math.max(over,far);
          const way=paw.clone().sub(shoulder).divideScalar(d);shoulder.addScaledVector(way,give);paw.addScaledVector(way,-far);
        }
        pole=bend(V(x*.12,0,-1),shoulder,paw,chest);for(const [r,w] of rests)if(r.elbow)pole.lerp(mirror(r.elbow),w);
        if(folded)pole=fold(pole,V(x*.12,-.35,-1).applyQuaternion(chest),off(s,a,b,c),folded);
        const calm=!sample&&(climb||down||side||state.free<1||sill)?WRIST.haste[climb?0:sill?2:1]*Math.PI/180*dt*pace:0,bent=calm&&state.elbow[name]?d=>follow(state.elbow[name],d,calm):null;
        let elbow=middle(shoulder,paw,la,lc+lp,pole),wrist=null;const palm=()=>{wrist=wristOf({paw,tip,up:way(c,j),stem:way(c,b),lp,shoulder,elbow,most:(la+lc)*.9995,ground:climb||side?-1:cat.floor+rung,tuck,ahead:V(0,.25,1).normalize(),held:calm&&state.palm[name]?d=>follow(state.palm[name],d,calm):null});};
        for(let i=0;i<4;i++){palm();elbow=middle(shoulder,wrist,la,lc,pole,bent);}
        if(!sample){
          state.palm[name]=wrist.clone().sub(paw).normalize();const u=wrist.clone().sub(shoulder).normalize(),e=elbow.clone().sub(shoulder);e.addScaledVector(u,-e.dot(u));if(e.lengthSq()>1e-8)state.elbow[name]=e.normalize();
        }
        const out=LEFT.clone().applyQuaternion(chest),ledge=cat.floor+(climb?-1:.015*(1-state.lie)*(1-side));
        if(elbow.y<ledge&&!side){                           // it comes to lie on the floor, not in it: turned outwards just as far as it takes
          let from=0,to=1;const aside=k=>middle(shoulder,wrist,la,lc,pole.clone().normalize().lerp(V(x*.8,.7,0),k));
          for(let i=0;i<10;i++){const k=(from+to)/2;if(aside(k).y<ledge)from=k;else to=k;}elbow=aside(to);
        }
        put(a,shoulder,lay(way(a,b),elbow.clone().sub(shoulder).normalize(),out));
        put(b,elbow,lay(way(b,j),wrist.clone().sub(elbow).normalize(),out));
        put(j,wrist,lay(way(j,c),paw.clone().sub(wrist).normalize(),out));
        put(c,paw,tip);
      }
      // Hind leg: the cannon turns as the driver's does, the rest follows.
      {
        const [a,b,c,d]=['leg1_','leg2_','leg3_','feet_'].map(n=>n+name),out=LEFT.clone().applyQuaternion(loin),l=long(c,d),reach=(long(a,b)+long(b,c))*.985;
        const hipJoint=carried(a,'pelvis').add(own(a,slid(s,a,'pelvis'),still).multiplyScalar(up)),foot=at(d).clone().add(own(d,pawAt(d).sub(at(d)),still)),aside=asideOf(d,foot),tip=own('q'+d,turned(s,d),none),rung=stepped(d,foot);
        const was=stood[d].p.clone().sub(stood[c].p).normalize(),is=s[d].p.clone().sub(s[c].p).normalize();
        const shin=way(c,d).applyQuaternion(own('t'+c,lay(was,is,out),none));
        if(longer){const c=STRIDE.cannon,a=Math.max(c.most[0],Math.min(c.most[1],c.under+c.ahead*(foot.z-hipJoint.z)))*Math.PI/180;shin.lerp(V(0,-Math.cos(a),Math.sin(a)),longer).normalize();}
        foot.add(aside);if(aside.x)shin.x-=aside.x/Math.max(.06,hipJoint.y-foot.y)*shin.y;shin.normalize();      // the whole leg leans in to the line, not only its thigh
        for(const [r,w] of rests){
          const u=smooth(...r.steps[name],w);foot.lerp(beside(r.foot),u);foot.y+=r.lift*Math.sin(Math.PI*u);
          tip.slerp(new Quaternion().setFromAxisAngle(UP,x*.14),u);shin.lerp(beside(r.foot).sub(beside(r.hock)).normalize(),u).normalize();
        }
        if(side){foot.lerp(loose(s,[a,b,c,d]).add(hipJoint),side);foot.y=Math.max(foot.y,cat.floor+.0150*rolled);}
        clear(foot,tip,SOLE.feet_,cat.floor+rung+(ground[d]??0)-1e-4-(state.on[d]??0)*climb);
        // How far back the cannon leans, farther if the hock would come to the hip: the knee would shoot up beside her back.
        const lie=a=>V(0,-Math.cos(a),Math.sin(a)),open=back=>{
          const off=a=>foot.clone().addScaledVector(lie(a),-l).distanceTo(hipJoint);
          if(off(back)<.054){let from=back,to=1.9;for(let i=0;i<12;i++){const m=(from+to)/2;if(off(m)<.054)from=m;else to=m;}back=to;}
          return back;
        };
        if(sill){const a=Math.atan2(shin.z,-shin.y),b=open(a);if(b!==a)shin.copy(lie(b));}
        if(flight){
          const step=flight.paws[d](hipJoint,(long(a,b)+long(b,c)+l)*.95),k=state.on[d];foot.lerp(step.p,k);tip.slerp(tipped(none,step.tip),k);
          // The cannon stands up under a straight leg and lies back under a folded one.
          const full=foot.distanceTo(hipJoint)/(long(a,b)+long(b,c)+l);
          shin.lerp(lie(open((16+52*(1-smooth(.50,.92,full)))*Math.PI/180-.35*step.tip*(1-step.air))),k).normalize();
        }
        const hock=foot.clone().addScaledVector(shin,-l);
        if(hock.distanceTo(hipJoint)>reach){                  // too far: the hock gives way towards the hip, just as far as it takes
          const own=shin.clone(),to=foot.clone().sub(hipJoint).normalize();let from=0,k=1;
          for(let i=0;i<14;i++){const m=(from+k)/2;shin.copy(own).lerp(to,m).normalize();if(hock.copy(foot).addScaledVector(shin,-l).distanceTo(hipJoint)>reach)from=m;else k=m;}
          shin.copy(own).lerp(to,k).normalize();hock.copy(foot).addScaledVector(shin,-l);
        }
        const far=hock.distanceTo(hipJoint);if(far>reach){over=Math.max(over,far-reach);const by=hipJoint.clone().sub(hock).multiplyScalar(1-reach/far);hock.add(by);foot.add(by);}
        let pole=bend(V(x*.10,0,1),hipJoint,hock,loin);for(const [r,w] of rests)pole.lerp(mirror(r.knee),w);
        if(folded)pole=fold(pole,V(x*.10,.25,1).applyQuaternion(loin),off(s,a,b,c),folded);
        const knee=middle(hipJoint,hock,long(a,b),long(b,c),pole);
        put(a,hipJoint,lay(way(a,b),knee.clone().sub(hipJoint).normalize(),out));
        put(b,knee,lay(way(b,c),hock.clone().sub(knee).normalize(),out));
        put(c,hock,lay(way(c,d),shin,out));
        put(d,foot,tip);
      }
    }
    if(!sample)state.rise=[['paw3_L','paw3_R'],['feet_L','feet_R']].map((pair,i)=>{const now=state.rise[i]+(DOOR.rise*pair.reduce((sum,n)=>sum+(heights[n]??0)/2,0)-state.rise[i])*(1-Math.exp(-dt/.12));return Math.abs(now)<1e-5?0:now;});
    // Tail: the way the driver's points, joint by joint, never through the floor.
    // It is heavy: where the driver's whips over between two clips, hers follows, the tip last.
    // (walls: what she has close by, planes in the ship: {way,at}, the way out of each, not of length 1, and how far along that it
    // lies, at the height of the floor under her. Her tail goes along them: up them, and where it would go straight in, to one side, the
    // same as long as it is there; round: to the side her legs lie on when she sleeps, round herself)
    const TAIL=.031,planes=sample||!walls?[]:walls.map(({way:[x,y,z],at,round})=>{
      const k=Math.hypot(x,y,z),turn=(a,b,c)=>V(a*Math.cos(s.yaw)-c*Math.sin(s.yaw),b,a*Math.sin(s.yaw)+c*Math.cos(s.yaw));       // (from the ship to her)
      return{n:turn(x/k,y/k,z/k),along:turn(z/k,0,x/k*Math.sign(x||1)),at:(at+TAIL-x*s.at.x-z*s.at.z)/k/size,round,met:false};});
    const skirt=(w,i,d,p,l)=>{
      const c=Math.min(.55,(w.at-w.n.dot(p))/l);if(w.n.dot(d)>=c)return;
      w.met=true;state.lean[i]||=(w.round?w.along.x:w.along.dot(d))<0?-1:1;
      const flat=d.clone().addScaledVector(w.n,-w.n.dot(d));flat.addScaledVector(w.along,state.lean[i]*Math.max(0,.45-flat.length()));
      d.copy(flat.normalize().multiplyScalar(Math.sqrt(1-c*c)).addScaledVector(w.n,c));
    };
    // (tailUp: she holds it up, down from the sofa and off from before it, or it would trail through the seat)
    if(!sample)state.tall+=((tailUp?1:0)-state.tall)*(1-Math.exp(-dt/.22));if(state.tall<1e-4)state.tall=0;
    let p=carried('tail1','pelvis');const {swing}=state,treads=['feet_L','feet_R'].map(n=>ground[n]??0);
    // Going up, the stairs fall away behind her; going down, she has the last tread behind her.
    const downhill=V(0,0,1).applyQuaternion(loin).y<0,behind=downhill?Math.max(...treads):Math.min(...treads)-.09*climb,hipZ=Math.min(...['feet_L','feet_R'].map(n=>bones[n].position.z));
    for(let i=1;i<=5;i++){
      const n='tail'+i,end=i<5?at('tail'+(i+1)):tailTip,l=end.distanceTo(at(n)),d=V(0,1,0).applyQuaternion(s[n].q),low=.016-.0012*i+behind+(downhill?climb*(.020+.55*Math.max(0,hipZ-p.z-d.z*l)):0);
      if(state.tall)d.lerp(V(d.x*.4,1,.10),state.tall).normalize();
      if(cower){const a=FEAR.tail[i-1]*Math.PI/180;d.lerp(V(d.x*.4,-Math.sin(a),-Math.cos(a)),cower).normalize();}
      if(swing[i])d.copy(swing[i].lerp(d,1-Math.exp(-dt/(.10+.025*i))).normalize());
      swing[i]=d.clone();
      for(let pass=0;pass<(planes.length?3:1);pass++){
        planes.forEach((w,i)=>skirt(w,i,d,p,l));
        if(p.y+d.y*l<low){const y=Math.max(-1,Math.min(1,(low-p.y)/l)),k=Math.hypot(d.x,d.z)||1;d.set(d.x/k*Math.sqrt(1-y*y),y,d.z/k*Math.sqrt(1-y*y));}
      }
      put(n,p,new Quaternion().setFromUnitVectors(end.clone().sub(at(n)).normalize(),d));
      // (round something it goes no faster than she could swing it)
      if(planes.length){const was=state.led[i],most=3.5*dt,by=was?.angleTo(d);if(by>most)d.copy(was.lerp(d,most/by).normalize());state.led[i]=d.clone();}
      p=p.clone().addScaledVector(d,l);
    }
    if(!sample){if(planes.length)planes.forEach((w,i)=>{if(!w.met)state.lean[i]=0;});else{state.lean=[];state.led=[];}}
    if(!sample){cat.root.position.copy(s.at);cat.root.rotation.y=s.yaw;last=s;}
    return {duck,seat:state.seat,lie:state.lie,side,walk,span,lower,over,nose,driver:s,plan:stairs?.plan};
  }
  // Her bones in a pose she is not in, for shaping the flesh; the running pose is left as it was.
  function posing(sample,rested,look){
    const kept=state;state={...fresh(),free:1,...rested};const out=update(0,{},sample);cat.rig.skeleton.update();const seen=look(out);
    state=kept;if(last)update(0,{},last);return seen;
  }
  // The driver's own poses, looked up once: seated, asleep on her side, in the middle of a step, half way down into a stretch, and just frightened.
  function learn({sit,sleep,walk=stood,dip=stood,deep=null,flinch=stood}){
    seatedDriver=sit;
    const parts=cat.skins.map((_,i)=>i),shaped=({line,nape,...o})=>()=>{const l=line&&breastLine(cat,line),up=nape&&napeLine(cat,parts.map(i=>shapeRest(cat,i,{...o,line:l,look:true})),nape);return parts.map(i=>shapeRest(cat,i,{...o,line:l,nape:up}));};
    const shapes={Seated:posing({...sit,sit:1},{seat:1},shaped(SEAT.shape)),Lying:posing({...stood,lie:1},{lie:1},shaped(LIE.shape))};
    shapes.Bowed=posing(walk,{bow:1},shaped(LOW));
    shapes.Cowering=posing(stood,{cower:1,duck:1},shaped(FEAR.shape));shapes.Recoiling=posing(flinch,{flinch:1,cower:FEAR.recoil.cower,duck:FEAR.recoil.cower},shaped({line:FEAR.recoil.line}));
    shapes.Dipped=posing(dip,{},out=>{dipped=out.lower;return shaped(DIP)();});
    if(deep)shapes.Stretched=posing(deep,{},shaped(DEEP));
    sunk=PRESSED;shapes.Sleeping=posing(sleep,{},shaped({press:.012}));
    shapes.Blink=parts.map(i=>i===cat.face?shutEyes(cat,i):null);
    const ears=layEars(cat,cat.face);shapes.Ears=Object.assign(parts.map(i=>i===cat.face?ears.skin:null),{tufts:ears.tufts});
    cat.addShapes(shapes);
    // All of it, in plain numbers, for a cat that need not learn it again.
    const plain=s=>Object.fromEntries(Object.entries(s).filter(([,b])=>b.q).map(([n,{p,q}])=>[n,[...p.toArray(),...q.toArray()]]));
    return {shapes,stood:plain(stood),sat:plain(sit),dipped};
  }
  let rolled=null;
  function recall(known){
    const own=s=>Object.fromEntries(Object.entries(s).map(([n,v])=>[n,{p:new Vector3().fromArray(v),q:new Quaternion().fromArray(v,3)}]));
    stood=own(known.stood);seatedDriver=own(known.sat);({dipped}=known);sunk=PRESSED;
    rolled=curl(cat);
    cat.addShapes({Curled:rolled.shapes,...known.shapes});
  }
  return {learn,recall,posing,update(dt,options){
    const out=update(dt,options),{seat,lie,side,driver:s}=out;
    cat.setShape('Seated',smooth(SEAT.late,1,seat));cat.setShape('Lying',smooth(LIE.late,1,lie));cat.setShape('Sleeping',smooth(.6,1,side));
    cat.setShape('Cowering',state.cower*(1-state.recoil));cat.setShape('Recoiling',state.recoil);cat.setShape('Bowed',Math.min(1,state.bow+out.duck*(1-lie)*(1-state.cower))*(1-state.recoil));cat.setShape('Ears',state.ears);cat.pupil.value=FEAR.pupil[0]+(FEAR.pupil[1]-FEAR.pupil[0])*state.wide;cat.setShape('Dipped',out.span*smooth(DIP.from,dipped,out.lower)*(1-smooth(dipped,dipped+DIP.over,out.lower)));cat.setShape('Stretched',out.span*smooth(dipped,dipped+DIP.over,out.lower));cat.setLids(s.blink);
    cat.breath.value=.0022*side*(.5-.5*Math.cos((options?.actionTime??0)*Math.PI*2/3.8));
    // (curl: she sleeps rolled up instead of on her side: from standing straight into it and out of it again)
    const round=rolled&&options?.curl?smooth(0,.92,side):0;cat.setShape('Curled',round);
    if(round>0){
      for(const [n,{p,q}]of Object.entries(rolled.bones)){const b=cat.rig.bones[n];b.position.lerp(p,round);b.quaternion.slerp(q,round);}
      cat.setShape('Sleeping',smooth(.6,1,side)*(1-round));cat.root.position.lerp(options.place,round);
    }
    // (descent: she gets down from the berth or the sofa, lucy-descent.js; so many seconds since the first step, her root over the deck and
    // along her way, which way that is, and where it points)
    if(options?.descent){cat.root.position.copy(options.place);cat.root.rotation.y=options.descent.yaw??0;out.descent=descend(cat,options.descent.age,options.descent,size,{lay,middle,wristOf,clear,SOLE},options.descent.way);}
    return out;
  },get seat(){return state.seat;}};
}
