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
test('scrim com confirmação ainda lembra até +5 e o ponto encerra as ondas',()=>{
  const treino={...e,type:'Scrim'}
  for(const n of [-15,-5,0,1,2,3,5]){
    const t=start+n*60000
    const [msg]=due([treino],{player:'p'},t)
    assert.ok(msg?.title)
    assert.deepEqual(due([treino],{player:'p',checkedIn:true},t),[])
    assert.deepEqual(due([treino],{player:'p',sent:[msg.wave]},t),[])
  }
  for(const n of [-10,4,6,10])assert.deepEqual(due([treino],{},start+n*60000),[])
})
test('treino sem antecedência respeita o ajuste e teste privado espera 60 segundos',async()=>{
  const {offsets}=require('../lib/waves')
  assert.deepEqual(offsets({type:'Treino',advanceMinutes:0}),[0,1,2,3,5])
  const {queue,scheduleTest}=require('../lib/jobs')
  let job
  queue.send=async(topic,body,opts)=>{job={body,opts}}
  await scheduleTest('p','https://example.org/phone')
  assert.equal(job.opts.delaySeconds,60)
  assert.equal(job.body.kind,'test60')
  assert.equal(job.body.player,'p')
  assert(!JSON.stringify(job).includes('example.org'))
})
