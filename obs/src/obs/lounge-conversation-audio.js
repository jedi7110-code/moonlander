import {LOUNGE_VOICE_IDS} from './sound-library.js';
import {createCabinRoom} from './cabin-room.js';
import {LOUNGE_TALKS,TALK_BEGINS,lineOf} from './lounge-talk.js';

// The voices of the conversation on the sofa. Which one it is and how far they are in it is the brain's (lounge-talk.js): being
// muted, paused or late to load only means to come in where they are by now.
export class LoungeConversationAudio {
  constructor(audio){this.audio=audio;this.plan=null;this.voice=null;this.room=undefined;}
  stop(){if(this.voice&&!this.voice.stopping&&!this.voice.ended)this.audio.stopVoice(this.voice);this.voice=null;}
  leave(){this.stop();const room=this.room;this.room=undefined;if(room)setTimeout(()=>room.close(),900)?.unref?.();} // (once it has rung out)
  update(dt,brain){
    if(!(dt>0))return;
    const plan=brain?.loungeCompanion??null,audio=this.audio;
    if(this.plan!==plan){this.leave();this.plan=plan;this.over=false;this.prepared=false;}
    if(plan&&audio.enabled&&!this.prepared){
      this.prepared=true;
      // Load beside the final approach, never during the cabin connection: this one first, the others for the next visits.
      const sound=LOUNGE_TALKS[plan.talk]?.sound;
      for(const id of [sound,...LOUNGE_VOICE_IDS.filter(id=>id!==sound)])if(id)void audio.loadDeferred?.(id);
    }
    const talk=LOUNGE_TALKS[plan?.talk],t=(plan?.age??0)-TALK_BEGINS;
    const active=talk&&brain.state==='performing'&&brain.leisure==='conversation'&&plan.peer.active&&plan.peer.step?.kind==='relax';
    if(!active||t<0||t>=talk.seconds){this.stop();return;}
    if(this.voice?.ended&&!this.voice.stopping){this.over=true;this.voice=null;}
    if(this.voice?.stopping)this.voice=null;
    if(this.over)return;
    // It comes from the one who speaks: Milo sits at seatX, Curtis where he is.
    const line=lineOf(plan.talk,plan.age),x=line?.who==='MILO'?plan.seatX:line?plan.peer.position.x:this.voice?.position?.x??(plan.seatX+plan.peer.position.x)/2;
    if(!this.voice){
      this.voice=audio.play(talk.sound,{position:{x,y:plan.peer.position.y+1.3,z:.06},offset:t});
      if(this.voice){if(this.room===undefined&&audio.context)this.room=createCabinRoom(audio.context,audio.master);this.room?.hear(this.voice);}
    }else if(this.voice.position&&this.voice.position.x!==x){this.voice.position.x=x;audio.positionVoice?.(this.voice);}
  }
}
