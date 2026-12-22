const {test}=require('node:test')
const assert=require('node:assert/strict')
const mail=require('nodemailer')
const handler=require('../api/resultado')
test('destinatário confirmado pelo banco e mensagens distintas',async()=>{
  process.env.LUNAR_TOKEN='mock'
  process.env.VAPID_EMAIL='team@example.org'
  process.env.GMAIL_APP_PASSWORD='mock'
  const res={setHeader(){},status(n){this.code=n;return this},end(){},json(v){this.data=v}}
  const msgs=[]
  mail.createTransport=()=>({sendMail:async m=>msgs.push(m)})
  global.fetch=async(_,opts)=>({ok:true,json:async()=>JSON.parse(opts.body).concluir?'ok':'valid@example.org'})
  for(const decisao of ['approved','disapproved']){
    await handler({method:'POST',headers:{authorization:'Bearer mock'},body:{alvo:'1',decisao,to:'wrong@example.org'}},res)
    assert.equal(res.data.ok,true)
  }
  assert.equal(msgs[0].to.address,'valid@example.org')
  assert.match(msgs[0].text,/Parabéns/)
  assert.match(msgs[1].text,/não passou/)
  await handler({method:'POST',headers:{},body:{}},res)
  assert.equal(res.code,400)
})
