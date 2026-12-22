const {tx}=require('../lib/db')
const {mensagem}=require('../lib/mensagens')
const transport=require('../lib/gmail')
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const {alvo,decisao}=req.body||{}
  if(req.method!=='POST'||!req.headers.authorization?.startsWith('Bearer ')||
     typeof alvo!=='string'||!['approved','disapproved'].includes(decisao)) return res.status(400).end()
  const rpc=(db,done)=>db.query('select lunar_resultado($1,$2,$3) as destino,(select nome from ponto.membros where perfil=$1) as nome',[alvo,decisao,done])
  let accepted=false
  try{
    const job=await tx(req,async(db,m)=>{
      if(!m?.admin)return {error:'Somente a liderança pode enviar resultados.'}
      const client=await transport(db)
      const {destino:to,nome}=(await rpc(db,false)).rows[0]
      if(to)return {...client,to,nome}
      const state=(await db.query('select enviado from ponto.entregas where perfil=$1 and decisao=$2',[alvo,decisao])).rows[0]
      if(state?.enviado)return {sent:true}
      return {error:state?'Confira o vínculo e aguarde 5 minutos entre tentativas.':'Falta vincular um e-mail ativo ao perfil da candidata.'}
    })
    if(job.sent)return res.json({ok:true})
    if(job.error)return res.status(409).json(job)
    const {smtp,from,to,nome}=job
    await smtp.sendMail({from:{name:'Lunar Stars',address:from},to:{address:to,name:''},...mensagem(nome,decisao)})
    accepted=true
    await tx(req,db=>rpc(db,true))
    return res.json({ok:true})
  }catch(e){
    const reason={CONFIG:'Configure a conta e a senha de aplicativo do Gmail.',EAUTH:'Gmail recusou o login. Confira a senha de aplicativo da conta remetente.',ETIMEDOUT:'Tempo de conexão com o Gmail esgotado.',EENVELOPE:'Gmail recusou o destinatário.',P0001:'Confira a permissão e o resultado salvo.'}
    return res.status(502).json({error:accepted?'Gmail aceitou a mensagem. Confira os enviados antes de repetir.':reason[e.code]||'Envio não confirmado. Confira os enviados no Gmail.'})
  }
}
