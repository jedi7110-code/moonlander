// Which Lucy the ship shows. 'fur' is the body rebuilt in studies/lucy-fur,
// 'toon' the first model with its ink outline. Both share rig, clips and
// routine, so this one word (or ?cat=toon in the address) brings her back.
export const LUCY_LOOK='fur';
const LOOKS=['fur','toon'];
export function lucyLook(search=globalThis.location?.search??''){
  const asked=new URLSearchParams(search).get('cat');
  return LOOKS.includes(asked)?asked:LUCY_LOOK;
}
