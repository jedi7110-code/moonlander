import {BufferAttribute} from 'three';

// A look of worry and doubt for a crew head: the brows drawn together and their inner ends up, one a little higher than
// the other, the forehead bunched between them, the lids narrowed from below, the corners of the mouth down. One more
// shape for the skin, reckoned from where his eyes and mouth are, so that it fits whatever head he is given.
const MM=1/55; // (crew heads are in units of 55 mm)
const bell=(d,w)=>Math.exp(-((d/w)**2)),step=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function worryShape(position,eyes,[mx,my,mz]){
  const out=new Float32Array(position.length),middle=(eyes[0].centre[0]+eyes[1].centre[0])/2;
  for(let i=0;i<position.length;i+=3){
    const x=position[i],y=position[i+1],z=position[i+2],side=x<middle?-1:1,eye=eyes.find(e=>Math.sign(e.centre[0]-middle)===side),[ex,ey,ez]=eye.centre,front=step(ez-.05,ez+.22,z);
    if(!front)continue;
    const across=(x-ex)*side,up=y-ey; // out from his eye, and over it
    const brow=front*step(.13,.24,up)*(1-step(.55,.95,up)),inner=bell(across+.34,.24),outer=bell(across-.16,.30),higher=side>0?1.35:.75;
    const lid=front*bell(up+.22,.10)*bell(across,.34);
    const between=front*bell(x-middle,.17)*bell(up-.27,.20);
    const corner=step(mz-.75,mz-.25,z)*bell(Math.abs(x-mx)-.47,.13)*bell(y-my+.01,.12);
    out[i]=-side*MM*(3.4*brow*inner)*(1-between*.6)-side*MM*.6*corner;
    out[i+1]=MM*(brow*(2.9*inner*higher-1.7*outer*(side>0?.35:1.2))+1.5*lid-1.9*corner);
    out[i+2]=MM*(1.6*between+.9*brow*inner-.3*corner);
    if(Math.hypot(out[i],out[i+1],out[i+2])<.02*MM)out[i]=out[i+1]=out[i+2]=0; // (the far tails of the bells)
  }
  return out;
}
// Gives the head the shape, once, and returns how to wear it: 0 at ease, 1 fully.
export function giveWorry(head){
  const user=head?.userData,face=user?.face,geometry=face?.geometry;if(!geometry?.morphAttributes.position||!user.eyes||!user.mouth)return()=>{};
  const eyes=user.eyes.map(ball=>({centre:ball.position.toArray()})),mouth=user.mouth.clone().divideScalar(head.scale.x).toArray();
  const {position,normal}=geometry.morphAttributes;let at=position.findIndex(a=>a.name==='worry');
  if(at<0){
    const rest=geometry.attributes.position.array,shape=worryShape(rest,eyes,mouth);
    // How the light falls on it: the normals of the moved skin, less those of the skin at rest.
    const facing=p=>{const n=new Float32Array(p.length),index=geometry.index.array;for(let k=0;k<index.length;k+=3){
      const [a,b,c]=[index[k]*3,index[k+1]*3,index[k+2]*3],ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      for(const v of [a,b,c]){n[v]+=nx;n[v+1]+=ny;n[v+2]+=nz;}}
      for(let v=0;v<n.length;v+=3){const l=Math.hypot(n[v],n[v+1],n[v+2])||1;n[v]/=l;n[v+1]/=l;n[v+2]/=l;}return n;};
    const before=facing(rest),after=facing(rest.map((v,i)=>v+shape[i])),turned=after.map((v,i)=>shape[i-i%3]||shape[i-i%3+1]||shape[i-i%3+2]?v-before[i]:0);
    at=position.length;position.push(Object.assign(new BufferAttribute(shape,3),{name:'worry'}));normal?.push(new BufferAttribute(turned,3));
    // (his outline is drawn with the same list of weights: it is lengthened, not replaced)
    while(face.morphTargetInfluences.length<position.length)face.morphTargetInfluences.push(0);
    if(face.morphTargetDictionary)face.morphTargetDictionary.worry=at;
  }
  return amount=>{face.morphTargetInfluences[at]=amount;};
}
