// The hands of a man sitting with his hands on his thighs: how they have to lie so that the cloth carries them.
// For Milo and Curtis, both hands, it lays the palm to the slope of the thigh and closes each finger until it touches.
//   node studies/lap-hands-fit.mjs            what fits, and how far every part of the hand is off the cloth
//   node studies/lap-hands-fit.mjs --check    only the gaps of the hands as the cabin poses them
import {readFile} from 'node:fs/promises';
import {Matrix4,MathUtils,MeshStandardMaterial,Quaternion,Vector3,Euler} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {applyThighHands} from '../src/obs/seated-pose.js';
import {createHeldHandGeometry,poseHeldHand} from '../src/obs/held-hand.js';
import {wearClothes,posedPoints,trianglesOf} from '../tests/support/clothes.js';

wearClothes();
await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
const materials=()=>new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()});
export const PARTS=['palm',...['little','ring','middle','index','thumb'].flatMap(f=>[1,2,3].map(j=>f+j))];
const STEP=.002,NX=130,NY=260,X0=-.13,Y0=-.46;
export function seat(who,pose){
  const root=createMilo(materials(),undefined,who==='curtis'?{build:{lean:true}}:undefined);
  const sit={action:'lounge',moving:false,climbing:false,time:4.85};
  if(pose==='talk')animateMilo(root,{...sit,leisure:'conversation',conversation:{age:who==='curtis'?0:4.85,weight:1,role:who}});
  else{animateMilo(root,sit);for(const {arm,elbow,hand,side}of root.userData.arms){arm.rotation.set(-.15,0,side*.08);elbow.rotation.set(-.65,0,0);hand.rotation.set(.12,side*Math.PI/2,0);}applyThighHands(root,1);root.userData.updateWristTwists?.();}
  root.updateMatrixWorld(true);return root;
}
// How high the cloth stands over the thigh bone, in the thigh's own frame.
export function clothOver(root,rig){
  const {trousers}=root.userData.clothes,thigh=root.userData.legs.find(l=>l.side===rig.side).leg,into=thigh.matrixWorld.clone().invert(),points=posedPoints(trousers).map(p=>p.applyMatrix4(into));
  const high=new Float32Array(NX*NY).fill(-1);
  for(const [i,j,k]of trianglesOf(trousers)){
    const a=points[i],b=points[j],c=points[k];if(Math.max(a.z,b.z,c.z)<0)continue;
    const d=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);if(Math.abs(d)<1e-12)continue;
    const x0=Math.max(0,Math.ceil((Math.min(a.x,b.x,c.x)-X0)/STEP)),x1=Math.min(NX-1,Math.floor((Math.max(a.x,b.x,c.x)-X0)/STEP)),y0=Math.max(0,Math.ceil((Math.min(a.y,b.y,c.y)-Y0)/STEP)),y1=Math.min(NY-1,Math.floor((Math.max(a.y,b.y,c.y)-Y0)/STEP));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const px=X0+x*STEP,py=Y0+y*STEP,v=((px-a.x)*(c.y-a.y)-(c.x-a.x)*(py-a.y))/d,w=((b.x-a.x)*(py-a.y)-(px-a.x)*(b.y-a.y))/d;
      if(v<-1e-6||w<-1e-6||v+w>1+1e-6)continue;const z=a.z+v*(b.z-a.z)+w*(c.z-a.z),n=y*NX+x;if(z>high[n])high[n]=z;
    }
  }
  return p=>{const x=Math.round((p.x-X0)/STEP),y=Math.round((p.y-Y0)/STEP);return x<0||y<0||x>=NX||y>=NY?-1:high[y*NX+x];};
}
// The points of the hand, by its parts; posed(fingers) gives them in the hand's own frame.
export function handOf(root,rig){
  const skin=root.userData.bodySkin,held=root.userData.lapFit??=createHeldHandGeometry(skin),{position,armRegion,skinIndex,skinWeight}=held.attributes,{bones,boneInverses}=skin.skeleton,prefix=rig.side<0?'L':'R';
  const names=['hand',...[0,1,2,3,'thumb'].flatMap(k=>[0,1,2].map(j=>`held ${typeof k==='number'?'finger'+k:k} ${j}`))].map((n,i)=>bones.findIndex(b=>b.name===(i?`Milo skin ${prefix} ${n}`:`Milo skin ${prefix}_hand`)));
  const part=new Map(names.map((b,i)=>[b,i===0?0:i>12?i:1+((rig.side<0?Math.floor((i-1)/3):3-Math.floor((i-1)/3))*3)+(i-1)%3])),points=[];
  for(let i=0;i<position.count;i++){
    if(armRegion.getX(i)<=.95||position.getY(i)>.914||Math.sign(position.getX(i))!==rig.side)continue;
    const own=[0,1,2,3].map(k=>[skinIndex.array[i*4+k],skinWeight.array[i*4+k]]).filter(([b,w])=>w>0);if(!own.every(([b])=>part.has(b)))continue;
    points.push({p:new Vector3().fromBufferAttribute(position,i),own,part:part.get(own.reduce((a,b)=>b[1]>a[1]?b:a)[0])});
  }
  return pose=>{
    poseHeldHand(rig,pose);rig.hand.updateWorldMatrix(true,true);const back=rig.hand.matrixWorld.clone().invert(),m=new Map();
    for(const b of part.keys())m.set(b,back.clone().multiply(bones[b].matrixWorld).multiply(boneInverses[b]));
    return points.map(({p,own,part})=>{const out=new Vector3(),t=new Vector3();for(const [b,w]of own)out.addScaledVector(t.copy(p).applyMatrix4(m.get(b)),w);return{p:out,part};});
  };
}
export const place=(at,turn,scale)=>new Matrix4().compose(at,turn,scale);
export function gaps(points,m,cloth,parts=null){
  const least=new Float32Array(16).fill(9),t=new Vector3();
  for(const {p,part}of points){if(parts&&!parts.includes(part))continue;t.copy(p).applyMatrix4(m);const z=cloth(t);if(z<0)continue;least[part]=Math.min(least[part],t.z-z);}
  return least;
}
const mm=v=>v>1?'  --':(v*1000).toFixed(0).padStart(4);
export const report=least=>`palm${mm(least[0])}  `+['little','ring','middle','index','thumb'].map((f,k)=>f+[1,2,3].map(j=>mm(least[k*3+j])).join('')).join('  ');
if(process.argv[1]?.endsWith('lap-hands-fit.mjs')){
  const check=process.argv.includes('--check');
  const cases=[];
  for(const who of ['milo','curtis'])for(const pose of ['talk','alone']){
    const root=seat(who,pose);
    for(const rig of root.userData.arms){
      const cloth=clothOver(root,rig),thigh=root.userData.legs.find(l=>l.side===rig.side).leg,into=thigh.matrixWorld.clone().invert(),name=`${who} ${pose} ${rig.side<0?'right':'left '}`;
      if(check){
        // the skin as it is drawn, with whatever shapes are laid on it
        const drawn=posedPoints(root.userData.bodySkin),skin=root.userData.bodySkin,hand=handOf(root,rig),{position,armRegion}=skin.geometry.attributes,held=root.userData.lapFit.attributes,least=new Float32Array(16).fill(9),{bones}=skin.skeleton;
        const label=i=>{let b=0,w=-1;for(let k=0;k<4;k++)if(held.skinWeight.array[i*4+k]>w){w=held.skinWeight.array[i*4+k];b=held.skinIndex.array[i*4+k];}const n=bones[b].name,f=n.match(/held finger(\d) (\d)/),t=n.match(/held thumb (\d)/);return f?1+(rig.side<0?+f[1]:3-f[1])*3+ +f[2]:t?13+ +t[1]:0;};
        for(let i=0;i<position.count;i++){if(armRegion.getX(i)<=.95||position.getY(i)>.914||Math.sign(position.getX(i))!==rig.side)continue;const p=drawn[i].clone().applyMatrix4(into),z=cloth(p);if(z>=0)least[label(i)]=Math.min(least[label(i)],p.z-z);}
        console.log(name,report(least));continue;
      }
      if(who!=='milo'||pose!=='talk')continue;                      // (both men have the same legs, hands and trousers)
      const hand=handOf(root,rig),s=rig.hand.scale,e=new Euler(),r=new Quaternion(),t=new Vector3(),least=(points,m)=>{let low=9;for(const {p}of points){t.copy(p).applyMatrix4(m);const z=cloth(t);if(z>=0)low=Math.min(low,t.z-z);}return low;};
      const flat=()=>({fingers:[0,1,2,3].map(()=>[-.12,0,.06,.04]),thumb:[[0,0,0],[0],[0]]}),all=hand(flat()),bed=all.filter(v=>v.part===0);
      const curled=new Map(),curl=(f,a,b,c)=>{const key=[f,a,b,c].map(v=>Math.round(v*100)).join();let got=curled.get(key);if(!got){const pose=flat();pose.fingers[f]=[a,0,b,c];got=[1,2,3].map(()=>[]);for(const v of hand(pose))if(v.part>f*3&&v.part<=f*3+3)got[v.part-f*3-1].push(v);curled.set(key,got);}return got;};
      const D=.04,found=[];
      for(let x=-.02;x<=.021;x+=.01)for(let tip=.1;tip<=.56;tip+=.05)for(let lean=-.3;lean<=.41;lean+=.05){
        r.setFromEuler(e.set(tip,rig.side*lean,0,'YXZ'));let m=place(new Vector3(-rig.side*x,-.20,0),r,s),z=-least(bed,m);const fingers=[],off=[];let sunk=0;
        m=place(new Vector3(-rig.side*x,-.20,z),r,s);
        for(let f=0;f<4;f++){
          let a=-.12,b=.06,c=.04;const low=()=>curl(f,a,b,c).map(q=>least(q,m)),deep=Math.min(...low());if(deep<0)sunk=Math.max(sunk,-deep);
          while(a<.44&&Math.min(...curl(f,a+D,b,c).map(q=>least(q,m)))>0)a+=D;
          while(b<.60&&Math.min(...curl(f,a,b+D,c).slice(1).map(q=>least(q,m)))>0)b+=D;
          while(c<.36&&least(curl(f,a,b,c+D)[2],m)>0)c+=D;
          fingers.push([a,b,c]);off.push(...low());
        }
        const uneven=[1,2,3].reduce((n,f)=>n+Math.abs(fingers[f][0]-fingers[f-1][0])+Math.abs(fingers[f][1]-fingers[f-1][1]),0);
        const heel=new Map();for(const {p}of bed){t.copy(p).applyMatrix4(m);const h=cloth(t),key=Math.round(p.x/.015)+','+Math.round(p.y/.015);if(h>=0)heel.set(key,Math.min(heel.get(key)??9,t.z-h));}
        const under=[...heel.values()].sort((a,b)=>a-b).slice(0,Math.round(heel.size*.75)),palm=under.reduce((n,v)=>n+v,0)/under.length;
        const mean=off.reduce((n,v)=>n+Math.max(0,v),0)/12;
        found.push({score:mean+palm+sunk*3+uneven*.004,mean,palm,sunk,x,tip,lean,z,fingers,off});
      }
      found.sort((a,b)=>a.score-b.score);
      for(const b of found.slice(0,4))console.log(name,`x ${b.x.toFixed(2)} tip ${b.tip.toFixed(2)} lean ${b.lean.toFixed(2)} z ${b.z.toFixed(3)} | off: palm ${(b.palm*1000).toFixed(1)} fingers ${(b.mean*1000).toFixed(1)} sunk ${(b.sunk*1000).toFixed(1)} |`,b.fingers.map(f=>f.map(v=>v.toFixed(2)).join('/')).join('  '),'|',b.off.map(v=>(v*1000).toFixed(0)).join(' '));
      cases.push({name,rig,hand,cloth,s,bed});
    }
  }
  // One hand for both sides: the fingers a little apart, each closed until its end rests on the cloth of both thighs.
  if(cases.length){
    const SPREAD=[-.05,-.02,.00,.015],SINK=.0015,t=new Vector3(),r=new Quaternion(),e=new Euler();let best=null;
    const least=(points,m,cloth)=>{let low=9;for(const {p}of points){t.copy(p).applyMatrix4(m);const z=cloth(t);if(z>=0)low=Math.min(low,t.z-z);}return low;};
    for(const x of [-.01,0,.01,.02])for(const tip of [.28,.32,.36,.40])for(const lean of [.15,.20,.25,.30,.35]){
      const start=()=>({fingers:SPREAD.map(v=>[-.10,v,.08,.06]),thumb:[[-.2,0,0],[.04],[.08]]}),pose=start();
      let z=0;for(const c of cases)z=Math.max(z,-least(c.bed,place(new Vector3(-c.rig.side*x,-.20,0),r.setFromEuler(e.set(tip,c.rig.side*lean,0,'YXZ')),c.s),c.cloth));
      const ms=cases.map(c=>place(new Vector3(-c.rig.side*x,-.20,z-SINK),r.setFromEuler(e.set(tip,c.rig.side*lean,0,'YXZ')),c.s));
      const low=parts=>Math.min(...cases.map((c,i)=>least(c.hand(pose).filter(v=>parts.includes(v.part)),ms[i],c.cloth)));
      for(let f=0;f<5;f++)for(const [set,most,from]of f<4?[[v=>pose.fingers[f][0]=v,.4,-.10],[v=>pose.fingers[f][2]=v,.34,.08],[v=>pose.fingers[f][3]=v,.26,.06]]:[[v=>pose.thumb[0][0]=v,.5,-.2],[v=>pose.thumb[1][0]=v,.3,.04],[v=>pose.thumb[2][0]=v,.3,.08]]){
        const parts=[1,2,3].map(n=>f*3+n);let v=from;for(;v+.02<=most;v+=.02){set(v+.02);if(low(parts)<-.0005)break;}set(v);
      }
      const all=cases.map((c,i)=>gaps(c.hand(pose),ms[i],c.cloth)),score=all.reduce((n,g)=>n+[...g].slice(1).reduce((a,b)=>a+Math.abs(b),0),0)+[1,2,3].reduce((n,f)=>n+.09*Math.abs(pose.fingers[f][0]-pose.fingers[f-1][0]),0)+60*Math.max(0,...all.map(g=>-Math.min(...g)-.002));
      if(!best||score<best.score)best={score,x,tip,lean,z:z-SINK,pose:structuredClone(pose),all};
    }
    console.log(`BOTH x ${best.x} tip ${best.tip} lean ${best.lean} z ${best.z.toFixed(4)}`,JSON.stringify(best.pose,(k,v)=>typeof v==='number'?+v.toFixed(2):v));for(const g of best.all)console.log('  ',report(g));
  }
}
