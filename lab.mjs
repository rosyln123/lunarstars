const el=(p,t,s='',cls='')=>{const n=document.createElement(t);n.textContent=s;n.className=cls;p.append(n);if(t==='p')n.style.whiteSpace='pre-line';return n}
function btn(p,text,fn,cls=''){
 const b=el(p,'button',text,cls);b.type='button'
 b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn(b)}catch(e){alert(e.message)}finally{b.disabled=false}}
 return b
}
function field(p,key,title,type='',v=''){
 const l=el(p,'label',title),n=el(l,Array.isArray(type)?'select':type==='area'?'textarea':'input')
 if(Array.isArray(type))for(const item of type){const [k,s]=Array.isArray(item)?item:[item,item];el(n,'option',s).value=k}
 else if(type&&type!=='area')n.type=type
 if(type==='area')n.rows=3
 if(type==='number'){n.min=1;n.max=300}
 n.name=key;if(v!=='')n.value=v;n.required=!title.includes('opcional')
 if(key==='title')n.maxLength=100
 return n
}
function send(f,label,fn){
 const b=el(f,'button',label,'go'),status=el(f,'small');status.role='status'
 f.onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;status.textContent='Salvando…'
 try{await fn(Object.fromEntries(new FormData(f)));status.textContent='Salvo.'}catch(e){status.textContent=e.message}finally{b.disabled=false}}
}
const safe=s=>{try{return new URL(s).protocol==='https:'}catch{return false}}
function profile(p,v){
 el(p,'h1',v.title);el(p,'p',v.details)
 for(const [k,s] of [['roster','Elenco'],['awards','Conquistas'],['sponsors','Parceiros'],['social','Contato e redes']])if(v[k]){el(p,'h2',s);el(p,'p',v[k])}
}
function bracket(p,v,score,veto){
 for(const [i,r] of (v.rounds||[]).entries()){
  el(p,'b',r.length===1?'Final':'Rodada '+(i+1))
  for(const [j,m] of r.entries()){
   const a=el(p,'div','','line')
   el(a,'span',m.a+(m.b?'  ×  '+m.b:' · avança direto')+(m.score?'   '+m.score+'  →  '+m.winner:''))
   if(veto&&!m.winner)btn(a,'Vetar mapas',()=>veto(m))
   if(score&&!m.winner)btn(a,'Resultado',()=>score(j,m))
  }
 }
 if(v.winner){
  el(p,'h2','Campeã · '+v.winner)
  let place=2
  for(const round of [...v.rounds].reverse()){
   const out=round.filter(x=>x.b).map(x=>x.winner===x.a?x.b:x.a)
   if(out.length)el(p,'p',place+'º lugar · '+out.join(' / '))
   place+=out.length
  }
 }
}
async function pub(b){
 const r=await fetch('/api/lab',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})
 const data=await r.json();if(!r.ok)throw Error(data.error||'Indisponível.');return data
}
export async function club(p){
 const {items}=await pub({op:'public'});p.replaceChildren()
 if(location.hash!=='#kit'&&!items.some(x=>x.kind==='site'&&x.body.scrims!=='sim'))el(p,'a','Solicitar scrim ↗').href='/scrim.html'
 const kit=location.hash==='#kit'
 for(const {id,kind,body:v} of items.sort((a,b)=>Number(b.kind==='site')-Number(a.kind==='site'))){
  const site=kind==='site'
  if(kit&&!site)continue
  const a=el(p,'article')
  if(site){profile(a,v);btn(a,'Salvar media kit em PDF',()=>window.print())}
  else{el(a,'h2',v.title);el(a,'p',v.details);bracket(a,v)}
  if(kit||v.rounds?.length||site&&v.scrims!=='sim')continue
  if(site)continue
  const more=el(a,'details');el(more,'summary','Inscrever minha equipe').style.cursor='pointer'
  const f=el(more,'form')
  el(f,'small','A liderança recebe sua solicitação. O nome da equipe pode aparecer na chave pública. Seu contato fica restrito à liderança.')
  field(f,'title','Equipe').maxLength=60;field(f,'contact','Contato do representante').maxLength=100
  field(f,'details','Elenco e observações','area').maxLength=500
  send(f,'Enviar solicitação',async data=>{await pub({...data,op:'submit',id,kind:'inscricao'});f.replaceChildren();el(f,'b','Pedido recebido. Aguarde o contato da liderança.')})
 }
}
const tabs={treino:['Treino','erro','prep88','boot','exercicio','radio','resposta'],jogo:['Dia de jogo','igl','reserva','foco','crise','humor'],org:['Organização','site','desafio','copa','inscricao'],inbox:['Instruções','tarefa','dica','sugestao']}
const forms={
 prep88:['Preparação de scrims'],
 erro:['Radar de erros','Erro recorrente','O que aconteceu e como corrigir','Mapa','Impacto',['Baixo','Médio','Alto']],
 boot:['Bootcamp','Objetivo','Uma atividade por linha','Período','Duração diária em minutos','number'],
 exercicio:['Exercícios','Exercício','Instruções','Dificuldade','Duração em minutos','number'],
 radio:['Treino de comunicação','Código da rodada','Pista privada para transmitir por voz'],
 resposta:['Respostas','Código da rodada','O que você entendeu da call?'],
 igl:['Painel IGL','Leitura de jogo','Plano principal','Se acontecer','Plano alternativo'],
 reserva:['Substituições','Treino ou partida','Estratégias para revisar','Titular','Substituta'],
 foco:['Concentração','Objetivo pré-jogo','Aquecimento e orientações',null,'Minutos','number'],
 crise:['Intervalo técnico','Ajuste imediato','O que muda no próximo round'],
 humor:['Check-in','Como você chega ao treino?','Observação opcional'],
 site:['Página e media kit','Nome público','Apresentação'],
 desafio:['Pedidos de scrim'],copa:['Campeonatos','Nome do torneio','Datas e regulamento'],
 inscricao:['Inscrições'],tarefa:['Missão individual','Título','Orientação privada'],
 dica:['Notas do tático'],sugestao:['Sugestões na prancheta']
}
const priv=['prep88','erro','igl','reserva','desafio','inscricao']
export async function lab(root,api,people,vod,veto,scrim){
 let k='exercicio',serial=0,timer
 const url=location.origin+'/club.html'
 async function page(next=k){
  const ticket=++serial;clearInterval(timer)
  const {items,me,admin,coach}=await api({op:'list'})
  if(ticket!==serial||!root.isConnected)return
  k=next
  const rows=items.filter(r=>r.kind===k),staff=priv.includes(k)
  const nick=id=>people.find(p=>p.id===id)?.name||'Integrante'
  const lead=admin||coach&&!['site','copa','desafio','inscricao','humor'].includes(k)
  const canEdit=lead||['humor','resposta'].includes(k)
  const act=async data=>{await api(data);if(ticket===serial)await page()}
  const update=(r,more)=>act({op:'update',id:r.id,rev:r.rev,...more})
  root.replaceChildren()
  const top=el(root,'nav'),sub=el(root,'nav')
  for(const [label,...group] of Object.values(tabs)){
   const keys=group.filter(x=>admin||coach&&['prep88','erro','igl','reserva'].includes(x)||!priv.includes(x))
   const active=keys.includes(k)
   btn(top,label,()=>page(keys[0]),active?'go':'')
   if(active)for(const x of keys)btn(sub,forms[x][0],()=>page(x),x===k?'go':'')
  }
  btn(top,'VOD e desenho',vod)
  const [title,a,b,c,e,type]=forms[k],head=el(root,'div','','line')
  el(head,'h2',title);btn(head,'Atualizar',()=>page())
  if(k==='prep88'){
   const {items:games,strategies=[]}=await api({op:'prep88'})
   if(ticket!==serial)return
   el(root,'p','Área privada do coach e da liderança. Os mapas solicitados dão lugar ao resultado do veto.')
   if(!games.length)el(root,'p','As scrims aprovadas aparecerão aqui.')
   for(const x of games){
    const box=el(root,'details')
    el(box,'summary',x.date.replace('T',' · ')+' · '+x.title).style.cursor='pointer'
    const maps=x.final||x.maps
    el(box,'p',(x.training||'Competitivo')+' · '+(x.final?'Veto definido':'Mapas solicitados'))
    const inputs={}
    let rev=x.rev||0
    for(const [key,label] of [['goals','Objetivos'],['plans','Estratégias'],['attention','Pontos de atenção']]){
     const a=inputs[key]=field(box,key,label,'area',x.doc?.[key]||'');a.maxLength=3000;a.required=false
    }
    const status=el(box,'small','')
    status.role='status'
    box.oninput=()=>status.textContent='Alterações não salvas'
    btn(box,'Salvar preparação',async()=>{
     const doc=Object.fromEntries(Object.entries(inputs).map(([k,a])=>[k,a.value]))
     const res=await api({op:'prep88.save',id:x.id,rev,...doc})
     rev=res.rev
     if(Object.keys(inputs).every(k=>doc[k]===inputs[k].value))status.textContent='Plano salvo'
    },'go')
    for(const map of maps){
     const group=el(box,'article')
     el(group,'b',map+' · Lunar Tactics')
     const matches=strategies.filter(s=>s.map===map)
     if(!matches.length)el(group,'p','Nenhuma estratégia disponível neste mapa.')
     for(const s of matches)btn(group,s.title+' · '+s.side,()=>{
      if(status.textContent==='Alterações não salvas')throw Error('Salve a preparação antes de abrir a prancheta.')
      if(document.getElementById('tacticFrame'))throw Error('Feche a prancheta aberta primeiro.')
      window.openTactics()
      const frame=document.getElementById('tacticFrame')
      if(!frame)throw Error('Abra a prancheta pela aba Comps.')
      frame.plan88=s.id
      root.closest('dialog')?.close()
     })
    }
   }
   return
  }
  el(root,'small',staff?'Acesso restrito à gestão desta área.':k==='humor'?'Opcional. Visível por 24 horas. Um novo envio substitui o anterior.':k==='site'||k==='copa'?'Só os dados marcados para publicação aparecem no clube.':['radio','resposta','tarefa','dica','sugestao'].includes(k)?'Visível para quem envia e para o destinatário. Respostas e sugestões vão para a liderança.':'Compartilhado com a equipe.')
  if(k==='radio')el(root,'p','Envie pistas diferentes com o mesmo código. Cada pessoa passa sua parte por voz e registra a leitura em Respostas.')
  if(k==='erro'){
   const scores=new Map()
   for(const {body:v} of rows)if(v.state!=='Concluído'){const key=v.title.trim().toLowerCase();scores.set(key,(scores.get(key)||0)+({Alto:3,Médio:2,Baixo:1}[v.level]||1))}
   if(scores.size){el(root,'b','Prioridades por frequência e impacto');el(root,'p',[...scores].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([s,n])=>s+' · '+n+' pts').join('\n'))}
  }
  if(['site','desafio','copa','inscricao'].includes(k)){
   const dest=k==='desafio'?location.origin+'/scrim.html':url
   const links=el(root,'div','','line'),link=el(links,'a',k==='desafio'?'Portal de scrims ↗':'Clube público ↗');link.href=dest;link.target='_blank';link.rel='noopener'
   btn(links,'Copiar link',async b=>{await navigator.clipboard.writeText(dest);b.textContent='Copiado'})
   if(k==='copa'&&admin&&veto)btn(links,'Abrir veto',()=>veto())
  }
  if(canEdit&&a){
   const edit=k==='site'?rows[0]:null,v=edit?.body||{}
   const panel=el(root,'details'),summary=el(panel,'summary',edit?'Editar página':'＋ '+(k==='humor'?'Fazer check-in':'Novo registro'));summary.style.cursor='pointer'
   if(!rows.length)panel.open=true
   const f=el(panel,'form')
   if(['radio','tarefa'].includes(k))field(f,'target','Destinatária',people.map(p=>[p.id,p.name]))
   field(f,'title',a,k==='humor'?['Bem','Cansada','Ansiosa','Preciso conversar']:'',v.title)
   field(f,'details',b,'area',v.details)
   if(c)field(f,'extra',c)
   if(e)field(f,type==='number'?'minutes':'level',e,type)
   if(k==='exercicio')field(f,'image','Link HTTPS da imagem opcional','url')
   if(k==='humor')field(f,'share','Privacidade',['Só eu','Compartilhar com liderança'])
   if(k==='site'){
    el(f,'small','Inclua apenas informações autorizadas. O elenco não é importado automaticamente.')
    for(const [x,s] of [['roster','Elenco'],['awards','Conquistas'],['social','Redes e contato'],['sponsors','Patrocínio']])field(f,x,s+' (opcional)','area',v[x])
    field(f,'scrims','Receber desafios',['não','sim'],v.scrims)
   }
   if(['site','copa'].includes(k))field(f,'open','Publicar na internet',['não','sim'],v.open)
   send(f,'Salvar',async data=>{
    if(data.open==='sim'&&!confirm('Publicar estes dados na internet?'))throw Error('Publicação cancelada.')
    if(data.extra)data.details+='\n'+c+' · '+data.extra
    if(data.level)data.details+='\n'+e+' · '+data.level
    if(k==='erro')data.title=data.title.trim()
    if(data.image&&!safe(data.image))throw Error('Use uma imagem HTTPS.')
    data.share=data.share==='Compartilhar com liderança'
    if(edit)await update(edit,data)
    else await act({op:'add',kind:k,...data})
   })
  }
  if(k==='crise'){
   const stream=el(root,'article')
   el(stream,'b','Último ajuste · atualização automática a cada 10 segundos')
   const notice=el(stream,'p')
   const latest=data=>{
    const x=data.find(r=>r.kind==='crise'&&r.body.state!=='Concluído')
    notice.textContent=x?x.body.title+'\n'+x.body.details:'Sem ajuste ativo.'
   }
   latest(rows)
   let pending=false
   timer=setInterval(async()=>{
    if(!stream.isConnected||ticket!==serial){clearInterval(timer);return}
    if(pending||document.hidden)return
    pending=true
    try{latest((await api({op:'list'})).items)}catch{notice.textContent='Reconectando…'}finally{pending=false}
   },10000)
  }
  if(k==='desafio'&&admin){
   const {when,room,conditions88,slots88}=await import('./confronto.mjs')
   const list=el(root,'div')
   async function more(offset){
    const data=await api({op:'scrim.staff',offset})
    if(ticket!==serial)return
    if(!offset){
     const c=data.config,panel=el(list,'details')
     el(panel,'summary','Horários e regulamento').style.cursor='pointer'
     const f=el(panel,'div')
     const mode=field(f,'mode','Disponibilidade',['Horário livre','Somente vagas publicadas'],c.limited?'Somente vagas publicadas':'Horário livre')
     const slots=new Set(c.slots)
     const date=field(f,'slot','Nova vaga · Brasília','datetime-local')
     const times=el(f,'div')
     function draw(){
      times.replaceChildren()
      for(const d of [...slots].sort())btn(times,when(d)+' ×',()=>{slots.delete(d);draw()})
     }
     btn(f,'Adicionar horário',()=>{if(date.value){slots.add(date.value);date.value='';draw()}})
     draw()
     const rules=field(f,'rules','Regulamento (opcional)','area',c.rules);rules.maxLength=2000
     el(f,'p','O modo de vagas sem horários pausa os novos pedidos. Reserve tempo suficiente entre as partidas.')
     btn(f,'Salvar horários e regras',()=>act({op:'scrim.config',rev:c.rev,limited:mode.selectedIndex===1,rules:rules.value,slots:[...slots]}))
    }
    for(const r of data.items.slice(0,20)){
     const box=el(list,'article'),v=r.team,m=r.match
     el(box,'b','#'+r.id+' · '+v.title+' · '+r.state)
     el(box,'p',m.date.slice(0,10).split('-').reverse().join('/')+' às '+m.date.slice(11)+' (Brasília) · '+m.format+' · '+m.maps.join(', '))
     el(box,'small',r.role+' · '+r.email+' · recebido em '+new Date(r.created).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))
     el(box,'p',conditions88(m))
     if(v.banner){const img=el(box,'img');img.src=v.banner;img.style.cssText='width:100%;max-width:520px;border-radius:15px'}
     if(v.logo){const img=el(box,'img');img.src=v.logo;img.width=54}
     el(box,'p',[v.tag,v.bio,v.social].filter(Boolean).join(' · '))
     if(m.rules)el(box,'p','Regras aceitas · '+m.rules)
     if(m.warning)el(box,'p',m.warning)
     if(r.state==='Contraproposta')el(box,'p','Proposta · '+when(m.offer.date)+' · '+m.offer.format+' · '+m.offer.maps.join(', '))
     if(r.state==='Aceita')room(box,r,btn,async b=>{
      await act(b)
      const panel=root.querySelector('[data-room="'+r.id+'"]')
      if(panel){panel.open=true;panel.scrollIntoView()}
     },true)
     if(['Pendente','Contraproposta'].includes(r.state)||r.state==='Aceita'&&Date.parse(m.date+'-03:00')>Date.now())btn(box,'Cancelar pedido',async()=>{if(confirm('Cancelar este pedido?'))await act({op:'scrim.cancel',id:r.id})})
     if(v.contact)el(box,'p','Contato do representante · '+v.contact)
     const info=el(box,'details')
     el(info,'summary','Elenco · '+v.players.length).style.cursor='pointer'
     for(const x of v.players){
      el(info,'p',(x.slot===7?'Coach':x.slot+'º player')+' · '+x.name+' ('+x.nick+') · '+x.age+' anos · '+x.rank+' · Discord '+x.discord)
      const l=el(info,'a','Tracker ↗');l.href=x.tracker;l.rel='noopener noreferrer';l.target='_blank'
     }
     const bar=el(box,'div','','line')
     if(r.state==='Pendente'){
      const panel=el(box,'details')
      el(panel,'summary','Fazer contraproposta').style.cursor='pointer'
      const c=data.config
      const date=field(panel,'date','Horário de Brasília',c.limited?c.available.map(d=>[d,when(d)]):'datetime-local',m.date)
      const format=field(panel,'format','Formato',['MD1','MD2','MD3'],m.format)
      slots88(c,date,format,el(panel,'small'))
      const group=el(panel,'div','','line')
      const choices=data.maps.map(name=>{
       const l=el(group,'label',name),a=el(l,'input');a.type='checkbox';a.checked=m.maps.includes(name);a.value=name;return a
      })
      btn(panel,'Enviar proposta',()=>act({op:'scrim.offer',id:r.id,date:date.value,format:format.value,maps:choices.filter(x=>x.checked).map(x=>x.value)}))
      for(const state of ['Aceita','Recusada'])btn(bar,state==='Aceita'?'Aprovar':'Recusar',async()=>{
       if(confirm('Marcar como '+state.toLowerCase()+' e avisar '+r.email+'?'))await act({op:'scrim.decide',id:r.id,state})
      })
     }else{
      el(bar,'small','E-mail · '+r.mail)
      if(r.mail==='Falhou'||r.mail==='Enviando'&&Date.now()-Date.parse(r.attempt)>300000)btn(bar,'Reenviar e-mail',()=>act({op:'scrim.retry',id:r.id}))
      if(scrim&&r.state==='Aceita'&&!m.room)btn(bar,'Preparar scrim',()=>scrim({title:v.title,date:m.date,format:m.format,level:m.format,details:m.maps.join(', '),contact:r.email}))
     }
    }
    if(data.items.length>20)btn(list,'Mais pedidos',async b=>{await more(offset+20);b.remove()})
    if(!offset&&!data.items.length&&!rows.length)el(list,'small','Nenhum pedido por enquanto.')
   }
   await more(0)
  }
  if(k!=='desafio'&&!rows.length)el(root,'small','Nenhum registro por enquanto.')
  for(const r of rows){
   const v=r.body,box=el(root,'article')
   if(k==='site'){
    profile(box,v)
    if(v.open==='sim'){const l=el(box,'a','Abrir media kit para imprimir ou salvar em PDF ↗');l.href=url+'#kit';l.target='_blank';l.rel='noopener'}
   }else{
    el(box,'b',v.title)
    if(v.details)el(box,'p',v.details)
   }
   if(v.open)el(box,'small',v.open==='sim'?'Público':'Interno')
   if(v.contact)el(box,'p',[items.find(a=>a.id===v.parent)?.body.title,v.date?.replace('T',' '),v.level,v.format,v.contact].filter(Boolean).join(' · '))
   if(v.minutes)el(box,'small',v.minutes+' min')
   if(v.image&&safe(v.image)){const link=el(box,'a','Abrir imagem ↗');link.href=v.image;link.target='_blank';link.rel='noreferrer'}
   if(r.author)el(box,'small',nick(r.author)+(r.target==='staff'?' → liderança':r.target==='team'?'':' → '+nick(r.target))+' · '+new Date(r.updated).toLocaleString('pt-BR'))
   const bar=el(box,'div','','line')
   if(v.state)el(bar,'b',v.state)
   if(k==='desafio'&&scrim&&v.state==='Aceita')btn(bar,'Preparar scrim',()=>scrim(v))
   if(k==='boot'){
    const tasks=v.details.split('\n').filter(x=>x.trim()&&!x.startsWith('Período · '))
    const done=v.done||[]
    el(box,'small',done.length+' / '+tasks.length+' atividades concluídas')
    for(const [index,name] of tasks.entries()){
     const text=(done.includes(index)?'✓ ':'○ ')+name
     if(lead)btn(box,text,()=>update(r,{step:index}))
     else el(box,'p',text)
    }
   }
   if(k==='radio')btn(bar,'Responder',()=>page('resposta'))
   if(k==='foco')btn(bar,'Iniciar',()=>{
    clearInterval(timer);const ends=Date.now()+60000*v.minutes
    root.replaceChildren();el(root,'h1',v.title);el(root,'p',v.details)
    const clock=el(root,'h1')
    const tick=()=>{const s=Math.max(0,Math.ceil((ends-Date.now())/1000));clock.textContent=Math.floor(s/60)+'m '+s%60+'s';if(!s||!clock.isConnected)clearInterval(timer)}
    timer=setInterval(tick,500);tick();btn(root,'Voltar',()=>page())
   })
   if(k==='copa'){
    bracket(box,v,admin?(match,m)=>{
     const a=prompt('Placar de '+m.a);if(a===null||!a.trim())return
     const b=prompt('Placar de '+m.b);if(b===null||!b.trim())return
     if(confirm(m.a+' '+a+' × '+b+' '+m.b+' · confirmar avanço definitivo?'))return update(r,{match,a:+a,b:+b})
    }:null,admin?veto:null)
    if(admin&&!v.rounds?.length)btn(bar,'Montar chave',()=>{
     const names=items.filter(x=>x.kind==='inscricao'&&x.body.parent===r.id&&x.body.state==='Aceita').map(x=>x.body.title)
     const teams=prompt('Equipes em ordem de seed, separadas por vírgula. Iniciar fecha as inscrições.',names.join(', '))?.split(',').map(x=>x.trim()).filter(Boolean)
     if(teams&&confirm('Iniciar com '+teams.join(', ')+'?'))return update(r,{start:true,teams})
    })
   }
   if(admin&&['desafio','inscricao'].includes(k))for(const state of ['Aceita','Recusada'])btn(bar,state,()=>update(r,{state}))
   if(lead&&['boot','erro','exercicio','reserva','crise'].includes(k))for(const state of ['Em treino','Concluído'])btn(bar,state,()=>update(r,{state}))
   if(k==='sugestao')el(box,'small','Abra a estratégia em Comps › Lunar Tactics › Estúdio para avaliar.')
   if((lead&&['team','staff'].includes(r.target)||r.author===me)&&k!=='sugestao')btn(bar,'Arquivar',()=>confirm('Retirar este registro da lista?')&&act({op:'remove',id:r.id,rev:r.rev}))
  }
 }
 return page()
}
