// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/* Static files only. No URL from a visitor is ever added to the allowlist.
 *
 * G1.8, update isolation: an open page keeps the build it loaded. Every build has its own
 * cache (its precached files and its manifest); the worker records which build each page
 * is (from the index it served it, or the page's 'hello'), and answers that page's
 * requests -- and its workers', which name the build in their path (__b/<build>/...) --
 * from that build's cache. A newer worker never deletes a build's cache while a page of
 * that build is open; it tells pages a new build is ready and never reloads them. */
const manifest=/*__COCO_MANIFEST__*/;
const BASE=new URL('./',self.location.href);
const SCOPE=encodeURIComponent(BASE.pathname),PREFIX='coco-build-'+SCOPE+'-',LEGACY='coco-static-'+SCOPE+'-';
const NAME=PREFIX+manifest.version,CLIENTS=PREFIX+'clients',MANIFEST_KEY=new URL('__coco_manifest__',BASE).href;
const PIN=/^__b\/([0-9a-f]{64})\/(.*)$/;
const keyFor=(m,path)=>new URL(path+'?__coco_asset='+m.assets[path],BASE).href;
const clientKey=id=>new URL('__coco_client__/'+encodeURIComponent(id),BASE).href;
const builds=new Map([[manifest.version,manifest]]),owners=new Map();
const get=path=>fetch(new URL(path,BASE),{credentials:'omit',cache:'no-store'});
const digest=async response=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
/** Look for something in a build's copy without opening it: opening one that has just been deleted makes it again, empty, and nothing would delete that any more. */
const inCopy=(version,key)=>caches.match(key,{cacheName:PREFIX+version});
/** Deleting a build's copy waits until nobody writes into it, also not the worker that this one replaces, which still finishes what it was asked. */
const inTurn=(version,mode,work)=>self.navigator?.locks?self.navigator.locks.request(PREFIX+version,{mode},work):work();
/** Write into a build's copy, unless it has been deleted meanwhile (its last page closed, or a newer worker took over). */
const keep=(version,key,response)=>inTurn(version,'shared',async()=>{const name=PREFIX+version;if(await inCopy(version,MANIFEST_KEY))await(await caches.open(name)).put(key,response)}).catch(()=>{});
/**
 * Delete a build's copy. One without a manifest is still being filled, if a worker is installing; if none is, it is empty: Chrome itself makes a deleted copy again when it
 * stores what it has compiled of a script that came from there, up to seconds after the last page of that build has closed. (Tried with a page of ten lines, 2026-12-26: a
 * script that ran brings its deleted copy back, the same file only fetched does not, and Firefox never does it.)
 */
const drop=version=>inTurn(version,'exclusive',async()=>{if(!self.registration.installing||await inCopy(version,MANIFEST_KEY)){await caches.delete(PREFIX+version);builds.delete(version)}});
async function remember(m,path,response){if(response.ok&&response.type!=='opaque'&&await digest(response)===m.assets[path])await keep(m.version,keyFor(m,path),response.clone());return response}
/** A build's manifest, if its cache is complete (install writes the manifest last). */
async function manifestOf(version){
 if(builds.has(version))return builds.get(version);
 const saved=await inCopy(version,MANIFEST_KEY);if(!saved)return null;
 const m=await saved.json();builds.set(version,m);return m;
}
/** Storing is optional everywhere but in an install: with a full disk a page still gets what the network answered. */
async function setOwner(id,version){if(!id||!version)return;owners.set(id,version);try{await(await caches.open(CLIENTS)).put(clientKey(id),new Response(version))}catch{/* this worker remembers it for as long as it runs */}}
async function ownerOf(id){
 if(!id)return null;if(owners.has(id))return owners.get(id);
 const saved=await(await caches.open(CLIENTS)).match(clientKey(id));const version=saved?await saved.text():null;owners.set(id,version);return version;
}
/** Delete a build's cache only when no open page is of that build (and never this one's). */
async function prune(){
 const live=new Set((await self.clients.matchAll({includeUncontrolled:true,type:'all'})).map(c=>c.id));
 const store=await caches.open(CLIENTS),inUse=new Set([manifest.version]);
 for(const request of await store.keys()){const id=decodeURIComponent(new URL(request.url).pathname.split('/__coco_client__/')[1]??'');
  if(live.has(id))inUse.add(await(await store.match(request)).text());else{await store.delete(request);owners.delete(id)}}
 for(const name of await caches.keys()){
  if(name.startsWith(LEGACY)){await caches.delete(name);continue}
  if(!name.startsWith(PREFIX)||name===CLIENTS||inUse.has(name.slice(PREFIX.length)))continue;
  await drop(name.slice(PREFIX.length));
 }
}
async function announce(){for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))c.postMessage({type:'coco-build',version:manifest.version})}
self.addEventListener('message',event=>{
 if(event.data==='static-version'){event.ports[0]?.postMessage(manifest.version);return}
 if(event.data?.type==='hello'&&typeof event.data.build==='string'&&/^[0-9a-f]{64}$/.test(event.data.build)){
  event.waitUntil((async()=>{await setOwner(event.source?.id,event.data.build);await prune();event.ports[0]?.postMessage({version:manifest.version,pins:true,retained:!!await manifestOf(event.data.build)})})());
 }
});
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // an earlier install that never finished (no manifest) is abandoned: only one installs at a time
 for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==NAME&&name!==CLIENTS&&!await inCopy(name.slice(PREFIX.length),MANIFEST_KEY))await caches.delete(name);
 const cache=await caches.open(NAME);let i=0;
 await Promise.all(Array.from({length:4},async()=>{while(i<manifest.critical.length){const path=manifest.critical[i++];
  // a file that has not changed is taken over from the copy of an earlier build: its key names its contents
  const same=await caches.match(keyFor(manifest,path));if(same){await cache.put(keyFor(manifest,path),same);continue}
  const response=await get(path);if(!response.ok)throw Error('Precache refused '+path);if(await digest(response)!==manifest.assets[path])throw Error('Precache content changed: '+path);await cache.put(keyFor(manifest,path),response)}}));
 await cache.put(MANIFEST_KEY,new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/json'}}));
 await self.skipWaiting();
 // Chrome ends the worker that this one replaces as soon as it rests. An open page that asks it for something in those few milliseconds starts it again, and nobody tells it a
 // second time to make way: this one then waited until the old one had been idle for half a minute (with a debugger attached five). So it asks once more
 // (2026-12-29, docs/v8.0.1/data/sw_takeover.txt: 9 of 12 runs hung when a page kept asking, none of 12 with this).
 setTimeout(()=>{if(self.registration.waiting)self.skipWaiting()},1500);
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{await self.clients.claim();await prune();await announce()})()));
/** Answer `path` for a page of build `version`: from that build's cache, else the network if it still serves those bytes. */
async function serve(version,path,request){
 const m=await manifestOf(version);
 // not a file of that build (or a build this worker never cached): the network, as asked
 if(!m||!Object.prototype.hasOwnProperty.call(m.assets,path))return request?fetch(request):get(path);
 const saved=await inCopy(version,keyFor(m,path));if(saved)return saved;   // (a page that is just closing can still ask)
 const response=await get(path);
 if(version===manifest.version)return remember(m,path,response);
 if(response.ok&&await digest(response)===m.assets[path]){await keep(version,keyFor(m,path),response.clone());return response}
 return new Response('This file belongs to an earlier build of COCO Lab that is no longer served. Reload to use the new version.',{status:410,headers:{'Content-Type':'text/plain'}});
}
/** Which build a request is for: its path's pin, its page's build, or the build whose files include it. */
async function buildFor(event,path){
 const owner=await ownerOf(event.clientId);if(owner)return owner;
 if(Object.prototype.hasOwnProperty.call(manifest.assets,path))return manifest.version;
 // content-hashed files (a worker's own chunks) are the same bytes in every build that has them
 for(const name of await caches.keys()){if(!name.startsWith(PREFIX)||name===CLIENTS)continue;const m=await manifestOf(name.slice(PREFIX.length));if(m&&Object.prototype.hasOwnProperty.call(m.assets,path))return m.version}
 return manifest.version;
}
/** The installable app can seek a cached clip, including in WebKit. */
async function serveClip(event,path){
 const response=await serve(await buildFor(event,path),path,event.request);
 const range=event.request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
 if(!range||!response.ok||response.status===206)return response;
 const bytes=await response.arrayBuffer(),length=bytes.byteLength;
 const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),length-1):length-1;
 if(start>=length||start>end)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${length}`}});
 const headers=new Headers({'Content-Type':'video/mp4','Accept-Ranges':'bytes',
  'Content-Range':`bytes ${start}-${end}/${length}`, 'Content-Length':String(end-start+1)});
 return new Response(bytes.slice(start,end+1),{status:206,headers});
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;
 const rel=url.pathname.slice(BASE.pathname.length),pin=rel.match(PIN);
 if(pin){event.respondWith(serve(pin[1],pin[2],null));return}
 const path=rel;
 const navPath = path === '' ? 'index.html' : path.endsWith('/') ? path + 'index.html'
   : Object.hasOwn(manifest.assets, path + '/index.html') ? path + '/index.html' : path;
 if(request.mode==='navigate'&&(navPath==='index.html'||(navPath.endsWith('/index.html')&&Object.hasOwn(manifest.assets,navPath)))){
  // Always fetch/cache the canonical static index, never personal query strings; the new
  // page is recorded as the build of the index it is given.
  event.respondWith((async()=>{try{const response=await get(navPath);if(!response.ok)throw Error('Page unavailable');const html=await response.clone().text();const version=html.match(/name="coco-build" content="([^"]+)"/)?.[1];await setOwner(event.resultingClientId,version);if(version&&version!==manifest.version){void self.registration.update();return response}await remember(manifest,navPath,response);return response}catch(error){const saved=await inCopy(manifest.version,keyFor(manifest,navPath));if(saved){await setOwner(event.resultingClientId,manifest.version);return saved}throw error}})());return;
 }
 // Even an allowlisted file with a visitor's query is never stored.
 if(url.search)return;
 if(path.endsWith('.mp4')&&request.headers.has('range')){event.respondWith(serveClip(event,path));return}
 event.respondWith((async()=>serve(await buildFor(event,path),path,request))());
});
