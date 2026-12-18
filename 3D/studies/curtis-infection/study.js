import {createMutationRig} from './mutation-rig.js';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createCurtis} from '../../../obs/src/obs/curtis-model.js';
import {knuckleWalk,knuckleRun} from './gait.js';
import {sampleChase,CHASE_DURATION} from './chase-motion.js';
import {createPursuitActor} from './pursuit-actor.js';

const $=id=>document.getElementById(id);
const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
const canvas=document.querySelector('canvas'),viewport=document.querySelector('.viewport');
const scene=new THREE.Scene();scene.background=new THREE.Color('#1d292d');
const camera=new THREE.PerspectiveCamera(36,1,.02,60);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
const controls=new OrbitControls(camera,canvas);controls.minDistance=.5;controls.maxDistance=9;controls.enableDamping=true;
const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),env=pmrem.fromScene(room,.04);
scene.environment=env.texture;room.dispose();pmrem.dispose();
scene.add(new THREE.HemisphereLight('#d9e8ec','#41423b',2.0));
let keyLight;
for(const [color,intensity,pos] of [['#ffe3bf',3.0,[2,4,4]],['#b4d9ed',2.0,[-3,3,0]],['#c5cfc6',1,[0,3,-3]]]){
  const light=new THREE.DirectionalLight(color,intensity);light.position.set(...pos);scene.add(light);
  if(pos[0]===2){
    keyLight=light;scene.add(light.target);
    light.castShadow=true;light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.005;
    Object.assign(light.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.1,far:10});
  }
}
const floor=new THREE.Mesh(new THREE.CircleGeometry(3,96),new THREE.MeshStandardMaterial({color:'#243236',roughness:.92}));
floor.rotation.x=-Math.PI/2;floor.position.y=-.008;floor.receiveShadow=true;scene.add(floor);
const grid=new THREE.GridHelper(6,30,'#405054','#304044');grid.position.y=-.006;grid.material.transparent=true;grid.material.opacity=.35;scene.add(grid);
const chaseGrid=new THREE.GridHelper(36,180,'#405054','#304044');chaseGrid.position.y=-.006;chaseGrid.material.transparent=true;chaseGrid.material.opacity=.35;chaseGrid.visible=false;scene.add(chaseGrid);
const motionCarrier=new THREE.Group();motionCarrier.name='Curtis travel';scene.add(motionCarrier);

let phase=2,playing=false,motion=null,motionPlaying=false,motionTime=0,lastMotionFrame=0,last=0,root,arm,rig,currentView='front',milo,miloPromise;
function resize(){const {width,height}=viewport.getBoundingClientRect();renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();view(currentView);}
const observer=new ResizeObserver(resize);observer.observe(viewport);resize();
function view(name='front'){
  currentView=name;
  const target=new THREE.Vector3(-.18,.78,.22);
  const offsets={front:[1.8,1.25,4.3],side:[-4.7,.5,.6],back:[-.7,.8,-4.9],arm:[-.5,.3,.8],face:[-.35,.12,1.25],feet:[-.8,.8,2],chase:[-5,2.9,6.3]};
  if(motion==='chase')target.add(motionCarrier.position);
  if(name==='chase'&&milo)target.copy(motionCarrier.position).lerp(milo.root.position,.5).setY(.80);
  if(name==='arm'){
    if(arm){root.updateMatrixWorld(true);arm.elbow.getWorldPosition(target);target.lerp(arm.hand.getWorldPosition(new THREE.Vector3()),.55);}
    else target.set(-.30,.48,.48);
  }
  if(name==='feet')target.set(0,.16,.12).add(motionCarrier.position);
  if(name==='face'){
    if(root){root.updateMatrixWorld(true);root.userData.head.getWorldPosition(target);target.y+=.07;target.z+=.11;}
    else target.set(-.06,1.05,.65);
  }
  const offset=new THREE.Vector3(...offsets[name]);
  const width=name==='chase'?5.2:name==='face'?.72:name==='feet'?1.03:name==='arm'?.70+smooth(.2,1,phase)*.45:2.25;
  const fitDistance=width/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect);
  offset.setLength(Math.max(offset.length(),fitDistance));
  controls.target.copy(target);camera.position.copy(target).add(offset);controls.update();
}
view();

function apply(){
  if(!root)return;
  // IK is solved in the stationary character frame. Only the outer carrier
  // travels, so a world-space chase cannot pull the feet back to the origin.
  motionCarrier.position.set(0,0,0);motionCarrier.rotation.set(0,0,0);motionCarrier.updateMatrixWorld(true);
  const ground=$('pose').value==='ground'?smooth(.2,.85,phase):0;
  const chase=motion==='chase'?sampleChase(motionTime):null;
  const gait=chase?.gait??(motion==='walk'?knuckleWalk(motionTime):motion==='run'?knuckleRun(motionTime):null);
  const contact=rig.pose(phase,{gait,reach:$('pose').value==='reach',grounded:$('pose').value==='ground',surface:$('surface').checked,joints:$('joints').checked});
  canvas.dataset.walking=String(motion==='walk');canvas.dataset.walkPhase=String(gait?.phase??0);
  canvas.dataset.motion=motion??'still';canvas.dataset.motionPlaying=String(motionPlaying);canvas.dataset.motionTime=String(motionTime);
  canvas.dataset.chaseStage=chase?.stage??'';canvas.dataset.chaseGap=String(chase?.gap??'');
  canvas.dataset.handContact=String(contact.contact);
  canvas.dataset.handFloorY=String(contact.minY??'');
  canvas.dataset.footFloorY=contact.feetY?.join(',')??'';
  canvas.dataset.otherHandContact=String(contact.otherContact??false);
  canvas.dataset.otherHandFloorY=String(contact.otherMinY??'');
  canvas.dataset.elbowKneeDistances=contact.elbowKneeDistances?.join(',')??'';
  if(chase&&milo){
    motionCarrier.position.fromArray(chase.curtisPosition);motionCarrier.rotation.y=chase.curtisYaw;motionCarrier.updateMatrixWorld(true);
    milo.root.visible=true;milo.update(chase);
    const centre=motionCarrier.position.clone().lerp(milo.root.position,.5);
    keyLight.position.copy(centre).add(new THREE.Vector3(2,4,4));keyLight.target.position.copy(centre);keyLight.target.updateMatrixWorld(true);
    if(currentView==='chase'){
      centre.y=.80;const delta=centre.clone().sub(controls.target);camera.position.add(delta);controls.target.copy(centre);
    }
  }
  root.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.skeleton.update();}});
  renderer.shadowMap.needsUpdate=true;
  const names=['00 / 通常','01 / 異変','02 / 伸長','03 / 片腕変貌','04 / 全身へ侵食','05 / 全身変貌'];
  const texts=['月面でエイリアンに負傷させられた右腕には、通常時から包帯を巻いている。','包帯の下で右腕の関節が移動し始め、肘と前腕が膨らむ。',ground?'膨らむ右腕で包帯が裂ける。腰と膝を曲げ、下向きの拳を床へ下ろしていく。':'右腕の膨張で包帯が裂け、腕の重さに引かれて右肩が下がる。',ground?'腰と膝を曲げ、丸めた右手の拳と両足で体重を支える。':'指先は丸いまま。足を接地させ、重い右腕側へ胴と肩が傾く。','右肩から背中と胴へ侵食が広がる。左肘も移動し、もう一方の腕が伸び始める。','両腕の拳で体を支え、服は裂け落ち、靴も脱落する。肩と背中は甲殻に覆われ、顔と足指まで変貌する。'];
  const index=phase<.08?0:phase<.45?1:phase<.85?2:phase<=1.04?3:phase<1.84?4:5;
  $('phase-name').textContent=names[index];$('description').textContent=texts[index];
  $('amount').value=`${Math.round(phase/2*100)}%`;$('progress').value=phase;
  document.querySelectorAll('[data-phase]').forEach((b,i)=>{b.classList.toggle('active',i===index);b.setAttribute('aria-pressed',String(i===index));});
  updateMotionUi(chase);
  if(currentView==='face')view('face');
}

function pause(){playing=false;$('play').textContent='変化を再生';}
function updateMotionUi(chase){
  for(const [id,label] of [['walk','歩行'],['run','走行']]){
    $(id).textContent=motion===id?`${label}を止める`:`${label}を見る`;$(id).setAttribute('aria-pressed',String(motion===id));
  }
  $('chase').textContent=motion!=='chase'?'マイロを発見 → 追走':motionTime>=CHASE_DURATION?'もう一度追走':motionPlaying?'追走を一時停止':'追走を再開';
  $('chase-controls').hidden=motion!=='chase';
  $('motion-label').textContent=chase?`${chase.stage}${motionPlaying?'':' / 停止中'}`:motion==='walk'?'低い姿勢の歩行':motion==='run'?'両腕で床を押して走る':'右腕 → 肩・背中 → 左腕・脚・顔';
  if(chase){
    $('chase-progress').value=motionTime;$('chase-time').textContent=`${motionTime.toFixed(1)} / ${CHASE_DURATION.toFixed(1)}秒`;
    $('motion-status').textContent=chase.done?'追走の再生が終了しました。時間を戻してポーズを確認できます。':chase.stage;
  }else $('motion-status').textContent=motion==='walk'?'拳と足を順に運び、重い体をゆっくり支えます。':motion==='run'?'両腕で着地を受け、後脚で押し出す速い四足走行。':'歩行・走行を個別に比較できます。追走ではマイロに気づき、向き直って走り出します。';
}
function stopMotion(){
  motion=null;motionPlaying=false;motionTime=0;
  motionCarrier.position.set(0,0,0);motionCarrier.rotation.set(0,0,0);motionCarrier.updateMatrixWorld(true);
  if(milo)milo.root.visible=false;$('milo-label').hidden=true;
  floor.scale.setScalar(1);grid.visible=true;chaseGrid.visible=false;
  keyLight.position.set(2,4,4);keyLight.target.position.set(0,0,0);keyLight.target.updateMatrixWorld(true);
  Object.assign(keyLight.shadow.camera,{left:-2,right:2,top:2,bottom:-2});keyLight.shadow.camera.updateProjectionMatrix();
  if(currentView==='chase')view('front');
}
function startSimpleMotion(kind){
  pause();const stop=motion===kind;stopMotion();
  if(!stop){motion=kind;motionPlaying=true;lastMotionFrame=0;phase=2;$('pose').value='ground';}
  apply();if(!stop)view('side');
}
async function startChase(){
  pause();
  if(motion==='chase'){
    if(motionTime>=CHASE_DURATION)motionTime=0;
    lastMotionFrame=motionTime-1/30;motionPlaying=!motionPlaying;apply();return;
  }
  stopMotion();motion='loading';apply();$('motion-status').textContent='マイロを読み込み中…';$('chase').disabled=true;
  try{
    miloPromise??=createPursuitActor().then(actor=>{scene.add(actor.root);actor.root.visible=false;return actor;});
    milo=await miloPromise;
    if(motion!=='loading')return;
    motion='chase';motionTime=0;motionPlaying=true;lastMotionFrame=0;phase=2;$('pose').value='ground';
    floor.scale.setScalar(6);grid.visible=false;chaseGrid.visible=true;
    Object.assign(keyLight.shadow.camera,{left:-5,right:5,top:5,bottom:-5});keyLight.shadow.camera.updateProjectionMatrix();
    apply();view('chase');
  }catch(error){miloPromise=null;stopMotion();apply();$('motion-status').textContent=`追走を読み込めませんでした: ${error.message}`;console.error(error);}
  finally{$('chase').disabled=false;}
}
try{
  root=await createCurtis();motionCarrier.add(root);root.rotation.set(0,0,0);
  rig=createMutationRig(root);arm=rig.arm;
  root.traverse(o=>{if(o.isMesh&&o.material?.depthTest!==false)o.castShadow=true;});
  apply();
  await renderer.compileAsync(scene,camera);$('loading').hidden=true;
  for(const id of ['progress','play','reset','pose','surface','joints','walk','run','chase'])$(id).disabled=false;
  $('progress').oninput=()=>{pause();stopMotion();phase=Number($('progress').value);apply();};
  $('play').onclick=()=>{stopMotion();playing=!playing;if(playing&&phase>=2)phase=1;$('play').textContent=playing?'一時停止':'変化を再生';apply();};
  $('reset').onclick=()=>{pause();stopMotion();phase=0;apply();};
  $('walk').onclick=()=>startSimpleMotion('walk');$('run').onclick=()=>startSimpleMotion('run');$('chase').onclick=startChase;
  $('chase-progress').oninput=()=>{motionTime=Number($('chase-progress').value);lastMotionFrame=motionTime-1/30;motionPlaying=false;apply();};
  $('chase-view').onclick=()=>view('chase');
  $('pose').onchange=()=>{stopMotion();apply();};$('surface').onchange=apply;$('joints').onchange=apply;
  document.querySelectorAll('[data-phase]').forEach(b=>b.onclick=()=>{pause();stopMotion();phase=Number(b.dataset.phase);apply();});
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
  // Read-only scene handle for inspection and targeted visual checks.
  window.curtisInfectionStudy={root,scene,camera,renderer,get phase(){return phase;},get playing(){return playing;}};
}catch(error){$('loading').textContent=`読み込みに失敗しました: ${error.message}`;console.error(error);}
renderer.setAnimationLoop(now=>{
  const dt=last?Math.min((now-last)/1000,.08):0;last=now;
  if(playing&&!document.hidden){phase=Math.min(2,phase+dt/12);apply();if(phase===2)pause();}
  if(motionPlaying&&!document.hidden){
    motionTime+=dt;
    if(motion==='chase'&&motionTime>=CHASE_DURATION){motionTime=CHASE_DURATION;motionPlaying=false;apply();}
    else if(motionTime-lastMotionFrame>=1/30){lastMotionFrame=motionTime;apply();}
  }
  controls.update();renderer.render(scene,camera);
  if(motion==='chase'&&milo){
    const point=milo.root.userData.head.getWorldPosition(new THREE.Vector3());point.y+=.35;point.project(camera);
    $('milo-label').hidden=point.z< -1||point.z>1;
    $('milo-label').style.left=`${(point.x*.5+.5)*viewport.clientWidth}px`;$('milo-label').style.top=`${(-point.y*.5+.5)*viewport.clientHeight}px`;
  }
});
window.addEventListener('pagehide',()=>{renderer.setAnimationLoop(null);observer.disconnect();controls.dispose();env.dispose();renderer.dispose();},{once:true});
