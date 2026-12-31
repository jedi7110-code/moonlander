// Lucy gets down from the berth, and from the sofa, the way a cat does when nothing hurries her: no leap. She steps off Milo's legs to the edge,
// looks down, lets her fore paws down over it and leans out after them until her weight has gone over, and drops the rest.
// The fore paws take her weight, one a moment before the other; the elbows give; about a tenth of a second later the hind paws
// are set down softly behind them. (After Wu et al. 2019, cats jumping down from 1 m: fore paws first, hind paws 60 ms after
// them and the later the lower it is, a fore limb gives for 47 ms, the fore paws take about seven times the force of the hind.)
//
// Metres over the deck and across the cabin, seconds from the first step. Trunk, head and paws are drawn; the legs are worked
// out from them, on her own bones.
import {Quaternion,Vector3} from 'three';
import {CAT_SOFA,LOUNGE_SEAT} from './layout.js';

const V=(x=0,y=0,z=0)=>new Vector3(x,y,z),LEFT=V(1,0,0),{min,max,PI}=Math,DEG=PI/180;
const smooth=t=>{const u=max(0,min(1,t));return u*u*(3-2*u);};
export const DESCENT=Object.freeze({
  seconds:2.5,over:2.0,                                       // all of it; from when on she is clear of the bed
  from:{y:.842,z:-2.11},to:{y:0,z:-1.146},                    // where she stands before and after (her own middle)
  // hip and shoulder joint: [when, height, depth]; from one to the other her back, `arch`: how far it is rounded (degrees)
  hip:[[0,1.088,-2.336],[.20,1.092,-2.275],[.42,1.085,-2.150],[.62,1.070,-2.045],[.85,1.045,-1.965],[1.00,1.028,-1.915],[1.12,.955,-1.875],[1.24,.848,-1.835],[1.34,.808,-1.800],[1.46,.800,-1.755],[1.62,.800,-1.680],[1.76,.765,-1.590],[1.86,.655,-1.510],[1.95,.470,-1.450],[2.03,.262,-1.408],[2.12,.190,-1.388],[2.28,.222,-1.376],[2.5,.246,-1.372]],
  shoulder:[[0,1.091,-2.011],[.20,1.075,-1.955],[.40,.995,-1.885],[.60,.845,-1.805],[.80,.820,-1.725],[1.05,.815,-1.625],[1.25,.795,-1.545],[1.46,.740,-1.490],[1.62,.640,-1.425],[1.76,.485,-1.340],[1.86,.335,-1.255],[1.94,.212,-1.175],[2.02,.140,-1.110],[2.10,.146,-1.080],[2.28,.222,-1.055],[2.5,.249,-1.047]],
  arch:[[0,0],[.9,2],[1.44,16],[1.7,2],[1.92,-6],[2.06,14],[2.2,12],[2.5,0]],
  // her look, degrees below the level
  head:[[0,0],[.25,18],[.9,26],[1.35,50],[1.75,46],[1.95,22],[2.1,12],[2.5,0]],
  // each paw: where it stands and when it goes on: [lifts, comes down, height there, depth there, how high it is lifted]
  paws:{
    feet_L:[[0,.22,.842,-2.200,.03],[.66,.88,.842,-1.960,.03],[1.04,1.29,.585,-1.775,.02],[1.72,2.035,0,-1.380,0]],
    paw3_L:[[.12,.60,.588,-1.790,.02],[.92,1.14,.585,-1.600,.04],[1.50,1.925,0,-1.080,0]],
    feet_R:[[.24,.48,.842,-1.985,.03],[1.00,1.235,.585,-1.805,.02],[1.75,2.06,0,-1.380,0]],
    paw3_R:[[.02,.20,.838,-1.950,.02],[.26,.72,.588,-1.620,.02],[1.44,1.950,0,-1.080,0]],
  },
  // over the edge the fore paws first reach down along the front of the bed: [share of the way in time, height, depth]
  reach:{paw3_L:[.42,.360,-1.440],paw3_R:[.46,.330,-1.425]},hang:{fore:62,hind:50},
});
// From the sofa: a few steps over the seat to its front edge, past the end of the table, and down right before it. Here the
// depth is how far she has come along that way (0 where she rests on the seat); it meets the edge aslant, her left side first.
export const SOFA_DESCENT=Object.freeze({
  seconds:2.39,over:1.93,
  from:{y:LOUNGE_SEAT.top,z:0},to:{y:0,z:.924},
  hip:[[0,.726,-.226],[.20,.728,-.170],[.50,.724,-.055],[.80,.716,.065],[1.05,.709,.175],[1.29,.706,.270],[1.41,.706,.315],[1.57,.706,.390],[1.71,.677,.480],[1.80,.586,.560],[1.885,.433,.620],[1.96,.260,.662],[2.04,.190,.682],[2.19,.222,.694],[2.39,.246,.698]],
  shoulder:[[0,.729,.099],[.20,.726,.155],[.50,.720,.275],[.80,.713,.390],[1.05,.706,.475],[1.20,.700,.525],[1.41,.657,.580],[1.57,.574,.645],[1.71,.445,.730],[1.80,.320,.815],[1.876,.212,.895],[1.95,.140,.960],[2.023,.146,.990],[2.19,.222,1.015],[2.39,.249,1.023]],
  arch:[[0,0],[.9,2],[1.39,16],[1.65,2],[1.85,-6],[1.98,14],[2.11,12],[2.39,0]],
  head:[[0,0],[.30,14],[.90,24],[1.30,50],[1.70,46],[1.88,22],[2.02,12],[2.39,0]],
  paws:{
    paw3_R:[[.02,.26,.484,.200,.03],[.64,.90,.482,.490,.03],[1.39,1.885,0,1.005,0]],
    feet_L:[[.14,.40,.484,-.020,.03],[.76,1.02,.484,.265,.03],[1.67,1.963,0,.690,0]],
    paw3_L:[[.32,.58,.484,.300,.03],[.92,1.14,.480,.420,.03],[1.45,1.862,0,.975,0]],
    feet_R:[[.40,.66,.484,.060,.03],[1.04,1.28,.484,.290,.03],[1.70,1.986,0,.700,0]],
  },
  reach:{paw3_L:[.42,.300,.620],paw3_R:[.46,.270,.705]},hang:{fore:62,hind:50},
});
const SOFA_WAY=(()=>{const x=(CAT_SOFA.floorX-CAT_SOFA.seatX)*.022,z=CAT_SOFA.approachZ-LOUNGE_SEAT.centerDepth,l=Math.hypot(x,z);return Object.freeze({x:x/l,z:z/l,yaw:Math.atan2(x,z)});})();
// Where that takes her: x as the deck counts it (state.js), depth and height, and `along` for descend().
export function sofaDescentPlace(t){
  const {y,z:along}=descentPlace(t,SOFA_DESCENT);
  return{x:CAT_SOFA.seatX+SOFA_WAY.x*along/.022,z:LOUNGE_SEAT.centerDepth+SOFA_WAY.z*along,y,along,yaw:SOFA_WAY.yaw};
}
// A smooth way through points in time.
function through(keys,t,k){
  const last=keys.length-1;if(t<=keys[0][0])return keys[0][k];if(t>=keys[last][0])return keys[last][k];
  let i=0;while(keys[i+1][0]<t)i++;
  const slope=j=>j<=0||j>=last?0:(keys[j+1][k]-keys[j-1][k])/(keys[j+1][0]-keys[j-1][0]),h=keys[i+1][0]-keys[i][0],u=(t-keys[i][0])/h,a=u*u,b=a*u;
  return keys[i][k]*(2*b-3*a+1)+keys[i+1][k]*(3*a-2*b)+(slope(i)*(b-2*a+u)+slope(i+1)*(b-a))*h;
}
// A paw at a moment: {y,z}, and how far it hangs from the wrist (degrees), 0 flat on what it stands on.
function pawAt(name,t,D=DESCENT){
  const front=name[0]==='p';let y=D.from.y,z=D.from.z+(front?.066:-.234);
  for(const [lift,down,ty,tz,high]of D.paws[name]){
    if(t<=lift)break;if(t>=down){y=ty;z=tz;continue;}
    const u=(t-lift)/(down-lift),drop=ty===0;
    if(drop&&front){                                          // down along the bed, then down to the deck with her
      const [at,ry,rz]=D.reach[name];if(u<at){const s=smooth(u/at);return{y:y+(ry-y)*s*s+.03*Math.sin(PI*min(1,u/at*1.6))*(u/at<.625?1:0),z:z+(rz-z)*smooth(u/at*1.35),hang:D.hang.fore*smooth(u/at*1.5)};}
      const w=(u-at)/(1-at);return{y:ry*(1-w*(.35+.65*w)),z:rz+(tz-rz)*w,hang:D.hang.fore*(1-smooth((w-.55)/.45))};
    }
    // (the hind paws come forward over the edge before they fall)
    if(drop){const s=max(0,(u-.36)/.64)**1.5;return{y:y*(1-s)+.05*Math.sin(PI*min(1,u/.72)),z:z+(tz-z)*smooth(u/.86),hang:D.hang.hind*Math.sin(PI*min(1,u*1.05))};}
    // (up and forward first and only then down, or it would go through what she stands on)
    const s=smooth(u),falls=ty<y-.05;return{y:y+(ty-y)*(falls?smooth((u-.30)/.70):s)+high*Math.sin(PI*u),z:z+(tz-z)*(falls?smooth(u/.78):s),hang:26*Math.sin(PI*u)};
  }
  return{y,z,hang:0};
}
// Where she is, for whoever asks for a point: her middle over the ground under it.
export function descentPlace(t,D=DESCENT){
  const z=(through(D.hip,t,2)+through(D.shoulder,t,2))/2+(D.from.z-(D.hip[0][2]+D.shoulder[0][2])/2),low=(through(D.hip,t,1)+through(D.shoulder,t,1))/2-(D.hip[0][1]+D.shoulder[0][1])/2+D.from.y;
  return{y:max(0,min(D.from.y,low)),z};
}
// Which way a joint bends, square to the line it bends across, whichever way that points: 1 the knee, -1 the elbow.
const square=(a,b,aside,way)=>{const u=b.clone().sub(a).setX(0).normalize();return V(aside,u.z*way,-u.y*way);};
// Lays the pose of the moment over the one her body has just taken. tools: what lucy-ginger-motion.js works her legs out with.
// at: her root, as descentPlace has it; size: metres on board to one of the model.
export function descend(cat,t,at,size,{lay,middle,wristOf,clear,SOLE},D=DESCENT){
  const {bones,rest}=cat.rig,mid=rest.pelvis.x,w=smooth(t/.16)*(1-smooth((t-D.seconds+.30)/.30));if(!(w>0))return;
  const own=(y,z)=>V(0,(y-at.y)/size,(z-at.z)/size),pitch=deg=>new Quaternion().setFromAxisAngle(LEFT,-deg*DEG),was={};
  for(const [n,b]of Object.entries(bones))was[n]={p:b.position.clone(),q:b.quaternion.clone()};
  const hip=own(through(D.hip,t,1),through(D.hip,t,2)),shoulder=own(through(D.shoulder,t,1),through(D.shoulder,t,2)),arch=through(D.arch,t,1);
  const level=(a,b)=>rest[a].clone().add(rest[b]).multiplyScalar(.5),low=level('leg1_L','leg1_R'),high=level('paw1_L','paw1_R'),long=(a,b)=>rest[a].distanceTo(rest[b]),way=(a,b)=>rest[b].clone().sub(rest[a]).normalize();
  const chord=Math.atan2(shoulder.y-hip.y,shoulder.z-hip.z)/DEG-Math.atan2(high.y-low.y,high.z-low.z)/DEG;
  const turn={pelvis:pitch(chord+arch),'Bone.001':pitch(chord+arch*.15),'Bone.002':pitch(chord-arch)},place={};
  const carried=(n,by)=>rest[n].clone().sub(rest[by]).applyQuaternion(turn[by]).add(place[by]);
  place.pelvis=V(mid,hip.y,hip.z).sub(low.clone().sub(rest.pelvis).setX(0).applyQuaternion(turn.pelvis));
  const spine=()=>{place['Bone.001']=carried('Bone.001','pelvis');place['Bone.002']=carried('Bone.002','Bone.001');};spine();
  // (her back is as long as it is: what the two joints ask for beyond that is shared between them)
  const off=high.clone().sub(rest['Bone.002']).setX(0).applyQuaternion(turn['Bone.002']).add(place['Bone.002']).sub(V(mid,shoulder.y,shoulder.z)).setX(0);
  place.pelvis.addScaledVector(off,-.5);spine();
  const look=-through(D.head,t,1),chest=chord-arch;turn.neck=pitch(chest+(look-chest)*.55);turn['Bone.004']=pitch(look);
  place.neck=carried('neck','Bone.002');place['Bone.004']=carried('Bone.004','neck');
  const now={};for(const n of ['pelvis','Bone.001','Bone.002','neck','Bone.004'])now[n]={p:place[n],q:turn[n]};
  let over=0;
  for(const [name,x]of [['L',1],['R',-1]]){
    for(const [names,by,front]of [[['paw1_','paw2_','palm_','paw3_'],'Bone.002',true],[['leg1_','leg2_','leg3_','feet_'],'pelvis',false]]){
      const [a,b,j,c]=names.map(n=>n+name),joint=carried(a,by),p=pawAt(c,t,D),paw=own(p.y,p.z).setX(rest[c].x);paw.y+=rest[c].y;
      const la=long(a,b),lb=long(b,j),lc=long(j,c),leg=(la+lb+lc)*.985,tip=pitch(-p.hang),out=LEFT.clone().applyQuaternion(turn[by]);
      // (a joint gives a little towards a paw that is hard to reach; in the air the paw comes along)
      const far=paw.distanceTo(joint)-leg;if(far>0){over=max(over,far);const to=paw.clone().sub(joint).normalize(),give=p.hang>0?0:min(far,.016);joint.addScaledVector(to,give);paw.addScaledVector(to,give-far);}
      const mount=(knee,ankle)=>{
        now[a]={p:joint,q:lay(way(a,b),knee.clone().sub(joint).normalize(),out)};now[b]={p:knee,q:lay(way(b,j),ankle.clone().sub(knee).normalize(),out)};
        now[j]={p:ankle,q:lay(way(j,c),paw.clone().sub(ankle).normalize(),out)};now[c]={p:paw,q:tip};
      };
      if(front){
        clear(paw,tip,SOLE.paw3_,-Infinity);const pole=square(joint,paw,x*.12,-1);let elbow=middle(joint,paw,la,lb+lc,pole),wrist;
        for(let i=0;i<4;i++){wrist=wristOf({paw,tip,up:way(c,j),stem:way(c,b),lp:lc,shoulder:joint,elbow,most:(la+lb)*.9995,ground:-9});elbow=middle(joint,wrist,la,lb,pole);}
        mount(elbow,wrist);
      }else{
        // The cannon stands up under a straight leg and lies back under a folded one.
        const full=paw.distanceTo(joint)/(la+lb+lc),at=lean=>paw.clone().add(V(0,Math.cos(lean)*lc,-Math.sin(lean)*lc)),most=(la+lb)*.985;
        const hock=at((16+50*(1-smooth((full-.50)/.42))-.5*p.hang)*DEG),d=hock.distanceTo(joint);
        if(d>most){const own=hock.clone().sub(paw).normalize(),to=joint.clone().sub(paw).normalize();let from=0,k=1;for(let i=0;i<14;i++){const m=(from+k)/2;hock.copy(paw).addScaledVector(own.clone().lerp(to,m).normalize(),lc);if(hock.distanceTo(joint)>most)from=m;else k=m;}hock.copy(paw).addScaledVector(own.lerp(to,k).normalize(),lc);}
        mount(middle(joint,hock,la,lb,square(joint,hock,x*.10,1)),hock);
      }
    }
  }
  // The tail goes with her rump, half of its way: it stays behind as she falls and comes down after her.
  const swing=pitch((chord+arch)*.45),root=carried('tail1','pelvis');for(let i=1;i<=5;i++){const n='tail'+i;now[n]={p:was[n].p.clone().sub(was.tail1.p).applyQuaternion(swing).add(root),q:swing.clone().multiply(was[n].q)};}
  for(const [n,{p,q}]of Object.entries(now)){bones[n].position.copy(was[n].p).lerp(p,w);bones[n].quaternion.copy(was[n].q).slerp(q,w);}
  return{over,chord};
}
