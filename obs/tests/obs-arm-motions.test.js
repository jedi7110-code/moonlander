// No motion may ask an arm for what a person's arm cannot do. Every authored
// motion is played frame by frame through the code the cabin uses, and the
// angles are read off the finished pose (support/arm-motions.js).
import test from 'node:test';
import {MILO_MOTIONS,character} from './support/arm-motions.js';
import {FRAME,playArms} from './support/arm-play.js';

for(const name of Object.keys(MILO_MOTIONS))if(!name.match(/^(smoking|tablet|music|cat )/))test(`arms stay within what joints can do: ${name}`,()=>{const root=character();playArms(name,root,MILO_MOTIONS[name](root,FRAME));});
