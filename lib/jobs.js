const {Queue}=require('@vercel/queue')
const {pool,digest}=require('./db')
const {due,training,offsets}=require('./waves')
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
  const times=new Set([Date.now(),...offsets(e).map(n=>ts+n*60000)])
  await Promise.all([...times].filter(at=>at>Date.now()-2000).map(at=>send({id:e.id,ts,at,v:2})))
}
async function scheduleTest(player,endpoint){
  const at=Date.now()+60000
  await send({kind:'test60',player,target:digest(endpoint),at})
  return {ok:true,at}
}
async function dispatch(job){
  if(job?.kind==='test60'){
    if(!Number.isFinite(job.at)||Date.now()>job.at+60000)return
    if(job.at>Date.now()+1000)return send(job)
    const device=(await pool.query('select d.* from lunar.devices d join ponto.membros m on m.perfil=d.player and m.ativo where d.player=$1',[job.player])).rows.find(d=>digest(d.endpoint)===job.target)
    if(!device)return
    return sendOnce(device,{wave:'test60:'+job.at,title:'Lunar Stars · Teste de 1 minuto',body:'O aviso chegou! Confira se o celular também tocou.'})
  }
  if(!job?.id||!Number.isFinite(job.at)||!Number.isFinite(job.ts))return
  if(job.at>Date.now()+1000)return send(job)
  const event=(await pool.query("select x from moonval_state s,lateral jsonb_array_elements(data->'events') x where s.id='main' and x->>'id'=$1",[job.id])).rows[0]?.x
  if(!event||start(event)!==job.ts)return
  // Older events already in the queue have only a kickoff and two late jobs.
  if(training(event)&&!job.v&&job.at===job.ts){
    await Promise.all([1,2,3].map(n=>send({...job,at:job.ts+n*60000,v:2})))
  }
  const devices=(await pool.query('select d.* from lunar.devices d join ponto.membros m on m.perfil=d.player and m.ativo')).rows
  await Promise.all(devices.map(async d=>{
    for(const msg of due([event],d,Date.now()))await sendOnce(d,msg,training(event)?job.id:null)
  }))
}
async function sendOnce(d,msg,trainingId=null){
  const args=[d.endpoint,msg.wave]
  const claimed=await pool.query(`insert into lunar.sent(endpoint,wave)
    select d.endpoint,$2 from lunar.devices d join ponto.membros m on m.perfil=d.player and m.ativo
    where d.endpoint=$1 and d.player=$3 and not exists(
      select 1 from ponto.lista l where l.treino=$4 and l.pessoa=m.uid and l.entrada is not null
    ) on conflict do nothing`,[...args,d.player,trainingId])
  if(!claimed.rowCount)return
  try{await deliver(d.sub,msg,trainingId||msg.wave.startsWith('test60:')?45:120)}catch(e){
    if([404,410].includes(e.statusCode))await pool.query('delete from lunar.devices where endpoint=$1 and player=$2',[d.endpoint,d.player])
    else{await pool.query('delete from lunar.sent where endpoint=$1 and wave=$2',args);throw e}
  }
}
async function deliver(sub,msg,TTL=120){
  const {VAPID_EMAIL,VAPID_PUBLIC,VAPID_PRIVATE}=process.env
  push.setVapidDetails('mailto:'+VAPID_EMAIL,VAPID_PUBLIC,VAPID_PRIVATE)
  await push.sendNotification(sub,JSON.stringify(msg),{TTL,urgency:'high',timeout:7000})
}
module.exports={queue,dispatch,schedule,scheduleTest,deliver}
