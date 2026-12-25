import {Box3,Frustum,Matrix4,Source,Vector3} from 'three';

// From afar the painted models wear pictures of half the size (studies/light-copies). Where one comes so
// close that the points of those would show, the originals are fetched and put in their place; once it has
// been out of sight for a while the small ones return, and the memory of the large ones with them.
const LINGER=8000,RETRY=20000,PATIENCE=1500; // ms
const SLACK=.8; // how far below the limit it must fall to count as gone

async function openPicture(url,flipY){
  const response=await fetch(url);if(!response.ok)throw new Error(`${url}: ${response.status}`);
  // (decoded off the main thread, the way view.js readies every other picture; a bitmap has to be turned over here)
  return createImageBitmap(await response.blob(),{imageOrientation:flipY?'flipY':'none',premultiplyAlpha:'none',colorSpaceConversion:'none'});
}

export class ClosePictures{
  constructor(renderer,{open=openPicture}={}){
    this.renderer=renderer;this.open=open;this.frustum=new Frustum();this.matrix=new Matrix4();this.eye=new Vector3();this.before=new Vector3();this.box=new Box3();this.models=[];
  }
  // sharp: up to how many pixels to the metre the small pictures are as good as the originals.
  // place(box,eye): sets the box round the model as it stands now; false while it is not to be seen.
  add(closeUp){
    if(!closeUp)return;const {sharp,pictures,place}=closeUp,known=this.models.find(model=>model.pictures[0][0]===pictures[0][0]);
    // (two figures in the same pictures: Curtis, and the Curtis of the incident)
    if(known)known.places.push(place);
    else this.models.push({places:[place],sharp,pictures,state:'small',seen:-Infinity,failed:-Infinity,ready:[],small:[]});
  }
  // How many pixels of the screen a metre fills where the model is nearest; 0 out of the picture.
  closeness(model,scale){
    let most=0;
    for(const place of model.places)if(place(this.box,this.eye)&&this.frustum.intersectsBox(this.box))most=Math.max(most,scale/Math.max(.05,this.box.distanceToPoint(this.eye)));
    return most;
  }
  // height: of the picture on the screen, in its own pixels. now: ms.
  update(camera,height,now=performance.now()){
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    this.before.copy(this.eye);this.eye.setFromMatrixPosition(camera.matrixWorld);const moved=this.eye.distanceTo(this.before);
    for(const model of this.models){
      const pixels=this.closeness(model,height/2*camera.projectionMatrix.elements[5]);
      if(pixels>model.sharp*(model.state==='small'?1:SLACK))model.seen=now;
      const wanted=now-model.seen<LINGER;
      if(model.state==='small'&&wanted&&now-model.failed>RETRY)this.fetch(model,now);
      // One picture a frame, and none while the view moves: a colour picture this large takes some 40 ms to hand over.
      else if(model.ready.length&&wanted){
        const calm=moved*pixels<2&&Math.abs(pixels-model.pixels)<=.002*pixels;model.arrived??=now;model.pixels=pixels;
        if(!calm&&now-model.arrived<PATIENCE)continue;
        const [texture,image]=model.ready.shift();model.small.push([texture,texture.source]);this.wear(texture,new Source(image));if(model.small.length===model.pictures.length)model.state='large';
      }
      else if(!wanted&&(model.state==='large'||model.ready.length))this.restore(model);
    }
  }
  async fetch(model,now){
    model.state='fetching';
    const images=await Promise.allSettled(model.pictures.map(([texture,url])=>this.open(url,texture.flipY)));
    const opened=images.map(({value})=>value);
    if(this.disposed||opened.includes(undefined)){
      opened.forEach(image=>image?.close());
      if(!this.disposed){model.state='small';model.failed=now;console.warn('Close-up pictures are missing; the small ones stay.',images.find(({reason})=>reason)?.reason);}
      return;
    }
    model.ready=model.pictures.map(([texture],i)=>[texture,opened[i]]);
  }
  wear(texture,source){
    // (the texture itself stays the same object: every material that shows it follows. Storage has a fixed size,
    // so the old one is let go first.)
    texture.dispose();texture.source=source;texture.needsUpdate=true;this.renderer.initTexture(texture);
  }
  restore(model){
    for(const [texture,source]of model.small){const large=texture.source.data;this.wear(texture,source);large.close?.();}
    model.ready.forEach(([,image])=>image.close?.());model.small=[];model.ready=[];model.state='small';model.arrived=null;
  }
  dispose(){this.disposed=true;for(const model of this.models){[...model.ready.map(([,image])=>image),...model.small.map(([texture])=>texture.source.data)].forEach(image=>image?.close?.());model.ready=[];model.small=[];}}
}
