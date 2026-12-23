// (as obs-arm-motions.test.js; in files of their own so that they run side by side)
import test from 'node:test';
import {MILO_MOTIONS,character} from './support/arm-motions.js';
import {FRAME,playArms} from './support/arm-play.js';

for(const name of Object.keys(MILO_MOTIONS))if(name.startsWith('smoking'))test(`arms stay within what joints can do: ${name}`,()=>{const root=character();playArms(name,root,MILO_MOTIONS[name](root,FRAME));});
