export function relaxMiloHand({fingers,thumb,side}){
  for(const [i,finger] of fingers.entries()){
    // The thumb is on opposite sides of the left/right finger arrays.
    const rank=side<0?3-i:i;
    // Open the proximal segment; concentrate the relaxed bend at the PIP joint.
    finger.rotation.set([-.08,-.07,-.06,-.05][rank],0,0);
    finger.userData.links[0].rotation.set([.24,.28,.32,.36][rank],0,0);
    finger.userData.links[1].rotation.set([.02,.025,.03,.035][rank],0,0);
  }
  thumb.rotation.set(.16,0,side*.10);
  thumb.userData.ip.rotation.set(.28,0,0);
}
// On the thigh. The bend itself is in the shape laid over it (LAP_HAND, held-hand.js), which comes on as the joints get
// here: weight carries them over from wherever they are. (Apart from a hand with its joints at nought, so that no other gets it.)
const LAID={finger:[.14,.10,.06],thumb:[-.10,.08,0]};
export function layMiloHand({fingers,thumb,side},weight=1){
  const to=(rotation,key,value)=>{rotation[key]+=(value-rotation[key])*weight;};
  for(const finger of fingers)[finger,...finger.userData.links].forEach((joint,i)=>to(joint.rotation,'x',LAID.finger[i]));
  to(thumb.rotation,'x',LAID.thumb[0]);to(thumb.rotation,'z',side*LAID.thumb[1]);to(thumb.userData.ip.rotation,'x',LAID.thumb[2]);
}
