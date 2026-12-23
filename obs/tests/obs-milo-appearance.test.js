import test from 'node:test';
import assert from 'node:assert/strict';
import {MILO_BEARD_STYLES,MILO_HAIR_STYLES} from '../src/obs/head.js';

test('the appearance study offers fresh and grown hair, and three beard levels',()=>{
  assert.deepEqual(Object.entries(MILO_HAIR_STYLES).map(([id,style])=>[id,style.length]),[['crop',0],['reference',1]]);
  assert.deepEqual(Object.keys(MILO_BEARD_STYLES),['none','light','rough']);
  assert.equal(MILO_BEARD_STYLES.none.strength,0);
  assert.ok(MILO_BEARD_STYLES.light.strength<MILO_BEARD_STYLES.rough.strength);
});
