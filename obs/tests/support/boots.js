// Puts the boots the cabin loads on the figures of a test (their shape; there are no pictures in Node).
// copy: '' for the originals, which have points enough to measure a section by.
import {readFileSync} from 'node:fs';
import {useCrewBoots} from '../../src/obs/crew-boots.js';

export function pullOnBoots(copy='-light'){
  const file=readFileSync(new URL(`../../public/assets/obs/crew/boots${copy}.bin`,import.meta.url));
  return useCrewBoots(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
}
