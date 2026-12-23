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
async function visited(root:string){
 const on:Record<string,(event:object)=>void>={},stores=new Map<string,Map<string,Response>>();let online=true;
 const key=(r:string|URL|Request)=>new URL(r instanceof Request?r.url:r,SITE).href;
 const caches={keys:async()=>[...stores.keys()],has:async(name:string)=>stores.has(name),delete:async(name:string)=>stores.delete(name),open:async(name:string)=>{
  const saved=stores.get(name)??new Map<string,Response>();stores.set(name,saved);
  return{put:async(k:string,r:Response)=>void saved.set(key(k),r),match:async(k:string)=>saved.get(key(k))?.clone(),keys:async()=>[...saved.keys()].map(k=>new Request(k)),delete:async(k:string)=>saved.delete(key(k))}}};
 const net=async(asked:string|URL|Request)=>{if(!online)throw TypeError('no connection');const file=join(root,key(asked).slice(SITE.length));return existsSync(file)?new Response(readFileSync(file)):new Response(null,{status:404})};
 const self={location:{href:SITE+'sw.js'},addEventListener:(type:string,f:(event:object)=>void)=>{on[type]=f},clients:{matchAll:async()=>[],claim:async()=>{}},skipWaiting:async()=>{}};
 new Function('self','caches','fetch',readFileSync(join(root,'sw.js'),'utf8'))(self,caches,net);
 const send=(type:string,event={})=>new Promise<Response>((done,failed)=>{const answer=(p:Promise<Response>)=>void p.then(done,failed);on[type]({...event,waitUntil:answer,respondWith:answer})});
 await send('install');await send('activate');
 return{cut:()=>{online=false},ask:(path:string,range?:string)=>send('fetch',{clientId:'page',request:new Request(SITE+path,{headers:range?{range}:{}})})};
}
it('Home and Drive keep their pictures without a connection, and a recording is sent in the parts a browser asks for',async()=>{
 const shown=['home','drive'].filter(folder=>existsSync(new URL('public/'+folder,web))).flatMap(folder=>readdirSync(new URL('public/'+folder,web)).map(file=>`${folder}/${file}`));
 const pictures=[...shown.filter(path=>path.endsWith('.webp')),'generated/v9/search_race.json','generated/v9/search_race.bin.gz','assets3d/robot_high.glb'];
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
