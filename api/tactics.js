const {handler,tx,fail,randomBytes,limit}=require('../lib/db')
const [maps,agents]=require('../t-data.json')
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const xy=p=>p&&valid(p.x,0,1000)&&valid(p.y,0,1000)
function validate(d){
 if(!d||typeof d.title!=='string'||!d.title.trim()||d.title.length>70||!Object.hasOwn(maps,d.map)||typeof d.map!=='string'||!['Ataque','Defesa'].includes(d.side)||JSON.stringify(d).length>100000)fail(400,'Confira o mapa e o nome da estratégia.')
 if(!Array.isArray(d.team)||![5,10].includes(d.team.length)||[0,5].some(i=>i<d.team.length&&new Set(d.team.slice(i,i+5).map(p=>p?.name)).size!==5)||!d.team.every(p=>typeof p?.name==='string'&&Object.hasOwn(agents,p.name)&&Array.isArray(p.path)&&p.path[0]?.t===0&&p.path.every((k,i)=>xy(k)&&valid(k.t,0,100)&&(!i||k.t>p.path[i-1].t))))fail(400,'Confira a composição e os tempos.')
 if(!Array.isArray(d.marks)||d.marks.length>250||!d.marks.every(m=>xy(m)&&['skill','pen','text','arrow','circle','enemy','spike'].includes(m.type)&&valid(m.t,0,100)&&valid(m.end,m.t,150)&&Number.isInteger(m.slot)&&valid(m.slot,0,d.team.length-1)&&typeof m.color==='string'&&/^#[\da-f]{6}$/i.test(m.color)&&valid(m.angle,-10,10)&&valid(m.size,1,800)&&Array.isArray(m.points)&&m.points.every(xy)&&(m.type!=='skill'||Number.isInteger(m.skill)&&valid(m.skill,0,3))&&(m.type!=='text'||typeof m.label==='string'&&m.label.length<=90)))fail(400,'Confira as marcações. Limite de 250 por estratégia.')
}
module.exports=handler(async req=>{
 if(req.method!=='POST')fail(405,'Método inválido.')
 const {op,id,rev,doc,mode}=req.body||{}
 return tx(req,async(db,m)=>{
  if(!m.perfil)fail(403,'Perfil sem vínculo.')
  const ok=await db.query("select 1 from moonval_state s,lateral jsonb_array_elements(s.data->'roster') p where s.id='main' and p->>'id'=$1 and p->>'hierarchy'<>'Tryout' and coalesce(p->>'accountStatus','approved')='approved' and coalesce(p->>'trialDecision','')<>'disapproved'",[m.perfil])
  if(!ok.rows.length)fail(403,'Acesso reservado à equipe.')
  await db.query("create table if not exists lunar.tactics(id text primary key,owner uuid not null,mode text not null,rev int default 1,doc jsonb not null,changed timestamptz default now())")
  if(op==='list')return (await db.query("select id,rev,owner=$1 as mine,mode,doc->>'title' as title,doc->>'map' as map from lunar.tactics where owner=$1 or mode<>'private' order by changed desc limit 250",[m.uid])).rows
  if(op==='read'){
   const r=(await db.query("select id,rev,owner=$2 as mine,mode,case when rev<>$3 then doc end as doc from lunar.tactics where id=$1 and (owner=$2 or mode<>'private')",[id,m.uid,rev||0])).rows[0]
   return r||fail(404,'Estratégia indisponível.')
  }
  if(op!=='save'||!['private','view','edit'].includes(mode))fail(400,'Opção inválida.')
  validate(doc)
  await limit('tactics:'+m.uid,300,db)
  if(!id){
   const key=randomBytes(16).toString('hex')
   await db.query('insert into lunar.tactics(id,owner,mode,doc) values($1,$2,$3,$4)',[key,m.uid,mode,doc])
   return {id:key,rev:1,mine:true,mode}
  }
  const r=await db.query("update lunar.tactics set doc=$1,mode=$2,rev=rev+1,changed=now() where id=$3 and rev=$4 and (owner=$5 or (mode='edit' and mode=$2)) returning id,rev,owner=$5 as mine,mode",[doc,mode,id,rev,m.uid])
  return r.rows[0]||fail(409,'Outra pessoa atualizou a estratégia. Salve uma cópia ou reabra a biblioteca.')
 })
})
