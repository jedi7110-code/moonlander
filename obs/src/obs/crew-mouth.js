import {MathUtils} from 'three';

// What a mouth needs to be seen speaking, worked out from a crew head as it is loaded (units of the head, 55 mm).
// The scan's mouth is shut: its opening has to be given corners, a dark inside and teeth where the lips part.
const {smoothstep,lerp}=MathUtils;
const REACH={x:1.0,y:.55,back:2.1};

// How far the middle of the lower lip drops; the beard, which has no lip of its own, is given the face's.
export function lipDrop(position,jaw,[mx,my,mz]){
  let full=0;
  for(let i=0;i<position.length;i+=3)if(Math.abs(position[i]-mx)<.1&&Math.abs(position[i+1]-my)<.15&&position[i+2]>mz-.2)full=Math.min(full,jaw[i+1]);
  return full;
}
// How the points move when the jaw drops: the lips part in the shape of a lens, not of a letter box. The corners stay
// joined, half way down; between them the lower lip goes all the way. dense: three numbers a point, changed in place.
export function lensOpening(position,jaw,mouth,full=lipDrop(position,jaw,mouth)){
  const [mx,my,mz]=mouth;
  const corner=.40*full;
  for(let i=0;i<position.length;i+=3){
    const x=Math.abs(position[i]-mx),y=position[i+1]-my;
    if(position[i+2]<mz-.7||x>REACH.x||Math.abs(y)>REACH.y)continue;
    const lens=(1-smoothstep(x,.10,.56))**.8,near=Math.exp(-((y/.17)**2))*(1-smoothstep(x,.60,REACH.x)),before=jaw[i+1];
    const after=lerp(before,lerp(corner,before,lens),near);
    jaw[i+2]+=(after-before)*.33;jaw[i+1]=after;
  }
  return jaw;
}

// 0 on the face, up to 1 inside the mouth: how far a point lies behind the lips. Those points have some of the face
// in front of them.
export function insideMouth(position,normal,index,[mx,my,mz]){
  const inside=new Float32Array(position.length/3),near=[],faces=[];
  const here=i=>Math.abs(position[i*3]-mx)<1.25&&position[i*3+1]-my<.27&&my-position[i*3+1]<.45&&position[i*3+2]>mz-REACH.back; // (not as high as the nostrils)
  // (at the sides only what faces inwards: the angle of the jaw lies behind the cheeks as well)
  const outer=i=>Math.abs(position[i*3]-mx)>.60&&normal[i*3]*Math.sign(position[i*3]-mx)>0;
  for(let i=0;i<inside.length;i++)if(here(i)&&!outer(i))near.push(i);
  // (sorted into strips by height, so that a point is held only against the faces it can lie behind)
  const strips=new Map(),strip=y=>Math.floor(y/.04);
  for(let t=0;t<index.length;t+=3){
    const tri=[index[t],index[t+1],index[t+2]];if(!tri.every(here))continue;
    const [a,b,c]=tri.map(i=>i*3),area=(position[b]-position[a])*(position[c+1]-position[a+1])-(position[c]-position[a])*(position[b+1]-position[a+1]);
    if(area<=1e-9)continue; // (faces that look forward)
    const ys=[a,b,c].map(k=>position[k+1]);faces.push([a,b,c,area]);
    for(let s=strip(Math.min(...ys));s<=strip(Math.max(...ys));s++)(strips.get(s)??strips.set(s,[]).get(s)).push(faces.length-1);
  }
  for(const i of near){
    const x=position[i*3],y=position[i*3+1],z=position[i*3+2];let front=0;
    for(const f of strips.get(strip(y))??[]){
      const [a,b,c,area]=faces[f];
      const u=((x-position[a])*(position[c+1]-position[a+1])-(position[c]-position[a])*(y-position[a+1]))/area;
      const v=((position[b]-position[a])*(y-position[a+1])-(x-position[a])*(position[b+1]-position[a+1]))/area;
      if(u<0||v<0||u+v>1)continue;
      front=Math.max(front,position[a+2]+u*(position[b+2]-position[a+2])+v*(position[c+2]-position[a+2])-z);
    }
    inside[i]=smoothstep(front,.02,.16);
  }
  return inside;
}

// The upper teeth show a little below the upper lip when it parts from the lower one: how far to move the rows.
export function teethDrop({position,jaw},[,my]){
  let edge=Infinity;for(let i=0;i<position.length;i+=3)if(!jaw[i+1])edge=Math.min(edge,position[i+1]);
  return my-.045-edge;
}
