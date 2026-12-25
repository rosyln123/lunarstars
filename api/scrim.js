const {pool,limit,tx,handler,fail,digest,randomBytes}=require('../lib/db')
const {randomInt}=require('node:crypto')
const transport=require('../lib/gmail')
const id=()=>randomBytes(32).toString('hex')
const check=(v,msg='Confira os dados da solicitação.')=>{if(!v)fail(400,msg)}
const run=fn=>tx({headers:{}},fn,false)
const maps='Abyss Ascent Bind Breeze Corrode Fracture Haven Icebox Lotus Pearl Split Summit Sunset'.split(' ')
async function init(db){
 if((await db.query("select to_regclass('lunar.scr82_requests') as ready")).rows[0].ready)return
 await db.query('select pg_advisory_xact_lock(828219)')
 for(const sql of `
 create table if not exists lunar.scr82_codes(id text primary key,email text,proof text,expires timestamptz);
 create table if not exists lunar.scr82_accounts(email text primary key,role text,team jsonb);
 create table if not exists lunar.scr82_sessions(token text primary key,email text references lunar.scr82_accounts,expires timestamptz);
 create table if not exists lunar.scr82_requests(id serial primary key,email text references lunar.scr82_accounts,team jsonb,match jsonb,created timestamptz default now(),state text default 'Pendente',staff text,mail text,attempt timestamptz);
 create index if not exists scr82_email on lunar.scr82_requests(email,id)`.split(";"))await db.query(sql)
}
async function mail(to,subject,text){
 const {smtp,from}=await transport(pool)
 const sent=await smtp.sendMail({from,to,subject:'Lunar Stars · '+subject,text:text+'\n\nLunar Stars ☾\nhttps://lunarstars.vercel.app/scrim.html'})
 if(!sent.accepted?.length)throw Error('SMTP')
}
function teamData(b){
 const str=(s,n=70)=>{check(typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x1f]/.test(s),'Preencha todos os campos do elenco.');return s.trim()}
 check(Array.isArray(b.players)&&b.players.length>=5&&b.players.length<=7&&b.consent===true)
 const slots=new Set()
 const players=b.players.map(p=>{
  check(p&&Number.isInteger(p.slot)&&p.slot>=1&&p.slot<=7&&!slots.has(p.slot))
  slots.add(p.slot)
  check(Number.isInteger(p.age)&&p.age>=1&&p.age<=120,'Confira a idade.')
  const tracker=str(p.tracker,400)
  check(/^https:\/\/(www\.)?tracker\.gg\/valorant\/profile\/riot\/[^/?#\s]+/i.test(tracker),'Use o link do perfil de Valorant no Tracker.gg.')
  return {slot:p.slot,name:str(p.name),nick:str(p.nick),age:p.age,discord:str(p.discord),rank:str(p.rank),tracker}
 })
 check([1,2,3,4,5].every(i=>slots.has(i)),'Informe os cinco titulares.')
 return {title:str(b.title,60),contact:str(b.contact),players}
}
async function staff(req){
 const b=req.body
 const result=await tx(req,async(db,m)=>{
  if(!m?.perfil||!m.admin)fail(403,'Acesso da liderança.')
  await init(db)
  if(b.op==='scrim.staff'){
   const offset=Number(b.offset)||0
   check(Number.isSafeInteger(offset)&&offset>=0)
   return {items:(await db.query("select r.*,a.role from lunar.scr82_requests r join lunar.scr82_accounts a using(email) order by id desc limit 21 offset $1",[offset])).rows}
  }
  check(Number.isInteger(b.id))
  const retry=b.op==='scrim.retry'
  check(retry||b.op==='scrim.decide'&&['Aceita','Recusada'].includes(b.state))
  const {rows}=await db.query(`update lunar.scr82_requests set mail='Enviando',attempt=now(),${retry?'staff=staff':"state=$2,staff=$3"} where id=$1 and ${retry?"(mail='Falhou' or (mail='Enviando' and attempt<now()-interval '5 minutes'))":"state='Pendente'"} returning *`,retry?[b.id]:[b.id,b.state,m.perfil])
  if(!rows.length)fail(409,'Pedido já atualizado. Reabra a aba.')
  return rows[0]
 })
 if(!result.id)return result
 const {email,state,match,team}=result
 let status='Enviado'
 try{
  await mail(email,'Scrim '+state.toLowerCase(),`Olá, equipe ${team.title}!\n\n${state==='Aceita'?'Sua scrim com a Lunar foi aceita! Nos vemos no servidor.':'Desta vez, não conseguimos aceitar a scrim. Vocês podem sugerir outro horário pelo portal.'}\n\n${match.date.slice(0,10).split('-').reverse().join('/')} às ${match.date.slice(11)} (Brasília) · ${match.format}\nMapas solicitados · ${match.maps.join(', ')}`)
 }catch{status='Falhou'}
 await pool.query('update lunar.scr82_requests set mail=$2 where id=$1',[result.id,status])
 return {mail:status}
}
module.exports= (req,res)=>handler(async r=>{
 if(r.method!=='POST')fail(405,'Use o portal.')
 const b=r.body||{},op=b.op
 const ip=r.headers['x-real-ip']||r.headers['x-forwarded-for']||'guest'
 const cookie=v=>res.setHeader('Set-Cookie','__Host-scrim='+v+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(v?604800:0))
 if(op==='code'){
  const email=String(b.email||'').trim().toLowerCase()
  check(email.length<255&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email),'E-mail inválido.')
  await limit('scr-ip'+ip,10);await limit('scr-email'+email,4)
  const challenge=id(),code=String(randomInt(10000000,100000000))
  await run(async db=>{
   await init(db)
   await db.query('delete from lunar.scr82_codes where expires<now()')
   await db.query('delete from lunar.scr82_sessions where expires<now()')
   await db.query("insert into lunar.scr82_codes values($1,$2,$3,now()+interval '10 minutes')",[challenge,email,digest(challenge+code)])
  })
  try{await mail(email,'Código de acesso',code+' é seu código para o portal de scrims. Vale por 10 minutos. Não compartilhe. Se não pediu, ignore.')}
  catch{fail(503,'O envio do código falhou. Tente mais tarde.')}
  return {challenge}
 }
 if(op==='verify'){
  check(/^[a-f0-9]{64}$/.test(b.challenge)&&/^\d{8}$/.test(b.code))
  await limit('scr-check'+ip,25);await limit('scr-code'+b.challenge,6)
  const token=id()
  await run(async db=>{
   const email=(await db.query('delete from lunar.scr82_codes where id=$1 and proof=$2 and expires>now() returning email',[b.challenge,digest(b.challenge+b.code)])).rows[0]?.email
   check(email,'Código inválido ou vencido.')
   if(b.role){check(['Capitão','Dono'].includes(b.role));await db.query('insert into lunar.scr82_accounts(email,role) values($1,$2) on conflict do nothing',[email,b.role])}
   if(!(await db.query('select 1 from lunar.scr82_accounts where email=$1',[email])).rows.length)fail(404,'Use Criar conta para o primeiro acesso.')
   await db.query("insert into lunar.scr82_sessions values($1,$2,now()+interval '7 days')",[digest(token),email])
  })
  cookie(token);return {ok:true}
 }
 const token=r.headers.cookie?.match(/(?:^|;\s*)__Host-scrim=([a-f0-9]{64})(?:;|$)/)?.[1]
 if(!token)fail(401,'Entre no portal.')
 if(op==='request')await limit('scr-post'+ip,15)
 return run(async db=>{
  const user=(await db.query('select a.* from lunar.scr82_accounts a join lunar.scr82_sessions s using(email) where token=$1 and expires>now() for update of a',[digest(token)])).rows[0]
  if(!user)fail(401,'Entre de novo.')
  if(op==='exit'){await db.query('delete from lunar.scr82_sessions where token=$1',[digest(token)]);cookie('');return {ok:true}}
  if(op==='save'){
   check(user.email===b.email,'Conta alterada. Atualize a página.')
   user.team=teamData(b)
   await db.query('update lunar.scr82_accounts set team=$2 where email=$1',[user.email,user.team])
  }else if(op==='request'){
   check(user.team?.contact,"Complete o contato do representante em Meu time.")
   if((await db.query("select to_regclass('lunar.lab81') as ready")).rows[0].ready&&(await db.query("select 1 from lunar.lab81 where kind='site' and not gone and body->>'open'='sim' and body->>'scrims'!='sim'")).rows.length)fail(409,'A Lunar pausou os pedidos de scrim.')
   check(user.team&&b.email===user.email&&['MD1','MD2','MD3'].includes(b.format))
   check(Array.isArray(b.maps)&&b.maps.length&&b.maps.length<=maps.length&&b.maps.every(x=>maps.includes(x))&&new Set(b.maps).size===b.maps.length,'Selecione os mapas.')
   const time=new Date(b.date+':00-03:00')
   check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.date)&&time>Date.now()&&new Date(+time-10800000).toISOString().slice(0,16)===b.date,'Escolha uma data futura válida em Brasília.')
   const match={date:b.date,maps:b.maps,format:b.format}
   check(!(await db.query("select 1 from lunar.scr82_requests where email=$1 and match->>'date'=$2 and state!='Recusada'",[user.email,b.date])).rows.length,'Você já tem um pedido nesse horário.')
   await db.query('insert into lunar.scr82_requests(email,team,match) values($1,$2,$3)',[user.email,user.team,match])
  }else check(op==='me')
  return {...user,items:(await db.query("select id,team->>'title' as title,match,state,created from lunar.scr82_requests where email=$1 order by id desc",[user.email])).rows}
 })
})(req,res)
module.exports.staff=staff
