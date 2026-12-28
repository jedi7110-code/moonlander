// The sewn cap in the Node tests: its shape, without the pictures.
import {readFileSync} from 'node:fs';
import {useCap} from '../../src/obs/cap.js';

export function useCapFile(){
  const file=readFileSync(new URL('../../public/assets/obs/cap/cap.bin',import.meta.url));
  return useCap(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
}
