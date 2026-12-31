// MASHIMOTO: maker of the washing machine and the dryer, the works company (Mashimoto Kiken) of the novel FALL-LINE.
// Drawn as shapes, not set in a typeface, so it looks the same on every computer. A letter is 100 high.
// The mark is a viaduct: a deck over two arches, which read as an m.
const ring=points=>'M'+points.map(([x,y])=>`${x} ${y}`).join('L')+'Z';
const ARCHES='M0 0H128V15H0ZM0 22H128V100H108V58A17 17 0 0 0 74 58V100H54V58A17 17 0 0 0 20 58V100H0Z';
const LETTERS={
  M:[118,ring([[0,100],[0,0],[29,0],[59,50],[89,0],[118,0],[118,100],[94,100],[94,39],[67,84],[51,84],[24,39],[24,100]])],
  A:[114,ring([[0,100],[41,0],[73,0],[114,100],[87,100],[79,80],[35,80],[27,100]])+ring([[43,61],[57,25],[71,61]])],
  S:[100,ring([[16,0],[97,0],[97,20],[27,20],[24,23],[24,37],[27,40],[84,40],[100,56],[100,84],[84,100],[2,100],[2,80],[73,80],[76,77],[76,63],[73,60],[16,60],[0,44],[0,16]])],
  H:[108,ring([[0,0],[24,0],[24,40],[84,40],[84,0],[108,0],[108,100],[84,100],[84,60],[24,60],[24,100],[0,100]])],
  I:[24,ring([[0,0],[24,0],[24,100],[0,100]])],
  O:[114,ring([[18,0],[96,0],[114,18],[114,82],[96,100],[18,100],[0,82],[0,18]])+ring([[30,20],[84,20],[90,26],[90,74],[84,80],[30,80],[24,74],[24,26]])],
  T:[100,ring([[0,0],[100,0],[100,20],[62,20],[62,100],[38,100],[38,20],[0,20]])],
};
// Room between two letters: less where a slope or a T's arm already leaves some.
const GAP={MA:7,AS:7,OT:9,TO:9};
export const MARK={width:128,path:ARCHES};
// [path, how far to the right] of every letter. `arched`: both Ms are the viaduct itself.
export function mashimotoWord({arched=false}={}){
  const word='MASHIMOTO',shapes=[];let x=0;
  [...word].forEach((letter,i)=>{const [width,path]=arched&&letter==='M'?[MARK.width,MARK.path]:LETTERS[letter];shapes.push([path,x]);x+=width+(i<word.length-1?(arched&&letter==='M'?14:GAP[letter+word[i+1]]??15):0);});
  return{width:x,shapes};
}
// The three ways to set it, each [what is drawn, width, height]: 'mark' the viaduct in red before the name, 'word' the
// name alone with the viaduct for both its Ms, 'plate' the same in light letters on a dark plate.
export function mashimotoLogo(kind='mark',{ink='#2b302c',red='#a43a28',light='#d9d5c1'}={}){
  if(kind==='mark'){const {width,shapes}=mashimotoWord(),x=MARK.width+46;return{width:x+width,height:100,shapes:[[MARK.path,0,0,red],...shapes.map(([path,at])=>[path,x+at,0,ink])]};}
  const {width,shapes}=mashimotoWord({arched:true});
  if(kind==='word')return{width,height:100,shapes:shapes.map(([path,at])=>[path,at,0,ink])};
  const w=width+104,h=192,frame=(d,r)=>`M${d+r} ${d}H${w-d-r}A${r} ${r} 0 0 1 ${w-d} ${d+r}V${h-d-r}A${r} ${r} 0 0 1 ${w-d-r} ${h-d}H${d+r}A${r} ${r} 0 0 1 ${d} ${h-d-r}V${d+r}A${r} ${r} 0 0 1 ${d+r} ${d}Z`;
  return{width:w,height:h,shapes:[[frame(0,26),0,0,ink],[frame(9,18)+frame(14,14),0,0,light],...shapes.map(([path,at])=>[path,52+at,46,light])]};
}
export const mashimotoSvg=(kind,colors)=>{const {width,height,shapes}=mashimotoLogo(kind,colors);
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="MASHIMOTO">${shapes.map(([path,x,y,color])=>`<path transform="translate(${x} ${y})" fill="${color}" fill-rule="evenodd" d="${path}"/>`).join('')}</svg>`;};
// Into a drawn sheet, as large as fits a field of w by h.
export function paintMashimoto(c,w,h,kind,colors){
  if(typeof Path2D==='undefined')return;                    // (the tests' sheet has nothing to draw with)
  const logo=mashimotoLogo(kind,colors),k=Math.min(w/logo.width,h/logo.height);
  c.save();c.translate((w-logo.width*k)/2,(h-logo.height*k)/2);c.scale(k,k);
  for(const [path,x,y,color]of logo.shapes){c.save();c.translate(x,y);c.fillStyle=color;c.fill(new Path2D(path),'evenodd');c.restore();}
  c.restore();
}
