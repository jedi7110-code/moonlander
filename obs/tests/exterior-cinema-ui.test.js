import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Exercise the actual UI without its browser-only stylesheet import.
const uiFile=new URL('../src/obs/exterior-cinema-ui.js',import.meta.url);
const policyFile=new URL('../src/obs/exterior-cinema-policy.js',import.meta.url);
const source=(await readFile(uiFile,'utf8')).replace("import './exterior-cinema-ui.css';",'')
  .replace('./exterior-cinema-policy.js',policyFile.href);
const {ExteriorCinemaUI}=await import(`data:text/javascript,${encodeURIComponent(source)}`);

function fixture(t){
  const previous={document:globalThis.document,window:globalThis.window,location:globalThis.location};
  let document;
  class Element{
    constructor(tag){this.tagName=tag;this.children=[];this.inert=false;this.hidden=false;this.attributes={};this.contentWindow={};this.style={setProperty:(key,value)=>{this.style[key]=value;}};}
    setAttribute(key,value){this.attributes[key]=value;}
    append(...elements){for(const element of elements){element.parent=this;this.children.push(element);}}
    focus(){document.activeElement=this;}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(element=>element!==this);}
    querySelector(selector){for(const child of this.children){if(child.className===selector.slice(1))return child;const nested=child.querySelector(selector);if(nested)return nested;}return null;}
    cloneNode(deep){const copy=new Element(this.tagName);copy.className=this.className;copy.attributes={...this.attributes};if(deep)copy.append(...this.children.map(child=>child.cloneNode(true)));return copy;}
  }
  const parent=new Element('main'),trigger=new Element('button'),alreadyInert=new Element('div');alreadyInert.inert=true;parent.append(trigger,alreadyInert);
  const loading=new Element('div'),loadingFrame=new Element('div'),gauge=new Element('span');
  loadingFrame.className='loading-frame';gauge.className='loading-gauge';loadingFrame.append(gauge);loading.append(loadingFrame);parent.append(loading);
  document={body:parent,documentElement:{dataset:{}},activeElement:trigger,createElement:tag=>new Element(tag),getElementById:id=>id==='loading'?loading:null,addEventListener(){},removeEventListener(){}};
  Object.assign(globalThis,{document,window:{addEventListener(){},removeEventListener(){}},location:{origin:'http://localhost',href:'http://localhost/obs/obs.html'}});
  const changes=[],ui=new ExteriorCinemaUI({parent,onChange:open=>changes.push(open)});
  t.after(()=>{ui.dispose();for(const [key,value]of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
  const message=action=>ui.message({origin:location.origin,source:ui.frame.contentWindow,data:{type:'tara-exterior',action}});
  return{ui,parent,trigger,alreadyInert,changes,message,document,loadingFrame};
}

test('loading completion reveals the entry cue while the opening remains open',t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  assert.equal(new URL(f.ui.frame.src).pathname,'/obs/ship-exterior-cinema.html');
  const query=new URL(f.ui.frame.src).searchParams;
  assert.equal(query.get('approach'),'bow');assert.equal(query.get('ending'),'underside');
  assert.equal(query.get('docking'),'probe-follow');assert.equal(query.has('transition'),false);
  assert.equal(f.ui.closeButton.hidden,true);assert.equal(f.trigger.inert,true);
  const indicator=f.ui.loadingIndicator;
  assert.equal(indicator.hidden,false);assert.equal(indicator.attributes.role,'progressbar');
  assert.notEqual(indicator.children[0],f.loadingFrame,'the original loading frame is cloned');
  assert.ok(indicator.querySelector('.loading-gauge'));
  f.message('ready');assert.equal(f.ui.closeButton.hidden,true,'exterior shaders being ready is not cabin readiness');
  f.ui.hostReady();assert.equal(f.ui.open,true);assert.equal(f.ui.closeButton.hidden,false);
  assert.equal(f.ui.closeButton.textContent,'船内映像に接続');
  assert.equal(indicator.hidden,true);assert.equal(indicator.attributes['aria-valuenow'],'100');
  assert.deepEqual(f.changes,[true]);
});
test('deferred opening shows entry without loading and releases the film before cabin boot',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true,waitForEntry:true});
  assert.equal(f.ui.closeButton.hidden,false);assert.equal(f.ui.closeButton.textContent,'船内映像に接続');
  assert.equal(f.ui.loadingIndicator,null);assert.equal(f.document.activeElement,f.ui.shell);
  f.ui.key({key:'Tab',target:f.ui.shell,preventDefault(){}});
  assert.equal(f.document.activeElement,f.ui.closeButton,'Tab still selects the entry button');
  let entered=false;const entry=f.ui.whenEntryRequested().then(()=>{
    assert.equal(f.ui.frame,null);assert.equal(f.ui.open,false);entered=true;
  });
  f.message('playing');f.message('logo-resolved');f.message('intro-finished');f.message('done');f.message('exit');
  f.ui.close();await Promise.resolve();assert.equal(entered,false);assert.equal(f.ui.open,true);
  f.ui.closeButton.onclick();await entry;assert.equal(entered,true);assert.equal(f.trigger.inert,false);
  f.ui.hostReady();f.ui.show();assert.equal(f.ui.closeButton.textContent,'船内に戻る');
  f.ui.closeButton.onclick();assert.equal(f.ui.open,false);
});
test('real loading milestones advance monotonically and never expose the button before readiness',t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  f.ui.hostProgress(.4);f.ui.hostProgress(.2);f.ui.hostProgress(NaN);
  assert.equal(f.ui.loadingIndicator.attributes['aria-valuenow'],'40');
  assert.equal(f.ui.loadingIndicator.style['--cabin-load-progress'],'0.4');
  f.ui.hostProgress(1);assert.equal(f.ui.loadingIndicator.attributes['aria-valuenow'],'99');
  assert.equal(f.ui.closeButton.hidden,true);assert.equal(f.ui.loadingIndicator.hidden,false);
  f.ui.hostReady();f.ui.closeButton.onclick();assert.equal(f.ui.loadingIndicator,null);
  f.ui.show();assert.equal(f.ui.loadingIndicator,null,'returning to an already loaded cabin needs no progress indicator');
  assert.equal(f.ui.closeButton.hidden,false);
});
test('the cabin boot gate waits for playback rather than the sky or shader readiness',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  let released=false;const waiting=f.ui.whenPlaying().then(()=>{released=true;});
  f.message('space');f.message('ready');await Promise.resolve();assert.equal(released,false);
  f.ui.message({origin:location.origin,source:{},data:{type:'tara-exterior',action:'playing'}});
  await Promise.resolve();assert.equal(released,false,'another frame cannot start cabin loading');
  f.message('playing');await waiting;
  assert.equal(released,true);assert.ok(Number(f.document.documentElement.dataset.openingStartedMs)>0);
  assert.equal(f.ui.hostIsReady,false,'playback does not falsely mark the cabin ready');
});
test('opening startup failure rejects the cabin boot gate',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  const rejected=assert.rejects(f.ui.whenPlaying(),/Opening renderer could not start/);
  const rejectedLogo=assert.rejects(f.ui.whenLogoResolved(),/Opening renderer could not start/);
  const rejectedIntro=assert.rejects(f.ui.whenIntroFinished(),/Opening renderer could not start/);
  f.message('failed');await Promise.all([rejected,rejectedLogo,rejectedIntro]);
});
test('playback starts fetches without releasing heavy preparation during the logo',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  let released=false;const waiting=f.ui.whenIntroFinished().then(()=>{released=true;});
  f.message('playing');await f.ui.whenPlaying();assert.equal(released,false);
  f.ui.message({origin:location.origin,source:{},data:{type:'tara-exterior',action:'intro-finished'}});
  await Promise.resolve();assert.equal(released,false);
  f.message('intro-finished');await waiting;
  assert.equal(released,true);assert.equal(f.ui.hostIsReady,false);
});
test('the probe-ready signal releases the cabin prefetch gate and fails with the film',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true,waitForEntry:true});
  let released=false;const waiting=f.ui.whenProbeReady().then(()=>{released=true;});
  f.message('playing');f.message('intro-finished');await Promise.resolve();assert.equal(released,false);
  f.ui.message({origin:location.origin,source:{},data:{type:'tara-exterior',action:'probe-ready'}});
  await Promise.resolve();assert.equal(released,false,'another frame cannot release it');
  f.message('probe-ready');await waiting;assert.equal(released,true);
  assert.ok(Number(f.document.documentElement.dataset.openingProbeReadyMs)>0);
});
test('a failed film also rejects the prefetch gate',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  const rejected=assert.rejects(f.ui.whenProbeReady(),/Opening renderer could not start/);
  f.message('failed');await rejected;
});
test('an old end-of-movie message never enters the cabin, and a click restores the host',t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});f.ui.hostReady();
  f.message('done');f.message('done');assert.equal(f.ui.open,true);
  f.ui.closeButton.onclick();assert.equal(f.ui.open,false);assert.equal(f.ui.frame,null);
  assert.equal(f.trigger.inert,false);assert.equal(f.alreadyInert.inert,true);
  assert.equal(f.document.activeElement,f.trigger);assert.deepEqual(f.changes,[true,false]);
});
test('an early close cannot queue automatic entry when loading later finishes',t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});f.ui.close();f.message('exit');
  assert.equal(f.ui.open,true);f.ui.hostReady();assert.equal(f.ui.open,true);
  assert.deepEqual(f.changes,[true]);
  f.message('exit');assert.equal(f.ui.open,false,'explicit keyboard exit works once the cabin is ready');
});
test('the in-game exterior uses the study mouse viewer and can return immediately',t=>{
  const f=fixture(t);f.ui.show();assert.equal(f.ui.closeButton.hidden,false);assert.equal(f.ui.closeButton.textContent,'船内に戻る');
  const url=new URL(f.ui.frame.src);assert.equal(url.pathname,'/obs/ship-exterior-study.html');
  assert.equal(url.searchParams.get('viewer'),'free');assert.equal(url.searchParams.get('embedded'),'1');assert.equal(url.searchParams.has('mode'),false);
  assert.equal(url.searchParams.get('panelLines'),'soft','OBS adopts the approved wider, lighter panel seams');
  assert.equal(url.searchParams.get('planetScale'),'enhanced','OBS adopts the approved apparent planetary sizes');
  assert.equal(url.searchParams.has('docking'),false);
  f.ui.closeButton.onclick();assert.equal(f.ui.open,false);
  f.ui.show({opening:true,waitForHost:true});f.ui.dispose();assert.equal(f.ui.open,false);assert.equal(f.ui.frame,null);
});
test('the observation mode speaks the language of the cabin and is named so',t=>{
  const f=fixture(t);f.ui.show();
  assert.equal(new URL(f.ui.frame.src).searchParams.get('lang'),'ja');assert.equal(f.ui.shell.attributes['aria-label'],'観察モード');
  f.message('exit');assert.equal(f.ui.open,false);assert.equal(f.document.activeElement,f.trigger);
  f.ui.words=(ja,en)=>en;f.ui.show();
  assert.equal(new URL(f.ui.frame.src).searchParams.get('lang'),'en');assert.equal(f.ui.shell.attributes['aria-label'],'Observation');
});
test('the explicit study movie still opens the numbered cinematic viewer',t=>{
  const f=fixture(t);f.ui.show({cinematic:true,core:2.4,phase:70,rpm:5.3});
  const url=new URL(f.ui.frame.src);assert.equal(url.pathname,'/obs/ship-exterior-cinema.html');
  assert.equal(url.searchParams.get('mode'),'view');assert.equal(url.searchParams.get('core'),'2.4');assert.equal(url.searchParams.get('phase'),'70');assert.equal(url.searchParams.get('rpm'),'5.3');
  assert.equal(url.searchParams.get('approach'),'bow');assert.equal(url.searchParams.get('ending'),'underside');
  assert.equal(url.searchParams.get('docking'),'probe-follow');assert.equal(url.searchParams.has('transition'),false);
  assert.equal(f.ui.closeButton.textContent,'戻る');
});
test('only the Moonlander arrival suppresses the opening logo',t=>{
  const f=fixture(t);location.search='?from=moonlander';
  f.ui.show({opening:true,waitForHost:true,waitForEntry:true});
  assert.equal(new URL(f.ui.frame.src).searchParams.get('logo'),'0');
  f.ui.closeButton.onclick();location.search='';
  f.ui.show({opening:true,waitForHost:true,waitForEntry:true});
  assert.equal(new URL(f.ui.frame.src).searchParams.has('logo'),false);
});

test('paced cabin assembly begins after the full logo is presented while probe preparation stays behind the fade',async t=>{
  const f=fixture(t);f.ui.show({opening:true,waitForHost:true});
  let released=false;const waiting=f.ui.whenLogoResolved().then(()=>{released=true;});
  f.message('playing');await f.ui.whenPlaying();assert.equal(released,false);
  f.ui.message({origin:location.origin,source:{},data:{type:'tara-exterior',action:'logo-resolved'}});
  await Promise.resolve();assert.equal(released,false);
  f.message('logo-resolved');await waiting;
  assert.equal(released,true);assert.equal(f.ui.hostIsReady,false);
  assert.ok(Number(f.document.documentElement.dataset.openingLogoResolvedMs)>0);
});
