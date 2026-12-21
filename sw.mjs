import { readdirSync, writeFileSync, statSync } from "node:fs";
const files = readdirSync("dist", { recursive: true })
  .filter((f) => statSync("dist/" + f).isFile() && f !== "sw.js")
  .map((f) => "./" + f.replaceAll("\\", "/"));
writeFileSync(
  "dist/sw.js",
  `
const prefix='finance:'+self.registration.scope+':',key=prefix+'${Date.now()}'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(${JSON.stringify(["./", ...files])}.map(path=>new Request(path,{cache:"reload"})))))
self.onmessage=e=>{if(e.data==='activate')self.skipWaiting()}
self.onactivate=e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==key)await caches.delete(k);await clients.claim()})())
self.onfetch=e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(async c=>await c.match(e.request,{ignoreSearch:true,ignoreVary:true})||fetch(e.request)))}
`,
);
