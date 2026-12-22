const {tx}=require('../lib/db')
const {mensagem}=require('../lib/mensagens')
const mail = require('nodemailer')
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const {GMAIL_APP_PASSWORD}=process.env
  const from=process.env.VAPID_EMAIL
  const {alvo,decisao}=req.body||{}
  if(req.method!=='POST'||!req.headers.authorization?.startsWith('Bearer ')||
     typeof alvo!=='string'||!['approved','disapproved'].includes(decisao)) return res.status(400).end()
  if(!from||!GMAIL_APP_PASSWORD)return res.status(503).json({error:'Envio Gmail ainda não configurado.'})
  async function rpc(concluir){
    return tx(req,async db=>(await db.query('select lunar_resultado($1,$2,$3) as destino,(select nome from ponto.membros where perfil=$1) as nome',[alvo,decisao,concluir])).rows[0])
  }
  try{
    const {destino:to,nome}=await rpc(false)
    if(!to)return res.status(409).json({error:'Confira o vínculo de e-mail ou se já houve envio.'})
    const smtp=mail.createTransport({service:'gmail',auth:{user:from,pass:GMAIL_APP_PASSWORD.replace(/\s/g,'')},connectionTimeout:9000})
    await smtp.sendMail({from:{name:'Lunar Stars',address:from},to:{address:to,name:''},...mensagem(nome,decisao)})
    await rpc(true)
    return res.json({ok:true})
  }catch{return res.status(502).json({error:'Envio não confirmado. Confira a conta da liderança e o Gmail.'})}
}
