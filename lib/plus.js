const {fail,password,digest,limit,pool}=require('./db')
const transport=require('./gmail')
const timestamp=e=>Date.parse(e.date+'T'+e.time.slice(0,5)+':00-03:00')
const closed=e=>e.deadline && Date.now()>=Date.parse(e.deadline+'-03:00')
async function tables(db){
  await db.query('create table if not exists lunar.history(id bigserial primary key, kind text, item jsonb, changed timestamptz default now(), removed boolean)')
  await db.query("create table if not exists lunar.annotations(uid uuid, folder text, note text default '', favorite boolean default false, seen text default '', primary key(uid,folder))")
}
async function before(db,old,data,m,b){
  const notices=[]
  for(const e of data.events){
    const last=old.events.find(x=>x.id===e.id)
    if(e.deadline && (!last||last.deadline!==e.deadline||last.date!==e.date||last.time!==e.time)){
      if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(e.deadline)||!(Date.parse(e.deadline+'-03:00')<=timestamp(e)))fail(400,'Prazo inválido. Confira o horário de Brasília.')
    }
    if(closed(e)&&(e.confirmedIds||[]).some(id=>!(last?.confirmedIds||[]).includes(id)))fail(409,'Prazo de confirmação encerrado.')
  }
  if(!m.admin)return notices
  let ready=false
  for(const kind of ['events','mapFolders']){
    for(const item of old[kind]||[]){
      const now=(data[kind]||[]).find(x=>x.id===item.id)
      if(now&&JSON.stringify({...item,confirmedIds:null})===JSON.stringify({...now,confirmedIds:null}))continue
      if(!ready){await tables(db);ready=true}
      await db.query('insert into lunar.history(kind,item,removed) values($1,$2,$3)',[kind,item,!now])
      if(kind==='events'&&b.notify!=null&&String(b.notify)===String(item.id)&&(!now||now.time!==item.time||now.date!==item.date||now.deadline!==item.deadline)){
        notices.push({item,now})
      }
    }
  }
  if(ready)await db.query('delete from lunar.history where id in (select id from lunar.history order by id desc offset 30)')
  return notices
}
async function action(db,m,b,req){
  if(b.action==='password'){
    if(typeof b.next!=='string'||b.next.length<8||b.next.length>256||typeof b.current!=='string'||b.current.length>256||b.current===b.next)fail(400,'Escolha outra senha de 8 a 256 caracteres.')
    await limit('change:'+m.uid,8)
    const {hash}=(await db.query('select hash from lunar.accounts where id=$1 for update',[m.uid])).rows[0]
    if(!await password(b.current,hash))fail(403,'Senha atual incorreta.')
    await db.query('update lunar.accounts set hash=$1 where id=$2',[await password(b.next),m.uid])
    await db.query('delete from lunar.sessions where uid=$1 and digest<>$2',[m.uid,digest(req.headers.authorization.slice(7))])
    return {ok:true}
  }
  if(b.action==='history'){
    if(!m.admin)fail(403,'Somente a liderança.')
    await tables(db)
    if(b.id)return (await db.query('select kind,item from lunar.history where id=$1',[b.id])).rows[0]||fail(404,'Versão indisponível.')
    return (await db.query("select id,kind,changed,removed,coalesce(item->>'name',item->>'type') as title,item->>'date' as date,item->>'time' as time from lunar.history order by id desc")).rows
  }
  if(b.action==='favorites'){await tables(db);return (await db.query('select folder from lunar.annotations where uid=$1 and favorite',[m.uid])).rows.map(r=>r.folder)}
  const folder=String(b.folder)
  const {rows}=await db.query("select f->>'revision' as rev from moonval_state s,lateral jsonb_array_elements(s.data->'mapFolders') f,lateral jsonb_array_elements(s.data->'roster') p where s.id='main' and f->>'id'=$1 and p->>'id'=$2 and p->>'hierarchy'<>'Tryout' and coalesce(p->>'accountStatus','approved')='approved'",[folder,m.perfil])
  if(!rows.length)fail(403,'Mapa indisponível.')
  await tables(db)
  const rev=rows[0].rev||'initial'
  if(b.save){
    await db.query('insert into lunar.annotations(uid,folder,note,favorite,seen) values($1,$2,$3,$4,$5) on conflict(uid,folder) do update set note=excluded.note,favorite=excluded.favorite,seen=excluded.seen',[m.uid,folder,String(b.note||'').slice(0,2000),!!b.favorite,b.read&&b.rev===rev?rev:''])
  }
  const own=(await db.query('select note,favorite,seen from lunar.annotations where uid=$1 and folder=$2',[m.uid,folder])).rows[0]||{}
  const readers=m.admin?(await db.query('select nome from lunar.annotations a join ponto.membros m on a.uid=m.uid and m.ativo where a.folder=$1 and a.seen=$2',[folder,rev])).rows.map(r=>r.nome):[]
  return {...own,rev,readers}
}
async function notify({item,now}){
  const {rows}=await pool.query("select distinct a.email from lunar.accounts a join ponto.membros m on a.id=m.uid and m.ativo join moonval_state s on s.id='main',lateral jsonb_array_elements(s.data->'roster') p where p->>'id'=m.perfil and coalesce(p->>'accountStatus','approved')='approved' and coalesce(p->>'trialDecision','')<>'disapproved' and a.email_confirmed_at is not null")
  if(!rows.length)return 'Sem destinatários ativos.'
  try{
    const {from,smtp}=await transport(pool)
    const when=e=>e.date.split('-').reverse().join('/')+' às '+e.time
    const msg=now?'Novo horário em Brasília • '+when(now)+'\n'+(now.deadline?'Confirme até '+now.deadline.replace('T',' às '):'Sem prazo de confirmação.'):'O compromisso foi cancelado.'
    const sent=await smtp.sendMail({from:{name:'Lunar Stars',address:from},bcc:rows.map(r=>({address:r.email})),subject:now?'🌙 Alteração na agenda da Lunar Stars':'🌙 Compromisso cancelado',text:'Oii, equipe! 💜\n\n'+String(item.type).slice(0,50)+' • '+when(item)+'\n'+msg+'\n\nConfira a Agenda em https://lunarstars.vercel.app/\nLunar Stars ☾ ⋆｡°✩'})
    return 'Gmail aceitou '+sent.accepted.length+' de '+rows.length+' destinatários.'
  }catch(err){
    const reason={
      CONFIG:'Falta configurar o Gmail da Lunar.',
      EAUTH:'O Gmail recusou o login da Lunar. Confira a senha de aplicativo.',
      EENVELOPE:'O Gmail recusou o envio. Confira os destinatários.',
      ETIMEDOUT:'O Gmail demorou a responder. Envio não confirmado.'
    }[err.code]
    return 'Agenda salva. '+(reason||'Envio por e-mail não confirmado.')
  }
}
module.exports={action,before,notify,closed}
