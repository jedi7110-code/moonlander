// Lettering for baked plate: a drawn sheet, and flat quads laid a few millimetres over the metal.
import * as THREE from 'three';

const LIFT=.0035;
export const blockType=(size,weight=800)=>`${weight} ${size}px "Helvetica Neue",Arial,sans-serif`;
// cells: {key:[x,y,width,height]}; draw(cell,c,{wear}) paints each one with cell(key,(w,h)=>…).
export function createSignInk({name,width,height,cells,draw}){
  const material=new THREE.MeshStandardMaterial({name,map:sheet({name,width,height,cells,draw}),transparent:true,depthWrite:false,roughness:.85,metalness:0,envMapIntensity:.4,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  material.userData.cabinKeepSurface=material.userData.cabinNoOutline=true;return material;
}
function sheet({name,width,height,cells,draw}){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const c=canvas.getContext('2d');
  let seed=9176;const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  const cell=(key,paint)=>{const [x,y,w,h]=cells[key];c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);c.textBaseline='middle';c.textAlign='center';c.lineCap=c.lineJoin='round';paint(w,h);c.restore();};
  // Paint that has come away in spots.
  const wear=(w,h,n,big)=>{c.globalCompositeOperation='destination-out';for(let i=0;i<n;i++){const r=.8+random()**5*big;c.globalAlpha=.4+random()*.6;c.beginPath();c.ellipse(random()*w,random()*h,r*(1+random()*1.6),r,random()*3,0,7);c.fill();}c.globalAlpha=1;c.globalCompositeOperation='source-over';};
  draw(cell,c,{wear,random});
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;map.name=name;return map;
}
// signs: [{key,frame (Matrix4: x to the reader's right, y up, z off the plate),width}]. `mirrored`: the parent is a
// mirror image, so the letters are turned round once more to read the right way.
export function createSignMesh(signs,{name,cells,width,height,ink,mirrored=false}){
  const position=[],normal=[],uv=[],index=[],point=new THREE.Vector3(),out=new THREE.Vector3();
  for(const {key,frame,width:wide}of signs){
    const [cx,cy,cw,ch]=cells[key],tall=wide*ch/cw,start=position.length/3;out.set(0,0,1).transformDirection(frame);
    for(const [sx,sy]of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      point.set(sx*wide/2,sy*tall/2,LIFT).applyMatrix4(frame);position.push(...point);normal.push(...out);
      uv.push((cx+((mirrored?-sx:sx)+1)/2*cw)/width,1-(cy+(1-sy)/2*ch)/height);
    }
    index.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);
  const mesh=new THREE.Mesh(geometry,ink);mesh.name=name;mesh.receiveShadow=true;return mesh;
}
