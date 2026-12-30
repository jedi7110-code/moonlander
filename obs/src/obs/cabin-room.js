// The room a voice sounds in: a narrow cabin between bare metal panels. The first echoes come from the walls, floor and
// ceiling themselves (mirror images of the speaker in a box of the cabin's size), thick and close together; what
// follows dies away within a third of a second. Put to the voices as they play, so that all of them share one room.
const ROOM={
  size:[2.6,2.4,5.2],speaker:[1.55,1.62,2.0],ear:[.95,1.52,3.2],head:.09, // m
  panel:.84,   // what a bounce leaves of the sound
  early:.11,   // s: this far mirror images, then a tail without places
  dies:.26,    // s to a thousandth
  seconds:.42,sound:343
};
// How loud the room is beside the voice itself.
export const ROOM_LEVEL=.42;

// One-pole filters, in place.
const dull=(a,hertz,rate)=>{const k=1-Math.exp(-2*Math.PI*hertz/rate);let y=0;for(let i=0;i<a.length;i++)a[i]=y+=k*(a[i]-y);return a;};
const thin=(a,hertz,rate)=>{const k=1-Math.exp(-2*Math.PI*hertz/rate);let y=0;for(let i=0;i<a.length;i++){y+=k*(a[i]-y);a[i]-=y;}return a;};
const made=new Map();
// Left and right, each with the energy of 1: a voice comes back as loud as it went in, before ROOM_LEVEL.
export function roomResponse(rate){
  if(made.has(rate))return made.get(rate);
  const {size,speaker,ear,head,panel,early,dies,seconds,sound}=ROOM,length=Math.ceil(seconds*rate),reach=early*sound+Math.hypot(...speaker.map((v,k)=>v-ear[k]));
  let seed=7;const noise=()=>{seed=seed*16807%2147483647;return seed/1073741823.5-1;};
  const sides=[-1,1].map(side=>{
    const at=[ear[0]+side*head,ear[1],ear[2]],direct=Math.hypot(...speaker.map((v,k)=>v-at[k]));
    // Every bounce takes more of the treble: images are gathered by how many they have behind them.
    const rounds=[[2,9000],[5,6000],[9,4200],[Infinity,3000]].map(([most,hertz])=>({most,hertz,a:new Float32Array(length)}));
    const n=size.map(s=>Math.ceil(reach/(2*s)));
    for(let x=-n[0];x<=n[0];x++)for(let y=-n[1];y<=n[1];y++)for(let z=-n[2];z<=n[2];z++)for(let m=0;m<8;m++){
      const flip=[m&1,m>>1&1,m>>2&1],cell=[x,y,z],bounces=cell.reduce((sum,c,k)=>sum+Math.abs(c-flip[k])+Math.abs(c),0);
      if(!bounces)continue;
      const far=Math.hypot(...cell.map((c,k)=>(flip[k]?-1:1)*speaker[k]+2*c*size[k]-at[k])),late=(far-direct)/sound*rate,i=Math.floor(late);
      if(late<0||late>=early*rate)continue;
      const loud=panel**bounces*direct/far,{a}=rounds.find(r=>bounces<=r.most);
      a[i]+=loud*(1-late+i);if(i+1<length)a[i+1]+=loud*(late-i);
    }
    const out=new Float32Array(length);
    for(const {hertz,a}of rounds)dull(a,hertz,rate).forEach((v,i)=>out[i]+=v);
    // The tail takes over where the images thin out, as loud as they have become.
    const from=Math.floor(.07*rate),upto=Math.floor(early*rate);let level=0;for(let i=from;i<upto;i++)level+=out[i]**2;level=Math.sqrt(level/(upto-from));
    const tail=dull(Float32Array.from({length},noise),3200,rate);let own=0;for(const v of tail)own+=v*v;own=Math.sqrt(own/length);
    for(let i=from;i<length;i++){const t=i/rate,come=Math.min(1,(i-from)/(upto-from));out[i]=out[i]*(i<upto?1-.5*come:0)+tail[i]/own*level*come*Math.exp(-6.9*(t-.09)/dies);}
    for(let i=0;i<.03*rate;i++)out[length-1-i]*=i/(.03*rate);
    thin(out,170,rate); // (no rumble under the voice)
    let energy=0;for(const v of out)energy+=v*v;
    return out.map(v=>v/Math.sqrt(energy));
  });
  made.set(rate,sides);return sides;
}
// null where the browser has no convolver: the voices are then heard as they are.
export function createCabinRoom(context,destination,level=ROOM_LEVEL){
  if(!context?.createConvolver||!destination)return null;
  const sides=roomResponse(context.sampleRate),buffer=context.createBuffer(2,sides[0].length,context.sampleRate),room=context.createConvolver(),wet=context.createGain();
  sides.forEach((side,k)=>buffer.copyToChannel(side,k));
  room.normalize=false;room.buffer=buffer;wet.gain.value=level;room.connect(wet);wet.connect(destination);
  return{
    // A voice of CabinAudio.play: it fades and stops as before, and the room rings on by itself.
    hear(voice){(voice?.pan??voice?.gain)?.connect?.(room);return voice;},
    close(){room.disconnect();wet.disconnect();}
  };
}
