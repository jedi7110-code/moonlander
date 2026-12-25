// Which Lucy the ship shows. 'ginger' is the body of studies/lucy-ginger,
// 'fur' the one rebuilt in studies/lucy-fur, 'toon' the first model with its
// ink outline. All follow the same clips and routine, so this one word (or
// ?cat=fur in the address) brings an earlier one back.
export const LUCY_LOOK='ginger';
const LOOKS=['ginger','fur','toon'];
export function lucyLook(search=globalThis.location?.search??''){
  const asked=new URLSearchParams(search).get('cat');
  return LOOKS.includes(asked)?asked:LUCY_LOOK;
}
