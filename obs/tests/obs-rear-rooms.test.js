import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,DoubleSide,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {REAR_ROOM_GATES,FLOOR_Y} from '../src/obs/ship.js';
import {createRearRoomFurnishings} from '../src/obs/rear-room-furnishings.js';
import {createMilo} from '../src/obs/characters.js';

test('work-shirt seams frame the pocket instead of stacking filled panels beneath it',()=>{
  const material=new MeshStandardMaterial(),m=new Proxy({},{get:()=>material});
  const room=createRearRoomFurnishings(m,REAR_ROOM_GATES[1]),shirt=room.getObjectByName('Hanging work shirt');room.updateMatrixWorld(true);
  const seams=shirt.getObjectsByProperty('name','Work shirt pocket seam'),pockets=shirt.getObjectsByProperty('name','Work shirt chest pocket'),flaps=shirt.getObjectsByProperty('name','Work shirt pocket flap');
  assert.equal(pockets.length,2);
  for(let i=0;i<2;i++){
    const x=(i===0?-1:1)*.046;
    const point=shirt.localToWorld(new Vector3(x,1.27,.15)),ray=new Raycaster(point,new Vector3(0,0,-1));
    assert.equal(ray.intersectObject(seams[i],false).length,0,'no hidden seam face under the pocket centre');
    assert.ok(ray.intersectObject(pockets[i],false).length>0,'the pocket remains solid');
    const seam=new Box3().setFromObject(seams[i]),pocket=new Box3().setFromObject(pockets[i]),flap=new Box3().setFromObject(flaps[i]);
    assert.ok(Math.abs(seam.max.z-pocket.max.z)<1e-7,'border and pocket join flush');
    assert.ok(flap.min.z-pocket.max.z>.0039,'flap clears the pocket and its outlines');
    assert.ok(pocket.min.z-new Box3().setFromBufferAttribute(shirt.geometry.attributes.position).max.z-shirt.getWorldPosition(new Vector3()).z>.003,'pocket clears the base fabric');
  }
  room.traverse(mesh=>mesh.geometry?.dispose());material.dispose();
});

test('02 has laundry and clothes; 03 has food and household supplies',()=>{
  assert.deepEqual(REAR_ROOM_GATES.map(g=>g.room),['operations','laundry','stores']);
  assert(REAR_ROOM_GATES.every(g=>g.x===REAR_ROOM_GATES[0].x&&g.width===REAR_ROOM_GATES[0].width&&g.height===REAR_ROOM_GATES[0].height),'all entrances have the same size and alignment');
  const material=new MeshStandardMaterial(),m=new Proxy({},{get:()=>material});
  for(const [level,names]of [[1,['Washing machine','Dryer','Open clothes closet','Hanging garment','Folded clothing','Laundry basket']],
    [2,['Food ration case','Preserved food tin','Household detergent','Stored linen','Paper roll','Household supply box']]]){
    const g=REAR_ROOM_GATES[level],room=createRearRoomFurnishings(m,g);
    for(const name of names)assert.ok(room.getObjectByName(name),name);
    const bounds=new Box3().setFromObject(room);
    assert(bounds.min.y>=FLOOR_Y[level]+.1-1e-6&&bounds.max.y<FLOOR_Y[level]+2.3);
    assert(bounds.min.x>=g.x-1.1&&bounds.max.x<=g.x+1.1,'equipment fits inside the rear room');
    assert(bounds.max.z< -3.1,'keep the doorway and approach clear');
    assert(bounds.min.z>g.back,'equipment stays in front of the rear wall');
    if(level===1){
      assert(!room.getObjectByName('Food ration case'));
      assert.equal(room.getObjectByName('Washer rotating clothes').visible,false,'washer starts empty');
      assert.equal(room.getObjectByName('Dryer clothes'),undefined,'unused dryer has no clothes to merge into the static room');
      const load=room.getObjectByName('Washer rotating clothes'),cloth=load.getObjectByName('Crumpled laundry');
      assert.equal(load.children.length,1,'folds share one draw mesh');assert.ok(cloth);
      assert.equal(cloth.geometry.index.count/3,240,'less geometry than the old 300-triangle rounded box');
      assert.equal(cloth.material.side,DoubleSide);assert.equal(cloth.material.vertexColors,true);
      assert.equal(cloth.material.metalness,0);assert.equal(cloth.material.roughness,1);
      const points=cloth.geometry.attributes.position,normals=cloth.geometry.attributes.normal;
      let minZ=Infinity,maxZ=-Infinity;
      for(let i=0;i<points.count;i++){
        const p=new Vector3().fromBufferAttribute(points,i),n=new Vector3().fromBufferAttribute(normals,i);
        assert.ok(p.toArray().every(Number.isFinite));assert.ok(Math.abs(n.length()-1)<1e-5);
        assert.ok(Math.hypot(p.x,p.y)<.205,'the load stays within the opening at every rotation');
        assert.ok(p.z>-.012&&p.z<.04,'folds sit ahead of the dark drum and behind the door rim');
        minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);
      }
      assert.ok(maxZ-minZ>.025,'folds have real depth instead of a flat white panel');
      const shirts=[];room.traverse(o=>{if(['Seamless T-shirt','Hanging sweatshirt','Hanging work shirt'].includes(o.name))shirts.push(new Box3().setFromObject(o));});
      assert.equal(shirts.length,3);
      shirts.sort((a,b)=>a.min.x-b.min.x);
      for(let i=1;i<shirts.length;i++)assert(shirts[i].min.x-shirts[i-1].max.x>.025,'shirts and sleeves have a visible gap, without coplanar overlap');
      room.updateMatrixWorld(true);
      const boots=[];
      room.traverse(o=>{
        if(o.name==='Wardrobe boot')boots.push(o);
        if(o.name!=='Shirt hanger')return;
        const shirt=o.parent.getObjectByName('Seamless T-shirt')??o.parent.getObjectByName('Hanging sweatshirt')??o.parent.getObjectByName('Hanging work shirt');
        for(const tip of o.userData.shoulderContacts){
          const point=o.localToWorld(new Vector3(...tip));
          const hit=new Raycaster(point.clone().add(new Vector3(0,0,.10)),new Vector3(0,0,-1)).intersectObject(shirt)[0];
          assert(hit&&hit.point.z>point.z&&hit.point.z-point.z<.05,'hanger arms sit inside the fabric shoulders, not above a floating shirt');
        }
      });
      assert.equal(boots.length,2);
      const milo=createMilo(m);
      for(const stored of boots){
        const worn=milo.userData.legs.find(leg=>leg.side===stored.userData.side).boot;
        const copy=stored.getObjectByName('Laced combat boot');assert(copy);
        assert.deepEqual(copy.scale.toArray(),worn.scale.toArray(),'no oversized or stretched prop boots');
        assert.equal(copy.children.length,worn.children.length);
        copy.children.forEach((mesh,i)=>{
          const original=worn.children[i];assert.equal(mesh.name,original.name);
          // (on his feet the uppers bend at the ankle and carry their place in their points)
          const shape=o=>{o.updateMatrix();return o.geometry.clone().applyMatrix4(o.matrix).attributes.position.array;},a=shape(mesh),b=shape(original);
          assert.equal(a.length,b.length);assert(a.every((v,k)=>Math.abs(v-b[k])<1e-6),'identical boot shape, soles and laces');
          assert.equal(mesh.material.color.getHex(),original.material.color.getHex());
        });
      }
      milo.traverse(o=>o.geometry?.dispose());
      const bootBounds=boots.map(b=>new Box3().setFromObject(b));
      // A pair put down side by side, turned so that its laces and its outer side show from the front.
      const turn=boots[0].rotation.y,along=new Vector3(Math.sin(turn),0,Math.cos(turn)),across=new Vector3(Math.cos(turn),0,-Math.sin(turn));
      assert.equal(boots[1].rotation.y,turn,'both boots point the same way');assert(Math.abs(turn)>.52&&Math.abs(turn)<1.05,'turned by 30 to 60 degrees');
      const reach=(boot,way)=>{let lo=Infinity,hi=-Infinity;boot.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const d=new Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).dot(way);lo=Math.min(lo,d);hi=Math.max(hi,d);}});return[lo,hi];};
      const [left,right]=[...boots].sort((a,b)=>b.userData.side-a.userData.side),gap=reach(left,across)[0]-reach(right,across)[1];
      assert(gap>.004&&gap<.035,`boots stand close together without touching: ${(gap*1000).toFixed(1)} mm`);
      assert(Math.abs(reach(left,along)[1]-reach(right,along)[1])<.002,'toes level');
      for(const b of bootBounds){
        assert(Math.abs(b.min.y-(g.floor+.11))<1e-6,'soles rest on the room floor');
        assert(b.min.z> -4.39&&b.max.z< -3.5,'boots sit in front of the closet, clear of the doorway');
      }
    }
    else assert(!room.getObjectByName('Washing machine'));
    room.traverse(o=>o.geometry?.dispose());
  }
  material.dispose();
});
