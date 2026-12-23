const {pool,limit,password,randomBytes,digest,fail,tx}=require('./db')
const {waitUntil}=require('@vercel/functions')
const transport=require('./gmail')
async function send(email){
  const a=(await pool.query('select id,hash from lunar.accounts where email=$1',[email])).rows[0]
  if(!a||a.hash==='disabled')return
  const token=randomBytes(32).toString('hex')
  await pool.query("insert into lunar.reset_links values($1,$2,$3,now()+interval '20 minutes') on conflict(uid) do update set code=excluded.code,binding=excluded.binding,expires=excluded.expires",[a.id,digest(token),digest(email+a.hash)])
  const {smtp,from}=await transport(pool)
  const url='https://lunarstars.vercel.app/#reset='+token
  await smtp.sendMail({from,to:email,subject:'☾ Lunar Stars · Redefinir senha',text:'Oii! 💜\n\nPara escolher uma nova senha da Lunar Stars, abra o link em até 20 minutos. Ele funciona uma só vez.\n\n'+url+'\n\nSe você não pediu a troca, ignore este e-mail. Nunca compartilhe o link.\n\nLunar Stars ☾ ⋆｡°✩'})
}
async function recovery(req,b){
  await limit('recover-ip:'+String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0],25)
  await pool.query('create table if not exists lunar.reset_links(uid uuid primary key references lunar.accounts on delete cascade,code text unique,binding text,expires timestamptz)')
  if(b.action==='forgot'){
    const email=String(b.email||'').trim().toLowerCase()
    if(email.length>254||!/^[-a-z0-9_.+%]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))fail(400,'Confira o e-mail.')
    await limit('recover:'+email,3)
    waitUntil(send(email).catch(()=>console.error('Falha no envio de recuperação Lunar')))
    return {ok:true}
  }
  const bad=()=>fail(400,'Link inválido ou vencido. Solicite outro no login.')
  if(typeof b.code!=='string'||! /^[a-f0-9]{64}$/.test(b.code))bad()
  if(typeof b.next!=='string'||b.next.length<8||b.next.length>256)fail(400,'Use de 8 a 256 caracteres.')
  return tx({headers:{}},async db=>{
    const r=(await db.query('delete from lunar.reset_links where code=$1 and expires>now() returning uid,binding',[digest(b.code)])).rows[0]
    if(!r)bad()
    const a=(await db.query('select email,hash from lunar.accounts where id=$1 for update',[r.uid])).rows[0]
    if(!a||digest(a.email+a.hash)!==r.binding)bad()
    await db.query('update lunar.accounts set hash=$1 where id=$2',[await password(b.next),r.uid])
    await db.query('delete from lunar.sessions where uid=$1',[r.uid])
    return {ok:true}
  },false)
}
module.exports=recovery
