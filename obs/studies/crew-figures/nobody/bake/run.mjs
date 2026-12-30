// node run.mjs NOBODY_SRC OUT AGE N
import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const [,,src,out,age='34',n='4096']=process.argv,here=path.dirname(fileURLToPath(import.meta.url)),{createServer}=await import(pathToFileURL('/Users/abedaisuke/sites/moon/obs/node_modules/vite/dist/node/index.js'));
let end;const over=new Promise(r=>end=r);
const v=await createServer({configFile:false,root:here,logLevel:'warn',cacheDir:path.join(here,'.vite'),resolve:{alias:{'/@nobody':path.join(src,'src')}},server:{port:5199,strictPort:true,host:'127.0.0.1',hmr:false,watch:null,fs:{strict:true,allow:[here,src]}},esbuild:{target:'esnext'},plugins:[{name:'keep',configureServer(s){s.middlewares.use((q,r,go)=>{
  if(q.method!=='POST')return go();const u=new URL(q.url,'http://x'),b=[];q.on('data',d=>b.push(d));q.on('end',()=>{const a=Buffer.concat(b);r.end('ok');if(u.pathname==='/log'){const t=a.toString();console.log(t.slice(0,1500));if(/done$|^FAILED/.test(t))end();}else fs.writeFileSync(path.join(out,path.basename(u.searchParams.get('name'))),a);});});}}]});
await v.listen();const dir=path.join(here,'prof');
const c=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--user-data-dir=${dir}`,'--enable-unsafe-webgpu','--enable-features=WebGPU','--use-angle=metal','--no-first-run',`http://127.0.0.1:5199/?age=${age}&n=${n}`],{stdio:'ignore'});
const t=setTimeout(()=>{console.log('TIMEOUT');end();},Number(process.env.LIMIT??240)*1000);await over;clearTimeout(t);c.kill();await v.close();setTimeout(()=>{fs.rmSync(dir,{recursive:true,force:true});process.exit(0);},500);
