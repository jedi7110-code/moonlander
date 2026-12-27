// Measures the trial cat in every action, in the page: open lucy-ginger-study.html and run
//   (await import('/obs/@fs/ABSOLUTE/PATH/studies/lucy-ginger/measure.js')).measure(study)
// Millimetres on board, degrees a second. Planted: the driver's paw lies still on the (moving) floor.
export function measure(study,actions,{dt=1/60,skin=6}={}){
  const {THREE,trials,today}=study,cat=trials[2],size=cat.root.scale.x,{bones,skeleton}=cat.rig,names=Object.keys(bones),led=names.filter(n=>!/^(palm|neck)/.test(n)),V=THREE.Vector3,out={};
  const paws=['paw3_L','paw3_R','feet_L','feet_R'],shapes=cat.skins.map(s=>s.geometry),u=new V(),p=new V(),q=new V();
  const mats=()=>skeleton.bones.map((b,k)=>new THREE.Matrix4().compose(b.position,b.quaternion,new V(1,1,1)).multiply(skeleton.boneInverses[k]));
  // Every third point of the skin, as it is drawn: how low it goes.
  const lowest=steps=>{const m=mats();let low=9,who='';shapes.forEach((g,i)=>{const {position:a,skinIndex:si,skinWeight:sw}=g.attributes,mo=g.morphAttributes.position,w=cat.skins[i].morphTargetInfluences;
    for(let v=0;v<a.count;v+=3){p.fromBufferAttribute(a,v);mo.forEach((s,k)=>{if(w[k])p.addScaledVector(u.fromBufferAttribute(s,v),w[k]);});q.set(0,0,0);for(let k=0;k<4;k++){const x=sw.getComponent(v,k);if(x)q.addScaledVector(u.copy(p).applyMatrix4(m[si.getComponent(v,k)]),x);}q.multiplyScalar(size).applyQuaternion(cat.root.quaternion);const h=steps?-study.inside(q.x+cat.root.position.x,q.y+cat.root.position.y):q.y+cat.root.position.y;if(h<low){low=h;who=skeleton.bones[si.getX(v)].name;}}});return [(low-cat.floor*size)*1000,who];};
  for(const [name,seconds,after=2.5] of actions){
    study.play('立つ',9);const steps=name.startsWith('階段');
    const slips=[],r={slip:0,slipAt:'',low:9,lowAt:'',high:-99,spin:0,spinAt:'',jump:0,jumpAt:'',over:0,leadSpin:0,leadJump:0};let last=null,n=0,moved=study.distance;
    const each=(t,o)=>{
      const s=o.driver,here={q:names.map(b=>bones[b].quaternion.clone()),p:names.map(b=>bones[b].position.clone().multiplyScalar(size)),paw:paws.map(b=>s[b].p.clone()),lq:led.map(b=>s[b].q.clone()),lp:led.map(b=>s[b].p.clone())},root=new THREE.Matrix4().compose(cat.root.position,cat.root.quaternion,new V(1,1,1)),dist=study.distance;
      here.world=paws.map(b=>bones[b].position.clone().multiplyScalar(size).applyMatrix4(root).add(new V(0,0,dist)));here.lead=paws.map(b=>s[b].p.clone().applyMatrix4(root).add(new V(0,0,dist)));
      r.over=Math.max(r.over,o.over*size*1000);
      if(last){
        paws.forEach((b,i)=>{const lead=here.lead[i].distanceTo(last.lead[i])*1000,own=here.world[i].distanceTo(last.world[i])*1000;if(lead<.35&&!o.seat&&!o.lie&&!o.side){slips.push(own);if(own>r.slip){r.slip=own;r.slipAt=b+'@'+t.toFixed(2);}}});
        names.forEach((b,i)=>{const w=here.q[i].angleTo(last.q[i])*180/Math.PI/dt;if(w>r.spin){r.spin=w;r.spinAt=b+'@'+t.toFixed(2);}
          if(last.v){const a=here.p[i].clone().sub(last.p[i]).sub(last.v[i]).length()*1000;if(a>r.jump){r.jump=a;r.jumpAt=b+'@'+t.toFixed(2);}}});
        led.forEach((b,i)=>{r.leadSpin=Math.max(r.leadSpin,here.lq[i].angleTo(last.lq[i])*180/Math.PI/dt);if(last.lv)r.leadJump=Math.max(r.leadJump,here.lp[i].clone().sub(last.lp[i]).sub(last.lv[i]).length()*1000);});
        here.lv=here.lp.map((v,i)=>v.clone().sub(last.lp[i]));here.v=here.p.map((v,i)=>v.clone().sub(last.p[i]));
      }
      if(n++%skin===0){const [l,who]=lowest(steps);if(l<r.low){r.low=l;r.lowAt=who+'@'+t.toFixed(2);}r.high=Math.max(r.high,l);}
      last=here;
    };
    study.play(name,seconds,each,dt);let t0=seconds;if(after)study.play('立つ',after,(t,o)=>each(t0+t,o),dt);
    slips.sort((a,b)=>a-b);
    out[name]=`足の滑り 中央値${(slips[slips.length>>1]??0).toFixed(2)} 95%${(slips[slips.length*.95|0]??0).toFixed(2)} 最大${r.slip.toFixed(1)}(${r.slipAt}) | 最低点 ${r.low.toFixed(1)}(${r.lowAt})〜${r.high.toFixed(1)} | 最大角速度 ${r.spin.toFixed(0)}(${r.spinAt}、お手本 ${r.leadSpin.toFixed(0)}) | 位置の跳ね ${r.jump.toFixed(1)}(${r.jumpAt}、お手本 ${r.leadJump.toFixed(1)}) | 届かない量 ${r.over.toFixed(1)}`;
  }
  return out;
}
// The stairs, paw by paw, against the plan of the gait: how far a standing paw hovers over its tread or sinks in, and how
// far the point it rolls on wanders (mm on board); how fast her joints turn; how the trunk rides.
export function stairs(study,name,seconds=11){
  const {THREE,trials}=study,cat=trials[2],size=cat.root.scale.x,{bones}=cat.rig,V=THREE.Vector3,out={hover:0,sink:0,wander:0,over:0,spin:0,lift:0,tilt:0},at={},last={};
  const SOLE={paw3_:[[0,-.0076,.0177],[0,-.0076,-.004]],feet_:[[0,-.0063,.024],[0,-.0063,-.004]]};let before=null;
  study.play('立つ',3);study.play(name,seconds,(t,o)=>{
    if(!o.plan||o.plan.weight<1)return;
    const note=(k,v,w)=>{if(v>out[k]){out[k]=v;at[k]=w+'@'+t.toFixed(2);}};
    for(const f of o.plan.feet){
      const n=(f.leg.rear?'feet_':'paw3_')+(f.leg.side>0?'L':'R'),b=bones[n],pts=SOLE[n.slice(0,5)].map(p=>new V(...p).applyQuaternion(b.quaternion).add(b.position).multiplyScalar(size).applyQuaternion(cat.root.quaternion).add(cat.root.position));
      if(f.planted&&f.stance<.88){const low=(Math.min(...pts.map(p=>p.y))-f.y)*1000;note('hover',low,n);note('sink',-low,n);if(last[n]&&f.stance>.03)note('wander',Math.hypot(pts[0].x-last[n].x,pts[0].z-last[n].z)*1000,n);last[n]=pts[0];}else last[n]=null;
    }
    note('over',o.over*size*1000,'');
    const now={q:Object.fromEntries(Object.entries(bones).map(([k,b])=>[k,b.quaternion.clone()])),y:bones.pelvis.position.y*size+cat.root.position.y,a:Math.asin(new V(0,0,1).applyQuaternion(bones['Bone.001'].quaternion).y)*180/Math.PI};
    if(before){for(const k in now.q)if(/paw|leg|feet/.test(k))note('spin',now.q[k].angleTo(before.q[k])*180/Math.PI*60,k);const v=now.y-before.y;if(before.v!==undefined)note('lift',Math.abs(v-before.v)*1000,'');now.v=v;note('tilt',Math.abs(now.a-before.a),'');}
    before=now;
  });
  return name+' 着いた足の浮き '+[['hover','浮き'],['sink','沈み'],['wander','ずれ/コマ'],['over','届かない量'],['spin','関節の速さ'],['lift','腰の上下のむら/コマ'],['tilt','背の傾きの変化/コマ']].map(([k,l])=>l+' '+out[k].toFixed(1)+'('+(at[k]??'')+')').join(' | ');
}
