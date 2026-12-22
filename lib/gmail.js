const mail=require('nodemailer')
async function transport(db){
  const from=process.env.GMAIL_USER || (await db.query('select sender from lunar.mail_settings where id=1')).rows[0]?.sender
  const pass=process.env.GMAIL_APP_PASSWORD?.replace(/\s/g,'')
  if(!from||!pass)throw Object.assign(Error(),{code:'CONFIG'})
  const smtp=mail.createTransport({service:'gmail',auth:{user:from,pass},connectionTimeout:9000,greetingTimeout:9000,socketTimeout:15000})
  return {smtp,from}
}
module.exports=transport
if(require.main===module && process.env.VERCEL_ENV==='production'){
  const {pool}=require('./db')
  ;(async()=>{
    let result='OK'
    try{const {smtp}=await transport(pool);await smtp.verify()}
    catch(e){result=String(e.code||'ERROR').slice(0,25)}
    console.log('Gmail SMTP',result)
    await pool.query('update lunar.mail_settings set diagnostic=$1,checked_at=now() where id=1',[result])
  })().catch(()=>console.warn('Diagnóstico indisponível')).finally(()=>pool.end())
}
