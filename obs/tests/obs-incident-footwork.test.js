import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {character} from './support/arm-motions.js';
import {animateMilo} from '../src/obs/characters.js';
import {updateMiloSpine} from '../src/obs/milo-spine.js';
import {Footwork,Heading} from '../src/obs/incident-footwork.js';
import {incidentFrame,ease,filmTime,screenTime,CONTROL_AT} from '../src/obs/curtis-incident.js';
import {CONCERN,concernAt} from '../src/obs/incident-concern.js';

const at=o=>o.getWorldPosition(new Vector3()),UP=new Vector3(0,1,0),degrees=180/Math.PI,dt=1/60;
// Milo on his own feet, put somewhere, facing some way; what his legs do there.
const milo=character(),{legs}=milo.userData;
function figure(ready){
  const feet=new Footwork(milo);
  return (x,z,yaw,wary=0)=>{
    milo.position.set(x,0,z);milo.rotation.set(0,yaw,0);animateMilo(milo,{time:18,dt:0});feet.body(dt,{ready,wary});updateMiloSpine(milo);feet.legs();milo.updateMatrixWorld(true);
    const hips=at(legs[0].leg).add(at(legs[1].leg)).multiplyScalar(.5),own=p=>p.clone().sub(milo.position).setY(0).applyAxisAngle(UP,-yaw);
    return {hips:hips.y,legs:feet.feet.map(foot=>{
      const {leg,knee,boot}=legs.find(l=>l.side===foot.home.side),h=at(leg),k=at(knee),a=at(boot);
      return {up:Boolean(foot.swing),knee:180-h.clone().sub(k).angleTo(a.clone().sub(k))*degrees,ahead:own(a).z-own(hips).z,own:own(foot.at),at:foot.at.clone()};
    })};
  };
}
// Speeding up and stopping as in the fight (curtis-incident.js).
const toward=(v,to)=>{const most=(to*v<0||Math.abs(to)<Math.abs(v)?15:11.5)*dt;return v+Math.max(-most,Math.min(most,to-v));};

test('he runs with his load as men do: no squatting at every step, no foot far out before him, no leaping',()=>{
  // Fukuchi 2017, 28 runners at 2.5 m/s: the knee bends to 94 degrees at most (SD 10); men running with a load stand on a
  // knee of 44 to 46. He stood on one of 67, set his foot down 32 cm before him and bent the other knee to 108.
  const pose=figure(1);let x=0,v=0;const steady=[];
  for(let t=0;t<4;t+=dt){v=toward(v,t<.4?0:2.58);x+=v*dt;const now=pose(x,1.52,Math.PI/2);if(t>1.9)steady.push(now);}
  const stance=steady.flatMap(f=>f.legs.filter(l=>!l.up).map(l=>l.knee)),swing=steady.flatMap(f=>f.legs.filter(l=>l.up).map(l=>l.knee)),hips=steady.map(f=>f.hips);
  assert(Math.max(...stance)>38&&Math.max(...stance)<53,`the knee he stands on bends to ${Math.max(...stance).toFixed(0)} degrees`);
  assert(Math.max(...swing)>78&&Math.max(...swing)<102,`the other to ${Math.max(...swing).toFixed(0)}`);
  assert(Math.max(...hips)-Math.min(...hips)<.05,'his hips stay level within 5 cm');
  for(let i=1;i<steady.length;i++)steady[i].legs.forEach((leg,k)=>{if(steady[i-1].legs[k].up&&!leg.up)assert(leg.ahead>.10&&leg.ahead<.26,`he sets his foot down ${(100*leg.ahead).toFixed(0)} cm before his hips`);});
  const air=steady.filter(f=>f.legs.every(l=>l.up)).length/steady.length;assert(air<.2,`both feet are up ${(100*air).toFixed(0)}% of the time`);
});

test('turned about at any moment he neither hangs in the air nor sinks down, nor sets off with a leap',()=>{
  for(let from=0;from<24;from++){
    const pose=figure(1),heading=new Heading(),running=from<12,first=running?.8+from*.05:.3+(from-12)*.05;let x=0,v=0,air=0;
    for(let t=0;t<first+1.6;t+=dt){
      const turned=t>=first;v=toward(v,turned?-2.58:running?2.58:0);x+=v*dt;
      const now=pose(x,1.52,heading.step((turned?-1:1)*Math.PI/2,dt));if(!turned)continue;
      air=now.legs.every(l=>l.up)?air+1:0;
      assert(air<=7,`${running?'running':'standing'} ${first.toFixed(2)} s: both feet up for ${air} frames`);
      assert(now.hips>.85,`${running?'running':'standing'} ${first.toFixed(2)} s: his hips at ${now.hips.toFixed(2)} m`);
      // (once he faces the way he runs: no leg left straight out behind him)
      const behind=Math.max(...now.legs.map(l=>l.at.x-x));if(t>first+.12)assert(behind<.50,`${running?'running':'standing'} ${first.toFixed(2)} s: a foot is left ${(100*behind).toFixed(0)} cm behind him`);
    }
  }
});

test('away from Curtis, to the wall for the extinguisher and back he steps the way he goes: a foot that stands stays, one that is lifted goes there, and they never cross',()=>{
  const pose=figure(0);let last=null,before=null,backward=0,steps=0,away=0;const lifted=[null,null];
  // (by the clock of the screen: the film all but stands still while he speaks)
  for(let clock=CONCERN.back;clock<=screenTime(CONTROL_AT)+.3;clock+=dt){
    const t=filmTime(clock),act=concernAt(clock),f=incidentFrame(t);f.miloX+=act?.x??0;f.miloZ+=act?.z??0;f.yaw+=act?.turn??0;const now=pose(f.miloX,f.miloZ,f.yaw,1-ease(12.7,13,t)),way=before?new Vector3(f.miloX-before.miloX,0,f.miloZ-before.miloZ).divideScalar(dt):new Vector3();
    if(way.length()>.4&&way.dot(new Vector3(Math.sin(f.yaw),0,Math.cos(f.yaw)))<-.3)backward++;
    now.legs.forEach((leg,k)=>{
      if(last&&!leg.up&&!last.legs[k].up)assert(leg.at.distanceTo(last.legs[k].at)<.012,`a foot he stands on slides ${(1000*leg.at.distanceTo(last.legs[k].at)).toFixed(0)} mm at ${t.toFixed(2)} s`);
      if(last&&leg.up&&!last.legs[k].up){lifted[k]=last.legs[k].at.clone();if(t<12.8)steps++;}
      if(last&&!leg.up&&last.legs[k].up&&lifted[k]&&way.length()>.8)assert(leg.at.clone().sub(lifted[k]).dot(way)>0,`he steps against the way he goes at ${t.toFixed(2)} s`);
    });
    const [left,right]=now.legs;if(!left.up&&!right.up)assert(left.own.x-right.own.x>.05,`he stands with his legs crossed at ${t.toFixed(2)} s`);
    if(before&&t<12.8)away+=Math.hypot(f.miloX-before.miloX,f.miloZ-before.miloZ);last=now;before=f;
  }
  // (he used to stand on both feet and glide)
  assert(away>1.9&&steps>=8&&steps<=16,`${away.toFixed(2)} m away from him in ${steps} steps`);
  assert(backward>45,'he backs away from the wall, his face to it and then to the creature');
});
