const {Pool}=require('pg')
const {createHash,randomBytes,scrypt,timingSafeEqual}=require('node:crypto')
const derive=require('node:util').promisify(scrypt)
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:12000,idleTimeoutMillis:8000,allowExitOnIdle:true})
const digest=x=>createHash('sha256').update(x).digest('hex')
function fail(status,message){throw Object.assign(Error(message),{status})}
async function password(value,stored){
  const salt=stored?.split(':')[0]||randomBytes(16).toString('hex')
  const key=await derive(value,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
  return stored?timingSafeEqual(Buffer.from(stored.split(':')[1],'hex'),key):salt+':'+key.toString('hex')
}
async function limit(k,max,executor=pool){
  const r=await executor.query(`insert into lunar.limits values($1,1,now()+interval '15 minutes') on conflict(k) do update
   set hits=case when lunar.limits.until_at<now() then 1 else lunar.limits.hits+1 end,
   until_at=case when lunar.limits.until_at<now() then now()+interval '15 minutes' else lunar.limits.until_at end returning hits`,[digest(k)])
  if(r.rows[0].hits>max)fail(429,'Muitas tentativas. Aguarde 15 minutos.')
}
function leadershipRole(user,roles=[],audit=false){
    const key=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/[\p{M}\p{P}\p{S}\p{Z}\p{Cf}\s]/gu,'')
    if(!user || (user.accountStatus && user.accountStatus!=='approved') || key(user.hierarchy)==='tryout')return false
    const valid=value=>['capita','capitao','dona','manager','adm'].includes(key(value)) || (!audit && ['igl','gl','capital'].includes(key(value)))
    return valid(user.hierarchy) || (roles||[]).some(role=>role.id!=null && (user.roleIds||[]).some(id=>String(id)===String(role.id)) && valid(role.name))
}
// A device reference alone cannot authenticate. Require the matching host-only cookie.
const deviceRef=token=>'device.'+digest('device:'+token)
const cookieToken=req=>req.headers.cookie?.match(/(?:^|;\s*)__Host-lunar=([a-f0-9]{64})(?:;|$)/)?.[1]
function deviceCookie(res,token){
  res.setHeader('Set-Cookie','__Host-lunar='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(token?34560000:0))
}
async function tx(req,fn,requireAuth=true){
  const db=await pool.connect()
  try{
    await db.query('begin')
    let member
    if(req.headers.authorization?.startsWith('Bearer device.')){
      const token=cookieToken(req)
      if(!token||req.headers.authorization!=='Bearer '+deviceRef(token))fail(401,'Entre novamente.')
      req.headers.authorization='Bearer '+token
    }
    const bearer=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    if(bearer){
      member=(await db.query(`select s.uid,m.perfil,m.admin from lunar.sessions s left join ponto.membros m on s.uid=m.uid and m.ativo where s.digest=$1 and s.expires>now()`,[digest(bearer)])).rows[0]
      if(member?.perfil){
        // Only server-stored roles on confirmed, active memberships count.
        const {rows}=await db.query(`select x as player,s.data->'customRoles' as roles,a.email_confirmed_at
          from moonval_state s join lunar.accounts a on a.id=$1,
          lateral jsonb_array_elements(s.data->'roster') x
          where s.id='main' and x->>'id'=$2 for share of s`,[member.uid,member.perfil])
        const current=rows[0]
        if(!current)fail(403,"Perfil removido. Em Criar conta, envie uma nova ficha com o mesmo e-mail e a senha anterior.")
        const allowed=!!current?.email_confirmed_at && leadershipRole(current.player,current.roles)
        member.audit=allowed && leadershipRole(current.player,current.roles,true)
        if(allowed!==member.admin){
          await db.query('update ponto.membros set admin=$1 where uid=$2 and ativo',[allowed,member.uid])
          member.admin=allowed
        }
      }
      if(member)await db.query("select set_config('lunar.uid',$1,true)",[member.uid])
    }
    if(requireAuth&&!member)fail(401,'Entre novamente.')
    const result=await fn(db,member)
    await db.query('commit')
    return result
  }catch(e){await db.query('rollback').catch(()=>{});throw e}finally{db.release()}
}
const handler=fn=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  try{
    if(!process.env.DATABASE_URL)fail(503,'Banco não configurado.')
    if(req.method==='POST'&&!req.headers['content-type']?.includes('application/json'))fail(415,'Formato inválido')
    const action=req.method==='POST'&&req.body?.action
    const saved=cookieToken(req)
    const usingDevice=saved&&req.headers.authorization==='Bearer '+deviceRef(saved)
    const result=await fn(req)
    const remember=(action==='login'||action==='activate')&&req.body.remember===true&&result?.access_token
    if(remember||(usingDevice&&action==='me'&&result?.perfil)){
      const token=remember||saved
      const renewed=await pool.query("update lunar.sessions set expires=now()+interval '400 days' where digest=$1 and expires>now()",[digest(token)])
      if(!renewed.rowCount)fail(401,'Entre novamente.')
      deviceCookie(res,token)
      if(remember)result.access_token=deviceRef(token)
    }else if(usingDevice&&action==='logout'&&result?.ok)deviceCookie(res,'')
    return res.status(200).json(result)
  }catch(e){
    const status=e.status|| (e.code==='P0001'?403:e.code==='23505'?409:500)
    if(status===500)console.error('Falha Lunar',e.code||e.name)
    return res.status(status).json({error:e.status||e.code==='P0001'?e.message:'Não foi possível concluir. Confira os dados e atualize a página.'})
  }
}
module.exports={leadershipRole,pool,password,limit,tx,digest,fail,handler,randomBytes}
