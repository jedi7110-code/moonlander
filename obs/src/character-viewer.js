// The observation mode's page for those on board: one at a time, at its best and from any side, on the turntable of the
// spoke lobby (spoke-lobby.js). Reached from the ship's exterior, which the cabin opens, or as a page of its own.
// ?who=lucy opens on her, ?lang=en turns the lettering.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CAST} from './obs/character-cast.js';
import {createSubjectKeys,key} from './obs/observation-nav.js';
import {LOBBY_DARK,createSpokeLobby,loadSpokeLobby} from './obs/spoke-lobby.js';

const $=id=>document.getElementById(id),canvas=$('stage'),query=new URLSearchParams(location.search);
const embedded=query.get('embedded')==='1',lang=query.get('lang')==='en'?'en':'ja',words=(ja,en)=>lang==='ja'?ja:en;
const tell=action=>{if(embedded)parent.postMessage({type:'tara-exterior',action},location.origin);};
document.addEventListener('keydown',event=>{if(embedded&&event.key==='Escape'){event.preventDefault();tell('exit');}});
document.documentElement.lang=lang;document.title=words('観察モード | TARAIRON','Observation | TARAIRON');
canvas.setAttribute('aria-label',words('キャラクターを観察する3Dビュー。ドラッグで回転、ホイールで拡大','3D view of the character. Drag to turn, scroll to zoom'));
$('views').setAttribute('aria-label',words('見る向き','View'));
const say=text=>{$('status').textContent=text;};

// The cabin keeps its own scene while this one is open: on an iPhone, leave room for both, and on any
// touch screen keep only the pictures of the one who is shown.
const compact=/iPhone|iPod/.test(navigator.userAgent),spare=matchMedia('(pointer: coarse)').matches;
let cleanup=()=>{},closed=false;
// The keys are there from the start. Before the room is, a press only says who comes first; if the room could not be had,
// it opens the page anew.
let open=null,failed=false,first=CAST.find(entry=>entry.id===query.get('who'))??CAST[0];
const tabs=createSubjectKeys($('subjects'),{lang,select(id){
  const entry=CAST.find(one=>one.id===id);if(!entry||failed)return false;
  if(open)open(entry);else{first=entry;tabs.show(id);}
  return true;
}});
tabs.show(first.id);
window.addEventListener('pagehide',event=>{if(!event.persisted){closed=true;cleanup();}});

try{
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!compact,stencil:true,powerPreference:'high-performance'});
  cleanup=()=>{renderer.dispose();renderer.forceContextLoss();};
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.localClippingEnabled=true;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const anisotropy=renderer.capabilities.getMaxAnisotropy();
  const scene=new THREE.Scene();scene.background=new THREE.Color(LOBBY_DARK);
  const pmrem=new THREE.PMREMGenerator(renderer),studio=new RoomEnvironment(renderer),environment=pmrem.fromScene(studio,.04);
  scene.environment=environment.texture;studio.dispose?.();pmrem.dispose();
  say(words('読み込み中…','Loading…'));
  await loadSpokeLobby({anisotropy:Math.min(8,anisotropy)}).catch(error=>{throw Object.assign(error,{again:true});});
  if(closed)throw new Error('Closed during loading');
  const lobby=createSpokeLobby();scene.add(lobby.root);
  const camera=new THREE.PerspectiveCamera(26,1,.02,60),controls=new OrbitControls(camera,canvas);
  controls.enableDamping=true;controls.dampingFactor=.09;controls.rotateSpeed=.7;

  // One set of lamps, moved in or out with the size of whoever stands under them. Like the room they go round with the
  // eye: the cool one from behind is the light that falls down the ladder's well.
  const rig=new THREE.Group();scene.add(rig);
  const lamps=[['#ffe9d2',95,[-2.3,4.0,3.7],true],['#bcd9ff',80,[2.9,3.2,-3.2],true],['#ffd9c0',16,[3.2,1.5,3.2],false]].map(([colour,power,at,casts])=>{
    const lamp=new THREE.SpotLight(colour,power,0,.52,.8,2);lamp.castShadow=casts;
    if(casts){lamp.shadow.mapSize.setScalar(compact?1024:2048);lamp.shadow.radius=4;}
    rig.add(lamp,lamp.target);return {lamp,power,at};
  });
  function light(size){
    for(const {lamp,power,at}of lamps){
      lamp.intensity=power*size*size;lamp.position.fromArray(at).multiplyScalar(size);lamp.target.position.set(0,.85*size,0);
      if(lamp.castShadow){lamp.shadow.bias=-.0002;lamp.shadow.normalBias=.010*size;lamp.shadow.camera.near=1.2*size;lamp.shadow.camera.far=11*size;lamp.shadow.camera.updateProjectionMatrix();}
    }
  }

  // As sharp as the screen, unless this card cannot keep up with the one on show: then a step or two less.
  const SHARP=[compact?1.25:2,compact?1:1.5,compact?1:1.25],pace={step:0,mean:16,count:0};
  const sharpen=step=>{pace.step=step;pace.mean=16;pace.count=0;renderer.setPixelRatio(Math.min(devicePixelRatio,SHARP[step]));};
  function keepPace(ms){
    if(ms>250||document.hidden)return;                      // away, or loading: says nothing about the picture
    pace.mean+=(ms-pace.mean)*.05;
    if(++pace.count>50&&pace.mean>28&&pace.step<SHARP.length-1){sharpen(pace.step+1);resize();}
  }
  sharpen(0);

  const loaded=new Map(),step=new THREE.Vector3(),way=new THREE.Vector3();
  let current=null,shown=null,wanted=null,view=null,lastFocus=null,glide=null,lit=0;

  // The picture stands in the part of the window that the keys leave free.
  function margins(){
    const beside=getComputedStyle($('subjects')).position==='fixed',top=embedded?54:16;
    const below=innerHeight-Math.min(...[...$('controls').children].filter(e=>e.childElementCount&&(e.id!=='subjects'||!beside)).map(e=>e.getBoundingClientRect().top));
    return {top,below:below+10,left:beside?$('subjects').getBoundingClientRect().right:0};
  }
  function resize(){
    const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);
    const {top,below}=margins();camera.aspect=w/h;camera.setViewOffset(w,h,0,(below-top)/2,w,h);camera.updateProjectionMatrix();
  }
  // Where the eye stands for a view, and how far off.
  function place(next){
    const {top,below,left}=margins(),h=innerHeight,w=innerWidth,tan=Math.tan(camera.fov*Math.PI/360);
    const far=Math.max(next.high/2/(tan*Math.max(.3,(h-top-below)/h)),next.wide/2/(tan*camera.aspect*Math.max(.4,(w-2*left)/w)));
    const target=next.follow?next.follow().clone():new THREE.Vector3().fromArray(next.at);
    return {far,target,position:target.clone().add(way.fromArray(next.from).setLength(far))};
  }
  function reach(far){
    camera.near=Math.max(.004,far*.02);camera.far=far*8+30;camera.updateProjectionMatrix();
    controls.minDistance=.16*current.size;controls.maxDistance=Math.max(5.5*current.size,far*1.25);
  }
  const chosen=()=>[...$('views').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(current.views[i]===view)));
  function look(next){
    view=next;glide=null;const {far,target,position}=place(next);controls.target.copy(target);camera.position.copy(position);
    lastFocus=next.follow?target.clone():null;reach(far);controls.update();chosen();
  }
  // The same, but walked there: round the turntable, not through it.
  const around=new THREE.Spherical(),there=new THREE.Spherical();
  function walk(next,seconds){
    view=next;const {far,target,position}=place(next);lastFocus=null;
    around.setFromVector3(camera.position.clone().sub(controls.target));there.setFromVector3(position.sub(target));
    there.theta=around.theta+Math.atan2(Math.sin(there.theta-around.theta),Math.cos(there.theta-around.theta));
    glide={u:0,seconds,from:around.clone(),to:there.clone(),start:controls.target.clone(),target,far};controls.maxDistance=100;chosen();
  }
  function walkOn(dt){
    const g=glide;if(view.follow)g.target.copy(view.follow());   // (it moves meanwhile)
    g.u=Math.min(1,g.u+dt/g.seconds);const w=g.u*g.u*(3-2*g.u),mix=THREE.MathUtils.lerp;
    around.set(mix(g.from.radius,g.to.radius,w),mix(g.from.phi,g.to.phi,w),mix(g.from.theta,g.to.theta,w));
    controls.target.lerpVectors(g.start,g.target,w);camera.position.copy(controls.target).add(way.setFromSpherical(around));
    camera.far=Math.max(camera.far,g.far*8+30);camera.updateProjectionMatrix();
    if(g.u===1){glide=null;reach(g.far);if(view.follow)lastFocus=view.follow().clone();}
  }
  controls.addEventListener('start',()=>{if(glide){reach(glide.far);glide=null;}});
  // Gives back what the graphics card holds of someone; it is sent there again when they return.
  function release({root,pictures=[]}){
    pictures.forEach(t=>t?.dispose());                      // (those only a shader knows of)
    root.traverse(o=>{
      if(!o.isMesh)return;o.geometry.dispose();o.skeleton?.dispose();
      for(const m of [o.material].flat())for(const value of Object.values(m))if(value?.isTexture&&value!==scene.environment)value.dispose();
    });
  }
  function present(member){
    if(current&&current!==member){scene.remove(current.root);if(spare)release(current);}
    const before=view?.id;current=member;sharpen(0);scene.add(member.root);light(lit=member.size);lobby.stand(Boolean(member.small));
    viewKeys();formKey();
    resize();member.update(1/60,camera,canvas.height);member.root.updateMatrixWorld(true);
    look(member.views.find(v=>v.id===before)??member.views[0]);
  }
  function viewKeys(){$('views').replaceChildren();for(const v of current.views)key($('views'),v.label[lang],()=>look(v));}
  // Somebody who can turn into something else has a key for it.
  let turning=null;
  function formKey(){
    turning=null;$('form').replaceChildren();const {form}=current;if(!form)return;
    const member=current,trouble=words('読み込めませんでした。もう一度押してください。','Could not be loaded. Press it again.');
    turning=key($('form'),form.label()[lang],async()=>{
      try{const asked=form.toggle();formState();await asked;}catch(error){console.error(error);if(member===current&&!$('status').textContent){say(trouble);setTimeout(()=>{if($('status').textContent===trouble)say('');},4000);}}
      formState();
    });
    formState();
  }
  function formState(){
    const {form}=current;if(!turning||!form)return;const text=form.loading?words('準備中…','One moment…'):form.busy?words(form.state==='becoming'?'変身中…':'戻り中…','Changing…'):form.label()[lang];
    if(turning.disabled!==form.busy)turning.disabled=form.busy;if(turning.firstChild.textContent!==text)turning.firstChild.textContent=text;
  }
  // As it changes, the views become those of the other body and the eye steps back, or closer.
  function changed(member){
    if(member!==current)return;const id=view?.id;viewKeys();resize();
    walk(member.views.find(v=>v.id===id)??member.views[0],member.form.state==='becoming'?4.6:3.4);
  }
  async function show(entry){
    wanted=entry;tabs.show(entry.id);document.documentElement.dataset.character=entry.id;delete document.documentElement.dataset.ready;
    if(loaded.get(entry)?.member!==current)say(words('読み込み中…','Loading…'));
    try{
      if(!loaded.has(entry)){const slot={};slot.promise=entry.load({anisotropy}).then(member=>{member.form?.onChange(()=>changed(member));return slot.member=member;});loaded.set(entry,slot);}
      const member=await loaded.get(entry).promise;
      if(closed||wanted!==entry)return;
      if(member!==current)present(member);
      shown=entry;say('');document.documentElement.dataset.ready=entry.id;
      const next=new URLSearchParams(location.search);next.set('who',entry.id);history.replaceState(null,'',`?${next}`);
    }catch(error){
      loaded.delete(entry);console.error(error);
      if(wanted!==entry)return;
      if(shown){wanted=shown;tabs.show(shown.id);document.documentElement.dataset.character=shown.id;}
      say(words('読み込めませんでした。もう一度キャラを選んでください。','Could not be loaded. Choose the character again.'));
    }
  }

  let last=performance.now();
  function frame(now){
    const dt=Math.min(.05,Math.max(0,(now-last)/1000));if(current)keepPace(now-last);last=now;if(!current)return;
    current.update(dt,camera,canvas.height);formState();
    if(Math.abs(current.size-lit)>1e-4)light(lit=current.size);
    if(glide)walkOn(dt);
    // A close view stays with the face; the person watching keeps the angle and the distance they chose.
    else if(lastFocus&&view.follow){step.copy(view.follow()).sub(lastFocus).multiplyScalar(1-Math.exp(-dt*5));lastFocus.add(step);controls.target.add(step);camera.position.add(step);}
    // Whoever looks stays in the room: not under the floor, not above the ceiling, not off to the side.
    const wide=1.6*current.size,off=Math.hypot(controls.target.x,controls.target.z);
    if(off>wide){step.set(controls.target.x,0,controls.target.z).multiplyScalar(wide/off-1);controls.target.add(step);camera.position.add(step);}
    step.set(0,THREE.MathUtils.clamp(controls.target.y,0,Math.min(2.4*current.size,lobby.ceiling-.3))-controls.target.y,0);controls.target.add(step);camera.position.add(step);
    controls.update();
    const height=THREE.MathUtils.clamp(camera.position.y,.012,lobby.ceiling-.22);if(height!==camera.position.y){camera.position.y=height;camera.lookAt(controls.target);}
    const angle=Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z);lobby.face(angle);rig.rotation.y=angle;
    lobby.update(dt,renderer);
    renderer.render(scene,camera);
  }
  const observer=new ResizeObserver(()=>{
    resize();if(!current)return;if(!glide)return look(view);
    glide.far=glide.to.radius=place(view).far;               // still on the way: to where it is seen whole now
  });
  cleanup=()=>{observer.disconnect();renderer.setAnimationLoop(null);controls.dispose();loaded.forEach(({member})=>member&&release(member));lobby.dispose();environment.dispose();renderer.dispose();renderer.forceContextLoss();};
  canvas.addEventListener('webglcontextlost',()=>{if(!closed)say(words('表示が止まりました。開き直してください。','The view has stopped. Please open it again.'));});
  observer.observe(document.body);
  renderer.setAnimationLoop(frame);tell('ready');
  window.viewer={scene,camera,controls,renderer,lobby,CAST,show,look,frame,pace,get current(){return current;}};
  open=show;await show(first);
}catch(error){
  failed=true;if(!closed){console.error(error);say(error.again?words('読み込めませんでした。もう一度キャラを選んでください。','Could not be loaded. Choose the character again.'):words('この端末では表示できませんでした。','This view is not available on this device.'));}
}
