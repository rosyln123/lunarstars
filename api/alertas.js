const push = require('web-push')
const {due} = require('../lib/waves')
const {LUNAR_TOKEN, VAPID_PUBLIC, VAPID_PRIVATE, VAPID_EMAIL} = process.env
const url='https://obsrdactvnuzgdbnatdm.supabase.co'
const apikey='sb_publishable_z1qQyubTNISYm2TrCD6YwA_EfpKUptD'
async function rpc(operacao,dados) {
  const r=await fetch(url+'/rest/v1/rpc/lunar_alertas',{
    method:'POST',headers:{apikey,'Content-Type':'application/json'},
    body:JSON.stringify({segredo:LUNAR_TOKEN,operacao,dados:dados||{}})
  })
  if (!r.ok) throw Error('Supabase HTTP '+r.status)
  return r.json()
}
function valid(sub) {
  try {
    const u=new URL(sub.endpoint)
    return u.protocol==='https:' && !u.port && !u.username && !u.password &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(u.hostname)
      && sub.endpoint.length<2000 && /^[\w-]{87}$/.test(sub.keys.p256dh) && /^[\w-]{22}$/.test(sub.keys.auth)
  } catch {return false}
}
async function deliver(device,events) {
  const {sub}=device
  if (!valid(sub)) return 0
  let total=0
  for (const job of due(events,device,Date.now())) {
    try {
      await push.sendNotification(sub,JSON.stringify(job),{TTL:120,urgency:'high',timeout:6500})
    } catch(e) {
      if ([404,410].includes(e.statusCode)) {await rpc('sair',{sub});break}
      console.warn('Push recusado',e.statusCode||'rede')
      continue
    }
    await rpc('ok',{sub,wave:job.wave,teste:job.teste})
    total++
  }
  return total
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  try {
    if (!LUNAR_TOKEN || LUNAR_TOKEN.length<32) throw Error('Token ausente')
    push.setVapidDetails('mailto:'+VAPID_EMAIL,VAPID_PUBLIC,VAPID_PRIVATE)
    if (req.method==='GET') return res.json({key:VAPID_PUBLIC})
    if (req.method!=='POST') return res.status(405).end()
    if (req.headers.authorization==='Bearer '+LUNAR_TOKEN) {
      const {devices,events}=await rpc('fila')
      const totals=await Promise.all(devices.map(d=>deliver(d,events)))
      return res.json({enviados:totals.reduce((a,b)=>a+b,0)})
    }
    const {action,sub,player}=req.body||{}
    if (!['ativar','teste','sair'].includes(action)||!valid(sub)||!player||typeof player!=='string'||player.length>150)
      return res.status(400).json({error:'Inscrição inválida ou navegador incompatível.'})
    const ok=await rpc(action,{sub,player})
    return res.json({ok})
  } catch(e) {
    console.error(e.message.startsWith('Supabase HTTP')?e.message:'Verifique as variáveis e a conexão.')
    return res.status(503).json({error:'Confira as variáveis da Vercel, o Vault e alertas.sql.'})
  }
}
