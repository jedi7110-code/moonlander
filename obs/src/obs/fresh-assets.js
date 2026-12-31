// A file of the cabin keeps its name when what is in it changes, and paxcreation.com lets browsers keep pictures for a month:
// whoever had been there before saw the new face of Milo in the colours of the old one (2026-12-31). So each is asked for by
// its name and by what is in it (`?v=`, worked out as the site is built: vite.config.js). Nothing is added while developing.
const VERSIONS=typeof __ASSET_VERSIONS__==='undefined'?{}:__ASSET_VERSIONS__;
const BASE=import.meta.env?.BASE_URL??'/obs/';
export function fresh(url,versions=VERSIONS,base=BASE){
  if(typeof url!=='string'||url.includes('?'))return url;
  const at=url.indexOf(base+'assets/'),version=at<0?null:versions[url.slice(at+base.length)];
  return version?`${url}?v=${version}`:url;
}
// Every fetch() of the page goes by it; three's own loaders by fresh-loaders.js.
const plain=globalThis.fetch;
if(plain&&Object.keys(VERSIONS).length)globalThis.fetch=(what,...options)=>plain.call(globalThis,fresh(what),...options);
