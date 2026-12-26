// Do two shapes go through each other? Triangle by triangle, in metres.
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Does the edge a-b go through the triangle t?
function pierces(a,b,t){
  const way=sub(b,a),u=sub(t[1],t[0]),v=sub(t[2],t[0]),p=cross(way,v),det=dot(u,p);if(Math.abs(det)<1e-14)return false;
  const s=sub(a,t[0]),x=dot(s,p)/det;if(x<0||x>1)return false;
  const q=cross(s,u),y=dot(way,q)/det;if(y<0||x+y>1)return false;
  const at=dot(v,q)/det;return at>0&&at<1;
}
export const crossing=(s,t)=>[0,1,2].some(k=>pierces(s[k],s[(k+1)%3],t)||pierces(t[k],t[(k+1)%3],s));
export const box=points=>[0,1,2].map(k=>[Math.min(...points.map(p=>p[k])),Math.max(...points.map(p=>p[k]))]); export const meet=(a,b)=>a.every(([lo,hi],k)=>lo<=b[k][1]&&hi>=b[k][0]);
// A body's triangles by the parts they belong to: joined where they share a point.
export function parts(pieces){
  const ids=new Map(),parent=[],place=[],tris=[],find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;};
  for(const {geometry,centre,scale}of pieces){
    const {position}=geometry.attributes,{index}=geometry,own=[];
    for(let i=0;i<position.count;i++){
      const p=[0,1,2].map(k=>position.getComponent(i,k)*scale+centre[k]),key=p.map(v=>Math.round(v*5e3)).join();
      if(!ids.has(key)){ids.set(key,parent.length);parent.push(parent.length);place.push(p);}
      own.push(ids.get(key));
    }
    for(let i=0;i<index.count;i+=3){const t=[0,1,2].map(k=>own[index.getX(i+k)]);tris.push(t);parent[find(t[1])]=find(t[0]);parent[find(t[2])]=find(t[0]);}
  }
  const out=new Map();
  for(const t of tris){const k=find(t[0]);if(!out.has(k))out.set(k,{tris:[],points:new Set()});const part=out.get(k);part.tris.push(t.map(i=>place[i]));t.forEach(i=>part.points.add(i));}
  return [...out.values()].map(({tris:list,points})=>({tris:list,count:points.size}));
}
// The first place where a triangle of `some` cuts one of `others`, looked up in cells of 2 cm.
export function firstCut(some,others){
  const cells=new Map(),size=.02,room=[0,1,2].map(()=>[Infinity,-Infinity]);
  const own=some.map(t=>({t,b:box(t)}));for(const {b}of own)b.forEach(([lo,hi],k)=>{room[k][0]=Math.min(room[k][0],lo);room[k][1]=Math.max(room[k][1],hi);});
  const each=(b,visit)=>{
    const [x,y,z]=b.map(([lo,hi],k)=>[Math.max(lo,room[k][0]),Math.min(hi,room[k][1])].map(v=>Math.floor(v/size)));
    for(let i=x[0];i<=x[1];i++)for(let j=y[0];j<=y[1];j++)for(let k=z[0];k<=z[1];k++)if(visit((i+4096)*67108864+(j+4096)*8192+k+4096))return true;return false;
  };
  for(const o of own)each(o.b,key=>{if(!cells.has(key))cells.set(key,[]);cells.get(key).push(o);});
  for(const t of others){
    const b=box(t);if(!meet(b,room))continue;let found=null;
    if(each(b,key=>{for(const o of cells.get(key)??[])if(meet(o.b,b)&&crossing(o.t,t)){found=[o.t,t];return true;}return false;}))return found;
  }
  return null;
}
