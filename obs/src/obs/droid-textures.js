import {finishPreparationSteps} from './background-preparation.js';
import {DataTexture,RGBAFormat,SRGBColorSpace,LinearFilter,LinearMipmapLinearFilter} from 'three';

// Small deterministic bitmap atlases: the glowing face and the charge gauge.
// Tube glass and halos are pixels, not geometry or transparent render passes.
function bitmap(width,height){
  const data=new Uint8Array(width*height*4);
  const pixel=(x,y,color,alpha=1)=>{
    x=Math.floor(x);y=Math.floor(y);if(x<0||y<0||x>=width||y>=height)return;
    const i=(y*width+x)*4;for(let k=0;k<3;k++)data[i+k]=data[i+k]*(1-alpha)+color[k]*alpha;data[i+3]=255;
  };
  const rect=(x,y,w,h,c,a=1)=>{for(let j=Math.floor(y);j<y+h;j++)for(let i=Math.floor(x);i<x+w;i++)pixel(i,j,c,a);};
  const line=(x1,y1,x2,y2,r,c,a=1)=>{
    const dx=x2-x1,dy=y2-y1,d=dx*dx+dy*dy;
    for(let y=Math.floor(Math.min(y1,y2)-r-1);y<=Math.max(y1,y2)+r+1;y++)for(let x=Math.floor(Math.min(x1,x2)-r-1);x<=Math.max(x1,x2)+r+1;x++){
      const t=d?Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/d)):0;
      const cover=Math.max(0,Math.min(1,r+.5-Math.hypot(x-x1-t*dx,y-y1-t*dy)));if(cover)pixel(x,y,c,cover*a);
    }
  };
  const texture=()=>{
    const t=new DataTexture(data,width,height,RGBAFormat);t.colorSpace=SRGBColorSpace;t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
  };
  return {width,height,data,pixel,rect,line,texture};
}

// Five fixed tiles (empty plus four charge levels); only UVs change at runtime.
export function createDroidBatteryAtlas(){
  const b=bitmap(256,128);
  for(let level=0;level<=4;level++){
    const ox=level*32;
    b.rect(ox,0,32,128,[17,23,20]);
    for(let i=0;i<4;i++){
      const y=22+i*28,lit=3-i<level;
      b.rect(ox+7,y-4,18,8,lit?[126,48,10]:[48,34,21]);
      b.rect(ox+8,y-3,16,6,lit?[255,134,35]:[73,45,22]);
      if(lit)b.rect(ox+9,y-2,14,2,[255,191,93]);
    }
  }
  return b.texture();
}

export function createDroidFaceAtlas(names,paths){return finishPreparationSteps(createDroidFaceAtlasSteps(names,paths));}
export function* createDroidFaceAtlasSteps(names,paths){
  const b=bitmap(1024,512),size=256;
  for(const [index,name]of names.entries()){
    yield;
    const ox=index%4*size,oy=Math.floor(index/4)*size;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const light=Math.max(0,1-Math.hypot((x-128)/160,(y-123)/140));b.pixel(ox+x,oy+y,[10+light*10,13+light*4,12+light*1]);
    }
    // Two amber tube envelopes, dark sockets and the horizontal mouth module.
    for(const cx of [68,188]){
      for(let y=27;y<190;y++)for(let x=cx-41;x<=cx+41;x++){
        const round=Math.max(0,Math.abs(x-cx)-29)**2+Math.max(0,Math.abs(y-106)-68)**2;
        if(round<144){const sheen=Math.exp(-(((x-cx+25)/3)**2));b.pixel(ox+x,oy+y,[24+sheen*38,18+sheen*30,14+sheen*20]);}
      }
      b.rect(ox+cx-27,oy+182,54,8,[15,18,15]);b.line(ox+cx-23,oy+181,ox+cx+23,oy+181,1,[85,71,47]);
      b.line(ox+cx-29,oy+43,ox+cx-29,oy+167,1.1,[183,146,100],.32);
      for(let i=0;i<5;i++){
        b.line(ox+cx-22,oy+44+i*22,ox+cx+20,oy+64+i*20,.6,[113,64,30],.32);
        b.line(ox+cx+20,oy+45+i*23,ox+cx-20,oy+66+i*19,.6,[102,64,32],.25);
      }
      for(let x=cx-18;x<=cx+18;x+=12)b.line(ox+x,oy+187,ox+x,oy+197,1,[79,68,43]);
    }
    b.rect(ox+82,oy+208,92,21,[19,23,19]);b.line(ox+89,oy+210,ox+167,oy+210,1,[88,68,42],.6);
    // The glass is small, so the cathodes fill their tubes: eyes grow about the
    // middle of each tube, the mouth about the middle of its module.
    const convert=([x,y])=>y<-.030?[ox+128+x*1.35/.208*256,oy+128-(y-.005+(y+.057)*.25)/.172*256]
      :[ox+128+(Math.sign(x)*.048+(x-Math.sign(x)*.060)*1.22)/.208*256,oy+128-(.026+(y-.026)*1.16)/.172*256];
    for(const path of paths(name))for(let i=1;i<path.length;i++){
      const a=convert(path[i-1]),c=convert(path[i]);
      b.line(...a,...c,13,[218,56,8],.07);b.line(...a,...c,8,[255,84,14],.16);b.line(...a,...c,4.4,[255,125,33],.65);b.line(...a,...c,2,[255,214,139]);
    }
  }
  return b.texture();
}
