// Stands and seats the rebuilt body the way real cats do.
//
// The approved clips keep the timing, the look around and the tail. This lays
// the measured poses over them (studies/lucy-fur/sit_cat.py, carried in the
// model): standing, the forearms run in and a little forward from the elbow;
// seated, the shoulders stay high, the back curves and the hocks lie down;
// lying, she rests on the floor from elbow to paw, breast, belly and rump.
import {Matrix4,Quaternion,Vector3} from 'three';

const DOWN=new Vector3(0,-1,0),FLOOR=.013,TRUNK=['pelvis','Bone001','Bone002','Bone004'];
// Where each clip plants the feet: what it lifts from there is lifted from ours. And how far its head tips back.
const CLIPS={
  Seated:{paw3_:[.027,.012,.122],feet_:[.032,.009,.038],chin:.21},
  Lying:{paw3_:[.025,.010,.258],feet_:[.037,.009,.021],chin:0},
};
const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};

// Which way the joint k stands off the line from a to c.
function off(k,a,c){const u=c.clone().sub(a).normalize(),v=k.clone().sub(a);return v.addScaledVector(u,-v.dot(u)).normalize();}

// How far it stands off that line, squared.
function aside(k,a,c){const u=c.clone().sub(a).normalize(),v=k.clone().sub(a);return v.addScaledVector(u,-v.dot(u)).lengthSq();}
// The middle joint of a limb from a to c, bending towards `way`.
function middle(a,c,la,lc,way,out){
  const u=out.subVectors(c,a),d=u.length();u.divideScalar(d);
  const n=Math.min(d,(la+lc)*.9995),k=(la*la-lc*lc+n*n)/(2*n),side=way.clone().addScaledVector(u,-way.dot(u)).normalize();
  return u.multiplyScalar(k).add(a).addScaledVector(side,Math.sqrt(Math.max(0,la*la-k*k)));
}

export function createLucyPosture(root,{rests,stand,sleep}){
  const s=root.userData,model=s.model,bones={},rest={},targets={};
  model.traverse(b=>{if(b.isBone&&!b.name.startsWith('Lucy contact'))bones[b.name]=b;});
  const skeleton=s.ik.mesh.skeleton;
  for(const name in bones)rest[name]=skeleton.boneInverses[skeleton.bones.indexOf(bones[name])].clone().invert();
  const at=(m)=>new Vector3().setFromMatrixPosition(m);
  for(const [pose,moves] of Object.entries(rests))for(const [name,m] of Object.entries(moves)){
    const key=name.replace('.','');
    (targets[pose]??={})[key]=new Matrix4().set(...m[0],...m[1],...m[2],0,0,0,1).multiply(rest[key]);
  }
  const LIMBS=[];
  for(const [side,sign] of [['L',1],['R',-1]])for(const [upper,lower,shin,end] of [['paw1_','paw2_',null,'paw3_'],['leg1_','leg2_','leg3_','feet_']]){
    const names=[upper,lower,shin,end].map(n=>n&&n+side),joint=shin??end;
    LIMBS.push({names,sign,end,joint:joint+side,
      la:at(rest[names[0]]).distanceTo(at(rest[names[1]])),lc:at(rest[names[1]]).distanceTo(at(rest[joint+side]))});
  }
  // The way each limb bone points, in its own axes.
  const along={},chain={};
  for(const {names:[upper,lower,shin,end]} of LIMBS){chain[upper]=lower;chain[lower]=shin??end;if(shin)chain[shin]=end;}
  for(const name in chain){const turn=new Quaternion().setFromRotationMatrix(rest[name]).invert();along[name]=at(rest[chain[name]]).sub(at(rest[name])).normalize().applyQuaternion(turn);}
  const skull=new Quaternion().setFromRotationMatrix(rest.Bone004),nod=new Quaternion();
  const order=[];(function walk(b){if(bones[b.name])order.push(b);b.children.forEach(walk);})(model);
  const now={},want={},p=new Vector3(),q=new Quaternion(),one=new Vector3(1,1,1),inverse=new Matrix4(),m=new Matrix4();
  let last=null,layered=[],dropped=0,bare=true;
  const place=(name,position,quaternion)=>{want[name]={p:position,q:quaternion};};

  // Which rest she is in, and how far she has settled into it: {Seated,Lying,Sleeping}, 0 to 1.
  const depth={Seated:0,Lying:0,Sleeping:0},height=at(rest.pelvis).y;
  function release(){
    for(const {b,p,q} of layered){b.position.copy(p);b.quaternion.copy(q);}
    if(dropped)s.cabin.poseRoot.position.y+=dropped;
    layered=[];dropped=0;bare=true;
  }
  function update({mode,onStairs=false}={}){
    // Neither taken off nor posed anew: this pose is already laid on. The clock alone does not tell: it stands still through
    // Curtis's rage, and on a fast screen two pictures share one of its ticks, while she is posed for each.
    if(!bare&&s.lastTime===last)return depth;
    last=s.lastTime;layered=[];dropped=0;bare=false;         // the clip has just written every bone afresh
    // Asleep, the clip poses her; her side spreads on the floor (a shape) and her cheek comes down to it.
    depth.Sleeping=s.cabin?.sleepWeight??0;
    if(depth.Sleeping>0)s.cabin.poseRoot.position.y-=dropped=sleep.drop*model.scale.y*depth.Sleeping;
    root.updateMatrixWorld(true);inverse.copy(model.matrixWorld).invert();
    for(const name in bones){
      const o=now[name]={p:new Vector3(),q:new Quaternion()};
      m.multiplyMatrices(inverse,bones[name].matrixWorld).decompose(o.p,o.q,p);want[name]=null;
    }
    if(onStairs){depth.Seated=depth.Lying=0;return depth;}  // the stair gait places every paw itself
    const w=s.weights;
    depth.Seated=Math.min(1,(w.Sit??0)+(w.Groom??0)+(w.Play??0));
    // The lying clip is replayed bone by bone: how low it holds the hips tells how far down she is.
    depth.Lying=mode==='prone'?smooth(.02,.98,(height-now.pelvis.p.y)/(height-.072)):0;
    const pose=depth.Lying>0?'Lying':'Seated',down=depth[pose],clip=CLIPS[pose],target=targets[pose];
    const up=Math.min(1,(w.Idle??0)+(w.Eat??0))*(1-down);
    if(down+up<1e-4)return depth;
    const to=(name,weight)=>{target[name].decompose(p,q,one);return {p:now[name].p.clone().lerp(p,weight),q:now[name].q.clone().slerp(q,weight)};};
    if(down>0){
      for(const name of TRUNK){
        const t=to(name,down);
        if(name==='Bone004'){                                // the head keeps looking where the clip looks, chin in
          nod.setFromAxisAngle(p.set(1,0,0),clip.chin*down);t.q=now[name].q.clone().multiply(skull.clone().invert()).multiply(nod).multiply(skull);
        }
        place(name,t.p,t.q);
      }
      // The tail hangs from where the rump is now, reaches the floor at its second joint and lies on as it lay.
      const root_=at(rest.tail1).applyMatrix4(rest.pelvis.clone().invert()).applyQuaternion(want.pelvis.q).add(want.pelvis.p);
      if(pose==='Lying'){
        const way=now.tail2.p.clone().sub(now.tail1.p),long=way.length();
        const drop=Math.max(-long*.95,Math.min(0,FLOOR-root_.y)*down+way.y*(1-down));
        way.y=0;way.setLength(Math.sqrt(long*long-drop*drop)).setY(drop);
        const second=root_.clone().add(way),shift=second.clone().sub(now.tail2.p);
        place('tail1',root_,new Quaternion().setFromUnitVectors(now.tail2.p.clone().sub(now.tail1.p).normalize(),way.normalize()).multiply(now.tail1.q));
        for(let i=2;i<=5;i++){
          const from=now['tail'+i].p,here=from.clone().add(shift);
          here.y=Math.max(FLOOR,from.y+(i===2?shift.y:shift.y*(1-down)));
          place('tail'+i,here,now['tail'+i].q);
        }
      }else place('tail1',null,now.tail1.q);
    }
    for(const {names:[upper,lower,shin,end],sign,end:kind,joint,la,lc} of LIMBS){
      const a=to(upper,down).p,foot=now[end].p.clone(),knee=now[lower].p,was=now[upper].p;
      foot.addScaledVector(at(target[end]).sub(p.set(clip[kind][0]*sign,clip[kind][1],clip[kind][2])),down);
      const step=kind==='paw3_'?stand.paw:stand.foot;
      foot.x+=step[0]*sign*up;foot.z+=step[1]*up;a.y-=step[2]*up;
      let c=foot;
      if(shin){c=to(shin,down).p;c.x+=step[0]*sign*up*.5;}
      // The limb goes on bending the way it bent, and turns to the bend of the rest as she settles.
      const side=off(at(target[lower]),at(target[upper]),at(target[joint]));
      // Nearly straight, the clip no longer says which way: then elbows bend backwards and knees forwards.
      const own=kind==='paw3_'?new Vector3(sign*.15,0,-1):new Vector3(sign*.25,0,1);
      own.applyQuaternion(q.setFromUnitVectors(DOWN,p.subVectors(now[joint].p,was).normalize()));
      const bent=own.lerp(off(knee,was,now[joint].p),smooth(.003,.014,Math.sqrt(aside(knee,was,now[joint].p))));
      // As a planted paw is lifted to the face, the elbow drops instead of staying behind.
      if(kind==='paw3_'&&pose==='Seated')side.applyQuaternion(q.setFromUnitVectors(at(target[joint]).sub(at(target[upper])).normalize(),p.subVectors(c,a).normalize()));
      const e=middle(a,c,la,lc,bent.lerp(side,smooth(0,.45,down)),new Vector3());
      const lay=(name,from,to_)=>{
        const own=to(name,down).q,tip=along[name].clone().applyQuaternion(own);
        place(name,from,new Quaternion().setFromUnitVectors(tip,to_.clone().sub(from).normalize()).multiply(own));
      };
      lay(upper,a,e);lay(lower,e,c);
      if(shin)lay(shin,c,foot);
      place(end,foot,now[end].q);
    }
    // Write the wanted places back as local turns, parents first. Where a clip that needs none of this
    // takes over (walking off, falling asleep) the layer fades out instead of letting go.
    const hold=smooth(0,.3,down+up);
    for(const b of order){
      const t=want[b.name];b.parent.updateWorldMatrix(false,false);
      if(t){
        layered.push({b,p:b.position.clone(),q:b.quaternion.clone()});
        t.p?.lerp(now[b.name].p,1-hold);t.q.slerp(now[b.name].q,1-hold);
        m.multiplyMatrices(inverse,b.parent.matrixWorld).invert();
        const turn=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m));
        if(t.p)b.position.copy(t.p).applyMatrix4(m);
        b.quaternion.copy(turn).multiply(t.q);
      }
      b.updateMatrix();b.updateWorldMatrix(false,false);
    }
    root.updateMatrixWorld(true);
    return depth;
  }
  update.release=release;
  return update;
}
