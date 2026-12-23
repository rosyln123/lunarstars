const {fail,digest}=require('./db')
function validate(src){
  const bad=()=>fail(400,'GIF inválido ou muito grande. Use até 1,8 MB, 1600 × 1200 e 180 quadros.')
  if(typeof src!=='string'||src.length>2400030||!src.startsWith('data:image/gif;base64,'))bad()
  const b=Buffer.from(src.slice(22),'base64')
  if(b.toString('base64')!==src.slice(22))bad()
  if(b.length<14||b.length>1800000||!['GIF87a','GIF89a'].includes(b.toString('ascii',0,6)))bad()
  const w=b.readUInt16LE(6),h=b.readUInt16LE(8)
  if(!w||!h||w>1600||h>1200)bad()
  const palette=x=>x&128?3*(2<<(x&7)):0
  let pos=13+palette(b[10]),frames=0
  while(pos<b.length){
    const type=b[pos++]
    if(type===59&&frames&&pos===b.length)return digest(src)
    if(type===33)pos++
    else if(type===44){
      if(pos+10>b.length||++frames>180||frames*w*h>80000000||b.readUInt16LE(pos)+b.readUInt16LE(pos+4)>w||b.readUInt16LE(pos+2)+b.readUInt16LE(pos+6)>h)bad()
      pos+=10+palette(b[pos+8])
    }else bad()
    while(pos<b.length&&b[pos])pos+=1+b[pos]
    pos++
  }
  bad()
}
async function table(db){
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
async function get(db,m,id){
  await table(db)
  const {rows}=await db.query(`select b.src,b.version from lunar.banners b join moonval_state s on s.id='main', lateral jsonb_array_elements(s.data->'roster') p, lateral jsonb_array_elements(s.data->'roster') viewer where b.perfil=$1 and p->>'id'=b.perfil and viewer->>'id'=$2 and coalesce(viewer->>'accountStatus','approved')='approved' and coalesce(p->>'accountStatus','approved')='approved'`,[String(id),m.perfil])
  return rows[0]||{}
}
module.exports={save,get,validate,table}
