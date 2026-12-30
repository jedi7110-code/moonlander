// Lays the shirts on the flesh of the shoulder: node studies/clothes/lay.mjs FROM/clothes.bin TO/clothes.bin
// Every point of the cloth over shoulder and arm hangs on what the skin next to it hangs on (src/obs/milo-shoulder.js), only that a
// sleeve does not turn with the arm. So it lies on the skin in every pose as it does on the standing man. For an arm raised high
// there are shapes besides (held out ahead; up ahead, at his side, behind his head): there the cloth of the armpit is drawn out and folded over;
// it is evened out and laid outside the skin, and takes the light from where it faces then. Trousers go through untouched.
import fs from 'node:fs';
import {Matrix4,Quaternion,Triangle,Vector3} from 'three';
import {character,MILO_MOTIONS} from '../../tests/support/arm-motions.js';
import {parseClothes,raisedArm,useMiloClothes} from '../../src/obs/milo-clothes.js';

const [,,from,to]=process.argv,raw=fs.readFileSync(from),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const KINDS={level:'level',up:'ahead',upAside:'out',upBack:'back'};
const EVEN=24,APART=.005,D=Math.PI/180,SHAPES={level:[98,97,0],up:[138,80,0],upAside:[138,18,10],upBack:[127,-56,195]};
const smoothstep=(x,a,b)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);},clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
useMiloClothes(null);const garments=parseClothes(buffer),root=character();for(const t of MILO_MOTIONS.idle(root,1/10))if(t>=.3)break;
const {bodySkin:skin,shoulders,arms,chest}=root.userData,{position:flesh,armRegion}=skin.geometry.attributes,whole=skin.geometry.index.array,key=(...v)=>v.join();

function shares({region,rim,position,garment}){
  const C=.025,cells=new Map(),count=position.count,own=new Float32Array(count*3),held=new Uint8Array(count),ids=new Map(),same=new Int32Array(count),links=[];
  for(let i=0;i<flesh.count;i++){const y=flesh.getY(i);if(y<1.10||y>1.62)continue;const k=key(Math.floor(flesh.getX(i)/C),Math.floor(y/C),Math.floor(flesh.getZ(i)/C));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(i);}
  for(let i=0;i<count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i),k=key(Math.round(x*2e4),Math.round(y*2e4),Math.round(z*2e4));if(!ids.has(k)){ids.set(k,i);links[i]=new Set();}same[i]=ids.get(k);if(same[i]!==i)continue;
    if(y<1.13||Math.abs(x)<.06)continue;
    const sleeve=region.getX(i)>.5,cx=Math.floor(x/C),cy=Math.floor(y/C),cz=Math.floor(z/C),near=[];
    for(let r=1;r<4&&near.length<3;r++){near.length=0;for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let c=-r;c<=r;c++)for(const j of cells.get(key(cx+a,cy+b,cz+c))??[]){if(flesh.getX(j)*x<=0||(sleeve?armRegion.getX(j)<.3:armRegion.getX(j)>.25&&y<1.40))continue;near.push([(flesh.getX(j)-x)**2+(flesh.getY(j)-y)**2+(flesh.getZ(j)-z)**2,j]);}}
    if(!near.length)continue;near.sort((a,b)=>a[0]-b[0]);let sum=0;for(const [d,j]of near.slice(0,4)){const w=1/(d+1e-6);sum+=w;for(let c=0;c<3;c++)own[i*3+c]+=w*shoulders.shares[j*3+c];}
    for(let c=0;c<3;c++)own[i*3+c]/=sum;held[i]=1;
  }
  const index=garment.geometry.index.array;for(let t=0;t<index.length;t+=3)for(let k=0;k<3;k++){const a=same[index[t+k]],b=same[index[t+(k+1)%3]];if(a!==b){links[a].add(b);links[b].add(a);}}
  // evened out: far on the trunk's side of the armpit, hardly at the hem and on top of the shoulder
  for(let round=0;round<EVEN;round++){const was=own.slice();for(let i=0;i<count;i++){if(same[i]!==i||!held[i]||!links[i].size)continue;
    const k=.5*(round<6?1:region.getX(i)>.5?smoothstep(rim.getX(i),.015,.060):1-smoothstep(position.getY(i),1.42,1.48));for(let c=0;c<3;c++){let sum=0;for(const j of links[i])sum+=was[j*3+c];own[i*3+c]=was[i*3+c]+k*(sum/links[i].size-was[i*3+c]);}}}
  return{own,held,same,links};
}
function hang(garment,{own,held,same}){
  const {position,skinWeight}=garment.geometry.attributes,names=[...garment.bones],count=position.count,joints=Uint8Array.from(garment.joints),weights=Float32Array.from(skinWeight.array),moved=/_(arm|sleeve|cap|girdle)$|spine/;
  const id=name=>{let i=names.indexOf(name);if(i<0)i=names.push(name)-1;return i;};
  for(let i=0;i<count;i++){
    if(!held[same[i]])continue;const s=same[i]*3,arm=`Milo skin ${position.getX(i)<0?'L':'R'}_arm`,all=new Map();let sum=0,trunk=0;
    for(let k=0;k<4;k++){const w=weights[i*4+k],j=joints[i*4+k],name=names[j];if(!w)continue;if(moved.test(name)){sum+=w;if(name.includes('spine')){trunk+=w;all.set(j,(all.get(j)??0)+w);}}else all.set(j,(all.get(j)??0)+w);}
    if(!sum)continue;const [girdle,half,limb]=[own[s],own[s+1],own[s+2]],rest=Math.max(0,1-girdle-half-limb);
    for(const [j,w]of all)if(names[j].includes('spine'))all.set(j,w/trunk*rest*sum);
    if(!trunk&&rest>0){const u=clamp((position.getY(i)-1.38)/.18,0,1);all.set(id('Milo spine 1.38'),(1-u)*rest*sum);all.set(id('Milo spine 1.56'),u*rest*sum);}
    for(const [part,w]of [['_girdle',girdle],['_cap',half],['_sleeve',limb]])if(w>1e-4)all.set(id(arm+part),w*sum);
    // (whole 255ths that come to 255)
    const top=[...all].filter(([,w])=>w>.002).sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((t,p)=>t+p[1],0),q=top.map(([,w])=>Math.round(w/total*255));q[0]+=255-q.reduce((a,b)=>a+b,0);
    for(let k=0;k<4;k++){joints[i*4+k]=top[k]?.[0]??0;weights[i*4+k]=(q[k]??0)/255;}
  }
  return{joints,weights,bones:names};
}
const swing=new Quaternion(),turn=new Quaternion(),DOWN=new Vector3(0,-1,0),UP=new Vector3(0,1,0);
function raise([lift,plane,turned]){
  for(const {arm,side}of arms){const way=new Vector3(side*Math.sin(lift*D)*Math.cos(plane*D),-Math.cos(lift*D),Math.sin(lift*D)*Math.sin(plane*D));arm.quaternion.copy(chest.quaternion).multiply(swing.setFromUnitVectors(DOWN,way)).multiply(turn.setFromAxisAngle(UP,side*turned*D));}
}
// ---- the file: heads and bodies of the garments, as parseClothes reads them
const headSize=raw.readUInt32LE(4),heads=JSON.parse(raw.subarray(8,8+headSize).toString()),bodies=heads.map((h,i)=>raw.subarray(8+headSize+h.bytes,i+1<heads.length?8+headSize+heads[i+1].bytes:raw.length));
const padded=a=>{const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);return Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);};
function pack(parts){
  let blob=0;const h=parts.map(([head,body])=>{const o={...head,bytes:blob};blob+=body.length;return o;});let text=Buffer.from(JSON.stringify(h));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
  const start=Buffer.alloc(8);start.writeUInt32LE(0x48544c43,0);start.writeUInt32LE(text.length,4);return Buffer.concat([start,text,...parts.map(p=>p[1])]);
}
function body(k,{joints,weights,bones},shapes={}){
  const {count,triangles}=heads[k],index=Math.ceil(triangles*6/4)*4,after=index+count*8,fixed=after+[count*6,count,count,count,count*4,count,count*6,count*3].reduce((s,n)=>s+Math.ceil(n/4)*4,0);
  const own=Object.values(shapes).flatMap(({position,normal})=>[padded(Int16Array.from(position,v=>Math.round(v*16000))),padded(Int8Array.from(normal,v=>Math.round(clamp(v*63,-127,127))))]);
  return[{...heads[k],bones,poses:Object.keys(shapes)},Buffer.concat([bodies[k].subarray(0,index),padded(joints),padded(Uint8Array.from(weights,w=>Math.round(w*255))),bodies[k].subarray(after,fixed),...own])];
}
// ---- first how the cloth hangs, then its shapes with the arms up, worked out on the figure that wears it
const laid={},shared={};for(const name of ['tee','jacket']){const garment=garments[name];shared[name]=shares({...garment.geometry.attributes,garment});laid[name]=hang(garment,shared[name]);}
const file=shapes=>pack(heads.map((h,k)=>laid[h.name]?body(k,laid[h.name],shapes?.[h.name]):[h,bodies[k]]));
const plain=file();useMiloClothes(plain.buffer.slice(plain.byteOffset,plain.byteOffset+plain.byteLength));
const p=new Vector3(),n=new Vector3(),e=new Vector3(),f=new Vector3(),at=new Vector3(),triangle=new Triangle();
const dressed=character(),made={};
for(const name of ['tee','jacket']){
  const shapes={};
  const garment=garments[name],{position,normal,part,rim,region}=garment.geometry.attributes,{same,links,held,own}=shared[name],count=position.count,index=garment.geometry.index.array;
  const figure=dressed.userData,bones=figure.bodySkin.skeleton.bones,inverses=figure.bodySkin.skeleton.boneInverses,place=laid[name].bones.map(b=>bones.findIndex(o=>o.name===b)),M=Array.from({length:count},()=>new Matrix4()),one=new Matrix4();
  for(const [shape,[lift,plane,turned]]of Object.entries(SHAPES)){
    for(const {arm,side}of figure.arms){const way=new Vector3(side*Math.sin(lift*D)*Math.cos(plane*D),-Math.cos(lift*D),Math.sin(lift*D)*Math.sin(plane*D));arm.quaternion.copy(figure.chest.quaternion).multiply(swing.setFromUnitVectors(DOWN,way)).multiply(turn.setFromAxisAngle(UP,side*turned*D));}
    dressed.updateMatrixWorld(true);figure.bodySkin.skeleton.update();const taken=raisedArm(figure.chest,figure.arms[0].arm,figure.arms[0].side)[KINDS[shape]],before=Object.keys(shapes).map(k=>[shapes[k],raisedArm(figure.chest,figure.arms[0].arm,figure.arms[0].side)[KINDS[k]]]).filter(([,w])=>w>.01);
    const world=bones.map((b,j)=>new Matrix4().multiplyMatrices(b.matrixWorld,inverses[j]).elements);
    const Y=Array.from({length:count},(_,i)=>{const m=M[i].elements.fill(0);for(let k=0;k<4;k++){const w=laid[name].weights[i*4+k];if(w)for(let c=0;c<16;c++)m[c]+=w*world[place[laid[name].joints[i*4+k]]][c];}const q=new Vector3().fromBufferAttribute(position,i);for(const [{position:P},w]of before)q.set(q.x+w*P[i*3],q.y+w*P[i*3+1],q.z+w*P[i*3+2]);return q.applyMatrix4(M[i]);});
    // the skin as it lies then, all of it
    const body=figure.bodySkin,index2=body.userData.wholeBody.array,skinAt=Array.from({length:flesh.count},(_,i)=>flesh.getY(i)>1.08&&flesh.getY(i)<1.62?body.getVertexPosition(i,new Vector3()).applyMatrix4(body.matrixWorld):null),C=.03,cells=new Map(),tris=[];
    for(let t=0;t<index2.length;t+=3){const [a,b,c]=[skinAt[index2[t]],skinAt[index2[t+1]],skinAt[index2[t+2]]];if(!a||!b||!c)continue;const id=tris.push([a,b,c,new Vector3().subVectors(b,a).cross(e.subVectors(c,a)).normalize()])-1;p.copy(a).add(b).add(c).divideScalar(3);const k=key(Math.floor(p.x/C),Math.floor(p.y/C),Math.floor(p.z/C));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(id);}
    const out=(q,least)=>{let best=9,hit=null;const cx=Math.floor(q.x/C),cy=Math.floor(q.y/C),cz=Math.floor(q.z/C);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++)for(const id of cells.get(key(cx+a,cy+b,cz+c))??[]){const [u,v,w,face]=tris[id];triangle.set(u,v,w).closestPointToPoint(q,at);const d=at.distanceToSquared(q);if(d<best-1e-12){best=d;hit=[at.clone(),face];}}
      if(!hit)return 0;const far=e.subVectors(q,hit[0]).dot(hit[1]);if(far>=least)return 0;q.addScaledVector(hit[1],least-far);return least-far;};
    // where the cloth is drawn out or folded over: there, and round about, it is evened out
    const seeds=new Float32Array(count),bent=new Float32Array(count),faces=new Float32Array(count);
    for(let t=0;t<index.length;t+=3){const T=[index[t],index[t+1],index[t+2]];if(!T.every(i=>held[same[i]]&&!part.getX(i)))continue;n.subVectors(Y[T[1]],Y[T[0]]).cross(e.subVectors(Y[T[2]],Y[T[0]]));f.fromBufferAttribute(normal,T[0]).add(p.fromBufferAttribute(normal,T[1])).add(p.fromBufferAttribute(normal,T[2])).transformDirection(M[T[0]]);
      for(let k=0;k<3;k++){const a=T[k],b=T[(k+1)%3],was=p.fromBufferAttribute(position,a).distanceTo(at.fromBufferAttribute(position,b)),now=Y[a].distanceTo(Y[b]);if(was>.0015&&(now>1.45*was||now<.60*was)||n.dot(f)<.25*n.length())bent[same[a]]=bent[same[b]]=1;}}
    for(let r=0;r<7;r++){seeds.set(bent);for(let i=0;i<count;i++){if(same[i]!==i||!held[i])continue;let m=seeds[i],s=0;for(const j of links[i]){m=Math.max(m,seeds[j]*.9);s+=seeds[j];}bent[i]=r<4?m:.5*seeds[i]+.5*s/Math.max(1,links[i].size);}}
    const was=Y.map(v=>v.clone()),step=Y.map(v=>v.clone());let moved=0;
    for(let r=0;r<60;r++){
      for(let i=0;i<count;i++){if(same[i]!==i||!held[i]||part.getX(i)||!links[i].size)continue;const k=.5*bent[i]*smoothstep(rim.getX(i),.004,.030);step[i].copy(Y[i]);if(k<.001)continue;p.set(0,0,0);for(const j of links[i])p.add(Y[j]);step[i].lerp(p.divideScalar(links[i].size),k);}
      for(let i=0;i<count;i++)if(same[i]===i&&held[i]&&!part.getX(i))Y[i].copy(step[i]);
      if(r%6===5)for(let i=0;i<count;i++)if(same[i]===i&&held[i]&&!part.getX(i)&&Math.abs(position.getX(i))>.10)out(Y[i],APART);
    }
    // pushed out point by point it puckers: how far it was moved is evened out in turn with that
    for(let r=0;r<14;r++){
      for(let i=0;i<count;i++){if(same[i]!==i||!held[i]||part.getX(i)||!links[i].size)continue;p.set(0,0,0);for(const j of links[i])p.add(Y[j]).sub(was[j]);p.divideScalar(links[i].size);step[i].subVectors(Y[i],was[i]).lerp(p,.6).add(was[i]);}
      for(let i=0;i<count;i++)if(same[i]===i&&held[i]&&!part.getX(i))Y[i].copy(step[i]);
      if(r<10)for(let i=0;i<count;i++)if(same[i]===i&&held[i]&&!part.getX(i)&&Math.abs(position.getX(i))>.10&&rim.getX(i)>.004)out(Y[i],APART);
    }
    for(let i=0;i<count;i++)if(same[i]!==i)Y[i].copy(Y[same[i]]);
    // the turned-in hem goes with the cloth it is sewn to
    const outer=[];for(let i=0;i<count;i++)if(!part.getX(i)&&held[same[i]])outer.push(i);
    for(let i=0;i<count;i++){if(!part.getX(i)||!held[same[i]])continue;let best=9,j=-1;p.fromBufferAttribute(position,i);for(const o of outer){const d=(position.getX(o)-p.x)**2+(position.getY(o)-p.y)**2+(position.getZ(o)-p.z)**2;if(d<best){best=d;j=o;}}if(j>=0&&best<.0004)Y[i].copy(was[i]).add(e.subVectors(Y[j],was[j]));}
    const lit=Array.from({length:count},()=>new Vector3());for(let t=0;t<index.length;t+=3){const T=[index[t],index[t+1],index[t+2]];n.subVectors(Y[T[1]],Y[T[0]]).cross(e.subVectors(Y[T[2]],Y[T[0]]));for(const i of T)lit[same[i]].add(n);}
    const P=new Float32Array(count*3),N=new Float32Array(count*3),back=new Matrix4();
    for(let i=0;i<count;i++){
      if(!held[same[i]])continue;const share=smoothstep(Math.abs(position.getX(i)),.05,.10)/taken;back.copy(M[i]).invert();at.copy(Y[i]).applyMatrix4(back);p.fromBufferAttribute(position,i);for(const [{position:B},w]of before)p.set(p.x+w*B[i*3],p.y+w*B[i*3+1],p.z+w*B[i*3+2]);const d=at.distanceTo(p);if(d>.05)at.sub(p).multiplyScalar(.05/d).add(p);
      moved=Math.max(moved,Math.min(d,.05));for(let c=0;c<3;c++)P[i*3+c]=(at.getComponent(c)-p.getComponent(c))*share;
      f.fromBufferAttribute(normal,i);n.copy(lit[same[i]]).normalize().transformDirection(back);if(part.getX(i))continue;
      const off=1-smoothstep(n.dot(f),.55,.92);for(let c=0;c<3;c++)N[i*3+c]=(n.getComponent(c)-f.getComponent(c))*off*share;
    }
    shapes[shape]={position:P,normal:N};console.log(name,shape,'taken',taken.toFixed(2),'points evened out',bent.reduce((s,v)=>s+(v>.1),0),'moved by up to',(moved*1000).toFixed(0),'mm');
  }
  made[name]=shapes;
}
const whole2=file(made);fs.writeFileSync(to,whole2);console.log('written',to,whole2.length);process.exit(0);
