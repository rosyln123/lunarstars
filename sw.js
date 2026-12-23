self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
  let job={}
  try { job=event.data.json() } catch {}
  event.waitUntil(self.registration.showNotification(job.title||'Lunar Stars',{
    body:job.body||'Confira a Agenda',tag:job.wave,icon:'/icon-192.png?v=24',
    vibrate:[250,100,250],requireInteraction:true
  }).then(async()=>{
    if(job.wave!=='teste'||!job.testId)return
    for(const tab of await self.clients.matchAll({type:'window',includeUncontrolled:true}))
      tab.postMessage({receivedTest:job.testId})
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const tab=tabs.find(t=>new URL(t.url).origin===self.location.origin)
    if (!tab) return self.clients.openWindow('/#agenda')
    await tab.focus()
    tab.postMessage('agenda')
  })())
})

// Only handle document navigation. Never cache account data or API responses.
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.mode!=='navigate'||request.method!=='GET')return
  const url=new URL(request.url)
  if(url.origin!==self.location.origin||!['/','/index.html'].includes(url.pathname))return
  event.respondWith(fetch(request).catch(()=>new Response(`<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lunar Stars · Sem conexão</title><style>
body{background:#09090c;color:#faf7ff;font:16px/1.6 system-ui;margin:0;min-height:100vh;display:grid;place-items:center;text-align:center}
main{max-width:310px;padding:24px}b{color:#bf9aff}h1{font-size:26px}button{border:none;background:#bb98ff;color:#150b22;font:inherit;border-radius:20px;padding:10px 24px}
</style><main><b>☾ Lunar Stars</b><h1>Sem conexão</h1><p>Confira sua internet para acessar os treinos e registrar o ponto.</p><button onclick="location.reload()">Tentar novamente</button></main></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})))
})
