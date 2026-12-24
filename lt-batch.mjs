// Keep the recognition engine off the editor's startup path.
async function engine(){
 const {default:T}=await import('./lt-ocr.mjs')
 const w=await T.createWorker('por',1,{workerPath:location.origin+'/lt-ocr-worker.js',corePath:location.origin+'/lt-ocr-core.wasm.js',langPath:location.origin,gzip:false,workerBlobURL:false})
 await w.setParameters({tessedit_pageseg_mode:'6'})
 return w
}
async function read(w,src){
 const image=new Image();image.src=src;await image.decode()
 const cv=document.createElement('canvas'),ctx=cv.getContext('2d')
 const width=cv.width=image.width,height=cv.height=image.height
 ctx.drawImage(image,0,0)
 const px=ctx.getImageData(0,0,width,height),data=px.data
 // Keep light lettering over dark panels, suppress the white page and large map fills.
 for(let y=0;y<height;y++){
  let start=0
  for(let x=0;x<=width;x++){
   const p=(y*width+x)*4
   if(x<width&&data[p+1]>149)continue
   const value=x-start<34?0:255
   for(let k=start;k<x;k++)data.fill(value,(y*width+k)*4,(y*width+k)*4+3)
   if(x<width)data.fill(255,p,p+3)
   start=x+1
  }
 }
 // Group nearby lettering so parallel columns are read in sequence.
 const cols=Math.ceil(width/14),rows=Math.ceil(height/12),grid=new Uint16Array(cols*rows)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(!data[(y*width+x)*4])grid[Math.floor(y/12)*cols+Math.floor(x/14)]++
 const rects=[]
 for(let i=0;i<grid.length;i++){
  if(grid[i]<7)continue
  const q=[i];grid[i]=0
  let l=cols,r=0,t=rows,b=0
  for(let k=0;k<q.length;k++){
   const j=q[k],x=j%cols,y=Math.floor(j/cols)
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
   for(let dy=-1;dy<=1;dy++)for(let dx=-2;dx<=2;dx++){
    if(x+dx<0||x+dx>=cols)continue
    const u=j+dy*cols+dx
    if(grid[u]>=7){grid[u]=0;q.push(u)}
   }
  }
  if(r-l>=8&&b-t>=3&&q.length>=30&&q.length>0.23*(r-l)*(b-t))rects.push([l*14-4,t*12-4,(r-l+1)*14+8,(b-t+1)*12+8])
 }
 if(!rects.length)return ''
 ctx.putImageData(px,0,0)
 const sheet=document.createElement('canvas'),sc=sheet.getContext('2d')
 sheet.width=Math.max(...rects.map(a=>a[2]))+36;sheet.height=Math.min(7000,rects.reduce((n,a)=>n+a[3]+36,18))
 sc.fillStyle='#fff';sc.fillRect(0,0,sheet.width,sheet.height)
 let offset=18
 for(const [x,y,w,h] of rects){sc.drawImage(cv,x,y,w,h,18,offset,w,h);offset+=h+36}
 const {data:result}=await w.recognize(sheet)
 return result.text.split('\n').map(s=>s.trim()).filter(s=>/[a-záéíóúãõç]{3}/i.test(s)).join('\n')
}
export {engine,read}
function convert(studio,doc,map,i,boxes){
 const heading=doc.texts?.slice(0,i+1).reverse().find(x=>/^(TR|CT|Defesa|Ataque)$/i.test(x))
 const draft=studio.fresh(map,(heading?/^(CT|Defesa)$/i.test(heading):boxes[0].flip)?'Defesa':'Ataque')
 draft.title=doc.title.slice(0,50)+' · pág. '+(i+1)
 const paths=new Map()
 boxes.forEach((box,j)=>{
  for(const {name,x,y,err} of box.people){
   if(!paths.has(name))paths.set(name,{name,path:[],err:0})
   const a=paths.get(name)
   a.path.push({x,y,t:10*j});a.err+=err
  }
 })
 const team=[...paths.values()].sort((a,b)=>b.path.length-a.path.length||a.err-b.err).slice(0,5)
 team.forEach(({name,path},slot)=>{path[0].t=0;draft.team[slot]={name,path,vacant:false}})
 let fill=team.length
 for(const name in studio.agents)if(fill<5&&!team.some(a=>a.name===name))draft.team[fill++].name=name
 boxes.forEach((box,j)=>{
  const base={slot:0,t:j*10,end:j===boxes.length-1?100:j*10+9.99,size:20,angle:0,points:[],color:'#37b6ff'}
  const skills=[...box.skills]
  for(const z of box.zones){
   if(z.type==='pen'&&team.some(a=>a.name==='Viper')){
    const end=z.points[0]
    const badge=skills.find(b=>b.name==='Viper'&&b.skill===1&&Math.min(Math.hypot(b.x-z.x,b.y-z.y),Math.hypot(b.x-end.x,b.y-end.y))<50)
    if(badge){
     const [a,b]=Math.hypot(badge.x-z.x,badge.y-z.y)<50?[z,end]:[end,z]
     Object.assign(badge,{x:a.x,y:a.y,size:Math.min(800,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)})
     continue
    }
   }
   if(z.type==='circle'&&skills.some(a=>team.some(b=>b.name===a.name)&&Math.hypot(a.x-z.x,a.y-z.y)<18))continue
   draft.marks.push({...base,...z})
  }
  for(const b of skills){
   const slot=team.findIndex(a=>a.name===b.name)
   if(slot<0)continue
   const {shape,size,duration}=studio.preset(b.name,b.skill,map)
   if(['wire','curve','w','pair'].includes(shape)&&!b.size)continue
   draft.marks.push({...base,type:'skill',slot,skill:b.skill,x:b.x,y:b.y,angle:b.angle||0,size:b.size||size,end:Math.min(base.end,base.t+duration),color:studio.colors[slot]})
  }
 })
 draft.brief=(doc.texts?.[i]||'').trim()
 return draft
}
export async function batch({studio,doc,cache,map,api,el,action,close}){
 const panel=el(document.body,'dialog');panel.id='batch63'
 const head=el(panel,'nav')
 el(head,'h3','Jogadas do PDF')
 const cancel=action(head,'Voltar',()=>panel.close())
 const label=el(panel,'p'),rows=el(panel,'div'),footer=el(panel,'nav')
 const entries=Object.keys(cache).filter(i=>cache[i].length).map(k=>({i:+k,draft:convert(studio,doc,map,+k,cache[k])}))
 let w,stopped=false,saving=false
 panel.oncancel=e=>{if(saving)e.preventDefault()}
 panel.onclose=()=>{stopped=true;w?.terminate();panel.remove()}
 panel.showModal()
 const save=action(footer,studio.connected?'Salvar todas como privadas':'Adicionar à biblioteca local',async()=>{
  const selected=entries.filter(e=>e.pick.checked&&!e.done)
  if(!selected.length)return
  saving=cancel.disabled=true
  let failures=0
  try{
   for(const entry of selected){
    const {draft,box,pick}=entry
    label.textContent='Guardando '+draft.title+'…'
    try{
     if(studio.connected)await api({op:'save',mode:'private',doc:draft})
     else studio.local.push(draft)
     entry.done=true;pick.disabled=true;box.textContent='✓ '+draft.title
    }catch(e){failures++;entry.hint.textContent=e.message}
   }
  }finally{saving=cancel.disabled=false}
  const count=entries.filter(e=>e.done).length
  label.textContent=count+' tático(s) na Biblioteca.'+(failures?' Falhas: '+failures+'. Confira abaixo.':'')
  if(!failures&&entries.every(e=>e.done||!e.pick.checked)){
   save.hidden=true
   action(footer,'Ver biblioteca',()=>{panel.close();close();studio.library()}).className='primary'
  }
 })
 save.className='primary';save.disabled=true
 const status=el(panel,'small',studio.connected?'Só você terá acesso até compartilhar.':'Biblioteca temporária. Entre pelo menu Comps para salvar na conta.')
 for(const entry of entries){
  const {draft,i}=entry
  const box=entry.box=el(rows,'section'),row=el(box,'label')
  entry.pick=el(row,'input');entry.pick.type='checkbox';entry.pick.checked=true
  el(row,'strong',draft.title)
  el(box,'small',draft.side+' · '+cache[i].length+' etapa(s) · '+draft.team.filter(a=>!a.vacant).map(a=>a.name).join(', '))
  const details=el(box,'details'),skills=draft.marks.filter(m=>m.type==='skill')
  el(details,'summary',skills.length+' habilidades sugeridas · Revisar instruções')
  for(const m of skills){
   const line=el(details,'label'),check=el(line,'input')
   check.type='checkbox';check.checked=true
   const name=draft.team[m.slot].name
   line.append(m.t+' s · '+name+' · '+studio.agents[name][2][m.skill][0])
   check.onchange=()=>{if(check.checked)draft.marks.push(m);else draft.marks=draft.marks.filter(a=>a!==m)}
  }
  const input=entry.input=el(details,'textarea');input.value=draft.brief;input.maxLength=6000;input.placeholder='Instruções da jogada'
  input.oninput=()=>draft.brief=input.value
  entry.hint=el(box,'small','')
 }
 let missed=0
 try{
  label.textContent='Preparando leitura dos textos…'
  w=await engine()
  for(const [j,entry] of entries.entries()){
   if(stopped)break
   label.textContent='Lendo instruções · '+(j+1)+' de '+entries.length
   const {input,draft,i}=entry
   try{
    const txt=await read(w,doc.pages[i])
    draft.brief=input.value=[input.value,txt].filter(Boolean).join('\n\n').slice(0,6000)
    if(!txt)entry.hint.textContent='Sem texto reconhecido na imagem.'
   }catch{missed++;entry.hint.textContent='Não foi possível ler o texto da imagem.'}
  }
 }catch{missed=entries.length}finally{w?.terminate();w=null}
 if(stopped)return
 const skipped=doc.pages.map((_,i)=>i+1).filter(n=>!cache[n-1]?.length)
 label.textContent=entries.length+' jogadas. Revise nomes, habilidades e textos antes de apresentar.'+(skipped.length?' Sem diagrama reconhecido nas páginas '+skipped.join(', ')+'.':'')+(missed?' OCR indisponível em '+missed+' página(s).':'')
 save.disabled=false
}
