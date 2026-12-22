const {test}=require('node:test')
const assert=require('node:assert/strict')
const {due}=require('../lib/waves')
const e={id:'a',date:'2030-12-01',time:'14:00',advanceMinutes:15,confirmedIds:['p']}
const start=Date.parse('2030-12-01T17:00Z')
const jobs=(min,device={player:'p'})=>due([e],device,start+min*60000)
test('aviso e início mesmo após confirmar',()=>{
  assert.equal(jobs(-16).length,0)
  assert.match(jobs(-15)[0].title,/15 min/)
  assert.match(jobs(0)[0].title,/lobby/)
  assert.equal(jobs(5).length,0)
  assert.equal(jobs(10,{player:'b'}).length,1)
  assert.equal(jobs(20,{player:'b'}).length,0)
})
test('não repetir envio já registrado',()=>{
  assert.equal(jobs(1,{sent:[jobs(0)[0].wave]}).length,0)
})
test('criação e teste',()=>{
  assert.equal(due([{...e,createdAt:start-3600000}],{},start-3600000)[0].title,'Novo compromisso')
  assert.equal(due([],{teste:new Date(start).toISOString()},start).length,1)
})
test('API recusa chamada sem token e envia push simulado no cron',async()=>{
  const push=require('web-push')
  const keys=push.generateVAPIDKeys()
  Object.assign(process.env,{VAPID_PUBLIC:keys.publicKey,VAPID_PRIVATE:keys.privateKey,VAPID_EMAIL:'teste@example.org',LUNAR_TOKEN:'a'.repeat(64)})
  const api=require('../api/alertas')
  const res={setHeader(){},json(v){this.data=v},status(n){this.code=n;return this}}
  const req={method:'POST',headers:{},body:{}}
  await api(req,res)
  assert.equal(res.code,400)
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:keys.publicKey,auth:'a'.repeat(22)}}
  const calls=[]
  global.fetch=async(_,opts)=>{
    const {operacao}=JSON.parse(opts.body)
    calls.push(operacao)
    return {ok:true,json:async()=>({devices:[{sub,teste:new Date().toISOString()}],events:[]})}
  }
  push.sendNotification=async(s,msg)=>assert.match(JSON.parse(msg).body,/Teste recebido/)
  req.headers.authorization='Bearer '+process.env.LUNAR_TOKEN
  await api(req,res)
  assert.equal(res.data.enviados,1)
  assert.deepEqual(calls,['fila','ok'])
})
