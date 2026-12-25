// Stills for looking at her in the comparison page; the pictures go to the receiver (tests/…/recv.py) as study.send does.
//   const L=(await import('/obs/@fs/ABSOLUTE/PATH/studies/lucy-ginger/look.js')).look(study)
export function look(study){
  const {THREE}=study,cat=study.trials[2],V=THREE.Vector3,canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const still=(who,view,w,h,fur='あり')=>{const c=canvas(w,h);c.getContext('2d').drawImage(study.sheet([typeof view==='function'?['横',who,fur,view]:[view,who,fur]],1,w,h),0,0);return c;};
  const lay=(name,pics,columns)=>{const {width:w,height:h}=pics[0],all=canvas(w*columns,h*Math.ceil(pics.length/columns)),c=all.getContext('2d');pics.forEach((p,i)=>c.drawImage(p,i%columns*w,Math.floor(i/columns)*h));return study.send(name,all);};
  // A camera that keeps one of her bones in the middle: from = way to it, away in metres.
  const near=(bone,from,away=1,fov=12,up=0)=>(c,k)=>{cat.root.updateWorldMatrix(true,true);const t=cat.rig.bones[bone].getWorldPosition(new V());t.y+=up;c.fov=fov;c.position.copy(new V(...from).normalize().multiplyScalar(away).add(t));k.target.copy(t);c.lookAt(t);};
  // Moment by moment through an action, today's Lucy above, the trial below.
  const both=async(name,action,n,step,{view='横',lead=2,w=460,h=330}={})=>{study.play('立つ',.5);study.play(action,lead);const a=[],b=[];for(let i=0;i<n;i++){study.play(action,step);a.push(still('今のルーシー',view,w,h));b.push(still('試作3',view,w,h));}return lay(name,[...a,...b],n);};
  const run=async(name,action,n,step,view,{lead=2,columns=6,w=420,h=360,fur='あり',from='立つ'}={})=>{study.play(from,.5);study.play(action,lead);const a=[];for(let i=0;i<n;i++){study.play(action,step);a.push(still('試作3',view,w,h,fur));}return lay(name,a,columns);};
  // Elbow and wrist: degrees between the bones (180 is straight), and their height over the floor in the model's millimetres.
  const joints=(side='L')=>{const p=['paw1_','palm_','paw2_','paw3_'].map(n=>cat.rig.bones[n+side].position),[s,w,e,b]=p,turn=(a,j,c)=>a.clone().sub(j).angleTo(c.clone().sub(j))*180/Math.PI;return {elbow:Math.round(turn(s,e,w)),wrist:Math.round(turn(e,w,b)),elbowY:Math.round((e.y-cat.floor)*1000),wristY:Math.round((w.y-cat.floor)*1000),pawY:Math.round((b.y-cat.floor)*1000)};};
  return {still,lay,near,both,run,joints,V};
}
