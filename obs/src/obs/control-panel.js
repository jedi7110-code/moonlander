// The painted control panel under the cabin view: the section board with its
// position lamps, the drum clock and the way its keys go down and light up.
import {FLOORS} from './layout.js';

// The board is drawn 318 x 98: the three decks between the ladder's rails in
// the middle and a stair bay at either end.
export const PANEL_MAP={width:318,height:98,center:159,perMetre:8.2,deck:30,hull:13,end:18};
const floorHeight=index=>(870-FLOORS[index].y)*.016;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const across=x=>PANEL_MAP.center+clamp(x,-PANEL_MAP.end+.8,PANEL_MAP.end-.8)*PANEL_MAP.perMetre;

// World metres (x along the ship, y up) to the board. Between decks the lamp
// follows the climb instead of jumping from one floor to the next.
export function panelMapPoint(position){
  if(!position||!Number.isFinite(position.x)||!Number.isFinite(position.y))return null;
  const deck=clamp((floorHeight(0)-position.y)/(floorHeight(0)-floorHeight(1)),0,2);
  return{x:across(position.x),y:23+deck*PANEL_MAP.deck};
}

const LAMPS={droid:'#7fd0a0',cat:'#f4efe0',milo:'#ffb83d'};
function drawing(){
  const {center,perMetre,hull,end}=PANEL_MAP,left=center-hull*perMetre,right=center+hull*perMetre,outer=center-end*perMetre,far=center+end*perMetre;
  const decks=[4,34,64,94],rungs=[];
  for(let y=9;y<94;y+=8)rungs.push(`M${center-8} ${y}h16`);
  const flights=side=>[34,64].map(y=>`M${side[0]} ${y}L${side[1]} ${y+15}L${side[0]} ${y+30}`).join('');
  return `<g fill="none" stroke="#8d8b78" stroke-width="2"><path d="${decks.map(y=>`M${outer} ${y}H${far}`).join('')}M${left} 4V94M${right} 4V94M${outer} 4V94M${far} 4V94"/></g>`+
    `<path d="${[-8.4,-4.2,4.2,7.1].map(x=>`M${center+x*perMetre} 6V92`).join('')}" fill="none" stroke="#55543f"/>`+
    `<path class="map-fault" d="M${center+7.1*perMetre+1} 5H${right-1}V33H${center+7.1*perMetre+1}Z" fill="#f3803f"/>`+
    `<g fill="none" stroke="#d8c24a"><path d="M${center-8} 4V94M${center+8} 4V94" stroke-width="2"/><path d="${rungs.join('')}" stroke-width="1.5"/><path d="${flights([left-5,outer+6])}${flights([right+5,far-6])}" stroke-width="1.5"/></g>`+
    Object.entries(LAMPS).map(([id,color])=>`<g data-lamp="${id}" fill="${color}"><circle r="10"/><circle r="5.5"/></g>`).join('');
}

export function createPanelMap(svg){
  svg.setAttribute('viewBox',`0 0 ${PANEL_MAP.width} ${PANEL_MAP.height}`);svg.innerHTML=drawing();
  const lamps=Object.fromEntries(Object.keys(LAMPS).map(id=>[id,svg.querySelector(`[data-lamp="${id}"]`)]));
  return{update(positions,{selected=null,fault=false}={}){
    svg.classList.toggle('fault',Boolean(fault));
    for(const [id,lamp]of Object.entries(lamps)){
      const point=panelMapPoint(positions[id]);
      lamp.style.display=point?'':'none';lamp.classList.toggle('selected',id===selected);
      if(point)lamp.setAttribute('transform',`translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})`);
    }
  }};
}

// Four drums show the time; the plain text stays in the <time> for readers.
export function createPanelClock(time,drums){
  let shown='';
  return text=>{
    if(text===shown)return;
    shown=text;time.textContent=text;
    [...text.replace(':','')].forEach((digit,index)=>{if(drums[index])drums[index].textContent=digit;});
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
