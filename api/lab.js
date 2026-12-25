const {handler,tx,fail,limit}=require('../lib/db')
const deny=()=>fail(403,'Acesso restrito.')
const ok=x=>{if(!x)fail(400,'Confira os campos e tente novamente.')}
const text=(s,n=1400,required=false)=>{
 ok(typeof s==='string'&&s.length<=n&&!s.includes('\0')&&(!required||s.trim()))
 return s.trim()
}
const kinds='erro boot exercicio radio igl reserva foco crise site copa tarefa desafio inscricao humor sugestao resposta dica'.split(' ')
const training=['erro','boot','exercicio','radio','igl','reserva','foco','crise','tarefa','dica','sugestao','resposta']
async function work(db,m,b,ip){
 const rows=async(sql,...args)=>(await db.query(sql,args)).rows
 const guest=!m
 const me=m?.perfil||'',admin=!!m?.admin
 let coach=admin
 if(!guest){
  if(!me)deny()
  const [person]=await rows("select x->>'name' as name from moonval_state s, lateral jsonb_array_elements(data->'roster') x where s.id='main' and x->>'id'=$1 and coalesce(x->>'accountStatus','approved')='approved' and coalesce(x->>'trialDecision','')<>'disapproved' and lower(coalesce(x->>'hierarchy',''))<>'tryout'",me)
  if(!person)deny()
  if(!admin){
   const [role]=await rows(`select p->>'hierarchy' as role,exists(select 1 from jsonb_array_elements(coalesce(s.data->'customRoles','[]')) r where coalesce(p->'roleIds','[]') ? (r->>'id') and lower(regexp_replace(r->>'name','[^a-zA-Z]','','g')) in ('coach','treinador','treinadora','headcoach')) as staff
   from moonval_state s,lateral jsonb_array_elements(data->'roster') p join lunar.accounts a on a.id=$1 and a.email_confirmed_at is not null where s.id='main' and p->>'id'=$2`,m.uid,me)
   coach=!!(role?.staff||['coach','treinador','treinadora','tecnico','tecnica','headcoach'].includes(String(role?.role).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')))
  }
 }
 if(['prep88','prep88.save'].includes(b.op)){
  if(!coach||!m?.perfil)deny()
  return require('./scrim').prep88(db,m,b)
 }
 if(!(await rows("select to_regclass('lunar.lab81') as ready"))[0].ready){
  if(guest)return {items:[]}
  await rows('select pg_advisory_xact_lock(8471981)')
  await rows("create table if not exists lunar.lab81(id serial primary key,kind text not null,author text not null,target text not null,body jsonb not null,rev int default 1,updated timestamptz default now(),gone boolean default false)")
  await rows("create unique index if not exists lab81_site on lunar.lab81(kind) where kind='site' and not gone")
 }
 const active="not gone and (kind<>'humor' or updated>now()-interval '24 hours')"
 if(b.op==='public')return {items:await rows("select id,kind,body from lunar.lab81 where not gone and kind in ('site','copa') and body->>'open'='sim' order by id desc limit 50")}
 if(b.op==='list'){
  if(guest)deny()
  const items=await rows(`select id,kind,author,target,body,rev,updated from lunar.lab81 where ${active}
  and (author=$1 or target=$1 or target='team' or (target='staff' and ($2 or ($3 and kind=any($4::text[]))))) order by updated desc,id desc limit 500`,me,admin,coach,training)
  const people=await rows("select x->>'id' as id,x->>'name' as name from moonval_state s,lateral jsonb_array_elements(data->'roster') x where s.id='main' and coalesce(x->>'accountStatus','approved')='approved' and coalesce(x->>'trialDecision','')<>'disapproved' and lower(coalesce(x->>'hierarchy',''))<>'tryout'")
  return {items,me,admin,coach,people}
 }
 if(guest){
  ok(b.op==='submit'&&['desafio','inscricao'].includes(b.kind))
  await limit('lab81-public:'+ip,6,db)
  await limit('lab81-total',120,db)
  const id=Number(b.id);ok(Number.isSafeInteger(id))
  const [parent]=await rows("select kind,body from lunar.lab81 where id=$1 and not gone and body->>'open'='sim' for share",id)
  if(!parent||parent.kind!==(b.kind==='desafio'?'site':'copa')||parent.kind==='site'&&parent.body.scrims!=='sim'||parent.body.rounds?.length)fail(409,'Inscrições fechadas.')
  const data={parent:id,title:text(b.title,60,true),contact:text(b.contact,100,true),details:text(b.details,500,true)}
  if(b.kind==='desafio'){
   data.date=text(b.date,16,true);ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(data.date))
   data.level=text(b.level,45,true);data.format=text(b.format,30,true)
  }
  await rows("insert into lunar.lab81(kind,author,target,body) values($1,'','staff',$2)",b.kind,data)
  return {ok:true}
 }
 await limit('lab81:'+me,90,db)
 if(b.op==='remove'||b.op==='update'){
  const [old]=await rows('select * from lunar.lab81 where id=$1 and not gone for update',Number(b.id)||0)
  const manages=admin||coach&&training.includes(old?.kind)
  if(!old||!(old.author===me||manages&&['staff','team'].includes(old.target)))deny()
  if(old.rev!==b.rev)fail(409,'Outra pessoa atualizou. Reabra a área.')
  if(b.op==='remove'){
   await rows('update lunar.lab81 set gone=true,rev=rev+1 where id=$1',old.id)
   return {ok:true}
  }
  if(!manages||!['team','staff'].includes(old.target))deny()
  if(old.kind==='copa'){
   const data=old.body,rounds=data.rounds||[]
   if(b.start){
    ok(!rounds.length&&Array.isArray(b.teams)&&b.teams.length>=2&&b.teams.length<=32)
    const teams=b.teams.map(t=>text(t,60,true));ok(new Set(teams.map(t=>t.toLowerCase())).size===teams.length)
    data.teams=teams
    let n=2;while(n<teams.length)n*=2
    const pairs=[]
    for(let i=0;i<n/2;i++)pairs.push({a:teams[i],b:teams[n-i-1]||'',winner:teams[n-i-1]?'':teams[i]})
    rounds.push(pairs)
   }else{
    const r=rounds.at(-1),match=r?.[b.match]
    ok(Number.isInteger(b.match)&&match?.b&&!match.winner&&[b.a,b.b].every(x=>Number.isInteger(x)&&x>=0&&x<=99)&&b.a!==b.b)
    match.score=b.a+' × '+b.b;match.winner=b.a>b.b?match.a:match.b
    if(r.every(x=>x.winner)){
     if(r.length===1)data.winner=r[0].winner
     else{const next=[];for(let j=0;j<r.length;j+=2)next.push({a:r[j].winner,b:r[j+1].winner});rounds.push(next)}
    }
   }
   data.rounds=rounds
  }else if(old.kind==='boot'&&b.step!==undefined){
   const n=old.body.details.split('\n').filter(x=>x.trim()&&!x.startsWith('Período · ')).length
   ok(Number.isInteger(b.step)&&b.step>=0&&b.step<n)
   const done=new Set(old.body.done||[])
   if(!done.delete(b.step))done.add(b.step)
   old.body.done=[...done]
  }else if(old.kind==='site')old.body=profile(b)
  else{
   ok(['sugestao','desafio','inscricao','erro','boot','exercicio','reserva','crise'].includes(old.kind))
   ok(['Aceita','Recusada','Concluído','Em treino'].includes(b.state))
   if(old.kind==='sugestao')ok(!old.body.state&&['Aceita','Recusada'].includes(b.state))
   old.body.state=b.state
  }
  await rows('update lunar.lab81 set body=$2,updated=now(),rev=rev+1 where id=$1',old.id,old.body)
  return {ok:true}
 }
 ok(b.op==='add'&&kinds.includes(b.kind)&&!['desafio','inscricao'].includes(b.kind))
 const k=b.kind
 if(!admin&&!(coach&&training.includes(k))&&!['humor','resposta','sugestao'].includes(k))deny()
 const data=k==='site'?profile(b):{title:text(b.title,100,true),details:text(b.details||'',2000)}
 let target='team'
 if(k==='humor'){
  target=b.share===true?'staff':me
  await rows("delete from lunar.lab81 where kind='humor' and (author=$1 or updated<now()-interval '24 hours')",me)
 }
 if(k==='copa')data.open=b.open==='sim'?'sim':'não'
 if(['tarefa','radio','dica'].includes(k)){
  target=text(b.target,100,true)
  ok(!['team','staff'].includes(target))
  ok((await rows("select 1 from moonval_state s,lateral jsonb_array_elements(data->'roster') x where s.id='main' and x->>'id'=$1 and coalesce(x->>'accountStatus','approved')='approved' and coalesce(x->>'trialDecision','')<>'disapproved' and lower(coalesce(x->>'hierarchy',''))<>'tryout'",target)).length)
  if(k==='dica'){
   data.strategy=text(b.strategy,100,true)
   ok((await rows("select 1 from lunar.tactics where id=$1 and mode<>'private'",data.strategy)).length)
  }
 }
 if(k==='resposta'||k==='sugestao'){
  target='staff'
  if(k==='sugestao'){
   const [s]=await rows("select rev,doc->>'map' as map from lunar.tactics where id=$1 and mode<>'private'",b.strategy)
   ok(s&&s.rev===b.version&&[b.x,b.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1000))
   Object.assign(data,{strategy:String(b.strategy),version:s.rev,map:s.map,x:b.x,y:b.y})
  }
 }
 if(['erro','igl','reserva'].includes(k))target='staff'
 if(k==='erro')data.level=text(b.level,16,true)
 if(k==='exercicio')data.image=text(b.image||'',500)
 if(k==='foco'||k==='boot'||k==='exercicio')data.minutes=Math.max(1,Math.min(300,Number(b.minutes)||5))
 await rows('insert into lunar.lab81(kind,author,target,body) values($1,$2,$3,$4)',k,me,target,data)
 return {ok:true}
}
function profile(b){
 const v={};for(const key of ['title','details','roster','awards','social','sponsors'])v[key]=text(b[key]||'',900,key==='title')
 for(const key of ['open','scrims'])v[key]=b[key]==='sim'?'sim':'não'
 return v
}
module.exports=handler(req=>{
 if(req.method!=='POST')fail(405,'Use o aplicativo.')
 const b=req.body||{},pub=['public','submit'].includes(b.op)
 if(b.op==='submit'&&b.kind==='desafio')fail(409,'Use o novo portal em /scrim.html')
 if(String(b.op).startsWith('scrim.'))return require('./scrim').staff(req)
 return tx(pub?{headers:{}}:req,(db,m)=>work(db,m,b,req.headers['x-real-ip']||req.headers['x-forwarded-for']||'guest'),!pub)
})
