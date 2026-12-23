import * as THREE from 'three';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

// Trim only the two low outer nape corners. Interpolate the cut through cards
// rather than deleting entire triangles, keeping their texture coordinates.
export function trimSuppliedNape(source){
  const attrs=['position','normal','uv'],arrays=Object.fromEntries(attrs.map(a=>[a,[]]));
  const vertex=i=>Object.fromEntries(attrs.map(a=>{const attr=source.attributes[a];return[a,Array.from(attr.array.slice(i*attr.itemSize,(i+1)*attr.itemSize))];}));
  const signed=v=>{
    const [x,y]=v.position;
    const side=THREE.MathUtils.smoothstep(Math.abs(x+.11),.65,1.20);
    return y-(-.65+1.35*side);
  };
  const blend=(a,b,t)=>Object.fromEntries(attrs.map(k=>[k,a[k].map((n,i)=>THREE.MathUtils.lerp(n,b[k][i],t))]));
  const indices=source.index.array;
  for(let i=0;i<indices.length;i+=3){
    const triangle=[vertex(indices[i]),vertex(indices[i+1]),vertex(indices[i+2])],polygon=[];
    for(let j=0;j<3;j++){
      const a=triangle[j],b=triangle[(j+1)%3],da=signed(a),db=signed(b);
      if(da>=0)polygon.push(a);
      if((da>=0)!==(db>=0)){
        let lo=0,hi=1;
        for(let step=0;step<24;step++){
          const t=(lo+hi)/2;
          if((signed(blend(a,b,t))>=0)===(da>=0))lo=t;else hi=t;
        }
        polygon.push(blend(a,b,(lo+hi)/2));
      }
    }
    for(let j=1;j<polygon.length-1;j++)for(const v of [polygon[0],polygon[j],polygon[j+1]])for(const k of attrs)arrays[k].push(...v[k]);
  }
  const expanded=new THREE.BufferGeometry();
  for(const k of attrs)expanded.setAttribute(k,new THREE.Float32BufferAttribute(arrays[k],k==='uv'?2:3));
  const result=mergeVertices(expanded,1e-6);expanded.dispose();result.normalizeNormals();return result;
}
