self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
  let job={}
  try { job=event.data.json() } catch {}
  event.waitUntil(self.registration.showNotification(job.title||'Lunar Stars',{
    body:job.body||'Confira a Agenda',tag:job.wave,icon:'/icon-192.png',
    vibrate:[250,100,250],requireInteraction:true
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
