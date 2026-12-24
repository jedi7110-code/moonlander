import {readFileSync} from 'node:fs';
import {evaGearReady,parseEVAGear,useEVAGear} from '../../src/obs/eva-gear.js';

// The shipped shapes, without their painted images.
export function readEVAGear(){
  const file=readFileSync(new URL('../../public/assets/obs/eva/gear.bin',import.meta.url));
  return parseEVAGear(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
}
export function useEVAGearFile(){if(!evaGearReady())useEVAGear(readEVAGear());}
