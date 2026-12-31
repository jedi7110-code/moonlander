import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {inside,enclosing} from '../src/obs/film-enclosure.js';
import {CharacterCamera} from '../src/obs/character-camera.js';
import {VIEWING_WALL} from '../src/obs/viewing-wall-profile.js';
import {CABIN_FLOOR_Y} from '../src/obs/layout.js';

test('a film camera within the ship has the wall toward space round it, on every deck; one before the open side has not',()=>{
  for(const floor of CABIN_FLOOR_Y){
    for(const [y,z]of [[.1,2.2],[.9,.3],[1.5,2.9],[2.6,2.3]])assert.ok(inside({y:floor+y,z}),`${y} ${z}`);
    for(const [y,z]of [[.1,2.9],[1.5,VIEWING_WALL.faceZ],[1.5,4.15],[1.6,40]])assert.ok(!inside({y:floor+y,z}),`${y} ${z}`);
  }
});
test('the wall comes and goes with a cut, never within a shot, and is out of the way of a camera that backs out through it',()=>{
  const floor=CABIN_FLOOR_Y[1],face=VIEWING_WALL.faceZ,at=z=>new Vector3(1,floor+1.5,z);
  const slowly=(enclosed,from,to)=>{const seen=new Set();for(let i=0;i<=200;i++)seen.add(enclosed(at(from+(to-from)*i/200)));return [...seen];};
  assert.deepEqual(slowly(enclosing(),face-.05,face-1),[false],'begun from outside');
  assert.deepEqual(slowly(enclosing(),face-1,face-.05),[true],'begun inside');
  assert.deepEqual(slowly(enclosing(),face-1,face+1),[true,false]);
  const enclosed=enclosing();assert.equal(enclosed(at(5)),false);assert.equal(enclosed(at(1)),true);assert.equal(enclosed(at(5)),false);
});
test('with the wall there, the posts and footlights of the open view are not',()=>{
  const post={visible:true},lights=[],camera=Object.create(CharacterCamera.prototype);
  Object.assign(camera,{wall:{visible:false},view:{ship:{staticMesh:{userData:{cutaway:[post]}}},deckStyle:{setFootlightsVisible:on=>lights.push(on)}}});
  camera.enclose(true);assert.ok(camera.wall.visible&&!post.visible);
  camera.enclose(false);assert.ok(!camera.wall.visible&&post.visible);assert.deepEqual(lights,[true,false]);
});
