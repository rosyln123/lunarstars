const {test}=require('node:test')
const assert=require('node:assert/strict')
const mail=require('nodemailer')
require('../lib/db').tx=async(req,fn)=>fn({query:async(sql,args)=>({rows:[{nome:'Lua <teste>',destino:args[2]?'ok':'valid@example.org'}]})},{admin:true})
const handler=require('../api/resultado')
test('destinatário confirmado pelo banco e mensagens distintas',async()=>{
  process.env.LUNAR_TOKEN='mock'
  process.env.GMAIL_USER='team@example.org'
  process.env.GMAIL_APP_PASSWORD='mock'
  const res={setHeader(){},status(n){this.code=n;return this},end(){},json(v){this.data=v}}
  const msgs=[]
  mail.createTransport=()=>({sendMail:async m=>msgs.push(m)})
  for(const decisao of ['approved','disapproved']){
    await handler({method:'POST',headers:{authorization:'Bearer mock'},body:{alvo:'1',decisao,to:'wrong@example.org'}},res)
    assert.equal(res.data.ok,true)
  }
  assert.match(msgs[0].html,/Lua &lt;teste&gt;/)
  assert.equal(msgs[0].to.address,'valid@example.org')
  assert.match(msgs[0].text,/Você passou/)
  assert.match(msgs[1].text,/não passou/)
  await handler({method:'POST',headers:{},body:{}},res)
  assert.equal(res.code,400)
})
