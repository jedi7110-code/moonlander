import {DataArrayTexture,Source} from 'three';

// A phone gives a page only a part of the memory a computer does; when it takes more, the browser puts an end to it, and the
// visitor sees "can't open this page" where the cabin should come up (an iPhone, 2027-01-01). Its picture of the cabin is some
// 430 pixels wide (CABIN_PIXEL_RATIO), so it gets smaller pictures, and nothing is kept twice. On a phone only: everybody
// else has the cabin as it was.
export const onPhone=(scope=globalThis)=>/iPhone|iPod/.test(scope.navigator?.userAgent??'')||!/\bOculusBrowser\//.test(scope.navigator?.userAgent??'')&&
  Boolean(scope.matchMedia?.('(pointer: coarse)').matches)&&Math.min(scope.screen?.width??Infinity,scope.screen?.height??Infinity)<600;

// How large a picture is shown there. near: on somebody the camera goes up to; what hangs or stands in the rooms is never
// that close, and half of it will do.
const MOST=1024,ENOUGH=512;
export function phonePicture(width,height,{near=true}={}){
  const long=Math.max(width,height),by=Math.min(1,Math.min(MOST,near?long:Math.max(ENOUGH,long/2))/long);
  return by<1?{resizeWidth:Math.max(1,Math.round(width*by)),resizeHeight:Math.max(1,Math.round(height*by)),resizeQuality:'high'}:{};
}
// It is made from the file itself, which the browser has at hand. From the picture on the page it would first be spread out at
// its full size, and stay so for a while, one beside the other: a hundred of them, just when there is the least room.
export async function phoneBitmap(image,options,near){
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;let from=image;
  if(image.tagName==='IMG'&&/^(https?|blob):/.test(image.src)&&!/\.svg(\?|$)/.test(image.src))from=await fetch(image.src,{cache:'force-cache',signal:AbortSignal.timeout?.(4000)}).then(response=>response.ok?response.blob():image).catch(()=>image); // (never wait for the net here)
  return createImageBitmap(from,{...options,...phonePicture(width,height,{near})});
}
// A picture that goes straight into a shader, past view.js, which sees to all the others. To be asked for when flipY is settled.
export async function smallerOnPhone(texture){
  const {image,flipY}=texture;if(!onPhone()||image?.tagName!=='IMG')return texture;
  texture.source=new Source(await phoneBitmap(image,{imageOrientation:flipY?'flipY':'none',premultiplyAlpha:'none',colorSpaceConversion:'none'},true));
  texture.needsUpdate=true;return texture;
}
// The graphics card has the picture: the page lets go of its own. (A point in its place, in case it is ever asked for again.)
let point=null;
export function letGoOfPicture(source){
  source.data?.close?.();
  if(!point){point=document.createElement('canvas');point.width=point.height=1;}
  source.data=point;
}

// three.js lays out how a shape changes (a face, a hand) in a table for the graphics card, and keeps that as well.
const handedOver=texture=>{if(!texture.isRenderTargetTexture)texture.image.data=null;};
export function letGoOfTables(){Object.defineProperty(DataArrayTexture.prototype,'onUpdate',{configurable:true,set(){},get(){return handedOver;}});}

// The shapes of what is drawn and never looked into again go the same way, each as soon as it has been handed over. keep(mesh):
// those something still reads. The triangles stay (`index`): the washroom mirror picks its own from them.
function empty(){this.array=new this.array.constructor(0);}
export function letGoOfShapes(root,keep=()=>false){
  const kept=new Set(),going=new Set();
  root.traverse(mesh=>{if(mesh.isMesh)for(const attribute of Object.values(mesh.geometry.attributes))(keep(mesh)?kept:going).add(attribute);});
  root.traverse(({isMesh,geometry})=>{if(!isMesh)return;if(!geometry.boundingSphere)geometry.computeBoundingSphere();if(!geometry.boundingBox)geometry.computeBoundingBox();});
  for(const attribute of going)if(!kept.has(attribute)&&attribute.isBufferAttribute)attribute.onUpload(empty);
}
// Their hair: some fifty thousand ribbons each. scanned: the beam of the medical bay still feels where it is (medical-rig.js),
// and so does a tap; of anybody else a tap finds the head beneath it.
export function letGoOfHair(root,{scanned=false}={}){
  root.traverse(mesh=>{
    if(!mesh.isMesh||!/^Crew (hair|beard)/.test(mesh.name))return;
    mesh.castShadow=false; // (finer than the map of the shadows, and a third of all that went into it)
    if(!scanned){mesh.raycast=()=>{};letGoOfShapes(mesh);return;}
    for(const [name,attribute]of Object.entries(mesh.geometry.attributes))if(!['position','skinIndex','skinWeight'].includes(name)&&attribute.isBufferAttribute)attribute.onUpload(empty);
  });
}
