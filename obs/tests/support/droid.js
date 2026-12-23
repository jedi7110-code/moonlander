// The droid's real body for the Node tests: its shape, without the pictures.
import {readFileSync} from 'node:fs';
import {parseDroidBody,useDroidBody} from '../../src/obs/droid-body.js';

const file=readFileSync(new URL('../../public/assets/obs/droid/droid.bin',import.meta.url));
export const droidData=parseDroidBody(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
useDroidBody(droidData);
