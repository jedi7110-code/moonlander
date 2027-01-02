import {stationVisit} from './station-step.js';
import {MiloPoseBlend} from './milo-pose-blend.js';
import {StanceHold} from './stance-hold.js';
import {laneOnTrip} from './lane-walk.js';
import * as THREE from 'three';
import {CABIN_PIXEL_RATIO,CABIN_SHADOW_SIZE,CABIN_AMBIENCE,limitCabinLights,limitShadowCasters} from './lighting.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {materials,createStaticShadowProxySteps} from './materials.js';
import {FixtureInstances} from './fixture-instances.js';
import {createGroupShadowProxySteps} from './group-shadow-proxy.js';
import {createStaticShadowThinningSteps} from './static-shadow-thinning.js';
import {buildShip,buildShipInBackground,positionX,positionY,HABITAT_VIEW} from './ship.js';
import {createMiloSteps,animateMilo} from './characters.js';
import {poseHumanTrip} from './human-stair-gait.js';
import {poseCatPath,enterCatPath} from './cat-stair-gait.js';
import {loadCabinLucy as loadLucy,createCabinLucySteps as createLucySteps,animateCabinLucy as animateLucy,disposeCabinLucy as disposeLucy} from './lucy-cabin.js';
import {currentAction} from './state.js';
import {animatePlants} from './plants.js';
import {createHarvestDelivery} from './harvest-delivery.js';
import {loadMiloHead} from './head.js';
import {animateDelivery} from './delivery.js';
import {animateBathroom} from './bathroom.js';
import {animateCatPorts} from './cat-ports.js';
import {animateGym,BIKE} from './gym.js';
import {CAT_BERTH,catCutZ,CAT_PORT,CAT_SOFA,LOUNGE_SEAT,CABIN_AISLE,FLOORS,getStation,ladderApproachDepth} from './layout.js';
import {animateAirlock,animateHatchFault,OUTER_HATCH_SERVICE_POINT} from './eva.js';
import {createEVALeak} from './eva-leak.js';
import {evaGearCloseUp,loadEVAGear} from './eva-gear.js';
import {ClosePictures} from './close-pictures.js';
import {loadMiloBody} from './milo-body.js';
import {animateMedical,medicalExitTime,medicalReadings} from './medical.js';
import {BUNK_BED,reclineProgress,reclineExitProgress} from './recline.js';
import {animateBunk} from './bunk.js';
import {catAtBerth} from './bunk-visit.js';
import {diningApproach} from './dining.js';
import {loungeWorldPose} from './lounge-conversation.js';
import {applyCabinLadder,updateCabinClimb} from './cabin-ladder.js';
import {actorWalkway} from './cabin-walkway.js';
import {updateTableLeisureProps} from './lounge-table-props.js';
import {teaserSwing} from './cat-teaser-pose.js';
import {createLucyToon} from './lucy-toon.js';
import {lucyLook} from './lucy-look.js';
import {loadLucyFur,dressLucy} from './lucy-fur.js';
import {loadGinger,wearGinger} from './lucy-ginger.js';
import {createLucyRunRigSteps} from './lucy-run-rig.js';
import {loadMouseBody,createMouseBody,CABIN_TONE} from './mouse-body.js';
import {createMiloToonSteps} from './milo-toon.js';
import {createCabinToon} from './cabin-toon.js';
import {createCabinSignage} from './cabin-signage.js';
import {finishCabinFixtures} from './cabin-fixtures.js';
import {updateMiloBandage} from './milo-bandage.js';
import {createDroidChargingBaySteps,DROID_DOCK} from './droid-charging.js';
import {createDroidServiceRig} from './droid-service.js';
import {droidCloseUp,loadDroidBody} from './droid-body.js';
import {CabinStartupLighting} from './startup-lighting.js';
import {CabinEmergencyLighting} from './emergency-lighting.js';
import {isMiloMirrorView} from './cabin-mirror.js';
import {createDirectMirror} from './direct-mirror.js';
import {attachHairGrowth} from './hair-growth.js';
import {createGroomingTools,prepareGroomingMotion} from './grooming.js';
import {createMachinedMetals} from './machined-metals.js';
import {CharacterCamera} from './character-camera.js';
import {createMetalDeckStyle} from './metal-deck.js';
import {nextPreparationFrame,runPreparationSteps} from './background-preparation.js';
import {visibleInScene} from './deferred-preparation.js';
import {letGoOfPlates} from './cabin-plate.js';
import {letGoOfHair,letGoOfPicture,letGoOfShapes,letGoOfTables,onPhone,phoneBitmap} from './phone.js';
import {PhoneDrawing} from './phone-drawing.js';
import {XRCharacterPicker} from './xr-quality.js';

export class ObservationView {
  // Typical step counts of the two sliced assembly phases, so the connection
  // gauge moves through them; a drift only makes it reach a milestone early.
  static SHIP_BUILD_STEPS=94;static PREPARATION_STEPS=300;
  static async create(canvas,{cabinStyle='cartoon',floorBuilder,characterViews=false,deferGroomCache=false,deferOptional=false,catLook=lucyLook(),nextFrame=nextPreparationFrame,onProgress=()=>{}}={}){
    const phase=(from,to,expected)=>count=>onProgress(from+(to-from)*Math.min(1,count/expected));
    // The head takes most of this phase (its hair and eyes are built here), so
    // it weighs more and reports its own stages; the rest count when resolved.
    const assetNames=['materials','head','lucy','eva','body','droid'],weights=[1,6,1,1,1,1],done=[0,0,0,0,0,0],assetTimes={},assetStart=performance.now();
    const total=weights.reduce((a,b)=>a+b,0),report=()=>onProgress(.4*done.reduce((sum,fraction,i)=>sum+fraction*weights[i],0)/total);
    const assets=[materials(),loadMiloHead(undefined,{copy:'-light',onProgress:fraction=>{done[1]=Math.max(done[1],fraction);report();}}),ObservationView.loadCat(catLook,deferGroomCache),loadEVAGear({copy:'-light'}),loadMiloBody(),loadDroidBody({copy:'-light'})];
    const [m,head,lucy]=await Promise.all(assets.map((asset,i)=>asset.then(value=>{done[i]=1;report();assetTimes[assetNames[i]]=Math.round(performance.now()-assetStart);if(globalThis.document?.documentElement)document.documentElement.dataset.cabinAssetsMs=JSON.stringify(assetTimes);return value;})));
    const deckStyle=floorBuilder?null:createMetalDeckStyle();
    Object.values(m).forEach(mat=>{if(mat.isMeshStandardMaterial)mat.envMapIntensity=CABIN_AMBIENCE.environment;});
    const builtShip=await buildShipInBackground(m,{floorBuilder:floorBuilder??deckStyle.buildFloor,stairTower:true,spare:onPhone(),nextFrame,onStep:phase(.4,.6,ObservationView.SHIP_BUILD_STEPS)});
    onProgress(.6);if(onPhone())letGoOfPlates();
    const view=new ObservationView(canvas,m,head,lucy,{floorBuilder:floorBuilder??deckStyle.buildFloor,builtShip,deferSetup:true,deferOptional});
    const preparation=[],prepared=phase(.6,.8,ObservationView.PREPARATION_STEPS);
    await runPreparationSteps(view.preparationSteps,{nextFrame,onStep:(label,ms)=>{preparation.push({name:typeof label==='string'?label:'batch',ms:Math.round(ms)});document.documentElement.dataset.cabinAssemblyMs=JSON.stringify(preparation);prepared(preparation.length);}});
    delete view.preparationSteps;
    onProgress(.8);
    view.deckStyle=deckStyle;
    try{
      await nextFrame();
      finishCabinFixtures(view);
      await nextFrame();
      const roots=[view.ship.staticMesh,view.ship.animated,view.droidBay.root,view.droidService.root,view.harvestDelivery.root];
      view.cabinSignage=await createCabinSignage(roots);
      onProgress(.86);
      await nextFrame();
      // (a phone stays with the small ones)
      if(!view.phone)view.closePictures=new ClosePictures(view.renderer);
      if(view.closePictures)for(const closeUp of [evaGearCloseUp(view.ship.staticMesh),droidCloseUp(view.droidBay.droid.root),head.userData.closeUp])view.closePictures.add(closeUp);
      view.cabinToon=createCabinToon(roots);
      view.cabinToon.setStyle(cabinStyle);
      onProgress(.92);
      await nextFrame();
      // Practical lighting also exists in studies that don't replay startup.
      view.startupLighting=new CabinStartupLighting([...roots,view.milo,view.cat],{reducedMotion:view.reducedMotion,start:false});
      const workCenter=new THREE.Vector3(OUTER_HATCH_SERVICE_POINT.x-.12,positionY(FLOORS[getStation('airlock').floor].y)+OUTER_HATCH_SERVICE_POINT.y,OUTER_HATCH_SERVICE_POINT.z);
      await nextFrame();
      view.emergencyLighting=new CabinEmergencyLighting([...roots,view.milo,view.cat],{reducedMotion:view.reducedMotion,workCenter});
      onProgress(.97);
      await nextFrame();
      if(characterViews)view.characterCamera=new CharacterCamera(view);
      if(view.phone){
        view.shadowThinning?.settle();
        view.scene.updateMatrixWorld(true);view.drawing=await runPreparationSteps(PhoneDrawing.createSteps(view),{nextFrame});
        // (the cables along the ceilings are looked up there when Curtis runs his head into them: slung-cables.js)
        letGoOfShapes(view.ship.staticMesh,mesh=>/^ceiling/.test(mesh.userData.region??''));
        letGoOfHair(view.milo,{scanned:true});
      }
      onProgress(1);
      return view;
    }catch(error){view.dispose();throw error;}
  }
  // The rebuilt cats need no grooming correction: it was fitted to the first one's skin.
  static async loadCat(look,deferGroomCache){
    const wear={ginger:loadGinger,fur:loadLucyFur}[look];if(!wear)return loadLucy({deferGroomCache});
    const [lucy,body]=await Promise.all([loadLucy({deferGroomCache:true}),wear()]);
    return {...lucy,[look]:body};
  }
  constructor(canvas,m,head,lucy,{deferSetup=false,...options}={}){
    const steps=this.setupSteps(canvas,m,head,lucy,options);
    if(deferSetup)this.preparationSteps=steps;
    else while(!steps.next().done){};
  }
  *setupSteps(canvas,m,head,lucy,{floorBuilder,builtShip,deferOptional=false}={}){
    this.canvas=canvas;this.phone=onPhone();if(this.phone)letGoOfTables();this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x090d0f);
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,stencil:true,powerPreference:'high-performance'});
    this.renderer.localClippingEnabled=true;
    if(this.phone)this.renderer.debug.checkShaderErrors=false; // (to ask after each program makes the phone wait for it)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,CABIN_PIXEL_RATIO));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=CABIN_AMBIENCE.exposure;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    yield;
    const pmrem=new THREE.PMREMGenerator(this.renderer),environment=new RoomEnvironment();
    this.envTarget=pmrem.fromScene(environment,.04);this.scene.environment=this.envTarget.texture;environment.dispose();pmrem.dispose();
    Object.values(m).forEach(mat=>{if(mat.isMeshStandardMaterial)mat.envMapIntensity=CABIN_AMBIENCE.environment;});
    this.scene.add(new THREE.HemisphereLight(CABIN_AMBIENCE.sky,CABIN_AMBIENCE.ground,CABIN_AMBIENCE.ambient));
    const key=new THREE.DirectionalLight(CABIN_AMBIENCE.key,CABIN_AMBIENCE.keyPower);key.position.set(-5,12,15);key.castShadow=true;key.shadow.mapSize.set(CABIN_SHADOW_SIZE,CABIN_SHADOW_SIZE);Object.assign(key.shadow.camera,{left:-19,right:19,top:11,bottom:-10,near:.1,far:60});key.shadow.bias=-.0001;key.shadow.normalBias=.024;key.target.position.set(0,5,0);this.scene.add(key,key.target);
    const fill=new THREE.DirectionalLight(CABIN_AMBIENCE.fill,CABIN_AMBIENCE.fillPower);fill.position.set(12,7,9);this.scene.add(fill);
    yield;
    this.ship=builtShip??buildShip(m,{floorBuilder});limitCabinLights(this.ship.animated);this.scene.add(this.ship.staticMesh,this.ship.animated);
    this.shadowProxy=yield* createStaticShadowProxySteps(this.ship.staticMesh);
    if(this.shadowProxy){this.scene.add(this.shadowProxy);this.shadowThinning=yield* createStaticShadowThinningSteps(this.renderer,key,this.shadowProxy);}
    yield;
    this.droidBay=yield* createDroidChargingBaySteps(positionY(FLOORS[DROID_DOCK.floor].y));this.scene.add(this.droidBay.root);
    yield;
    this.droidService=createDroidServiceRig(this.droidBay,this.ship);this.scene.add(this.droidService.root);
    // Preserve the powered-down pose until the live routine is attached.
    this.droidService.actorRoot.position.copy(this.droidBay.root.position);
    yield;
    this.hairGrowth=attachHairGrowth(head);this.hairGrowth.setGrowth(0);
    this.milo=yield* createMiloSteps(m,head);this.scene.add(this.milo);
    yield;
    this.cat=yield* createLucySteps(lucy);this.scene.add(this.cat);
    yield;
    if(deferOptional){
      this.catRunPreparation=createLucyRunRigSteps(this.cat);this.catRunPreparation.next();
    }else this.catRun=yield* createLucyRunRigSteps(this.cat);
    this.harvestDelivery=createHarvestDelivery(m,this.scene);
    yield;
    this.groomingTools=createGroomingTools(this.milo.userData.body,m,createMachinedMetals());
    yield;
    if(!deferOptional)this.prepareGroomingMotion();
    yield;
    this.characterToon=[yield* createMiloToonSteps(this.milo)];
    yield;
    if(lucy.ginger)this.catDress=wearGinger(this.cat,lucy.ginger);
    else if(lucy.fur)this.catDress=dressLucy(this.cat,lucy.fur,{light:.62});
    else this.characterToon.push(createLucyToon(this.cat));
    yield;
    for(const tool of Object.values(this.groomingTools)){
      tool.visible=false;
      tool.traverse(part=>{if(part.material?.anisotropy>0)part.material.defines.USE_UV='';});
    }
    this.restingMirror=new THREE.Mesh(new THREE.PlaneGeometry(.72,.89),new THREE.MeshStandardMaterial({color:0xa8b5b5,metalness:1,roughness:.08}));
    this.restingMirror.material.userData.cabinKeepSurface=true;
    this.ship.groomingStation.mirror.add(this.restingMirror);
    if(!deferOptional)this.prepareMirror();
    this.camera=new THREE.PerspectiveCamera(24,1,.1,150);
    this.mode='all';this.zoom=1;this.center=new THREE.Vector3(0,HABITAT_VIEW.centerY,0);this.targetCenter=this.center.clone();this.viewHeight=15;this.targetHeight=15;
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.onStation=null;this.onModeChange=null;this.feedback=null;this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;this.touchScreen=matchMedia('(pointer: coarse)').matches;
    this.evaLeak=createEVALeak(positionY(FLOORS[getStation('eva').floor].y),{reducedMotion:this.reducedMotion});this.scene.add(this.evaLeak.root);
    this.resize=()=>{if(this.renderer.xr.isPresenting)return;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;this.zoomAnchor=null;this.width=r.width;this.height=r.height;this.renderer.setSize(r.width,r.height,false);this.fitHeight=Math.max(HABITAT_VIEW.minHeight,29.4/(r.width/r.height));if(this.mode==='all')this.targetHeight=this.fitHeight/this.zoom;this.setFrustum();};
    this.observer=new ResizeObserver(this.resize);this.observer.observe(canvas);this.resize();this.viewHeight=this.targetHeight;this.setFrustum();
    this.listeners=[];this.bindControls();
    limitShadowCasters(this.scene);
    // Rigid parts of moving fixtures cast through one merged proxy per group and
    // repeated fittings share instanced draws; both verify themselves per frame.
    this.shadowProxies=yield* createGroupShadowProxySteps(this.ship.animated);
    this.fixtureInstances=new FixtureInstances(this.ship.animated,this.scene);
  }
  // Asked for twice at once (a preview, and the cabin's own preparation) he is still made only once: the other stayed on the sofa as he sat down.
  async prepareCurtis(){
    if(this.curtis||this.disposed)return;
    return this.curtisComing??=this.makeCurtis().catch(error=>{this.curtisComing=null;throw error;});
  }
  async makeCurtis(){
    const {CurtisView}=await import('./curtis-view.js');
    if(this.disposed)return;
    const visitor=await CurtisView.create(this);
    if(this.disposed){visitor.dispose();return;}
    if(this.phone){visitor.root.updateMatrixWorld(true);visitor.root.traverse(mesh=>{if(mesh.isMesh)this.drawing?.add(mesh,{person:true});});letGoOfHair(visitor.root);}
    this.curtis=visitor;this.scene.add(visitor.root);this.closePictures?.add(visitor.root.userData.head.userData.closeUp);
  }
  prepareGroomingMotion(){
    this.groomingMotion??=prepareGroomingMotion(this.milo,this.ship.groomingStation,this.groomingTools,{origin:this.ship.groomingStation.origin});
  }
  prepareMirror(){
    if(this.groomingMirror||this.disposed)return;
    this.groomingMirror=createDirectMirror({room:this.ship.groomingStation.mirrorRoom});
    this.ship.groomingStation.mirror.add(this.groomingMirror);
  }
  // She is rare and small, so the cabin is shown first and fetches her afterwards; compilePrograms then readies her with the rest.
  async prepareMouse(assets){
    if(this.mouse||this.disposed)return;
    const mouse=createMouseBody(await assets,{tone:CABIN_TONE});if(this.disposed){mouse.dispose();return;}
    mouse.root.visible=false;limitShadowCasters(mouse.root);
    this.startupLighting?.addRoots([mouse.root]);this.emergencyLighting?.addRoots([mouse.root]);
    this.scene.add(mouse.root);this.mouse=mouse;
  }
  async prepareDeferredDetails(nextFrame=nextPreparationFrame){
    const mouse=loadMouseBody();mouse.catch(()=>{});
    if(this.catRunPreparation){
      const rig=await runPreparationSteps(this.catRunPreparation,{nextFrame});
      if(this.disposed){rig.dispose();return;}
      this.catRun=rig;this.catRunPreparation=null;
    }
    await nextFrame();if(this.disposed)return;
    this.prepareGroomingMotion();
    await nextFrame();
    try{await this.prepareMouse(mouse);}catch(error){console.warn('The mouse could not be loaded; none will appear.',error);}
    // The wall toward space now, and not at the touch of the key; and over to the graphics card with it.
    if(this.phone&&!this.disposed&&this.characterCamera){await nextFrame();const {wall}=this.characterCamera;await nextFrame();await this.warmDraws({within:wall});}
  }
  bind(type,fn,options){this.canvas.addEventListener(type,fn,options);this.listeners.push([type,fn,options]);}
  // Shader submission is synchronous even with compileAsync. Pace submission
  // as well as assembly; keep clipping and shadow program variants intact.
  async compilePrograms({visibleOnly=false,nextFrame=nextPreparationFrame,onProgress=()=>{}}={}){
    const {renderer,scene,camera}=this;
    const planeCount=material=>Math.max(...(Array.isArray(material)?material:[material]).map(m=>m?.clipIntersection?0:(m?.clippingPlanes?.length||0)));
    const group=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value);};
    const clipped=new Map(),depth=new Map(),selected=new Set();
    this.preparedMeshes??=new WeakSet();
    // (a mesh on a layer no camera looks at is never drawn: the first cat under the rebuilt one)
    scene.traverse(object=>{if(object.material&&!this.preparedMeshes.has(object)&&object.layers.test(camera.layers)&&(!visibleOnly||visibleInScene(object)))selected.add(object);});
    const included=object=>selected.has(object);
    scene.traverse(object=>{if(object.material&&included(object)){const count=planeCount(object.material);if(count)group(clipped,count,object);}});
    // The characters toggle eyelids, eyes and tools per frame, so all of their
    // parts count as shadow casters; elsewhere only visible casters do.
    const characters=new Set([this.milo,this.cat,this.mouse?.root].filter(Boolean));
    const underCharacter=object=>{for(let o=object;o;o=o.parent)if(characters.has(o))return true;return false;};
    const casting=object=>included(object)&&(underCharacter(object)||visibleInScene(object));
    for(const probe of this.shadowDepthProbes(casting))group(depth,probe.userData.clippingCount,probe);
    const target=new THREE.WebGLRenderTarget(1,1),pending=[];
    this.depthProbeMaterials??=[];
    this.depthProbeMaterials.push(...[...depth.values()].flat().filter(probe=>probe.userData.ownsMaterial).map(probe=>probe.material));
    let batchStart=performance.now(),primed=null,submitted=0;
    // Programs are four fifths of this phase for the gauge; uploads the rest.
    const submits=[...depth.values()].flat().length+[...clipped.values()].flat().length+[...selected].filter(object=>!planeCount(object.material)).length;
    const submit=async(object,count,shadow=false)=>{
      const previous=renderer.getRenderTarget();
      try{
        if(primed!==count){this.primeClipping(count,target);primed=count;}
        renderer.setRenderTarget(shadow?target:null);
        pending.push(renderer.compileAsync(object,camera,scene));
      }finally{renderer.setRenderTarget(previous);}
      onProgress(.8*++submitted/Math.max(1,submits));
      if(performance.now()-batchStart>=4){await nextFrame();batchStart=performance.now();primed=null;}
    };
    try{
      for(const count of new Set([0,...clipped.keys(),...depth.keys()])){
        // The shadow pass renders into a target, which is part of the program key.
        for(const probe of depth.get(count)??[])await submit(probe,count,true);
        if(count){for(const object of clipped.get(count)??[])await submit(object,count);continue;}
        // Compile leaves, using the real scene for lights and environment. Passing
        // the whole scene submits hundreds of programs in one uninterrupted task.
        for(const object of selected)if(!planeCount(object.material))await submit(object,count);
      }
    }finally{target.dispose();for(const {geometry,material}of this.primers?.values()??[]){geometry.dispose();material.dispose();}this.primers=null;}
    // Keep the probes' depth materials until dispose(): they hold the programs
    // for casters that only appear later (eyelids, grooming tools).
    await Promise.all(pending);
    // Upload textures individually; leaving them for the first cabin draw makes
    // that single frame block the movie even after shader compilation finishes.
    const textures=new Set(),near=new Set(),followed=new Set([...characters,this.droidBay?.droid?.root,this.curtis?.root]);
    const onSomebody=object=>{for(let o=object;o;o=o.parent)if(followed.has(o))return true;return false;};
    scene.traverse(object=>{
      if(!included(object))return;
      for(const material of (Array.isArray(object.material)?object.material:[object.material]).filter(Boolean)){
        // (worn: it stands about in the ship as well, in the same pictures: spare-boots.js)
        const close=this.phone&&(material.userData.worn||onSomebody(object)),add=texture=>{textures.add(texture);if(close)near.add(texture);};
        for(const value of Object.values(material))if(value?.isTexture&&!value.isRenderTargetTexture)add(value);
        for(const uniform of Object.values(material.uniforms??{}))if(uniform.value?.isTexture&&!uniform.value.isRenderTargetTexture)add(uniform.value);
      }
    });
    const uploads=await this.uploadTextures(textures,{near,nextFrame,onProgress:share=>onProgress(.8+.2*share)});
    if(globalThis.document?.documentElement)document.documentElement.dataset[visibleOnly?'cabinTextureUploadMs':'cabinDeferredTextureUploadMs']=JSON.stringify(uploads);
    for(const object of selected)this.preparedMeshes.add(object);
  }
  // near: those on somebody the camera goes up to, for a phone (phone.js); without it, all of them.
  async uploadTextures(textures,{near=textures,nextFrame=nextPreparationFrame,onProgress=()=>{}}={}){
    this.preparedTextures??=new WeakSet();near=new Set(near);
    const uploads=[],decoded=new WeakMap(),queue=[...textures].filter(texture=>!this.preparedTextures.has(texture));
    // (what was painted here may be painted anew; a picture from a file is done with once all who show it have it)
    const whose=new Map(queue.map(texture=>[texture,texture.source])),left=new Map();for(const source of whose.values())left.set(source,(left.get(source)??0)+1);
    const handedOver=texture=>{
      const source=whose.get(texture),more=left.get(source)-1;if(more){left.set(source,more);return;}
      left.delete(source);if(source.data?.tagName==='IMG')decoded.get(source)?.forEach(letGoOfPicture);
    };
    for(const texture of queue){
      // (two of these may go on side by side, for the cabin and for somebody who comes in, and the other one may have been quicker)
      if(this.phone&&this.preparedTextures.has(texture)){handedOver(texture);continue;}
      const image=texture.image;
      if(typeof createImageBitmap==='function'&&['IMG','CANVAS'].includes(image?.tagName)){
        let variants=decoded.get(texture.source);if(!variants)decoded.set(texture.source,variants=new Map());
        const key=`${texture.flipY}|${texture.premultiplyAlpha}`;
        if(!variants.has(key)){
          // Decode/convert off the main thread instead of paying for it inside
          // texImage2D. ImageBitmap owns orientation and premultiplication.
          const options={imageOrientation:texture.flipY?'flipY':'none',premultiplyAlpha:texture.premultiplyAlpha?'premultiply':'none',colorSpaceConversion:'none'};
          const bitmap=await(this.phone?phoneBitmap(image,options,near.has(texture)):createImageBitmap(image,options));
          variants.set(key,new THREE.Source(bitmap));
        }
        if(this.phone&&this.preparedTextures.has(texture)){handedOver(texture);continue;}
        texture.source=variants.get(key);texture.needsUpdate=true;
      }
      const start=performance.now();this.renderer.initTexture(texture);
      this.preparedTextures.add(texture);
      if(this.phone)handedOver(texture);
      uploads.push(Math.round(performance.now()-start));onProgress(uploads.length/queue.length);await nextFrame();
    }
    return uploads;
  }
  // within: only what is under it, whether it is shown or not.
  async warmDraws({visibleOnly=false,within=null}={}){
    const {scene,camera,renderer}=this,objects=[];
    scene.traverse(object=>{if(object.material&&(!visibleOnly||visibleInScene(object)))objects.push({object,mask:object.layers.mask,culled:object.frustumCulled});});
    const autoUpdate=renderer.shadowMap.autoUpdate,shown=within?.visible;
    renderer.shadowMap.autoUpdate=false;if(within)within.visible=true;
    const wanted=new Set(objects);if(within){const own=new Set();within.traverse(o=>own.add(o));for(const one of objects)if(!own.has(one.object))wanted.delete(one);}
    for(const {object}of objects){object.layers.mask=0;object.frustumCulled=false;}
    try{
      // Warm real geometry/VAOs and program uniforms in small draws. Lights,
      // environment, canvas and camera are the actual cabin's, so the first
      // complete draw reuses these programs rather than recompiling variants.
      const list=[...wanted];for(let i=0;i<list.length;i+=8){
        const batch=list.slice(i,i+8);
        for(const {object,mask}of batch)object.layers.mask=mask;
        renderer.render(scene,camera);
        for(const {object}of batch)object.layers.mask=0;
        await nextPreparationFrame();
      }
    }finally{
      for(const {object,mask,culled}of objects){object.layers.mask=mask;object.frustumCulled=culled;}
      renderer.shadowMap.autoUpdate=autoUpdate;if(within)within.visible=shown;
    }
  }
  primeClipping(count,target){
    // (kept until all programs are there: let go each time, its own program was linked anew for every batch, and waited for)
    this.primers??=new Map();let mesh=this.primers.get(count);
    if(!mesh){
      const planes=count?Array.from({length:count},()=>new THREE.Plane()):null;
      this.primers.set(count,mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({clippingPlanes:planes})));mesh.frustumCulled=false;
    }
    this.renderer.setRenderTarget(target);this.renderer.render(new THREE.Scene().add(mesh),this.camera);
  }
  // Mirror WebGLShadowMap.getDepthMaterial: one detached probe per distinct
  // depth program the first shadow pass will build (custom depth materials,
  // and the shared depth material's side / alpha / clipping / rig variants).
  shadowDepthProbes(visible){
    const {renderer,scene}=this,probes=[],seen=new Set();
    const shadowSide={[THREE.FrontSide]:THREE.BackSide,[THREE.BackSide]:THREE.FrontSide,[THREE.DoubleSide]:THREE.DoubleSide};
    scene.traverse(object=>{
      if(!object.isMesh||!(object.castShadow||object.userData.mayCastShadow)||!visible(object)||Array.isArray(object.material))return;
      const material=object.material,geometry=object.geometry;
      const clippingCount=renderer.localClippingEnabled&&material.clipShadows===true&&Array.isArray(material.clippingPlanes)&&material.clippingPlanes.length?material.clippingPlanes.length:0;
      const rig=[!!object.isSkinnedMesh,!!object.isInstancedMesh,geometry.morphAttributes.position?.length??0,geometry.morphAttributes.normal?.length??0,geometry.morphAttributes.color?.length??0].join('|');
      let depthMaterial,key;
      if(object.customDepthMaterial){depthMaterial=object.customDepthMaterial;key=`custom|${depthMaterial.uuid}|${rig}`;}
      else{
        key=[material.shadowSide??shadowSide[material.side],!!material.map,material.map?.channel??0,!!material.alphaMap,material.alphaMap?.channel??0,material.alphaTest>0,!!material.displacementMap&&material.displacementScale!==0,clippingCount,!!material.clipIntersection,rig].join('|');
        if(seen.has(key))return;
        depthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      }
      if(seen.has(key))return;
      seen.add(key);
      // The shadow pass copies these onto its depth material every frame,
      // custom ones included; the program key depends on them.
      depthMaterial.side=material.shadowSide??shadowSide[material.side];
      depthMaterial.alphaMap=material.alphaMap;depthMaterial.alphaTest=material.alphaTest;depthMaterial.map=material.map;
      depthMaterial.displacementMap=material.displacementMap;depthMaterial.displacementScale=material.displacementScale;depthMaterial.displacementBias=material.displacementBias;
      depthMaterial.clipShadows=material.clipShadows;depthMaterial.clippingPlanes=material.clippingPlanes;depthMaterial.clipIntersection=material.clipIntersection;
      const probe=object.isSkinnedMesh?new THREE.SkinnedMesh(geometry,depthMaterial):object.isInstancedMesh?new THREE.InstancedMesh(geometry,depthMaterial,1):new THREE.Mesh(geometry,depthMaterial);
      if(object.isSkinnedMesh)probe.bind(object.skeleton,object.bindMatrix);
      probe.userData.clippingCount=clippingCount;probe.userData.ownsMaterial=!object.customDepthMaterial;
      probes.push(probe);
    });
    return probes;
  }
  startLighting({waitForActivation=false}={}){
    if(this.startupLighting){this.startupLighting.restart(this.reducedMotion,{waitForActivation});return;}
    this.startupLighting=new CabinStartupLighting([this.ship.staticMesh,this.ship.animated,this.droidBay.root,this.droidService.root,this.harvestDelivery.root,this.milo,this.cat,this.mouse?.root],{reducedMotion:this.reducedMotion,waitForActivation});
  }
  targetAt(event){
    const rect=this.canvas.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);
    const target=this.targetFromRay(this.raycaster);
    return target?{type:target.type,id:target.id}:null;
  }
  targetFromRay(raycaster){
    // (to go through every triangle of somebody stops a phone for seconds: there it is by the boxes a headset goes by)
    if(this.phone){this.picker??=new XRCharacterPicker(this);this.picker.update();return this.picker.pick(raycaster);}
    // Station hit volumes extend in front of furniture, so visible characters win.
    const droid=this.droidBay?.droid?.root,characters=[this.milo,this.cat];if(droid)characters.push(droid);
    for(const hit of raycaster.intersectObjects(characters,true)){
      if(!hit.object.isMesh)continue;
      let node=hit.object,visible=true,id=null;
      while(node){if(!node.visible){visible=false;break;}if(node===this.milo)id='milo';if(node===this.cat)id='cat';if(node===droid)id='droid';node=node.parent;}
      if(visible&&id){if(id==='cat'&&hit.point.z<catCutZ())continue;return{type:'character',id,point:hit.point,distance:hit.distance};}
    }
    const hit=raycaster.intersectObjects(this.ship.targets)[0],id=hit?.object.userData.station;
    return id?{type:'station',id,point:hit.point,distance:hit.distance}:null;
  }
  hover(id){if(this.feedback)this.feedback.hovered=id;this.canvas.style.cursor=id?'pointer':'grab';}
  hoverTarget(target){this.hover(target?.type==='station'?target.id:null);if(target?.type==='character')this.canvas.style.cursor='zoom-in';}
  bindControls(){
    let drag=null,pinch=null;
    // Two fingers zoom. What a finger does is kept apart by its number: the first one down is the one that drags and taps.
    const touches=new Map(),fingers=()=>{const [a,b]=[...touches.values()];return{clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2,apart:Math.max(24,Math.hypot(a.x-b.x,a.y-b.y))};};
    const lift=e=>{
      if(!touches.delete(e.pointerId)||!pinch)return;
      pinch=null;this.endPinch();
      // The finger that stays may go on moving the picture, but not away from somebody who is being followed.
      const [[pointerId,{x,y}]]=touches;if(this.mode==='manual')drag={pointerId,x,y,cx:this.targetCenter.x,cy:this.targetCenter.y,target:null,moved:false};
    };
    // (true: it is the second one, and the two of them have the picture between them)
    const second=e=>{
      if(e.pointerType!=='touch')return false;
      if(e.isPrimary){touches.clear();pinch=drag=null;} // (whatever was held before, its end never came)
      if(touches.size<2)touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.size===2&&!pinch){drag=null;this.hover(null);this.canvas.setPointerCapture(e.pointerId);pinch=this.startPinch(fingers());}
      return touches.size===2;
    };
    this.bind('pointerdown',e=>{if(this.characterCamera?.pointerDown(e))return;if(second(e))return;if(e.button!==0||e.isPrimary===false||drag)return;this.zoomAnchor=null;drag={pointerId:e.pointerId,x:e.clientX,y:e.clientY,cx:this.targetCenter.x,cy:this.targetCenter.y,target:this.targetAt(e),moved:false};this.canvas.setPointerCapture(e.pointerId);});
    this.bind('pointermove',e=>{const finger=touches.get(e.pointerId);if(finger){finger.x=e.clientX;finger.y=e.clientY;}if(this.characterCamera?.pointerMove(e))return;if(pinch){if(finger)this.movePinch(pinch,fingers());return;}if(!drag){this.hoverTarget(this.targetAt(e));return;}if(e.pointerId!==drag.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true;if(drag.moved){this.hover(null);this.canvas.style.cursor='grabbing';if(this.mode!=='manual'){this.mode='manual';this.characterCamera?.select('manual');this.onModeChange?.(this.mode);}this.targetCenter.x=THREE.MathUtils.clamp(drag.cx-dx*this.viewHeight/this.height,-16.5,16.5);this.targetCenter.y=THREE.MathUtils.clamp(drag.cy+dy*this.viewHeight/this.height,HABITAT_VIEW.panMinY,HABITAT_VIEW.panMaxY);}});
    // The first dark-scene tap powers the lights, not a station order with a
    // pitched acknowledgement. Clear drag normally so subsequent taps work.
    this.bind('pointerup',e=>{lift(e);if(this.characterCamera?.pointerEnd(e))return;if(!drag||e.pointerId!==drag.pointerId)return;const {target,moved}=drag;drag=null;this.hover(null);if(moved||!target)return;if(target.type==='character')this.setMode(target.id);else if(!this.startupLighting?.waiting)this.onStation?.(target.id);});
    this.bind('pointercancel',e=>{lift(e);this.characterCamera?.pointerEnd(e);if(drag&&e.pointerId!==drag.pointerId)return;drag=null;this.hover(null);});
    this.bind('lostpointercapture',e=>{lift(e);this.characterCamera?.pointerEnd(e);if(drag&&e.pointerId!==drag.pointerId)return;drag=null;this.hover(null);});
    this.bind('pointerleave',()=>this.hover(null));
    this.bind('wheel',e=>{if(e.deltaY===0)return;e.preventDefault();this.changeZoom(e.deltaY<0?1.15:1/1.15,e);},{passive:false});
  }
  setMode(mode){this.hover(null);this.zoomAnchor=null;this.mode=mode;this.characterCamera?.select(mode);this.zoom=['milo','cat','droid'].includes(mode)?1.3:1;this.targetHeight=(mode==='all'?this.fitHeight:mode==='cat'?3.3:mode==='droid'?3.5:5.3)/this.zoom;if(mode==='all')this.targetCenter.set(0,HABITAT_VIEW.centerY,0);this.onModeChange?.(mode);}
  miloHeadScreenPosition(){
    if(!this.milo.visible)return null;
    // The head origin is at the neck; add the crown height in world units so
    // the scanned head's own import scale does not shrink the popup offset.
    const point=this.milo.userData.head.getWorldPosition(new THREE.Vector3());
    point.y+=.26;point.project(this.camera);
    return{x:(point.x+1)*this.width/2,y:(1-point.y)*this.height/2,z:point.z};
  }
  changeZoom(ratio,pointer=null){
    if(this.characterCamera?.active)return;
    if(this.characterCamera?.available&&this.characterCamera.angle!=='front')pointer=null;
    if(!Number.isFinite(ratio)||ratio<=0||ratio===1)return;
    const height=THREE.MathUtils.clamp((this.targetHeight??this.viewHeight)/ratio,1.9,this.fitHeight*1.25);
    if(height===this.targetHeight)return;
    this.hover(null);
    if(pointer){
      const rect=this.canvas.getBoundingClientRect();if(rect.width<=0||rect.height<=0)return;
      this.zoomAnchor=this.anchorAt(pointer,rect);
      // Pin the focus plane; other depths retain their natural perspective shift.
      this.targetCenter.copy(this.center);
      if(this.mode!=='manual'){this.mode='manual';this.characterCamera?.select('manual');this.onModeChange?.(this.mode);}
    }else this.zoomAnchor=null;
    this.setHeight(height);
  }
  setHeight(height){
    const base=this.mode==='all'||this.mode==='manual'?this.fitHeight:this.mode==='cat'?3.3:this.mode==='droid'?3.5:5.3;
    this.targetHeight=height;this.zoom=base/height;
  }
  // Where on the picture, and what is there in the plane looked at.
  anchorAt({clientX,clientY},rect=this.canvas.getBoundingClientRect()){
    const ndc=new THREE.Vector2((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2),plane=new THREE.Plane(new THREE.Vector3(0,0,1),-this.center.z);
    const ray=new THREE.Raycaster();ray.setFromCamera(ndc,this.camera);
    return {ndc,plane,point:ray.ray.intersectPlane(plane,new THREE.Vector3()),ray};
  }
  // Two fingers: what was between them stays between them, nearer or farther, wherever they go; at once, as it is held. Around
  // somebody who is being followed only the distance changes, and he is still followed.
  startPinch(at){
    const follows=['milo','cat','droid'].includes(this.mode);this.zoomAnchor=null;
    return {apart:at.apart,height:this.viewHeight,follows,anchor:follows?null:this.anchorAt(at)};
  }
  movePinch({apart,height,follows,anchor},at){
    if(this.characterCamera?.active)return;
    if(!follows){
      if(this.mode!=='manual'){this.mode='manual';this.characterCamera?.select('manual');this.onModeChange?.(this.mode);}
      this.zoomAnchor={...anchor,ndc:this.anchorAt(at).ndc};
    }
    this.viewHeight=THREE.MathUtils.clamp(height*apart/at.apart,1.9,this.fitHeight*1.25);this.setHeight(this.viewHeight);
  }
  endPinch(){
    this.zoomAnchor=null;if(this.mode!=='manual')return;
    // (held like this the ship may be pushed farther than a finger alone can: it comes back)
    this.targetCenter.x=THREE.MathUtils.clamp(this.center.x,-16.5,16.5);this.targetCenter.y=THREE.MathUtils.clamp(this.center.y,HABITAT_VIEW.panMinY,HABITAT_VIEW.panMaxY);
  }
  setFrustum(){
    // WebXR supplies a projection and pose for each eye; desktop following must
    // never overwrite the headset pose or the XR rig's locomotion/following.
    if(this.immersive?.active)return;
    if(this.characterCamera?.applyCamera())return;
    // The cutaway camera stays 40 m away. A 10 cm near plane quantizes
    // depth to about 1 mm there, making small fixture layers swap during pans.
    // 1 m keeps the entire cabin visible and gives ten times finer precision.
    // First-person and XR projections are handled above, with their own near.
    this.camera.near=1;this.camera.up.set(0,1,0);
    const distance=40;
    this.camera.aspect=this.width/this.height;
    this.camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(this.viewHeight/(2*distance)));
    this.camera.updateProjectionMatrix();
    const pose=()=>{
      const x=this.reducedMotion?0:THREE.MathUtils.clamp(this.center.x*.32,-4,4);
      const y=this.reducedMotion?1.6:THREE.MathUtils.clamp(1.6+(this.center.y-HABITAT_VIEW.centerY)*.22,.25,3);
      this.camera.position.set(this.center.x+x,this.center.y+y,this.center.z+Math.sqrt(distance*distance-x*x-y*y));
      this.camera.lookAt(this.center);this.camera.updateMatrixWorld(true);
    };
    pose();
    const anchor=this.zoomAnchor;
    if(!anchor?.point)return;
    // Correct the small orbit-induced drift without extra scene raycasts or render passes.
    const hit=new THREE.Vector3();
    for(let i=0;i<8;i++){
      anchor.ray.setFromCamera(anchor.ndc,this.camera);
      if(!anchor.ray.ray.intersectPlane(anchor.plane,hit))break;
      const dx=anchor.point.x-hit.x,dy=anchor.point.y-hit.y;
      if(Math.abs(dx)+Math.abs(dy)<1e-10)break;
      this.center.x+=dx;this.center.y+=dy;pose();
    }
    this.targetCenter.copy(this.center);
  }
  render(dt,time,actor,brain,catRoutine,care,paused=false,airlock=null,xrFrame=null,prepareOnly=false){
    // One simulation time for every window, mirror and XR eye. Pausing the
    // cabin freezes the sky too; rendering never accumulates a second clock.
    this.scene.userData.cabinSkySeconds=time;
    this.characterCamera?.restorePose();
    if(this.phone)this.milo.userData.neckUnseen=this.viewHeight>12&&!this.incident?.active&&!this.characterCamera?.active;
    this.emergencyLighting?.update(paused?0:dt,brain.environment,
      paused?null:this.audio?.loopTime('hatch-alarm'),this.incident?.fight?.sprayAlarm);
    this.ship.consoleScreens?.update({brain,care,airlock,droid:this.droidRoutine,clock:time});
    this.ship.aiSupervision?.update({actor,brain,catRoutine,care,airlock,droid:this.droidRoutine,clock:time});
    const action=brain.harvestDelivery&&!actor.busy?'plant':currentAction(brain),catMotion=catRoutine.motion;
    const actionTime=brain.reclineExit?.actionTime??brain.loungeStow?.actionTime??brain.loungeExit?.actionTime??(brain.loungeEntry?0:brain.state==='performing'?brain.curDurSec-brain.performT:time);
    animateGym(this.ship.gym,brain.gymVisit?.pedalTime??brain.gymPedalTime??0);
    animateBunk(this.ship.bunk,brain.bunkVisit?.pose);
    if(brain.plants)animatePlants(this.ship.plants,brain.plants,time);
    if(this.ship.consoleChair&&brain.consoleChair)this.ship.consoleChair.rotation.set(0,brain.consoleChair.yaw,0);
    const passed=Math.max(0,time-(this.miloTime??time-dt));this.miloTime=time;this.miloStance?.release();
    const walkway=actorWalkway(actor);
    this.milo.position.set(positionX(actor.x),positionY(actor.y),walkway.z);
    const stairTrip=actor.onStairs;
    if(stairTrip){
      const frame=stairTrip.trip.frame(stairTrip.t);
      this.milo.position.set(frame.x,frame.y,frame.z);walkway.yaw=frame.yaw;
    }
    const climb=actor.climbing?actor.queue[0]:null;
    this.cabinClimb=updateCabinClimb(this.cabinClimb,climb?{
      height:positionY(actor.y),startHeight:positionY(FLOORS[actor.floor].y),startYaw:this.milo.rotation.y,startDepth:walkway.z,
      // (off the ladder he still faces it: the turn is the first of the walk out)
      endHeight:positionY(climb.y),endYaw:Math.PI,endDepth:ladderApproachDepth(climb.floor),
    }:null);
    const bathroom=brain.bathroom?.pose;
    // Up to the shelf or the counter and back: a step or two of the planned walk.
    // (the work at the fitting has its own clock: it runs while he stands there)
    const step=brain.state==='performing'&&!actor.busy&&!brain.harvestDelivery?stationVisit(action,actionTime,brain.curDurSec):null;
    if(step)this.milo.position.z=(action==='plant'?.78:CABIN_AISLE.crewZ)-step.offset;
    if(action==='gym')this.milo.position.z=brain.gymVisit?.pose.depth??BIKE.depth;
    if(brain.gymVisit)brain.gymVisit.startYaw??=this.milo.rotation.y;
    if(brain.bunkVisit){brain.bunkVisit.startYaw??=this.milo.rotation.y;this.milo.userData.berth=this.ship.bunk.origin.value;}
    if(brain.consoleVisit){
      brain.consoleVisit.startYaw??=this.milo.rotation.y;
      const {x,z}=brain.consoleVisit.pose;this.milo.position.x=x;this.milo.position.z=z;
    }
    if(action==='lounge'&&!actor.busy){
      if(brain.loungeEntry)brain.loungeEntry.startYaw??=this.milo.rotation.y;
      const pose=loungeWorldPose(brain);
      this.milo.position.x=pose.x;this.milo.position.z=pose.z;
    }
    const miloPose={stationStep:step,gait:actor.planned?actor.walkPose:undefined,moving:actor.busy&&!actor.climbing,waiting:actor.waitingForVisitor||actor.waitingForHatch||actor.waitingForCat||actor.waitingForDroid||actor.waitingForStairs||Boolean(actor.turn),climbing:false,facing:actor.facing,walkYaw:walkway.yaw,walkDistance:positionX(actor.walkDistance)-positionX(0),action,time,shipHour:brain.hour,dt:paused?0:dt,actionTime:step?step.time:actionTime,actionDuration:step?step.duration:brain.curDurSec,callingTime:brain.state==='knocking'?brain.knockT:null,health:brain.health,bathroom,diningDocks:this.ship.diningDocks[action],conversation:brain.isSeatedInLounge()&&brain.leisure==='conversation'?brain.loungeCompanion:null,leisure:brain.loungeStow?.leisure??brain.loungeExit?.leisure??(brain.state==='performing'||brain.loungeEntry?brain.leisure:null),catReady:teaserSwing(catRoutine),loungeDocks:this.ship.loungeProps,loungeStow:brain.loungeStow,loungeExit:brain.loungeExit,gymVisit:brain.gymVisit,loungeEntry:brain.loungeEntry,reclineExit:brain.reclineExit,bunkVisit:brain.bunkVisit,consoleVisit:brain.consoleVisit,smokingVisit:brain.smokingVisit,hatchRepair:brain.hatchRepair,
      standing:!action&&!step&&!stairTrip&&!this.cabinClimb&&!bathroom&&!['loungeStow','loungeExit','loungeEntry','gymVisit','reclineExit','bunkVisit','smokingVisit','consoleVisit','hatchRepair'].some(visit=>brain[visit])};
    if(this.incident?.gathering&&this.incident.walking&&!actor.busy){
      miloPose.gait=this.incident.retreatGait;
      miloPose.walkYaw=Math.PI/2;
      miloPose.waiting=!miloPose.gait;
    }
    // On a stair trip the cabin walk carries Milo up to the stairs and away
    // from them; the stair walk places the body and legs at the flights.
    // (the deck he is on while his walk goes over into the stairs' own, or back: his feet are held to it below)
    let deck=null;
    if(stairTrip&&!brain.grooming){const {handover}=poseHumanTrip(this.milo,stairTrip.trip,stairTrip.t,time,{waiting:actor.stairWaiting,arrival:stairTrip.arrival,lane:ahead=>laneOnTrip(actor,stairTrip,ahead),cabinPose:(walkDistance,walkStride,gait,walkYaw)=>animateMilo(this.milo,{...miloPose,gait,walkYaw,waiting:miloPose.waiting||actor.stairWaiting,walkDistance,walkStride})});if(handover<1&&!actor.stairWaiting)deck=this.milo.parent.localToWorld(new THREE.Vector3(0,stairTrip.trip.frame(stairTrip.t).y,0)).y;}
    else if(!brain.grooming)animateMilo(this.milo,miloPose);
    // (the planned walk turns on the spot before it sets off: it needs to know where the figure faces)
    actor.viewYaw=this.milo.rotation.y;
    if(this.cabinClimb)applyCabinLadder(this.milo,this.cabinClimb);
    this.harvestDelivery.update(this.milo,brain);
    for(const [id,fixture]of Object.entries(this.ship.bathrooms)){
      const cleaning=this.droidRoutine?.door===id?{opening:this.droidRoutine.opening,inside:false}:null;
      animateBathroom(fixture,brain.bathroom?.id===id?bathroom:cleaning,paused?0:dt);
    }
    animateCatPorts(this.ship.catPorts,catMotion.portal);
    for(const [id,docks]of Object.entries(this.ship.diningDocks)){
      docks.mug.visible=id==='hydro'&&action!==id;
      docks.bowl.visible=id==='galley'&&action!==id;docks.spoon.visible=docks.bowl.visible;
      docks.meal.visible=care.has('food');
    }
    const treating=Boolean(brain.health.treatment);
    const medicalTime=brain.reclineExit?.id==='medical'?medicalExitTime(brain.reclineExit):actionTime;
    animateMedical(this.ship.medical,medicalTime,action==='medical',action==='medical'?(treating?medicalReadings(brain.needs,brain.health):brain.medicalSample):brain.lastMedicalReport,{duration:brain.curDurSec,treating,alert:brain.health.needsCare,patient:this.milo,scanTime:brain.reclineExit?.id==='medical'?brain.reclineExit.actionTime:medicalTime});
    if(airlock)animateAirlock(this.ship.innerDoor,this.ship.innerSignal,airlock.opening);
    animateHatchFault(this.ship.innerSignal,brain.environment,{opening:airlock?.opening??0});
    animateHatchFault(this.ship.outerSignal,brain.environment,{hatchId:'airlock'});
    this.evaLeak?.update(brain.environment);
    const turn=catMotion.turnPose,passage=catMotion.passagePose,catMoving=!turn&&!catMotion.waitingForCrew&&!catMotion.waitingForDroid&&(catMotion.chase?catMotion.chase.speed>.03:passage?['enter','exit'].includes(passage.phase):catMotion.busy);
    // (she turns before she hops: until the hop has started she still looks where she looked)
    const hop=catMotion.hop?.started&&!turn?{...catMotion.hop,yaw:Math.atan2((positionX(CAT_SOFA.seatX)-positionX(CAT_SOFA.floorX))*(catMotion.hop.up?1:-1),(LOUNGE_SEAT.centerDepth-CAT_SOFA.approachZ)*(catMotion.hop.up?1:-1))}:null;
    this.cat.position.set(positionX(catMotion.x),positionY(catMotion.y)+catMotion.elevation,catMotion.z+catMotion.seatOut);this.cat.visible=!catMotion.hidden;
    const wakeHop=catRoutine.bunkHop;
    const wake=catRoutine.bunkWake?.visit;
    const atBerth=wake&&catAtBerth(wake);
    if(atBerth){const bunk=getStation('bunk');this.cat.position.set(positionX(bunk.x+CAT_BERTH.x),positionY(FLOORS[bunk.floor].y)+atBerth.y,atBerth.z);}
    const catStairs=catMotion.onStairs,catWalk=positionX(catMotion.walkDistance)-positionX(0)+catMotion.portalWalkDistance+catMotion.depthWalkDistance+(this.catWalkOffset??0);
    // (down from the sofa she does not hop either: lucy-descent.js moves her ginger body)
    const down=this.catDress?.led&&!turn?catMotion.descent:null;
    // Every frame poses her bones anew; a paused one keeps them, posture and all.
    if(!paused||catStairs)this.catDress?.release();
    const catPose={time,dt:paused?0:dt,moving:catMoving&&!down,facing:catMotion.facing,yaw:catRoutine.poseYaw,headingControlled:catMotion.turns,mode:down?'idle':catRoutine.mode,curl:Boolean(wake),descent:atBerth?.descent??down,tailUp:catMotion.tailUp,walls:catMotion.seatWalls,fright:catRoutine.curtisEncounter?.fear??0,walkDistance:0,passage,hop:down?null:(this.catDress?null:wakeHop)??hop,turn,actionTime:catRoutine.modeTime,remaining:catRoutine.remaining,playRelease:catRoutine.playRelease};
    if(catStairs){
      // Lucy on the stair tower: the stair gait places her body and paws. Her
      // Walk clip continues the cabin phase on entry and hands it back on exit.
      if(this.catStairTrip!==catStairs){
        this.catStairTrip=catStairs;
        enterCatPath(this.cat,catStairs.trip,catStairs.t,this.catDress?.led?.(catWalk)??catWalk,this.catDress?.fading?.());
      }
      const cabin=this.cat.userData.cabin;cabin.poseRoot.position.set(0,0,0);cabin.poseRoot.quaternion.identity();
      const pose=poseCatPath(this.cat,catStairs.trip,catStairs.t,time,paused?0:dt,{moving:!catMotion.stairWaiting});
      this.catStairWalk={stair:pose.walkDistance,cabin:catWalk};
    }else{
      if(this.catStairTrip){this.catStairTrip=null;this.catWalkOffset=(this.catWalkOffset??0)+(this.catStairWalk?.stair??catWalk)-(this.catStairWalk?.cabin??catWalk);}
      catPose.walkDistance=positionX(catMotion.walkDistance)-positionX(0)+catMotion.portalWalkDistance+catMotion.depthWalkDistance+(this.catWalkOffset??0);
      const chase=catRoutine.curtisEncounter?.run??catRoutine.mouseChase?.pose;
      catPose.run=Boolean(chase&&chase.speed>.45&&catMotion.laneYaw===null);
      animateLucy(this.cat,this.catDress?.leading?.(catPose)??catPose);
    }
    const pursuit=catRoutine.mouseChase,run=catRoutine.curtisEncounter?.run??pursuit?.pose,mouse=pursuit?.mouse;
    if(!paused&&!catStairs&&catMotion.laneYaw===null&&run&&run.speed>.45)this.catRun?.update({distance:run.distance,speed:run.speed});
    this.catDress?.update({...catPose,onStairs:catStairs||null,encounter:catRoutine.curtisEncounter});
    if(this.mouse)this.mouse.root.visible=Boolean(mouse?.visible);
    if(this.mouse&&mouse?.visible){
      this.mouse.root.position.set(mouse.x,positionY(FLOORS[mouse.floor].y),mouse.z);this.mouse.root.rotation.y=mouse.yaw;
      this.mouse.update(mouse);
    }
    if(action==='bunk')this.milo.position.z=THREE.MathUtils.lerp(.78,BUNK_BED.depth,reclineProgress(actionTime,brain.curDurSec,BUNK_BED.transition));
    if(brain.reclineExit?.id==='bunk')this.milo.position.z=THREE.MathUtils.lerp(.78,BUNK_BED.depth,reclineExitProgress(brain.reclineExit));
    if(brain.bunkVisit)this.milo.position.z=brain.bunkVisit.pose.depth;
    if(!this.incident?.fight)updateTableLeisureProps(this.ship.loungeProps,this.milo.userData.leisure);
    const grooming=brain.grooming;
    if(grooming){
      this.prepareGroomingMotion();
      if(grooming.startYaw===null){grooming.startYaw=this.milo.rotation.y;this.groomingMotion.beginVisit();}
      const pose=grooming.pose;
      this.groomingMotion.update(grooming.time,{...pose,health:brain.health});this.hairGrowth.setGrowth(pose.hair,pose.beard);
    }else this.hairGrowth.setGrowth(brain.hairGrowth?.progress??0);
    for(const tool of Object.values(this.groomingTools))tool.visible=Boolean(grooming);
    // Where two motions do not hand over in the same pose, the jump is taken up over a moment.
    this.miloPoseBlend??=new MiloPoseBlend(this.milo);
    // (into the stairs from past their start, where the stair walk already carries him: it stands him a few centimetres on)
    if(actor.poseSeam){actor.poseSeam=false;this.miloPoseBlend.begin({walking:true});}
    // (his motions go on with the cabin's clock, which a quick screen draws more than once between two of its steps: by the screen's
    // own he stood still in one picture and went twice as far in the next, and every reach was a jump)
    const walks=Boolean(stairTrip||actor.gait);
    this.miloPoseBlend.apply(paused?0:passed,{detect:!this.cabinClimb&&!stairTrip});
    this.miloStance??=new StanceHold(this.milo);
    if(this.incident?.active)this.miloStance.reset();
    this.miloStance.apply(paused?0:dt,{floor:deck,walking:walks,passed});
    // The mirror is useful only through Milo's eyes; other cameras and XR
    // keep the inexpensive metal surface. Offscreen reflections are culled.
    const mirrorVisible=isMiloMirrorView(this.characterCamera,this.renderer.xr.isPresenting);
    if(mirrorVisible)this.prepareMirror();
    if(this.groomingMirror)this.groomingMirror.visible=mirrorVisible;
    this.restingMirror.visible=!mirrorVisible;
    animateDelivery(this.ship,care,this.reducedMotion);
    this.ship.foodGroup.visible=(this.droidRoutine?care.catBowl>0:care.has('catfood'))||catRoutine.mode==='eat';
    if(this.droidRoutine&&!this.droidRoutine.disabled&&!this.incident?.active)this.droidService.update(this.droidRoutine);
    if(this.curtis&&this.curtisRoutine)this.curtis.render(this.curtisRoutine,paused?0:dt,{actor,brain});
    for(const [id,{group,material}]of Object.entries(this.ship.indicators)){
      const shipment=id==='hatch'&&care.delivery&&!['queued','transmitting'].includes(care.phase);
      const signal=shipment?{color:care.phase==='unloading'?0x85e3af:0xf3bd62,intensity:this.reducedMotion?1:.75+.25*Math.sin(time*3)}:this.feedback?.signal(id,this.reducedMotion)||(id==='gym'&&action==='gym'?{color:0x85e3af,intensity:1}:null);group.visible=Boolean(signal);
      if(signal){material.color.setHex(signal.color);material.opacity=signal.intensity;}
    }
    if(this.mode==='milo')this.targetCenter.copy(this.milo.position).add(new THREE.Vector3(0,.9,0));
    if(this.mode==='cat')this.targetCenter.copy(this.cat.position).add(new THREE.Vector3(0,.37*this.cat.scale.y,0));
    if(this.mode==='droid')this.targetCenter.copy(this.droidService.actorRoot.position).add(new THREE.Vector3(0,.9,0));
    // Frame the arrivals and the rise before the first close-up.
    if(this.incident?.gathering&&!this.immersive?.active&&
        actor.floor===1&&catMotion.floor===1&&Math.abs(this.milo.position.x-4.1)<3&&Math.abs(this.cat.position.x-4.1)<3){
      if(this.mode!=='manual')this.setMode('manual');
      this.targetCenter.set(4.35,4.25,.8);
      this.targetHeight=Math.max(3.15,7*this.height/this.width);
      this.zoom=this.fitHeight/this.targetHeight;
    }
    const lerp=1-Math.exp(-dt*5);this.center.lerp(this.targetCenter,lerp);this.viewHeight=THREE.MathUtils.lerp(this.viewHeight,this.targetHeight,lerp);
    this.characterCamera?.update(dt,{actor,brain,catRoutine});this.setFrustum();
    // Late ladder/medical fitting must reach the bandage before GPU upload.
    updateMiloBandage(this.milo);
    this.immersive?.update(dt,xrFrame);
    const eye=this.renderer.xr.isPresenting?this.renderer.xr.getCamera().cameras[0]?.viewport:null;
    const width=eye?.z||this.width,height=eye?.w||this.height;
    this.characterToon.forEach(toon=>toon.update(width,height));
    // A headset draws her twice at a high rate, and a phone has less to spend: a thinner coat there.
    this.catDress?.setDetail(this.camera,height*(eye?1:this.renderer.getPixelRatio()),this.immersive?.active?8:this.phone&&this.viewHeight>9?3:this.touchScreen?12:undefined);
    this.cabinToon?.update(width,height,this.viewHeight,this.fitHeight);
    if(prepareOnly)return;
    if(this.incident?.active)this.incidentScene.render();
    this.closePictures?.update(eye?this.renderer.xr.getCamera().cameras[0]:this.camera,height*(eye?1:this.renderer.getPixelRatio()));
    this.renderScene(this.camera,this.immersive?.active?this.immersive.quality:null);
    if(this.incident?.active)this.incidentScene.drawn();
  }
  // Every draw of the cabin, including studies that render the scene
  // themselves, verifies the group shadow proxies and refreshes the instanced
  // fittings first; both are undone again once the frame is submitted.
  renderScene(camera=this.camera,quality=null){
    this.scene.updateMatrixWorld();this.shadowProxies?.update();this.shadowThinning?.update();
    quality?.beginFrame(this.mode);
    this.fixtureInstances?.beginFrame(camera);
    // (the washroom mirror looks the other way, and picks for itself)
    if(!quality)this.drawing?.beginFrame(camera,{whole:Boolean(this.groomingMirror?.visible),
      point:this.incident?.active||this.characterCamera?.active?0:this.viewHeight/(this.height*this.renderer.getPixelRatio())});
    // (everything stands where it is to be drawn: once is enough)
    const again=this.scene.matrixWorldAutoUpdate;if(this.drawing)this.scene.matrixWorldAutoUpdate=false;
    try{this.renderer.render(this.scene,camera);}
    finally{this.scene.matrixWorldAutoUpdate=again;this.drawing?.endFrame();this.fixtureInstances?.endFrame();quality?.endFrame();}
  }
  dispose(){this.disposed=true;this.closePictures?.dispose();this.incidentScene?.dispose();this.catRunPreparation?.return();this.catRunPreparation=null;this.fixtureInstances?.dispose();this.shadowProxies?.dispose();this.curtisRoutine?.dispose();this.curtis?.dispose();this.depthProbeMaterials?.forEach(material=>material.dispose());this.shadowThinning?.dispose();this.shadowProxy?.geometry.dispose();this.shadowProxy?.material.dispose();this.characterCamera?.dispose();this.catRun?.dispose();this.emergencyLighting?.dispose();this.startupLighting?.dispose();this.renderer.setAnimationLoop(null);this.groomingMotion?.dispose();this.groomingMirror?.dispose();this.immersive?.dispose();this.cabinToon?.dispose();this.cabinSignage?.dispose();this.characterToon.forEach(toon=>toon.dispose());this.catDress?.dispose();this.mouse?.dispose();this.milo.userData.bodySkin?.skeleton.dispose();disposeLucy(this.cat);this.observer.disconnect();this.listeners.forEach(([type,fn,options])=>this.canvas.removeEventListener(type,fn,options));const geometries=new Set(),mats=new Set(),textures=new Set();this.scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m));});for(const fit of [this.milo.userData.tabletHandFit,this.milo.userData.ladderHandFit])if(fit){geometries.add(fit.original);geometries.add(fit.geometry);for(const worn of fit.worn??[]){geometries.add(worn.original);geometries.add(worn.geometry);}}mats.forEach(m=>Object.values(m).forEach(v=>{if(v?.isTexture)textures.add(v);}));geometries.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());this.envTarget.dispose();this.renderer.dispose();}
}
