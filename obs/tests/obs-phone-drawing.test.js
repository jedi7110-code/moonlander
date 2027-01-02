import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,Group,Matrix4,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,SphereGeometry,Vector3} from 'three';
import {PhoneDrawing,blocksOf,coarseIndex} from '../src/obs/phone-drawing.js';
import {mirrorSections,registerMirrorSections} from '../src/obs/mirror-batches.js';

const shapeOf=g=>({position:g.attributes.position,normal:g.attributes.normal,uv:g.attributes.uv,index:g.index.array});
const areaOf=(position,index)=>{let sum=0;const [a,b,c]=[new Vector3(),new Vector3(),new Vector3()];for(let i=0;i<index.length;i+=3){a.fromBufferAttribute(position,index[i]);b.fromBufferAttribute(position,index[i+1]).sub(a);c.fromBufferAttribute(position,index[i+2]).sub(a);sum+=b.cross(c).length()/2;}return sum;};
test('from afar a shape is joined up by few of its own points and keeps its size; what is finer than a cell goes',()=>{
  const ball=new SphereGeometry(.5,128,96),{index}=coarseIndex({...shapeOf(ball),cell:.05});
  assert.ok(index.length<ball.index.count*.3&&index.length>300,`${index.length} of ${ball.index.count}`);
  assert.ok(Math.max(...index)<ball.attributes.position.count);assert.ok(Math.abs(areaOf(ball.attributes.position,index)/areaOf(ball.attributes.position,ball.index.array)-1)<.12,`${areaOf(ball.attributes.position,index)}`);
  const bolt=new SphereGeometry(.008,16,12);assert.equal(coarseIndex({...shapeOf(bolt.translate(.015,.015,.015)),cell:.03}).index.length,0);
  const plate=new BoxGeometry(1,1,1);assert.equal(coarseIndex({...shapeOf(plate),cell:.03}).index.length,plate.index.count,'a plain box stays as it is');
});
test('a rail thinner than a cell stays as it is, since it is long',()=>{
  const rail=new CylinderGeometry(.014,.014,1.8,8,1).translate(.3,1,.2),{index}=coarseIndex({...shapeOf(rail),cell:.03});
  assert.ok(areaOf(rail.attributes.position,index)>areaOf(rail.attributes.position,rail.index.array)*.9);
});
test('the corners keep the light of their own side',()=>{
  const box=new BoxGeometry(1,1,1,40,40,40),{index}=coarseIndex({...shapeOf(box),cell:.06}),n=box.attributes.normal,p=box.attributes.position,[a,b,c]=[new Vector3(),new Vector3(),new Vector3()];
  for(let i=0;i<index.length;i+=3){a.fromBufferAttribute(p,index[i]);b.fromBufferAttribute(p,index[i+1]).sub(a);c.fromBufferAttribute(p,index[i+2]).sub(a);b.cross(c).normalize();for(let k=0;k<3;k++)assert.ok(new Vector3().fromBufferAttribute(n,index[i+k]).dot(b)>.7);}
});
test('a large section falls into blocks with the same triangles, where it was',()=>{
  const long=new BoxGeometry(6,.5,.5,120,4,4),index=long.index.array.slice(),whole=new Box3().setFromBufferAttribute(long.attributes.position),blocks=blocksOf(long.attributes.position,index,{start:0,count:index.length,box:whole});
  assert.ok(blocks.length>=5);assert.equal(blocks.reduce((n,b)=>n+b.count,0),index.length);let at=0;for(const b of blocks){assert.equal(b.start,at);at+=b.count;}
  const keys=list=>Array.from({length:list.length/3},(_,i)=>`${list[i*3]},${list[i*3+1]},${list[i*3+2]}`).sort();assert.deepEqual(keys(index),keys(long.index.array));
  const v=new Vector3();for(const b of blocks)for(let i=b.start;i<b.start+b.count;i++)assert.ok(b.box.containsPoint(v.fromBufferAttribute(long.attributes.position,index[i])));
});

// A hull of balls in a row, as the ship merges them: one shape, a section for each.
function ship(){
  const parts=Array.from({length:12},(_,i)=>new SphereGeometry(.4,90,70).translate(i*2-11,0,0)),points=[],normals=[],uvs=[],index=[];
  for(const g of parts){const base=points.length/3;points.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);uvs.push(...g.attributes.uv.array);index.push(...Array.from(g.index.array,i=>i+base));}
  const geometry=new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array(points),3)).setAttribute('normal',new BufferAttribute(new Float32Array(normals),3)).setAttribute('uv',new BufferAttribute(new Float32Array(uvs),2)).setIndex(new BufferAttribute(new Uint32Array(index),1));
  registerMirrorSections(geometry,parts);
  const scene=new Scene(),staticMesh=new Group(),hull=new Mesh(geometry,new MeshBasicMaterial({name:'plate'})),ink=new Mesh(geometry,new MeshBasicMaterial({name:'Cabin study ink'})),milo=new Group(),cat=new Group();
  staticMesh.add(hull,ink);const loose=new Mesh(new SphereGeometry(.3,80,60),new MeshBasicMaterial({name:'drum'})),screw=new Mesh(new SphereGeometry(.01),new MeshBasicMaterial());scene.add(staticMesh,milo,cat,loose,screw);scene.updateMatrixWorld(true);
  const shadowMap={autoUpdate:true,needsUpdate:false,drawn:[],render(){this.drawn.push(loose.geometry.index.count);}},view={scene,ship:{staticMesh},milo,cat,renderer:{shadowMap}};
  const steps=PhoneDrawing.createSteps(view);let step;do step=steps.next();while(!step.done);
  const camera=(x,high)=>{const c=new PerspectiveCamera(2*Math.atan(high/80)*180/Math.PI,1,1,150);c.position.set(x,0,40);c.updateMatrixWorld(true);return c;};
  return{drawing:step.value,view,geometry,hull,ink,loose,screw,camera,fine:geometry.index,parts};
}
const triangles=({geometry})=>(Number.isFinite(geometry.drawRange.count)?geometry.drawRange.count:geometry.index.count)/3;
test('near, only what the picture shows of the hull is drawn; afterwards everything is as it was',()=>{
  const {drawing,geometry,hull,ink,loose,camera,fine,parts}=ship(),one=parts[0].index.count/3;
  drawing.beginFrame(camera(-11,2),{point:.005});
  assert.equal(triangles(hull),one);assert.notEqual(geometry.index,fine);
  const box=new Box3(),v=new Vector3();for(let i=0;i<one*3;i++)box.expandByPoint(v.fromBufferAttribute(geometry.attributes.position,geometry.index.getX(i)));assert.ok(box.max.x<-10);
  drawing.beginFrame(camera(-10.9,2),{point:.005});const uploads=geometry.index.version;drawing.endFrame();
  drawing.beginFrame(camera(-10.9,2),{point:.005});assert.equal(geometry.index.version,uploads,'a small move needs nothing new');drawing.endFrame();
  assert.equal(geometry.index,fine);assert.equal(geometry.drawRange.count,Infinity);assert.ok(hull.visible&&ink.visible);
  drawing.beginFrame(camera(60,2),{point:.005});assert.ok(!hull.visible&&!ink.visible,'nothing of it in the picture: neither it nor its outline');drawing.endFrame();assert.ok(hull.visible&&ink.visible);
  assert.ok(loose.visible);
});
test('afar all of it is drawn by fewer triangles, and what is smaller than a point not at all; the mirror gets the whole',()=>{
  const {drawing,geometry,hull,loose,screw,camera,fine}=ship(),whole=fine.count/3,drum=loose.geometry.index;
  drawing.beginFrame(camera(0,30),{point:.068});assert.ok(triangles(hull)<whole*.35&&triangles(hull)>100);assert.ok(loose.geometry.index.count<drum.count*.4);assert.equal(screw.visible,false);drawing.endFrame();
  assert.equal(loose.geometry.index,drum);assert.equal(screw.visible,true);
  drawing.beginFrame(camera(0,30),{point:0,whole:true});assert.equal(geometry.index,fine);assert.equal(mirrorSections(geometry).length,12);drawing.endFrame();
});
test('the hull taken apart meanwhile (a cable that comes down) is drawn as it is now',()=>{
  const {drawing,geometry,camera,fine}=ship();drawing.beginFrame(camera(-11,2),{point:.005});drawing.endFrame();
  fine.array.fill(0,0,30);fine.needsUpdate=true;drawing.beginFrame(camera(-11,2),{point:.005});assert.deepEqual([...geometry.index.array.slice(0,30)],new Array(30).fill(0));drawing.endFrame();
});
test('the shadows are drawn by the coarse shapes, but those of people by their own',()=>{
  const {drawing,view:{renderer:{shadowMap}},loose,camera}=ship(),fine=loose.geometry.index.count,somebody=new Mesh(new SphereGeometry(.3,80,60),new MeshBasicMaterial({name:'skin'}));somebody.updateMatrixWorld(true);drawing.add(somebody,{person:true});
  const own=somebody.geometry.index;let his=null;shadowMap.render=(draw=>function(...a){return draw.apply(this,a);})(shadowMap.render);
  const seen=shadowMap.drawn;seen.push=function(n){his=somebody.geometry.index;return Array.prototype.push.call(this,n);};
  drawing.beginFrame(camera(0,4),{point:.005});assert.equal(shadowMap.autoUpdate,true,'in every picture: a shadow that is late lies beside him');shadowMap.render();drawing.endFrame();
  assert.ok(seen[0]<fine*.4);assert.equal(his,own);assert.equal(loose.geometry.index.count,fine);
});
