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
test('programa novo treino, aviso e três horários sem consultar o banco a cada minuto',async()=>{
  const {queue,schedule}=require('../lib/jobs')
  const sends=[]
  queue.send=async(topic,body,opts)=>sends.push({topic,body,opts})
  const now=Date.now
  try{
    Date.now=()=>start-3600000
    await schedule(e)
    assert.deepEqual(sends.map(s=>s.opts.delaySeconds).sort((a,b)=>a-b),[0,2700,3600,3900,4200])
    assert(sends.every(s=>s.topic==='lunar-avisos'))
  }finally{Date.now=now}
})
