const {fail,digest}=require('./db')
const partSize=2800000
const maxChars=22+4*Math.ceil(10*1024*1024/3)
const maxParts=Math.ceil(maxChars/partSize)
function partNumber(n){
  if(!Number.isInteger(n)||n<0||n>=maxParts)fail(400,'Parte inválida.')
  return n
}
async function stage(db,m,{upload,part,chunk}){
  partNumber(part)
  if(typeof upload!=='string'||! /^[a-f0-9-]{36}$/.test(upload)||typeof chunk!=='string'||!chunk.length||chunk.length>partSize||part*partSize+chunk.length>maxChars)fail(400,'Envio inválido.')
  if(!part&&!chunk.startsWith('data:image/gif;base64,'))fail(400,'GIF inválido.')
  await table(db)
  if(!part)await db.query("delete from lunar.banner_parts where perfil=$1 or expires<now()",[m.perfil])
  await db.query(`insert into lunar.banner_parts(perfil,upload,part,chunk) values($1,$2,$3,$4)
    on conflict(perfil,part) do update set chunk=excluded.chunk,upload=excluded.upload,expires=excluded.expires`,[m.perfil,upload,part,chunk])
  return {ok:true}
}
async function assemble(db,m,upload){
  if(typeof upload!=='string'||! /^[a-f0-9-]{36}$/.test(upload))fail(400,'Envio inválido.')
  const {rows}=await db.query('delete from lunar.banner_parts where perfil=$1 and upload=$2 and expires>now() returning part,chunk',[m.perfil,upload])
  if(!rows.length||rows.sort((a,b)=>a.part-b.part).some((x,i)=>x.part!==i))fail(409,'Envio incompleto. Tente salvar o banner novamente.')
  return rows.map(x=>x.chunk).join('')
}

function validate(src){
  const bad=()=>fail(400,'GIF inválido ou muito grande. Use até 10 MB, 1920 × 1200, 240 quadros e 120 milhões de pixels no total.')
  if(typeof src!=='string'||src.length>maxChars||!src.startsWith('data:image/gif;base64,'))bad()
  const b=Buffer.from(src.slice(22),'base64')
  if(b.toString('base64')!==src.slice(22))bad()
  if(b.length<14||b.length>10*1024*1024||!['GIF87a','GIF89a'].includes(b.toString('ascii',0,6)))bad()
  const w=b.readUInt16LE(6),h=b.readUInt16LE(8)
  if(!w||!h||w>1920||h>1200)bad()
  const palette=x=>x&128?3*(2<<(x&7)):0
  let pos=13+palette(b[10]),frames=0
  while(pos<b.length){
    const type=b[pos++]
    if(type===59&&frames&&pos===b.length)return digest(src)
    if(type===33)pos++
    else if(type===44){
      if(pos+10>b.length||++frames>240||frames*w*h>120000000||b.readUInt16LE(pos)+b.readUInt16LE(pos+4)>w||b.readUInt16LE(pos+2)+b.readUInt16LE(pos+6)>h)bad()
      pos+=10+palette(b[pos+8])
    }else bad()
    while(pos<b.length&&b[pos])pos+=1+b[pos]
    pos++
  }
  bad()
}
async function table(db){
  await db.query("create table if not exists lunar.banner_parts(perfil text,upload text,part integer,chunk text not null,expires timestamptz default now()+interval '15 minutes',primary key(perfil,part))")
  await db.query('create table if not exists lunar.banners(perfil text primary key, version text not null, src text not null)')
}
async function save(db,m,data,src){
  if(src===undefined)return
  const p=data.roster.find(x=>String(x.id)===m.perfil)
  if(!p)fail(403,'Perfil não disponível.')
  const version=src===null?'':validate(src)
  await table(db)
  if(!version)await db.query('delete from lunar.banners where perfil=$1',[m.perfil])
  else{
    p.banner=''
    await db.query('insert into lunar.banners values($1,$2,$3) on conflict(perfil) do update set version=excluded.version,src=excluded.src',[m.perfil,version,src])
  }
  p.gifVersion=version
  return version
}
async function get(db,m,id,part=0){
  const offset=partNumber(part)*partSize
  await table(db)
  const {rows}=await db.query(`select substr(b.src,$3::int+1,$4::int) as src,length(b.src)>($3::int+$4::int) as more,b.version from lunar.banners b join moonval_state s on s.id='main', lateral jsonb_array_elements(s.data->'roster') p, lateral jsonb_array_elements(s.data->'roster') viewer where b.perfil=$1 and p->>'id'=b.perfil and viewer->>'id'=$2 and coalesce(viewer->>'accountStatus','approved')='approved' and coalesce(p->>'accountStatus','approved')='approved'`,[String(id),m.perfil,offset,partSize])
  return rows[0]||{}
}
module.exports={save,get,validate,table,stage,assemble}
