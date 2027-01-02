import {Float32BufferAttribute,MathUtils,Matrix4,Quaternion,Vector3} from 'three';

export const MILO_NECK_PROTRACTION=.028;
const collarHeight=-1.35;
const slope=(value,low,high)=>{const t=MathUtils.clamp((value-low)/(high-low),0,1);return 6*t*(1-t)/(high-low);};

export function attachMiloNeck(root){
  const {head}=root.userData,mesh=head.getObjectByName('Milo scanned head');
  if(!mesh)return;
  const geometry=mesh.geometry,{position,normal}=geometry.attributes;
  const offsets=new Float32Array(position.count*3),normals=new Float32Array(position.count*3),vertices=[],shared=new Map();
  const travel=MILO_NECK_PROTRACTION/head.scale.z;
  // (the jaw, told from the nape by its depth, goes with the skull wherever that is set)
  const set=((head.userData.faceForward??.025)-.025)/head.scale.z;
  const heights=root.userData.spine?.levels??[1.38,1.56],low=heights.at(-2),high=heights.at(-1);
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),z=position.getZ(i),front=MathUtils.smoothstep(z-set,.5,1.6);
    const back=MathUtils.smoothstep(y,collarHeight,.7),jaw=MathUtils.smoothstep(y,collarHeight,-.3);
    const anchor=1-MathUtils.lerp(back,jaw,front);
    offsets[i*3+2]=-travel*anchor;
    // The lower neck cancels the skull translation completely. The changing
    // blend above it bends the neck while leaving the face rigid.
    const dy=travel*MathUtils.lerp(slope(y,collarHeight,.7),slope(y,collarHeight,-.3),front);
    const dz=travel*(jaw-back)*slope(z-set,.5,1.6);
    if(anchor>0){
      const bodyY=head.position.y+y*head.scale.y;
      const key=[position.getX(i),y,z,normal.getX(i),normal.getY(i),normal.getZ(i)].join(',');
      let vertex=shared.get(key);
      if(!vertex){
        vertex={i,indices:[],anchor,spineMix:MathUtils.clamp((bodyY-low)/(high-low),0,1)};
        vertices.push(vertex);shared.set(key,vertex);
      }
      vertex.indices.push(i);
    }
    const nx=normal.getX(i),nz=normal.getZ(i)/(1+dz),ny=normal.getY(i)-dy*nz;
    const length=Math.hypot(nx,ny,nz)||1;
    normals.set([nx/length-normal.getX(i),ny/length-normal.getY(i),nz/length-normal.getZ(i)],i*3);
  }
  const offset=new Float32BufferAttribute(offsets,3);offset.name='Neck root anchor';
  // After the face's own shapes, the lids and the jaw.
  const shapes=geometry.morphAttributes,own=(shapes.position??=[]).length,held=mesh.morphTargetInfluences?.slice(0,own)??[];
  geometry.morphTargetsRelative=true;
  shapes.position.push(offset);(shapes.normal??=[]).push(new Float32BufferAttribute(normals,3));
  mesh.updateMorphTargets();held.forEach((v,i)=>{mesh.morphTargetInfluences[i]=v;});geometry.computeBoundingBox();geometry.computeBoundingSphere();
  // The triangles of the neck, by corner, and which neck point each corner is (-1: the rigid face).
  const point=new Int32Array(position.count).fill(-1);vertices.forEach(({indices},v)=>{for(const i of indices)point[i]=v;});
  const corners=[],index=geometry.index?.array??Uint32Array.from({length:position.count},(_,i)=>i);
  for(let t=0;t<index.length;t+=3)if(point[index[t]]>=0||point[index[t+1]]>=0||point[index[t+2]]>=0)corners.push(index[t],index[t+1],index[t+2]);
  const surface={corners:Uint32Array.from(corners),shared:Int32Array.from(corners,i=>point[i]),sums:new Float32Array(vertices.length*3)};
  // Bounds that hold the neck however he turns; the skull itself never changes.
  geometry.computeBoundingBox();geometry.boundingBox.expandByScalar(1.2);geometry.computeBoundingSphere();geometry.boundingSphere.radius+=1.2;
  head.updateMatrix();
  root.userData.neckProtraction={mesh,surface,shape:own,vertices,restPosition:position.array.slice(),restNormal:normal.array.slice(),
    restMatrix:head.matrix.clone(),weight:0,deformed:false};
}

// Interpolate the neck's rotation, not the positions of opposite sides of a
// twisted tube. Keep each cross-section's radius while its centre follows the
// bend. At the collar this still matches the shirt's two spine transforms.
// (Written out in numbers: it runs over 2800 points in every frame his head turns.)
function bendNeck(fit,lower,upper,position,normal){
  const translation=new Vector3(),scale=new Vector3(),lo=new Quaternion(),hi=new Quaternion();
  lower.decompose(translation,lo,scale);upper.decompose(translation,hi,scale);if(lo.dot(hi)<0)hi.set(-hi.x,-hi.y,-hi.z,-hi.w);
  const L=lower.elements,U=upper.elements,P=fit.restPosition,out=position.array,outN=normal.array,{sin,acos,sqrt}=Math;
  for(const {i,indices,anchor,spineMix:m}of fit.vertices){
    const x=P[i*3],y=P[i*3+1],z=P[i*3+2],w=1-m;
    // the rotation at this height, and the share of it this point takes
    let qx=lo.x*w+hi.x*m,qy=lo.y*w+hi.y*m,qz=lo.z*w+hi.z*m,qw=lo.w*w+hi.w*m,l=1/sqrt(qx*qx+qy*qy+qz*qz+qw*qw);if(qw<0)l=-l;qx*=l;qy*=l;qz*=l;qw*=l;
    const half=acos(qw>1?1:qw),s0=sin(half),k=s0<1e-6?anchor:sin(half*anchor)/s0,px=qx*k,py=qy*k,pz=qz*k,pw=s0<1e-6?1:sin(half*(1-anchor))/s0+qw*k;
    // the middle of the neck at this height
    const cx=((L[4]*y+L[12])*w+(U[4]*y+U[12])*m)*anchor,cy=y+((L[5]*y+L[13])*w+(U[5]*y+U[13])*m-y)*anchor,cz=((L[6]*y+L[14])*w+(U[6]*y+U[14])*m)*anchor;
    // the way out from it, stretched as the shirt is
    let ox=(L[0]*x+L[8]*z)*w+(U[0]*x+U[8]*z)*m,oy=(L[1]*x+L[9]*z)*w+(U[1]*x+U[9]*z)*m,oz=(L[2]*x+L[10]*z)*w+(U[2]*x+U[10]*z)*m;
    let tx=2*(-qy*oz+qz*oy),ty=2*(-qz*ox+qx*oz),tz=2*(-qx*oy+qy*ox);
    const rx=ox+qw*tx-qy*tz+qz*ty,ry=oy+qw*ty-qz*tx+qx*tz,rz=oz+qw*tz-qx*ty+qy*tx;
    ox=x+(rx-x)*anchor;oy=ry*anchor;oz=z+(rz-z)*anchor;
    tx=2*(py*oz-pz*oy);ty=2*(pz*ox-px*oz);tz=2*(px*oy-py*ox);
    const vx=cx+ox+pw*tx+py*tz-pz*ty,vy=cy+oy+pw*ty+pz*tx-px*tz,vz=cz+oz+pw*tz+px*ty-py*tx;
    for(const index of indices){const j=index*3;out[j]=vx;out[j+1]=vy;out[j+2]=vz;}
  }
  // Light follows the bent surface itself.
  const {corners,shared,sums}=fit.surface;sums.fill(0);
  for(let t=0;t<corners.length;t+=3){
    const a=corners[t]*3,b=corners[t+1]*3,c=corners[t+2]*3,ux=out[c]-out[b],uy=out[c+1]-out[b+1],uz=out[c+2]-out[b+2],vx=out[a]-out[b],vy=out[a+1]-out[b+1],vz=out[a+2]-out[b+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    for(let k=0;k<3;k++){const v=shared[t+k]*3;if(v>=0){sums[v]+=nx;sums[v+1]+=ny;sums[v+2]+=nz;}}
  }
  fit.vertices.forEach(({indices},v)=>{
    const x=sums[v*3],y=sums[v*3+1],z=sums[v*3+2],l=1/(sqrt(x*x+y*y+z*z)||1);
    for(const index of indices){const j=index*3;outN[j]=x*l;outN[j+1]=y*l;outN[j+2]=z*l;}
  });
}

export function setMiloNeckProtraction(root,weight){
  const fit=root.userData.neckProtraction;
  if(fit){fit.mesh.morphTargetInfluences[fit.shape]=weight;fit.weight=weight;}
}

const REST=new Matrix4().elements;
// Within a third of a millimetre and a fifth of a degree (the matrices are in the head's own units).
function nearRest({elements}){for(let i=0;i<16;i++)if(Math.abs(elements[i]-REST[i])>(i>11?.006:.0035))return false;return true;}
// The lower scan belongs to the collar; the upper scan belongs to the skull.
// Use the same two upper spine transforms and height weights as the shirt so
// looking ahead during a deep reach cannot pull the neck out of the shoulders.
// (attached: false lets a head go that has left its trunk, as in the change)
export function updateMiloNeck(root,{attached=true}={}){
  const {head,spine,spineCurve,neckProtraction:fit,neckUnseen}=root.userData;if(!fit||neckUnseen)return; // (unseen: from so far that it is less than a point of the picture, on a phone: view.js)
  const {position,normal}=fit.mesh.geometry.attributes;
  if((!spineCurve&&!attached)||!spine){
    if(!fit.deformed)return;
    position.array.set(fit.restPosition);normal.array.set(fit.restNormal);
    fit.deformed=false;fit.lastLower=null;fit.lastUpper=null;
  }else{
    head.updateMatrix();
    const inverse=head.matrix.clone();
    // The static protraction morph already compensates this forward motion.
    inverse.elements[14]-=MILO_NECK_PROTRACTION*fit.weight;inverse.invert();
    const transforms=spine.drivers.slice(-2).map(bone=>{bone.updateMatrix();return new Matrix4().multiplyMatrices(inverse,bone.matrix).multiply(fit.restMatrix);});
    const [lower,upper]=transforms;
    // Looking straight ahead from an upright trunk the neck is simply as it was modelled.
    if(nearRest(lower)&&nearRest(upper)){
      if(!fit.deformed)return;
      position.array.set(fit.restPosition);normal.array.set(fit.restNormal);fit.deformed=false;fit.lastLower=null;fit.lastUpper=null;
      position.needsUpdate=true;normal.needsUpdate=true;return;
    }
    if(fit.lastLower?.equals(lower)&&fit.lastUpper?.equals(upper))return;
    fit.lastLower=lower;fit.lastUpper=upper;
    bendNeck(fit,lower,upper,position,normal);
    fit.deformed=true;
  }
  position.needsUpdate=true;normal.needsUpdate=true;
}
