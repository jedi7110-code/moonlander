import {createIcons,Pause,Play,VolumeX,Volume2,Cat,Bot,Scan,UserRound,Minus,Plus,Maximize2,Minimize2,Radio,ArrowUpRight,X,Utensils,Droplet,Disc3,Send,RadioTower,Swords,MessageCircle,Undo2,ArrowDownUp,Flag,RotateCcw,RotateCw,ArrowLeft,HeartPulse,Cross,Bed,ShowerHead,Toilet,Bike,Rotate3d} from 'lucide';
import {CabinBrain,isChessRequest,isGameAcceptance} from './brain.js';
import {CabinLoungeGames} from './lounge-games.js';
import {loungeGamePromptAvailable,updateLoungeGamePrompt} from './lounge-prompt.js';
import {LEISURE_LABELS} from './leisure.js';
import {t,line,getLang,toggleLang} from '../../../js/obs/i18n.js?v=15';
import {CrewMotion,Supplies,CatRoutine,getStation,currentAction,advanceCabinTraffic} from './state.js';
import {CabinStairs,cabinBodies} from './stair-traffic.js';
import {worldActor} from './curtis-traffic.js';
import {ObservationView} from './view.js';
import {loadCabinLucyGroomCache} from './lucy-cabin.js';
import {ObservationXR} from './xr.js';
import {revealStartupScene} from './startup-lighting.js';
import {createLoadingGauge} from './loading-gauge.js';
import {closeLoadingScreen} from './loading-transition.js';
import {bindStartupLightingInput,activateStartupLighting} from './startup-input.js';
import {IdleCamera} from './idle-camera.js';
import {CabinAudio} from './audio.js';
import {LOUNGE_VOICE_IDS,DROID_POWER_SOUND_IDS,DROID_HUM_SOUND_IDS} from './sound-library.js';
import {CabinSoundEvents} from './sound-events.js';
import {bindCabinAudioGestures} from './audio-unlock.js';
import {StationFeedback,SIGNAL_COLORS} from './feedback.js';
import {AirlockPassage} from './airlock.js';
import {Sprout} from 'lucide';
import {healthDisplay} from './health-display.js';
import {DroidRoutine} from './droid-routine.js';
import {CurtisIncident} from './curtis-incident.js';
import {createCurtisCatPreview} from './curtis-cat-preview.js';
import {CurtisRoutine} from './curtis-routine.js';
import {runDeferredPreparation} from './deferred-preparation.js';
import {createPreparationScheduler} from './background-preparation.js';
import {Eye} from 'lucide';
import {updateCharacterCameraUI,updateFirstPersonOverlay} from './character-camera-ui.js';
import {updateFullscreenUI} from './fullscreen-ui.js';
import {environmentDisplay} from './environment.js';
import {HATCH_REPAIR_LABELS} from './hatch-repair.js';
import {FLOORS,DECK,CABIN_FLOOR_Y} from './layout.js';
import {exteriorCinema} from './exterior-session.js';

const $=id=>document.getElementById(id);
const CatFoodBowl=[
  ['path',{d:'m5 12-2 8h18l-2-8'}],
  ['ellipse',{cx:12,cy:12,rx:7,ry:2}],
  ['circle',{cx:8,cy:9,r:1}],['circle',{cx:12,cy:8,r:1}],['circle',{cx:16,cy:9,r:1}],
];
const icons={CatFoodBowl,Eye,Sprout,Pause,Play,VolumeX,Volume2,Cat,Bot,Scan,UserRound,Minus,Plus,Maximize2,Minimize2,Radio,ArrowUpRight,X,Utensils,Droplet,Disc3,Send,RadioTower,Swords,MessageCircle,Undo2,ArrowDownUp,Flag,RotateCcw,RotateCw,ArrowLeft,HeartPulse,Cross,Bed,ShowerHead,Toilet,Bike,Rotate3d};
const refreshIcons=()=>createIcons({icons});
const words=(ja,en)=>getLang()==='ja'?ja:en;
const stationName=id=>({smoking:words('シャワー左の灰皿','Shower-side ashtray'),grooming:words('洗面台・散髪','Washbasin / grooming'),plant:words('栽培棚','Plant rack'),gym:words('ジム','Gym'),medical:words('医療区画','Medical bay'),eva:words('宇宙服ラック','Suit rack'),airlock:words('船外ハッチ','EVA hatch'),innerHatch:words('船内ハッチ','Inner hatch')}[id]||t('st_'+id));
const needName=key=>key==='health'?words('健康','Health'):key==='exercise'?words('運動','Exercise'):t('need_'+key);
const needOrders={
  hunger:{station:'galley',icon:'utensils',label:['食事をする','Eat a meal'],detail:['調理室で食事をして回復します。','Restore this level with a meal in the galley.']},
  thirst:{station:'hydro',icon:'droplet',label:['水を飲む','Drink water'],detail:['給水設備で水を飲んで回復します。','Restore this level by drinking water at the dispenser.']},
  energy:{station:'bunk',icon:'bed',label:['寝台で眠る','Sleep in the bunk'],detail:['寝台で睡眠を取って回復します。','Restore energy by sleeping in the bunk.']},
  hygiene:{station:'shower',icon:'shower-head',label:['シャワーを浴びる','Take a shower'],detail:['シャワーを浴びて回復します。','Restore hygiene by taking a shower.']},
  fun:{station:'lounge',icon:'message-circle',label:['ラウンジで過ごす','Relax in the lounge'],detail:['ラウンジでくつろいで回復します。','Restore this level by relaxing in the lounge.']},
  bladder:{station:'toilet',icon:'toilet',label:['トイレへ行く','Use the toilet'],detail:['トイレを使用して回復します。','Restore this level by using the toilet.']},
  exercise:{station:'gym',icon:'bike',label:['ジムで運動する','Exercise in the gym'],detail:['ジムで身体を動かして回復します。','Restore this level by exercising in the gym.']},
};
const care=new Supplies(),stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true}),cat=new CatRoutine(care,{turns:true,mouseChase:true}),audio=new CabinAudio({enabled:true,defer:['coffeeMachine',...LOUNGE_VOICE_IDS,...DROID_POWER_SOUND_IDS,...DROID_HUM_SOUND_IDS,'incidentVoices']});
// Floor changes use the left stair tower; the ladder when it is jammed.
actor.stairs=stairs;cat.motion.stairs=stairs;
// the stairs keep trips and everybody who is not on a trip off each other
// (smoking, Milo stands at the ashtray ledge, away from the aisle)
const crewDepth=a=>brain.smokingVisit?.pose?.depth??worldActor(a).z;
stairs.bodies=cabinBodies({actor,catMotion:cat.motion,crewDepth});
const soundEvents=new CabinSoundEvents(audio);
// Lucy's grooming correction cache arrives after the cabin is on screen.
cat.groomAvailable=false;
const feedback=new StationFeedback(),airlock=new AirlockPassage();
let paused=false,elapsed=0,view=null,immersive=null,previous=performance.now(),accumulator=0,hudTime=0,pendingHQ=false;
let idleCamera=null,unbindIdleCamera=null,unbindStartupLighting=null;
// Occasionally let a mouse overtake Lucy after she leaves the bed.
let openingMousePending=new URLSearchParams(location.search).get('preview')==='mouse'||Math.random()<.25;
const timers=[];
let messageTimer=null;
function dismissMessage(){
  clearTimeout(messageTimer);messageTimer=null;$('dialogue').hidden=true;
}
function showMessage(text,speaker='MILO'){
  if(!text)return;
  clearTimeout(messageTimer);
  $('dialogue-text').textContent=text.replace(/^MILO:\s*/,'');$('dialogue-speaker').textContent=speaker;$('dialogue').hidden=false;
  messageTimer=setTimeout(dismissMessage,20000);
}
const scene={
  time:{delayedCall(ms,callback){timers.push({at:elapsed+ms/1000,callback});}},
  sound:{add(){return{play(){audio.tone(440,.09,.02);},once(_event,callback){callback();},destroy(){}};}},
  obsUI:{
    plantResult(count){showMessage(count?words(`野菜を収穫した。食料を${count}補充。`,`Greens harvested. Food +${count}.`):brain.plants.ready?words('食料庫はいっぱいだ。育った野菜は棚に残しておく。','Food storage is full. I will leave the mature greens growing.'):words('戻り水と養液の導電率を確認した。収穫までもう少しだ。','Condensate return and nutrient conductivity checked. The greens need more time.'));},
    flashMonitor(){$('call-alert').animate([{opacity:.6},{opacity:1}],{duration:350});},
    showWant(text){$('call-text').textContent=text.replace(t('want_hint'),'');$('call-alert').hidden=false;},
    hideWant(){$('call-alert').hidden=true;},
    openGame(kind){void immersive?.exit();pendingHQ=false;dismissMessage();setNeedDetails(null);view?.setMode('milo');games.show(kind);$('lounge-game-prompt').hidden=true;audio.pause(true);},
    inspectEVA(id){showMessage(id==='eva'?words('宇宙服は三着、ラックに固定されている。','Three suits, secured in the rack.'):id==='innerHatch'?words('船内側のハッチ、異常なし。','Inner hatch checked. No faults.'):words('船外ハッチは閉鎖、ロックを確認した。','EVA hatch sealed. Locks checked.'));},
    environmentEvent(event){
      if(event.type==='fault'){
        showMessage(words('宇宙服室で少量の空気漏れ。奥の船外ハッチのシールを修理する。','Small EVA bay air leak. Repair the seal at the outer hatch.'),'SYSTEM');audio.tone(210,.3,.035);
      }
      else if(event.type==='stage'&&event.stage==='repair')showMessage(words('奥の船外ハッチのシール機構を修理する。','Repairing the seal mechanism at the outer hatch.'));
      else if(event.type==='restored')showMessage(words('宇宙服室の気密と圧力を確認。隔離を解除する。','EVA bay sealed and pressure verified. Releasing isolation.'));
    },
    healthEvent(event){
      if(event.type==='onset'){
        showMessage(event.kind==='fever'?words('寒気がする。熱もあるようだ。','I have chills. I think I am running a fever.'):event.source==='fitting'?words('点検中、金具で右腕を切った。手当てが要りそうだ。','I cut my right arm on a fitting. It needs dressing.'):words('足元がふらついて、右腕を壁で擦った。','I lost my footing and scraped my right arm against the wall.'));
        audio.tone(240,.25,.035);
      }else if(event.type==='worsened'){
        showMessage(event.stage==='critical'?words('もう作業を続けられない。医療区画へ向かう。','I cannot keep working. I am heading to the medical bay.'):words('具合が悪くなってきた。早く手当てを受けたい。','I am getting worse. I need treatment soon.'));
        audio.tone(190,.4,.045);
      }else if(event.type==='restricted')showMessage(words('今は先に手当てを受ける。','I need treatment first.'));
      else if(event.type==='interrupted')showMessage(words('手当ては、まだ終わっていない。','The treatment is not finished yet.'));
    },
    medicalResult(report){
      const advice={water:['水分を取っておこう。','I should get some water.'],rest:['少し休んだほうがよさそうだ。','I could use some rest.'],routine:['いつもの範囲に収まっている。','Readings are within my usual range.']};
      showMessage((report.treated?words('手当てが終わった。','Treatment complete. '):words('健診が終わった。','Checkup complete. '))+words(...advice[report.advice]));
    }
  }
};
const brain=new CabinBrain(scene,actor,{care,name:'MILO'});
const games=new CabinLoungeGames({parent:$('observation'),refreshIcons,audio,
  onAudioChange(){const button=$('obs-sound');button.setAttribute('aria-pressed',String(audio.enabled));button.setAttribute('aria-label',audio.enabled?words('船内音をオフ','Turn cabin audio off'):words('船内音をオン','Turn cabin audio on'));button.innerHTML=`<i data-lucide="${audio.enabled?'volume-2':'volume-x'}"></i>`;refreshIcons();},
  onClose(){brain.finishGame();previous=performance.now();accumulator=0;audio.pause(paused||document.hidden);updateHUD();if(games.returnFocus===$('open-lounge-games'))$('ship-view').focus({preventScroll:true});},
  onResult(){brain.needs.fun=Math.min(100,brain.needs.fun+25);brain.rapport=Math.min(100,brain.rapport+5);}
});
const exterior=exteriorCinema;
exterior.words=words;exterior.onChange=()=>visibilityChanged();
care.onPhase=phase=>{
  if(phase==='queued'){pendingHQ=false;feedback.accept('console');}
  if(phase==='inbound'){showMessage(words('配送を受け付けた。補給ハッチへ搬入する。','Order received. Cargo is inbound to the supply hatch.'),'LOGISTICS');audio.tone(620,.15,.025);}
  if(phase==='unloading'){
    feedback.notify('hatch','unloading');showMessage(words('補給便が到着。ハッチを開放する。','Supply shipment docked. Opening the hatch.'),'LOGISTICS');
    // Cargo impacts follow the actual delivery phase in CabinSoundEvents.
  }
};
care.onDeliver=()=>{feedback.notify('hatch','delivered');showMessage(words('食料、水、猫餌を受領。備蓄を補充した。','Food, water and cat food received. Reserves replenished.'),'LOGISTICS');};

const needElements={};
let selectedNeed=null;
for(const key of Object.keys(brain.statusNeeds)){
  const item=document.createElement('button');item.type='button';item.className='need';item.dataset.need=key;
  item.id=key==='health'?'health-toggle':'need-'+key;
  item.setAttribute('aria-controls','need-details');item.setAttribute('aria-expanded','false');item.setAttribute('aria-haspopup','dialog');
  item.addEventListener('click',()=>setNeedDetails(selectedNeed===key?null:key));
  const row=document.createElement('span'),name=document.createElement('span'),value=document.createElement('b'),meter=document.createElement('progress');row.className='need-row';meter.max=100;
  row.append(name,value);item.append(row,meter);$('needs').append(item);needElements[key]={item,name,value,meter};
}
function updateHUD(reopenCameraControls=false){
  const environment=environmentDisplay(brain.environment,getLang());
  $('ship-environment').dataset.state=environment.state;$('ship-environment').title=environment.detail;
  if($('ship-environment-label').textContent!==environment.label)$('ship-environment-label').textContent=environment.label;
  const issue=$('ship-environment-issue');
  if(issue.textContent!==environment.issue)issue.textContent=environment.issue;
  issue.hidden=!environment.issue;
  $('ship-temperature').textContent=environment.temperature;$('ship-pressure').textContent=environment.pressure;
  const minutes=Math.floor(brain.hour*60);$('ship-clock').textContent=`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
  $('milo-mood').textContent=t('mood_'+brain.mood);
  $('milo-activity').textContent=games.open?games.title:paused?words('一時停止','Paused'):actor.waitingForDroid?words('ハシゴの空き待ち','Waiting beside the ladder'):actor.waitingForHatch?words('船内ハッチの開放待ち','Waiting for inner hatch'):brain.gamePending?words('ゲームをしにラウンジへ','Going to the lounge to play'):currentAction(brain)==='gym'?words('ジムで運動中','Exercising in the gym'):currentAction(brain)==='medical'?(brain.health.treatment?words('医療区画で治療中','Treatment in progress'):words('医療区画で健診中','Checkup in progress')):brain.state==='orderingSupply'?words('コンソールで配送を依頼中','Ordering supplies at console'):brain.actStation?stationName(brain.actStation)+(actor.busy?words('へ移動中',' / en route'):['eva','airlock','innerHatch'].includes(brain.actStation)?words('を点検中',' / inspecting'):words('で過ごしている',' / occupied')):brain.actKey==='going'?words('移動中','Walking'):t('state_'+brain.actKey);
  if(brain.openingWake)$('milo-activity').textContent=brain.bunkVisit?.phase==='sleeping'?words('ルーシーと眠っている','Sleeping with Lucy'):words('ルーシーと目を覚ます','Waking up with Lucy');
  if(!paused&&view?.incident?.walking)$('milo-activity').textContent=actor.busy?words('カーティスのそばへ','Approaching Curtis'):words('カーティスを見守る','Watching Curtis');
  if(!paused&&brain.grooming)$('milo-activity').textContent=words(brain.grooming.pose.label,'Cutting hair and shaving at the washbasin');
  if(!paused&&brain.smokingVisit)$('milo-activity').textContent=words(brain.smokingVisit.pose.gesture?.label??'灰皿の前へ移動する','Taking a smoke break');
  if(!paused&&brain.hatchRepair)$('milo-activity').textContent=words(...HATCH_REPAIR_LABELS[brain.hatchRepair.phase]);
  if(!paused&&brain.groomingQueued)$('milo-activity').textContent=words('ドロイドの洗濯完了を待ってから散髪へ','Waiting for the droid to finish laundry before grooming');
  for(const [key,nodes]of Object.entries(needElements)){
    const value=Math.round(brain.statusNeeds[key]);nodes.name.textContent=needName(key);nodes.value.textContent=value;nodes.meter.value=value;nodes.meter.setAttribute('aria-label',needName(key));
    if(needOrders[key])nodes.item.setAttribute('aria-label',`${needName(key)} ${value}/100: ${words('詳細を表示','Show details')}`);
    nodes.item.classList.toggle('low',key==='health'?brain.health.needsCare:value<30);nodes.item.classList.toggle('critical',key==='health'&&brain.health.critical);
  }
  if(!paused&&brain.isSeatedInLounge()&&LEISURE_LABELS[brain.leisure])$('milo-activity').textContent=words(...LEISURE_LABELS[brain.leisure]);
  if(!paused&&brain.loungeExit)$('milo-activity').textContent=words('ラウンジから立ち上がる','Getting up from the lounge');
  updateHealthHUD();updateNeedDetails();
  const catStates={curtisApproach:['カーティスのそばへ','Approaching Curtis'],curtisNotice:['カーティスの様子をうかがう','Watching Curtis'],curtisFear:['異変に気づいて怯える','Startled by Curtis'],curtisFlee:['カーティスから逃げる','Fleeing from Curtis'],curtisWatch:['離れて警戒している','Keeping a wary distance'],play:['マイロと遊んでいる','Playing with Milo'],joinPlay:['マイロのそばへ','Joining Milo'],sleep:['眠っている','Sleeping'],groom:['毛づくろい','Grooming'],look:['周りを見ている','Looking around'],stretch:['伸びをしている','Stretching'],prone:['伏せて休んでいる','Resting on belly'],follow:['マイロについて歩く','Following Milo'],eat:['食事中','Eating'],fetch:['餌のところへ','Going to the bowl'],walk:['船内を散歩中','Exploring']};
  const passage=cat.motion.portal;
  $('cat-activity').textContent=cat.motion.turnPose?words('向きを変えている','Turning around'):passage?words(...(passage.phase==='transit'?['壁裏を移動中','In wall passage']:['turnIn','open','enter','close'].includes(passage.phase)?['猫穴に入る','Entering passage']:['猫穴から出る','Leaving passage'])):words(...(catStates[cat.mode]??['立っている','Standing']));
  if(cat.bunkWake)$('cat-activity').textContent=cat.bunkWake.visit.phase==='sleeping'?words('マイロと眠っている','Sleeping with Milo'):words('マイロと目を覚ます','Waking up with Milo');
  const pursuit=cat.mouseChase?.pose;
  if(pursuit)$('cat-activity').textContent=pursuit.phase==='chase'?words('ネズミを追いかける','Chasing a mouse'):pursuit.phase==='braking'?words('逃げたネズミを見送る','Watching the mouse escape'):pursuit.phase==='turn'?words('ネズミへ向きを変える','Turning toward the mouse'):words('ネズミの様子をうかがう','Watching a mouse');
  for(const [key,stock]of Object.entries(care.supplies)){
    $('stock-'+key).textContent=`${stock}/${care.capacity[key]}`;
    const button=document.querySelector(`[data-use="${key}"]`),labels={food:['食事','Eat'],water:['水を飲む','Drink'],catfood:['ルーシーに餌を出す','Feed Lucy']};
    button.setAttribute('aria-label',`${words(...labels[key])}: ${stock}/${care.capacity[key]}`);button.dataset.tip=words(...labels[key]);button.classList.toggle('empty',stock===0);
  }
  const idleSupply=care.depleted?['欠品あり','Out of stock']:care.needsDelivery?['補給可能','Restock available']:care.lastDelivery?['補充完了','Restocked']:['在庫あり','Stocked'];
  const deliveryLabels={idle:idleSupply,queued:['コンソールへ移動','Going to console'],transmitting:['配送依頼を送信中','Transmitting order'],inbound:[`配送中 ${Math.max(0,Math.ceil(12-(care.delivery?.age||0)))}秒`,`Inbound ${Math.max(0,Math.ceil(12-(care.delivery?.age||0)))}s`],unloading:['ハッチで荷受け中','Unloading at hatch']};
  $('delivery-status').textContent=words(...deliveryLabels[care.phase]);$('delivery-status').dataset.phase=care.phase;
  $('request-supply').disabled=Boolean(care.delivery)||!care.needsDelivery;
  $('request-supply').setAttribute('aria-label',words('コンソールから物資配送を依頼','Order supplies at console'));
  document.querySelectorAll('[id^="view-"]').forEach(button=>{if(!['view-all','view-milo','view-cat','view-droid'].includes(button.id))return;const selected=button.id==='view-'+view?.mode;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});
  $('camera-label').textContent=view?.mode==='droid'?`3817 / ${view.droidRoutine.label}`:{all:'CAM 01 / WIDE',milo:'CAM 02 / MILO',cat:'CAM 03 / LUCY',manual:'CAM / MANUAL'}[view?.mode]||'CAM 01 / WIDE';
  updateCharacterCameraUI(document,view,words,{reopen:reopenCameraControls});
  const signal=feedback.summary,status=$('station-status');status.hidden=!signal;
  if(signal){
    const phases={hover:['',''],inspect:['在庫確認','Inventory'],moving:['移動中','En route'],waiting:['指示待機','Queued'],active:['使用中','In use'],done:['完了','Completed'],blocked:['補給待ち','Supply required'],stocked:['在庫あり','Already stocked'],unloading:['荷受け中','Unloading'],delivered:['補給済み','Delivered'],acknowledged:['応答済み','Acknowledged']};
    status.dataset.station=signal.id;status.dataset.phase=signal.phase;status.style.setProperty('--signal-color','#'+SIGNAL_COLORS[signal.phase].toString(16));
    const name=stationName(signal.id),phase=words(...phases[signal.phase]);
    if($('station-name').textContent!==name)$('station-name').textContent=name;
    if($('station-phase').textContent!==phase)$('station-phase').textContent=phase;
  }
}
function updateHealthHUD(){
  const medical=brain.actStation==='medical',display=healthDisplay(brain.health,{lang:getLang(),medical,exam:currentAction(brain)==='medical'}),nodes=needElements.health;
  nodes.name.textContent=display.label;nodes.item.dataset.stage=display.stage;
  nodes.item.setAttribute('aria-label',`${display.title}, ${Math.round(brain.health.value)}/100`);
}
function updateNeedDetails(){
  if(!selectedNeed)return;
  const panel=$('need-details');
  if(selectedNeed==='health'){
    const medical=brain.actStation==='medical',display=healthDisplay(brain.health,{lang:getLang(),medical,exam:currentAction(brain)==='medical'});
    panel.dataset.stage=display.stage;
    if($('need-title').textContent!==display.title)$('need-title').textContent=display.title;
    $('need-detail').textContent=display.detail;
    $('need-action').disabled=medical;$('need-action-label').textContent=display.treatmentLabel;
  }else{
    const order=needOrders[selectedNeed],value=Math.round(brain.statusNeeds[selectedNeed]),station=getStation(order.station);
    const active=brain.actStation===order.station,using=currentAction(brain)===order.station;
    const outOfStock=Boolean(station.supply&&!care.has(station.supply));
    panel.dataset.stage=value<30?'warning':'healthy';
    $('need-title').textContent=needName(selectedNeed);
    $('need-detail').textContent=`${words('現在の値','Current level')}: ${value} / 100。 ${outOfStock?words('在庫がありません。コンソールから配送を依頼してください。','Out of stock. Order supplies at the console.'):words(...order.detail)}`;
    $('need-action').disabled=active||outOfStock;
    $('need-action-label').textContent=active?(using?words('使用中','In use'):words('移動中','En route')):words(...order.label);
  }
  positionNeedDetails();
}
function positionNeedDetails(){
  if(!selectedNeed)return;
  const panel=$('need-details'),parent=panel.parentElement.getBoundingClientRect(),anchor=needElements[selectedNeed].item.getBoundingClientRect();
  panel.style.left=`${Math.max(12,Math.min(anchor.right-parent.left-panel.offsetWidth,parent.width-panel.offsetWidth-12))}px`;
  panel.style.maxHeight=`${Math.max(80,innerHeight-parent.bottom-18)}px`;
}
function setNeedDetails(key,restoreFocus=false){
  const previous=selectedNeed;selectedNeed=key;$('need-details').hidden=!key;
  for(const [id,nodes]of Object.entries(needElements))nodes.item.setAttribute('aria-expanded',String(id===key));
  if(key){
    $('need-detail-icon').innerHTML=`<i data-lucide="${key==='health'?'heart-pulse':needOrders[key].icon}" aria-hidden="true"></i>`;
    $('need-action-icon').innerHTML=`<i data-lucide="${key==='health'?'cross':'arrow-up-right'}" aria-hidden="true"></i>`;
    refreshIcons();updateNeedDetails();$('dismiss-need').focus({preventScroll:true});
  }else if(restoreFocus&&previous)needElements[previous].item.focus({preventScroll:true});
}
function localize(){
  document.documentElement.lang=getLang();document.querySelectorAll('[data-ja]').forEach(el=>el.textContent=el.dataset[getLang()]);
  $('obs-lang').textContent=words('EN','JA');$('obs-lang').setAttribute('aria-label',words('Switch to English','日本語に切り替え'));
  const exteriorLabel=words('船体外観','Ship exterior');$('obs-exterior').setAttribute('aria-label',exteriorLabel);$('obs-exterior').title=exteriorLabel;
  $('obs-input').placeholder=words('マイロに話しかける','Talk to Milo');$('obs-input').setAttribute('aria-label',$('obs-input').placeholder);
  for(const [id,ja,en]of [['view-all','全景','Wide view'],['view-milo','マイロ','Follow Milo'],['view-cat','ルーシー','Follow Lucy'],['view-droid','ドロイド','Follow Droid'],['zoom-in','拡大','Zoom in'],['zoom-out','縮小','Zoom out'],['hq-message','司令部通信','Headquarters'],['obs-sound','船内音','Cabin audio'],['request-supply','コンソールから配送依頼','Order supplies at console']]){$(id).dataset.tip=words(ja,en);$(id).setAttribute('aria-label',words(ja,en));}
  updateFullscreenUI(document,words,refreshIcons);
  $('obs-sound').setAttribute('aria-label',audio.enabled?words('船内音をオフ','Turn cabin audio off'):words('船内音をオン','Turn cabin audio on'));
  const pauseLabel=paused?words('再開','Resume'):words('一時停止','Pause');$('obs-pause').setAttribute('aria-label',pauseLabel);$('obs-pause').dataset.tip=pauseLabel;
  $('play-chess').setAttribute('aria-label',words('ラウンジゲーム','Lounge games'));$('play-chess').dataset.tip=words('チェス・ポーカー・リバーシ・小説を読む','Chess · Poker · Reversi · Read a novel');
  $('dismiss-need').setAttribute('aria-label',words('閉じる','Close'));
  if(games.open)games.render();
  immersive?.localize();
  if(brain.isCalling())scene.obsUI.showWant(brain._wantText());updateHUD();
}
function setPause(next){paused=next;$('obs-pause').innerHTML=`<i data-lucide="${paused?'play':'pause'}"></i>`;$('obs-pause').setAttribute('aria-pressed',String(paused));visibilityChanged();refreshIcons();localize();}
function confirmOrder(id){feedback.accept(id);feedback.update(0,brain,actor,paused);audio.tone(620,.1,.025);updateHUD();}
function acknowledge(){const reply=brain.acknowledge();if(brain.gamePending&&paused)setPause(false);showMessage(reply);if(brain.actStation)confirmOrder(brain.actStation);else feedback.notify('console','acknowledged');updateHUD();}
function requestGame(){
  pendingHQ=false;if(paused)setPause(false);
  if(brain.requestGame()){showMessage(words('何で遊ぼうか。ラウンジへ行くよ。','What shall we play? I will head to the lounge.'));confirmOrder('lounge');}
  else if(brain.actStation==='medical')confirmOrder('medical');
}
function loungeClick(){
  pendingHQ=false;
  const result=brain.clickLounge();
  if(result==='chess'){if(paused)setPause(false);showMessage(words('一局やろう。','Let’s play a round.'));}
  if(result==='relax'||result==='chess')confirmOrder('lounge');
  else if(result==='blocked'&&brain.actStation)confirmOrder(brain.actStation);
}
function requestSupply(){
  if(brain.requestSupplies()){showMessage(words('コンソールから配送を頼んでくる。','I will order supplies at the console.'));confirmOrder('console');}
  else if(brain.health.critical){showMessage(words('配送の前に、手当てを受ける。','I need treatment before arranging supplies.'));confirmOrder('medical');}
  else showMessage(care.delivery?words('配送は手配中だ。','The delivery is already being arranged.'):words('備蓄はまだ十分にある。','The reserves are full.'));
  updateHUD();
}
function useStation(id){
  const station=getStation(id);
  if(!station)return;
  if(id==='grooming'){
    pendingHQ=false;
    if(brain.actStation==='grooming')return;
    if(brain.requestGrooming()){
      showMessage(words('2階の洗面台で髪と髭を整えてくる。','I will cut my hair and shave at the washbasin on the second deck.'));
      if(brain.actStation==='grooming')confirmOrder(id);else feedback.notify(id,'waiting');
      view.setMode('milo');
    }else if(brain.actStation)confirmOrder(brain.actStation);
    updateHUD();return;
  }
  if(!brain.health.critical&&station.supply&&!care.has(station.supply)){feedback.notify(id,'blocked');audio.tone(190,.18,.025);showMessage(words('在庫がない。コンソールから配送を頼もう。','No stock left. We need to order a shipment at the console.'));updateHUD();return;}
  pendingHQ=false;brain._go(station);confirmOrder(brain.actStation);
}
function useSupply(type){
  if(type==='catfood'){
    if(care.catBowl>0||care.has(type)){cat.fetch();showMessage(words('ルーシーの餌皿へ出しておいた。',"Food is ready in Lucy's bowl."));}
    else showMessage(words('猫餌が切れている。配送を頼もう。','We are out of cat food. Time to order supplies.'));
    updateHUD();return;
  }
  useStation(type==='food'?'galley':'hydro');
}
function headquarters(){
  if(brain.isCalling()){acknowledge();return;}
  if(brain.requestCommand()){pendingHQ=true;showMessage(words('タライロン生活区画、定時通信。','Tarairon habitat, scheduled transmission.'),'HQ');}
  if(brain.actStation)confirmOrder(brain.actStation);
}
$('obs-pause').addEventListener('click',()=>setPause(!paused));
$('obs-lang').addEventListener('click',()=>{toggleLang();localize();});
$('obs-sound').addEventListener('click',async()=>{
  const button=$('obs-sound');button.disabled=true;
  try{const enabled=await audio.toggle();visibilityChanged();button.setAttribute('aria-pressed',String(enabled));button.innerHTML=`<i data-lucide="${enabled?'volume-2':'volume-x'}"></i>`;refreshIcons();localize();if(enabled)audio.load().then(()=>{if(audio.failures.length&&audio.enabled)showMessage(words('一部の船内SEを読み込めませんでした。再読み込みで再試行できます。','Some cabin sounds failed to load. Reload to retry.'),'SYSTEM');});}
  catch{showMessage(words('このブラウザでは船内音を再生できません。','Audio is unavailable in this browser.'),'SYSTEM');}
  finally{button.disabled=false;}
});
const unbindAudioGestures=bindCabinAudioGestures(audio,{
  // Tapping an initially-on mute button must not briefly start the sound first.
  ignore:event=>exterior.open||Boolean(event.target?.closest?.('#obs-sound')),
  onError:()=>showMessage(words('音声を開始できませんでした。もう一度タップしてください。','Tap again to start cabin audio.'),'SYSTEM'),
});
$('obs-chat').addEventListener('submit',event=>{
  event.preventDefault();const text=$('obs-input').value.trim();if(!text)return;const version=actor.commandVersion;
  let reply;
  if(brain.isCalling()&&brain.want?.kind==='play'){
    if(/^(?:no|nope|あとで|また今度|今は無理|やめとく|いや)[!！。\s]*$/i.test(text))reply=brain.declineGame();
    else if(isGameAcceptance(text))reply=brain.acknowledge();
    else if(isChessRequest(text))reply=brain.handleChat(text);
  }else if(brain.isCalling())brain.acknowledge();
  showMessage(reply||brain.handleChat(text));if(brain.gamePending&&paused)setPause(false);
  if(actor.commandVersion!==version)confirmOrder(brain.actStation);$('obs-input').value='';audio.tone(330,.08,.02);updateHUD();
});
$('play-chess').addEventListener('click',requestGame);
$('open-lounge-games').addEventListener('click',()=>{
  if(!loungeGamePromptAvailable(brain,games.open))return;
  pendingHQ=false;if(paused)setPause(false);
  brain.requestGame();updateHUD();
});
$('dismiss-need').addEventListener('click',()=>setNeedDetails(null,true));
$('need-action').addEventListener('click',()=>{
  if(!selectedNeed)return;
  useStation(selectedNeed==='health'?'medical':needOrders[selectedNeed].station);setNeedDetails(null,true);
});
for(const eventName of ['pointerdown','focusin'])document.addEventListener(eventName,event=>{
  if(selectedNeed&&!$('need-details').contains(event.target)&&!$('needs').contains(event.target))setNeedDetails(null);
});
window.addEventListener('resize',positionNeedDetails);
$('dismiss-dialogue').addEventListener('click',dismissMessage);
$('acknowledge').addEventListener('click',acknowledge);
$('hq-message').addEventListener('click',headquarters);
document.querySelectorAll('[data-use]').forEach(button=>button.addEventListener('click',()=>useSupply(button.dataset.use)));
$('request-supply').addEventListener('click',requestSupply);
for(const mode of ['all','milo','cat','droid'])$('view-'+mode).addEventListener('click',()=>{
  if(view?.mode===mode&&view.characterCamera?.available&&$('character-view-controls').hidden)updateHUD(true);
  else view?.setMode(mode);
});
$('follow-angle').addEventListener('click',()=>view?.characterCamera?.cycleAngle());
$('first-person').addEventListener('click',()=>view?.characterCamera?.toggleFirstPerson());
$('zoom-in').addEventListener('click',()=>view?.changeZoom(1.3));$('zoom-out').addEventListener('click',()=>view?.changeZoom(1/1.3));
$('obs-exterior').addEventListener('click',async()=>{
  if(games.open||exterior.open)return;await immersive?.exit();dismissMessage();setNeedDetails(null);exterior.show();
});
document.addEventListener('fullscreenchange',()=>updateFullscreenUI(document,words,refreshIcons));
$('obs-fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('observation').requestFullscreen();}catch{showMessage(words('全画面に切り替えられませんでした。','Fullscreen is unavailable.'),'SYSTEM');}});
document.addEventListener('keydown',event=>{
  if(exterior.open||view?.incident?.active)return;
  if(event.key==='Escape'&&selectedNeed){event.preventDefault();setNeedDetails(null,true);return;}
  if(games.open)return;
  if(event.key==='Escape'){dismissMessage();view?.setMode('all');return;}
  if(event.target.closest('input,textarea,button')||event.metaKey||event.ctrlKey||event.altKey)return;
  if(event.key.toLowerCase()==='r'&&view?.characterCamera?.active){view.characterCamera.look.reset();return;}
  const supply={f:'food',w:'water',c:'catfood'}[event.key.toLowerCase()];
  if(supply){event.preventDefault();if(!view?.incident?.gathering)useSupply(supply);}else if(event.code==='Space'){event.preventDefault();setPause(!paused);}
});
function visibilityChanged(){view?.incidentScene?.resetInput();previous=performance.now();accumulator=0;audio.pause((immersive?.active?!immersive.visible:document.hidden)||paused||games.open||exterior.open,{immediate:exterior.open});}
document.addEventListener('visibilitychange',visibilityChanged);
window.addEventListener('pageshow',visibilityChanged);
refreshIcons();localize();

async function start(){
  try{
    const nextStartupFrame=createPreparationScheduler({budgetMs:48,frameCount:1});
    // Decode beside the 3D startup so the first lighting/bed stroke is ready.
    // The mixer remains silent until a real input gesture unlocks it.
    if(audio.enabled){try{audio.prepare();void audio.load();}catch(error){console.warn('Cabin audio preparation failed.',error);}}
    const gauge=createLoadingGauge($('loading')),progress=value=>{gauge.set(value);exterior.hostProgress(value);};
    progress(.1);
    view=await ObservationView.create($('ship-view'),{characterViews:true,deferGroomCache:true,deferOptional:true,nextFrame:nextStartupFrame,onProgress:value=>progress(.1+value*.62)});
    document.documentElement.dataset.cabinViewReadyMs=performance.now().toFixed(1);
    if(new URLSearchParams(location.search).has('debug')){globalThis.cabinView=view;globalThis.cabinSim={actor,brain,cat,care,airlock,stairs,get droid(){return view.droidRoutine;}};}
    view.audio=audio;
    const droid=new DroidRoutine({care,brain,actor,cat});droid.stairs=stairs;view.droidRoutine=droid;brain.droidRoutine=droid;
    const curtis=new CurtisRoutine({planned:true,prepare:()=>Promise.all([view.prepareCurtis(),audio.loadDeferred('coffeeMachine')])});curtis.stairs=stairs;stairs.bodies=cabinBodies({actor,droid,catMotion:cat.motion,curtis,crewDepth});
    view.curtisRoutine=curtis;droid.visitor=curtis;cat.motion.visitor=curtis;
    view.feedback=feedback;
    idleCamera=new IdleCamera(view);unbindIdleCamera=idleCamera.bindActivity(document);
    view.onModeChange=mode=>{idleCamera.modeChanged();immersive?.focus(mode);updateHUD(true);};
    view.onCameraChange=()=>{idleCamera.modeChanged();view.hover(null);updateHUD(true);};
    view.onFirstPersonFrame=(rest,active)=>updateFirstPersonOverlay(document,rest,active);
    view.onStation=id=>{
      if(incident?.gathering||incident?.active)return;
      if(id==='lounge'){loungeClick();return;}
      if(id==='console'){requestSupply();return;}
      if(id==='hatch'){feedback.notify(id,'inspect');showMessage(care.delivery?words('補給便の受け入れを準備中。','Preparing to receive the shipment.'):words('受け入れ待機中。配送の依頼はコンソールで。','Hatch on standby. Place supply orders at the console.'),'LOGISTICS');updateHUD();return;}
      useStation(id);
    };
    immersive=new ObservationXR(view,{
      button:$('obs-vr'),words,getLang,notify:text=>showMessage(text,'SYSTEM'),onChange:visibilityChanged,
      status:()=>({
        status:`${$('ship-clock').textContent} / ${$('milo-activity').textContent} / ${words('健康','Health')} ${Math.round(brain.health.value)}`,
        message:!$('call-alert').hidden?$('call-text').textContent:!$('dialogue').hidden?$('dialogue-text').textContent:'',
      }),
      action:id=>{if(['food','water','catfood'].includes(id))useSupply(id);else if(id==='supply')requestSupply();else if(id==='pause')setPause(!paused);else if(id==='reply')headquarters();},
    });
    view.immersive=immersive;
    brain.catRoutine=cat;
    const curtisCatPreview=createCurtisCatPreview({view,curtis,cat,actor,brain});
    if(curtisCatPreview)openingMousePending=false;
    const preview=new URLSearchParams(location.search).get('preview'),catOnly=preview==='curtis-cat';
    const study=preview==='curtis-infection';
    const incident=catOnly?null:new CurtisIncident({actor,brain,curtis,cat,droid:study?null:droid,prepare:async()=>{
      const {createIncidentScene}=await import('./incident-scene.js');
      view.incidentScene=await createIncidentScene({view,incident,audio,words,study,setPause,isPaused:()=>paused});
    }});
    view.incident=incident;
    // Lock orders only after Lucy has arrived and Milo was already in range.
    const orders=document.querySelectorAll('.control-desk,#need-action,#acknowledge,#hq-message,#open-lounge-games');
    let ordersLocked=false;
    const loungeConversationPreview=new URLSearchParams(location.search).get('preview')==='lounge-conversation';
    let conversationPreviewStarted=false;
    const startConversationPreview=()=>{
      if(!loungeConversationPreview||conversationPreviewStarted||!curtis.ready||!view.startupLighting.done)return;
      conversationPreviewStarted=true;
      curtis.active=true;curtis.position={x:6.05,y:3.392,z:.06};curtis.hold('relax',60);
      brain.openingWake=null;brain.bunkVisit=null;cat.finishBunkWake();
      actor.floor=1;actor.x=700+3.4/.022;actor.y=FLOORS[1].y;actor.queue=[];actor.onArrive=null;
      for(const key of Object.keys(brain.needs))brain.needs[key]=90;
      brain.health.nextIncident=Infinity;brain.environment.nextFault=Infinity;brain.state='idle';
      brain._go(getStation('lounge'));
    };
    const loungeSmokingPreview=new URLSearchParams(location.search).get('preview')==='lounge-smoking';
    if(loungeSmokingPreview){
      const station=getStation('lounge');actor.floor=station.floor;actor.x=station.x;actor.y=FLOORS[station.floor].y;
      for(const key of Object.keys(brain.needs))brain.needs[key]=90;
      brain.nextLeisure='smoking';brain._startPerform(station,true);
    }else brain.beginWakeUp({waitForActivation:true});
    if(new URLSearchParams(location.search).get('preview')==='airlock')brain.environment.nextFault=12;
    view.setMode('all');
    // Start centered on the inhabited middle deck, before the first draw.
    view.center.set(0,(CABIN_FLOOR_Y[DECK.HABITATION]+CABIN_FLOOR_Y[DECK.OPERATIONS])/2,0);
    view.targetCenter.copy(view.center);view.viewHeight=view.targetHeight;
    if(new URLSearchParams(location.search).get('preview')==='supervisor'){
      view.setMode('manual');view.center.set(-4.57,8.22,-1.30);view.targetCenter.copy(view.center);
      view.viewHeight=view.targetHeight=3.1;view.zoom=view.fitHeight/3.1;
    }
    if(loungeSmokingPreview){
      view.setMode('manual');view.center.set(8.30,4.45,.75);view.targetCenter.copy(view.center);
      view.viewHeight=view.targetHeight=2.8;view.zoom=view.fitHeight/2.8;
    }
    if(loungeConversationPreview){
      view.setMode('manual');view.center.set(6.7,4.35,.45);view.targetCenter.copy(view.center);
      view.viewHeight=view.targetHeight=2.6;view.zoom=view.fitHeight/2.6;
    }
    if(new URLSearchParams(location.search).get('preview')==='airlock'){
      view.setMode('manual');view.center.set(9.45,8.22,.25);view.targetCenter.copy(view.center);
      view.viewHeight=view.targetHeight=4.5;view.zoom=view.fitHeight/4.5;
    }
    view.startLighting({waitForActivation:true});
    view.render(0,elapsed,actor,brain,cat,care,true,airlock,null,true);
    // Compile every cabin program behind the connection screen. With
    // KHR_parallel_shader_compile the driver links them on worker threads and
    // the page stays responsive, instead of the first draw stalling on each one.
    await view.compilePrograms({visibleOnly:true,nextFrame:nextStartupFrame,onProgress:fraction=>progress(.72+.2*fraction)});
    document.documentElement.dataset.cabinProgramsReadyMs=performance.now().toFixed(1);
    progress(.92);
    view.render(0,elapsed,actor,brain,cat,care,true,airlock,null,true);
    progress(.96);
    await revealStartupScene({
      draw:()=>view.render(0,elapsed,actor,brain,cat,care,true,airlock),
      reveal:async()=>{progress(1);await gauge.finish();await closeLoadingScreen($('loading'));},
    });
    document.documentElement.dataset.cabinFirstDrawReadyMs=performance.now().toFixed(1);
    exterior.hostProgress(.98);
    $('lighting-hint').hidden=false;
    view.onSceneActivate=()=>{try{audio.unlock();}catch(error){console.warn('Cabin audio activation failed.',error);}return activateStartupLighting(view.startupLighting,{audio,onActivate:()=>{brain.releaseOpeningSleep();startConversationPreview();$('lighting-hint').hidden=true;}});};
    unbindStartupLighting=bindStartupLightingInput($('ship-view'),()=>view.onSceneActivate());
    previous=performance.now();
    let firstVisibleFrame=true;
    function tick(now,xrFrame){
      const frameDt=Math.max(0,(now-previous)/1000),dt=Math.min(frameDt,.05)*(curtisCatPreview?.rate??1);previous=now;
      const visible=!exterior.open&&(immersive.active?immersive.visible:!document.hidden);
      idleCamera.update(now,{blocked:Boolean(curtisCatPreview||incident?.gathering||incident?.active)||immersive.active||paused||!visible||games.open||document.activeElement?.matches('input,textarea,[contenteditable="true"]')});
      if(!paused&&visible&&!games.open){
        accumulator+=dt;
        cat.mouseChase.enabled=Boolean(view.mouse);
        if(view.catRun&&view.mouse&&openingMousePending&&(cat.mouseChase.appearOpening(cat)||!brain.openingWake))openingMousePending=false;
        // The shared 2D brain uses a 60 Hz tick for its social timer.
        while(accumulator>=1/60&&!games.open){const step=1/60;
          incident?.gather();
          const locked=Boolean(incident?.gathering||incident?.active);
          if(ordersLocked!==locked){
            ordersLocked=locked;
            for(const control of orders)control.inert=locked;
          }
          if(incident?.active){
            view.incidentScene.step(step);
            soundEvents.alarm(brain.environment,incident.fight?.sprayAlarm);
            soundEvents.startledCat(cat);
            accumulator-=step;continue;
          }
          elapsed+=step;stairs.update(step);care.update(step);airlock.update(step,actor,brain.environment);
          if(view.startupLighting?.done)curtis.update(step,{actor,droid,cat,brain});
          actor.waitingForVisitor=curtis.blocksCrew(actor,step);
          actor.waitingForDroid=droid.blocksCrew(actor,step);advanceCabinTraffic(actor,cat,step,droid);if(!incident?.walking)brain.update(step);droid.update(step);soundEvents.update(step,{actor,brain,droid,airlock,care,cat,curtis});for(let i=timers.length-1;i>=0;i--)if(timers[i].at<=elapsed){const timer=timers.splice(i,1)[0];timer.callback();}accumulator-=step;}
        if(pendingHQ&&brain.state==='reading'){pendingHQ=false;showMessage(line('hq'),'HQ');}
      }
      if(visible){view.startupLighting?.update(paused||games.open||firstVisibleFrame?0:frameDt);startConversationPreview();curtisCatPreview?.update();feedback.update(dt,brain,actor,paused||games.open);view.render(dt,elapsed,actor,brain,cat,care,paused||games.open,airlock,xrFrame);firstVisibleFrame=false;if(!immersive.active)updateLoungeGamePrompt($('lounge-game-prompt'),brain,games.open,view);}
      if(visible&&audio.enabled){
        const camera=immersive.active?view.renderer.xr.getCamera(view.camera):view.camera;
        audio.setViewListener(camera,view,immersive.active||Boolean(view.characterCamera?.active));
      }
      hudTime+=dt;if(hudTime>.15){updateHUD();hudTime=0;}
    }
    view.renderer.setAnimationLoop(tick);
    document.documentElement.dataset.cabinReadyMs=performance.now().toFixed(1);
    exterior.hostReady();
    if(loungeConversationPreview)void view.prepareCurtis().then(()=>{
      curtis.ready=true;startConversationPreview();
    }).catch(error=>console.warn('Lounge conversation preview unavailable.',error));
    void runDeferredPreparation([
      nextFrame=>view.prepareDeferredDetails(nextFrame),
      nextFrame=>view.compilePrograms({nextFrame}),
      async()=>{try{if(!view.catDress)await loadCabinLucyGroomCache(view.cat);if(!view.disposed)cat.groomAvailable=true;}catch(error){console.warn('Lucy grooming correction unavailable; grooming stays off.',error);}},
    ],{cancelled:()=>view.disposed,canPrepare:()=>!document.hidden&&!exterior.open&&!games.open&&!immersive.active&&(view.startupLighting.waiting||view.startupLighting.done)})
      .then(done=>{if(done)document.documentElement.dataset.cabinDeferredReadyMs=performance.now().toFixed(1);})
      .catch(error=>console.warn('Optional cabin preparation unavailable.',error));
  }catch(error){
    console.error(error);exterior.hostReady();$('space-boot').hidden=true;$('loading').hidden=true;
    const alert=$('obs-error');alert.hidden=false;
    if(error?.assetName){
      const status=error.status?' (HTTP '+error.status+')':'';
      alert.textContent=words('船内データを読み込めませんでした。','Could not load cabin data. ')+error.assetName+status;
    }else if(/WebGL/i.test(error?.message)){
      alert.textContent=words('WebGLを初期化できませんでした。ブラウザの設定をご確認ください。','WebGL could not start. Check your browser settings.');
    }else alert.textContent=words('船内映像を開けませんでした。ページを再読み込みしてください。','The habitat view could not load. Reload the page.');
  }
}
$('ship-view').addEventListener('webglcontextlost',event=>{event.preventDefault();setPause(true);$('obs-error').hidden=false;$('obs-error').textContent=words('映像接続が中断されました。ページを再読み込みしてください。','Graphics connection interrupted. Please reload the page.');});
window.addEventListener('pagehide',event=>{audio.pause(true);if(!event.persisted){unbindAudioGestures();exterior.dispose();unbindStartupLighting?.();unbindIdleCamera?.();games.dispose();view?.dispose();audio.dispose();}});
visibilityChanged();void start();
