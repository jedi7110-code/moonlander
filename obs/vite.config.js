import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {storyPreview} from './story-preview.js';

// The PAX host denies requests for *.json. Keep the original JSON bytes
// under .bin names there; fetch().json() decodes them independently of MIME.
// Rewrite references before Rollup hashes the chunks, including preloads.
const paxData=['assets/obs/lucy/lucy-approved.json','assets/obs/milo/body.json'];
const paxName=file=>file.replace(/\.json$/,'.bin');
const manifest='assets/obs-manifest.json';
function paxUrls(text){
  for(const file of [...paxData,manifest]){
    const name=file.split('/').at(-1);
    text=text.replaceAll(name,paxName(name));
  }
  return text;
}
const paxAssets={
  name:'pax-cabin-data',
  apply:(_,env)=>env.command==='build'&&env.mode==='pax',
  config:()=>({build:{manifest:paxName(manifest)}}),
  transformIndexHtml:paxUrls,
  renderChunk(code){
    const updated=paxUrls(code);
    return updated===code?null:{code:updated,map:null};
  },
  writeBundle({dir}){
    for(const file of paxData)renameSync(join(dir,file),join(dir,paxName(file)));
  },
};

// What is in each public file, in eight letters, by its path: src/obs/fresh-assets.js asks for it by both.
const publicDir=fileURLToPath(new URL('./public/',import.meta.url));
const versions=()=>Object.fromEntries(readdirSync(join(publicDir,'assets'),{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile()&&!/^\.|\.(md|txt)$/.test(entry.name)).map(entry=>join(entry.parentPath,entry.name)).sort()
  .map(file=>[file.slice(publicDir.length),createHash('sha256').update(readFileSync(file)).digest('hex').slice(0,8)]));
const freshAssets={
  name:'cabin-fresh-assets',
  apply:'build',
  config:()=>({
    define:{__ASSET_VERSIONS__:JSON.stringify(freshAssets.versions=versions())},
    // In the stylesheets before they get their names from what is in them: a browser keeps those for a week.
    css:{postcss:{plugins:[{postcssPlugin:'cabin-fresh-assets',Once:root=>root.walkDecls(line=>{
      line.value=line.value.replace(/(url\(["']?\/)(assets\/[^"')?]+)(?=["']?\))/g,(all,before,path)=>freshAssets.versions[path]?`${before}${path}?v=${freshAssets.versions[path]}`:all);
    })}]}},
  }),
  configResolved(config){freshAssets.base=config.base;},
  // The same names in the pages themselves, or a file fetched ahead would be fetched twice.
  transformIndexHtml:{order:'post',handler:html=>html.replace(/((?:href|src)=")([^"?]+)(?=")/g,(all,before,url)=>{
    const path=url.startsWith(freshAssets.base)?url.slice(freshAssets.base.length):'',version=freshAssets.versions[path]??(paxData.some(file=>paxName(file)===path)?freshAssets.versions[path.replace(/\.bin$/,'.json')]:null); // (renamed already: paxAssets)
    return version?`${before}${url}?v=${version}`:all;
  })},
};

export default defineConfig({
  plugins:[storyPreview(),freshAssets,paxAssets],
  root: 'src',
  // The shared Curtis rig lives beside the study, outside this package.
  resolve: {dedupe:['three']},
  base: '/obs/',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Read by the opening-film prefetch worker to warm the cabin's chunks.
    manifest,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./src/index.html', import.meta.url)),
        obs: fileURLToPath(new URL('./src/obs.html', import.meta.url)),
        curtisStudy: fileURLToPath(new URL('./src/curtis-study.html', import.meta.url)),
        characterViewer: fileURLToPath(new URL('./src/character-viewer.html', import.meta.url)),
        shipExteriorStudy: fileURLToPath(new URL('./src/ship-exterior-study.html', import.meta.url)),
        shipExteriorCinema: fileURLToPath(new URL('./src/ship-exterior-cinema.html', import.meta.url)),
        exteriorShotStudy: fileURLToPath(new URL('./src/exterior-shot-study.html', import.meta.url)),
        exteriorSceneCatalog: fileURLToPath(new URL('./src/exterior-scene-catalog.html', import.meta.url)),
        exteriorCraftStudy: fileURLToPath(new URL('./src/exterior-craft-study.html', import.meta.url)),
        exteriorPlanetStudy: fileURLToPath(new URL('./src/exterior-planet-study.html', import.meta.url)),
        exteriorSunriseStudy: fileURLToPath(new URL('./src/exterior-sunrise-study.html', import.meta.url)),
        exteriorFlareStudy: fileURLToPath(new URL('./src/exterior-flare-study.html', import.meta.url)),
        cabinAudioStudy: fileURLToPath(new URL('./src/cabin-audio-study.html', import.meta.url)),
        emergencyLightingStudy: fileURLToPath(new URL('./src/emergency-lighting-study.html', import.meta.url)),
        ladderStructureStudy: fileURLToPath(new URL('./src/ladder-structure-study.html', import.meta.url)),
        sofaStudy: fileURLToPath(new URL('./src/sofa-study.html', import.meta.url)),
        loungeSmokingStudy: fileURLToPath(new URL('./src/lounge-smoking-study.html', import.meta.url)),
        loungeGamesStudy: fileURLToPath(new URL('./src/lounge-games-study.html', import.meta.url)),
        chessPieceStudy: fileURLToPath(new URL('./src/chess-piece-study.html', import.meta.url)),
        galleyStudy: fileURLToPath(new URL('./src/galley-study.html', import.meta.url)),
        hatchRepairStudy: fileURLToPath(new URL('./src/hatch-repair-study.html', import.meta.url)),
        hatchDoorStudy: fileURLToPath(new URL('./src/hatch-door-study.html', import.meta.url)),
        gateFrameStudy: fileURLToPath(new URL('./src/gate-frame-study.html', import.meta.url)),
        equipmentLabelStudy: fileURLToPath(new URL('./src/equipment-label-study.html', import.meta.url)),
        servicePartsStudy: fileURLToPath(new URL('./src/service-parts-study.html', import.meta.url)),
      },
      output: { manualChunks: { three: ['three'] } },
    },
  },
});
