window.teamHub=(()=>{
 const $=id=>document.getElementById(id),dlg=$('teamHub'),pane=$('hubBody'),nav=$('hubTabs'),status=$('hubStatus')
 const labels={scrim:'Scrims',lab:'Treino e clube',reserve:'Reservas',text:'Procurar treino',warning:'Advertências',trial:'Experiência',room:'Campeonato',rules:'Permissões'}
 const el=(p,t,v='',c='')=>{const n=document.createElement(t);n.textContent=v;n.className=c;p.append(n);return n}
 const line=p=>el(p,'div','','line'),pair=p=>el(p,'div','','pair')
 const date=v=>v?v.split('-').reverse().join('/'):'Sem validade definida'
 const time=v=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})
 let tab='scrim',data,owner,generation=0
 const me=()=>String(activeUserId),can=k=>data.allowed.includes(k)
 const who=id=>data.people.find(p=>p.id===id)?.name||'Perfil inativo'
 const message=t=>status.textContent=t
 async function api(op,more={},session=owner){
   if(!session||session!==contaAtual)throw Error('Reabra a Central.')
   const r=await fetch('/api/central',{method:'POST',headers:headers(session.access_token),body:JSON.stringify({op,...more})})
   const v=await r.json()
   if(session!==contaAtual)throw Error('Sessão alterada.')
   if(!r.ok)throw Error(v.error||'Não foi possível concluir.')
   return v
 }
 function btn(p,t,fn,c=''){
   const b=el(p,'button',t,c);b.type='button'
   b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){message(e.message)}finally{b.disabled=false}}
   return b
 }
 function copy(p,text,label='Copiar'){
   btn(p,label,async()=>{try{await navigator.clipboard.writeText(typeof text==='function'?text():text);message('Copiado ✓')}catch{message('Selecione o texto e copie manualmente.')}})
 }
 function input(p,t,name,value='',type='text',required=false){
   const l=el(p,'label',t),i=el(l,Array.isArray(type)?'select':type==='area'?'textarea':'input')
   i.name=name;i.required=required
   if(Array.isArray(type))for(const o of type){const [key,label]=Array.isArray(o)?o:[o,o];i.add(new Option(label,key))}
   else if(type!=='area')i.type=type
   if(type==='checkbox')i.checked=!!value
   else if(value!==''||!Array.isArray(type))i.value=value||''
   i.maxLength=type==='area'?700:80
   return i
 }
 function submit(f,t,fn){
   const b=el(f,'button',t,'go')
   f.onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;message('')
     try{await fn(Object.fromEntries(new FormData(f)))}catch(e){message(e.message)}finally{b.disabled=false}}
 }
 const roomLink=location.origin+'/veto.html'
 function badge(count){$('hubLaunch').textContent='Central da equipe'+(count?' · '+count+' pendente'+(count>1?'s':''):'')}
 async function check(){
   const session=contaAtual
   if(!activeUserId||!session||document.hidden||dlg.open||currentTab!=='home')return
   try{const r=await api('count',{},session);if(session===contaAtual)badge(r.count)}catch{}
 }
 function clear(){generation++;owner=data=null;pane.replaceChildren();nav.replaceChildren();message('');badge(0);dlg.close()}
 async function load(note='',start=false){
   const gen=++generation
   try{
     const r=await api('list')
     if(gen!==generation||!dlg.open)return
     data=r;badge(r.alerts.length)
     if(start)tab=r.rows.find(x=>r.alerts.includes(x.id))?.kind||'scrim'
     render();message(note)
   }catch(e){if(gen===generation)message(e.message)}
 }
 function open(){owner=contaAtual;dlg.showModal();message('Abrindo…');load('',true)}
 function render(){
   nav.replaceChildren();pane.replaceChildren();message('');dlg.scrollTop=0
   for(const [k,title] of Object.entries(labels)){
     if(k==='rules'&&!data.manager)continue
     const n=data.rows.filter(x=>x.kind===k&&data.alerts.includes(x.id)).length
     btn(nav,title+(n?' · '+n:''),()=>{tab=k;render()}).ariaPressed=String(tab===k)
   }
   if(tab==='lab'){
     const host=el(pane,'section','Carregando…'),account=owner
     import('/lab.mjs').then(({lab})=>host.isConnected&&lab(host,b=>labRequest(b,account),data.people,
       ()=>{dlg.close();training74('vod')},can('room')?match=>{tab='room';render();if(match){pane.replaceChildren();room(match)}}:null,
       can('scrim.write')?v=>{tab='scrim';render();edit(null,{date:v.date.slice(0,10),time:v.date.slice(11),opponent:v.title,format:v.format,contact:v.contact});pane.querySelector('[name=note]').value=v.level+' · '+v.details}:null)).catch(e=>host.textContent=e.message)
     return
   }
   if(tab==='rules')return rules()
   if(tab==='room')return room()
   if(tab==='text')return edit()
   const rows=data.rows.filter(x=>x.kind===tab).sort((a,b)=>Number(data.alerts.includes(b.id))-Number(data.alerts.includes(a.id)))
   const bar=line(pane);el(bar,'h2',labels[tab])
   if(can(tab+'.write'))btn(bar,({scrim:'Nova scrim',reserve:'Convocar reserva',warning:'Registrar advertência',trial:'Iniciar período'})[tab],()=>edit(),'go')
   if(tab==='trial')el(pane,'small','A Central lembra a equipe no dia anterior e após o prazo. A decisão fica registrada aqui. Alterações de cargo ou acesso continuam no Elenco.')
   if(tab==='reserve')el(pane,'small','Abra a convocação para responder. A liderança vê a resposta nesta aba. Use Atualizar para consultar.')
   if(tab==='scrim')el(pane,'small','Horários de Brasília. Para ponto e alarmes, agende o treino na Agenda. Aqui você pode importar os dados da Agenda e combinar os detalhes.')
   if(!rows.length)el(pane,'p','Nenhum registro disponível.')
   rows.forEach(record)
 }
 async function act(op,params){
   const gen=generation
   const result=await api(op,params)
   if(gen!==generation)return
   await load(result.pushed===false?'Salvo na Central. O push não foi confirmado.':'Salvo ✓')
 }
 function record(r){
   const v=r.body,mine=r.target===me(),a=el(pane,'article','',data.alerts.includes(r.id)?'now':'')
   const update=(op,answer)=>act(op,{id:r.id,rev:r.rev,answer})
   const expired=v.date&&Date.parse(v.date+'T23:59:59-03:00')<Date.now()
   el(a,'h2',tab==='scrim'?v.opponent:who(r.target))
   el(a,'small',(tab==='warning'?'Validade · ':tab==='trial'?'Decidir até · ':'')+date(v.date)+(v.time?' · '+v.time+' BRT':''))
   if(tab==='scrim'){
     el(a,'b',[v.status,v.format,v.server].filter(Boolean).join(' · '))
     if(v.contact)el(a,'p','Contato · '+v.contact)
     if(v.maps)el(a,'p','Mapas · '+v.maps)
   }
   if(tab==='reserve')el(a,'b',v.opponent+' · '+(v.answer||((Date.parse(v.date+'T'+v.time+'-03:00')>Date.now())?'Aguardando resposta':'Encerrada')))
   if(v.note)el(a,'p',v.note)
   if(v.at)el(a,'small',time(v.at))
   if(tab==='warning')el(a,'small',(expired?'Expirada · ':'')+(v.ack?'Ciência confirmada em '+time(v.ack):'Sem confirmação')+' · Registro de '+who(r.actor))
   if(tab==='trial')el(a,'b',v.decision||(expired?'Prazo vencido':data.alerts.includes(r.id)?'Revisão próxima':'Em avaliação'))
   const l=line(a)
   if(tab==='warning'&&mine&&!v.ack)btn(l,'Confirmar ciência',()=>update('ack'),'go')
   if(tab==='reserve'&&mine&&!v.answer&&Date.parse(v.date+'T'+v.time+'-03:00')>Date.now())for(const t of ['Aceito','Recuso'])btn(l,t,()=>update('answer',t))
   if(tab==='reserve'&&can('reserve.write')&&v.answer&&!v.seen)btn(l,'Marcar como vista',()=>update('seen'))
   if(tab==='trial'&&!mine&&!v.decision&&can('trial.decide'))for(const t of ['Efetivar','Encerrar'])btn(l,t,()=>confirm('Registrar a decisão “'+t+'” para '+who(r.target)+'?')&&update('decide',t))
   if(tab==='scrim'){
     if(can('reserve.write'))btn(l,'Convocar reserva',()=>{tab='reserve';edit(null,v)})
     btn(l,'Gerar procura',()=>{tab='text';edit(null,v)})
     if(can('room'))btn(l,'Abrir veto',()=>{tab='room';render();pane.querySelector('[name=away]').value=v.opponent})
   }
   if(can(tab+'.write')&&(tab==='scrim'||tab==='trial'&&!v.decision))btn(l,'Editar',()=>edit(r))
   if(can(tab+'.remove'))btn(l,'Arquivar',()=>confirm('Arquivar este registro?')&&update('remove'),'danger')
 }
 function edit(old,base={}){
   pane.replaceChildren();message('');dlg.scrollTop=0
   const f=el(pane,'form'),v=old?.body||base
   const kind=tab
   el(f,'h2',labels[kind])
   if(['scrim','reserve','text'].includes(kind)){
     const entries=(kind==='reserve'?data.rows.filter(r=>r.kind==='scrim').map(r=>r.body):[]).concat(data.events)
     if(entries.length){
       const pick=input(f,'Preencher a partir de', 'pick','',[['','Selecione um horário'],...entries.map((e,i)=>[''+i,[date(e.date),e.time,e.opponent||e.type].join(' · ')])])
       pick.onchange=()=>{const e=entries[pick.value];if(e)for(const k of ['date','time','opponent','maps','format','server'])if(f.elements[k])f.elements[k].value=e[k]||''}
     }
   }
   if(kind==='reserve'||kind==='warning'||kind==='trial'){
     if(old)el(f,'b',who(old.target))
     else input(f,'Integrante','target','',[['','Selecionar'],...data.people.filter(p=>kind!=='reserve'||p.id!==me()).map(p=>[p.id,p.name])],true)
   }
   const g=pair(f)
   input(g,kind==='warning'?'Validade opcional':kind==='trial'?'Data da decisão':'Data','date',v.date,'date',kind!=='warning')
   if(!['trial','warning'].includes(kind))input(g,'Horário de Brasília','time',v.time,'time',true)
   if(['scrim','reserve'].includes(kind))input(f,'Adversário ou treino','opponent',v.opponent,'text',true)
   if(['scrim','text'].includes(kind)){
     const group=pair(f)
     for(const [key,title] of [['format','Formato'],['server','Servidor'],['maps','Mapas'],['contact','Contato']])input(group,title,key,v[key])
     if(kind==='scrim')input(f,'Situação','status',v.status,['Em negociação','Confirmada','Realizada','Cancelada'])
     else input(f,'Elo ou nível procurado','rank')
   }
   input(f,kind==='warning'?'Motivo visível à integrante':kind==='scrim'?'Regras e observações':kind==='text'?'Informação pública adicional':'Observação para a integrante','note',old?v.note:'','area',kind==='warning')
   if(kind==='text'){
     const out=el(pane,'article')
     submit(f,'Gerar mensagem',v=>{
       out.replaceChildren()
       const text=['☾ Lunar Stars procura treino','✦ '+date(v.date)+' · '+v.time+' BRT',...[['Formato',v.format],['Servidor',v.server],['Nível',v.rank],['Mapas',v.maps],['Contato',v.contact]].filter(x=>x[1]).map(x=>x.join(' · ')),v.note].filter(Boolean).join('\n')
       const area=el(out,'textarea');area.value=text;area.rows=8;area.ariaLabel='Mensagem pronta';copy(out,()=>area.value,'Copiar mensagem');out.scrollIntoView({block:'nearest'})
     })
   }else{
     submit(f,kind==='reserve'?'Enviar convocação':'Salvar',values=>act('save',{id:old?.id,rev:old?.rev,kind,target:values.target,data:values}))
     btn(f,'Cancelar',render)
   }
 }
 function rules(){
   el(pane,'small','Permissões da Central. Dona, Manager e ADM verificadas mantêm o controle. Se houver regras personalizadas, valem as permissões somadas dos cargos configurados. As permissões anteriores de Ponto, Elenco e Tryout continuam independentes.')
   const f=el(pane,'form')
   const role=input(f,'Cargo ou hierarquia','role','',data.roles)
   const fields=el(f,'section')
   const draw=()=>{
     fields.replaceChildren()
     const rule=data.rules.find(r=>r.role===role.value)
     el(fields,'small',rule?'Regra personalizada':'Padrão ativo. Ao salvar, apenas as caixas marcadas serão concedidas por este cargo.')
     for(const k of ['scrim','reserve','warning','trial','room']){
       const b=el(fields,'fieldset');el(b,'legend',labels[k])
       const l=line(b)
       const opts=k==='room'?[['room','Criar sala']]:[[k+'.read','Ver todos'],[k+'.write','Criar e editar'],[k+'.remove','Arquivar']]
       if(k==='trial')opts.push(['trial.decide','Decidir'])
       for(const [key,name] of opts)input(l,name,key,rule?.grants.includes(key),'checkbox')
     }
   }
   role.onchange=draw;draw()
   submit(f,'Salvar permissões',values=>confirm('Aplicar a regra a todas as integrantes desse cargo?')&&act('rule',{role:role.value,grants:Object.keys(values).filter(k=>k!=='role')}))
   btn(f,'Restaurar padrão deste cargo',()=>act('rule',{role:role.value,reset:true}))
 }
 function room(match){
   const a=el(pane,'a','Entrar com código ↗','go');a.href=roomLink;a.target='_blank';a.rel='noopener noreferrer'
   if(!can('room'))return
   const f=el(pane,'form')
   el(f,'h2','Lunar Stars · Sistema de veto')
   const format=input(f,'Formato','format','MD1',[['MD1','MD1 · Mapa único'],['MD3','MD3 · Melhor de três']])
   const hint=el(f,'small')
   format.onchange=()=>hint.textContent=format.value==='MD3'?'Cada equipe bane um mapa e escolhe um. Depois, os vetos continuam até sobrar o desempate. Mínimo de 5 mapas.':'As equipes alternam vetos até restar o mapa da partida.'
   format.onchange()
   if(match)el(f,'b',match.a+' × '+match.b)
   const away=input(f,'Equipe adversária','away',match?.b||'','text',true)
   away.maxLength=match?60:48;away.readOnly=!!match
   el(f,'small','Competitivo · conferido até a atualização 13.11. Ajuste à regra do torneio. Selecione 3, 5, 7 ou mais mapas em quantidade ímpar.')
   const g=el(f,'div','','maps')
   data.names.forEach((n,i)=>{
     const check=input(g,n,n,i<7,'checkbox')
     const img=document.createElement('img')
     img.alt='';img.src='/map-'+n+'.webp';img.loading='lazy'
     img.style.cssText='width:100%;height:74px;object-fit:cover;border-radius:10px;grid-column:1/-1'
     const label=check.parentElement
     label.style.cssText='display:grid;grid-template-columns:1fr auto;cursor:pointer'
     label.prepend(img)
   })
   el(f,'small','Duas horas de validade. A primeira equipe a vetar e os lados iniciais são sorteados pelo servidor.')
   submit(f,'Gerar dois códigos',async values=>{
     const gen=generation
     const r=await api('room',{...(match?{match81:true,home:match.a}:{}),format:values.format,away:values.away,maps:data.names.filter(n=>values[n])})
     if(gen!==generation||!f.isConnected)return
     f.replaceChildren();el(f,'h2','Sala criada · '+time(r.ends))
     el(f,'small','Guarde os códigos agora. Eles aparecem só uma vez e cada um vale para uma aba. Envie apenas o convite correspondente a cada representante.')
     r.codes.forEach((code,i)=>{
       const team=i?values.away:(match?.a||'Lunar Stars'),b=el(f,'article')
       el(b,'b',team);el(b,'code',code);copy(b,'Veto '+values.format+' · '+team+'\n'+roomLink+'\nCódigo da equipe · '+code,'Copiar convite · '+team)
     })
     btn(f,'Ver salas ativas',()=>load());dlg.scrollTop=0
   })
   for(const r of data.rooms){
     const b=el(pane,'article');el(b,'b',r.teams.join(' × '));el(b,'small','Expira em '+time(r.ends))
     el(b,'p',r.series?.length>1?r.series.map(x=>x.map).join(' → '):r.maps.length===1?r.maps[0]+' · Ataque de '+r.teams[r.attack]:r.maps.length+' mapas restantes')
     btn(b,'Encerrar sala',()=>confirm('Encerrar para as duas equipes?')&&act('end',{id:r.id}),'danger')
   }
 }
 $('hubLaunch').onclick=open;$('hubClose').onclick=()=>dlg.close();$('hubReload').onclick=()=>load()
 dlg.onclose=()=>{generation++;owner=data=null;nav.replaceChildren();pane.replaceChildren();check()}
 setInterval(check,90000)
 async function labRequest(body,account=contaAtual){
   if(!account||account!==contaAtual)throw Error('Reabra a Central.')
   const r=await fetch('/api/lab',{method:'POST',headers:headers(account.access_token),body:JSON.stringify(body)})
   const v=await r.json()
   if(account!==contaAtual)throw Error('Sessão alterada.')
   if(!r.ok)throw Error(v.error||'Não foi possível atualizar.')
   return v
 }
 return {check,clear,labRequest}
})()
