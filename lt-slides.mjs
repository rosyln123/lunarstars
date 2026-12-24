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
let api,cleanup=()=>{},epoch=0
function reset(){
 cleanup();cleanup=()=>{};root.replaceChildren();root.className='';return ++epoch
}
root.onclose=reset
function close(){root.close()}
export function openSlides(connect){
 if(root.open)return
 api=connect;root.showModal();home()
}
function home(){
 const token=reset(),head=el(root,'nav')
 el(head,'h3','Táticos em PDF');action(head,'Fechar',close)
 el(root,'small','Escolha um PDF de até 25 MB e 40 páginas. A leitura é local. Cada página vira uma lâmina com os textos e as imagens originais juntos.')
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
   const pages=[],cv=document.createElement('canvas')
   for(let i=1;i<=doc.numPages;i++){
    if(token!==epoch||!root.open)return
    progress.textContent='Preparando página '+i+' de '+doc.numPages+'…'
    const pg=await doc.getPage(i),size=pg.getViewport({scale:1})
    const viewport=pg.getViewport({scale:2200/Math.max(size.width,size.height)})
    cv.width=Math.ceil(viewport.width);cv.height=Math.ceil(viewport.height)
    await pg.render({canvasContext:cv.getContext('2d'),viewport,background:'white'}).promise
    pages.push(cv.toDataURL('image/webp',.9));pg.cleanup()
   }
   cv.width=cv.height=1
   if(token===epoch&&root.open)present({pages,title:src.name.replace(/\.pdf$/i,'').trim().slice(0,100)||'Tático',mine:true,shared:false})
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
  pointer=null;page=n;zoom=1;image.src=doc.pages[n];image.alt=doc.title+' · página '+(n+1)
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
    if(confirm('Excluir a apresentação salva para todos?')){await api({op:'slides.remove',id:doc.id});if(epoch===token)home()}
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
 cleanup=()=>{clearInterval(timer);obs.disconnect();root.onkeydown=null}
 buttons();go(page,true)
}
