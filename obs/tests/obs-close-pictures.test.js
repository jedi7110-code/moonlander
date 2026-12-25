import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,PerspectiveCamera,Texture,Vector3} from 'three';
import {ClosePictures} from '../src/obs/close-pictures.js';

const settle=()=>new Promise(resolve=>setTimeout(resolve));
// The cutaway camera: 40 m off, its lens as narrow as the height in view asks for.
function look(height,{x=9}={}){
  const camera=new PerspectiveCamera(2*Math.atan(height/80)*180/Math.PI,1.6,1,150);camera.position.set(x,8,40);camera.updateMatrixWorld(true);return camera;
}
function scene({open}={}){
  const at=new Vector3(9,8,0),size=new Vector3(3,2,.4),figure={at,visible:true};
  const small=['colour','normal'].map(name=>{const texture=new Texture({name:'small '+name,close(){assert.fail('the small picture is needed again');}});texture.name=name;return texture;});
  const log={uploads:[],closed:[],asked:[]},renderer={initTexture:texture=>log.uploads.push(texture.source.data.name)};
  const pictures=new ClosePictures(renderer,
    {open:open??(async url=>{log.asked.push(url);return {name:'large '+url,close(){log.closed.push(url);}};})});
  const closeUp=(where=figure)=>({sharp:200,pictures:small.map(texture=>[texture,texture.name]),place:box=>where.visible&&Boolean(box.setFromCenterAndSize(where.at,size))});pictures.add(closeUp());
  return {pictures,small,log,figure,closeUp,shown:()=>small.map(texture=>texture.source.data.name)};
}

test('from afar, or out of the picture, nothing is fetched',async()=>{
  const {pictures,log}=scene();
  pictures.update(look(15),990,0);pictures.update(look(5.2),990,20);pictures.update(look(1.9,{x:-12}),990,40);await settle();
  assert.deepEqual(log.asked,[]);assert.equal(pictures.models[0].state,'small');
});

test('close by, the originals take the place of the small pictures, one a frame, and go again after a while',async()=>{
  const {pictures,small,log,shown}=scene(),objects=[...small];let gone=0;small.forEach(texture=>texture.addEventListener('dispose',()=>gone++));
  pictures.update(look(1.9),990,0);pictures.update(look(1.9),990,16);assert.deepEqual(log.asked,['colour','normal'],'asked for once');assert.deepEqual(shown(),['small colour','small normal']);
  await settle();
  pictures.update(look(1.9),990,24);pictures.update(look(1.9),990,32);assert.deepEqual(shown(),['large colour','small normal']);assert.equal(gone,1,'the storage of another size is let go');
  pictures.update(look(1.9),990,48);assert.deepEqual(shown(),['large colour','large normal']);
  // Back in the wide view: kept for a moment, for the way back in, then given up.
  pictures.update(look(15),990,5000);assert.deepEqual(shown(),['large colour','large normal']);
  pictures.update(look(15),990,9000);assert.deepEqual(shown(),['small colour','small normal']);assert.deepEqual(log.closed,['colour','normal']);
  assert.deepEqual(small,objects,'every material keeps the texture it has');
  pictures.update(look(1.9),990,9100);await settle();pictures.update(look(1.9),990,9150);pictures.update(look(1.9),990,9200);assert.equal(shown()[0],'large colour','and again');
});

test('moving about at the limit does not swap back and forth',async()=>{
  const {pictures,shown}=scene();pictures.update(look(4.8),990,0);await settle();
  for(let t=16;t<40000;t+=16)pictures.update(look(t%64<32?4.8:5.6),990,t);
  assert.deepEqual(shown(),['large colour','large normal']);
});

test('the swap waits for the zoom to come to rest, but not for ever',async()=>{
  const zooming=scene();zooming.pictures.update(look(4.5),990,0);await settle();
  for(let i=1;i<=30;i++)zooming.pictures.update(look(4.5-i*.08),990,i*16);
  assert.deepEqual(zooming.log.uploads,[],'no hitch on the way in');
  zooming.pictures.update(look(2.1),990,500);assert.deepEqual(zooming.log.uploads,['large colour']);
  const following=scene();following.pictures.update(look(3),990,0);await settle();
  for(let t=16;t<1700;t+=16)following.pictures.update(look(3,{x:9+t*.0005}),990,t);
  assert.deepEqual(following.shown(),['large colour','large normal'],'behind someone who walks on they come all the same');
});

test('left before they arrive, the originals are not put up',async()=>{
  const {pictures,log,shown}=scene();pictures.update(look(1.9),990,0);await settle();pictures.update(look(15),990,9000);
  assert.deepEqual(shown(),['small colour','small normal']);assert.deepEqual(log.uploads,[]);assert.deepEqual(log.closed,['colour','normal']);
});

test('without a connection the small pictures stay, and it does not ask again every frame',async()=>{
  let asked=0;const warn=console.warn;console.warn=()=>{};
  try{
    const {pictures,shown}=scene({open:async()=>{asked++;throw new Error('offline');}}),start=0;
    for(let i=0;i<30;i++){pictures.update(look(1.9),990,start+i*16);await settle();}
    assert.equal(asked,2);assert.deepEqual(shown(),['small colour','small normal']);
    pictures.update(look(1.9),990,start+25000);await settle();assert.equal(asked,4,'but later it does');
  }finally{console.warn=warn;}
});

test('it follows a figure about, and forgets one who is not to be seen',async()=>{
  const {pictures,figure,log}=scene();figure.at.x=-20;pictures.update(look(1.9),990,0);assert.deepEqual(log.asked,[]);
  figure.at.x=9;figure.visible=false;pictures.update(look(1.9),990,20);assert.deepEqual(log.asked,[]);
  figure.visible=true;pictures.update(look(1.9),990,40);assert.equal(log.asked.length,2);
});

test('two figures in the same pictures share one exchange',async()=>{
  const {pictures,closeUp,log,shown}=scene(),other={at:new Vector3(-9,8,0),visible:true};pictures.add(closeUp(other));assert.equal(pictures.models.length,1);
  pictures.update(look(1.9),990,0);await settle();for(let t=16;t<80;t+=16)pictures.update(look(1.9),990,t);
  assert.deepEqual(shown(),['large colour','large normal']);
  for(let t=80;t<20000;t+=500)pictures.update(look(1.9,{x:-9}),990,t);
  assert.deepEqual(shown(),['large colour','large normal'],'the other one is close now');assert.equal(log.asked.length,2);
});

test('a picture that is stored upside down is opened upside down',async()=>{
  const asked=[],renderer={initTexture(){}},pictures=new ClosePictures(renderer,{open:async(url,flipY)=>{asked.push([url,flipY]);return {close(){}};}});
  const face=new Texture(),suit=new Texture();suit.flipY=false;const box=new Box3(new Vector3(8,7,0),new Vector3(10,9,1));
  for(const texture of [face,suit])pictures.add({sharp:200,pictures:[[texture,texture===face?'face':'suit']],place:b=>Boolean(b.copy(box))});
  pictures.update(look(1.9),990,0);assert.deepEqual(asked,[['face',true],['suit',false]]);
});
