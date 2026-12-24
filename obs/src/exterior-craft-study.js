import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createExteriorShip,EXTERIOR} from './obs/ship-exterior.js';
import {HABITAT_ENVELOPE} from './obs/habitat-envelope.js';
import {createExteriorDissolve} from './obs/exterior-dissolve.js';
import {createExteriorGasPass} from './obs/exterior-gas-pass.js';
import {createExteriorShadow} from './obs/exterior-shadow.js';
import {fitExteriorInspectionDepth} from './obs/exterior-depth.js';
import {createExteriorPanelStudy} from './obs/exterior-panel-study.js';
import {createProbeLineStudy} from './obs/exterior-probe-line-study.js';
import {createDockingClearanceStudy} from './obs/exterior-docking-study.js';
import {createCargoHatchStudy} from './obs/exterior-cargo-hatch-study.js';
import {sampleExteriorProbeFlight,applyExteriorProbePose} from './obs/exterior-probe-flight.js';
import {DOCK_CAPTURE} from './obs/exterior-docking-lock.js';
import {prepareExteriorCraft} from './obs/exterior-production.js';
import {craft,craftReady} from './obs/exterior-craft-body.js';
import {dressMothership,dressProbe} from './obs/exterior-craft-dress.js';
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),probe=query.get('craft')==='probe';
let cleanup=()=>{};window.addEventListener('pagehide',()=>cleanup(),{once:true});
try{
  const renderer=new THREE.WebGLRenderer({canvas:$('view'),antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.localClippingEnabled=true;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
  const scene=new THREE.Scene();scene.background=new THREE.Color($('background').value);
  const ambient=new THREE.HemisphereLight(0xe3edf5,0x6e7480,1.25);scene.add(ambient);
  const key=new THREE.DirectionalLight(0xfff6e8,2.8);key.position.set(35,50,40);scene.add(key);
  const fill=new THREE.DirectionalLight(0xbacfe2,1);fill.position.set(-35,15,-30);scene.add(fill);
  await prepareExteriorCraft({names:['tarairon','barramundi']});
  const ship=createExteriorShip();ship.setCoreScale(2.6);ship.setAngle(55*Math.PI/180);
  const shadows=createExteriorShadow(key,ship);scene.add(key.target,fill.target);
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  function lighting(mode){
    const space=['space','space-warm','space-mid'].includes(mode);
    ambient.color.set(space?0xc4d5e1:0xe3edf5);ambient.groundColor.set(space?0x394b53:0x6e7480);ambient.intensity=space?.68:1.25;
    key.color.set(space?(mode==='space-warm'?0xfff2d4:0xffffff):0xfff6e8);key.intensity=space?3.15:2.8;
    if(mode==='space-mid')key.color.lerp(new THREE.Color(0xfff2d4),.5);
    fill.color.set(space?0x8ca7bd:0xbacfe2);fill.intensity=space?.65:1;
    renderer.shadowMap.enabled=space;
    if(space){shadows.update({id:'study'});fill.position.set(-38,-15,-30);}
    else{key.position.set(35,50,40);key.target.position.set(0,0,0);fill.position.set(-35,15,-30);}
    fill.target.position.set(0,0,0);
  }
  $('lighting').value=['space','space-warm','space-mid'].includes(query.get('lighting'))?query.get('lighting'):'studio';
  if($('lighting').value!=='studio'){$('background').value='#000000';scene.background.set('#000000');}
  lighting($('lighting').value);
  $('lighting').onchange=()=>{
    lighting($('lighting').value);
    const params=new URLSearchParams(location.search);params.set('lighting',$('lighting').value);history.replaceState(null,'',`?${params}`);
  };
  const model=probe?ship.dockedLander:ship.root;
  if(probe){model.removeFromParent();scene.add(model);}else{ship.probeDock.visible=true;ship.dockedLander.visible=false;scene.add(model);}
  const panelStudy=probe?null:createExteriorPanelStudy(ship);
  const probeLines=probe?createProbeLineStudy(ship):null;
  $('probe-lines-control').hidden=!probe;$('probe-lines').checked=query.get('lines')!=='0';
  const applyProbeLines=()=>{
    probeLines?.setEnabled($('probe-lines').checked);
    if(probe){
      const params=new URLSearchParams(location.search);params.set('lines',$('probe-lines').checked?'1':'0');history.replaceState(null,'',`?${params}`);
      $('detail-note').textContent=$('probe-lines').checked?'現行モデル / 既存の線だけ濃く':'現行モデル / 元の線の濃さ';
    }
  };
  $('probe-lines').onchange=applyProbeLines;
  applyProbeLines();
  $('panel-wear').checked=query.get('wear')!=='0';
  const applyPanelWear=()=>{
    panelStudy?.setWeathering($('panel-wear').checked);
    const params=new URLSearchParams(location.search);params.set('wear',$('panel-wear').checked?'1':'0');history.replaceState(null,'',`?${params}`);
    for(const link of document.querySelectorAll('[data-craft]')){const url=new URL(link.href);url.searchParams.set('wear',params.get('wear'));link.href=url;}
  };
  $('panel-wear').onchange=applyPanelWear;applyPanelWear();
  panelStudy?.setEnabled(true);
  $('panel-wear-control').hidden=probe;
  if(!probe)$('detail-note').textContent='現行モデル / パネルの分割・段差';
  const detailParams=new URLSearchParams(location.search);detailParams.set('detail',probe?'current':'enhanced');history.replaceState(null,'',`?${detailParams}`);
  for(const link of document.querySelectorAll('[data-craft]')){
    const url=new URL(link.href);url.searchParams.set('detail',link.dataset.craft==='mothership'?'enhanced':'current');link.href=url;
  }
  const inspectionBounds=new THREE.Box3().setFromObject(model);
  const cargoHatch=probe?null:createCargoHatchStudy(ship);
  $('cargo-hatch-control').hidden=probe;
  $('cargo-hatch').checked=!probe&&query.get('hatch')!=='original';
  const applyCargoHatch=()=>{
    const enabled=!probe&&$('cargo-hatch').checked;cargoHatch?.setEnabled(enabled);
    $('cargo-hatch-dimensions').hidden=!enabled;
    const params=new URLSearchParams(location.search);
    if(!probe)params.set('hatch',enabled?'cargo':'original');else params.delete('hatch');
    history.replaceState(null,'',`?${params}`);
  };
  $('cargo-hatch').onchange=()=>{applyCargoHatch();if(!probe)view('eva-hatch');};applyCargoHatch();
  // The detailed bodies go over everything the older studies built; untick to see what they replaced.
  const bodies=[craftReady('tarairon')&&dressMothership(ship,craft()),craftReady('barramundi')&&dressProbe(ship,craft())].filter(Boolean);
  $('craft-body').checked=bodies.length>0&&query.get('body')!=='0';$('craft-body').disabled=!bodies.length;
  const applyBody=()=>{
    const on=$('craft-body').checked;for(const body of bodies)body.setEnabled(on);if(bodies.length)craft().material.userData.craftWear.value=$('panel-wear').checked?1:0;
    for(const id of ['probe-lines-control','cargo-hatch-control'])if(on)$(id).hidden=true;
    if(on)$('detail-note').textContent='作り込み版 / 装甲と機構';
    const params=new URLSearchParams(location.search);params.set('body',on?'1':'0');history.replaceState(null,'',`?${params}`);
    for(const link of document.querySelectorAll('[data-craft]')){const url=new URL(link.href);url.searchParams.set('body',on?'1':'0');link.href=url;}
  };
  applyBody();
  // Collects the materials in use, so it comes after the bodies are on.
  const dockingClearance=probe?null:createDockingClearanceStudy(ship);
  $('craft-body').onchange=()=>{const url=new URL(location.href);url.searchParams.set('body',$('craft-body').checked?'1':'0');location.href=url;};
  $('panel-wear').addEventListener('change',applyBody);
  const camera=new THREE.PerspectiveCamera(38,1,.05,2000),controls=new OrbitControls(camera,$('view'));
  $('ladder-controls').hidden=!probe;
  const applyLadder=value=>{
    const extension=ship.probeLadder.setExtension(value);
    $('ladder-extension').value=extension;
    $('ladder-label').textContent=extension===0?'格納':extension===1?'展開':Math.round(extension*100)+'%';
    const params=new URLSearchParams(location.search);params.set('ladder',String(extension));history.replaceState(null,'',`?${params}`);
  };
  if(probe){
    applyLadder(query.get('ladder'));
    $('ladder-extension').oninput=()=>applyLadder($('ladder-extension').value);
    $('ladder-stow').onclick=()=>applyLadder(0);$('ladder-deploy').onclick=()=>applyLadder(1);
  }
  controls.enableDamping=true;controls.dampingFactor=.12;controls.screenSpacePanning=true;
  controls.minDistance=probe ? .35 : 5;controls.maxDistance=probe?80:700;
  const presentation=createExteriorDissolve(renderer,{samples:4}),gasPass=createExteriorGasPass(renderer,ship.probeThrusters.gas);
  const center=probe?new THREE.Vector3(0,2.7,0):new THREE.Vector3(-1.6,0,0),radius=probe?5:60;
  let current=query.get('view')||'whole',frame=0,disposed=false,dockingPlaying=false,dockingStart=0;
  const applyDockingTime=value=>{
    const seconds=THREE.MathUtils.clamp(Number(value)||0,0,3.6),flightTime=seconds<2?16+seconds*2:18+seconds;
    const pose=sampleExteriorProbeFlight(flightTime);
    applyExteriorProbePose(ship,pose);
    $('docking-lock-time').value=seconds;$('docking-lock-time-label').textContent=seconds.toFixed(2)+'秒';
    const tightening=DOCK_CAPTURE.swing/(DOCK_CAPTURE.swing+DOCK_CAPTURE.preload);
    $('docking-lock-state').textContent=pose.dockCapture===1?'ロック完了':pose.dockCapture>0?(pose.dockCapture<tightening?'爪を下降':'締め付け'):pose.latched?'着座・爪待機':'接近中';
  };
  const directions={whole:[1,.35,1.2],front:probe?[0,0,1]:[1,0,0],side:probe?[1,0,0]:[0,0,1],rear:probe?[0,0,-1]:[-1,0,0],under:[.3,-1,.35]};
  function view(name){
    current=name;controls.target.copy(center);camera.up.set(0,1,0);
    if(!probe){
      ship.dockedLander.visible=['docking','docking-lock','docking-section','docking-undocked'].includes(name);
      ship.dockedLander.position.set(0,name==='docking-undocked'?-3.4:0,0);
      ship.dockedLander.rotation.set(0,0,0);ship.setDockCapture(name==='docking-undocked'?0:1);
    }
    dockingPlaying=false;$('docking-lock-play').textContent='ロックを再生';
    $('docking-lock-controls').hidden=probe||name!=='docking-lock';
    if(!probe&&name==='docking-lock')applyDockingTime($('docking-lock-time').value);
    dockingClearance?.setEnabled(name==='docking-section');
    $('docking-dimensions').hidden=name!=='docking-section';
    if(probe&&['ladder','ladder-side','ladder-under'].includes(name)){
      controls.target.set(0,1.80,2.28);
      camera.position.copy(new THREE.Vector3(...(name==='ladder-side'?[3.5,2.2,3.2]:name==='ladder-under'?[1.8,.5,4.6]:[2.4,3.1,5.6])));
    }
    else if(name==='antenna'){
      controls.target.copy(probe?new THREE.Vector3(.8,6.3,-.4):new THREE.Vector3(22,11.5,-.45));
      camera.position.copy(probe?new THREE.Vector3(2.4,8,1.8):new THREE.Vector3(31,19,15));
    }
    else if(name==='bridge'&&!probe){
      controls.target.set(31,3,0);camera.position.set(53,24,32);
    }
    else if(name==='front-windows'&&!probe){controls.target.set(39,4.8,0);camera.position.set(53,9,6);}
    else if(name==='skylights'&&!probe){controls.target.set(41.8,6.7,0);camera.position.set(49,23,0);}
    else if((name==='service-top'||name==='service-under')&&!probe){
      const side=name==='service-top'?1:-1;
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(8,side*2.7,0)));
      camera.position.copy(controls.target).add(new THREE.Vector3(-5,side*18,9));
    }
    else if(name==='service-side'&&!probe){
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(7.3,0,2.8)));
      camera.position.copy(controls.target).add(new THREE.Vector3(-5,4,18));
    }
    else if(name==='service-cartridges'&&!probe){
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(-5.4,.15,-3.1)));
      camera.position.copy(controls.target).add(new THREE.Vector3(-3,1.5,-16));
    }
    else if(name==='pressurant-tanks'&&!probe){
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(-12.65,5.5,0)));
      camera.position.copy(ship.core.localToWorld(new THREE.Vector3(-19.15,11.5,11.5)));
    }
    else if((name==='service-cover'||name==='service-cover-left')&&!probe){
      const side=name==='service-cover-left'?-1:1;
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(7.55,2.09,side*2.13)));
      camera.position.copy(controls.target).add(new THREE.Vector3(-.8,3.8,side*4.5));
    }
    else if(name==='eva-hatch'&&!probe){
      const hatch=ship.evaHatches[1];hatch.updateWorldMatrix(true,false);
      controls.target.copy(hatch.localToWorld(new THREE.Vector3(0,0,.27)));
      camera.position.copy(hatch.localToWorld(new THREE.Vector3(2,.6,3.8)));
    }
    else if(name==='bow-face'&&!probe){
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(17.3,-.075,0)));
      camera.position.copy(controls.target).add(new THREE.Vector3(11,0,0));
    }
    else if(name==='habitat-face'&&!probe){
      const pod=ship.pods[0],z=(-HABITAT_ENVELOPE.front+HABITAT_ENVELOPE.rearRoomBack)/2;pod.updateWorldMatrix(true,false);
      controls.target.copy(pod.localToWorld(new THREE.Vector3(EXTERIOR.podLength/2+1.8,0,z)));
      camera.position.copy(pod.localToWorld(new THREE.Vector3(EXTERIOR.podLength/2+24,0,z)));
      camera.up.transformDirection(pod.matrixWorld);
    }
    else if(name==='habitat-hatch'&&!probe){
      const pod=ship.pods[0],z=(-HABITAT_ENVELOPE.front+HABITAT_ENVELOPE.rearRoomBack)/2;pod.updateWorldMatrix(true,false);
      controls.target.copy(pod.localToWorld(new THREE.Vector3(EXTERIOR.podLength/2+2,-.5,z)));
      camera.position.copy(pod.localToWorld(new THREE.Vector3(EXTERIOR.podLength/2+9,1,z)));
      camera.up.transformDirection(pod.matrixWorld);
    }
    else if((name==='habitat-mount'||name==='habitat-mount-rear')&&!probe){
      const pod=ship.pods[0],side=name==='habitat-mount-rear'?1:-1;pod.updateWorldMatrix(true,false);
      const {skinY,centerZ}=pod.userData.habitatMount;
      controls.target.copy(pod.localToWorld(new THREE.Vector3(0,skinY-.50,centerZ)));
      camera.position.copy(pod.localToWorld(new THREE.Vector3(13,skinY-15,side*22)));
      camera.up.transformDirection(pod.matrixWorld);
    }
    else if(name==='hub-mount'&&!probe){
      const pod=ship.pods[0];pod.updateWorldMatrix(true,false);
      controls.target.copy(ship.hub.localToWorld(new THREE.Vector3(0,4.05,0)));
      camera.position.copy(controls.target).add(new THREE.Vector3(13,0,0))
        .add(new THREE.Vector3(0,8,-12).transformDirection(pod.matrixWorld).multiplyScalar(14));
      camera.up.transformDirection(pod.matrixWorld);
    }
    else if(name==='engine-base'&&!probe){
      ship.core.updateWorldMatrix(true,false);
      controls.target.copy(ship.core.localToWorld(new THREE.Vector3(-18.2,0,0)));
      camera.position.copy(ship.core.localToWorld(new THREE.Vector3(-42,12,20)));
    }
    else if(name==='engine-mount'&&!probe){
      const engine=ship.engines[1];engine.updateWorldMatrix(true,false);
      controls.target.copy(engine.localToWorld(new THREE.Vector3(-.5,0,0)));
      camera.position.copy(engine.localToWorld(new THREE.Vector3(-3.8,3.3,4.2)));
    }
    else if(name==='docking-undocked'&&!probe){
      ship.probeDock.updateWorldMatrix(true,false);
      controls.target.copy(ship.probeDock.localToWorld(new THREE.Vector3(0,2.2,0)));
      camera.position.copy(ship.probeDock.localToWorld(new THREE.Vector3(9,1.5,18)));
    }
    else if((name==='docking'||name==='docking-lock'||name==='docking-section')&&!probe){
      ship.probeDock.updateWorldMatrix(true,false);
      controls.target.copy(ship.probeDock.localToWorld(new THREE.Vector3(0,name==='docking-section'?6.3:5.7,0)));
      camera.position.copy(ship.probeDock.localToWorld(name==='docking-section'?new THREE.Vector3(3.2,6.4,7.5):new THREE.Vector3(6,2.4,8)));
    }
    else if(name==='probe-port'&&probe){
      controls.target.set(0,5.35,0);camera.position.set(3.2,8.7,4.2);
    }
    else if(name==='markings'){
      controls.target.copy(probe?new THREE.Vector3(0,3.2,1.8):new THREE.Vector3(-34,-3.5,20));
      camera.position.copy(probe?new THREE.Vector3(4.7,3.8,8):new THREE.Vector3(-42,9,45));
    }
    else if(name==='nozzle'&&!probe){controls.target.set(-48,0,0);camera.position.set(-100,7,13);}
    else if(name==='nozzle'&&probe){controls.target.set(1.55,2.9,1);camera.position.set(4.5,4.1,4.6);}
    else if(name==='foot'&&probe){controls.target.set(2.75,.85,2.47);camera.position.set(4.5,1.55,4.7);}
    else{
      const distance=radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*Math.max(1,1/camera.aspect);
      camera.position.copy(center).add(new THREE.Vector3(...(directions[name]??directions.whole)).normalize().multiplyScalar(distance));
    }
    controls.update();for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===name));
  }
  $('name').textContent=probe?'小型船 BARRAMUNDI / 単独スタディー':'母艦 TARAIRON / 単独スタディー';document.title=$('name').textContent;
  for(const link of document.querySelectorAll('[data-craft]'))if(link.dataset.craft===(probe?'probe':'mothership'))link.setAttribute('aria-current','page');
  $('nozzle-bounce-control').hidden=probe;
  $('habitat-hatch-view').hidden=probe;
  $('habitat-face-view').hidden=probe;$('bow-face-view').hidden=probe;
  for(const id of ['service-top-view','service-under-view','service-side-view','service-cartridges-view','pressurant-tanks-view','service-cover-view','service-cover-left-view','eva-hatch-view','habitat-mount-view','habitat-mount-rear-view','hub-mount-view','engine-base-view','engine-mount-view','docking-view','docking-lock-view','docking-section-view','docking-undocked-view'])$(id).hidden=probe;
  $('probe-port-view').hidden=!probe;
  $('nozzle-bounce').onchange=()=>{ship.setNozzleBounce($('nozzle-bounce').checked);if(bodies.length)craft().material.userData.craftHeat.value=$('nozzle-bounce').checked?1:0;};
  $('gas-control').hidden=!probe;$('nozzle-view').hidden=false;$('nozzle-view').textContent=probe?'姿勢制御ノズル':'主エンジン内側';$('foot-view').hidden=!probe;$('bridge-view').hidden=probe;$('front-windows-view').hidden=probe;$('skylights-view').hidden=probe;
  $('note').textContent=probe?'姿勢制御ノズルと取付台を拡大して確認できます。ガスは減速中の噴射を表示します。':'オープニングと同じ母艦モデル。台座は常時表示。「ドッキング部」で小型船も表示します。';
  for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>view(button.dataset.view);
  $('docking-lock-time').oninput=()=>{dockingPlaying=false;$('docking-lock-play').textContent='ロックを再生';applyDockingTime($('docking-lock-time').value);};
  $('docking-lock-play').onclick=()=>{
    if(dockingPlaying){dockingPlaying=false;$('docking-lock-play').textContent='ロックを再生';return;}
    applyDockingTime(0);dockingStart=performance.now();dockingPlaying=true;$('docking-lock-play').textContent='一時停止';
  };
  $('background').onchange=()=>scene.background.set($('background').value);
  $('wire').onchange=()=>model.traverse(mesh=>{for(const material of [].concat(mesh.material??[]))if(!material.isShaderMaterial)material.wireframe=$('wire').checked;});
  $('reset').onclick=()=>view('whole');
  const resize=()=>{const rect=$('view').getBoundingClientRect();renderer.setSize(Math.max(1,rect.width),Math.max(1,rect.height),false);camera.aspect=rect.width/Math.max(1,rect.height);camera.updateProjectionMatrix();view(current);};
  const observer=new ResizeObserver(resize);observer.observe($('view'));resize();
  cleanup=()=>{if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();presentation.dispose();dockingClearance?.dispose();cargoHatch?.dispose();panelStudy?.dispose();probeLines?.dispose();if(probe){ship.probeDock.add(model);}ship.dispose();renderer.dispose();renderer.forceContextLoss();};
  await renderer.compileAsync(scene,camera);$('status').hidden=true;
  // The compositor supplies the opaque/depth and gas targets to the draw callback.
  function render(now){
    if(disposed)return;frame=requestAnimationFrame(render);controls.update();
    if(dockingPlaying){
      const seconds=Math.min(3.6,(now-dockingStart)/1000);applyDockingTime(seconds);
      if(seconds===3.6){dockingPlaying=false;$('docking-lock-play').textContent='もう一度再生';}
    }
    fitExteriorInspectionDepth(camera,controls.target,inspectionBounds);
    ship.probeThrusters.update({visible:probe&&$('gas').checked,thrusterClock:{seconds:6+(now/1000% .28),approachDuration:8,captureDuration:12,coreScale:2.6}});
    presentation.render({from:camera,to:null,mix:0},(_view,target,gasTarget)=>gasPass.render(scene,camera,target,gasTarget));
  }
  frame=requestAnimationFrame(render);
}catch(error){$('status').textContent=`表示できません: ${error.message}`;console.error(error);}
