// What a phone draws. Its picture of the cabin is some 430 pixels square, the ship some two million triangles: most of them
// lie outside the picture, or are finer than a point of it (an iPhone managed 16 pictures a second, 2027-01-02). So parts
// of the hull that are out of the picture are left out, and from afar every shape is drawn by the few of its own points that
// can be told apart there. Only the order in which points are joined up is changed, and only while a picture is drawn: what
// reads or alters the shapes finds them as they were.
import {Box3,BufferAttribute,Frustum,Matrix4,Vector3} from 'three';
import {mirrorSections} from './mirror-batches.js';

// m: points nearer together than this are one, from where a point of the picture covers as much as is written beside it. The
// first is for whoever is followed and for loose things, where the whole of somebody is in the picture; the hull needs it not.
const LEVELS=[{cell:.008,from:.008,loose:true},{cell:.030,from:.030},{cell:.048,from:.056,hull:true}];
const SHADOW=.030;              // and for the shadows (a point of their map is 37 mm); not for people, whose own shadow lies on them
const BLOCK=1.1,LUMP=900;       // m: a large part of the hull is looked at block by block; and from how many triangles on
const MARGIN=1.25;              // how much more than the picture is made ready, so that a small move needs nothing new
const FEW=400;                  // triangles that are not worth the trouble
const SKIP=/lettering|sign|print|label|poster|legend|hair|beard|curl|ink /i;
const SEAM=.12;                 // of a picture's width: points farther apart than this on it do not belong together
const LONG=5,SLIM=.18;          // cells: a rail or a rung, thinner than a cell but that long and at least that wide, stays

// Open hashing over whole numbers; `same` tells whether entry i is the one at hand.
function table(room){let size=16;while(size<room*2)size*=2;return new Int32Array(size).fill(-1);}
const mix=(a,b,c)=>{let h=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791);h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);return (h^h>>>13)>>>0;};

// The triangles of `index` that are still triangles when points within one cell count as one, each once, joined up between
// points that are there already; and those of long thin things, which would be gone altogether, as they are.
// sections: [{start,count}] of the index, to be kept apart too. Gives {index,sections}.
export function coarseIndex({position,normal,uv,index,sections=[{start:0,count:index.length}],cell}){
  const n=position.count,cx=new Int32Array(n),cy=new Int32Array(n),cz=new Int32Array(n),of=new Int32Array(n),as=new Int32Array(n),next=new Int32Array(n).fill(-1),cells=table(n),mask=cells.length-1;
  // May point i be drawn as point k? Not round a corner, where the light changes, nor where the picture on it starts anew.
  const alike=(i,k)=>(!normal||normal.getX(i)*normal.getX(k)+normal.getY(i)*normal.getY(k)+normal.getZ(i)*normal.getZ(k)>.5)&&(!uv||Math.abs(uv.getX(i)-uv.getX(k))+Math.abs(uv.getY(i)-uv.getY(k))<SEAM);
  for(let i=0;i<n;i++){
    const x=cx[i]=Math.floor(position.getX(i)/cell),y=cy[i]=Math.floor(position.getY(i)/cell),z=cz[i]=Math.floor(position.getZ(i)/cell);
    let h=mix(x,y,z)&mask;for(let k;(k=cells[h])>=0&&(cx[k]!==x||cy[k]!==y||cz[k]!==z);)h=h+1&mask;
    if(cells[h]<0){cells[h]=of[i]=as[i]=i;continue;}
    // One point stands for the whole cell, so that what is joined up to it closes; another only beyond an edge.
    let k=of[i]=cells[h],last=k;while(k>=0&&!alike(i,k)){last=k;k=next[k];}
    if(k<0)next[last]=k=i;as[i]=k;
  }
  // (triangles met before, of this section: where in `corners` they are, and in which section it was)
  const out=new Uint32Array(index.length),seen=table(Math.min(index.length/3,1<<20)),stamp=new Int32Array(seen.length).fill(-1),lid=seen.length-1,corners=[],made=[];let o=0;
  for(const [s,{start,count}]of sections.entries()){
    const from=o;corners.length=0;
    for(let i=start;i<start+count;i+=3){
      const a=of[index[i]],b=of[index[i+1]],c=of[index[i+2]];
      if(a===b||b===c||a===c){if(slender(position,index,i,cell)){out[o++]=index[i];out[o++]=index[i+1];out[o++]=index[i+2];}continue;}
      const p=a<b&&a<c?a:b<c?b:c,q=p===a?b:p===b?c:a,r=p===a?c:p===b?a:b; // (the same way round, the smallest first)
      let h=mix(p,q,r)&lid,there=false;
      for(;stamp[h]===s;h=h+1&lid){const k=seen[h];if(corners[k]===p&&corners[k+1]===q&&corners[k+2]===r){there=true;break;}}
      if(there)continue;
      stamp[h]=s;seen[h]=corners.length;corners.push(p,q,r);
      out[o++]=as[index[i]];out[o++]=as[index[i+1]];out[o++]=as[index[i+2]];
    }
    made.push({start:from,count:o-from});
  }
  return {index:out.slice(0,o),sections:made};
}

// A large section in blocks, so that what is out of the picture can be left out: its triangles in another order, the section
// itself where it was. Gives the blocks as sections with their boxes.
export function blocksOf(position,index,{start,count,box}){
  if(count/3<LUMP)return [{start,count,box}];
  const groups=new Map(),size=BLOCK*3,corner=new Vector3();
  for(let i=start;i<start+count;i+=3){
    let x=0,y=0;for(let k=0;k<3;k++){x+=position.getX(index[i+k]);y+=position.getY(index[i+k]);}
    const key=Math.floor(x/size)*4096+Math.floor(y/size);let list=groups.get(key);if(!list)groups.set(key,list=[]);list.push(index[i],index[i+1],index[i+2]);
  }
  if(groups.size<2)return [{start,count,box}];
  let at=start;const made=[];
  for(const list of groups.values()){
    const own=new Box3();for(const v of list)own.expandByPoint(corner.fromBufferAttribute(position,v));
    index.set(list,at);made.push({start:at,count:list.length,box:own.expandByScalar(.03)});at+=list.length;
  }
  return made;
}

function slender(position,index,i,cell){
  const [a,b,c]=[index[i],index[i+1],index[i+2]],x=position.getX(a),y=position.getY(a),z=position.getZ(a);
  const ux=position.getX(b)-x,uy=position.getY(b)-y,uz=position.getZ(b)-z,vx=position.getX(c)-x,vy=position.getY(c)-y,vz=position.getZ(c)-z;
  const longest=Math.sqrt(Math.max(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz,(ux-vx)**2+(uy-vy)**2+(uz-vz)**2));if(longest<LONG*cell)return false;
  return Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/longest>=SLIM*cell;
}

const narrow=(index,count)=>count>65535?index:Uint16Array.from(index);
const levelFor=({levels},step)=>levels.findLast(l=>l.least<=step)??null;
export class PhoneDrawing{
  // Made step by step, while the ship lies in the dark or is being connected to; before the shapes are let go (phone.js).
  static *createSteps(view){
    const drawing=new PhoneDrawing(view),hull=new Set(view.ship.staticMesh.children);let since=performance.now();
    const meshes=[];view.scene.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh);});
    const under=mesh=>{for(let o=mesh;o;o=o.parent)if(o===view.milo||o===view.cat)return true;return false;};
    for(const mesh of meshes){
      drawing.add(mesh,{fixed:hull.has(mesh),person:under(mesh)});
      if(performance.now()-since>8){yield;since=performance.now();}
    }
    drawing.lighten(view.shadowProxies);return drawing;
  }
  constructor(view){
    this.view=view;this.users=new Map();this.tiny=[];
    // For the shadows alone, whatever the picture shows. They have to be drawn in every picture: three.js (r158) hands over
    // what has changed in a shape as it draws the shadows, and where they were left out every other time, so was Milo's neck,
    // which then stood out of his collar as he walked.
    const map=view.renderer.shadowMap,draw=map.render;
    map.render=(...given)=>{
      const turned=[];if(map.autoUpdate||map.needsUpdate)for(const {geometry,shade,sections}of this.shapes.values())if(shade&&!sections&&geometry.index!==shade.index){turned.push(geometry,geometry.index);geometry.index=shade.index;}
      try{draw.apply(map,given);}finally{for(let i=0;i<turned.length;i+=2)turned[i].index=turned[i+1];}
    };
    this.shapes=new Map();this.hull=[];this.changes=[];this.frustum=new Frustum();this.matrix=new Matrix4();this.inverse=new Matrix4();this.corner=new Vector3();this.built=null;
  }
  // fixed: a part of the hull. person: seen from nearer than their size in the picture would have it.
  add(mesh,{fixed=false,person=false}={}){
    const {geometry}=mesh,{position,normal,uv}=geometry.attributes,materials=[mesh.material].flat();
    if(this.users.has(geometry))this.users.get(geometry).push(mesh);else this.users.set(geometry,[mesh]); // (its outline among them)
    if(!fixed&&!mesh.isSkinnedMesh&&!mesh.isInstancedMesh&&!mesh.children.length&&position){
      if(!geometry.boundingSphere)geometry.computeBoundingSphere();const size=2*geometry.boundingSphere.radius*mesh.matrixWorld.getMaxScaleOnAxis();if(size<.06)this.tiny.push({mesh,size});
    }
    if(!geometry.index||!position?.array?.length||this.shapes.has(geometry)||geometry.groups.length||geometry.drawRange.count!==Infinity||geometry.isInstancedBufferGeometry)return;
    if(/shadow proxy$/.test(mesh.name))return;
    const fine=geometry.index,sections=fixed&&!mesh.castShadow?mirrorSections(geometry)?.flatMap(part=>blocksOf(position,fine.array,part))??null:null,named=`${mesh.name} ${materials.map(m=>m?.name).join(' ')}`;
    const levels=[];
    if(fine.count/3>=FEW&&!SKIP.test(named)){
      const size=mesh.matrixWorld.getMaxScaleOnAxis()||1;let from={index:fine.array,sections:sections??undefined};
      for(const {cell,from:least,loose,hull}of LEVELS){
        if(loose&&(sections||person||fine.count/3<FEW*5)||hull&&!sections)continue;
        const less=coarseIndex({position,normal,uv,...from,cell:cell/size});if(less.index.length>from.index.length*.85)continue;
        from=less;levels.push({least,cell,index:new BufferAttribute(narrow(less.index,position.count),1),sections:less.sections});
      }
    }
    if(!sections&&!levels.length)return;
    const shape={geometry,fine,levels,shade:person?null:levels.find(l=>l.cell===SHADOW),sections,version:fine.version};this.shapes.set(geometry,shape);
    if(sections&&sections.length>1)this.hull.push(Object.assign(shape,{mesh,drawn:null,version:-1}));
  }
  // The shapes that cast the shadows of whole fixtures (group-shadow-proxy.js) need no more than the map can hold.
  lighten(shadows){
    for(const proxy of shadows?.proxies??[]){
      const {position}=proxy.mesh.geometry.attributes,size=proxy.group.matrixWorld.getMaxScaleOnAxis()||1;
      for(const part of proxy.parts)if(part.indices.length>=FEW*3)part.indices=coarseIndex({position,index:part.indices,cell:SHADOW/size}).index;
      proxy.rebuild();
    }
  }
  swap(geometry,index){if(geometry.index===index)return;this.changes.push([geometry,geometry.index]);geometry.index=index;}
  // Is all of the picture still within what was made ready?
  covered(camera){
    if(this.built===null)return false;
    this.inverse.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).invert();
    for(let i=0;i<8;i++){this.corner.set(i&1?1:-1,i&2?1:-1,i&4?1:-1).applyMatrix4(this.inverse);if(!this.frustum.containsPoint(this.corner))return false;}
    return true;
  }
  ready(camera,step){
    const fresh=this.built===step&&this.covered(camera);
    if(!fresh){
      const wide=this.matrix.copy(camera.projectionMatrix),e=wide.elements;for(const i of [0,4,8,12,1,5,9,13])e[i]/=MARGIN;
      // (nearer and farther too: the eye may step back a little)
      this.frustum.setFromProjectionMatrix(wide.multiply(camera.matrixWorldInverse));this.frustum.planes[4].constant+=2;this.frustum.planes[5].constant+=2;this.built=step;
    }
    for(const shape of this.hull)if(!fresh||shape.version!==shape.fine.version)this.choose(shape,step);
  }
  choose(shape,step){
    const {fine,sections}=shape,bank=levelFor(shape,step),from=(bank?.index??fine).array,parts=bank?.sections??sections;shape.version=fine.version;
    let count=0;const on=shape.on??=new Uint8Array(sections.length);
    for(let i=0;i<sections.length;i++){on[i]=this.frustum.intersectsBox(sections[i].box)?1:0;if(on[i])count+=parts[i].count;}
    shape.count=count;if(!count)return;
    if(!shape.drawn||shape.drawn.count<count)shape.drawn=new BufferAttribute(new fine.array.constructor(Math.max(count,Math.min(fine.count,Math.ceil(count*1.3/1024)*1024))),1);
    let o=0;for(let i=0;i<sections.length;i++)if(on[i]){shape.drawn.array.set(from.subarray(parts[i].start,parts[i].start+parts[i].count),o);o+=parts[i].count;}
    shape.drawn.updateRange.offset=0;shape.drawn.updateRange.count=count;shape.drawn.needsUpdate=true;
  }
  // Around one picture, after everything has been posed. point: how much of the ship one of its points covers (m); 0: near.
  beginFrame(camera,{point=0,whole=false}={}){
    const step=LEVELS.findLast(l=>point>l.from)?.from??0;this.endFrame();
    if(!whole){
      this.ready(camera,step);
      for(const {geometry,drawn,count}of this.hull){
        if(!count){this.hide(this.users.get(geometry));continue;}
        this.swap(geometry,drawn);this.range(geometry,count);
      }
    }
    if(this.step!==step||this.known!==this.shapes.size){
      this.step=step;this.known=this.shapes.size;this.coarse=step?[...this.shapes.values()].map(shape=>({geometry:shape.geometry,index:levelFor(shape,step)?.index,hull:shape.sections?.length>1})).filter(one=>one.index):[];
    }
    for(const {geometry,index,hull}of this.coarse)if(whole||!hull)this.swap(geometry,index);
    if(step>SHADOW*.99)for(const {mesh,size}of this.tiny)if(size<point&&mesh.visible){this.changes.push([mesh,null]);mesh.visible=false;}
  }
  hide(meshes){for(const one of meshes)if(one.visible){this.changes.push([one,null]);one.visible=false;}}
  range(geometry,count){this.changes.push([geometry.drawRange,Infinity]);geometry.drawRange.count=count;}
  endFrame(){
    for(let i=this.changes.length-1;i>=0;i--){const [object,was]=this.changes[i];if(object.isBufferGeometry)object.index=was;else if(object.isMesh)object.visible=true;else object.count=was;}
    this.changes.length=0;
  }
}
