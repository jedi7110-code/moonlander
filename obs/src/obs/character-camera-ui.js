const labels={front:['正面','Front'],left:['左斜め上','Upper left'],right:['右斜め上','Upper right']};
const names={milo:['マイロ','Milo'],cat:['ルーシー','Lucy'],droid:['ドロイド','Droid']};
const menus=new WeakMap();
// (asked several times a second: what is there already is not written again)
const mark=(node,name,value)=>{if(node.getAttribute(name)!==String(value))node.setAttribute(name,value);};

function updateCharacterMenu(document,panel,selected,reopen){
  const touch=Boolean(document.defaultView?.matchMedia('(pointer: coarse)').matches);
  const setVisible=visible=>{
    if(panel.hidden===visible)panel.hidden=!visible;
    for(const id of Object.keys(names))mark(document.getElementById('view-'+id),'aria-expanded',String(visible&&selected===id));
  };
  let menu=menus.get(panel);
  // HUD refreshes must not reopen a dismissed menu or restart its timer.
  if(!menu||menu.selected!==selected||menu.touch!==touch||reopen){
    clearTimeout(menu?.timer);
    menu={selected,touch,closed:false};menus.set(panel,menu);
    if(selected&&touch)menu.timer=setTimeout(()=>{
      menu.closed=true;setVisible(false);
      if(panel.contains(document.activeElement))document.getElementById('view-'+selected).focus({preventScroll:true});
    },5000);
  }
  setVisible(Boolean(selected)&&!menu.closed);
}

export function updateCharacterCameraUI(document,view,words,{reopen=false}={}){
  const $=id=>document.getElementById(id),camera=view?.characterCamera,panel=$('character-view-controls');
  const available=Boolean(camera?.available),selected=camera?.selected;
  updateCharacterMenu(document,panel,available?selected:null,reopen);
  if(available){
    const owner=document.querySelector(`[data-camera-character="${selected}"]`);
    if(panel.parentElement!==owner)owner.append(panel);
    mark(panel,'aria-label',`${words(...names[selected])} / ${words('視点','Camera')}`);
    const next=words(...labels[{front:'left',left:'right',right:'front'}[camera.angle]]);
    const angle=$('follow-angle');mark(angle,'data-angle',camera.angle);
    mark(angle,'aria-label',`${words('俯瞰角度を切り替える','Change viewing angle')}: ${next}`);
    const eye=$('first-person'),eyeLabel=words('本人の目線','Own eyes');
    mark(eye,'aria-pressed',String(camera.firstPerson));mark(eye,'aria-label',eyeLabel);
  }
  for(const id of ['zoom-in','zoom-out'])$(id).disabled=Boolean(camera?.active);
  updateFirstPersonOverlay(document,camera?.rest,Boolean(camera?.active));
}

export function updateFirstPersonOverlay(document,rest,active){
  const $=id=>document.getElementById(id),closure=active?(rest?.closure??0):0;
  const lids=$('first-person-eyelids');if(lids.hidden!==(closure===0))lids.hidden=closure===0; // (in every picture)
  if(closure){
    const edge=60*closure,curve=40*closure-30*Math.sin(Math.PI*closure);
    $('first-person-upper-lid').setAttribute('d',`M0 0H100V${edge}Q50 ${curve} 0 ${edge}Z`);
    $('first-person-lower-lid').setAttribute('d',`M0 100H100V${100-edge}Q50 ${100-curve} 0 ${100-edge}Z`);
  }
}
