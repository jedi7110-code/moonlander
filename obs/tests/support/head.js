// The crew's real heads for the Node tests: the shapes, without their pictures.
import {readFile} from 'node:fs/promises';
import {parseCrewHead,createCrewHead,cloneCrewHead} from '../../src/obs/crew-head.js';

const read=async who=>{const bytes=await readFile(new URL(`../../public/assets/obs/crew/${who}.bin`,import.meta.url));return parseCrewHead(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));};
const heads={milo:await read('milo'),curtis:await read('curtis')};
export const crewHead=(who='milo')=>createCrewHead(cloneCrewHead(heads[who]));
export const crewHeadData=who=>heads[who];
