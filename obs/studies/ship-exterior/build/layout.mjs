// The approved layout, read from the working model: where every window, module, pipe and joint sits.
// The Blender build reads this file, so the detailed skin cannot drift from the shape it replaces.
//   node studies/ship-exterior/build/layout.mjs > studies/ship-exterior/build/layout.json
import {Matrix4,Vector3} from 'three';
import {createExteriorMothership,EXTERIOR} from '../../../src/obs/exterior-mothership.js';
import {habitatMountLayout} from '../../../src/obs/exterior-habitat-mount.js';
import {HABITAT_ENVELOPE,HABITAT_FLOORS} from '../../../src/obs/habitat-envelope.js';
import {PROBE_JETS} from '../../../src/obs/exterior-probe-thrusters.js';
import {PROBE_DOCK} from '../../../src/obs/exterior-docking.js';
import {DOCK_CAPTURE} from '../../../src/obs/exterior-docking-lock.js';

const ship=createExteriorMothership();await ship.prepareProbe();ship.root.updateMatrixWorld(true);
const core=ship.core.matrixWorld.clone().invert(),local=(object,root)=>new Matrix4().multiplyMatrices(root.matrixWorld.clone().invert(),object.matrixWorld).transpose().elements.slice(0,12).map(v=>+v.toFixed(6));
const pod=ship.pods[0];
const out={exterior:EXTERIOR,envelope:HABITAT_ENVELOPE,floors:HABITAT_FLOORS,windows:pod.userData.windows,mount:habitatMountLayout(EXTERIOR),
  commandWindows:ship.commandSideWindows.map(w=>({matrix:local(w,ship.core),...w.userData.commandWindow})),
  modules:ship.sideServices.modules.map(g=>({matrix:local(g,ship.core),...g.userData.externalService})),
  cartridges:ship.sideServices.cartridges.map(g=>({matrix:local(g,ship.core),...g.userData.serviceCartridge})),
  couplings:ship.sideServices.connections.map(g=>({name:g.name,matrix:local(g,ship.core)})),
  routes:ship.sideServices.routes,
  radiators:ship.bowRadiators.map(g=>({matrix:local(g,ship.core),...g.userData.radiator})),
  engines:ship.engines.map(g=>({position:g.position.toArray(),...g.userData})),
  jets:PROBE_JETS,dock:PROBE_DOCK,capture:DOCK_CAPTURE};
void core;void Vector3;
process.stdout.write(JSON.stringify(out,(key,value)=>typeof value==='number'?+value.toFixed(6):value,1)+'\n');
ship.dispose();
