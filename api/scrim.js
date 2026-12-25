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
 return {...profile(b),title:str(b.title,60),contact:str(b.contact),players}
}
const stamp=d=>Date.parse(d+':00-03:00')
function future(d){
 const t=stamp(d)
 return typeof d==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(d)&&t>Date.now()&&new Date(t-10800000).toISOString().slice(0,16)===d
}
function profile(b){
 const out={}
 for(const [key,max] of Object.entries({tag:10,bio:240,social:140,logo:40000,banner:105000})){
  const v=b[key]??''
  check(typeof v==='string'&&v.length<=max&&!v.includes('\0'),'Confira o perfil e o tamanho das imagens.')
  if(v&&(key==='logo'||key==='banner'))check(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(v))
  out[key]=v
 }
 return out
}
const minutes=format=>({MD1:60,MD2:120,MD3:180})[String(format||'').toUpperCase()]||60
const overlaps=(a,b)=>stamp(a.date)<stamp(b.date)+minutes(b.format)*60000&&stamp(b.date)<stamp(a.date)+minutes(a.format)*60000
const types=['Competitivo','Treino de execução','Teste de composição','Preparação para campeonato']
function preferences(b){
 const training=b.training??types[0],permissions=b.permissions??[]
 check(types.includes(training)&&Array.isArray(permissions)&&permissions.length<=3&&permissions.every(v=>['Resultados','Gravação','Transmissão'].includes(v)))
 return {training,permissions:[...new Set(permissions)]}
}
const window88=m=>Date.now()>=stamp(m.date)-1800000&&Date.now()<stamp(m.date)+minutes(m.format)*60000
async function present88(db,rows,internal){
 const ids=rows.filter(x=>x.match.room&&x.state==='Aceita').map(x=>x.match.room)
 const veto=ids.length?(await db.query("select id,body->'series' as series from lunar.veto where id=any($1::int[])",[ids])).rows:[]
 for(const r of rows){
  const m=r.match
  const series=veto.find(v=>v.id===m.room)?.series
  if(series)m.finalMaps=series.map(x=>x.map)
  if(r.state!=='Aceita'||!window88(m)||(!internal&&!m.away))delete m.lobby
  if(r.state!=='Aceita')delete m.codes
 }
}
async function settings(db,lock=false){
 if(!(await db.query("select to_regclass('lunar.options84') as ready")).rows[0].ready){
  await db.query('select pg_advisory_xact_lock(848484)')
  await db.query('create table if not exists lunar.options84(id int primary key,body jsonb)')
  await db.query(`insert into lunar.options84 values(1,'{"slots":[],"rules":"","limited":false,"rev":0}') on conflict do nothing`)
 }
 const config=(await db.query('select body from lunar.options84 where id=1'+(lock?' for update':''))).rows[0].body
 const busy=(await db.query("select e->>'date'||'T'||left(e->>'time',5) as date,e->>'format' as format from moonval_state s,lateral jsonb_array_elements(s.data->'events') e where s.id='main' union select match->>'date',match->>'format' from lunar.scr82_requests where state='Aceita'")).rows
 config.slots=config.slots.filter(future)
 const byFormat={}
 for(const format of ['MD1','MD2','MD3'])byFormat[format]=config.slots.filter(date=>!busy.some(x=>overlaps(x,{date,format})))
 return {...config,available:byFormat.MD1,byFormat,busy}
}
function validMatch(b,c){
 check(future(b.date),'Escolha uma data futura em Brasília.')
 check(['MD1','MD2','MD3'].includes(b.format)&&Array.isArray(b.maps)&&b.maps.length&&b.maps.length<=maps.length&&b.maps.every(x=>maps.includes(x))&&new Set(b.maps).size===b.maps.length,'Confira formato e mapas.')
 check(!c.busy.some(x=>overlaps(x,b))&&(!c.limited||c.available.includes(b.date)),'Horário indisponível. Atualize a página.')
 return {date:b.date,format:b.format,maps:b.maps}
}
const eid=r=>'scr84_'+r.id
async function agenda(db,r,remove=false){
 const {data}= (await db.query("select data from moonval_state where id='main' for update")).rows[0]
 let event=data.events.find(e=>e.id===eid(r))
 if(remove){
  data.events=data.events.filter(e=>e.id!==eid(r))
  await db.query('delete from lunar.veto where id=$1',[r.match.room])
 }else{
  const [date,time]=r.match.date.split('T')
  check(!event&&!data.events.some(e=>overlaps(r.match,{date:e.date+'T'+e.time?.slice(0,5),format:e.format})),'Horário ocupado.')
  const opponent=r.team.title.replace(/[<>&"'`]/g,'').trim()
  check(opponent,'Confira o nome do time.')
  event={id:eid(r),date,time,type:'Scrim',opponent,format:r.match.format,maps:r.match.maps.join(', '),advanceMinutes:15,sound:'celestial',confirmedIds:[],lineup:Array.from({length:5},()=>({agent:'Flex',playerName:''})),createdAt:Date.now()}
  data.events.push(event)
  check(JSON.stringify(data).length<1500000,'Agenda cheia.')
  await db.query('create table if not exists lunar.veto(id serial primary key,host uuid,one text unique,two text unique,ends timestamptz,body jsonb)')
  const codes=[0,1].map(()=>randomBytes(8).toString('hex').toUpperCase())
  const poolMaps=[...new Set([...r.match.maps,...'Abyss Bind Corrode Haven Lotus Summit Sunset'.split(' ')])].slice(0,7)
  const body={scrim88:r.id,format:r.match.format,teams:['Lunar Stars',opponent],maps:poolMaps,keys:[null,null],bans:[],turn:randomInt(2)}
  const room=(await db.query('insert into lunar.veto(one,two,ends,body) values($1,$2,$3,$4) returning id',[...codes.map(digest),new Date(stamp(r.match.date)+7200000),body])).rows[0].id
  Object.assign(r.match,{codes,room,poolMaps,home:true,away:false})
 }
 data.updatedAt=Date.now()
 await db.query("update moonval_state set data=$1,updated_at=clock_timestamp() where id='main'",[data])
 return event
}
async function change(db,b,actor){
 const c=await settings(db,true)
 check(Number.isInteger(b.id))
 const r=(await db.query('select * from lunar.scr82_requests where id=$1 for update',[b.id])).rows[0]
 const staff=!!actor.perfil
 if(!r||!staff&&actor.email!==r.email)fail(403,'Pedido indisponível.')
 const m=r.match
 const pending=r.state==='Pendente',proposed=r.state==='Contraproposta',active=r.state==='Aceita'
 const conflict=()=>fail(409,'Pedido atualizado. Reabra a aba.')
 let event
 if(['scrim.ready','ready','scrim.lobby'].includes(b.op)){
  check(active&&m.room&&window88(m),'Disponível de 30 minutos antes até o fim previsto do treino.')
  check(staff||m.away,'Confirme a presença primeiro.')
  if(b.op==='scrim.lobby'){
   if(!staff)fail(403,'Acesso restrito.')
   check(typeof b.code==='string'&&/^[a-zA-Z0-9_-]{0,40}$/.test(b.code),'Confira o código do lobby.')
   m.lobby=b.code
  }else{
   check(typeof b.ready==='boolean')
   m[staff?'readyHome':'readyAway']=b.ready
  }
  await db.query('update lunar.scr82_requests set match=$2 where id=$1',[r.id,m])
  return {ok:true}
 }
 if(b.op==='scrim.retry'&&staff){
  if(!(r.mail==='Falhou'||r.mail==='Enviando'&&Date.now()-Date.parse(r.attempt)>300000))conflict()
 }else if(b.op==='scrim.cancel'||b.op==='cancel'){
  if(!pending&&!proposed&&!(active&&future(m.date)))conflict()
  if(active&&m.room)event=await agenda(db,r,true)
  delete m.lobby
  r.state='Cancelada'
 }else if(b.op==='confirm'){
  if(staff||!active||!m.room||(!future(m.date)&&!window88(m))||m.away)conflict()
  await db.query(`update lunar.scr82_requests set match=jsonb_set(match,'{away}','true') where id=$1`,[r.id])
  return {ok:true}
 }else if(b.op==='scrim.offer'&&staff){
  if(!pending)conflict()
  m.offer=validMatch(b,c)
  r.state='Contraproposta'
 }else{
  if(!(pending&&staff&&b.op==='scrim.decide'||proposed&&!staff&&b.op==='answer'))conflict()
  check(['Aceita','Recusada'].includes(b.state))
  if(b.state==='Aceita'){
   if(proposed){m.original={date:m.date,maps:m.maps,format:m.format};Object.assign(m,m.offer)}
   validMatch(m,c)
   event=await agenda(db,r)
  }
  r.state=b.state
 }
 const attempt=(await db.query("update lunar.scr82_requests set state=$2,match=$3,staff=coalesce($4,staff),mail='Enviando',attempt=now() where id=$1 returning attempt::text as t",[r.id,r.state,m,actor.perfil||null])).rows[0].t
 return {...r,attempt,event}
}
async function sendReminder(job){
 const {queue}=require('../lib/jobs')
 if(job.at>Date.now()+1000)return queue.send('lunar-avisos',job,{delaySeconds:Math.min(518400,Math.ceil((job.at-Date.now())/1000)),retentionSeconds:604800})
 await run(async db=>{
  const r=(await db.query("select * from lunar.scr82_requests where id=$1 and state='Aceita' for update",[job.id])).rows[0]
  if(!r||r.match.away||r.match.reminded||!future(r.match.date))return
  await mail(r.email,'Confirme a presença','A scrim de '+r.match.date.replace('T',' às ')+' (Brasília) está chegando. Entre em Pedidos e toque em Confirmar presença.')
  await db.query("update lunar.scr82_requests set match=jsonb_set(match,'{reminded}','true') where id=$1",[r.id])
 })
}
async function finish(r){
 if(!r.id||!r.match)return r
 const {match:m,state,event}=r
 const x=state==='Contraproposta'?m.offer:m
 const instructions={Aceita:'Sua scrim foi aceita! Confirme a presença em Pedidos e acesse o veto.',Recusada:'A solicitação não foi aceita. Você pode sugerir outra data.',Cancelada:'A scrim foi cancelada.',Contraproposta:'A Lunar sugeriu uma alteração. Entre em Pedidos para aceitar ou recusar.'}
 const text=instructions[state]+'\n\n'+x.date.slice(0,10).split('-').reverse().join('/')+' às '+x.date.slice(11)+' (Brasília) · '+x.format+' · '+x.maps.join(', ')
 const jobs=[mail(r.email,'Scrim '+state.toLowerCase(),text)]
 if(event&&state==='Cancelada')jobs.push(require('../lib/plus').notify({item:event}).then(msg=>{if(!msg.startsWith('Gmail aceitou'))throw Error('Aviso interno')}))

 if(event&&state==='Aceita'){
  jobs.push(require('../lib/jobs').schedule(event))
  const at=stamp(m.date)-3*3600000
  if(at>Date.now())jobs.push(sendReminder({kind:'scr84',id:r.id,at}))
 }
 const results=await Promise.allSettled(jobs)
 const status=results[0].status==='fulfilled'?'Enviado':'Falhou'
 const warn=results.slice(1).some(x=>x.status==='rejected')?'Confira os avisos internos e a confirmação.':event?'':m.warning||''
 await pool.query("update lunar.scr82_requests set mail=$2,match=jsonb_set(match,'{warning}',to_jsonb($3::text)) where id=$1 and attempt=$4",[r.id,status,warn,r.attempt])
 return {mail:status}
}
async function staff(req){
 const b=req.body
 return finish(await tx(req,async(db,m)=>{
  if(!m?.perfil||!m.admin)fail(403,'Acesso da liderança.')
  await init(db)
  if(b.op==='scrim.staff'){
   const offset=Number(b.offset)||0
   check(Number.isSafeInteger(offset)&&offset>=0)
   const {busy,...config}=await settings(db)
   const {rows}=await db.query("select r.*,a.role from lunar.scr82_requests r join lunar.scr82_accounts a using(email) order by id desc limit 21 offset $1",[offset])
   await present88(db,rows,true)
   for(const {match} of rows){match.code=match.codes?.[0];delete match.codes}
   return {items:rows,config,maps}
  }
  if(b.op==='scrim.config'){
   const c=await settings(db,true)
   check(c.rev===b.rev,'Configuração alterada. Atualize antes de salvar.')
   check(typeof b.rules==='string'&&b.rules.length<=2000&&Array.isArray(b.slots)&&b.slots.length<=150&&b.slots.every(future),'Confira as datas futuras e o regulamento.')
   await db.query('update lunar.options84 set body=$1 where id=1',[{rev:c.rev+1,rules:b.rules.trim(),slots:[...new Set(b.slots)].sort(),limited:!!b.limited}])
   return {ok:true}
  }
  return change(db,b,m)
 }))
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
 if(op==='save')await limit('scr-profile'+ip,30)
 if(op==='request')await limit('scr-post'+ip,15)
 const result=await run(async db=>{
  const user=(await db.query('select a.* from lunar.scr82_accounts a join lunar.scr82_sessions s using(email) where token=$1 and expires>now() for update of a',[digest(token)])).rows[0]
  if(!user)fail(401,'Entre de novo.')
  if(op==='exit'){await db.query('delete from lunar.scr82_sessions where token=$1',[digest(token)]);cookie('');return {ok:true}}
  if(['cancel','confirm','answer','ready'].includes(op))return change(db,b,user)
  const {busy,...config}=await settings(db,op==='request')
  if(op==='save'){
   check(user.email===b.email,'Conta alterada. Atualize a página.')
   user.team=teamData(b)
   await db.query('update lunar.scr82_accounts set team=$2 where email=$1',[user.email,user.team])
  }else if(op==='request'){
   check(user.team?.contact,"Complete o contato do representante em Meu time.")
   if((await db.query("select to_regclass('lunar.lab81') as ready")).rows[0].ready&&(await db.query("select 1 from lunar.lab81 where kind='site' and not gone and body->>'open'='sim' and body->>'scrims'!='sim'")).rows.length)fail(409,'A Lunar pausou os pedidos de scrim.')
   check(user.email===b.email)
   check((b.rules??'')===config.rules&&(!config.rules||b.accept===true),'Leia e aceite as regras atuais. Atualize se necessário.')
   const match={...preferences(b),...validMatch(b,{busy,...config}),rules:config.rules}
   check(!(await db.query("select 1 from lunar.scr82_requests where email=$1 and match->>'date'=$2 and state not in ('Recusada','Cancelada')",[user.email,b.date])).rows.length,'Você já tem um pedido nesse horário.')
   await db.query('insert into lunar.scr82_requests(email,team,match) values($1,$2,$3)',[user.email,user.team,match])
  }else check(op==='me')
  const {rows}=await db.query("select id,team->>'title' as title,case when state='Aceita' then team->>'logo' end as logo,match,state,created from lunar.scr82_requests where email=$1 order by id desc",[user.email])
  await present88(db,rows,false)
  for(const {match} of rows){match.code=match.away?match.codes?.[1]:undefined;delete match.codes;delete match.warning}
  delete config.slots
  return {...user,items:rows,config}
 })
 return finish(result)
})(req,res)
module.exports.staff=staff
module.exports.sendReminder=sendReminder
async function prep88(db,m,b){
 const rows=async(sql,...args)=>(await db.query(sql,args)).rows
 if(!(await rows("select to_regclass('lunar.scr82_requests') as ok"))[0].ok)return {items:[]}
 if(!(await rows("select to_regclass('lunar.plan88') as ok"))[0].ok){
  await rows('select pg_advisory_xact_lock(881211)')
  await rows('create table if not exists lunar.plan88(id integer primary key,doc jsonb not null,rev integer default 1)')
 }
 if(b.op==='prep88.save'){
  check(Number.isInteger(b.id)&&Number.isInteger(b.rev))
  const doc={}
  for(const k of ['goals','plans','attention']){
   check(typeof b[k]==='string'&&b[k].length<=3000&&!b[k].includes('\0'))
   doc[k]=b[k]
  }
  const [r]=await rows("select id from lunar.scr82_requests where id=$1 and state='Aceita' for update",b.id)
  if(!r)fail(409,'Confronto indisponível.')
  const saved=b.rev?await rows('update lunar.plan88 set doc=$2,rev=rev+1 where id=$1 and rev=$3 returning rev',b.id,doc,b.rev):await rows('insert into lunar.plan88(id,doc) values($1,$2) on conflict do nothing returning rev',b.id,doc)
  if(!saved.length)fail(409,'O plano mudou. Copie suas notas e atualize antes de salvar.')
  return saved[0]
 }
 const items=await rows(`select r.id,r.team->>'title' as title,r.match->>'date' as date,r.match->>'training' as training,r.match->'maps' as maps,r.match->'finalMaps' as final,p.doc,p.rev
 from lunar.scr82_requests r left join lunar.plan88 p on p.id=r.id where r.state='Aceita'
 order by (r.match->>'date'>to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM-DD"T"HH24:MI')) desc,abs(extract(epoch from ((r.match->>'date')::timestamp - (now() at time zone 'America/Sao_Paulo')))) limit 80`)
 const strategies=(await rows("select to_regclass('lunar.tactics') as ok"))[0].ok?
 await rows("select id,doc->>'title' as title,doc->>'map' as map,doc->>'side' as side from lunar.tactics where owner=$1 or mode<>'private' order by changed desc",m.uid):[]
 return {items,strategies}
}
module.exports.prep88=prep88
module.exports.guardAgenda=(old,events)=>{
 const linked=old.filter(e=>String(e.id).startsWith('scr84_'))
 const slot=e=>({date:e.date+'T'+String(e.time).slice(0,5),format:e.format})
 for(const e of events){
  const prev=old.find(x=>x.id===e.id)
  if(prev&&prev.date===e.date&&prev.time===e.time&&prev.format===e.format)continue
  if(linked.some(x=>x.id!==e.id&&overlaps(slot(x),slot(e))))fail(409,'Esse período já está reservado para uma scrim.')
 }
}
