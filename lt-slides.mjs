// PDF.js loads only after a user chooses a file. Only raster pages can be shared.
function el(parent,tag,text){
 const item=document.createElement(tag)
 if(text!=null)item.textContent=text
 parent.append(item);return item
}
function action(parent,label,run){
 const b=el(parent,'button',label)
 b.onclick=async()=>{const nav=b.textContent==='←'||b.textContent==='→';if(!nav)b.disabled=true;try{await run()}catch(err){alert(err.message)}finally{if(!nav)b.disabled=false}}
 return b
}
const root=el(document.body,'dialog');root.id='deck60'
el(document.head,'style',`
#deck60{padding:18px;width:min(520px,96vw);max-height:93dvh;color:#232232}
#deck60[open]{display:flex;flex-direction:column;gap:12px}
#deck60.show60{width:99vw;max-width:99vw;height:98dvh;max-height:98dvh;padding:10px;gap:7px}
#deck60 nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#deck60 button,#deck60 select{flex:none}#deck60 button{font-size:13px;padding:8px 11px;white-space:nowrap}
#deck60 h3{flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
#deck60 .sheet60{flex:1;min-height:0;overflow:auto;background:#21212d;border-radius:12px;display:flex;overscroll-behavior:contain}
#deck60 .paper60{margin:auto;flex:none;position:relative;background:white}
#deck60 img,#deck60 canvas{display:block;position:absolute;inset:0;width:100%;height:100%}
#deck60 canvas{pointer-events:none}
#deck60 .draw60 canvas{pointer-events:auto;touch-action:none;cursor:crosshair}
#deck60 .picker60{display:grid;gap:6px;overflow:auto;min-height:50px}
#deck60 .picker60 button{white-space:normal;text-align:left;overflow-wrap:anywhere}
#deck60 input[type=file]{width:100%;padding:17px;background:#f3f0ff;border:1px dashed #9e8ee8}
#deck60 button[aria-pressed=true]{background:#6343c0;color:white}
#deck60 small{font-size:12px;line-height:1.4}
#deck60 select{max-width:112px;font-size:12px;padding:7px}
@media(max-width:600px),(max-height:510px){#deck60.show60{padding:5px;gap:4px}#deck60 nav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}#deck60 button{padding:7px;font-size:12px}#deck60.show60>nav:first-child{flex-wrap:wrap}#deck60.show60 nav nav{order:3;max-width:100%;flex-wrap:wrap}#deck60.show60>nav:last-of-type{flex-wrap:wrap;gap:4px;justify-content:center}#deck60 h3{min-width:75px;font-size:12px}#deck60 small{font-size:11px}}
`)
let studio,recent,api,cleanup=()=>{},epoch=0
function reset(){
 cleanup();cleanup=()=>{};root.replaceChildren();root.className='';return ++epoch
}
root.onclose=reset
function close(){root.close()}
export function openSlides(connect,editor){
 if(root.open)return
 studio=editor;api=connect;root.showModal();home()
}
function home(){
 const token=reset(),head=el(root,'nav')
 el(head,'h3','Importar estratégia');action(head,'Fechar',close)
 el(root,'small','Escolha um PDF de até 25 MB e 40 páginas. A leitura é local. Inclua o nome do mapa no arquivo. Vamos procurar posições e etapas para editar na prancheta.')
 if(recent)action(root,'Continuar · '+recent.title,()=>present(recent))
 const file=el(root,'input');file.type='file';file.accept='application/pdf,.pdf';file.ariaLabel='Importar PDF'
 const progress=el(root,'small');progress.role='status'
 el(root,'h3','Apresentações salvas')
 const list=el(root,'div');list.className='picker60'
 api({op:'slides.list'}).then(rows=>{
  if(token!==epoch)return
  if(!rows.length)el(list,'small','Nenhum tático salvo ainda.')
  for(const r of rows)action(list,r.title+' · '+r.count+' pág. · '+(r.shared?'Equipe':'Privado')+(r.mine?' · Meu':''),async()=>{
   const data=await api({op:'slides.read',id:r.id})
   if(token===epoch&&root.open&&!file.disabled)present(data)
  })
 }).catch(e=>el(list,'small',e.message))
 file.onchange=async()=>{
  const src=file.files[0];if(!src)return
  file.disabled=true;let task
  try{
   if(src.size>25*1024*1024)throw Error('O PDF ultrapassa 25 MB.')
   progress.textContent='Abrindo o documento…'
   const lib=await import('./lt-pdf.mjs')
   lib.GlobalWorkerOptions.workerSrc=new URL('./lt-worker.mjs',import.meta.url).href
   task=lib.getDocument({data:new Uint8Array(await src.arrayBuffer()),isEvalSupported:false,enableXfa:false,maxImageSize:24000000})
   const doc=await task.promise
   if(doc.numPages>40)throw Error('Divida o PDF em partes de até 40 páginas.')
   const pages=[],texts=[],cv=document.createElement('canvas')
   for(let i=1;i<=doc.numPages;i++){
    if(token!==epoch||!root.open)return
    progress.textContent='Preparando página '+i+' de '+doc.numPages+'…'
    const pg=await doc.getPage(i),size=pg.getViewport({scale:1})
    const viewport=pg.getViewport({scale:2200/Math.max(size.width,size.height)})
    cv.width=Math.ceil(viewport.width);cv.height=Math.ceil(viewport.height)
    await pg.render({canvasContext:cv.getContext('2d'),viewport,background:'white'}).promise
    texts.push((await pg.getTextContent()).items.map(a=>a.str).join(' ').replace(/\s+/g,' ').trim().slice(0,2500))
    pages.push(cv.toDataURL('image/webp',.9));pg.cleanup()
   }
   cv.width=cv.height=1
   if(token===epoch&&root.open)present({pages,texts,title:src.name.replace(/\.pdf$/i,'').trim().slice(0,100)||'Tático',mine:true,shared:false})
  }catch(e){progress.textContent=e.name==='PasswordException'?'Escolha uma cópia sem senha.':e.name==='Error'?e.message:'Não foi possível ler este PDF. Verifique o arquivo.'}
  finally{file.disabled=false;file.value='';await task?.destroy()}
 }
}
async function compress(pages){
 if(JSON.stringify(pages).length<3740000&&pages.every(p=>p.startsWith('data:image/webp;')))return pages
 for(const width of [1750,1350,1050]){
  const packed=[],cv=document.createElement('canvas')
  for(const src of pages){
   const im=new Image();im.src=src;await im.decode()
   const k=width/Math.max(im.naturalWidth,im.naturalHeight)
   cv.width=Math.round(im.naturalWidth*k);cv.height=Math.round(im.naturalHeight*k)
   cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height)
   const page=cv.toDataURL('image/webp',.83)
   if(!page.startsWith('data:image/webp;'))throw Error('Para salvar, use um navegador com exportação WebP.')
   packed.push(page)
  }
  if(JSON.stringify(packed).length<3740000)return packed
 }
 throw Error('As páginas ainda são grandes demais para salvar. Divida o PDF em partes menores.')
}
function present(doc){
 const token=reset()
 if(!doc.id)recent=doc
 root.className='show60'
 let page=doc.slide||0,zoom=1,drawing=false,following=!doc.mine,waiting=false,pointer=null,queue=Promise.resolve()
 const strokes=doc.pages.map(()=>[])
 const top=el(root,'nav');action(top,'‹ PDFs',home);el(top,'h3',doc.title)
 const actions=el(top,'nav');action(top,'Fechar',close)
 const pane=el(root,'div');pane.className='sheet60'
 const paper=el(pane,'div');paper.className='paper60'
 const image=el(paper,'img');image.draggable=false
 const canvas=el(paper,'canvas'),ctx=canvas.getContext('2d')
 const row=el(root,'nav'),status=el(root,'small')
 function fit(){
  if(!image.naturalWidth)return
  const k=zoom*Math.min(pane.clientWidth/image.naturalWidth,pane.clientHeight/image.naturalHeight)
  paper.style.width=image.naturalWidth*k+'px';paper.style.height=image.naturalHeight*k+'px'
 }
 const obs=new ResizeObserver(fit);obs.observe(pane)
 function paint(){
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#ff3b67';ctx.lineWidth=Math.max(canvas.width,canvas.height)/240
  for(const path of strokes[page]){
   ctx.beginPath()
   for(const [x,y] of path)ctx.lineTo(x,y)
   ctx.stroke()
  }
 }
 function point(e){
  const b=canvas.getBoundingClientRect()
  return [(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height]
 }
 canvas.onpointerdown=e=>{
  if(pointer!=null||!drawing)return
  canvas.setPointerCapture(e.pointerId);pointer=e.pointerId;strokes[page].push([point(e)])
 }
 canvas.onpointermove=e=>{if(pointer===e.pointerId){strokes[page].at(-1).push(point(e));paint()}}
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{pointer=null}
 image.onload=()=>{canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;fit();paint();pane.scrollTo(0,0)}
 const prev=action(row,'←',()=>go(page-1)),pick=el(row,'select');pick.ariaLabel='Página'
 doc.pages.forEach((_,i)=>pick.add(new Option((i+1)+' / '+doc.pages.length,i)))
 pick.onchange=()=>go(+pick.value)
 const next=action(row,'→',()=>go(page+1))
 action(row,'−',()=>{zoom=Math.max(1,zoom-.5);fit()})
 action(row,'Ajustar',()=>{zoom=1;fit()})
 action(row,'+',()=>{zoom=Math.min(6,zoom+.5);fit()})
 const pen=action(row,'Caneta',()=>{drawing=!drawing;paper.classList.toggle('draw60',drawing);pen.ariaPressed=drawing})
 action(row,'Desfazer',()=>{strokes[page].pop();paint()})
 function info(){
  status.textContent=(doc.shared?(doc.mine?'A equipe pode seguir a página em PDFs. ':following?'Seguindo a página da equipe. ':'Navegação livre. '):doc.id?'Privado. ':'Prévia local. ')+'Traços da caneta são temporários e visíveis só aqui.'
 }
 function send(){
  const current=page
  queue=queue.then(()=>api({op:'slides.turn',id:doc.id,page:current})).catch(()=>{status.textContent='Não foi possível sincronizar esta página.'})
 }
 function go(n,remote=false){
  if(n<0||n>=doc.pages.length)return
  if(!remote&&following){following=false;buttons()}
  pointer=null;page=n;doc.slide=n;const review=root.querySelector('#extract62');if(review)review.disabled=true;zoom=1;image.src=doc.pages[n];image.alt=doc.title+' · página '+(n+1)
  prev.disabled=!n;next.disabled=n===doc.pages.length-1;pick.value=n
  if(!remote&&doc.mine&&doc.shared)send()
 }
 function buttons(){
  actions.replaceChildren();info()
  if(!doc.id)action(actions,'Salvar privado',async()=>{
   status.textContent='Preparando as páginas para salvar…'
   const pages=await compress(doc.pages)
   if(token!==epoch)return
   Object.assign(doc,await api({op:'slides.save',title:doc.title,pages}))
   buttons()
  }).className='primary'
  else if(doc.mine){
   action(actions,doc.shared?'Tornar privado':'Compartilhar com equipe',async()=>{
    if(!doc.shared&&!confirm('Liberar todas as páginas para os perfis aprovados da equipe?'))return
    Object.assign(doc,await api({op:'slides.share',id:doc.id,shared:!doc.shared}))
    if(doc.shared)send()
    buttons()
   }).className='primary'
   action(actions,'Excluir',async()=>{
    if(confirm('Excluir a apresentação salva para todos?')){await api({op:'slides.remove',id:doc.id});if(recent===doc)recent=null;if(epoch===token)home()}
   })
  }else action(actions,following?'Navegar livre':'Seguir apresentação',()=>{following=!following;buttons();poll()})
 }
 async function poll(){
  if(doc.mine||waiting||document.hidden)return
  waiting=true
  try{
   const result=await api({op:'slides.follow',id:doc.id})
   if(epoch===token&&following&&page!==result.slide)go(result.slide,true)
  }catch(e){if(epoch===token&&e.message==='Apresentação indisponível.')home();else status.textContent=e.message}
  finally{waiting=false}
 }
 const timer=setInterval(poll,4000)
 root.onkeydown=e=>{
  if(e.target.tagName==='SELECT')return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(page+(e.key==='ArrowRight'?1:-1))}
 }
 const stop=extraction(doc,()=>page,go,token)
 cleanup=()=>{stop();clearInterval(timer);obs.disconnect();root.onkeydown=null}
 buttons();go(page,true)
}

function extraction(doc,current,go,token){
 const {agents,maps}=studio
 const bar=el(root,'nav'),map=el(bar,'select')
 map.ariaLabel='Mapa do PDF'
 for(const key of Object.keys(maps))map.add(new Option(key,key))
 const hint=doc.title+' '+(doc.texts?.[0]||'')
 map.value=Object.keys(maps).find(k=>new RegExp('\\b'+k+'\\b','i').test(hint))||studio.map
 const found=el(bar,'select');found.ariaLabel='Jogadas encontradas'
 found.onchange=()=>{if(found.value!=='')go(+found.value)}
 const review=action(bar,'Revisar tática',()=>{if(cache[current()]?.length)check(doc,current(),map.value,cache[current()])})
 review.className='primary';review.id='extract62'
 const all=action(bar,'Importar todas',async()=>{
  const lib=await import('./lt-batch.mjs')
  if(epoch===token)await lib.batch({studio,doc,cache,map:map.value,api,el,action,close})
 })
 all.id='all63';all.className='primary';review.className=''
 const info=el(bar,'small')
 let worker,cache={},last=-1,queue=[],running=-1,failed=false
 function refresh(){
  const i=current(),boxes=cache[i]
  all.disabled=running>=0||found.length<2||failed
  all.textContent=running>=0?'Lendo '+Object.keys(cache).length+'/'+doc.pages.length:'Importar todas ('+(found.length-1)+')'
  review.disabled=!boxes?.length
  found.value=boxes?.length?String(i):''
  info.textContent=failed?'Não foi possível analisar o PDF.':boxes?.length?boxes.length+' etapa(s) · confira os ícones':boxes?'Sem diagrama reconhecido nesta página. Confira o mapa.':'Lendo página '+(i+1)+'…'
  if(running>=0)found.options[0].text='Analisando '+(running+1)+'…'
  else found.options[0].text='Jogadas ('+(found.length-1)+')'
 }
 function next(){
  running=queue.shift()??-1
  if(running>=0)worker.postMessage({src:doc.pages[running],map:map.value,agents})
  refresh()
 }
 function start(){
  worker?.terminate();failed=false;cache={}
  found.replaceChildren(new Option('Procurando…',''))
  queue=doc.pages.map((_,i)=>i).filter(i=>i!==current());queue.unshift(current())
  worker=new Worker(new URL('./lt-read.mjs',import.meta.url),{type:'module'})
  const active=worker
  worker.onerror=()=>{failed=true;running=-1;refresh()}
  worker.onmessage=({data})=>{
   if(epoch!==token||worker!==active)return
   if(!data){failed=true;running=-1;refresh();return}
   cache[running]=data.filter(b=>b.people.length||b.zones.length)
   if(cache[running].length)found.add(new Option('Pág. '+(running+1)+' · '+cache[running].length+' etapa(s)',running))
   if(!doc.id&&current()===0&&found.length===2&&!cache[0]?.length&&cache[running].length)go(running)
   next()
  }
  next()
 }
 map.onchange=start
 start()
 const tick=setInterval(()=>{
  if(last===current())return
  last=current()
  if(queue.includes(last)){queue=queue.filter(i=>i!==last);queue.unshift(last)}
  refresh()
 },120)
 return ()=>{clearInterval(tick);worker?.terminate()}
}
function check(doc,i,map,boxes){
 const original=new Image();original.src=doc.pages[i]
 const panel=el(document.body,'dialog')
 panel.id='review62'
 const top=el(panel,'nav')
 el(top,'h3',map+' · Página '+(i+1))
 action(top,'Voltar',()=>panel.close())
 panel.onclose=()=>panel.remove()
 const side=el(top,'select')
 side.ariaLabel='Lado'
 side.add(new Option('Ataque'));side.add(new Option('Defesa'))
 const heading=doc.texts?.slice(0,i+1).reverse().find(x=>/^(TR|CT|Defesa|Ataque)$/i.test(x))
 side.value=(heading?/^(CT|Defesa)$/i.test(heading):boxes[0].flip)?'Defesa':'Ataque'
 el(panel,'p','Compare os retratos com o PDF. Corrija nomes ou ignore falsos positivos. Cada etapa começa 10 s depois da anterior.')
 const picks=[]
 boxes.forEach(({people,zones},j)=>{
  el(panel,'h4','Etapa '+(j+1)+'  /  '+(j*10)+' s  ·  '+zones.length+' marcações')
  const group=el(panel,'div')
  for(const p of people){
   const row=el(group,'label'),cv=el(row,'canvas')
   cv.width=cv.height=44
   cv.getContext('2d').drawImage(original.complete&&original.naturalWidth?original:root.querySelector('img'),p.xp-p.r,p.yp-p.r,p.r*2,p.r*2,0,0,44,44)
   const pick=el(row,'select');pick.ariaLabel='Etapa '+(j+1)+' · '+p.name
   pick.add(new Option('Ignorar',''))
   for(const key of Object.keys(studio.agents).sort())pick.add(new Option(key,key))
   pick.value=p.name;picks.push({pick,p,j})
  }
 })
 const marks=el(panel,'label'),ink=el(marks,'input');ink.type='checkbox';ink.checked=true
 marks.append(' Incluir áreas e linhas detectadas')
 const text=el(panel,'textarea');text.value=(doc.texts?.[i]||'').slice(0,450);text.maxLength=450
 text.placeholder='Instruções para post-its';text.ariaLabel=text.placeholder
 el(panel,'small','Posições aproximadas. Os trajetos ligam as posições reconhecidas. Textos dentro de imagens e habilidades específicas ficam no PDF.')
 action(panel,'Abrir na prancheta',()=>{
  const draft=studio.fresh(map,side.value),paths=new Map()
  draft.title=(doc.title.slice(0,54)+' · pág. '+(i+1)).trim()
  for(const {pick,p,j} of picks){
   if(!pick.value)continue
   if(!paths.has(pick.value))paths.set(pick.value,[])
   const path=paths.get(pick.value)
   if(path.some(k=>k.t===j*10))throw Error('Agente repetido na etapa '+(j+1))
   path.push({x:p.x,y:p.y,t:j*10})
  }
  if(paths.size>5)throw Error('Confira os nomes nas etapas. Use até cinco agentes diferentes.')
  let slot=0
  for(const [name,path] of paths){
   path[0].t=0;draft.team[slot++]={name,path,vacant:false}
  }
  for(const name of Object.keys(studio.agents))if(slot<5&&!paths.has(name))draft.team[slot++].name=name
  const base={slot:0,angle:0,t:0,end:100,size:20,points:[],color:'#8454ef'}
  if(ink.checked)boxes.forEach((box,j)=>box.zones.forEach(zone=>draft.marks.push({...base,...zone,t:10*j,end:j===boxes.length-1?100:10*j+9.99})))
  const notes=text.value.trim().match(/[\s\S]{1,90}/g)||[]
  notes.forEach((label,k)=>draft.marks.push({...base,label,type:'text',paper:0,x:180,y:95+180*k}))
  if(!paths.size&&!draft.marks.length)throw Error('Selecione agentes ou marcações para importar.')
  if(studio.apply(draft)){panel.close();close()}
 }).className='primary'
 panel.showModal()
}
el(document.head,'style',`
#review62{width:min(590px,96vw);max-height:92dvh;padding:18px;color:#17232e;overflow:auto}
#review62 nav,#review62 label{display:flex;align-items:center;gap:6px}
#review62 h3{flex:1}
#review62 h4{margin:16px 0 6px}
#review62 p,#review62 small{display:block;color:#596272;font-size:13px;line-height:1.45;margin:12px 0}
#review62>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(151px,1fr));gap:6px}
#review62 select{flex:1;padding:7px 3px;font-size:14px}
#review62 canvas{border-radius:6px;width:36px}
#review62>label{margin:16px 0}
#review62 input{width:auto}
#review62 textarea{width:100%;padding:8px;border:1px solid #ced3dc;border-radius:6px;font:inherit}
#review62>button{width:100%}
#deck60.show60>nav:last-child{order:-1;flex-wrap:wrap;flex:none}
#deck60.show60>nav:first-child{order:-2}
#deck60.show60>nav:last-child small{flex:1;min-width:120px}
@media(max-height:480px){#deck60.show60>small,#deck60.show60>nav:last-child small{display:none}}
`)
