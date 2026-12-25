const banners=require('../lib/banner')
const plus=require('../lib/plus')
const {leadershipRole,handler,tx,pool,fail,password,digest,randomBytes,limit}=require('../lib/db')
const {schedule}=require('../lib/jobs')
function checkColors(p){
  if(p.trimLS!==undefined&&!['','stars','moon','flowers','wings'].includes(p.trimLS))fail(400,'Decoração inválida.')
  if(p.trackLS!==undefined&&p.trackLS!==''&&(typeof p.trackLS!=='string'||! /^[A-Za-z0-9]{22}$/.test(p.trackLS)))fail(400,'Música inválida.')
  for(const k of ['tintMain','tintAccent']){
    if(p[k]!==undefined && p[k]!=='' && (typeof p[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(p[k])))fail(400,'Escolha uma cor válida.')
  }
}
const userFields=['trimLS','trackLS','tintMain','tintAccent','name','agent','tracker','socialLink','tryoutRole','tryoutAvailability','bio','praki','vlr','avatar','banner','riotId','rankNow','rankPeak','primaryRole','secondaryRole','favorites']
function editProfile(p,input){
  checkColors(input)
  for(const key of userFields){
    if(typeof input[key]!=='string')continue
    if(['avatar','banner'].includes(key)&&input[key]&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,30000}$/.test(input[key]))fail(400,'Imagem inválida')
    p[key]=input[key].slice(0,['avatar','banner'].includes(key)?30100:key==='name'?60:1500)
  }
  return p
}
async function activate(req,b,email){
  let perfil=b.perfil
  if(b.nick){
    const nick=String(b.nick).trim()
    const matches=(await pool.query(`select x->>'id' as id,l.perfil is not null as legacy from moonval_state s cross join lateral jsonb_array_elements(s.data->'roster') x left join lunar.legacy_access l on l.perfil=x->>'id' where s.id='main' and lower(trim(x->>'name'))=lower($1) and coalesce(x->>'accountStatus','approved')='approved' order by legacy desc`,[nick])).rows
    if(!matches.length||matches.length>1&&!matches[0].legacy)fail(403,'Confira seu nick completo ou fale com a liderança.')
    perfil=matches[0].id
    if(!matches[0].legacy){
      if(!b.manual)fail(409,'Se já cadastrou o e-mail, use Entrar. Se nunca teve PIN, escolha a opção sem PIN.')
      if(b.password.length<8)fail(400,'Crie uma senha de pelo menos 8 caracteres.')
      await auth(req,{action:'signup',perfil,email,password:b.password})
      return {pendente:true}
    }
    if(b.manual)fail(403,'Este perfil exige o PIN anterior. Se esqueceu, fale com a liderança.')
  }
  if(typeof perfil!=='string'||!perfil||perfil.length>150)fail(400,'Escolha um perfil.')
  await limit('legacy:'+perfil,5)
  const old=b.password.trim()
  const row=(await pool.query('select verifier from lunar.legacy_access where perfil=$1',[perfil])).rows[0]
  if(!row||!old||Buffer.byteLength(old)>72||!await require('bcryptjs').compare(old,row.verifier))fail(403,'Senha antiga incorreta ou perfil já ativado. Confira o apelido e a senha.')
  if(b.newPassword!==undefined&&(typeof b.newPassword!=='string'||b.newPassword.length<8||b.newPassword.length>256))fail(400,'A nova senha precisa ter de 8 a 256 caracteres.')
  const hash=await password(b.newPassword??old)
  return tx(req,async db=>{
    const {data}=(await db.query("select data from moonval_state where id='main' for update")).rows[0]
    const player=data.roster.find(p=>String(p.id)===perfil)
    if(!player||player.accountStatus==='pending')fail(403,'Perfil não disponível.')
    const used=await db.query('delete from lunar.legacy_access where perfil=$1 and verifier=$2 returning perfil',[perfil,row.verifier])
    if(!used.rows.length||(await db.query('select 1 from ponto.membros where perfil=$1',[perfil])).rows.length)fail(409,'Perfil já ativado. Entre com sua conta.')
    const account=await db.query('insert into lunar.accounts(email,hash,email_confirmed_at) values($1,$2,now()) on conflict do nothing returning id',[email,hash])
    if(!account.rows.length)fail(409,'E-mail já cadastrado. Use o e-mail pessoal deste perfil.')
    const uid=account.rows[0].id
    await db.query('insert into ponto.membros(uid,perfil,nome) values($1,$2,$3)',[uid,perfil,player.name])
    await db.query("insert into ponto.log(pessoa,resultado) values($1,'Ativação por senha anterior')",[uid])
    const token=randomBytes(32).toString('hex')
    await db.query('insert into lunar.sessions(digest,uid) values($1,$2)',[digest(token),uid])
    return {access_token:token}
  },false)
}
async function auth(req,b){
  const email=String(b.email||'').toLowerCase().trim()
  if(!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email)||email.length>254||typeof b.password!=='string'||b.password.length<(b.action==='signup'?8:1)||b.password.length>256)fail(400,'Confira seu e-mail e senha. Senhas novas precisam de 8 a 256 caracteres.')
  await limit('ip:'+String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0],60)
  await limit('login:'+email,12)
  if(b.action==='activate')return activate(req,b,email)
  if(b.action==='signup'){
    const prior=(await pool.query('select id,hash from lunar.accounts where email=$1',[email])).rows[0]
    const hash=prior?prior.hash:await password(b.password)
    if(prior&&!await password(b.password,prior.hash))
      fail(409,'E-mail já cadastrado. Use Entrar ou confira o pedido com a liderança.')
    return tx(req,async db=>{
      const {data}=(await db.query("select data from moonval_state where id='main' for update")).rows[0]
      if(prior){
        const old=(await db.query(`select m.perfil,m.ativo,p.perfil as pedido from lunar.accounts a
          left join ponto.membros m on m.uid=a.id left join ponto.pedidos p on p.uid=a.id
          where a.id=$1 and a.email=$2 and a.hash=$3 for update of a`,[prior.id,email,hash])).rows[0]
        if(!old)fail(409,'Cadastro atualizado. Tente entrar novamente.')
        const exists=id=>data.roster.some(p=>String(p.id)===id)
        if(old.ativo===false)fail(403,'Conta inativa. Procure a liderança.')
        if(old.perfil&&exists(old.perfil))fail(409,'Já existe um perfil com este e-mail. Selecione Entrar.')
        if(old.pedido&&exists(old.pedido))return {perfil:old.pedido,pendente:true}
        if(!b.newPlayer)fail(409,'Use Criar conta para enviar uma nova ficha.')
        // Preserve the old identity and its attendance records. Never transfer permissions.
        await db.query('update ponto.membros set ativo=false,admin=false where uid=$1',[prior.id])
        await db.query('delete from lunar.sessions where uid=$1',[prior.id])
        await db.query('delete from ponto.pedidos where uid=$1',[prior.id])
        await db.query("update lunar.accounts set email='archived:'||id::text,email_confirmed_at=null where id=$1",[prior.id])
        await db.query("insert into ponto.log(pessoa,resultado) values($1,'Cadastro anterior arquivado para reinscrição')",[prior.id])
      }
      const created=await db.query('insert into lunar.accounts(email,hash) values($1,$2) on conflict(email) do nothing returning id',[email,hash])
      if(!created.rows.length)fail(409,'Este e-mail já foi cadastrado. Selecione Entrar.')
      const uid=created.rows[0].id
      let perfil=b.perfil
      if(!b.newPlayer&&(await db.query('select 1 from lunar.legacy_access where perfil=$1',[perfil])).rows.length)fail(403,'Atualize a página e use a senha antiga.')
      if(b.newPlayer){
        const p=editProfile({},b.newPlayer)
        if(!p.name?.trim()||data.roster.some(r=>String(r.name||'').trim().toLowerCase()===p.name.trim().toLowerCase()))fail(409,'Esse nick já existe. Use Ativar perfil.')
        const trial=b.newPlayer.hierarchy==='Tryout'
        perfil='p_'+randomBytes(16).toString('hex')
        data.roster.push({...p,id:perfil,hierarchy:trial?'Tryout':'Player',roleIds:trial?['r_tryout']:[],accountStatus:'pending',createdAt:Date.now()})
        data.updatedAt=Date.now()
        await db.query("update moonval_state set data=$1,updated_at=clock_timestamp() where id='main'",[data])
      }
      if(!data.roster.some(p=>String(p.id)===perfil)|| (await db.query('select 1 from ponto.membros where perfil=$1',[perfil])).rowCount)fail(409,'Perfil indisponível ou já vinculado.')
      await db.query('insert into ponto.pedidos(uid,perfil) values($1,$2)',[uid,perfil])
      return {perfil}
    },false)
  }
  const a=(await pool.query('select id,hash from lunar.accounts where email=$1',[email])).rows[0]
  const valid=await password(b.password,a?.hash)
  if(!a||!valid)fail(401,'E-mail ou senha incorretos.')
  const token=randomBytes(32).toString('hex')
  await pool.query('insert into lunar.sessions(digest,uid) values($1,$2)',[digest(token),a.id])
  return {access_token:token}
}
async function releaseProfile(db,id,actor){
  // Keep attendance keyed to the old uid. A new signup gets a separate identity.
  const {rows}=await db.query(`select uid from ponto.membros where perfil=$1
    union select p.uid from ponto.pedidos p where p.perfil=$1
      and not exists(select 1 from ponto.membros m where m.uid=p.uid and m.perfil<>$1)`,[id])
  await db.query('delete from ponto.pedidos where perfil=$1',[id])
  await banners.table(db)
  await db.query('delete from lunar.banners where perfil=$1',[id])
  await db.query('delete from lunar.banner_parts where perfil=$1',[id])
  await db.query('delete from lunar.devices where player=$1',[id])
  await db.query('delete from lunar.legacy_access where perfil=$1',[id])
  await db.query('update ponto.membros set ativo=false,admin=false where perfil=$1',[id])
  for(const {uid} of rows){
    await db.query("update lunar.accounts set email='archived:'||id::text,hash='disabled',email_confirmed_at=null where id=$1",[uid])
    await db.query('delete from lunar.sessions where uid=$1',[uid])
  }
  await db.query("insert into ponto.log(pessoa,resultado) values($1,$2)",[actor,'Exclusão de perfil '+id])
}
function merge(data,next,m){
  if(!next||!Array.isArray(next.roster)||!Array.isArray(next.events))fail(400,'Dados inválidos.')
  if(m.admin){
    for(const p of next.roster){
      checkColors(p)
      if(!/^[a-zA-Z0-9_-]+$/.test(p.id))fail(400,'Perfil inválido.')
      for(const key of ['pin','password','senha','email'])delete p[key]
    }
    if(!leadershipRole(next.roster.find(p=>String(p.id)===m.perfil),next.customRoles))fail(403,'Outra liderança deve remover seu acesso.')
    if(!m.audit && leadershipRole(next.roster.find(p=>String(p.id)===m.perfil),next.customRoles,true))fail(403,'Outra liderança precisa conceder seu acesso à auditoria.')
    return next
  }
  const own=data.roster.find(p=>p.id===m.perfil)
  if(!own||own.accountStatus==='pending')fail(403,'Aguardando aprovação.')
  editProfile(own,next.roster.find(p=>p.id===m.perfil)||{})
  if(next.roster.find(p=>p.id===m.perfil)?.approvalCelebrated)own.approvalCelebrated=true
  if(next.roster.find(p=>p.id===m.perfil)?.disapprovalSeen)own.disapprovalSeen=true
  for(const e of data.events){
    const item=next.events.find(v=>v.id===e.id)
    if(!item)continue
    e.confirmedIds=(e.confirmedIds||[]).filter(uid=>uid!==m.perfil)
    if(item.confirmedIds?.includes(m.perfil))e.confirmedIds.push(m.perfil)
  }
  return data
}
module.exports=handler(async req=>{
  const b=req.body||{}
  if(req.method==='GET'){
    return tx(req,async(db,m)=>{
      if(!m?.perfil){
        return {data:{roster:[]},public:true}
      }
      const r=await db.query("select data,updated_at::text as version from moonval_state where id='main' and updated_at::text<>$1",[req.query.version||''])
      return {...(r.rows[0]||{same:true}),admin:!!m.admin,audit:!!m.audit}
    },false)
  }
  if(req.method!=='POST')fail(405,'Método inválido')
  if(['forgot','reset'].includes(b.action))return require('../lib/recovery')(req,b)
  if(['signup','login','activate'].includes(b.action))return auth(req,b)
  const result=await tx(req,async(db,m)=>{
    if(b.action==='me'){
      if(!m)fail(401,'Entre novamente.')
      if(!m.perfil)return {pendente:true}
      return {perfil:m.perfil,admin:!!m.admin,audit:!!m.audit,email:(await db.query('select email from lunar.accounts where id=$1',[m.uid])).rows[0]?.email}
    }
    if(b.action==='conta'){
      if(b.acao==='status'){
        return (await db.query('select exists(select 1 from ponto.membros where perfil=$1) as vinculado, exists(select 1 from ponto.pedidos where perfil=$1) as pendente, exists(select 1 from lunar.legacy_access where perfil=$1) as antigo',[String(b.alvo)])).rows[0]
      }
      if(b.acao!=='status'&&!m)fail(401,'Entre novamente.')
      if(b.acao==='entrar'&&!m.perfil&&(await db.query('select 1 from lunar.legacy_access where perfil=$1',[b.alvo])).rows.length)fail(403,'Use a senha antiga deste perfil.')
      const result=(await db.query('select lunar_conta($1,$2) as v',[b.acao,b.alvo])).rows[0].v
      if(b.acao==='recusar' && m.admin){
        const released=await db.query(`update lunar.accounts a set email='archived:'||a.id::text,hash='disabled',email_confirmed_at=null
          where a.id=$1 and not exists(select 1 from ponto.membros where uid=a.id)
          and not exists(select 1 from ponto.pedidos where uid=a.id) returning id`,[b.alvo])
        if(released.rows.length)await db.query('delete from lunar.sessions where uid=$1',[b.alvo])
      }
      return result
    }
    if(b.action==='logout'){
      await db.query('delete from lunar.sessions where digest=$1',[digest(req.headers.authorization.slice(7))])
      return {ok:true}
    }
    if(!m?.perfil)fail(403,'Perfil sem vínculo')
    if(b.action==='space')return require('../lib/space')(db,m,b)
    if(b.action==='checkedIn')return {present:!!(await db.query('select 1 from ponto.lista where treino=$1 and pessoa=$2 and entrada is not null',[String(b.evento),m.uid])).rowCount}
    if(b.action==='bannerPart'){
      await limit('banner:'+m.uid,60,db)
      return banners.stage(db,m,b)
    }
    if(b.action==='banner')return banners.get(db,m,b.perfil,b.part)
    if(['password','history','annotation','favorites'].includes(b.action))return plus.action(db,m,b,req)
    if(b.action==='entregas' && m.admin)return (await db.query('select perfil,decisao,enviado from ponto.entregas')).rows
    if(b.action==='auditoria'){
      if(!m.audit)fail(403,'Acesso restrito à auditoria.')
      return (await db.query(`select g.hora,coalesce(m.nome,'Equipe') nome,t.titulo,g.resultado
        from ponto.log g left join ponto.membros m on m.uid=g.pessoa
        left join ponto.treinos t on t.id=g.treino order by g.hora desc limit 100`)).rows
    }
    if(b.action==='ponto'){
      const attendance=(await db.query("select ponto_v1($1,$2,$3,$4) - 'log' as v",[m.perfil,b.acao,b.evento,b.valor])).rows[0].v
      if(attendance?.admin){
        attendance.events=(await db.query(`select e->>'id' as id,e->>'type' as type,e->>'opponent' as opponent,
          e->>'date' as date,e->>'time' as time from moonval_state s
          cross join lateral jsonb_array_elements(s.data->'events') e
          where s.id='main' and e->>'type' ~* 'scrim|treino'`)).rows
      }
      return attendance
    }
    if(b.action!=='save')fail(400,'Operação inválida')
    const old=(await db.query("select data,updated_at::text as version from moonval_state where id='main' for update")).rows[0]
    if(old.version!==b.version)fail(409,'A equipe fez outra alteração. Atualize e tente de novo.')
    const data=merge(structuredClone(old.data),b.data,m)
    if(m.admin&&old.data.events.some(e=>String(e.id).startsWith('scr84_')))require('./scrim').guardAgenda(old.data.events,data.events)
    for(const e of old.data.events.filter(x=>String(x.id).startsWith('scr84_')&&Date.parse(x.date+'T'+x.time+'-03:00')>Date.now())){
      const next=data.events.find(x=>x.id===e.id)
      if(!next||['date','time','type','opponent','format'].some(k=>e[k]!==next[k]))fail(409,'Para cancelar ou remarcar, use Pedidos de scrim na Central.')
    }
    for(const p of data.roster){
      const prior=old.data.roster.find(x=>x.id===p.id)
      if(prior?.gifVersion)p.gifVersion=prior.gifVersion
      else delete p.gifVersion
    }
    const gifVersion=await banners.save(db,m,data,b.upload!==undefined?await banners.assemble(db,m,b.upload):b.gif)
    const notices=await plus.before(db,old.data,data,m,b)
    if(m.admin){
      const removed=old.data.roster.filter(p=>!data.roster.some(n=>String(n.id)===String(p.id)))
      for(const p of removed){
        const id=String(p.id)
        if(id===m.perfil||!data.deletedProfileIds?.includes(id)||old.data.deletedProfileIds?.includes(id))
          fail(409,'Exclusão sem confirmação. Atualize a equipe.')
        await releaseProfile(db,id,m.uid)
      }
      const roles=p=>JSON.stringify([p.hierarchy,p.roleIds||[]])
      for(const p of data.roster){
        const before=old.data.roster.find(x=>x.id===p.id)
        if(before && roles(before)!==roles(p))await db.query('insert into ponto.log(pessoa,resultado) values($1,$2)',[m.uid,'Cargos '+p.id+' '+roles(before)+' → '+roles(p)])
      }
    }
    const added=data.events.filter(e=>!old.data.events.some(o=>o.id===e.id&&o.date===e.date&&o.time===e.time&&o.advanceMinutes===e.advanceMinutes))
    if(added.length>5||JSON.stringify(data).length>1500000)fail(400,'Limite de tamanho excedido.')
    data.updatedAt=Date.now()
    const r=await db.query("update moonval_state set data=$1,updated_at=clock_timestamp() where id='main' returning updated_at::text as version",[data])
    return {version:r.rows[0].version,added,notices,gifVersion}
  },false)
  if(b.action==='save'){
    try{await Promise.all(result.added.map(schedule))}catch{result.warning='Treino salvo. Agendamento push não confirmado. Use também o relógio.'}
    for(const notice of result.notices){
      try{result.mail=await plus.notify(notice)}catch{result.mail='Agenda salva. Envio por e-mail não confirmado.'}
    }
    delete result.notices
    delete result.added
  }
  return result
})
