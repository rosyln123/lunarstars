const mail = require('nodemailer')
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const {GMAIL_APP_PASSWORD,LUNAR_TOKEN}=process.env
  const from=process.env.VAPID_EMAIL
  const {alvo,decisao}=req.body||{}
  if(req.method!=='POST'||!req.headers.authorization?.startsWith('Bearer ')||
     typeof alvo!=='string'||!['approved','disapproved'].includes(decisao)) return res.status(400).end()
  if(!from||!GMAIL_APP_PASSWORD||!LUNAR_TOKEN)return res.status(503).json({error:'Envio Gmail ainda não configurado.'})
  async function rpc(concluir){
    const r=await fetch('https://obsrdactvnuzgdbnatdm.supabase.co/rest/v1/rpc/lunar_resultado',{
      method:'POST',headers:{apikey:'sb_publishable_z1qQyubTNISYm2TrCD6YwA_EfpKUptD',Authorization:req.headers.authorization,'Content-Type':'application/json'},
      body:JSON.stringify({segredo:LUNAR_TOKEN,alvo,decisao,concluir})
    })
    if(!r.ok)throw Error()
    return r.json()
  }
  try{
    const to=await rpc(false)
    if(!to)return res.status(409).json({error:'Confira o vínculo de e-mail ou se já houve envio.'})
    const smtp=mail.createTransport({service:'gmail',auth:{user:from,pass:GMAIL_APP_PASSWORD.replace(/\s/g,'')},connectionTimeout:9000})
    const result=decisao==='approved'?'Parabéns! Você passou no tryout da Lunar Stars. Fale com a liderança para combinar os próximos passos.':'Desta vez, você não passou no tryout da Lunar Stars. Agradecemos seu tempo e sua dedicação. Se quiser conversar sobre o resultado, responda a este e-mail.'
    await smtp.sendMail({from:{name:'Lunar Stars',address:from},to:{address:to,name:''},subject:'Lunar Stars • Resultado do tryout',text:'Olá!\n\n'+result+'\n\nEquipe Lunar Stars'})
    await rpc(true)
    return res.json({ok:true})
  }catch{return res.status(502).json({error:'Envio não confirmado. Confira a conta da liderança e o Gmail.'})}
}
