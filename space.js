window.spaceLS=(()=>{
 const $=id=>document.getElementById(id),panel=$('spacePane'),card=panel.parentElement,cover=$('otherCover'),name=$('view-player-name')
 let active
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const node=(par,tag,txt,cls)=>{
   const e=document.createElement(tag)
   if(txt!=null)e.textContent=txt
   if(cls)e.className=cls
   par.append(e)
   return e
 }
 const row=p=>node(p,'div','','rowLS'), box=p=>node(p,'article'), grid=p=>node(p,'div','','duals')
 function btn(par,txt,fn,cls){
   const e=node(par,'button',txt,cls)
   e.type='button'
   e.onclick=async()=>{if(e.disabled)return;e.disabled=true;try{await fn()}catch(err){showToast(err.message)}finally{e.disabled=false}}
   return e
 }
 function image(par,src,alt='',lazy=false){
   if(!src)return
   const im=node(par,'img');if(lazy)im.loading="lazy";im.alt=alt;im.decoding="async";im.src=src;im.draggable=false;return im
 }
 function link(par,url,title){
   try{const u=new URL(url);if(u.protocol!=='https:')return
     const a=node(par,'a',title+' ↗');a.href=u.href;a.rel='noopener noreferrer';a.target='_blank'
   }catch{}
 }
 const names=id=>window.state.roster.find(p=>String(p.id)===String(id))?.name||'Integrante'
 const lines=s=>(s||'').split('\n').map(t=>t.trim()).filter(Boolean)
 const fonts={'Original':'inherit','Editorial':'Georgia,serif','Mono':'ui-monospace,monospace','Redonda':'ui-rounded,"Trebuchet MS",sans-serif','Clássica':'Palatino,serif'}
 const styles='a b c d ink font cursor fx divider angle glass blur light tilt glow multi intensity custom nameStyle'.split(' ')
 const theme=s=>Object.fromEntries(styles.filter(k=>s[k]).map(k=>[k,s[k]]))
 const widgets=['Sobre','Humor','Frase','Personagem','Música','Duo','Favoritos','Memórias','Assinatura']
 const num=(x,f,m=100)=>x==null?f:Math.max(0,Math.min(m,Number(x)||0))
 let scrollTimer
 function stopScrolling(){
   clearTimeout(scrollTimer)
   card.removeAttribute('data-moving')
 }
 function scrolling(){
   if(!card.matches('.wallLS,.editingSpace'))return
   if(!card.hasAttribute('data-moving'))card.setAttribute('data-moving','')
   clearTimeout(scrollTimer)
   scrollTimer=setTimeout(stopScrolling,180)
 }
 card.addEventListener('scroll',scrolling,{passive:true})
 $('identityLS').addEventListener('scroll',scrolling,{passive:true})
 function close(){
   stopScrolling()
   card.classList.remove('wallLS')
   $('filmJumpLS')?.remove()
   active?.stopSearch?.();active?.observer.disconnect();active?.resize?.disconnect();cancelAnimationFrame(active?.frame);active=null
   panel.replaceChildren();card.classList.remove('editingSpace')
   card.querySelectorAll('.spaceFX,.stickLS,.studioBgLS').forEach(e=>e.remove())
   for(const k of ['background','cursor','--pane','--frost'])card.style.removeProperty(k)
   name.removeAttribute('style');cover.onpointermove=null;cover.style.removeProperty('--move')
   $('otherSong').hidden=false
 }
 async function open(p,editing){
   close()
   const s=active={p,own:String(p.id)===String(activeUserId),id:String(p.id),tab:editing==='movies'?'Favoritos':editing?'Studio':'Espaço',observer:new MutationObserver(()=>queuePaint(s,'cover'))}
   s.call=(op,data={})=>{if(active!==s)throw Error('Reabra o perfil.');return contaAPI('space',{op,id:s.id,...data},contaAtual.access_token)}
   card.scrollTop=$('identityLS').scrollTop=0
   node(panel,'small','☾  Abrindo espaço…')
   try{
     const result=await s.call('read')
     if(active!==s)return
     if(result.inactive){panel.replaceChildren();return}
     Object.assign(s,result)
     s.random=Math.random();s.d={...s.data,closet:s.data.closet?.slice()}
     s.observer.observe(cover,{childList:true})
     if(window.ResizeObserver){
       s.resize=new ResizeObserver(entries=>{
         if(entries.some(e=>e.target===cover))queuePaint(s,'stickers')
         if(s.backdrop)fitBackdrop(s)
       })
       s.resize.observe(card)
       s.resize.observe(panel)
       s.resize.observe($('identityLS'))
       s.resize.observe(cover)
     }
     render(s)
     if(editing==='movies')panel.scrollIntoView({block:'start'})
   }catch(e){if(s===active){panel.textContent='Espaço indisponível. ';btn(panel,'Tentar de novo',()=>open(p,editing));console.warn(e.message)}}
 }
 // Batch slider events. Text fields have no live counterpart in the identity column.
 function queuePaint(s,key){
   if(active!==s)return
   if(!styles.includes(key)&&!['cover','usingBanner','back','stickers'].includes(key)&&! /^(seal|size|rotate|x|y)[23]?$/.test(key))return
   s.dirty??=new Set()
   s.dirty.add(key)
   if(!s.frame)s.frame=requestAnimationFrame(()=>{s.frame=0;paint(s,s.dirty)})
 }
 function fitBackdrop(s){
   const h=card.clientHeight+'px'
   if(s.backdrop.style.height!==h)s.backdrop.style.height=h
 }
 function paint(s,dirty){
   s.dirty=null
   if(active!==s)return
   const d=s.d,edit=s.tab==='Studio'
   if(s.frame){cancelAnimationFrame(s.frame);s.frame=0}
   if(dirty&&[...dirty].every(k=>k==='glass'||k==='blur')){
     const tone=card.classList.contains('brightLS')?'white':'black'
     if(dirty.has('glass'))card.style.setProperty('--pane','color-mix(in srgb,'+tone+' '+num(d.glass,18)+'%,transparent)')
     if(dirty.has('blur'))card.style.setProperty('--frost',num(d.blur,8,24)+'px')
     return
   }
   if(dirty&&[...dirty].every(k=>/^(seal|size|rotate|x|y)[23]?$/.test(k)))return paintStickers(s,dirty)
   if(dirty&&dirty.size===1&&dirty.has('light')){
     if(s.backdrop)s.backdrop.style.opacity=(.15+num(d.intensity,65)*.0036)*num(d.light,75)/100
     return
   }
   const color=d.a||s.p.tintMain||'#573589',end=d.b||s.p.tintAccent||'#201832'
   // Keep large encoded images out of inline styles and the CSS parser.
   const bg=d.usingBanner==='Sim'?cover.querySelector('img'):d.back
   if(bg!==s.bg){
     s.bg=bg
     s.bgLayer?.remove();s.backdrop=null
     const src=typeof bg==='string'?bg:bg?.getAttribute('src')
     if(src&&/^data:image\/(gif|jpeg|webp|png);base64,/i.test(src)){
       s.bgLayer=node(card,'div','','studioBgLS')
       s.backdrop=image(s.bgLayer,src)
       s.backdrop.className='spaceBackdrop'
       fitBackdrop(s)
     }
   }
   const bright=card.classList.contains('brightLS'),ink=bright?'white':'black'
   const tint=num(d.intensity,65),base='color-mix(in srgb,'+ink+' '+(85-tint*.36)+'%,transparent)'
   const colors=[color,end,...(d.multi==='4'?[d.c||'#9653b1',d.d||'#413272']:[])]
   if(d.custom==='Sim'||bg){
     const g='linear-gradient('+num(d.angle,150,360)+'deg,'+colors.join(',')+')'
     if(s.backdrop){
       s.backdrop.style.opacity=(.15+tint*.0036)*num(d.light,75)/100
       card.style.setProperty('background','linear-gradient('+base+','+base+'),'+g,'important')
     }else card.style.setProperty('background','linear-gradient('+base+','+base+'),'+g,'important')
   }else card.style.removeProperty('background')
   card.style.cursor=({'Mira':'crosshair','Estrela':'url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22%3E%3Ctext y=%2220%22 fill=%22%23bc91ff%22 font-size=%2224%22%3E%E2%9C%A6%3C/text%3E%3C/svg%3E") 12 12, auto'})[d.cursor]||'auto'
   card.style.setProperty('--pane','color-mix(in srgb,'+ink+' '+num(d.glass,18)+'%,transparent)')
   card.style.setProperty('--frost',num(d.blur,8,24)+'px')
   const nameKey=[d.font,d.glow,d.ink,color,d.nameStyle,bright].join('|')
   if(nameKey!==s.nameKey){
   s.nameKey=nameKey
   name.removeAttribute('style')
   if(Object.hasOwn(fonts,d.font))name.style.fontFamily=fonts[d.font]
   if(d.glow==='Sim')name.style.textShadow='0 0 14px '+(d.ink||color)
   if(d.nameStyle==='Sólido')name.style.setProperty('color',d.ink||'#b891ff','important')
   if(['Degradê','Animado'].includes(d.nameStyle)){
     name.style.background='linear-gradient(95deg,'+(d.ink||'#bc98ff')+','+(bright?'#1a1422':'#fff')+','+(d.ink||'#bc98ff')+') 0 0/200% 100%'
     name.style.backgroundClip='text';name.style.webkitTextFillColor='transparent'
     if(d.nameStyle==='Animado')name.style.animation='shineLS 5s linear infinite'
   }
   }
   if(s.fx!==d.fx){
     s.fx=d.fx
     card.querySelector('.spaceFX')?.remove()
   if(d.fx&&d.fx!=='Nenhum'){
     const layer=node(card,'div','','spaceFX');layer.ariaHidden='true'
     for(let i=0;i<14;i++){const el=node(layer,'i',d.fx);el.style.left=(i*37%96)+'%';el.style.top=(i*17%90)+'%';el.style.animationDelay=(-i*.78)+'s'}
   }
   }
   cover.onpointermove=d.tilt==='Sim'&&!reduced.matches?e=>cover.style.setProperty('--move',((e.clientY-cover.getBoundingClientRect().top)/cover.offsetHeight-.5)*10+'px'):null
   cover.onpointerleave=()=>cover.style.removeProperty('--move')
   if(dirty&&![...dirty].some(k=>/^(stickers|seal|x|y|size|rotate)[23]?$/.test(k)))return
   paintStickers(s)
 }
 function paintStickers(s,dirty){
   const d=s.d,edit=s.tab==='Studio'
   let top,height
   s.stickers??=new Map()
   for(const n of ['','2','3']){
     if(dirty&&!['seal','size','rotate','x','y'].some(k=>dirty.has(k+n)))continue
     const src=d['seal'+n],old=s.stickers.get(n)
     if(old?.src!==src){old?.im.remove();s.stickers.delete(n)}
     if(!src)continue
     top??=cover.offsetTop; height??=cover.offsetHeight
     let im=s.stickers.get(n)?.im
     if(!im){im=image($('identityLS'),src,'Adesivo');s.stickers.set(n,{im,src})}
     im.className='stickLS'+(edit?' dragLS':'')
     const pos=()=>{im.style.left=num(d['x'+n],n==='2'?50:n==='3'?20:83)+'%';im.style.top=(top+height*num(d['y'+n],65)/100)+'px'}
     pos();im.style.width=num(d['size'+n],18,40)+'%';im.style.rotate=num(d['rotate'+n],0,360)+'deg'
     if(!edit)im.onpointerdown=im.onpointermove=null
     else{
       im.onpointerdown=e=>{top=cover.offsetTop;height=cover.offsetHeight;im.setPointerCapture(e.pointerId)}
       im.onpointermove=e=>{if(!im.hasPointerCapture(e.pointerId))return
         const r=cover.getBoundingClientRect()
         for(const [k,ratio] of [['x'+n,(e.clientX-r.left)/r.width],['y'+n,(e.clientY-r.top)/r.height]]){
           d[k]=String(Math.round(num(ratio*100,0)));panel.querySelector('[name="'+k+'"]').value=d[k]
         }pos()
       }
     }
   }
 }
 function rich(par,str){
   for(const line of lines(str)){
     const p=node(par,line.startsWith('>')?'blockquote':'div')
     if(line.startsWith('>'))p.style.cssText='padding-left:12px;border-left:2px solid currentColor;font-style:italic'
     for(const t of line.split(/(\*\*[^*]+\*\*|_[^_]+_|https:\/\/[^\s]+)/g)){
       if(t.startsWith('https://'))link(p,t,new URLsafe(t).label)
       else if(t.startsWith('**')&&t.endsWith('**'))node(p,'strong',t.slice(2,-2))
       else if(t.startsWith('_')&&t.endsWith('_'))node(p,'em',t.slice(1,-1))
       else p.append(t)
     }
   }
 }
 function URLsafe(t){try{this.label=new URL(t).hostname}catch{this.label='Link'}}
 function photos(par,d){
   const g=grid(par)
   for(let i=0;i<6;i++)if(d['photo'+i]){
     const f=node(g,'figure');image(f,d['photo'+i]);node(f,'figcaption',d['caption'+i]||'☾')
   }
   for(const t of lines(d.links))link(par,t,'Assistir memória')
 }
 function player(par,s){
   const list=[...new Set(lines(s.d.songs).map(spotifyId).filter(Boolean))].slice(0,5)
   if(!list.length)return
   const b=box(par),r=row(b),disc=node(r,'div','','discLS')
   image(disc,s.p.avatar||'/icon-192.png')
   node(r,'h4','Na minha playlist')
   const tracks=row(b),station=node(b,'div','','songBox')
   function play(id){songBox(station,id);[...tracks.children].forEach((e,i)=>e.ariaPressed=String(list[i]===id))}
   list.forEach((id,i)=>btn(tracks,'♫ 0'+(i+1),()=>play(id)))
   play(list[0])
 }
 function changed(a,b){
   return [...new Set([...Object.keys(a),...Object.keys(b)])].some(k=>k==='closet'?JSON.stringify(a[k])!==JSON.stringify(b[k]):a[k]!==b[k])
 }
 function render(s){
   if(active!==s)return
   s.stopSearch?.();s.stopSearch=null
   const {p,d,own,tab}=s
   panel.replaceChildren()
   stopScrolling()
   card.classList.toggle('wallLS',tab==='Mural'||tab==='Cartas')
   card.classList.toggle('editingSpace',tab==='Studio'&&!s.preview)
   const nav=row(panel)
   for(const key of ['Espaço','Mural','Galeria','Favoritos','Passaporte',...(own?['Cartas','Studio']:[])]){
     btn(nav,key,()=>{
       if(tab==='Studio'&&key!=='Studio'&&changed(d,s.data)){
         if(!confirm('Sair do Studio sem salvar as alterações? Use Prévia para ver o rascunho.'))return
         s.d={...s.data,closet:s.data.closet?.slice()}
       }
       s.tab=key;s.preview=false;render(s)
       if(innerWidth>800)card.scrollTop=0
       else panel.scrollIntoView({block:'start'})
     }).ariaPressed=String(tab===key)
   }
   paint(s)
   $('filmJumpLS')?.remove()
   if(tab==='Studio'){
     if(!s.preview)return editor(s)
     btn(panel,'← Continuar editando',()=>{s.preview=false;render(s)})
   }
   if(tab==='Mural'||tab==='Cartas')return wall(s)
   if(tab==='Passaporte')return passport(s)
   if(tab==='Galeria'){
     node(panel,'h4','Polaroids e memórias')
     photos(panel,d)
     if(!panel.querySelector('img,a'))node(panel,'small','Nenhuma memória publicada.')
     if(d.share==='Sim'&&!own)btn(panel,'Usar este tema no meu perfil',async()=>{
       const copy=theme(d);await open(getCurrentUser(),true)
       if(active?.own&&active.d){Object.assign(active.d,copy);render(active)}
     })
     return
   }
   function favorites(){
     if(d.movies?.length){
       node(panel,'h4','Filmes favoritos')
       const shelf=node(panel,'div','','moviesLS')
       for(const m of d.movies)movieCard(shelf,m)
       if(!d.favorites)return
     }
     const g=grid(panel)
     for(const t of lines(d.favorites))node(box(g),'div','✦  '+t)
     if(!g.children.length)node(panel,'small','Sem favoritos por enquanto.')
   }
   if(tab==='Favoritos'){
     if(own)btn(panel,d.movies?.length?'Editar filmes':'Adicionar filmes',()=>{
       s.tab='Studio';s.preview=false;render(s)
       const input=panel.querySelector('input[type="search"]')
       input.closest('details').open=true
       input.closest('label').scrollIntoView({block:'start'})
     })
     return favorites()
   }
   if(tab==='Espaço'&&d.movies?.length){
     const jump=btn($('identityLS'),'Filmes favoritos · '+d.movies.length,()=>{s.tab='Favoritos';render(s);panel.scrollIntoView({block:'start'})},'team-tool')
     jump.id='filmJumpLS'
     $('otherSong').before(jump)
   }
   const layout=d.layout?lines(d.layout):widgets
   for(const k of new Set(layout)){
     const before=panel.children.length
     if(k==='Sobre'&&(d.alias||d.bio||d.art)){
       const b=box(panel);node(b,'h4',d.alias||'Sobre mim');rich(b,d.bio);image(b,d.art)
     }
     if(k==='Humor'&&d.mood&&(!d.until||Date.now()<Number(d.until)))node(box(panel),'div',d.mood)
     if(k==='Frase'&&lines(d.quotes).length)node(box(panel),'em',lines(d.quotes)[Math.floor(s.random*lines(d.quotes).length)])
     if(k==='Personagem'&&d.hero)image(box(panel),d.hero,'Personagem favorito')
     if(k==='Música')player(panel,s)
     if(k==='Duo'&&s.duo&&!s.preview){
       const b=box(panel)
       btn(b,'♡ Duo · '+names(s.duo),()=>openPlayerViewModal(s.duo))
       if(d.match)node(b,'div',d.match)
       if(own){
         btn(b,'Combinar com meu duo',async()=>{
           const other=await contaAPI('space',{op:'read',id:s.duo},contaAtual.access_token)
           if(active!==s||!other.data)return
           Object.assign(d,theme(other.data));s.tab='Studio';render(s)
         })
         btn(b,'Desfazer duo',()=>remove(s,s.items.find(t=>t.kind==='duo'&&t.reply)?.id||s.duoItem))
       }
     }
     if(k==='Favoritos'&&(d.favorites||d.movies?.length))favorites()
     if(k==='Memórias'&&(d.links||[0,1,2,3,4,5].some(i=>d['photo'+i])))photos(panel,d)
     if(k==='Assinatura'&&d.tags)node(panel,'small',d.tags)
     if(d.divider&&d.divider!=='Nenhuma'&&panel.children.length>before)node(panel,'center',d.divider)
   }
   if(panel.children.length===1){
     const b=box(panel);node(b,'h4','Espaço de '+p.name)
     node(b,'div',p.bio||'☾  '+(p.agent||p.hierarchy||'Lunar Stars'))
     if(!s.preview)btn(b,own?'Personalizar meu espaço':'Visitar mural',()=>{s.tab=own?'Studio':'Mural';render(s)})
   }
 }
 function passport(s){
   const {p,d}=s,b=node(panel,'article','','passportLS')
   let back=false
   function flip(){
     b.replaceChildren()
     node(b,'small','☾   L U N A R   /   '+(back?'02':'01'))
     node(b,'h4',back?p.riotId||p.name:p.name)
     if(!back&&p.avatar){const im=image(b,p.avatar);im.style.cssText='width:62px;border-radius:50%'}
     node(b,'div',back?[p.rankNow,p.primaryRole,p.favorites].filter(Boolean).join(' · ')||p.bio:[p.hierarchy,d.alias].filter(Boolean).join(' · '))
     btn(b,'Virar cartão ↻',()=>{back=!back;flip()})
   }flip()
   if(d.year){
     let i=0;const stories=lines(d.year),story=box(panel)
     function next(){story.replaceChildren();node(story,'small','RETROSPECTIVA   /   '+(i+1)+' DE '+stories.length)
       image(story,d['photo'+(i%6)]);node(story,'h4',stories[i]);btn(story,'Próxima memória →',()=>{i=(i+1)%stories.length;next()})}
     if(stories.length)next()
   }
 }
 async function refresh(s){
   const result=await s.call('read')
   if(s===active){s.end=false;s.items=result.items;s.duo=result.duo;s.duoItem=result.duoItem;render(s)}
 }
 async function remove(s,item){
   if(confirm('Remover do perfil?')){await s.call('delete',{item});await refresh(s)}
 }
 function wall(s){
   const {own,d,items,tab}=s,privateTab=tab==='Cartas'
   const kinds={note:'Recado',gift:'Presente',letter:'Carta privada',song:'Dedicatória',reaction:'Reação',ask:'Pergunta',duo:'Convite de duo',draw:'Desenho'}
   if(!own&&d.privateWall!=='yes'){
     const b=box(panel),select=node(b,'select'),area=node(b,'div')
     select.ariaLabel='Tipo de interação'
     Object.entries(kinds).forEach(([k,t])=>select.add(new Option(t,k)))
     select.onchange=()=>{
       area.replaceChildren()
       const kind=select.value
       async function send(body){
         await s.call('send',{kind,body})
         if(active!==s)return
         await refresh(s);showToast('Enviado ♡')
       }
       if(kind==='draw'){
         const c=node(area,'canvas');c.width=340;c.height=146
         const ctx=c.getContext('2d');ctx.lineWidth=3;ctx.strokeStyle='#6833ae';ctx.lineCap='round'
         const point=e=>[e.offsetX*c.width/c.clientWidth,e.offsetY*c.height/c.clientHeight]
         c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...point(e))}
         c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId)){ctx.lineTo(...point(e));ctx.stroke()}}
         btn(area,'Limpar',()=>ctx.clearRect(0,0,c.width,c.height));btn(area,'Enviar desenho',()=>send(c.toDataURL()))
       }else if(kind==='reaction'||kind==='gift'){
         const r=row(area)
         for(const symbol of kind==='reaction'?['💜','🌙','🦋','✨']:['💐','🧸','🎀','🍓'])btn(r,symbol,()=>send(symbol))
       }else if(kind==='duo')btn(area,'Convidar para ser meu duo',()=>send('Vamos combinar?'))
       else{
         const t=node(area,'textarea');t.maxLength=600;t.placeholder=kind==='song'?'Link de faixa do Spotify':kind==='letter'?'Somente a destinatária verá sua carta':kind==='ask'?'Será publicada somente com a resposta':'Deixe um recado público…'
         btn(area,'Enviar '+kinds[kind].toLowerCase(),()=>{const body=kind==='song'?spotifyId(t.value):t.value.trim();if(!body)throw Error('Confira o conteúdo.');return send(body)})
       }
     };select.onchange()
   }
   const empty=node(panel,'small',privateTab?'Sua caixa de cartas está vazia.':'O mural ainda está vazio.')
   function appendMessages(batch){
    const frag=document.createDocumentFragment()
    for(const t of batch){
     if((t.kind==='letter')!==privateTab)continue
     empty.remove()
     const b=privateTab?node(frag,'details','','envelope'):box(frag)
     node(b,privateTab?'summary':'small',(privateTab?'💌 ':'')+names(t.sender)+' · '+kinds[t.kind]+' · '+new Date(t.stamp).toLocaleDateString('pt-BR'))
     if(t.kind==='draw'){const im=image(b,t.body,'',true);im.style.aspectRatio='340/146';im.style.background='white'}
     else if(t.kind==='song')songBox(node(b,'div','','songBox'),t.body)
     else node(b,'div',t.body)
     if(t.reply)node(b,'strong',t.reply)
     else if(own&&['duo','ask'].includes(t.kind)){
       const tbox=t.kind==='ask'?node(b,'textarea'):null
       if(tbox){tbox.placeholder='Resposta pública';tbox.maxLength=600}
       btn(b,tbox?'Responder e publicar':'Aceitar duo',async()=>{await s.call('answer',{item:t.id,reply:tbox?tbox.value:'Duo ♡'});await refresh(s)})
     }
     if(own||String(activeUserId)===t.sender)btn(b,'Remover',()=>remove(s,t.id))
    }
    panel.append(frag)
   }
   appendMessages(items)
   if(items.length>=30&&!s.end){
     const older=btn(panel,'Ver anteriores',async()=>{
       const more=await s.call('read',{before:items.at(-1).id})
       if(s!==active||!older.isConnected)return
       s.end=more.items.length<30
       items.push(...more.items)
       appendMessages(more.items)
       if(s.end)older.remove()
       else panel.append(older)
     })
   }
 }
 async function media(file){
   if(file.type==='image/gif'){
     if(file.size>900000)throw Error('Para o Studio, use GIF até 900 KB ou selecione o banner como fundo.')
     return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('Erro de leitura'));r.readAsDataURL(file)})
   }
   if(!/^image\/(webp|png|jpeg)$/.test(file.type)||file.size>25*1024*1024)throw Error('Use JPG, PNG ou WebP até 25 MB.')
   const im=await createImageBitmap(file),c=document.createElement('canvas')
   try{
     for(const w of [1000,740,480,300]){
       const ratio=Math.min(1,w/Math.max(im.width,im.height))
       c.width=Math.max(1,im.width*ratio);c.height=Math.max(1,im.height*ratio)
       c.getContext('2d').drawImage(im,0,0,c.width,c.height)
       const blob=await new Promise(resolve=>c.toBlob(resolve,'image/webp',.78))
       if(!blob||blob.size>172500)continue
       const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Falha ao ler imagem.'));reader.readAsDataURL(blob)})
       if(src.length<230000)return src
     }
     throw Error('Use uma imagem menor.')
   }finally{im.close()}
 }
 // Only the movie title goes to Cinemeta. Store IDs, never arbitrary image URLs.
 function movieCard(parent,m,action,label){
   const el=action?btn(parent,'',action,'movieLS'):node(parent,'div','','movieLS')
   const im=node(el,'img')
   im.loading=parent.childElementCount<=2?'eager':'lazy';im.decoding='async';im.alt='';im.referrerPolicy='no-referrer'
   const sizes=label==='Adicionar'||innerWidth<=540?['medium','small','large']:['large','medium','small']
   const load=()=>{if(sizes.length)im.src='https://images.metahub.space/poster/'+sizes.shift()+'/'+m.id+'/img'
     else im.replaceWith(node(document.createDocumentFragment(),'small','Sem capa'))}
   im.onerror=load;load()
   node(el,'strong',m.title)
   node(el,'small',[m.year,label].filter(Boolean).join(' · '))
 }
 function films(b,s){
   const d=s.d
   const label=node(b,'label','Filmes favoritos')
   const input=node(label,'input')
   input.type='search';input.placeholder='Buscar pelo nome do filme';input.maxLength=100;input.autocomplete='off'
   node(b,'small','Busca pelo Cinemeta. Toque na capa para adicionar e salve o Studio.')
   const status=node(b,'small');status.ariaLive='polite'
   const results=node(b,'div','','moviesLS'),chosen=node(b,'div','','moviesLS')
   let timer,request
   s.stopSearch=()=>{clearTimeout(timer);request?.abort()}
   function selected(){
     chosen.replaceChildren()
     for(const m of d.movies||[])movieCard(chosen,m,()=>{
       d.movies=d.movies.filter(x=>x.id!==m.id);selected();status.textContent='Filme removido.'
     },'Remover')
   }
   selected()
   async function search(q){
     const controller=request=new AbortController()
     const deadline=setTimeout(()=>controller.abort(),8000)
     try{
       const response=await fetch('https://v3-cinemeta.strem.io/catalog/movie/top/search='+encodeURIComponent(q)+'.json',
         {signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
       if(!response.ok)throw Error()
       const data=await response.json()
       if(request!==controller||!input.isConnected)return
       for(const item of (data.metas||[]).filter(t=>t.type==='movie'&&/^tt\d{5,12}$/.test(t.id)&&typeof t.name==='string').slice(0,6)){
         const m={id:item.id,title:item.name.slice(0,160),year:String(item.releaseInfo||'').match(/\d{4}/)?.[0]||''}
         movieCard(results,m,()=>{
           if(d.movies?.some(x=>x.id===m.id)){status.textContent='Esse filme já está nos favoritos.';return}
           if(d.movies?.length>=12){status.textContent='Você pode escolher até 12 filmes.';return}
           d.movies=[...(d.movies||[]),m]
           input.value='';results.replaceChildren();selected();status.textContent='Adicionado · '+m.title
         },'Adicionar')
       }
       status.textContent=results.childElementCount?'Escolha a capa e confira o ano.':'Nenhum resultado. Tente o título original.'
     }catch{
       if(request===controller&&input.isConnected)status.textContent='Busca indisponível. Tente novamente ou use os favoritos em texto.'
     }finally{clearTimeout(deadline)}
   }
   input.oninput=()=>{
     s.stopSearch();request=null;results.replaceChildren()
     const q=input.value.trim()
     status.textContent=q?'Buscando…':''
     if(q)timer=setTimeout(()=>search(q),550)
   }
   input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);const q=input.value.trim();if(q){request?.abort();results.replaceChildren();search(q)}}}
 }
 function editor(s){
   const {d,p}=s
   node(panel,'h4','✦  Lunar Studio')
   node(panel,'small','A ficha à esquerda ou acima mostra o visual. Use Prévia para ver seus blocos. Salve aqui antes de fechar.')
   const bar=row(panel);btn(bar,'Prévia',()=>{s.preview=true;render(s)})
   const group=title=>{const b=node(panel,'details');node(b,'summary',title);return b}
   function field(b,k,title,type='text',def='',max=100){
     const label=node(b,'label',title),el=node(label,Array.isArray(type)?'select':type==='area'?'textarea':'input')
     el.name=k
     if(Array.isArray(type))type.forEach(x=>el.add(new Option(x,x)))
     else if(type!=='area')el.type=type
     if(type==='range')el.max=max
     if(['area','text'].includes(type))el.maxLength=k.startsWith('caption')?140:1200
     el.value=d[k]??def
     el.oninput=()=>{d[k]=el.value;queuePaint(s,k)}
     return el
   }
   function file(b,k,title){
     const label=node(b,'label',title),f=node(label,'input'),preview=node(b,'div')
     f.type='file';f.accept='image/webp,image/jpeg,image/png,image/gif';f.name=k
     const show=()=>{
       preview.replaceChildren()
       if(d[k]){
         const im=image(preview,d[k],'',true);im.style.maxHeight='100px'
         btn(preview,'Remover imagem',()=>{delete d[k];f.value='';show();queuePaint(s,k)})
       }
     }
     const section=preview.closest('details')
     if(section&&d[k]){
       section.addEventListener('toggle',()=>{
         if(section.open)show()
         else preview.replaceChildren()
       })
     }else show()
     f.onchange=async()=>{
       if(!f.files.length)return
       f.disabled=true
       try{d[k]=await media(f.files[0]);show();queuePaint(s,k)}
       catch(err){showToast(err.message)}
       finally{f.disabled=false}
     }
   }
   const yn=['Não','Sim']
   let b=group('01   ·   Nome e efeitos'),g=grid(b)
   field(g,'font','Fonte',Object.keys(fonts),'Original')
   field(g,'nameStyle','Apelido',['Padrão','Sólido','Degradê','Animado'],'Padrão')
   field(g,'ink','Cor do nome','color','#bc98ff')
   field(g,'glow','Brilho',yn,'Não')
   field(g,'fx','Partículas',['Nenhum','✧','❀','❄','♡','🦋'],'Nenhum')
   field(g,'divider','Divisória',['Nenhuma','☾  ⋆｡°✩','─  ♡  ─','✧  ✧  ✧'],'Nenhuma')
   field(g,'cursor','Cursor',['Padrão','Estrela','Mira'],'Padrão')
   field(g,'tilt','Movimento do banner',yn,'Não')
   b=group('02   ·   Fundo, degradê e vidro')
   node(b,'small','Imagens extras compartilham 1,7 MB após compressão. Para GIFs maiores, use o banner salvo.')
   file(b,'back','Imagem ou GIF de fundo')
   field(b,'usingBanner','Usar o banner salvo como fundo',yn,'Não')
   g=grid(b)
   field(g,'custom','Ativar degradê',yn,'Não')
   field(g,'multi','Cores',['2','4'],'2')
   ;[p.tintMain||'#573589',p.tintAccent||'#201832','#9653b1','#413272'].forEach((v,i)=>field(g,'abcd'[i],'Tom '+(i+1),'color',v))
   field(g,'angle','Direção','range',150,360);field(g,'intensity','Intensidade','range',65)
   field(g,'glass','Opacidade do vidro','range',18);field(g,'blur','Desfoque do vidro','range',8,24)
   field(g,'light','Visibilidade do fundo','range',75)
   b=group('03   ·   Adesivos do banner')
   for(const n of ['','2','3']){
   file(b,'seal'+n,'Arraste sobre o banner ou use os ajustes')
   g=grid(b);field(g,'x'+n,'Horizontal','range',n==='2'?50:n==='3'?20:83);field(g,'y'+n,'Vertical','range',65)
   field(g,'size'+n,'Tamanho','range',18,40);field(g,'rotate'+n,'Rotação','range',0,360)
   }
   b=group('04   ·   Sobre mim e humor')
   field(b,'alias','Apelidos e pronomes');field(b,'bio','**Negrito**, _itálico_, > citação e links https','area')
   file(b,'art','Imagem da bio')
   field(b,'mood','Humor de hoje')
   const duration=node(b,'select');duration.ariaLabel='Validade do humor'
   ;['Manter duração','Sem prazo','1 hora','8 horas','24 horas'].forEach(t=>duration.add(new Option(t,t)))
   duration.onchange=()=>{d.until=duration.selectedIndex===0?s.data.until||'':duration.selectedIndex===1?'':String(Date.now()+parseInt(duration.value)*3600000)}
   field(b,'quotes','Frases rotativas · uma por linha','area');field(b,'tags','Assinatura');field(b,'match','Frase do duo')
   b=group('05   ·   Playlist e favoritos')
   field(b,'songs','Spotify · um link de música por linha, até 5 incluindo a principal','area')
   films(b,s)
   field(b,'favorites','Jogos, filmes e outros favoritos em texto · um por linha','area')
   file(b,'hero','Personagem favorito')
   b=group('06   ·   Polaroids e retrospectiva')
   for(let i=0;i<6;i++){file(b,'photo'+i,'Memória '+(i+1));field(b,'caption'+i,'Legenda '+(i+1))}
   field(b,'links','Vídeos · um link https por linha','area')
   field(b,'year','Retrospectiva do passaporte · uma história por linha','area')
   b=group('07   ·   Organizar blocos e mural')
   const order=d.layout?lines(d.layout).filter(w=>widgets.includes(w)):[...widgets]
   const holder=node(b,'div')
   function sort(){
     holder.replaceChildren()
     for(const w of [...order,...widgets.filter(x=>!order.includes(x))]){
       const r=row(holder),i=order.indexOf(w)
       node(r,'div',w).style.flex='1'
       const change=()=>{d.layout=order.length?order.join('\n'):'-';sort()}
       if(i>0)btn(r,'↑',()=>{order.splice(i,1);order.splice(i-1,0,w);change()})
       if(i>=0&&i<order.length-1)btn(r,'↓',()=>{order.splice(i,1);order.splice(i+1,0,w);change()})
       btn(r,i<0?'Mostrar':'Ocultar',()=>{if(i<0)order.push(w);else order.splice(i,1);change()})
     }
   }sort()
   node(b,'small','Ocultar muda o destaque no Espaço. As outras abas continuam visíveis à equipe.')
   for(const [key,label] of [['privateWall','Fechar mural e cartas para novos envios'],['share','Compartilhar paleta e efeitos na Galeria']]){
     const el=field(b,key,label,yn,d[key]==='yes'?'Sim':'Não')
     el.value=d[key]==='yes'?'Sim':'Não';el.oninput=()=>d[key]=el.value==='Sim'?'yes':''
   }
   b=group('08   ·   Lunar Closet')
   node(b,'small','Guarde até seis combinações de cores, fontes e efeitos. Salve o Studio para confirmar.')
   const title=node(b,'input');title.placeholder='Nome do tema';title.maxLength=40
   const slots=node(b,'div')
   function closet(){
     slots.replaceChildren()
     ;(d.closet||[]).forEach((t,i)=>{
       const r=row(slots)
       btn(r,t.name,()=>{styles.forEach(k=>delete d[k]);Object.assign(d,theme(t));render(s)})
       btn(r,'Remover',()=>{d.closet.splice(i,1);closet()})
     })
   }
   btn(b,'Guardar tema',()=>{d.closet??=[];if(!title.value.trim()||d.closet.length>=6)throw Error('Dê um nome ou libere um espaço.');d.closet.push({...theme(d),name:title.value.trim()});title.value='';closet()});closet()
   const footer=node(panel,'div','','rowLS saveLS'),out=node(footer,'output')
   out.ariaLive='polite'
   btn(footer,'Salvar Studio',async()=>{
     if(panel.querySelector('input:disabled'))return out.textContent='Aguarde o envio.'
     if(lines(d.songs).some(t=>!spotifyId(t))||lines(d.songs).length+(p.trackLS?1:0)>5)return out.textContent='Confira os links e o limite de 5 faixas.'
     try{
       out.textContent='Salvando…'
       const data={...d,closet:d.closet?.slice()}
       const {rev}=await s.call('save',{data,rev:s.rev})
       s.rev=rev;s.data=data;out.textContent='Salvo ✓'
       if(active===s&&!changed(data,d)){s.tab='Espaço';render(s);card.scrollTop=0;showToast('Espaço salvo ♡')}
     }catch(e){out.textContent=e.message}
   })
   btn(footer,'Prévia',()=>{s.preview=true;render(s);card.scrollTop=0})
 }
 return {open,close}
})()
