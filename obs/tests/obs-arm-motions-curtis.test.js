// (as obs-arm-motions.test.js; in files of their own so that they run side by side)
import test from 'node:test';
import {curtisMotions,character} from './support/arm-motions.js';
import {FRAME,playArms} from './support/arm-play.js';

test('arms stay within what joints can do: the whole visit of Curtis',()=>{const root=character();for(const [name,frames]of curtisMotions(root,FRAME))playArms(name,root,frames);});
