// What a mouth does while a line is spoken. The sounds of the line and when each begins are known (milo-voice.js);
// from them follow how far the jaw drops and how round or broad the lips are. Everything comes from the time within
// the line, so a moment shown twice shows the same mouth.
const SHAPE={a:[.92,0],i:[.30,-.65],u:[.24,.75],e:[.56,-.40],o:[.62,.85],x:[.45,.25],n:[.10,0],m:[0,.15],f:[.06,0],'.':[0,0]}; // [jaw, lips: 1 round, -1 broad]
// The mouth is where it has to be when the sound begins, or a little after for a vowel.
const AHEAD=.03,OPENING=.09,JAW=14; // JAW: how far it can move in a second
const smooth=u=>u*u*(3-2*u);

// The mouth's way through a line: [time, jaw, lips] in turn.
export function speechTrack(mouth){
  const marks=mouth.split(' ').map(mark=>({at:+mark.slice(0,-1),sound:mark.at(-1)}));
  const keys=[[0,0,0]];
  marks.forEach(({at,sound},i)=>{
    let shape=SHAPE[sound];
    if(sound==='c'){
      const before=SHAPE[marks[i-1]?.sound]??[0,0],after=SHAPE[marks[i+1]?.sound]??[0,0];
      shape=[.38*Math.min(before[0],after[0])+.05,(before[1]+after[1])/2];
    }
    if(!shape)throw new Error(`No mouth for ${sound}`);
    const until=(marks[i+1]?.at??at+.3)-AHEAD,vowel='aiueox'.includes(sound);
    const there=Math.max(at-AHEAD+.02,keys.at(-1)[0]+.01,at-AHEAD+(vowel?Math.min(OPENING,.55*(until-at+AHEAD)):.02));
    // a vowel gone in a moment: the jaw has no time to drop all the way, and be back for what follows
    if(vowel){
      const next=SHAPE[marks[i+1]?.sound]?.[0]??0;
      shape=[Math.min(shape[0],keys.at(-1)[1]+JAW*(there-keys.at(-1)[0]),next+JAW*Math.max(.01,until+.02-there)),shape[1]];
    }
    keys.push([there,...shape]);
    // held, sinking a little, until the next one is on its way
    const leaves=until-.05;if(leaves>there+.02)keys.push([leaves,shape[0]*(vowel?.88:1),shape[1]]);
  });
  const last=keys.at(-1);if(last[1]||last[2])keys.push([last[0]+.12,0,0]);
  return keys;
}
export function mouthAt(keys,t){
  const k=keys.findIndex(key=>key[0]>t);
  if(k<1)return{open:0,round:0};
  const [a,...from]=keys[k-1],[b,...to]=keys[k],u=smooth((t-a)/(b-a));
  return{open:from[0]+(to[0]-from[0])*u,round:from[1]+(to[1]-from[1])*u};
}

const tracks=new Map();
const trackOf=mouth=>{if(!tracks.has(mouth))tracks.set(mouth,speechTrack(mouth));return tracks.get(mouth);};
// How hard he is shouting around this moment, 0 to 1: the mouth, without its single sounds. For the body behind it.
export function shoutAt(mouth,t){
  const keys=trackOf(mouth);let sum=0;for(let k=-6;k<=3;k++)sum+=mouthAt(keys,t+k*.035).open;
  return Math.min(1,sum/10*1.6);
}
// mouth: the sounds of what he is saying, t seconds into it; null: he is silent. loud: how wide he opens it.
export function speakLine(root,mouth,t=0,loud=.8){
  const user=root?.userData.head?.userData;if(!user?.setMouthMotion)return;
  const {open,round}=mouth?mouthAt(trackOf(mouth),t):{open:0,round:0};
  user.setMouthMotion(open*loud,0,round);
}
