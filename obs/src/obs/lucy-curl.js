// Lucy rolled up asleep, flat and round as an ammonite (after photographs of curled cats, studies/bunk-recess/README.md).
//
// A cat does not roll up on her belly. She lies on her side: the back makes the outer whorl, the belly is shut away in the
// middle under the upper thigh, the head lies round on its cheek and the hind paws and the tail close the ring before the
// nose. So she is no higher than she is broad, not much more than a third of what she measures across.
//
// Every place of her body as she stands is carried over: along her back to an angle round the middle, from her back down
// to her belly to a way in from the rim, and from side to side to a height. Skull, tail, feet and lower legs keep their
// form and are laid where they belong. The upper fore leg goes over her face, the elbow by her cheek, the fore arm across both
// eyes and the paw hanging down beyond her forehead: her sleeping mask (as on two photographs the user chose, 2026-12-30). What the bones leave out of that goes into a shape of its own (as for her other rests).
import {Matrix4,Quaternion,Vector3} from 'three';

const V=(x=0,y=0,z=0)=>new Vector3(x,y,z),UP=V(0,1,0),{sin,cos,PI,min,max}=Math,DEG=PI/180;
const smooth=(a,b,t)=>{const u=max(0,min(1,(t-a)/(b-a)));return u*u*(3-2*u);},mix=(a,b,t)=>a+(b-a)*t;
// Metres of the model (SIZE times as many on board) and degrees. rim: where her back runs; rump: the place along her that
// lies at 0 degrees, round: degrees a metre of her goes round; deep: what is left of her depth from back to belly;
// tall: of her breadth from side to side; roll: how far she lies over on her side, at the hips, the breast and the head.
export const CURL={
  rim:.112,rump:-.185,round:680,deep:.80,tall:.70,back:.233,roll:[90,80],
  head:{at:181,r:.061,high:.036,turn:50,roll:76,nod:16},
  // knee, hock and foot of the upper and the lower hind leg; elbow, wrist and paw of the fore legs: [degrees, r, height]
  hind:{L:[[26,.026,.052],[-25,.076,.042],[-92,.060,.030]],R:[[20,.030,.024],[-31,.080,.018],[-104,.056,.012]]},
  // mask: metres the upper fore arm lies over the eye, how far before it the elbow is, how far wrist and paw drop behind the forehead
  mask:{above:.0135,elbow:.047,rise:.004,wrist:-.007,paw:[.001,-.022]},
  fore:{R:[[120,.022,.022],[196,.032,.012],[238,.034,.012]]},
  tail:{r:[.100,.102,.097,.089,.081,.075],high:[.034,.024,.018,.017,.018,.022]},
};
// (half round, so that her back lies the way she stands: getting up she only lifts her head out of the ring)
const round=deg=>(deg+180)*DEG,polar=(deg,r,y)=>V(r*sin(round(deg)),y,r*cos(round(deg)));
// Forward along her, up out of her back and to her left, as they lie `deg` round the ring and rolled over by `roll`.
function frame(deg,roll){
  const a=round(deg),f=roll*DEG,out=V(sin(a),0,cos(a)),ahead=V(cos(a),0,-sin(a));
  const back=out.clone().multiplyScalar(sin(f)).addScaledVector(UP,cos(f)),left=UP.clone().multiplyScalar(sin(f)).addScaledVector(out,-cos(f));
  return new Matrix4().makeBasis(left,back,ahead);
}
// Handed back: every bone's place with the middle of the ring over the origin, and the shape for her skins.
export function curl(cat,c=CURL){
  const {rest,skeleton,tailTip}=cat.rig,mid=rest.pelvis.x,after={},R=(deg,roll)=>new Quaternion().setFromRotationMatrix(frame(deg,roll));
  const angle=z=>(z-c.rump)*c.round,rollAt=z=>mix(c.roll[0],c.roll[1],smooth(-.10,.04,z));
  // Where a place of her trunk goes. Half her depth lies between her back and the line she is rolled about.
  const half=.058,laid=p=>{
    const deg=angle(p.z),f=rollAt(p.z)*DEG,x=p.x-mid,d=(c.back-half-p.y),inward=d*sin(f)+x*cos(f),high=x*sin(f)-d*cos(f);
    const r=c.rim-half*c.deep-inward*c.deep,y=c.tall*.057+high*c.tall;
    return polar(deg,max(.004,r),y);
  };
  for(const n of ['pelvis','Bone.001','Bone.002','neck','leg1_L','leg1_R','paw1_L','paw1_R'])after[n]={p:laid(rest[n]),q:R(angle(rest[n].z),rollAt(rest[n].z))};
  // The head: on its cheek, the crown out and up, the nose turned in to the paws.
  {
    const {at,r,high,turn,roll,nod}=c.head,q=new Quaternion().setFromAxisAngle(UP,turn*DEG).multiply(R(at,roll)).multiply(new Quaternion().setFromAxisAngle(V(1,0,0),nod*DEG));
    after['Bone.004']={p:polar(at,r,high),q};
  }
  // A leg from joint to joint, each as long as it is; `side`: which way its own left lies.
  const chain=(names,points,from,side,toes)=>{
    let p=from;
    names.forEach((n,i)=>{
      const next=names[i+1],long=next?rest[next].distanceTo(rest[n]):0,along=next?rest[next].clone().sub(rest[n]).normalize():null;
      if(next){
        const to=(points[i].isVector3?points[i].clone():polar(...points[i])).sub(p).normalize(),x=V(1,0,0),basis=(d,l)=>{const a=l.clone().addScaledVector(d,-d.dot(l)).normalize();return new Matrix4().makeBasis(a,d,a.clone().cross(d));};
        after[n]={p:p.clone(),q:new Quaternion().setFromRotationMatrix(basis(to,side).multiply(basis(along,x).transpose()))};p=p.clone().addScaledVector(to,long);
      }else after[n]={p:p.clone(),q:after[names[i-1]].q.clone().multiply(new Quaternion().setFromAxisAngle(V(1,0,0),toes*DEG))};      // (how far the toes go on the way the leg points)
    });
  };
  for(const s of ['L','R']){
    chain(['leg2_'+s,'leg3_'+s,'feet_'+s],c.hind[s].slice(1),polar(...c.hind[s][0]),UP,70);
    if(s==='R')chain(['paw2_R','palm_R','paw3_R'],c.fore.R.slice(1),polar(...c.fore.R[0]),UP,40);
  }
  // The mask: across the head from the throat to the forehead, right over the eye that is uppermost (the other lies under it).
  {
    const {p,q}=after['Bone.004'],eye=cat.eyes.map(e=>e.position.clone().sub(rest['Bone.004']).applyQuaternion(q).add(p)).sort((a,b)=>b.y-a.y)[0],over=V(0,1,0).applyQuaternion(q).setY(0).normalize(),{above,elbow,rise,wrist,paw}=c.mask;
    const on=eye.clone().add(V(0,above)),from=on.clone().addScaledVector(over,-elbow).add(V(0,rise)),to=on.clone().addScaledVector(over,rest.paw2_L.distanceTo(rest.palm_L)-elbow).add(V(0,wrist)),down=to.clone().addScaledVector(over,paw[0]).add(V(0,paw[1]));
    // (the inside of the leg lies down on her face, and what was her left is now the way she looks)
    chain(['paw2_L','palm_L','paw3_L'],[to,down],from,UP.clone().cross(over),78);
  }
  // The tail goes on from the rump the other way round, along the rim, till it lies before her nose.
  {
    const long=i=>(i<5?rest['tail'+(i+1)]:tailTip).distanceTo(rest['tail'+i]),along=i=>(i<5?rest['tail'+(i+1)]:tailTip).clone().sub(rest['tail'+i]).normalize();
    let deg=angle(rest.tail1.z),p=polar(deg,c.tail.r[0],c.tail.high[0]);
    for(let i=1;i<=5;i++){
      const l=long(i);let lo=0,hi=90;for(let k=0;k<30;k++){const m=(lo+hi)/2;if(polar(deg-m,c.tail.r[i],c.tail.high[i]).distanceTo(p)<l)lo=m;else hi=m;}
      const dir=polar(deg-lo,c.tail.r[i],c.tail.high[i]).sub(p).normalize();
      after['tail'+i]={p:p.clone(),q:new Quaternion().setFromUnitVectors(along(i),dir)};deg-=lo;p=p.clone().addScaledVector(dir,l);
    }
  }
  const inverse=skeleton.boneInverses,names=skeleton.bones.map(b=>b.name.replace(/^Lucy /,'')),bound=names.map((n,k)=>new Matrix4().compose(after[n].p,after[n].q,V(1,1,1)).multiply(inverse[k]));
  const E=new Float64Array(16),blend=(si,sw,v)=>{E.fill(0);for(let k=0;k<4;k++){const w=sw.getComponent(v,k);if(w)bound[si.getComponent(v,k)].elements.forEach((e,j)=>{E[j]+=e*w;});}return new Matrix4().fromArray(E);};
  const firm=new Set(names.flatMap((n,k)=>/^(tail|Bone\.004|paw[23]_|palm_|leg[23]_|feet_)/.test(n)?[k]:[]));
  const shapes=cat.skins.map(skin=>{
    const {position,normal,skinIndex:si,skinWeight:sw}=skin.geometry.attributes,n=position.count,shift=new Float32Array(n*3),turned=new Float32Array(n*3);
    for(let v=0;v<n;v++){
      const p=V(position.getX(v),position.getY(v),position.getZ(v)),m=V(normal.getX(v),normal.getY(v),normal.getZ(v));
      let own=0;for(let k=0;k<4;k++)if(firm.has(si.getComponent(v,k)))own+=sw.getComponent(v,k);
      const B=blend(si,sw,v),w=1-smooth(.10,.80,own),goal=laid(p),dir=m.clone().applyMatrix4(frame(angle(p.z),rollAt(p.z)));
      goal.lerp(p.clone().applyMatrix4(B),1-w);dir.lerp(m.clone().transformDirection(B),1-w).normalize();
      goal.y=max(goal.y,cat.floor+.0012);
      const back=B.clone().invert(),q=goal.applyMatrix4(back).sub(p),u=dir.transformDirection(back).sub(m);
      shift.set([q.x,q.y,q.z],v*3);turned.set([u.x,u.y,u.z],v*3);
    }
    return {shift,tilt:turned};
  });
  return {bones:after,shapes};
}
