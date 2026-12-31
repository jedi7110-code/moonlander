// Milo as he lies in the berth, seen from above, for the blanket to fall over: heights over the bed on a grid.
//   node studies/bunk-recess/build/lying.mjs      (writes lying.npy beside this file; run again when his way of lying changes)
import {readFile,writeFile} from 'node:fs/promises';
import {MeshStandardMaterial,Vector3} from 'three';
import {loadMiloBody} from '../../../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../../../src/obs/characters.js';
import {BunkVisit} from '../../../src/obs/bunk-visit.js';
import {BUNK_BED} from '../../../src/obs/recline.js';
import {wearClothes} from '../../../tests/support/clothes.js';
import {pullOnBoots} from '../../../tests/support/boots.js';
import {crewHead} from '../../../tests/support/head.js';

wearClothes();pullOnBoots();
await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../../../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),crewHead(),{wear:true}),visit=new BunkVisit({startAsleep:true});visit.startYaw=0;
milo.position.z=BUNK_BED.depth;animateMilo(milo,{moving:false,action:'bunk',time:0,bunkVisit:visit});milo.position.z=BUNK_BED.depth;milo.updateMatrixWorld(true);
const x0=-1.1,z0=-2.72,cell=.0125,nx=176,nz=92,top=new Float32Array(nx*nz),p=new Vector3();
milo.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry.attributes.position)return;for(let o=mesh;o;o=o.parent)if(!o.visible)return;
  if(mesh.isSkinnedMesh)mesh.skeleton.update();
  const {position}=mesh.geometry.attributes,{index}=mesh.geometry,{start,count}=mesh.geometry.drawRange,points=[];
  for(let i=0;i<position.count;i++){mesh.getVertexPosition(i,p);points.push(p.applyMatrix4(mesh.matrixWorld).toArray());}
  for(let i=start,end=Math.min(index?.count??position.count,start+count);i<end;i+=3){
    const [a,b,c]=[0,1,2].map(k=>points[index?index.getX(i+k):i+k]),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-10)continue;
    const span=(k,from,n)=>[Math.max(0,Math.floor((Math.min(a[k],b[k],c[k])-from)/cell)),Math.min(n-1,Math.ceil((Math.max(a[k],b[k],c[k])-from)/cell))],[lx,hx]=span(0,x0,nx),[lz,hz]=span(2,z0,nz);
    for(let q=lx;q<=hx;q++)for(let r=lz;r<=hz;r++){
      const x=x0+q*cell,z=z0+r*cell,u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)top[q*nz+r]=Math.max(top[q*nz+r],u*a[1]+v*b[1]+(1-u-v)*c[1]);
    }
  }
});
// As numpy reads it. (its place and the size of its cells stand in bedding.py, LYING)
const head=`{'descr': '<f4', 'fortran_order': False, 'shape': (${nx}, ${nz}), }`,pad=' '.repeat((64-(10+head.length+1)%64)%64),size=Buffer.alloc(2);size.writeUInt16LE(head.length+pad.length+1);
await writeFile(new URL('./lying.npy',import.meta.url),Buffer.concat([Buffer.from([0x93,0x4e,0x55,0x4d,0x50,0x59,1,0]),size,Buffer.from(head+pad+'\n'),Buffer.from(top.buffer)]));
const row=x=>{const q=Math.round((x-x0)/cell),r=[...top.slice(q*nz,q*nz+nz)],on=r.flatMap((v,k)=>v>0?[z0+k*cell]:[]);return on.length?`x ${x}: z ${Math.min(...on).toFixed(2)} to ${Math.max(...on).toFixed(2)}, top ${Math.max(...r).toFixed(3)}`:`x ${x}: nothing`;};
console.log([-.8,-.4,0,.4,.8,.9,.95,1.0].map(row).join('\n'));
