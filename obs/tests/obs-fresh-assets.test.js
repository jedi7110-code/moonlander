import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fresh} from '../src/obs/fresh-assets.js';

const known={'assets/obs/crew/milo-colour.webp':'72356526','assets/obs/milo/body.json':'0a1b2c3d'};
test('a file is asked for by its name and by what is in it, wherever the site stands',()=>{
  for(const [url,base,asked]of [
    ['/obs/assets/obs/crew/milo-colour.webp','/obs/','/obs/assets/obs/crew/milo-colour.webp?v=72356526'],
    ['/moon/obs/assets/obs/crew/milo-colour.webp','/moon/obs/','/moon/obs/assets/obs/crew/milo-colour.webp?v=72356526'],
    ['https://www.paxcreation.com/moon/obs/assets/obs/milo/body.json','/moon/obs/','https://www.paxcreation.com/moon/obs/assets/obs/milo/body.json?v=0a1b2c3d'],
    // left alone: what has a version of its own, what the build names itself, and what is not a file of the cabin
    ['/obs/assets/obs/crew/milo-colour.webp?v=old','/obs/','/obs/assets/obs/crew/milo-colour.webp?v=old'],
    ['/obs/assets/obs-HRSu70NG.js','/obs/','/obs/assets/obs-HRSu70NG.js'],
    ['blob:http://localhost/7f3c','/obs/','blob:http://localhost/7f3c'],['./obs.html','/obs/','./obs.html']
  ])assert.equal(fresh(url,known,base),asked);
  const request={url:'/obs/assets/obs/milo/body.json'};assert.equal(fresh(request,known,'/obs/'),request);
  assert.equal(fresh('/obs/assets/obs/milo/body.json'),'/obs/assets/obs/milo/body.json','nothing is added while developing');
});
test('every page that loads files of the cabin asks for them so, before it does anything else',async()=>{
  const first=async file=>(await readFile(new URL(`../src/${file}`,import.meta.url),'utf8')).split('\n').find(line=>line.startsWith('import'));
  for(const [file,path]of [['obs/main.js','./fresh-loaders.js'],['js/main.js','../obs/fresh-loaders.js'],['ship-exterior-cinema.js','./obs/fresh-loaders.js'],['ship-exterior-study.js','./obs/fresh-loaders.js'],['character-viewer.js','./obs/fresh-loaders.js']])
    assert.equal(await first(file),`import '${path}';`,file);
  assert.match(await first('obs/boot.js'),/fresh-assets\.js/);
});
