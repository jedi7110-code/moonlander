// The painted control panel under the cabin view: the drum clock and the way
// its keys go down and light up.

// Four drums show the time; the plain text stays in the <time> for readers.
export function createPanelClock(time,drums){
  let shown='';
  return text=>{
    if(text===shown)return;
    shown=text;time.textContent=text;
    [...text.replace(':','')].forEach((digit,index)=>{if(drums[index]&&drums[index].textContent!==digit)drums[index].textContent=digit;});
  };
}

// A quick tap would be over before the lamp under the key is seen.
const SHORTEST_PRESS_MS=140;
export function bindPanelKeys(root,{now=()=>performance.now()}={}){
  const lifting=new Map();
  root.addEventListener('pointerdown',event=>{
    const key=event.target.closest?.('.key');
    if(!key||key.disabled||event.button>0)return;
    const view=root.ownerDocument.defaultView,since=now();clearTimeout(lifting.get(key));key.classList.add('down');
    const release=()=>{
      view.removeEventListener('pointerup',release);view.removeEventListener('pointercancel',release);
      lifting.set(key,setTimeout(()=>{lifting.delete(key);key.classList.remove('down');},Math.max(0,SHORTEST_PRESS_MS-(now()-since))));
    };
    view.addEventListener('pointerup',release);view.addEventListener('pointercancel',release);
  });
}
