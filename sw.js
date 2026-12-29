/* Gestion Sabil Salam - fonctionnement sans connexion (v5) */
const V="sabil-10";
const CORE=["./","app.js?v=2","boot.js?v=2","firebase.js?v=1","ieep.js","bascule.js?v=2"];
const LIBS=["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js","https://cdnjs.cloudflare.com/ajax/libs/jsbarcode/3.11.6/JsBarcode.all.min.js","https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"]; /* Excel, codes-barres et codes QR gardes d'avance ; un echec ne bloque jamais l'application */ function libs(){return caches.open("sabil-ext").then(c=>Promise.all(LIBS.map(u=>c.match(u).then(h=>h||fetch(u,{mode:"cors"}).then(res=>res.ok?c.put(u,res):null)).catch(()=>null))))} const MAN="{\"name\": \"Gestion Sabil Salam\", \"short_name\": \"Sabil Salam\", \"start_url\": \"./\", \"scope\": \"./\", \"display\": \"standalone\", \"background_color\": \"#F3F6F2\", \"theme_color\": \"#0A5232\", \"lang\": \"fr\", \"icons\": [{\"src\": \"icon-192.png\", \"sizes\": \"192x192\", \"type\": \"image/png\", \"purpose\": \"any\"}, {\"src\": \"icon-512.png\", \"sizes\": \"512x512\", \"type\": \"image/png\", \"purpose\": \"any\"}]}";
async function png(n){const c=new OffscreenCanvas(n,n),x=c.getContext("2d");x.fillStyle="#0A5232";x.fillRect(0,0,n,n);x.fillStyle="#F2B705";x.beginPath();x.arc(n/2,n*0.36,n*0.16,Math.PI,0);x.fill();x.fillRect(n*0.34,n*0.36,n*0.32,n*0.12);x.fillStyle="#fff";x.textAlign="center";x.font="bold "+Math.round(n*0.15)+"px sans-serif";x.fillText("SABIL",n/2,n*0.68);x.fillText("SALAM",n/2,n*0.84);const b=await c.convertToBlob({type:"image/png"});return new Response(b,{headers:{"Content-Type":"image/png"}})}
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!=="sabil-ext").map(k=>caches.delete(k)))).then(()=>self.clients.claim()).then(()=>libs()))});
const EXT=/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)\//;
function fresh(r,key){return fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(key||r,cp))}return res})}
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);
 if(u.origin===location.origin){const p=u.pathname;
  if(p.endsWith("/manifest.webmanifest")){e.respondWith(new Response(MAN,{headers:{"Content-Type":"application/manifest+json"}}));return}
  const im=p.match(/\/icon-(\d+)\.png$/);if(im){e.respondWith(png(+im[1]));return}
  if(r.mode==="navigate"){const net=fresh(new Request(r.url,{cache:"no-cache"}),"./");e.respondWith(Promise.race([net,new Promise(ok=>setTimeout(()=>ok(null),3500))]).then(res=>res||caches.match("./").then(h=>h||net)).catch(()=>caches.match("./")));return}
  e.respondWith(caches.match(r).then(hit=>{const net=fresh(r).catch(()=>hit);return hit||net}));return}
 if(EXT.test(r.url)){e.respondWith(caches.open("sabil-ext").then(c=>c.match(r).then(hit=>{const net=fetch(r).then(res=>{if(res.ok||res.type==="opaque")c.put(r,res.clone());return res}).catch(()=>hit);return hit||net})))}
});
