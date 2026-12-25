const {handler,tx,fail,limit,digest,randomBytes,pool}=require('../lib/db')
const {randomInt}=require('node:crypto')
const names=['Abyss','Bind','Corrode','Haven','Lotus','Summit','Sunset','Ascent','Breeze','Fracture','Icebox','Pearl','Split']
const modules=['scrim','reserve','warning','trial']
const rights=[...modules.flatMap(k=>[k+'.read',k+'.write',k+'.remove']),'trial.decide','room']
const denied=()=>fail(403,'Sem permissão para esta ação.')
const check=(ok,msg='Confira os campos.')=>{if(!ok)fail(400,msg)}
function clean(v,n=100,required=false){
  check(typeof v==='string'&&v.length<=n&&!v.includes('\0')&&(!required||v.trim()))
  return v.trim()
}
async function setup(db){
  if((await db.query("select to_regclass('lunar.team_records') as ready")).rows[0].ready)return
  await db.query('select pg_advisory_xact_lock(845671)')
  await db.query('create table if not exists lunar.team_records(id serial primary key,kind text not null,target text not null,body jsonb not null,rev int default 1,actor text,changed timestamptz default now(),removed boolean default false)')
  await db.query('create table if not exists lunar.team_rules(role text primary key,grants jsonb not null)')
  await db.query('create table if not exists lunar.veto(id serial primary key,host uuid,one text unique,two text unique,ends timestamptz,body jsonb)')
}
const normalize=x=>String(x||'').normalize('NFKD').toLowerCase().replace(/[^a-z]/g,'')
function access(m,p,roles,rules){
  const assigned=roles.filter(r=>p.roleIds?.some(id=>String(id)===String(r.id)))
  const manager=m.audit&&m.admin&&[p.hierarchy,...assigned.map(r=>r.name)].some(k=>['adm','manager','dona'].includes(normalize(k)))
  const ids=['h:'+normalize(p.hierarchy||'Player'),...assigned.map(r=>'r:'+r.id)]
  const custom=rules.filter(rule=>ids.includes(rule.role))
  const allowed=manager?rights:custom.length?rights.filter(k=>custom.some(r=>r.grants.includes(k))):m.admin?rights.filter(k=>m.audit||!k.startsWith('warning')):p.hierarchy==='Tryout'?[]:['scrim.read']
  return {manager:!!manager,allowed}
}
async function veto(db,b){
  check(/^[a-f0-9]{16}$/i.test(b.code)&&typeof b.code==='string'&&typeof b.secret==='string'&&/^[a-f0-9-]{36}$/i.test(b.secret),'Código inválido.')
  const hash=digest(b.code.toUpperCase()),secret=digest(b.secret)
  const row=(await db.query('select * from lunar.veto where (one=$1 or two=$1) and ends>now() for update',[hash])).rows[0]
  if(!row)fail(404,'Sala encerrada ou código inválido.')
  const i=row.one===hash?0:1,r=row.body
  if(r.keys[i]&&r.keys[i]!==secret)fail(403,'Código já utilizado. Retorne à aba original.')
  if(r.keys[1-i]===secret)denied()
  if(!r.keys[i]&&b.op!=='join')denied()
  let dirty=false
  if(!r.keys[i]){r.keys[i]=secret;dirty=true}
  const format=r.format||'MD1'
  const isPick=()=>['MD2','MD3'].includes(format)&&[2,3].includes(r.bans.length)
  if(b.op==='ban'||b.op==='pick'){
    if((b.op==='pick')!==isPick())fail(409,'A fase mudou. Confira a ação atual.')
    if(r.series||!r.keys.every(Boolean)||r.turn!==i||r.maps.length<=1||r.bans.length!==b.step||!r.maps.includes(b.map))fail(409,'O turno mudou. Atualize a sala.')
    r.maps.splice(r.maps.indexOf(b.map),1)
    r.bans.push({i,map:b.map,op:b.op})
    r.turn=1-i
    if(r.maps.length===1||format==='MD2'&&r.bans.length===4){
      r.attack=randomInt(2)
      r.series=r.bans.filter(x=>x.op==='pick').map(x=>({map:x.map,by:x.i,attack:randomInt(2)}))
      if(format!=='MD2')r.series.push({map:r.maps[0],attack:r.attack})
    }
    dirty=true
  }
  if(dirty&&r.series&&r.scrim88){
    await db.query("update lunar.scr82_requests set match=jsonb_set(match,'{finalMaps}',$2::jsonb) where id=$1 and state='Aceita' and match->>'room'=$3",[r.scrim88,JSON.stringify(r.series.map(x=>x.map)),String(row.id)])
  }
  if(dirty)await db.query('update lunar.veto set body=$1 where id=$2',[r,row.id])
  return {format,action:isPick()?'pick':'ban',series:r.series,seat:i,teams:r.teams,ready:r.keys.map(Boolean),turn:r.turn,attack:r.attack,maps:r.maps,bans:r.bans,ends:row.ends}
}
async function central(db,m,b){
  if(!m?.perfil)denied()
  const query=async(sql,...args)=>(await db.query(sql,args)).rows
  const {people,roles,events}= (await query(`select
    (select jsonb_agg(jsonb_build_object('id',x->>'id','name',x->>'name','hierarchy',x->>'hierarchy','roleIds',x->'roleIds')) from jsonb_array_elements(data->'roster') x where coalesce(x->>'accountStatus','approved')='approved' and coalesce(x->>'trialDecision','')<>'disapproved') as people,
    coalesce(data->'customRoles','[]') as roles,
    (select jsonb_agg(jsonb_build_object('id',e->>'id','date',e->>'date','time',e->>'time','type',e->>'type','opponent',e->>'opponent','maps',e->>'maps','format',e->>'format')) from jsonb_array_elements(data->'events') e) as events
    from moonval_state where id='main'`))[0]
  const me=people?.find(p=>p.id===m.perfil)
  if(!me)denied()
  await setup(db)
  const rules=await query('select * from lunar.team_rules')
  const {manager,allowed}=access(m,me,roles,rules)
  const can=k=>allowed.includes(k)
  const roleList=new Map([...['Player','Tryout','Capitã','IGL',...people.map(p=>p.hierarchy).filter(Boolean)].map(n=>['h:'+normalize(n),n+' · hierarquia']),...roles.map(r=>['r:'+r.id,r.name+' · cargo'])])
  if(b.op==='list'||b.op==='count'){
    const kinds=modules.filter(k=>can(k+'.read'))
    const rows=await query(`select id,kind,target,body,rev,actor,changed from lunar.team_records where not removed and (kind=any($1::text[]) or (target=$2 and kind in ('warning','reserve','trial'))) order by id desc`,kinds,m.perfil)
    const now=Date.now()
    const alerts=rows.filter(({kind,target,body:v})=>{
      const mine=target===m.perfil
      if(kind==='trial')return !v.decision&&Date.parse(v.date+'T00:00:00-03:00')<=now+86400000
      if(kind==='warning')return mine&&!v.ack&&(!v.date||Date.parse(v.date+'T23:59:59-03:00')>=now)
      return kind==='reserve'&&(mine?!v.answer:!!v.answer&&!v.seen)&&Date.parse(v.date+'T'+v.time+'-03:00')>now-3600000
    }).map(r=>r.id)
    if(b.op==='count')return {count:alerts.length}
    const rooms=can('room')?await query('select id,ends,body->\'teams\' as teams,body->\'series\' as series,body->\'maps\' as maps,body->\'attack\' as attack from lunar.veto where host=$1 and ends>now() order by id desc',m.uid):[]
    return {allowed,manager,rows,alerts,rooms,events:events||[],people:people.map(({id,name})=>({id,name})),rules:manager?rules:[],roles:manager?[...roleList]:[],names}
  }
  await limit('hub:'+m.uid,90,db)
  if(b.op==='rule'){
    if(!manager)denied()
    check(roleList.has(b.role))
    if(b.reset===true)await query('delete from lunar.team_rules where role=$1',b.role)
    else{
      check(Array.isArray(b.grants)&&b.grants.length<=rights.length&&b.grants.every(k=>rights.includes(k)))
      const grants=new Set(b.grants)
      for(const k of grants)if(k.includes('.'))grants.add(k.split('.')[0]+'.read')
      await query('insert into lunar.team_rules values($1,$2) on conflict(role) do update set grants=excluded.grants',b.role,JSON.stringify([...grants]))
    }
    await query('insert into ponto.log(pessoa,resultado) values($1,$2)',m.uid,'Permissões da Central · '+b.role+' · '+(b.reset?'padrão':b.grants.join(',')))
    return {ok:true}
  }
  if(b.op==='room'||b.op==='end'){
    if(!can('room'))denied()
    if(b.op==='end'){
      check(Number.isSafeInteger(b.id))
      await query('delete from lunar.veto where id=$1 and host=$2',b.id,m.uid)
      return {ok:true}
    }
    const away=clean(b.away,b.match81?60:48,true),home=b.match81?clean(b.home,60,true):'Lunar Stars'
    check((b.match81?home.toLowerCase()!==away.toLowerCase():normalize(away)!=='lunarstars')&&Array.isArray(b.maps)&&b.maps.length>=3&&b.maps.length<=names.length&&b.maps.length%2===1&&new Set(b.maps).size===b.maps.length&&b.maps.every(x=>names.includes(x)),'Selecione uma quantidade ímpar de mapas distintos, no mínimo três.')
    await query('delete from lunar.veto where ends<=now()')
    const codes=[0,1].map(()=>randomBytes(8).toString('hex').toUpperCase())
    const format=b.format??'MD1'
    check(format==='MD1'||(format==='MD3'&&b.maps.length>=5),'Para MD3, selecione pelo menos cinco mapas.')
    const body={format,teams:[home,away],maps:b.maps,keys:[null,null],bans:[],turn:randomInt(2)}
    const [room]=await query("insert into lunar.veto(host,one,two,ends,body) values($1,$2,$3,now()+interval '2 hours',$4) returning id,ends",m.uid,...codes.map(c=>digest(c)),body)
    return {...room,codes}
  }
  const existing=b.id!==undefined
  if(existing)check(Number.isSafeInteger(b.id))
  const old=existing?(await query('select * from lunar.team_records where id=$1 and not removed for update',b.id))[0]:null
  if(existing&&(!old||old.rev!==b.rev))fail(409,'O registro mudou. Atualize a Central.')
  const kind=old?.kind||b.kind,target=old?.target||(kind==='scrim'?'':clean(b.target,100,true))
  check(modules.includes(kind))
  const mine=target===m.perfil
  let v=old?.body||{},notice
  if(b.op==='remove'&&old&&can(kind+'.remove')){
    await query('update lunar.team_records set removed=true,rev=rev+1 where id=$1',b.id)
  }else{
    if(b.op==='save'&&can(kind+'.write')){
      check(!existing||kind==='scrim'||kind==='trial'&&!v.decision)
      if(kind!=='scrim')check(people.some(x=>x.id===target),'Escolha uma integrante ativa.')
      if(kind==='reserve')check((await query('select 1 from ponto.membros where perfil=$1 and ativo',target)).length,'A reserva ainda não ativou o perfil.')
      const input=b.data||{}
      v={date:clean(input.date,10,kind!=='warning'),note:clean(input.note,700,kind==='warning')}
      if(v.date)check(/^\d{4}-\d\d-\d\d$/.test(v.date)&&Number.isFinite(Date.parse(v.date))&&new Date(v.date).toISOString().startsWith(v.date))
      if(['scrim','reserve'].includes(kind)){
        v.time=clean(input.time,5,true)
        check(/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time))
        v.opponent=clean(input.opponent,80,true)
        if(kind==='reserve')check(Date.parse(v.date+'T'+v.time+'-03:00')>Date.now(),'Escolha um horário futuro.')
      }
      if(kind==='scrim')for(const k of ['contact','maps','server','format','status'])v[k]=clean(input[k],150)
      if(kind==='reserve')notice=target
    }else if(old&&kind==='reserve'&&mine&&b.op==='answer'&&!v.answer){
      check(['Aceito','Recuso'].includes(b.answer)&&Date.parse(v.date+'T'+v.time+'-03:00')>Date.now(),'Convocação encerrada.')
      v.answer=b.answer;v.at=Date.now();notice=old.actor
    }else if(old&&kind==='reserve'&&b.op==='seen'&&can('reserve.write')&&v.answer)v.seen=true
    else if(old&&kind==='warning'&&mine&&b.op==='ack'&&!v.ack)v.ack=Date.now()
    else if(old&&kind==='trial'&&b.op==='decide'&&can('trial.decide')&&!v.decision){
      check(['Efetivar','Encerrar'].includes(b.answer)&&!mine,'Outra responsável deve decidir.')
      v.decision=b.answer;v.at=Date.now()
    }else denied()
    if(old)await query('update lunar.team_records set body=$1,changed=now(),rev=rev+1 where id=$2',v,b.id)
    else await query('insert into lunar.team_records(kind,target,body,actor) values($1,$2,$3,$4)',kind,target,v,m.perfil)
  }
  await query('insert into ponto.log(pessoa,resultado) values($1,$2)',m.uid,'Central · '+kind+' · '+b.op+' · '+(b.id||target))
  return {ok:true,notice}
}
module.exports=handler(async req=>{
  const b=req.body||{}
  if(req.method!=='POST')fail(405,'Use o aplicativo.')
  if(['join','poll','ban','pick'].includes(b.op))return tx({headers:{}},db=>veto(db,b),false)
  const result=await tx(req,(db,m)=>central(db,m,b))
  if(result.notice){
    const player=result.notice;delete result.notice
    try{
      const {rows}=await pool.query('select sub from lunar.devices d join ponto.membros m on m.perfil=d.player and m.ativo where d.player=$1',[player])
      const sent=await Promise.allSettled(rows.map(d=>require('../lib/jobs').deliver(d.sub,{title:'Lunar Stars · Reservas',body:'Confira a Central da equipe no Início.',wave:'reserve-'+Date.now()})))
      result.pushed=sent.some(x=>x.status==='fulfilled')
    }catch{result.pushed=false}
  }
  return result
})
