import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {loadActor,surface} from './creature-rig.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {incidentFrame,CONTROL_AT,FALL_SECONDS} from '../src/obs/curtis-incident.js';

test('the knees, shins and feet clear the floor throughout the collapse from different strides',async()=>{
  const actor=await loadActor(),frame=incidentFrame(CONTROL_AT),look=new Vector3(0,1.4,3);
  for(const stride of [0,.32,.65,.95,1.23]){
    actor.last=1e9;
    for(let i=0;i<=30;i++){
      const age=FALL_SECONDS*i/30,t=CONTROL_AT+stride+age;
      const gait=pursuitGait(frame,t,{stride,stepWeight:Math.max(0,1-6*age),time:1+age,side:-1});
      actor.pose(t,{gait,look,acts:{fall:age,toward:-1}});
      const points=surface(actor,{step:3});
      for(const side of ['R','L']){
        const lowest=part=>points.reduce((y,p)=>part.test(p.bone)?Math.min(y,p.y):y,Infinity);
        const leg=lowest(new RegExp('^'+side+'_(hip|knee)')),foot=lowest(new RegExp('^'+side+'_(ankle|ball)'));
        assert.ok(leg>-.03,side+' leg '+leg.toFixed(3)+' m at '+age.toFixed(2)+' s, stride '+stride);
        assert.ok(foot>-.03,side+' foot '+foot.toFixed(3)+' m at '+age.toFixed(2)+' s, stride '+stride);
        if(i===30)assert.ok(Math.min(leg,foot)<.03,side+' leg hovers at '+Math.min(leg,foot).toFixed(3));
      }
    }
  }
});
