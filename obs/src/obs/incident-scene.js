import {lines,voiceOf} from './incident-lines.js';
import * as THREE from 'three';
import {createIncidentCast} from './incident-cast.js';
import {CabinFight,CONTROL_AT,DECK_Y,incidentFrame,ease,MAX_HP,screenTime,VOICE_CHANGE_AT} from './curtis-incident.js';
import {incidentAudio} from './incident-audio.js';
import {IncidentEnding,resumeCabin} from './incident-ending.js';
import {disposalScene,followPatrol,endingCamera} from './incident-disposal.js';
import {LUCY_REFUGE} from './curtis-cat-encounter.js';
import {FLOORS} from './layout.js';
import {shoutAt,speakLine} from './crew-speech.js';
import {BattleCalls,goneAt,wordAt} from './incident-battle.js';
import {enclosing} from './film-enclosure.js';
import {saying,wakingCamera,wakingLine} from './incident-waking.js';
import './incident.css';

const v=(x,y,z)=>new THREE.Vector3(x,y,z),CRY=screenTime(VOICE_CHANGE_AT);
function cameraCut(view,cast,frame,t,fight){
  const point=object=>object.getWorldPosition(new THREE.Vector3());
  const fixed=(x,y,z)=>v(x,DECK_Y+y,z);
  const shot=(target,offset,h,w)=>endingCamera(view,target,offset,h,w);
  if(fight?.waking!=null)return wakingCamera(view,cast,fight);
  if(fight){
    if(fight.stairs){
      const {trip,at,chaser}=fight.stairs;
      // Follow Milo around the bend and back out, even if Curtis is a deck behind.
      const a=trip.frame(at),b=trip.frame(Math.max(chaser,at-6.8));
      const exit=ease(trip.exitStart,trip.length,at),w=ease(0,2,at)*(1-exit);
      const span=Math.min(6.8,fight.gap);
      const target=v((a.x+b.x)/2,(a.y+b.y)/2+1.29,1.4-.7*w);
      target.lerp(v(a.x+trip.side*span*.49,a.y+1.29,1.4),exit);
      const width=THREE.MathUtils.lerp(Math.abs(a.x-b.x),span,exit);
      return shot(target,v(.18,.67*w-.43,6.6+3.5*w),3.47+2.25*w,
        Math.max(4.24,width+1.85+2.05*w));
    }
    const span=Math.min(6.8,fight.gap);
    const around=view.reducedMotion?0:fight.dodge;
    const age=Math.min(...[fight.wreckAge,fight.tableAge].filter(a=>a>=0));
    const shock=ease(0,.035,age)*(1-ease(.035,.29,age));
    const thud=Math.max(0,1-(fight.time-(fight.thudAt??-1))/.145)*(1-ease(3,7,span));
    const shake=view.reducedMotion?0:Math.sin(75*t)*(.027*(ease(.38,.59,fight.hurt)+ease(.66,.9,fight.stun))+.086*shock+.031*thud);
    const fallen=ease(0,.86,fight.fall),back=fallen*(fight.life===0?.82:.06);
    return shot(v(fight.miloX+fight.side*(span*.49-back),fight.y+1.29+shake-.17*fallen,1.4),
      v(.18-1.34*around,-.43+2.22*around+1.25*fallen,6.6),3.47+1.47*around+.55*fallen,
      Math.max(4.24,span+1.85)+.86*fight.dodge+2*back+fallen*.92);
  }
  switch(frame.shot){
    case 'gather':return shot(fixed(3.56,.97,1.42),v(-.65,.42,4.2),2.75,2.96);
    case 'pain':return shot(fixed(4.02,1.42,1.81),v(-.99,.24,2.16),1.48-.17*ease(1.32,3.32,t),1.14);
    case 'answer':case 'cat':{
      // One take from one place, above them by the open side: close on Curtis, slowly closer as he screams, then down to
      // Lucy at his feet as she cries out, and after her as she bolts. Only the head of the camera turns, a little behind
      // her. It never shakes: he does.
      const s=frame.clock,near=ease(6.42,11.2,s),down=ease(10.95,11.85,s);
      const eye=fixed(2.3,1.85,3.6),him=fixed(3.99,1.46,1.79).sub(eye);
      const her=point(view.cat).add(v(.10*(view.incident.cat.curtisEncounter?.speed??0),.15,-.2)).sub(eye);
      const far=THREE.MathUtils.lerp(him.length(),her.length(),down),way=him.normalize().lerp(her.normalize(),down).setLength(far);
      const lens=(his,hers)=>2*far*Math.tan(THREE.MathUtils.lerp(his,hers,down)*Math.PI/360);
      return shot(eye.clone().add(way),way.clone().negate(),lens(22-4*near,27),lens(19-3.2*near,22));
    }
    case 'concern':{
      // Both of them, from the open side: Milo comes in from the left, Curtis bent over his arm. It closes in on them
      // as the hand goes out to his back.
      const near=ease(4.3,6.3,frame.clock),eye=fixed(3.86,1.52,3.75),aim=fixed(3.45+.24*near,1.43+.06*near,1.10);
      return shot(aim,eye.sub(aim),1.22-.34*near,1.56-.42*near);
    }
    case 'arm':return shot(cast.joint('elbow').lerp(cast.joint('hand'),.34),v(-1.12,.32,1.57),1.18,1.04);
    case 'spread':{
      const rise=ease(9.4,11.72,t);
      return shot(fixed(3.78-.57*rise,.84+.46*rise,1.54),v(-1.88,-.22-.55*rise,3.74),2.46+1.2*rise,2.42+1.25*rise);
    }
    case 'face':return shot(cast.joint('head').add(v(-.2,.04,0)),v(-1.96,-.4,.99),1.28,1.35);
    case 'lunge':return shot(fixed(2.39,1.27,1.35),v(-1.42,-.84,4.85),3.62,4.96);
    case 'pickup':return shot(fixed(.99,1.38,-1.11),v(.45,.24,1.65),1.48,1.33);
    case 'ready':return shot(fixed(1.64,1.25,1.24),v(-.54,-.53,6.5),3.59,4.86);
  }
}
export async function createIncidentScene({view,incident,audio,words,study=false,setPause,isPaused}){
  const sound=incidentAudio(audio),calls=new BattleCalls(),enclosed=enclosing(),cast=await createIncidentCast(view);
  // A phone puts the wall toward space up when it is asked for (phone.js); the film must not wait for that, nor for its shaders.
  if(view.phone&&view.characterCamera?.wall)await view.renderer.compileAsync(view.characterCamera.wall,view.camera,view.scene);
  const layout=document.getElementById('observation'),layer=document.createElement('div');
  layer.className='incident';layer.hidden=true;
  layer.innerHTML=`
    <div class="incident-fade" hidden style="position:absolute;inset:0;background:black"></div>
    <div class="incident-sub" role="status" aria-live="polite"><span></span></div>
    <div class="incident-hud" hidden>
      <div class="incident-vitals">
        <div class="incident-life milo"><b>MILO</b><span></span><div role="meter"></div></div>
        <div class="incident-life curtis"><b>CURTIS</b><span></span><div role="meter"></div></div>
      </div>
      <div class="incident-charge"></div>
      <div class="incident-exit"></div>
      <div class="incident-keys"><button data-key="left">←</button><button data-key="right">→</button><span></span>
      <button data-key="shift">Shift</button><span></span><button data-key="attack">Space</button><span></span>
      <button data-key="spray">Enter</button><span></span></div>
      <button class="incident-up" data-key="up" hidden></button>
    </div>
    <div class="incident-end" hidden><strong></strong><button></button></div>
    <div class="incident-paused" hidden></div>`;
  view.canvas.parentElement.append(layer);
  const el=selector=>layer.querySelector(selector);
  const sub=el('.incident-sub'),hud=el('.incident-hud'),end=el('.incident-end'),pause=el('.incident-paused');
  const fade=el('.incident-fade');
  let ending,disposal;
  function healthBar(id){
    const panel=el('.incident-life.'+id),track=panel.lastElementChild,max=MAX_HP[id];
    track.setAttribute('aria-label',id==='milo'?'MILO HP':'CURTIS HP');
    track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',max);
    const segments=Array.from({length:max},()=>track.appendChild(document.createElement('i')));
    let last;
    return value=>{
      if(value===last)return;
      last=value;
      panel.querySelector('span').textContent=value+' / '+max+' HP';
      track.setAttribute('aria-valuenow',value);
      segments.forEach((segment,index)=>segment.classList.toggle('lost',index>=value));
    };
  }
  const miloHP=healthBar('milo'),curtisHP=healthBar('curtis');
  const controls=Array.from(layer.querySelectorAll('[data-key]'));
  const keys={ArrowLeft:'left',ArrowRight:'right',ShiftLeft:'shift',ShiftRight:'shift',Space:'attack',Enter:'spray',NumpadEnter:'spray',ArrowUp:'up'};
  const input={},listeners=new AbortController(),signal=listeners.signal;
  function resetInput(){sound.syncSpray(false);for(const key of Object.values(keys))input[key]=false;}
  function keydown(event){
    if(!incident.active||event.metaKey||event.ctrlKey||event.altKey)return;
    if(event.code==='Escape'||event.code==='KeyP'){
      event.preventDefault();if(!event.repeat)setPause(!isPaused());return;
    }
    const key=keys[event.code];if(!key)return;
    if(incident.fight?.result){
      if(!study)event.preventDefault();
      return;
    }
    event.preventDefault();
    if(incident.fight&&!isPaused()&&!event.repeat)input[key]=true;
  }
  document.addEventListener('keydown',keydown,{signal});
  document.addEventListener('keyup',e=>{if(keys[e.code]&&keys[e.code]!=='attack')input[keys[e.code]]=false;},{signal});
  window.addEventListener('blur',resetInput,{signal});
  for(const button of controls){
    const key=button.dataset.key;
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();button.setPointerCapture(event.pointerId);
      if(!isPaused())input[key]=true;
    },{signal});
    button.addEventListener('lostpointercapture',()=>{if(key!=='attack')input[key]=false;},{signal});
  }
  el('.incident-end button').onclick=()=>{
    if(!study)return;
    incident.fight=new CabinFight(incident.guard);resetInput();view.canvas.focus({preventScroll:true});
  };
  // Voice and mouth go with the words on the screen. They speak English; the words are in the visitor's language.
  const loud={arm:1,swelling:1,wait:1,stop:1,itsme:1,back:1,dont1:1,dont2:1,run:1,curtis:.7,why:.65,moon:.7,infected:.7,sorry:.65};
  function speak(line,t){
    const said=voiceOf(line),since=said?t-line[0]-(line[6]??0):0;
    sound.syncSpeech(said,since);
    for(const [who,root]of [['MILO',view.milo],['CURTIS',cast.curtis]])speakLine(root,line?.[2]===who?said?.mouth??null:null,since,loud[line?.[5]]);
  }
  const lineAt=t=>lines.find(([from,to])=>t>=from&&t<to);
  function display(t,fight,film){
    const waking=ending?null:fight?.waking??null,playing=Boolean(fight)&&!ending&&waking===null;
    const mode=playing?'play':'film';
    if(layout.dataset.incident!==mode)layout.dataset.incident=mode;
    const label=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
    fade.hidden=!film?.black;
    if(!fade.hidden)fade.style.opacity=film.black;
    // (what he was calling out as it came over Curtis, he says to the end)
    const awake=waking===null?null:wakingLine(waking),call=fight&&!ending&&!awake?calls.now(fight):null,line=ending?film?.line:awake??call??lineAt(t);
    sub.hidden=!line;speak(call&&!calls.voiced(fight)?null:line,ending?film?.at:awake?waking:call?fight.time:t);
    if(line){
      label(sub.firstElementChild,words(line[3],line[4]));
    }
    pause.hidden=!isPaused();label(pause,words('一時停止','PAUSED'));
    hud.hidden=!playing;end.hidden=!study||!fight?.finished;
    if(!playing)return;
    layer.style.setProperty('--hurt',ease(.16,.61,fight.hurt));
    layer.style.setProperty('--hit',ease(.72,.92,fight.stun));
    miloHP(fight.life);curtisHP(fight.curtisLife);
    const charge=el('.incident-charge'),seconds=(Math.ceil(fight.remaining*10-1e-8)/10).toFixed(1);
    label(charge,words('消火器  ','EXT  ')+(fight.remaining?seconds+words(' 秒',' s'):words('空','EMPTY')));
    charge.classList.toggle('low',fight.remaining<=3);
    el('[data-key=spray]').disabled=!fight.remaining;
    const stairs=fight.stairs;
    el('.incident-keys').hidden=!!fight.result||!!stairs;
    el('.incident-exit').hidden=!!fight.result;
    const upper=el('.incident-up');
    upper.hidden=!!fight.result||!!stairs||fight.floor!==1||fight.miloX>-8;
    label(upper,words('↑ 1階へ','↑ Level 1'));
    const route=fight.stairRoute;
    const direction=route?(route.side<0?'← ':'→ ')+words('階段','Stairs'):'';
    label(el('.incident-exit'),stairs?'LEVEL '+(fight.floor+1)+' → '+(stairs.trip.toFloor+1):
      'LEVEL '+(fight.floor+1)+(direction?'    '+direction:''));
    const labels=[words('移動','Move'),words('後ずさり','Backpedal'),words('殴る','Strike'),words('長押し噴射','Hold to spray')];
    layer.querySelectorAll('.incident-keys span').forEach((node,i)=>label(node,labels[i]));
    for(const b of controls)b.classList.toggle('down',b.dataset.key==='attack'?fight.swing<.38:b.dataset.key==='spray'?fight.aim>0:!!input[b.dataset.key]);
    if(study&&fight.finished){
      const result=fight.life===0?words('マイロが倒れた','Milo fell'):words('カーティスが倒れた','Curtis fell');
      label(el('.incident-end strong'),result);
      label(el('.incident-end button'),words('消火器を取ったところから再開','Retry from the extinguisher'));
    }
  }
  return {resetInput,
    previewEnding(lost){
      const {cat}=incident;
      const f=new CabinFight(incident.droid?.position);
      f.time=8;f.curtisX=f.miloX+2.42;
      if(lost){f.life=0;f.result='caught';}
      else{f.hits=MAX_HP.curtis;f.result='defeated';}
      Object.assign(incident,{time:CONTROL_AT,active:true,fight:f});
      Object.assign(cat.motion,{floor:LUCY_REFUGE.floor,y:FLOORS[LUCY_REFUGE.floor].y,
        x:700+LUCY_REFUGE.x/.022,z:LUCY_REFUGE.z});
      cat.rest('prone',Infinity);
      sound.play(lost?'miloFall':'fall');
    },
    step(dt){
      const f=incident.fight,previous=f?.stride,route=f?.curtisStairs;
      const line=calls.voiced(f);
      incident.tick(dt,input,(kind,options)=>{sound.play(kind,options);calls.hear(kind,incident.fight);});input.attack=false;
      const {motion,curtisEncounter}=incident.cat,hides=curtisEncounter?.phase==='hide'?motion.floor:null; // (not while she still runs)
      if(calls.lucy(incident.fight,hides))sound.play('catHidden',{volume:incident.fight.floor===hides?1:.6});
      calls.mutter(incident.fight);if(incident.fight)incident.fight.holds=Boolean(calls.words);
      if(line&&calls.voiced(incident.fight)!==line&&incident.fight.time<line[1])sound.hush();
      if(f&&!ending)sound.syncPursuit(f,previous,route);
      if(!study&&f?.finished){
        if(!ending){
          resetInput();ending=new IncidentEnding(f);
          if(!ending.patrol)disposal=disposalScene(view,cast);
        }
        ending.step(dt,sound);
        if(ending.done){
          disposal.finish();resumeCabin(incident,view);
          this.dispose();
          view.incidentScene=null;
          return;
        }
      }
      sound.syncSpray(incident.fight?.jet);
      if(!incident.fight)sound.syncChange(screenTime(incident.time)-CRY); // (what is heard runs on by the clock of the screen)
    },
    render(){
      if(layer.hidden){
        view.setMode('manual');layer.hidden=false;view.canvas.focus({preventScroll:true});
      }
      const {time,fight}=incident,frame=incidentFrame(time);
      const t=time+(fight?.time??0);
      let film;
      if(ending?.patrol){
        const patrol=ending.patrol;
        cast.patrol(frame,fight,patrol);
        followPatrol(view,cast,fight,patrol);
      }else if(ending)film=disposal.render(frame,fight,ending.age);
      else{
        // (his body starts into a scream a moment before it is heard, and comes out of it a moment after)
        const line=fight?null:lines.find(l=>l[2]==='CURTIS'&&voiceOf(l)&&frame.clock>l[0]-.15&&frame.clock<l[1]+.25);
        frame.shout=line?shoutAt(voiceOf(line).mouth,frame.clock-line[0]):0;
        const call=calls.now(fight);frame.call=call?.[2]==='MILO'&&!calls.cut?ease(call[0]-.02,call[0]+.28,fight.time)*(1-ease(call[1]-.35,call[1],fight.time)):0;
        // He shouts at Lucy where she hides, or toward the stairs she took, not at Curtis.
        frame.callTo=call?.[5]==='run'?(({x,z,floor})=>floor===fight.floor?Math.atan2((x-700)*.022-fight.miloX,z-fight.miloZ):-1.2)(incident.cat.motion):null;
        const his=fight&&call===calls.words?.line&&call?calls.words:null;
        frame.say=fight?.waking!=null?saying(fight.waking):0;frame.words=his&&{say:wordAt(his,fight.time),gone:goneAt(his,fight.time)};
        cast.render(frame,t,fight);
        cameraCut(view,cast,frame,t,fight);
      }
      view.characterCamera?.enclose(enclosed(view.camera.position));view.cabinToon?.update(); // (and the outlines with it)
      display(fight?Infinity:frame.clock,fight,film);
    },
    // (once the picture is drawn: view.js)
    drawn(){cast.smear(incident.fight);},
    dispose(){speakLine(view.milo,null);speakLine(cast.curtis,null);listeners.abort();sound.stop();layer.remove();delete layout.dataset.incident;}
  };
}
