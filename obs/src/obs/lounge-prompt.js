export function loungeGamePromptAvailable(brain,gamesOpen=false){
  return !gamesOpen&&brain.isSeatedInLounge()&&!brain.loungeEntry&&!brain.loungeExit&&!brain.gamePending;
}

// Screen pixels relative to the canvas/viewport, not to the browser window.
export function loungeGamePromptPosition(point,width,height,popupWidth,popupHeight){
  if(!point||![point.x,point.y,point.z,width,height,popupWidth,popupHeight].every(Number.isFinite))return null;
  if(point.z< -1||point.z>1||point.x<0||point.x>width||point.y<0||point.y>height)return null;
  const inset=12,bottom=point.y-10;
  if(popupWidth>width-inset*2||bottom-popupHeight<inset)return null;
  return{x:Math.max(inset+popupWidth/2,Math.min(width-inset-popupWidth/2,point.x)),y:bottom};
}

// (in every picture: what is so already is not written again, or the page is worked out anew each time)
export function updateLoungeGamePrompt(element,brain,gamesOpen,view){
  const hide=hidden=>{if(element.hidden!==hidden)element.hidden=hidden;},put=(side,value)=>{if(element.style[side]!==value)element.style[side]=value;};
  if(!view||!loungeGamePromptAvailable(brain,gamesOpen)){hide(true);return;}
  hide(false);
  const position=loungeGamePromptPosition(view.miloHeadScreenPosition(),view.width,view.height,element.offsetWidth,element.offsetHeight);
  hide(!position);
  if(position){put('left',`${position.x}px`);put('top',`${position.y}px`);}
}
