import {MathUtils} from 'three';
import {applyThighHands} from './seated-pose.js';
import {speakLine} from './crew-speech.js';
import {lineOf,looks,speaks} from './lounge-talk.js';
import {getStation,LOUNGE_SEAT} from './layout.js';
import {loungeExitPose,loungeExitPoseAge,loungeEntryPoseAge,LOUNGE_COMPANION_ACCESS} from './lounge-exit.js';

export const LOUNGE_COMPANION_GAP=1.20;
export const loungeActorX=worldX=>700+worldX/.022;
export function loungeCompanionAvailable(peer){
  return Boolean(peer?.active&&peer.floor===1&&['sit','relax'].includes(peer.step?.kind));
}
// Rendering and traffic must use exactly the same seat and transition path.
export function loungeWorldPose(brain){
  const entry=brain.loungeEntry,exit=brain.loungeExit;
  const companion=brain.loungeCompanion;
  const access=companion?LOUNGE_COMPANION_ACCESS:undefined;
  const pose=entry?loungeExitPose(loungeEntryPoseAge(entry),access):exit?loungeExitPose(loungeExitPoseAge(exit),access):{x:0,depth:LOUNGE_SEAT.depth};
  return{x:(companion?.seatX??(getStation('lounge').x-700)*.022)+pose.x,z:pose.depth};
}
export function conversationTurn(age,role='milo'){
  const phase=((age%10)+10)%10,local=phase-(role==='curtis'?5:0);
  return MathUtils.smoothstep(local,.2,1)*(1-MathUtils.smoothstep(local,3.6,4.6));
}
// talk: which conversation it is (lounge-talk.js); without one they only take turns. hushed: he is on his way up and says nothing.
export function applyLoungeConversation(root,{age,weight,role='milo',talk=null,hushed=false}){
  const {chest,head,arms,leisure}=root.userData,side=role==='curtis'?1:-1,who=role==='curtis'?'CURTIS':'MILO';
  const own=talk?speaks(talk,age,who):null,look=talk?looks(talk,age,who):{away:0,left:0,down:0};
  const listening=talk?speaks(talk,age,role==='curtis'?'MILO':'CURTIS').voice:conversationTurn(age,role==='curtis'?'milo':'curtis');
  const gesture=(own?own.hand:conversationTurn(age,role))*(.55+.45*Math.sin(age*2.3)**2),w=MathUtils.clamp(weight,0,1);
  if(talk){const line=hushed?null:lineOf(talk,age);speakLine(root,line?.who===who&&line.speaking?line.mouth:null,line?.since,.62);root.userData.loungeSpeech=!hushed;}
  root.rotation.y=MathUtils.lerp(.15,side*.32,w);
  chest.rotation.y=side*.10*w;
  head.rotation.y=MathUtils.lerp(head.rotation.y,side*(.57+.04*Math.sin(age*.6))*(1-look.away)+look.left,w);
  head.rotation.x=(-.025+look.down+.045*listening*Math.sin(age*3.1)+(own?.022*own.voice*Math.sin(age*4.3):0))*w;
  head.rotation.z=side*.018*listening*w;
  for(const {arm,elbow,hand,side:armSide}of arms){
    const active=armSide===side?gesture:0;
    // Hands rest on the thighs between short, alternating speaking gestures.
    arm.rotation.set(MathUtils.lerp(role==='curtis'?-.15:-.34,-.20,w)-.26*active*w,side*.035*w,armSide*(MathUtils.lerp(role==='curtis'?.08:.025,.06,w)+.06*active*w));
    elbow.rotation.set(MathUtils.lerp(role==='curtis'?-.65:-.55,-.68,w)-.50*active*w,0,0);
    hand.rotation.set(.10-.13*active*w,root.userData.bodySkin?armSide*Math.PI/2:0,armSide*.08*active*w);
  }
  applyThighHands(root,1,arms.map(rig=>1-(rig.side===side?gesture*w:0)));
  for(const key of ['tablet','phones','toy'])leisure[key].visible=false;
}
// Whoever is called away in the middle of a word shuts his mouth.
export function hushLounge(root){if(root.userData.loungeSpeech){root.userData.loungeSpeech=false;speakLine(root,null);}}
