// Puts the finished boots of studies/boots on the figures of a test (their shape; there are no pictures in Node).
import {readFileSync} from 'node:fs';
import {useCrewBoots} from '../../src/obs/crew-boots.js';

export function pullOnBoots(){
  const file=readFileSync(new URL('../../public/assets/obs/crew/boots.bin',import.meta.url));
  return useCrewBoots(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
}
