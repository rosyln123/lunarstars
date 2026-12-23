const {limit,fail}=require('./db')
const bad=()=>fail(400,'Confira os campos do perfil.')
const text=(v,n)=>{
  if(typeof v!=='string'||v.length>n||v.includes('\0'))bad()
  return v.trim()
}
function skin(v){
  const s={}
  for(const k of ['a','b','c','d','ink']){
    if(v[k]&&!/^#[a-f0-9]{6}$/i.test(text(v[k],7)))bad()
    if(v[k])s[k]=v[k]
  }
  for(const k of ['font','cursor','fx','divider','angle','glass','blur','light','tilt','glow','multi','intensity','custom','nameStyle','usingBanner']){
    if(v[k]!=null)s[k]=text(v[k],30)
  }
  return s
}
function validate(v){
  if(!v||typeof v!=='object'||Buffer.byteLength(JSON.stringify(v))>1700000)fail(400,'Limite de 1,7 MB do Studio. Remova uma imagem do mural ou use um GIF menor.')
  const s=skin(v)
  if(v.movies!==undefined){
    if(!Array.isArray(v.movies)||v.movies.length>12)bad()
    s.movies=v.movies.map(m=>{
      if(!m||!/^tt\d{5,12}$/.test(text(m.id,14))||! /^(?:\d{4})?$/.test(text(m.year,4)))bad()
      return {id:text(m.id,14),title:text(m.title,160),year:text(m.year,4)}
    })
  }
  for(const k of ['mood','until','alias','quotes','favorites','bio','songs','tags','links','layout','privateWall','share','year','match','dedication']){
    if(v[k])s[k]=text(v[k],1200)
  }
  for(const k of ['back','hero','art','seal','seal2','seal3','photo0','photo1','photo2','photo3','photo4','photo5']){
    if(!v[k])continue
    if(!/^data:image\/(webp|png|jpeg|gif);base64,[a-z0-9+/]+=*$/i.test(text(v[k],1300000)))bad()
    s[k]=v[k]
  }
  for(const k of ['x','y','size','rotate','x2','y2','size2','rotate2','x3','y3','size3','rotate3'])if(v[k])s[k]=text(v[k],6)
  for(let i=0;i<6;i++)if(v['caption'+i])s['caption'+i]=text(v['caption'+i],140)
  if(v.closet){
    if(!Array.isArray(v.closet)||v.closet.length>6)bad()
    s.closet=v.closet.map(t=>({...skin(t),name:text(t.name,40)}))
  }
  return s
}
async function space(db,m,b){
  const q=async(sql,...args)=>(await db.query(sql,args)).rows
  const id=text(b.id,100),own=id===m.perfil
  const target=(await q(`select uid from ponto.membros where perfil=$1 and ativo`,id))[0]?.uid
  if(!target)return b.op==='read'?{inactive:true}:fail(404,'Perfil ainda não ativado.')
  if(!(await q("select to_regclass('lunar.spaces') as ready"))[0].ready){
    await q('select pg_advisory_xact_lock(914275)')
    await q("create table if not exists lunar.spaces(owner uuid primary key,rev integer default 1,data jsonb not null)")
    await q(`create table if not exists lunar.wall(id serial primary key,dest uuid,author uuid,kind text,body text,reply text,stamp timestamptz default now())`)
    await q('create index if not exists wall_dest on lunar.wall(dest,id)')
  }
  if(b.op==='read'){
    const row=(await q('select rev,data from lunar.spaces where owner=$1',target))[0]||{rev:0,data:{}}
    if(!own)delete row.data.closet
    const items=await q(`select w.id,a.perfil as sender,w.kind,w.body,w.reply,w.stamp from lunar.wall w
      join ponto.membros a on a.uid=w.author and a.ativo
      where w.dest=$1 and w.id<$3 and (w.dest=$2 or (kind not in ('letter','ask','duo') or reply is not null))
      order by w.id desc limit 30`,target,m.uid,Number.isSafeInteger(b.before)?b.before:2147483647)
    const duo=(await q(`select w.id,a.perfil from lunar.wall w join ponto.membros a on a.uid=case when w.dest=$1 then w.author else w.dest end and a.ativo
      where w.kind='duo' and w.reply is not null and $1 in(w.dest,w.author)`,target))[0]
    return {...row,items,duo:duo?.perfil,duoItem:duo?.id}
  }
  await limit('studio:'+m.uid,60,db)
  if(b.op==='save'&&own){
    const data=validate(b.data)
    const row=b.rev===0?await q('insert into lunar.spaces(owner,data) values($1,$2) on conflict do nothing returning rev',target,data)
      :await q('update lunar.spaces set data=$2,rev=rev+1 where owner=$1 and rev=$3 returning rev',target,data,b.rev)
    if(!row.length)fail(409,'Perfil alterado em outra janela. Reabra o Studio.')
    return row[0]
  }
  if(b.op==='send'&&!own){
    const kind=text(b.kind,15),body=text(b.body, b.kind==='draw'?60000:600)
    if(!['note','ask','letter','gift','reaction','song','draw','duo'].includes(kind)||!body)bad()
    if(kind==='draw'&&!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(body))bad()
    if(kind==='song'&&!/^[a-zA-Z0-9]{22}$/.test(body))bad()
    if((await q("select data->>'privateWall' as locked from lunar.spaces where owner=$1",target))[0]?.locked==='yes')fail(403,'Mural fechado.')
    if(['duo','reaction'].includes(kind))await q('delete from lunar.wall where author=$1 and dest=$2 and kind=$3 and reply is null',m.uid,target,kind)
    await q('insert into lunar.wall(dest,author,kind,body) values($1,$2,$3,$4)',target,m.uid,kind,body)
    return {ok:true}
  }
  if(!Number.isSafeInteger(b.item))bad()
  if(b.op==='delete'){
    await q('delete from lunar.wall where id=$1 and $2 in(dest,author)',b.item,m.uid)
    return {ok:true}
  }
  if(b.op==='answer'&&own){
    const reply=text(b.reply,600)
    if(!reply)bad()
    await q('select pg_advisory_xact_lock(914276)')
    const item=(await q("select author,kind from lunar.wall where id=$1 and dest=$2 and kind in ('ask','duo') and reply is null for update",b.item,target))[0]
    if(!item)bad()
    if(item.kind==='duo'){
      if((await q("select 1 from lunar.wall where kind='duo' and reply is not null and (dest in ($1,$2) or author in ($1,$2))",target,item.author)).length)fail(409,'Uma das duas já tem duo. Desfaça o vínculo primeiro.')
    }
    await q('update lunar.wall set reply=$2 where id=$1',b.item,reply)
    return {ok:true}
  }
  bad()
}
module.exports=space
