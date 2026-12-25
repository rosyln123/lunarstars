const {handler,tx,fail,randomBytes,limit}=require('../lib/db')
const [maps,agents]=require('../t-data.json')
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const xy=p=>p&&valid(p.x,0,1000)&&valid(p.y,0,1000)
function validate(d){
 for(const k of ['plans74','rivals74'])if(d?.[k]!==undefined){
  if(!Array.isArray(d[k])||d[k].some(x=>!x||x.map!==d.map||x.plans74!==undefined||x.rivals74!==undefined||!valid(x.time,0,100)||typeof x.notes!=='string'))fail(400,'Confira os planos.')
  d[k].forEach(validate)
 }
 if(d?.buys74!==undefined&&(!Array.isArray(d.buys74)||d.buys74.some(row=>!Array.isArray(row))))fail(400,'Confira os rounds.')
 if(!d||typeof d.title!=='string'||!d.title.trim()||d.title.length>70||!Object.hasOwn(maps,d.map)||typeof d.map!=='string'||!['Ataque','Defesa'].includes(d.side)||JSON.stringify(d).length>100000)fail(400,'Confira o mapa e o nome da estratégia.')
 if(!Array.isArray(d.team)||(d.team.length!==5&&d.team.length<10)||!d.team.every((p,i)=>typeof p?.name==='string'&&Object.hasOwn(agents,p.name)&&(i<10||typeof p.enemy==='boolean')&&Array.isArray(p.path)&&p.path[0]?.t===0&&p.path.every((k,i)=>xy(k)&&valid(k.t,0,100)&&(!i||k.t>p.path[i-1].t))))fail(400,'Confira a composição e os tempos.')
 if(!Array.isArray(d.marks)||d.marks.length>250||!d.marks.every(m=>xy(m)&&['skill','pen','text','arrow','circle','enemy','spike'].includes(m.type)&&valid(m.t,0,100)&&valid(m.end,m.t,150)&&Number.isInteger(m.slot)&&valid(m.slot,0,d.team.length-1)&&typeof m.color==='string'&&/^#[\da-f]{6}$/i.test(m.color)&&valid(m.angle,-10,10)&&valid(m.size,1,800)&&Array.isArray(m.points)&&m.points.every(xy)&&(m.type!=='skill'||Number.isInteger(m.skill)&&valid(m.skill,0,3))&&(m.type!=='text'||typeof m.label==='string'&&m.label.length<=90)))fail(400,'Confira as marcações. Limite de 250 por estratégia.')
}
module.exports=handler(async req=>{
 if(req.method!=='POST')fail(405,'Método inválido.')
 const {op,id,rev,doc,mode}=req.body||{}
 return tx(req,async(db,m)=>{
  if(!m.perfil)fail(403,'Perfil sem vínculo.')
  const ok=await db.query("select 1 from moonval_state s,lateral jsonb_array_elements(s.data->'roster') p where s.id='main' and p->>'id'=$1 and p->>'hierarchy'<>'Tryout' and coalesce(p->>'accountStatus','approved')='approved' and coalesce(p->>'trialDecision','')<>'disapproved'",[m.perfil])
  if(!ok.rows.length)fail(403,'Acesso reservado à equipe.')
  if(typeof op==='string'&&op.startsWith('lab.')){
   const {kind,body,target,dot}=req.body
   const people=(await db.query(`select a.id::text as uid,p->>'name' as name,p->>'hierarchy' as role,
    a.email_confirmed_at is not null and exists(select 1 from jsonb_array_elements(coalesce(s.data->'customRoles','[]')) r where coalesce(p->'roleIds','[]') ? (r->>'id') and lower(regexp_replace(r->>'name','[^a-zA-Z]','','g')) in ('coach','treinador','treinadora','headcoach')) as staff,
    a.email_confirmed_at is not null as verified
    from moonval_state s,lateral jsonb_array_elements(s.data->'roster') p join ponto.membros u on u.perfil=p->>'id' and u.ativo join lunar.accounts a on a.id=u.uid
    where s.id='main' and ($1::boolean or a.id=$2) and p->>'hierarchy'<>'Tryout' and coalesce(p->>'accountStatus','approved')='approved' and coalesce(p->>'trialDecision','')<>'disapproved'`,[op==='lab.me'||kind==='note',m.uid])).rows
   const me=people.find(x=>x.uid===m.uid)
   if(!me)fail(403,'Perfil inativo.')
   const coach=!!(m.admin||me.staff||me.verified&&['coach','treinador','treinadora','tecnico','tecnica','headcoach'].includes(String(me.role).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')))
   if(op==='lab.rivals')return (await db.query("select t.id,t.doc->>'map' as map,t.doc->>'title' as strategy,x->>'title' as title,x->>'notes' as notes from lunar.tactics t,lateral jsonb_array_elements(t.doc->'rivals74') x where owner=$1 or mode<>'private' order by changed desc limit 150",[m.uid])).rows
   if(op==='lab.me')return {coach,uid:m.uid,people:people.map(({uid,name})=>({uid,name}))}
   const key=()=>randomBytes(12).toString('hex')
   if(op.startsWith('lab.sync')){
    await db.query('create table if not exists lunar.workshop(id text primary key,owner uuid,rev int default 1,doc jsonb,peers jsonb default \'{}\',stamp timestamptz default now())')
    if(op==='lab.syncList'){
     await db.query("delete from lunar.workshop where stamp<now()-interval '2 hours'")
     return (await db.query("select id,doc->>'title' as title,doc->>'map' as map from lunar.workshop where stamp>now()-interval '2 hours' order by stamp desc limit 40")).rows
    }
    if(op==='lab.syncEnd'){
     await db.query('delete from lunar.workshop where id=$1 and owner=$2',[id,m.uid]);return {ok:true}
    }
    if(doc){
     validate(doc)
     if(doc.marks.some(a=>a.lineup||typeof a.key74!=='string'||a.key74.length>60)||new Set(doc.marks.map(a=>a.key74)).size!==doc.marks.length)fail(400,'Use a prancheta sem lineups nesta sala.')
    }
    if(op==='lab.syncNew'){
     if(!doc)fail(400,'Confira o mapa.')
     await limit('labnew:'+m.uid,15,db)
     return (await db.query('insert into lunar.workshop(id,owner,doc) values($1,$2,$3) returning id,rev,doc,true as mine',[key(),m.uid,doc])).rows[0]
    }
    if(op!=='lab.sync')fail(400,'Ação inválida.')
    const row=(await db.query("select rev,owner=$2 as mine,doc->>'map' as map,case when rev is distinct from $3::int then doc end as doc,peers from lunar.workshop where id=$1 and stamp>now()-interval '2 hours' for update",[id,m.uid,rev??null])).rows[0]
    if(!row)fail(404,'Sala encerrada. Guarde sua cópia.')
    const accepted=!!doc&&rev===row.rev
    if(accepted&&row.map!==doc.map)fail(409,'O mapa mudou. Crie outra sala.')
    const now=Date.now()
    for(const k in row.peers)if(now-row.peers[k].at>7000)delete row.peers[k]
    if(xy(dot))row.peers[m.uid]={x:dot.x,y:dot.y,name:me.name,at:now}
    if(!accepted&&xy(dot))await db.query('update lunar.workshop set stamp=now(),peers=$2 where id=$1',[id,row.peers])
    if(accepted)await db.query('update lunar.workshop set stamp=now(),peers=$2,doc=coalesce($3::jsonb,doc),rev=rev+$4 where id=$1',[id,row.peers,accepted?doc:null,accepted?1:0])
    delete row.peers[m.uid]
    return {id,mine:row.mine,accepted,rev:row.rev+Number(accepted),peers:Object.values(row.peers),doc:!accepted&&row.rev!==rev?row.doc:null}
   }
   if(!['note','vod','study','answer'].includes(kind))fail(400,'Categoria inválida.')
   await db.query('create table if not exists lunar.training(id text primary key,kind text,owner uuid,target text,body jsonb,created timestamptz default now())')
   if(op==='lab.list'){
    return (await db.query("select id,owner::text as author,target,owner=$1 as mine,body,created from lunar.training where kind=$2 and (kind in ('study','vod') or owner=$1 or (kind='note' and target=$1::text) or (kind='answer' and $3)) order by created desc limit 300",[m.uid,kind,coach])).rows
   }
   if(op==='lab.remove'){
    const result=await db.query('delete from lunar.training where id=$1 and owner=$2 and kind=$3 returning id',[id,m.uid,kind])
    if(!result.rows.length)fail(403,'Somente a autora pode excluir.')
    if(kind==='study')await db.query("delete from lunar.training where target=$1 and kind='answer'",[id])
    return {ok:true}
   }
   if(op!=='lab.add'||typeof body?.text!=='string'||!body.text.trim()||body.text.length>3000||JSON.stringify(body).length>40000)fail(400,'Confira o texto e o tamanho do desenho.')
   if(['study','note'].includes(kind)&&!coach)fail(403,'Apenas coach ou liderança.')
   if(kind==='note'&&target!=='private'&&!people.some(x=>x.uid===target))fail(400,'Jogadora indisponível.')
   if(kind==='study'&&(typeof body.question!=='string'||typeof body.link!=='string'||body.link&&!/^https:\/\//i.test(body.link)))fail(400,'Confira o material.')
   if(kind==='answer'&&!(await db.query("select 1 from lunar.training where id=$1 and kind='study' for share",[target])).rows.length)fail(404,'Material indisponível.')
   if(kind==='vod'&&(!valid(body.time,0,86400)||typeof body.video!=='string'||!Array.isArray(body.lines)||body.lines.some(l=>!Array.isArray(l)||l.some(p=>!Array.isArray(p)||!valid(p[0],0,1)||!valid(p[1],0,1)))))fail(400,'Confira a anotação.')
   await limit('training:'+m.uid,90,db)
   await db.query('insert into lunar.training(id,kind,owner,target,body) values($1,$2,$3,$4,$5)',[key(),kind,m.uid,String(target||'').slice(0,100),body])
   return {ok:true}
  }
  await db.query("create table if not exists lunar.tactics(id text primary key,owner uuid not null,mode text not null,rev int default 1,doc jsonb not null,changed timestamptz default now())")
  if(typeof op==='string'&&op.startsWith('slides.')){
   const {title,pages,page,shared}=req.body
   await db.query('create table if not exists lunar.tactic_decks(id text primary key,owner uuid not null,title text not null,pages jsonb not null,shared boolean default false,slide int default 0,created timestamptz default now())')
   if(op==='slides.list')return (await db.query('select id,title,owner=$1 as mine,shared,jsonb_array_length(pages) as count from lunar.tactic_decks where owner=$1 or shared order by created desc limit 100',[m.uid])).rows
   if(op==='slides.save'){
    await limit('slides:'+m.uid,12,db)
    if(typeof title!=='string'||!title.trim()||title.length>100||!Array.isArray(pages)||!pages.length||pages.length>40||JSON.stringify(pages).length>3750000)fail(400,'Confira o nome e o tamanho da apresentação.')
    for(const p of pages){
     if(typeof p!=='string'||!p.startsWith('data:image/webp;base64,')||/[^A-Za-z0-9+/=]/.test(p.slice(23)))fail(400,'Página inválida.')
     const buf=Buffer.from(p.slice(23),'base64')
     if(buf.length<30||buf.toString('latin1',0,4)!=='RIFF'||buf.toString('latin1',8,12)!=='WEBP'||buf.readUInt32LE(4)!==buf.length-8)fail(400,'Formato de página inválido.')
     let image=false
     for(let i=12;i<buf.length;){
      if(i+8>buf.length)fail(400,'Página incompleta.')
      const tag=buf.toString('latin1',i,i+4),size=buf.readUInt32LE(i+4)
      if(i+8+size+(size%2)>buf.length)fail(400,'Página incompleta.')
      if(tag==='VP8X'){
       if(i!==12||size!==10||buf.readUIntLE(i+12,3)>=3000||buf.readUIntLE(i+15,3)>=3000)fail(400,'Dimensão inválida.')
      }else if(tag==='VP8 '){
       if(image||size<10||(buf.readUInt16LE(i+14)&16383)>3000||(buf.readUInt16LE(i+16)&16383)>3000)fail(400,'Página inválida.')
       image=true
      }else if(!['ICCP','ALPH','EXIF','XMP '].includes(tag))fail(400,'Use páginas WebP estáticas.')
      i+=8+size+(size%2)
     }
     if(!image)fail(400,'Imagem ausente.')
    }
    await db.query('select pg_advisory_xact_lock(hashtext($1))',['deck:'+m.uid])
    if((await db.query('select count(*)::int as n from lunar.tactic_decks where owner=$1',[m.uid])).rows[0].n>=10)fail(400,'Limite de 10 apresentações. Remova uma antes de salvar.')
    const key=randomBytes(16).toString('hex')
    await db.query('insert into lunar.tactic_decks(id,owner,title,pages) values($1,$2,$3,$4::jsonb)',[key,m.uid,title,JSON.stringify(pages)])
    return {id:key,mine:true,shared:false,slide:0}
   }
   if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))fail(400,'Apresentação inválida.')
   let result
   if(op==='slides.read')result=await db.query('select id,title,owner=$2 as mine,shared,pages,slide from lunar.tactic_decks where id=$1 and (owner=$2 or shared)',[id,m.uid])
   else if(op==='slides.follow')result=await db.query('select slide from lunar.tactic_decks where id=$1 and shared',[id])
   else if(op==='slides.share'&&typeof shared==='boolean')result=await db.query('update lunar.tactic_decks set shared=$3 where id=$1 and owner=$2 returning shared',[id,m.uid,shared])
   else if(op==='slides.turn'&&Number.isInteger(page)&&page>=0)result=await db.query('update lunar.tactic_decks set slide=$3 where id=$1 and owner=$2 and shared and $3<jsonb_array_length(pages) returning slide',[id,m.uid,page])
   else if(op==='slides.remove')result=await db.query('delete from lunar.tactic_decks where id=$1 and owner=$2 returning id',[id,m.uid])
   else fail(400,'Opção inválida.')
   return result.rows[0]||fail(404,'Apresentação indisponível.')
  }
  if(['history','recover','save'].includes(op)&&id){
   await db.query('create table if not exists lunar.tactic_versions(id text,rev int,doc jsonb not null,created timestamptz default now(),primary key(id,rev))')
   if(op!=='save'){
    const rows=(await db.query('select v.rev,v.created'+(op==='recover'?',v.doc':'')+' from lunar.tactic_versions v join lunar.tactics a using(id) where a.owner=$1 and v.id=$2 and ($3::int is null or v.rev=$3) order by v.rev desc limit 20',[m.uid,id,op==='recover'?rev||0:null])).rows
    return op==='history'?rows:rows[0]||fail(404,'Versão indisponível.')
   }
  }
  if(['archive','trash','restore'].includes(op)){
   await db.query("create table if not exists lunar.tactic_trash(id text primary key,owner uuid,rev int,doc jsonb,removed timestamptz default now())")
   if(op==='trash')return (await db.query("select id,doc->>'title' as title,doc->>'map' as map from lunar.tactic_trash where owner=$1 order by removed desc",[m.uid])).rows
   const result=op==='archive'
    ?await db.query("with moved as (delete from lunar.tactics where owner=$1 and id=$2 and rev=$3 returning id,owner,rev,doc) insert into lunar.tactic_trash(id,owner,rev,doc) select * from moved returning id",[m.uid,id,rev])
    :await db.query("with moved as (delete from lunar.tactic_trash where owner=$1 and id=$2 returning id,owner,rev,doc) insert into lunar.tactics(id,owner,rev,doc,mode) select id,owner,rev+1,doc,'private' from moved returning id",[m.uid,id])
   return result.rows[0]||fail(409,'Reabra a biblioteca e confira a versão e a autoria.')
  }
  if(['room.list','room.open','room.send','room.get','room.end'].includes(op)){
   if(['room.open','room.send'].includes(op)&&!m.admin){
    const {player,roles,confirmed}=(await db.query("select p as player,s.data->'customRoles' as roles,a.email_confirmed_at as confirmed from moonval_state s join lunar.accounts a on a.id=$1,lateral jsonb_array_elements(s.data->'roster') p where s.id='main' and p->>'id'=$2",[m.uid,m.perfil])).rows[0]||{}
    const coach=v=>['coach','treinador','treinadora','tecnico','tecnica','headcoach'].includes(String(v).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,''))
    if(!confirmed||!(coach(player.hierarchy)||(roles||[]).some(r=>r.id!=null&&(player.roleIds||[]).includes(r.id)&&coach(r.name))))fail(403,'Só o coach ou a liderança pode criar salas.')
   }
   await db.query('create table if not exists lunar.board_rooms(id text primary key,host uuid unique,doc jsonb,state jsonb,seq int default 1,stamp timestamptz default now())')
   if(op==='room.list'||op==='room.open')await db.query("delete from lunar.board_rooms where stamp<now()-interval '40 seconds'")
   if(op==='room.list')return (await db.query("select id,doc->>'title' as title,doc->>'map' as map from lunar.board_rooms where stamp>now()-interval '25 seconds' order by stamp desc")).rows
   if(op==='room.end'){await db.query('delete from lunar.board_rooms where host=$1 and id=$2',[m.uid,id]);return {ok:true}}
   if(op==='room.get')return (await db.query("select seq,state,case when seq<>$2 then doc end as doc,extract(epoch from now()-stamp)::float as age from lunar.board_rooms where id=$1 and stamp>now()-interval '25 seconds'",[id,rev||0])).rows[0]||fail(404,'Sala encerrada.')
   const v=req.body.state
   if(!v||!valid(v.t,0,100)||!valid(v.zoom,.7,4)||!Number.isInteger(v.rotation)||!valid(v.rotation,0,3)||!valid(v.speed,.1,10)||!valid(v.x,-5000,5000)||!valid(v.y,-5000,5000)||typeof v.run!=='boolean'||v.dot&&!xy(v.dot)||JSON.stringify(v).length>500)fail(400,'Confira a posição da câmera.')
   if(doc||op==='room.open')validate(doc)
   if(op==='room.open')return (await db.query('insert into lunar.board_rooms(id,host,doc,state) values($1,$2,$3,$4) on conflict(host) do update set id=excluded.id,doc=excluded.doc,state=excluded.state,stamp=now(),seq=1 returning id',[randomBytes(16).toString('hex'),m.uid,doc,v])).rows[0]
   return (await db.query("update lunar.board_rooms set stamp=now(),state=$3,doc=coalesce($4::jsonb,doc),seq=seq+case when $4::jsonb is null then 0 else 1 end where id=$1 and host=$2 and stamp>now()-interval '25 seconds' returning seq",[id,m.uid,v,doc||null])).rows[0]||fail(404,'Sala encerrada.')
  }
  if(['broadcast','watch','stop','rooms'].includes(op)){
   if(['broadcast','stop'].includes(op)&&!m.admin)fail(403,'Só a liderança pode apresentar.')
   await db.query('create table if not exists lunar.tactic_live(id text primary key,host uuid,rev int,state jsonb,stamp timestamptz)')
   if(op==='rooms')return (await db.query("select id,rev,a.doc->>'map' as map,a.doc->>'title' as title from lunar.tactic_live l join lunar.tactics a using(id,rev) where a.mode<>'private' and stamp>now()-interval '20 seconds' order by stamp desc")).rows
   if(op==='stop'){
    await db.query('delete from lunar.tactic_live where id=$1 and host=$2',[id,m.uid])
    return {ok:true}
   }
   const {state:s}=req.body
   if(op==='watch'){
    return (await db.query("select l.state,extract(epoch from now()-l.stamp)::float as age from lunar.tactic_live l join lunar.tactics a using(id,rev) where id=$1 and rev=$2 and a.mode<>'private' and stamp>now()-interval '20 seconds'",[id,rev])).rows[0]||fail(404,'Sem transmissão nesta versão. Confira se a sala está aberta.')
   }
   if(!s||s.rotation!=null&&(!Number.isInteger(s.rotation)||!valid(s.rotation,0,3))||s.zoom!=null&&!valid(s.zoom,.7,4)||s.center&&(!valid(s.center.x,-5000,5000)||!valid(s.center.y,-5000,5000))||!valid(s.t,0,100)||!valid(s.speed,0.1,10)||typeof s.run!=='boolean'||!Number.isInteger(s.count)||!valid(s.count,0,5)||s.dot&&!xy(s.dot)||JSON.stringify(s).length>450)fail(400,'Posição inválida.')
   const pushed=await db.query("insert into lunar.tactic_live as l select id,$2,rev,$4::jsonb,now() from lunar.tactics where id=$1 and rev=$3 and mode<>'private' on conflict(id) do update set state=excluded.state,stamp=now(),host=excluded.host,rev=excluded.rev where l.host=$2 or l.stamp<now()-interval '20 seconds' returning id",[id,m.uid,rev,s])
   return pushed.rows[0]||fail(409,'Confira a versão e se outra pessoa já está apresentando.')
  }
  if(op==='list')return (await db.query("select id,rev,owner=$1 as mine,mode,doc->>'title' as title,doc->>'map' as map,doc->>'side' as side,left(doc->>'category',25) as category,jsonb_path_exists(doc,'$.marks[*].lineup') as lineups,(select jsonb_agg(agent->>'name') from jsonb_array_elements(doc->'team') with ordinality as p(agent,n) where (n<=5 or (n>10 and agent->>'enemy'='false')) and coalesce(agent->>'vacant','false')<>'true') as agents from lunar.tactics where owner=$1 or mode<>'private' order by changed desc limit 250",[m.uid])).rows
  if(op==='read'){
   const r=(await db.query("select id,rev,owner=$2 as mine,mode,case when rev<>$3 then doc end as doc from lunar.tactics where id=$1 and (owner=$2 or mode<>'private')",[id,m.uid,rev||0])).rows[0]
   return r||fail(404,'Estratégia indisponível.')
  }
  if(op==='shareLive'&&(!m.admin||id||mode!=='view'))fail(403,'Só a liderança pode apresentar.')
  if(!['save','shareLive'].includes(op)||!['private','view','edit'].includes(mode))fail(400,'Opção inválida.')
  validate(doc)
  await limit('tactics:'+m.uid,300,db)
  if(!id){
   const key=randomBytes(16).toString('hex')
   await db.query('insert into lunar.tactics(id,owner,mode,doc) values($1,$2,$3,$4)',[key,m.uid,mode,doc])
   return {id:key,rev:1,mine:true,mode}
  }
  await db.query("insert into lunar.tactic_versions(id,rev,doc) select id,rev,doc from lunar.tactics where id=$1 and rev=$2 and (owner=$3 or mode='edit') on conflict do nothing",[id,rev,m.uid])
  await db.query('delete from lunar.tactic_versions where id=$1 and rev<=(select max(rev)-20 from lunar.tactic_versions where id=$1)',[id])
  const r=await db.query("update lunar.tactics set doc=$1,mode=$2,rev=rev+1,changed=now() where id=$3 and rev=$4 and (owner=$5 or (mode='edit' and mode=$2)) returning id,rev,owner=$5 as mine,mode",[doc,mode,id,rev,m.uid])
  return r.rows[0]||fail(409,'Outra pessoa atualizou a estratégia. Salve uma cópia ou reabra a biblioteca.')
 })
})
