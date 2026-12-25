// Baked pieces are one mesh each, so coplanar-surfaces.js (mesh against mesh) says nothing about them. Here a piece is
// looked at from straight ahead, dot by dot: where two parallel faces of different colours lie less than NEAR apart,
// nothing decides which of them is seen and the picture flickers.
const CELL=.004,NEAR=.0004,TINT=.06;
const VIEWS={front:[0,1,2,1],back:[0,1,2,-1],top:[2,0,1,1],right:[1,2,0,1],left:[1,2,0,-1]};

function trianglesFacing(pieces,[u,v,n,sign]){
  const found=[];
  for(const {geometry,centre,scale}of pieces){
    const {position,craftTint}=geometry.attributes,{index}=geometry;
    const corner=i=>[0,1,2].map(k=>position.getComponent(i,k)*scale+centre[k]);
    for(let i=0;i<index.count;i+=3){
      const ids=[0,1,2].map(k=>index.getX(i+k)),[a,b,c]=ids.map(corner),area=(b[u]-a[u])*(c[v]-a[v])-(b[v]-a[v])*(c[u]-a[u]);
      if(area*sign<=1e-9)continue;
      const s=b.map((q,k)=>q-a[k]),t=c.map((q,k)=>q-a[k]),normal=[s[1]*t[2]-s[2]*t[1],s[2]*t[0]-s[0]*t[2],s[0]*t[1]-s[1]*t[0]],length=Math.hypot(...normal);
      found.push({a,b,c,area,normal:normal.map(q=>q/length),tint:[0,1,2].map(k=>ids.reduce((sum,id)=>sum+craftTint.getComponent(id,k),0)/3),depth:q=>q[n]*sign});
    }
  }
  return found;
}
// Doubled area of a piece in cm², seen from each side: [{view, cm2, at}].
export function doubledFaces(pieces,least=8){
  const out=[];
  for(const [view,axes]of Object.entries(VIEWS)){
    const [u,v]=axes,faces=trianglesFacing(pieces,axes);if(!faces.length)continue;
    const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
    for(const {a,b,c}of faces)for(const q of [a,b,c])[u,v].forEach((axis,k)=>{lo[k]=Math.min(lo[k],q[axis]);hi[k]=Math.max(hi[k],q[axis]);});
    const [W,H]=[0,1].map(k=>Math.ceil((hi[k]-lo[k])/CELL)+1),near=new Float32Array(W*H).fill(-1e9),next=new Float32Array(W*H).fill(-1e9),who=new Int32Array(W*H),other=new Int32Array(W*H);
    faces.forEach(({a,b,c,area,depth},face)=>{
      const span=(axis,k,limit)=>{const all=[a[axis],b[axis],c[axis]];return[Math.max(0,Math.floor((Math.min(...all)-lo[k])/CELL)-1),Math.min(limit-1,Math.ceil((Math.max(...all)-lo[k])/CELL))];};
      const [x0,x1]=span(u,0,W),[y0,y1]=span(v,1,H);
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const px=lo[0]+(x+.4137)*CELL,py=lo[1]+(y+.3719)*CELL;
        const wa=((b[u]-px)*(c[v]-py)-(b[v]-py)*(c[u]-px))/area,wb=((c[u]-px)*(a[v]-py)-(c[v]-py)*(a[u]-px))/area,wc=1-wa-wb;
        if(wa<=1e-6||wb<=1e-6||wc<=1e-6)continue;
        const z=wa*depth(a)+wb*depth(b)+wc*depth(c),k=y*W+x;
        if(z>near[k]){next[k]=near[k];other[k]=who[k];near[k]=z;who[k]=face;}else if(z>next[k]){next[k]=z;other[k]=face;}
      }
    });
    let count=0,sx=0,sy=0;
    for(let k=0;k<W*H;k++){
      if(near[k]<-1e8||near[k]-next[k]>=NEAR)continue;
      const p=faces[who[k]],q=faces[other[k]];
      if(p.normal.reduce((sum,value,i)=>sum+value*q.normal[i],0)<.999||p.tint.every((value,i)=>Math.abs(value-q.tint[i])<=TINT))continue;
      count++;sx+=k%W;sy+=Math.floor(k/W);
    }
    const cm2=count*CELL*CELL*1e4;if(cm2>=least)out.push({view,cm2:Math.round(cm2),at:[lo[0]+sx/count*CELL,lo[1]+sy/count*CELL].map(q=>+q.toFixed(2))});
  }
  return out;
}
