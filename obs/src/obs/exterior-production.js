import {createExteriorMothership} from './exterior-mothership.js';
import {createExteriorPanelStudy} from './exterior-panel-study.js';
import {createProbeLineStudy} from './exterior-probe-line-study.js';
import {createExteriorCargoHatches} from './exterior-cargo-hatch.js';
import {craft,craftReady,loadCraft,releaseCraft} from './exterior-craft-body.js';
import {CRAFT_SCALE,dressMothership,dressProbe} from './exterior-craft-dress.js';

// Shared approved seam treatment for the free study and opening film.
export const EXTERIOR_SOFT_PANEL_LINES=Object.freeze({width:1.5,color:0x73796e,samples:4});

// Fetch the detailed bodies before building a ship. A page that gets no answer in time keeps the simple finish.
export async function prepareExteriorCraft({names=['tarairon'],patience=12000}={}){
  if(typeof document==='undefined')return false;
  const late=new Promise(resolve=>setTimeout(resolve,patience,false));
  const loaded=Promise.all(names.map(name=>loadCraft(name))).then(()=>true,error=>{console.warn('Detailed craft not available:',error.message);return false;});
  return Promise.race([loaded,late]);
}

// The approved finish is shared by the OBS opening, free exterior and previews.
// Probe construction stays lazy; its finish is ready before shader warm-up.
export function createProductionExterior({original=false,panelLines=null}={}){
  const ship=createExteriorMothership();
  if(original)return ship;
  const prepare=ship.prepareProbe.bind(ship),dispose=ship.dispose.bind(ship),setWear=ship.setWear.bind(ship),setCoreScale=ship.setCoreScale.bind(ship);
  const setServices=ship.setServices.bind(ship),setNozzleBounce=ship.setNozzleBounce.bind(ship);
  let panels=null,probeLines=null,disposed=false,wear=true,body=null,probeBody=null,services=true,heat=true;
  ship.cargoHatches=null;
  ship.finish={mothership:'B',probe:'A / dark seams',panels:null,panelLines:{width:panelLines?.width??1,color:panelLines?.color??0x50564f},cargoHatches:false};
  const finishProbe=()=>{
    if(!disposed&&!probeBody?.enabled&&!probeLines&&ship.dockedLander){probeLines=createProbeLineStudy(ship);probeLines.setEnabled(true);}
  };
  // The simple finish is only built for a ship that shows it.
  const simple=()=>{
    if(panels)return;
    panels=createExteriorPanelStudy(ship,{replaceSkin:true,seamWidth:panelLines?.width??1,seamColor:panelLines?.color??0x50564f});
    panels.setEnabled(true);panels.setWeathering(wear);ship.finish.panels=panels.stats;
  };
  const cargo=()=>{
    ship.cargoHatches?.dispose();ship.cargoHatches=!body?.enabled&&ship.coreScale>=2.3?createExteriorCargoHatches(ship):null;
    ship.cargoHatches?.setEnabled(true);ship.finish.cargoHatches=Boolean(ship.cargoHatches);
  };
  // One material serves every ship on the page: each ship sets it to its own state when it puts the armour on.
  const look=()=>{const {craftWear,craftHeat}=craft().material.userData;craftWear.value=wear?1:0;craftHeat.value=heat?1:0;};
  // The detailed bodies are drawn for the adopted hull size; any other size shows the simple model.
  const show=()=>{
    const on=Boolean(body)&&Math.abs(ship.coreScale-CRAFT_SCALE)<1e-6;
    if(!on){body?.setEnabled(false);probeBody?.setEnabled(false);simple();finishProbe();}
    if(on!==Boolean(body?.enabled)||!on)cargo();
    if(on){if(ship.cargoHatches){ship.cargoHatches.dispose();ship.cargoHatches=null;ship.finish.cargoHatches=false;}body.setEnabled(true);body.setServices(services);probeBody?.setEnabled(true);look();}
    Object.assign(ship.finish,on?{mothership:'C / armour',probe:probeBody?'C / armour':'A / dark seams'}:{mothership:'B',probe:'A / dark seams'});
  };
  const dress=()=>{
    if(disposed)return;
    if(!body&&craftReady('tarairon'))body=dressMothership(ship,craft());
    if(body&&!probeBody&&ship.dockedLander&&craftReady('barramundi'))probeBody=dressProbe(ship,craft());
  };
  ship.setCoreScale=value=>{
    if(disposed)return ship.coreScale;
    const previous=ship.coreScale,scale=setCoreScale(value);
    if(scale!==previous)show();
    return scale;
  };
  ship.prepareProbe=async()=>{
    await Promise.all([prepare(),body?prepareExteriorCraft({names:['barramundi']}):null]);
    if(disposed)return ship;
    if(!probeLines)setWear(wear);
    dress();if(body?.enabled)show();
    // Also when only the lander's own file is missing.
    finishProbe();
    return ship;
  };
  // Free-view wear controls must update B's paint while retaining A's dark ink.
  ship.setWear=value=>{
    wear=Boolean(value);probeLines?.dispose();probeLines=null;
    setWear(wear);panels?.setWeathering(wear);finishProbe();if(body?.enabled)look();
  };
  ship.setServices=value=>{services=Boolean(value);setServices(services);body?.setServices(services);};
  ship.setNozzleBounce=value=>{heat=Boolean(value);setNozzleBounce(heat);if(body?.enabled)look();};
  ship.dispose=()=>{
    if(disposed)return;disposed=true;
    const worn=Boolean(body);probeBody?.dispose();body?.dispose();if(worn)releaseCraft();
    ship.cargoHatches?.dispose();probeLines?.dispose();panels?.dispose();dispose();
  };
  dress();if(body)ship.setCoreScale(CRAFT_SCALE);else simple();
  return ship;
}
