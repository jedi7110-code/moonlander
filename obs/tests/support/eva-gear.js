import {readFileSync} from 'node:fs';
import {evaGearReady,parseEVAGear,useEVAGear} from '../../src/obs/eva-gear.js';

// The shapes without their painted images: the originals, or with '-light' what the cabin hangs up.
export function readEVAGear(copy=''){
  const file=readFileSync(new URL(`../../public/assets/obs/eva/gear${copy}.bin`,import.meta.url));
  return parseEVAGear(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
}
export function useEVAGearFile(){if(!evaGearReady())useEVAGear(readEVAGear('-light'));}
