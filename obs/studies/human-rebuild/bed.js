// The way into and out of the bunk, in the cabin: bed.film(name, phase, ages, view)
const C=await import('/obs/@fs/Users/abedaisuke/Documents/site/moon/obs/studies/crew-figures/cabin.js');
const {BunkVisit,BUNK_PHASE_SECONDS}=await import('/obs/obs/bunk-visit.js');const {animateBunk}=await import('/obs/obs/bunk.js');const {animateMilo}=await import('/obs/obs/characters.js');
const {positionX,positionY}=await import('/obs/obs/ship.js');const {FLOORS,getStation}=await import('/obs/obs/layout.js');
export const ready=C.ready;const at=getStation('bunk');
export function visitAt(phase,age){const v=new BunkVisit();v.startYaw=0;for(let i=0;i<40&&v.phase!==phase;i++){if(v.phase==='sleeping')v.requestExit();else v.update(BUNK_PHASE_SECONDS[v.phase]);}v.age=age;return v;}
export async function film(name,phase,ages,{from=[1.5,1.7,3.6],to=[.15,.75,.6],fov=30,width=400,height=360,row=6}={}){
  await C.ready;const {view}=C,x=positionX(at.x),deck=positionY(FLOORS[at.floor].y),shots=[];
  for(const age of ages){
    const visit=visitAt(phase,age),pose=visit.pose;animateBunk(view.ship.bunk,pose);const m=view.milo;m.userData.berth=view.ship.bunk.origin.value;m.position.set(x,deck,pose.depth);
    animateMilo(m,{moving:false,facing:1,climbing:false,action:'bunk',time:age,dt:1/60,bunkVisit:visit});m.position.x=x;m.position.y=deck;m.position.z=pose.depth;m.updateMatrixWorld(true);
    const dy=deck-C.deck;shots.push(C.shoot({from:[x+from[0],dy+from[1],from[2]],to:[x+to[0],dy+to[1],to[2]],fov,width,height}));
  }
  const rows=Math.ceil(shots.length/row),c=document.createElement('canvas');c.width=width*row;c.height=height*rows;const g=c.getContext('2d');g.font='20px sans-serif';
  shots.forEach((s,i)=>{const X=i%row*width,Y=Math.floor(i/row)*height;g.drawImage(s,X,Y);g.fillStyle='#fff';g.fillText(ages[i].toFixed(1),X+8,Y+24);});return C.send(name,c);
}
