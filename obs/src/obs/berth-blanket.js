// Milo's wool blanket, the one thing in the berth that moves. Blender's cloth has worked out both its ways, from the made
// bed to thrown open against the wall and from there over him as he lies (studies/bunk-recess/build/bedding.py);
// this plays them. `state`: 0 the made bed, 1 thrown open, 2 drawn over him to the waist.
import * as THREE from 'three';
import {createOwnPlateMaterial} from './cabin-plate.js';

let wool=null,loading=null;
export function parseBlanket(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,false)!==0x574f4f4c)throw new Error('Not a blanket file');
  const size=view.getUint32(4,true),spec=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)));
  const count=(spec.nu+1)*(spec.nv+1),steps=new Int16Array(buffer,8+size,spec.marks.length*count*3),moments=[];
  for(let f=0;f<spec.marks.length;f++){
    const points=new Float32Array(count*3),before=f?moments[f-1].whole:null,whole=new Int32Array(count*3);
    for(let c=0;c<3;c++)for(let i=0;i<count;i++){
      const at=i*3+c;whole[at]=(before?before[at]:0)+steps[(c*spec.marks.length+f)*count+i];points[at]=whole[at]*spec.scale;
    }
    moments.push({points,whole});
  }
  // where each point lies on the flat cloth, in metres
  const flat=Float32Array.from(new Int16Array(buffer,8+size+spec.marks.length*count*6,count*2),n=>n/8000);
  return{...spec,count,flat,moments:moments.map(m=>m.points)};
}
async function unpack(data){
  // A server may already have undone the compression.
  if(new DataView(data).getUint16(0,false)===0x1f8b)data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return parseBlanket(data);
}
export const useBlanket=async data=>{wool=await unpack(data instanceof ArrayBuffer?data:data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));};
export const blanketReady=()=>Boolean(wool);
export function loadBlanket({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`}={}){
  if(wool)return Promise.resolve();
  return loading??=fetch(base+'berth/blanket.bin').then(response=>{if(!response.ok)throw Object.assign(new Error('berth/blanket.bin could not be loaded'),{status:response.status});return response.arrayBuffer();})
    .then(useBlanket).catch(error=>{loading=null;throw error;});
}

// The two moments round a state and those beside them, with their shares: a smooth way through all of them.
function shares(state){
  const {marks}=wool,last=marks.length-1,s=Math.max(marks[0],Math.min(marks[last],state));
  let k=0;while(k<last-1&&marks[k+1]<=s)k++;
  const t=(s-marks[k])/(marks[k+1]-marks[k]),a=t*t,b=a*t;
  // (at the turning point between the two ways it lies still: nothing is carried over from one into the other)
  const still=marks[k]===1||k===0,rest=marks[k+1]===1||k+1===last,out=still?0:.5,into=rest?0:.5;
  const w1=2*b-3*a+1,w2=3*a-2*b,m1=(b-2*a+t)*out,m2=(b-a)*into;
  return[[Math.max(0,k-1),-m1],[k,w1-m2],[k+1,w2+m1],[Math.min(last,k+2),m2]].filter(([,w])=>w!==0);
}
export function blanketPoint(index,state,target){
  target.set(0,0,0);for(const [f,w]of shares(state)){const p=wool.moments[f];target.x+=p[index*3]*w;target.y+=p[index*3+1]*w;target.z+=p[index*3+2]*w;}
  return target;
}
// Where a hand has hold of it (false as long as there is no blanket): 'fold', 'wall' or 'front'.
export const blanketGrip=(key,state,target)=>wool?Boolean(blanketPoint(wool.grips[key],state,target)):false;

export function createBlanket(){
  if(!wool)return null;
  const {nu,nv,count,thick,tint,surface,uv,high,stripes,flat}=wool,quads=nu*nv,rim=2*(nu+nv),corners=(quads*2+rim)*4;
  const position=new Float32Array(corners*3),normal=new Float32Array(corners*3),sheet=new Float32Array(corners*2),colour=new Uint8Array(corners*4),finish=new Uint8Array(corners*4),index=new Uint16Array((quads*2+rim)*6);
  const at=(i,j)=>i*(nv+1)+j,places=new Uint16Array(quads*4);
  // (the weave: a metre of the cloth is a metre of the sheet it is drawn from, laid back and forth across its band)
  const across=z=>{const t=z*(uv[1][1]-uv[0][1])%(2*high);return uv[0][1]+(t<high?t:2*high-t);};
  for(let i=0,q=0;i<nu;i++)for(let j=0;j<nv;j++,q++){
    [[i,j],[i+1,j],[i+1,j+1],[i,j+1]].forEach(([a,b],k)=>{
      places[q*4+k]=at(a,b);
      for(const side of [0,1]){
        const c=(q*2+side)*4+k,hem=i===0,banded=side===0&&stripes.some(([from,to])=>i>=from&&i<to);
        sheet[c*2]=uv[0][0]+(uv[1][0]-uv[0][0])*flat[at(a,b)*2];sheet[c*2+1]=across(flat[at(a,b)*2+1]);
        colour.set(hem||banded?tint.stripe:side?tint.back:tint.top,c*4);finish.set(surface,c*4);
      }
    });
    const top=q*8,back=top+4;index.set([top,top+1,top+2,top,top+2,top+3,back,back+2,back+1,back,back+3,back+2],q*12);
  }
  // Its edge, all round: from each face to the one under it, or one would look in between them.
  const edge=[];for(let i=0;i<nu;i++)edge.push([i*nv,0,1],[i*nv+nv-1,2,3]);for(let j=0;j<nv;j++)edge.push([j,3,0],[(nu-1)*nv+j,1,2]);
  edge.forEach(([q,a,b],n)=>{
    const c=(quads*2+n)*4,from=[q*8+a,q*8+4+a,q*8+4+b,q*8+b];
    from.forEach((o,k)=>{for(let e=0;e<2;e++)sheet[(c+k)*2+e]=sheet[o*2+e];for(let e=0;e<4;e++){colour[(c+k)*4+e]=colour[(q*8+a)*4+e];finish[(c+k)*4+e]=finish[o*4+e];}});
    index.set([c,c+1,c+2,c,c+2,c+3],(quads*2+n)*6);edge[n]=from;
  });
  const geometry=new THREE.BufferGeometry(),set=(name,array,size,whole=false)=>{const attribute=new THREE.BufferAttribute(array,size,whole);geometry.setAttribute(name,attribute);return attribute;};
  const place=set('position',position,3).setUsage(THREE.DynamicDrawUsage),facing=set('normal',normal,3).setUsage(THREE.DynamicDrawUsage);// (its fourth number is how much it shines by itself: nothing)
  const relief=new Float32Array(corners*4),bumps=set('craftNormal',relief,4).setUsage(THREE.DynamicDrawUsage);
  set('uv',sheet,2);set('craftTint',colour,4,true);set('craftSurface',finish,4,true);geometry.setIndex(new THREE.BufferAttribute(index,1));
  geometry.boundingBox=new THREE.Box3(new THREE.Vector3(-.3,.3,-2.8),new THREE.Vector3(1.25,1.3,-1.5));geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  const mesh=new THREE.Mesh(geometry,createOwnPlateMaterial());mesh.name='Berth blanket';mesh.castShadow=false;mesh.userData.castShadow=false;mesh.receiveShadow=true;
  const middle=new Float32Array(count*3),out=new Float32Array(count*3);let shown=null;
  mesh.userData.points=middle;
  mesh.userData.setState=state=>{
    if(state===shown)return;shown=state;
    middle.fill(0);for(const [f,w]of shares(state)){const p=wool.moments[f];for(let i=0;i<middle.length;i++)middle[i]+=p[i]*w;}
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
      const a=at(Math.max(0,i-1),j)*3,b=at(Math.min(nu,i+1),j)*3,c=at(i,Math.max(0,j-1))*3,d=at(i,Math.min(nv,j+1))*3,o=at(i,j)*3;
      const ux=middle[b]-middle[a],uy=middle[b+1]-middle[a+1],uz=middle[b+2]-middle[a+2],vx=middle[d]-middle[c],vy=middle[d+1]-middle[c+1],vz=middle[d+2]-middle[c+2];
      const x=vz*uy-vy*uz,y=vx*uz-vz*ux,z=vy*ux-vx*uy,l=Math.hypot(x,y,z)||1;out[o]=x/l;out[o+1]=y/l;out[o+2]=z/l;
    }
    // Both its sides. Where it doubles back on itself a point's own direction says little about the face it is a corner
    // of: every corner goes to the side that face looks to, or the inside would show in dark flecks.
    for(let q=0;q<quads;q++){
      const a=places[q*4]*3,b=places[q*4+1]*3,c=places[q*4+2]*3,d=places[q*4+3]*3;
      const ex=middle[c]-middle[a],ey=middle[c+1]-middle[a+1],ez=middle[c+2]-middle[a+2],fx=middle[d]-middle[b],fy=middle[d+1]-middle[b+1],fz=middle[d+2]-middle[b+2];
      let nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx;const size=Math.hypot(nx,ny,nz)||1;nx/=size;ny/=size;nz/=size;
      for(let k=0;k<4;k++){
        // (and where the two hardly agree, in a sharp fold, the face has the say, and the wool is thinner there)
        const o=k===0?a:k===1?b:k===2?c:d,along=out[o]*nx+out[o+1]*ny+out[o+2]*nz,s=along>=0?1:-1,own=Math.min(1,Math.abs(along)*1.6);
        let x=out[o]*s*own+nx*(1-own),y=out[o+1]*s*own+ny*(1-own),z=out[o+2]*s*own+nz*(1-own);const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
        for(let side=1;side>-2;side-=2){
          const corner=(q*2+(side>0?0:1))*4+k,off=s*side*own*thick/2;
          for(let e=0;e<3;e++)position[corner*3+e]=middle[o+e]+out[o+e]*off;
          normal[corner*3]=relief[corner*4]=x*side;normal[corner*3+1]=relief[corner*4+1]=y*side;normal[corner*3+2]=relief[corner*4+2]=z*side;
        }
      }
    }
    for(let n=0;n<rim;n++){
      const c=(quads*2+n)*4,[a,b,,d]=edge[n],P=(o,e)=>position[o*3+e];
      for(let k=0;k<4;k++)for(let e=0;e<3;e++)position[(c+k)*3+e]=position[edge[n][k]*3+e];
      const ax=P(b,0)-P(a,0),ay=P(b,1)-P(a,1),az=P(b,2)-P(a,2),bx=P(d,0)-P(a,0),by=P(d,1)-P(a,1),bz=P(d,2)-P(a,2);
      const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,l=Math.hypot(x,y,z)||1;
      for(let k=0;k<4;k++){const n=(c+k)*3,r=(c+k)*4;normal[n]=relief[r]=x/l;normal[n+1]=relief[r+1]=y/l;normal[n+2]=relief[r+2]=z/l;}
    }
    place.needsUpdate=facing.needsUpdate=bumps.needsUpdate=true;
  };
  mesh.userData.setState(0);return mesh;
}
