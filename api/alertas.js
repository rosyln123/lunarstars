const {handler,tx,limit,fail}=require('../lib/db')
const {deliver,scheduleTest}=require('../lib/jobs')
function valid(sub) {
  try {
    const u=new URL(sub.endpoint)
    return u.protocol==='https:' && !u.port && !u.username && !u.password &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(u.hostname)
      && sub.endpoint.length<2000 && /^[\w-]{87}$/.test(sub.keys.p256dh) && /^[\w-]{22}$/.test(sub.keys.auth)
  } catch {return false}
}

module.exports=handler(async req=>{
  if(req.method==='GET')return {key:process.env.VAPID_PUBLIC}
  const {action,sub}=req.body||{}
  if(req.method!=='POST'||!valid(sub))fail(400,'Inscrição inválida.')
  const result=await tx(req,async(db,m)=>{
    if(!m.perfil)fail(403,'Sem vínculo.')
    if(action==='ativar'){
      await db.query('insert into lunar.devices(endpoint,player,sub) values($1,$2,$3) on conflict(endpoint) do update set player=excluded.player,sub=excluded.sub',[sub.endpoint,m.perfil,sub])
    }else if(action==='sair'){
      await db.query('delete from lunar.devices where endpoint=$1 and player=$2',[sub.endpoint,m.perfil])
    }else if(action==='teste'||action==='teste60'){
      if(!(await db.query('select 1 from lunar.devices where endpoint=$1 and player=$2 and sub=$3',[sub.endpoint,m.perfil,sub])).rowCount)fail(400,'Ative novamente.')
      return m.perfil
    }else fail(400,'Ação inválida.')
  })
  if(result){
    await limit('push:'+result,8)
    if(action==='teste60')return scheduleTest(result,sub.endpoint)
    await deliver(sub,{title:'Lunar Stars',body:'Notificações de treino ativadas!',wave:'teste',testId:/^[a-f0-9-]{36}$/.test(req.body.testId)?req.body.testId:undefined})
  }
  return {ok:true}
})
