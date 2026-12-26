// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
// @ts-expect-error build tool runs as Node JavaScript
import { buildServiceWorker } from '../tools/build_service_worker.mjs';
it('static allowlist/content version change together, never include old archive or source maps',()=>{
 const root=mkdtempSync(join(tmpdir(),'coco-cache-test-'));mkdirSync(join(root,'assets'));mkdirSync(join(root,'v1'));
 writeFileSync(join(root,'index.html'),'<html><head></head></html>');writeFileSync(join(root,'assets','app-a.js'),'version one');writeFileSync(join(root,'assets','app-a.js.map'),'map');writeFileSync(join(root,'v1','index.html'),'frozen');
 const template=readFileSync(new URL('../src/offline/sw.template.js',import.meta.url),'utf8');const first=buildServiceWorker(root,template);const again=buildServiceWorker(root,template);expect(again.version).toBe(first.version);expect(first.assets['v1/index.html']).toBeUndefined();expect(first.assets['assets/app-a.js.map']).toBeUndefined();
 writeFileSync(join(root,'assets','app-a.js'),'version two');const second=buildServiceWorker(root,template);expect(second.version).not.toBe(first.version);expect(second.assets['assets/app-a.js']).not.toBe(first.assets['assets/app-a.js']);expect(readFileSync(join(root,'sw.js'),'utf8')).not.toContain('/*__COCO_MANIFEST__*/');
});

const SITE='https://coco.test/lab/',web=new URL('../',import.meta.url),TEMPLATE=readFileSync(new URL('src/offline/sw.template.js',web),'utf8');
/** The real worker of the site in `root`, after a first visit. Its network can be cut. */
async function visited(root:string,stores=new Map<string,Map<string,Response>>()){
 const on:Record<string,(event:object)=>void>={},asked:string[]=[];let online=true;
 const key=(r:string|URL|Request)=>new URL(r instanceof Request?r.url:r,SITE).href;
 const caches={keys:async()=>[...stores.keys()],has:async(name:string)=>stores.has(name),match:async(k:string)=>{for(const saved of stores.values()){const r=saved.get(key(k));if(r)return r.clone()}return undefined},delete:async(name:string)=>stores.delete(name),open:async(name:string)=>{
  const saved=stores.get(name)??new Map<string,Response>();stores.set(name,saved);
  return{put:async(k:string,r:Response)=>void saved.set(key(k),r),match:async(k:string)=>saved.get(key(k))?.clone(),keys:async()=>[...saved.keys()].map(k=>new Request(k)),delete:async(k:string)=>saved.delete(key(k))}}};
 const net=async(url:string|URL|Request)=>{if(!online)throw TypeError('no connection');const path=key(url).slice(SITE.length),file=join(root,path);asked.push(path);return existsSync(file)?new Response(readFileSync(file)):new Response(null,{status:404})};
 const self={location:{href:SITE+'sw.js'},addEventListener:(type:string,f:(event:object)=>void)=>{on[type]=f},clients:{matchAll:async()=>[],claim:async()=>{}},skipWaiting:async()=>{}};
 new Function('self','caches','fetch',readFileSync(join(root,'sw.js'),'utf8'))(self,caches,net);
 const send=(type:string,event={})=>new Promise<Response>((done,failed)=>{const answer=(p:Promise<Response>)=>void p.then(done,failed);on[type]({...event,waitUntil:answer,respondWith:answer})});
 await send('install');await send('activate');
 return{asked,stores,cut:()=>{online=false},ask:(path:string,range?:string)=>send('fetch',{clientId:'page',request:new Request(SITE+path,{headers:range?{range}:{}})})};
}
it('Home, Drive and Learn keep their pictures and their light without a connection, and a recording is sent in the parts a browser asks for',async()=>{
 // V10: every first picture, what lights a hall, the two searches over the floor, and the chapters' pictures; as AVIF, which every browser that keeps a copy shows
 const shown=['scene','light','learn'].flatMap(folder=>readdirSync(new URL('public/'+folder,web)).map(file=>`${folder}/${file}`));
 const needed=shown.filter(path=>!path.endsWith('.webp')||path.startsWith('light/')||['scene/hall-floor.webp'].includes(path)||path.startsWith('learn/race_'));
 expect(needed.length).toBeGreaterThan(60);for(const path of shown.filter(path=>!needed.includes(path)))expect(shown,path+' has an AVIF beside it').toContain(path.replace(/webp$/,'avif'));
 const pictures=[...needed,'generated/v9/search_race.json','generated/v9/search_race.bin.gz','assets3d/coco.glb'];
 const root=mkdtempSync(join(tmpdir(),'coco-offline-test-'));writeFileSync(join(root,'index.html'),'<html><head></head></html>');
 for(const path of [...pictures,'home/depot.mp4','home/gazebo.mp4']){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),'bytes of '+path)}
 buildServiceWorker(root,TEMPLATE);const page=await visited(root);
 // while there is a connection the recording is played once, from its start; Safari plays nothing unless the answer is a 206
 for(const clip of ['home/depot.mp4','home/gazebo.mp4']){
  const part=await page.ask(clip,'bytes=0-4');
  expect([clip,part.status,part.headers.get('content-range'),await part.text()]).toEqual([clip,206,`bytes 0-4/${('bytes of '+clip).length}`,'bytes']);
 }
 page.cut();
 for(const path of pictures)expect(await page.ask(path).then(r=>r.text(),()=>'not saved'),path).toBe('bytes of '+path);
 expect(await(await page.ask('home/depot.mp4','bytes=9-')).text()).toBe('home/depot.mp4');
});
it('the copy holds what driving, building and the book need, and no research data; an update takes over every file that has not changed',async()=>{
 const root=mkdtempSync(join(tmpdir(),'coco-copy-test-')),write=(path:string,text:string)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),text)};
 const page='<html><head></head></html>';for(const path of ['index.html','learn/index.html','research/index.html'])write(path,page);
 const kept=['scene/home-wide.avif','scene/at-aisle.json','scene/search.bin.gz','scene/hall-floor.webp','light/depot.vol.gz','light/depot.webp','learn/laser-s.avif','assets/app-a.js','icons/favicon.svg','manifest.webmanifest','generated/pyodide/pyodide.asm.wasm','generated/arena/coco_depot_v1.json','generated/py/coco_lab.zip','generated/g1/references.json','generated/course.json','generated/play/levels.json','generated/v9/search_race.json','assets3d/coco.glb'];
 const research=['scene/home-wide.webp','learn/laser.webp','generated/r1/meta.json','generated/r2/leaderboard.json','generated/r3/gap.json','generated/answers/depot-search/answer.json','generated/catalog.json','generated/casefiles/world.grid.bin','generated/casefiles/cases.json','research/depot-search-a.webp','casefiles/lab5_crossing_dwb_1.mcap','home/gazebo.mp4'];
 for(const path of [...kept,...research])write(path,'one '+path);
 const first=buildServiceWorker(root,TEMPLATE);
 expect([...first.critical].sort()).toEqual([...kept,'index.html','learn/index.html','research/index.html'].sort());
 const before=await visited(root);
 expect([...before.asked].sort()).toEqual([...first.critical].sort());
 // the next version changes one file: only that one is fetched, and the pages, which name their version
 write('assets/app-a.js','two');const second=buildServiceWorker(root,TEMPLATE);expect(second.version).not.toBe(first.version);
 const after=await visited(root,before.stores);
 expect([...after.asked].sort()).toEqual(['assets/app-a.js','index.html','learn/index.html','research/index.html']);
 after.cut();
 expect(await(await after.ask('generated/pyodide/pyodide.asm.wasm')).text()).toBe('one generated/pyodide/pyodide.asm.wasm');
 expect(await(await after.ask('assets/app-a.js')).text()).toBe('two');
 // research data is kept once a page has asked for it
 expect(await after.ask('generated/r3/gap.json').then(r=>r.status,()=>'not saved')).toBe('not saved');
});
