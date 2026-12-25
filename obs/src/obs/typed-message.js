// Messages come up on the monitor the way the landing briefing does: one letter
// at a time, a short stop at each line end, a block cursor until it is done.
// The pace is the briefing's (js/preload.js, startBriefing).
export const LETTER_MS=20,LINE_MS=60;

// How many letters are out after `elapsed` milliseconds.
export function lettersOut(text,elapsed){
  let time=0,count=0;
  for(const letter of text){
    if(time>elapsed)break;
    count+=letter.length;time+=letter==='\n'?LINE_MS:LETTER_MS;
  }
  return count;
}

// `typed` and `rest` stand in the same paragraph. The letters still to come keep
// their place unseen, so the box and its line breaks do not move while it types.
export function createTypedMessage({root,typed,rest,now=()=>performance.now(),instant=()=>false}){
  let timer=null;
  const stop=()=>{clearTimeout(timer);timer=null;};
  const show=text=>{
    stop();
    const start=now();
    const step=()=>{
      const count=instant()?text.length:lettersOut(text,now()-start),done=count>=text.length;
      typed.textContent=text.slice(0,count);rest.textContent=text.slice(count);
      root.classList.toggle('typing',!done);
      timer=done?null:setTimeout(step,LETTER_MS);
    };
    step();
  };
  return{show,stop};
}
