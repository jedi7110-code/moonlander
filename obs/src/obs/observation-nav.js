// The keys of the observation mode: the ship from outside and everybody on board. They stand in the same place on
// both of its pages (ship-exterior-study.html?viewer=free, character-viewer.html); a key leads from one to the other.
// Their look: observation-nav.css.
const word=(ja,en)=>({ja,en});
export const SUBJECTS=Object.freeze([
  {id:'ship',label:word('宇宙船','Ship')},{id:'milo',label:word('マイロ','Milo')},{id:'curtis',label:word('カーティス','Curtis')},
  {id:'lucy',label:word('ルーシー','Lucy')},{id:'droid',label:word('3817','3817')},{id:'mouse',label:word('ネズミ','Mouse')},
]);
// How the cabin opens the ship's own page; it is found the same way again after a visit to somebody.
const SHIP={viewer:'free',panelLines:'soft',planetScale:'enhanced'};
export function observationPage(id,search=''){
  const query=new URLSearchParams(search);
  if(id==='ship'){query.delete('who');for(const [key,value]of Object.entries(SHIP))if(!query.has(key))query.set(key,value);return `./ship-exterior-study.html?${query}`;}
  query.set('who',id);return `./character-viewer.html?${query}`;
}
export function key(parent,label,press){
  const button=document.createElement('button'),text=document.createElement('span');button.type='button';button.className='key';text.textContent=label;button.append(text);
  button.onclick=press;parent.append(button);return button;
}
export const press=(parent,chosen)=>{for(const b of parent.children)b.setAttribute('aria-pressed',String(b===chosen));};
// `select(id)` may keep the page and return true. Otherwise the page is replaced: "back" still leaves the observation mode.
export function createSubjectKeys(parent,{lang='ja',select=()=>false}={}){
  parent.classList.add('keys','subjects');parent.setAttribute('role','group');parent.setAttribute('aria-label',lang==='ja'?'観察するもの':'What to look at');
  const keys=new Map();
  for(const {id,label}of SUBJECTS)keys.set(id,key(parent,label[lang],()=>{if(!select(id))location.replace(observationPage(id,location.search));}));
  return {show:id=>press(parent,keys.get(id))};
}
