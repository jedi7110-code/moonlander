import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {Box3,Mesh,MeshBasicMaterial,DoubleSide,Raycaster,Vector3} from 'three';
import {triangleSubset} from '../src/obs/triangle-subset.js';
import {blinkAt,gazeAt,updateCrewFace} from '../src/obs/crew-face.js';
import {MILO_HEAD_FORWARD} from '../src/obs/head.js';
import {crewHead,crewHeadData} from './support/head.js';

// Depths below are the scan's own; the skull has been moved this far since.
const SET=MILO_HEAD_FORWARD/.055;
const MEN=['milo','curtis'],v=(x,y,z)=>new Vector3(x,y,z);
// The skin as it is with a shape taken so far.
function posed(mesh,influences){
  const {position}=mesh.geometry.attributes,shapes=mesh.geometry.morphAttributes.position,geometry=mesh.geometry.clone();geometry.morphAttributes={};
  const p=geometry.attributes.position.array=position.array.slice();
  influences.forEach((w,k)=>{if(w)for(let i=0;i<p.length;i++)p[i]+=shapes[k].array[i]*w;});
  geometry.computeBoundingSphere();geometry.computeBoundingBox();return new Mesh(geometry,new MeshBasicMaterial({side:DoubleSide}));
}
const seen=(skin,eye,from)=>{
  eye.updateMatrixWorld(true);const ray=new Raycaster(from.clone(),v(0,0,-1)),lid=ray.intersectObject(skin)[0],ball=ray.intersectObject(eye)[0];
  return Boolean(ball&&(!lid||ball.distance<lid.distance));
};

for(const who of MEN){
  test(`${who}: the head is a finite, whole surface of human size`,()=>{
    const head=crewHead(who),{face}=head.userData,{position,normal,uv,headRestPosition}=face.geometry.attributes;
    for(const a of [position,normal,uv])assert.ok(a.array.every(Number.isFinite));
    assert.deepEqual(headRestPosition.array,position.array);
    const skull=new Box3();for(let i=0;i<position.count;i++)if(position.getY(i)>-.70)skull.expandByPoint(v().fromBufferAttribute(position,i));
    const size=skull.getSize(v()).multiplyScalar(55);
    assert.ok(size.y>232&&size.y<258,`${size.y.toFixed()} mm from chin to crown`);
    assert.ok(size.x>165&&size.x<205,`${size.x.toFixed()} mm across the ears`);
    assert.ok(Math.abs(skull.min.x+skull.max.x)<.25,'centred on the neck');
    for(let i=0;i<normal.count;i++)assert.ok(Math.abs(v().fromBufferAttribute(normal,i).length()-1)<.01);
  });
  test(`${who}: the lids leave the iris in view, and a blink covers the whole eye`,()=>{
    const head=crewHead(who),{face,eyes}=head.userData;
    for(const eye of eyes){
      eye.parent.remove(eye);const {radius}=crewHeadData(who).eyes[0],c=eye.position,near=new Box3(v(c.x-.5,c.y-.5,c.z-.1),v(c.x+.5,c.y+.5,9)),round=mesh=>{mesh.geometry=triangleSubset(mesh.geometry,near);return mesh;};
      const open=round(posed(face,[0,0])),shut=round(posed(face,[1,0]));
      let white=0,iris=0;
      for(let a=-1;a<=1.001;a+=.08)for(let b=-1;b<=1.001;b+=.08){
        const at=eye.position.clone().add(v(a*radius*1.4,b*radius*1.4,3));
        if(seen(open,eye,at)){white++;if(Math.hypot(a,b)*1.4<eye.userData.iris)iris++;}
        assert.ok(!seen(shut,eye,at),`the shut lid leaves a gap at ${a.toFixed(2)}, ${b.toFixed(2)}`);
      }
      assert.ok(iris>24&&white>iris*1.4,`${iris} places of the iris and ${white} of the eye are in view`);
      assert.ok(seen(open,eye,eye.position.clone().add(v(0,0,3))),'he can see straight ahead');
      // Half way through, the lid does not dip into the ball.
      const half=posed(face,[.5,0]),p=half.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        if(face.geometry.attributes.wet.getX(i)>0)continue;
        const d=v().fromBufferAttribute(p,i).sub(eye.position);if(d.z>.05&&d.length()<radius*1.6)assert.ok(d.length()>radius*.99,'lid skin inside the eyeball');
      }
    }
  });
  test(`${who}: opening the mouth moves the jaw and leaves the upper face alone`,()=>{
    const head=crewHead(who),{face,mouth}=head.userData,{position}=face.geometry.attributes,jaw=face.geometry.morphAttributes.position[1];
    let lower=0;
    for(let i=0;i<position.count;i++){
      const move=v().fromBufferAttribute(jaw,i).length()*55;
      if(position.getY(i)>(position.getZ(i)>1.15+SET&&Math.abs(position.getX(i))<.75?1.05:1.45))assert.ok(move<.02,'the nose, eyes and skull hold still');
      if(position.getY(i)<.1&&position.getY(i)>-.5&&position.getZ(i)>1.75+SET){assert.ok(move>8&&move<26,`chin moves ${move} mm`);lower++;}
    }
    assert.ok(lower>40);
    const front=new Raycaster(v(0,mouth.y/.055,8),v(0,0,-1)).intersectObject(posed(face,[0,0]))[0].point;
    assert.ok(front.distanceTo(mouth.clone().multiplyScalar(1/.055))<.12,'cups and spoons are brought to the lips themselves');
    head.userData.setMouthMotion(.6,0);assert.ok(head.getObjectByName('Crew teeth').visible);
    head.userData.setMouthMotion(0,0);assert.ok(!head.getObjectByName('Crew teeth').visible);assert.equal(face.morphTargetInfluences[1],0);
  });
}
test('seen from the side the chin stays behind the lips',()=>{
  for(const who of MEN){
    const {face,mouth}=crewHead(who).userData,p=face.geometry.attributes.position,lip=mouth.y/.055;let chin=-9,lower=-9;
    for(let i=0;i<p.count;i++){if(Math.abs(p.getX(i))>.12)continue;const down=lip-p.getY(i);if(down>.04&&down<.26)lower=Math.max(lower,p.getZ(i));if(down>.42&&down<1.1)chin=Math.max(chin,p.getZ(i));}
    assert.ok((lower-chin)*55>4,`${who}: the chin is ${((lower-chin)*55).toFixed(1)} mm behind the lower lip`);
  }
});
test('looked at from the side and from below, the eyes have no gap into the head',()=>{
  // (cheeks, nose and brow stay in: a look from below passes them)
  for(const who of MEN){
    const {face,eyes}=crewHead(who).userData,ray=new Raycaster(),hits=[];let through=0,rays=0;
    for(const eye of eyes){
      eye.parent?.remove(eye);const c=eye.position,skin=posed(face,[0,0]);skin.geometry=triangleSubset(skin.geometry,new Box3(v(-3,c.y-2.6,c.z-.5),v(3,c.y+.9,9)));eye.updateMatrixWorld(true);
      for(const yaw of [-1.1,-.6,0,.6,1.1])for(const pitch of [-.45,0,.45]){
        const way=v(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)),across=v(0,1,0).cross(way).normalize(),up=way.clone().cross(across);
        for(let a=-.24;a<=.241;a+=.06)for(let b=-.10;b<=.101;b+=.04){
          ray.set(c.clone().addScaledVector(way,4).addScaledVector(across,a).addScaledVector(up,b),way.clone().negate());hits.length=0;ray.intersectObjects([skin,eye],false,hits);
          if(!hits.length)continue;rays++;const [first]=hits;if(first.object===skin&&first.face.normal.dot(ray.ray.direction)>.02)through++;
        }
      }
    }
    assert.ok(rays>600&&through/rays<.004,`${who}: ${through} of ${rays} looks go in behind a lid`);
  }
});
// The user, 2026-12-30: "the nose is lopsided after all", and of the two halves, "match it to the left".
test('Milo\'s nose is the same on both sides and has the round tip it was given',()=>{
  const {face}=crewHead('milo').userData,eye=crewHeadData('milo').eyes[0].centre,skin=posed(face,[0,0]),ray=new Raycaster(),MM=1/55;
  skin.geometry=triangleSubset(skin.geometry,new Box3(v(-26*MM,eye[1]-56*MM,eye[2]-12*MM),v(26*MM,eye[1]+4*MM,9)));
  const ahead=(x,y)=>{ray.set(v(x*MM,eye[1]+y*MM,9),v(0,0,-1));const [hit]=ray.intersectObject(skin);return hit?hit.point.z/MM:null;};
  const under=(x,z)=>{ray.set(v(x*MM,eye[1]-52*MM,z*MM),v(0,1,0));const [hit]=ray.intersectObject(skin);return hit?hit.point.y/MM-eye[1]/MM:null;};
  let tip=null;for(let y=-34;y<=-18;y+=.5){const z=ahead(0,y);if(!tip||z>tip.z)tip={y,z};}
  // seen from in front and from below, one half against the other (not at an edge, where a hair's breadth is a step,
  // nor up inside the nostrils)
  const off=[];
  for(let y=-10;y>=-38;y-=2)for(let x=1.5;x<=15;x+=1.5){const a=ahead(x,y),b=ahead(-x,y);if(Math.abs(ahead(x+.5,y)-ahead(x-.5,y))<1.5)off.push(Math.abs(a-b));}
  for(let z=tip.z-20;z<=tip.z-2;z+=2)for(let x=1;x<=10;x+=1){const a=under(x,z),b=under(-x,z),roof=tip.y-.45*(tip.z-z);if(a!==null&&b!==null&&Math.max(a,b)<roof&&Math.abs(under(x+.5,z)-under(x-.5,z))<1.5)off.push(Math.abs(a-b));}
  off.sort((a,b)=>a-b);assert.ok(off.length>120,`${off.length} places`);
  assert.ok(off[Math.floor(off.length*.9)]<.35&&off.at(-1)<1,`90% within ${off[Math.floor(off.length*.9)].toFixed(2)} mm, the worst ${off.at(-1).toFixed(2)}`);
  const width=back=>[1,-1].map(s=>{let x=0;while(x<20&&ahead(s*x,tip.y)>tip.z-back)x+=.1;return x;});
  for(const [back,least,most]of [[1,4.2,6],[3,6.4,8.4]])for(const x of width(back))assert.ok(x>least&&x<most,`${back} mm behind the tip it is ${width(back).map(x=>x.toFixed(1))} mm to either side`);
});
test('the two men do not share a face',()=>{
  const across=who=>{const p=crewHead(who).userData.face.geometry.attributes.position,out={nose:0,mouth:0};for(let i=0;i<p.count;i++){const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)-SET+.4545;if(y>.78&&y<.95&&z>2.45)out.nose=Math.max(out.nose,x);if(z>2.72)out.mouth++;}return out;};
  assert.ok(across('curtis').nose>across('milo').nose*1.08,'Curtis has the broader nose');
  const p=crewHead('milo').userData.face.geometry.attributes.position.array,q=crewHead('curtis').userData.face.geometry.attributes.position.array;
  let far=0;for(let i=0;i<Math.min(p.length,q.length);i++)far=Math.max(far,Math.abs(p[i]-q[i]));assert.ok(far*55>8);
});
test('hair and beard grow from fixed roots, stay out of the head, and the beard keeps clear of eyes and lips',()=>{
  const head=crewHead('milo'),{face}=head.userData,hair=head.getObjectByName('Crew hair'),beard=head.getObjectByName('Crew beard');
  const path=({grown,path},n,m)=>[path,grown].map(a=>{const out=[];for(let i=0;i<n;i++){let l=0;for(let k=1;k<m;k++){const b=(i*m+k)*3;l+=Math.hypot(a[b]-a[b-3],a[b+1]-a[b-2],a[b+2]-a[b-1]);}out.push(l*55);}return out;});
  for(const [name,least,most]of [['hair',35,105],['beard',4,24]]){
    const part=crewHeadData('milo').meshes[name],n=part.shade.length,m=part.path.length/3/n,[fresh,later]=path(part,n,m);
    for(let i=0;i<n;i++){
      assert.ok(Math.hypot(...[0,1,2].map(k=>part.path[i*m*3+k]-part.grown[i*m*3+k]))*55<1.2,'a hair does not leave its root');
      assert.ok(later[i]>fresh[i],'every lock gets longer');
    }
    const mean=later.reduce((a,b)=>a+b)/n;assert.ok(mean>least&&mean<most,`${name} ${mean.toFixed()} mm after fifteen days`);
  }
  const {position:skin,normal}=face.geometry.attributes;
  const above=p=>{let near=Infinity,at=0;for(let i=0;i<skin.count;i++){const d=(skin.getX(i)-p.x)**2+(skin.getY(i)-p.y)**2+(skin.getZ(i)-p.z)**2;if(d<near){near=d;at=i;}}return p.clone().sub(v().fromBufferAttribute(skin,at)).dot(v().fromBufferAttribute(normal,at));};
  for(const [mesh,grown]of [[hair,0],[hair,1],[beard,0],[beard,1]]){
    const {position}=mesh.geometry.attributes,far=mesh.geometry.morphAttributes.position[0];let buried=0,count=0;
    for(let i=0;i<position.count;i+=mesh===beard?7:173){ // (few of the beard's points are near the lips)
      const p=v().fromBufferAttribute(position,i).addScaledVector(v().fromBufferAttribute(far,i),grown);
      if(mesh===beard){
        assert.ok(p.y<1.55&&Math.hypot(Math.abs(p.x)-.95,p.y-1.69,p.z-1.74-SET)>.45,'no beard near the eyes'); // (25 mm from the outer corner)
        if(Math.abs(p.x)<.28&&p.z>1.95+SET)assert.ok(!(p.y>.30&&p.y<.44),'the lips stay clear');
      }
      if(above(p)<-.05)buried++;count++;
    }
    assert.ok(buried/count<.06,`${buried} of ${count} points of the ${mesh.name} lie under the skin`);
  }
});
test('the beard goes with the jaw: no hair is left hanging in an open mouth',()=>{
  const head=crewHead('milo'),beard=head.getObjectByName('Crew beard'),{face}=head.userData;head.userData.setMouthMotion(1,0);
  assert.equal(beard.morphTargetInfluences[1],1);
  const {position:skin}=face.geometry.attributes,drop=face.geometry.morphAttributes.position[1],{position}=beard.geometry.attributes,move=beard.geometry.morphAttributes.position[1],m=crewHeadData('milo').meshes.beard.path.length/3/crewHeadData('milo').meshes.beard.shade.length;
  // The skin by its root, within 4 mm: at the corner of the mouth the nearest point may belong to the other lip.
  let checked=0,sum=0;
  for(let i=0;i<position.count;i+=m*2*61){
    const p=v().fromBufferAttribute(position,i),own=v().fromBufferAttribute(move,i);let best=Infinity;
    for(let k=0;k<skin.count;k++)if(((skin.getX(k)-p.x)**2+(skin.getY(k)-p.y)**2+(skin.getZ(k)-p.z)**2)*55*55<16)best=Math.min(best,own.distanceTo(v().fromBufferAttribute(drop,k))*55);
    if(best===Infinity)continue;assert.ok(best<2.5,`a hair moves ${best.toFixed(1)} mm otherwise than the skin it stands on`);checked++;sum+=best;
  }
  assert.ok(checked>90&&sum/checked<.6,`${(sum/checked).toFixed(2)} mm off on the average`);head.userData.setMouthMotion(0,0);
});
test('growth runs both ways; Milo keeps a short beard when he is trimmed, and Curtis keeps his',()=>{
  const {userData:milo}=crewHead('milo'),head=crewHead('milo'),beard=head.getObjectByName('Crew beard'),hair=head.getObjectByName('Crew hair');
  assert.equal(milo.growth.hair,0);assert.equal(beard.visible,true);
  const shadow=()=>head.userData.face.material.userData.stubble.value,kept=shadow();assert.ok(kept>.2&&kept<.7,'skin under a short beard is shaded, less than under a long one');
  head.userData.setGrowth(.6,.8);assert.equal(hair.morphTargetInfluences[0],.6);assert.equal(beard.morphTargetInfluences[0],.8);assert.ok(shadow()>kept&&shadow()<1);
  head.userData.setGrowth(0,0);assert.equal(beard.visible,true);assert.equal(beard.morphTargetInfluences[0],0);assert.equal(shadow(),kept);
  const curtis=crewHead('curtis');curtis.userData.setGrowth(0,0);
  assert.equal(curtis.getObjectByName('Crew beard').visible,true);assert.equal(curtis.userData.face.material.userData.stubble.value,1);
});
test('the pictures are there and the pair stays light enough to load',async()=>{
  let total=0;
  for(const who of MEN)for(const file of [`${who}.bin`,`${who}-colour.webp`,`${who}-normal.webp`,`${who}-orm.webp`])total+=(await stat(new URL(`../public/assets/obs/crew/${file}`,import.meta.url))).size;
  assert.ok(total<6.5e6,`${(total/1e6).toFixed(1)} MB`);
  assert.match(await readFile(new URL('../public/assets/obs/crew/ATTRIBUTION.txt',import.meta.url),'utf8'),/Lee Perry-Smith[\s\S]*Creative Commons Attribution 3\.0/);
});
test('he blinks like a person at rest, his eyes move in small jumps, and they stay shut in his sleep',()=>{
  let blinks=0,shut=0,last=0,moving=0,previous=gazeAt(0);const dt=1/60,minutes=5;
  for(let t=0;t<minutes*60;t+=dt){
    const b=blinkAt(t);if(b>.5&&last<=.5)blinks++;if(b>.5)shut++;last=b;
    const gaze=gazeAt(t);assert.ok(Math.hypot(...gaze)<.14);if(Math.hypot(gaze[0]-previous[0],gaze[1]-previous[1])>1e-4)moving++;previous=gaze;
  }
  assert.ok(blinks/minutes>12&&blinks/minutes<24,`${blinks/minutes} blinks a minute`);
  assert.ok(shut*dt/blinks>.08&&shut*dt/blinks<.4,'a blink is over in a moment');
  assert.ok(moving*dt/(minutes*60)<.12,'his eyes rest most of the time');
  const head=crewHead('milo'),root={userData:{head}};
  updateCrewFace(root,4,1);assert.equal(head.userData.face.morphTargetInfluences[0],1);
  for(let t=0;t<9;t+=.05){updateCrewFace(root,t);if(blinkAt(t)===0)assert.equal(head.userData.face.morphTargetInfluences[0],0);}
});
