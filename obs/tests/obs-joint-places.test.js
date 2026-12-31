// Where a man's joints are, and where the skin bends (studies/crew-figures/README.md, 関節の位置). Found because Milo's hands on
// the edge of his bed bent above his watch (the user, 2026-12-30).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo} from '../src/obs/characters.js';
import {markSettled} from '../src/obs/arm-limits.js';
import {FOREARM,HEIGHT,SHOULDER,UPPER_ARM} from '../src/obs/figure-size.js';
import {WRIST_DROP,updateForearm} from '../src/obs/milo-forearm.js';
import {MILO_MOTIONS,curtisMotions,character} from './support/arm-motions.js';

const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url)),data=JSON.parse(bytes);
await loadMiloBody(`data:application/json;base64,${bytes.toString('base64')}`);
function figure(){
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),{arms,legs,bodySkin:skin}=root.userData,p=skin.geometry.attributes.position;
  for(const a of arms){a.arm.rotation.set(0,0,0);a.elbow.rotation.set(0,0,0);a.hand.rotation.set(0,a.side*Math.PI/2,0);}
  for(const l of legs)for(const j of [l.leg,l.knee,l.boot])j.rotation.set(0,0,0);
  const settle=()=>{arms.forEach(markSettled);root.userData.updateWristTwists();root.updateMatrixWorld(true);skin.skeleton.update();};
  const pose=()=>{settle();return Array.from({length:p.count},(_,i)=>skin.applyBoneTransform(i,new Vector3().fromBufferAttribute(p,i)).applyMatrix4(skin.matrixWorld));};
  return{root,arms,legs,skin,settle,pose};
}
const at=o=>o.getWorldPosition(new Vector3());
// By how many degrees a slice of skin has turned: the best rigid turn from one set of points to the other.
function turned(a,b){
  const middle=l=>l.reduce((s,v)=>s.add(v),new Vector3()).divideScalar(l.length),ca=middle(a),cb=middle(b),q=new Quaternion(),t=new Vector3(),u=new Vector3(),w=new Vector3(),n=new Vector3();
  for(let k=0;k<60;k++){
    w.set(0,0,0);let m=0;for(let i=0;i<a.length;i++){t.subVectors(a[i],ca).applyQuaternion(q);u.subVectors(b[i],cb);w.add(n.crossVectors(t,u));m+=t.dot(u);}
    w.divideScalar(Math.abs(m)+1e-9);const l=w.length();if(l<1e-6)break;q.premultiply(new Quaternion().setFromAxisAngle(w.normalize(),Math.atan(l)));
  }
  return 2*Math.acos(Math.min(1,Math.abs(q.w)))*180/Math.PI;
}

test('every joint lies where it does on a man of his height',()=>{
  // Joint centres from bony landmarks after de Leva (1996, table 2); heights and lengths of those landmarks on 4,082 men after
  // ANSUR II (2012, NATICK/TR-15/007), mean stature 175.62 cm; [value, spread], cm.
  const {arms,legs}=figure(),rig=arms[0],leg=legs[0],k=HEIGHT.milo/1.7562,soles=.035;
  const height=(value,joint)=>(value+joint)*k/100+soles,near=(name,is,should,within)=>assert.ok(Math.abs(is-should)<within,`${name}: ${(is*100).toFixed(1)} cm, on a man ${(should*100).toFixed(1)}`);
  near('shoulder',at(rig.arm).y,height(144.07,-3.45),.0633/2);
  near('elbow',at(rig.elbow).y,height(144.07-33.52,1.55),.0633/2);
  near('hip',at(leg.leg).y,height(90.09,.32),.0492/2);
  near('knee',at(leg.knee).y,height(49.17,0),.0266/2);
  near('ankle',at(leg.boot).y,height(7.29,0),.0057/2);
  near('shoulder to wrist',UPPER_ARM+FOREARM+WRIST_DROP,(33.52-3.45+26.79+.2)*k/100,.0175);
  // (his elbow is 1.8 cm lower than theirs, which is within the spread; between the joints de Leva has 268.9 mm for 1.741 m)
  near('elbow to wrist',FOREARM+WRIST_DROP,.2689*HEIGHT.milo/1.741,.0154);
  assert.equal(SHOULDER.y,at(rig.arm).y);
});

test('the wrist folds at its own joint, below the watch, and the forearm above it stays straight',()=>{
  const {arms,skin,pose,settle,root}=figure(),still=pose(),{watch,bioSensor}=root.userData;
  for(const {hand,elbow,side,forearm,skinElbow}of arms){
    // The joint of the wrist, as the last piece of the forearm has it, the half-way bone and the hand: one and the same place, however he folds it.
    const centre=at(hand).add(new Vector3(0,-WRIST_DROP,0)),carriers=[...forearm.filter(f=>/wrist[23]/.test(f.name)).map(f=>f.driver),hand],own_=carriers.map(o=>o.worldToLocal(centre.clone())),inElbow=skinElbow.worldToLocal(centre.clone()).normalize();
    const joint=at(hand).y-WRIST_DROP,own=still.map((v,i)=>i).filter(i=>data.armRegions[i]>.9&&still[i].x*side>0),tip=Math.min(...own.map(i=>still[i].y)),rest=hand.quaternion.clone();
    const length=joint-tip,should=(19.33-.2)*HEIGHT.milo/1.7562/100;
    assert.ok(Math.abs(length-should)<.0099/2,`from the wrist to the finger ends ${(length*100).toFixed(1)} cm, on a man ${(should*100).toFixed(1)}`);
    const worn=(side<0?watch:bioSensor).group,band=at(worn).y;assert.ok(band-.011-joint>.009&&band-joint<.035,`what he wears sits on the forearm, just above the joint: ${band-joint}`);
    const wornWas=worn.getWorldQuaternion(new Quaternion());
    for(const angle of [-65,-35,35,65]){
      hand.quaternion.setFromAxisAngle(new Vector3(0,0,1),angle*Math.PI/180).multiply(rest);const bent=pose(),share=[];
      for(let y=-.050;y<.0801;y+=.01){const i=own.filter(i=>Math.abs(still[i].y-joint-y)<.006);share.push([y,turned(i.map(k=>still[k]),i.map(k=>bent[k]))/Math.abs(angle)]);}
      const places=carriers.map((o,i)=>o.localToWorld(own_[i].clone()));
      for(const p of places)assert.ok(p.distanceTo(places.at(-1))<.002,`${angle}: forearm and hand part by ${(p.distanceTo(places.at(-1))*1000).toFixed(1)} mm at the joint`);
      assert.ok(skinElbow.localToWorld(inElbow.clone()).sub(at(skinElbow)).angleTo(places.at(-1).clone().sub(at(skinElbow)))<.004,'the forearm points from the elbow to the joint');
      for(const [y,s]of share){
        if(y>.0199)assert.ok(s<.08,`${angle}: ${(y*1000).toFixed(0)} mm above the joint the arm turns by ${s} of the hand`);
        if(y<-.0199)assert.ok(s>.94,`${angle}: ${(y*1000).toFixed(0)} mm below it only by ${s}`);
      }
      const half=share.findIndex(([,s])=>s<.5),[[y1,s1],[y2,s2]]=[share[half-1],share[half]],middle=y1+(y2-y1)*(s1-.5)/(s1-s2);
      assert.ok(Math.abs(middle)<.004,`${angle}: it folds ${(middle*1000).toFixed(1)} mm from the joint`);
      assert.ok(wornWas.angleTo(worn.getWorldQuaternion(new Quaternion()))<5*Math.PI/180,'the watch stays with the forearm');
      // The skin of hand and finger ends stays where the pose has put the hand: every grip depends on it.
      const h=at(hand),turn=hand.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().copy(rest).invert());
      for(const i of own.filter(i=>still[i].y<joint-.03))assert.ok(bent[i].distanceTo(still[i].clone().sub(h).applyQuaternion(turn).add(h))<.0006);
      // ... and the forearm, from the elbow down to the watch, is one straight piece.
      const centre=y=>{const l=own.filter(i=>Math.abs(still[i].y-y)<.006);return[still,bent].map(s=>l.reduce((c,i)=>c.add(s[i]),new Vector3()).divideScalar(l.length));};
      const line=[1.10,1.05,1.00,.96].map(centre),lean=new Quaternion().setFromUnitVectors(line[3][0].clone().sub(line[0][0]).normalize(),line[3][1].clone().sub(line[0][1]).normalize());
      for(const [was,now]of line)assert.ok(was.clone().sub(line[0][0]).applyQuaternion(lean).add(line[0][1]).distanceTo(now)<.011,'no kink along the forearm');
    }
    hand.quaternion.copy(rest);settle();void elbow;
  }
  skin.skeleton.dispose();
});

test('elbow and knee bend about their joints too',()=>{
  const {arms,legs,pose,settle}=figure(),still=pose();
  for(const [name,joint,angle,mine]of [['elbow',arms[0].elbow,-80,i=>data.armRegions[i]>.9&&still[i].x*arms[0].side>0],['knee',legs[0].knee,60,i=>data.armRegions[i]<.1&&still[i].x*legs[0].side>.01]]){
    const y0=at(joint).y,rest=joint.quaternion.clone();joint.quaternion.setFromAxisAngle(new Vector3(1,0,0),angle*Math.PI/180);const bent=pose();joint.quaternion.copy(rest);settle();
    const own=still.map((v,i)=>i).filter(mine),share=y=>{const i=own.filter(i=>Math.abs(still[i].y-y0-y)<.007);return turned(i.map(k=>still[k]),i.map(k=>bent[k]))/Math.abs(angle);};
    assert.ok(share(.075)<.06&&share(-.085)>.94,`${name}: ${share(.075)} above, ${share(-.085)} below`);assert.ok(Math.abs(share(0)-.5)<.1,`${name}: ${share(0)} at the joint`);
  }
});

test('in every motion the skin of the forearm goes with the hand of that very frame',()=>{
  // (Curtis at the rear workbench: his hands were set once more after the forearms, and both wrists were torn)
  const played=[];
  const check=(name,root)=>{
    const {arms}=root.userData,drivers=()=>arms.flatMap(a=>[...a.forearm.map(f=>f.driver),a.skinElbow].map(o=>[o.position.clone(),o.quaternion.clone()])),shown=drivers();
    arms.forEach(updateForearm);const fresh=drivers();
    shown.forEach(([p,q],i)=>assert.ok(p.distanceTo(fresh[i][0])<.002&&q.angleTo(fresh[i][1])<.02,`${name}: ${(p.distanceTo(fresh[i][0])*1000).toFixed(1)} mm, ${(q.angleTo(fresh[i][1])*57.3).toFixed(1)} degrees behind`));
  };
  for(const [name,play]of Object.entries(MILO_MOTIONS)){const root=character();for(const t of play(root,.5)){check(`${name} at ${t.toFixed(1)}`,root);}played.push(name);}
  const curtis=character();for(const [name,frames]of curtisMotions(curtis,.5)){for(const t of frames)check(`${name} at ${t.toFixed(1)}`,curtis);played.push(name);}
  assert.ok(played.includes('curtis, work')&&played.includes('bunk')&&played.length>40,played.join());
});
