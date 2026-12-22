const {Queue}=require('@vercel/queue')
const {pool,digest}=require('./db')
const {due}=require('./waves')
const push=require('web-push')
const queue=new Queue({region:'iad1'})
const start=e=>Date.parse(e.date+'T'+e.time+'-03:00')
function send(job){
  const delaySeconds=Math.min(518400,Math.max(0,Math.ceil((job.at-Date.now())/1000)))
  return queue.send('lunar-avisos',job,{delaySeconds,retentionSeconds:604800,idempotencyKey:digest(JSON.stringify(job)+':'+Math.floor((job.at-Date.now())/518400000))})
}
async function schedule(e){
  const ts=start(e)
  if(!Number.isFinite(ts))throw Error('Horário inválido')
  const times=[Date.now(),ts,ts+300000,ts+600000]
  if(e.advanceMinutes>0)times.push(ts-e.advanceMinutes*60000)
  await Promise.all(times.filter(at=>at>Date.now()-2000).map(at=>send({id:e.id,ts,at})))
}
async function dispatch(job){
  if(!job?.id||!Number.isFinite(job.at)||!Number.isFinite(job.ts))return
  if(job.at>Date.now()+1000)return send(job)
  const event=(await pool.query("select x from moonval_state s,lateral jsonb_array_elements(data->'events') x where s.id='main' and x->>'id'=$1",[job.id])).rows[0]?.x
  if(!event||start(event)!==job.ts)return
  const devices=(await pool.query('select d.* from lunar.devices d join ponto.membros m on m.perfil=d.player and m.ativo')).rows
  await Promise.all(devices.map(async d=>{
    for(const msg of due([event],d,Date.now())){
      const args=[d.endpoint,msg.wave]
      const claimed=await pool.query('insert into lunar.sent(endpoint,wave) values($1,$2) on conflict do nothing',args)
      if(!claimed.rowCount)continue
      try{await deliver(d.sub,msg)}catch(e){
        if([404,410].includes(e.statusCode))await pool.query('delete from lunar.devices where endpoint=$1',[d.endpoint])
        else{await pool.query('delete from lunar.sent where endpoint=$1 and wave=$2',args);throw e}
      }
    }
  }))
}
async function deliver(sub,msg){
  const {VAPID_EMAIL,VAPID_PUBLIC,VAPID_PRIVATE}=process.env
  push.setVapidDetails('mailto:'+VAPID_EMAIL,VAPID_PUBLIC,VAPID_PRIVATE)
  await push.sendNotification(sub,JSON.stringify(msg),{TTL:120,urgency:'high',timeout:7000})
}
module.exports={queue,dispatch,schedule,deliver}
