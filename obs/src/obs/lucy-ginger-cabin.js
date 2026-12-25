// Workbench: the trial cat under the ship's own lamps. The cabin runs unchanged in a frame; lucy-ginger-guest.js is loaded
// into it and puts the trial cat in Lucy's place. Nothing here is part of the cabin.
const $=s=>document.querySelector(s),frame=$('#ship'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const query=new URLSearchParams(location.search);
// A scene is played by the cabin's own preview of it; the wall passages, which the cabin keeps shut (CAT_PORT.open), are opened in this frame only.
const SCENES={ふだん:'',カーティスに驚く:'curtis-cat',棚の陰へ逃げる:'curtis-infection',猫用の通り道:'ports'},scene=SCENES[query.get('scene')]??'';
frame.src='./obs.html?debug&opening=0&cat=fur'+(scene&&scene!=='ports'?'&preview='+scene:'');
if(scene==='ports'){
  const open=()=>{const w=frame.contentWindow;if(!w||w.location.href==='about:blank'||!w.document.querySelector('script[type=module]'))return setTimeout(open,1);w.eval(`import(${JSON.stringify(new URL('./layout.js',import.meta.url).pathname)})`).then(m=>{m.CAT_PORT.open=true;});};open();
}
// ?pump: a pane that is hidden gets hardly any animation frames. The cabin's are driven from here instead: on their own while
// it loads, then only by hand, check.pump.step(frames,draw), so that the page never chokes on frames nobody sees.
const pump={on:true,step(){}};
if(query.has('pump')){
  const patch=()=>{
    const w=frame.contentWindow;if(!w||w.__pumped||w.location.href==='about:blank')return false;w.__pumped=true;w.WebSocket=window.WebSocket;
    let queue=[],id=0,clock=0,waiting=false;
    const run=now=>{clock=Math.max(clock,now);const todo=queue;queue=[];for(const [,f] of todo)try{f(clock);}catch(e){pump.errors.push(e.message);console.error(e);}};
    const later=()=>{if(waiting||!pump.on)return;waiting=true;setTimeout(()=>{waiting=false;if(pump.on){run(w.performance.now());if(queue.length)later();}},16);};
    Object.defineProperty(w.document,'hidden',{get:()=>false});      // or the cabin would hold its day still
    w.requestAnimationFrame=f=>{queue.push([++id,f]);later();return id;};w.cancelAnimationFrame=i=>{queue=queue.filter(q=>q[0]!==i);};
    pump.errors=[];pump.step=(frames=1,dt=1000/30)=>{pump.on=false;clock=Math.max(clock,w.performance.now());for(let i=0;i<frames;i++)run(clock+dt);};
    return true;
  };
  const c=new MessageChannel();let tries=0;c.port1.onmessage=()=>{if(!patch()&&tries++<2e5)c.port2.postMessage(0);};c.port2.postMessage(0);
}
const VIEWS={船のカメラ:null,斜め:[1.35,.62,1.75,24],横:[2.4,.35,0,24],正面:[0,.45,2.4,20],顔:[.35,.42,1.35,13],見下ろし:[.5,1.9,1.2,24]};
if(scene==='ports')VIEWS.通り道の前=cat=>{const y=[0,3.392,6.784].reduce((a,b)=>Math.abs(b-cat.position.y)<Math.abs(a-cat.position.y)?b:a);return {from:[.42,y+.85,2.3],to:[.95,y+.24,-1.0],fov:32};};
const state={who:'試作3',scene:scene?query.get('scene'):'ふだん',spot:'船で暮らす',action:'立つ',view:scene==='ports'?'通り道の前':'斜め'};
let guest=null;
const open=n=>{const to=new URL(location.href);if(SCENES[n])to.searchParams.set('scene',n);else to.searchParams.delete('scene');location.href=to;};      // each scene starts the cabin afresh
function apply(){
  if(!guest)return;
  guest.show(state.who==='試作3');
  if(state.spot==='船で暮らす')guest.stage(null);else if(guest.staged?.spot!==state.spot||guest.staged?.action!==state.action)guest.stage(state.spot,state.action);
  guest.close=VIEWS[state.view];guest.look=state.view==='顔'?.38:null;
  $('#action').style.opacity=state.spot==='船で暮らす'?.4:1;
}
function set(id,value){state[id]=value;for(const o of $('#'+id).querySelectorAll('button'))o.setAttribute('aria-pressed',o.textContent===value);apply();}
function buttons(id,names){for(const n of names){const b=document.createElement('button');b.textContent=n;b.setAttribute('aria-pressed',n===state[id]);b.onclick=()=>id==='scene'?open(n):set(id,n);$('#'+id).append(b);}}
try{
  let w;for(let i=0;i<600;i++){w=frame.contentWindow;if(w?.cabinView?.catDress&&w.cabinSim?.cat&&w.document.documentElement.dataset.cabinReadyMs)break;await wait(200);}
  if(!w?.cabinView?.catDress)throw new Error('船内が開きません');
  $('#status').textContent='試作3を乗せています…';
  const {moveIn,SPOTS}=await w.eval(`import(${JSON.stringify(new URL('./lucy-ginger-guest.js',import.meta.url).pathname)})`);
  guest=await moveIn(w.cabinView,w.cabinSim);
  w.cabinView.startupLighting.activate();w.cabinSim.brain.releaseOpeningSleep();        // lamps on, and the day begins
  buttons('who',['試作3','今のルーシー']);buttons('scene',Object.keys(SCENES));buttons('spot',['船で暮らす',...Object.keys(SPOTS)]);buttons('action',guest.actions);buttons('view',Object.keys(VIEWS));
  if(scene)set('spot','船で暮らす');else set('spot','ラウンジ');
  $('#status').textContent='本編の船内（変更なし）を読み込み、今のルーシーの場所に試作3を立たせています。「船で暮らす」にすると、本編と同じように船内で過ごします。';
  if(query.has('pump'))pump.on=false;
  if(scene==='ports'&&!query.has('pump')){const m=w.cabinSim.cat.motion;guest.through(1,2);setInterval(()=>{if(!m.portal&&!m.busy)guest.through(m.floor,(m.floor+1)%3);},900);}      // from deck to deck, over and over
  window.check={guest,window:w,state,set,pump};
}catch(error){$('#status').textContent='読み込めませんでした: '+error.message;console.error(error);}
