import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial} from 'three';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {setLadderHandFit} from '../src/obs/ladder-hand-fit.js';
import {createLocalNormalUpdater} from '../src/obs/local-vertex-normals.js';

const data=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody(`data:application/json;base64,${data.toString('base64')}`);
const materials=()=>new Proxy({},{get:(o,key)=>o[key]??=new MeshStandardMaterial()});
test('local hand normal updates match a full normal rebuild across grip changes without visiting the rest of the body',()=>{
  const root=createMilo(materials());setLadderHandFit(root,true);
  const geometry=root.userData.ladderHandFit.geometry.clone(),{position,normal,armRegion}=geometry.attributes;
  const moving=[];for(let i=0;i<position.count;i++)if(position.getY(i)<.910&&armRegion.getX(i)>.95)moving.push(i);
  const base=position.array.slice(),update=createLocalNormalUpdater(geometry,moving);
  try{
    for(const weight of [0,.05,.4,1,.7,.2,0]){
      position.array.set(base);
      for(const i of moving){const y=position.getY(i),z=position.getZ(i);position.setXYZ(i,position.getX(i),y+.003*weight*Math.sin(i),z+.004*weight*Math.cos(i));}
      let reads=0;const getX=position.getX;position.getX=function(i){reads++;return getX.call(this,i);};
      update();position.getX=getX;
      assert.ok(reads<geometry.index.count/2,'the fingers do not trigger a whole-body normal pass');
      const reference=geometry.clone();reference.computeVertexNormals();
      const expected=reference.attributes.normal.array;for(let i=0;i<expected.length;i++)assert.ok(Math.abs(expected[i]-normal.array[i])<1e-6,`normal ${i}`);
      reference.dispose();
    }
  }finally{geometry.dispose();root.userData.bodySkin.skeleton.dispose();}
});
