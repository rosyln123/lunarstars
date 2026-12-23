(()=>{
const $=id=>document.getElementById(id),form=$('joinForm'),board=$('board'),message=$('signal')
let queued=null
let code='',secret='',timer,last='',busy=false,selected=''
function el(parent,tag,text,cls=''){
 const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n
}
function art(parent,map){
 const img=el(parent,'img','')
 img.alt='';img.src='/map-'+map+'.webp'
 img.onerror=()=>img.remove()
}
function draw(r){
 const done=r.maps.length===1,ready=r.ready.every(Boolean),mine=ready&&!done&&r.turn===r.seat
 const pick=r.action==='pick',verb=pick?'escolher':'banir',fmt=r.format||'MD1'
 const series=r.series||[{map:r.maps[0],attack:r.attack}]
 $('meta').textContent=fmt+'　·　'+new Date(r.ends).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
 board.replaceChildren()
 const sides=el(board,'div','','pair')
 r.teams.forEach((team,i)=>{
   const a=el(sides,'article','',r.turn===i&&!done&&ready?'active':'')
   el(a,'small',r.seat===i?'SUA EQUIPE':'ADVERSÁRIA')
   el(a,'strong',team)
   el(a,'b',done?(fmt==='MD3'?'Série definida':r.attack===i?'Ataque':'Defesa'):!r.ready[i]?'Aguardando entrada':ready&&r.turn===i?'●  Na vez':'✓  Na sala')
 })
 const layout=el(board,'div','','layout'),stage=el(layout,'div','','stage')
 el(stage,'small',done?'✦  RESULTADO FINAL':!ready?'SALA DE ESPERA':'ETAPA '+(r.bans.length+1)+' DE '+(r.maps.length+r.bans.length-1)+'　/　'+(pick?'ESCOLHA':'VETO'))
 const title=el(stage,'h2',done?(fmt==='MD1'?'Mapa escolhido · '+r.maps[0]:'Ordem da série'):!ready?'Aguardando a outra equipe':mine?'Sua vez de '+verb:r.teams[r.turn]+' vai '+verb)
 title.setAttribute('role','status')
 if(!done){
   el(stage,'p',!ready?'A rodada começa quando as duas representantes entrarem.':mine?(pick?'Escolha o mapa '+(r.bans.length-1)+' da série. Ele será jogado.':'Selecione o mapa que vai sair da disputa e confirme o veto.'):'Acompanhe a seleção. A sala atualiza automaticamente.')
   const grid=el(stage,'div','','maps')
   for(const map of r.maps){
     const b=el(grid,'button','','tile')
     art(b,map);el(b,'strong',map);el(b,'span',mine?(pick?'Escolher mapa':'Banir mapa'):'Disponível')
     b.disabled=!mine;b.setAttribute('aria-pressed','false')
     b.onclick=()=>{
       selected=map
       for(const other of grid.children)other.setAttribute('aria-pressed',String(other===b))
       send.disabled=false;send.textContent=(pick?'Confirmar escolha de ':'Confirmar veto de ')+map
       undo.hidden=false
     }
   }
   let send,undo
   if(mine){
     const actions=el(stage,'div','','actions')
     undo=el(actions,'button','×');undo.hidden=true;undo.setAttribute('aria-label','Cancelar seleção')
     send=el(actions,'button','Selecione um mapa','go');send.disabled=true
     undo.onclick=()=>{selected='';draw(r)}
     send.onclick=()=>{
       if(!selected)return
       if(busy){
         const map=selected
         send.disabled=true;send.textContent='Conferindo turno…'
         queued=()=>{if(send.isConnected&&map===selected)run(pick?'pick':'ban',{map,step:r.bans.length})}
       }else run(pick?'pick':'ban',{map:selected,step:r.bans.length})
     }
   }
 }else{
   const results=el(stage,'div','','series'),lines=[]
   series.forEach(({map,by,attack},i)=>{
     const tile=el(results,'div','','tile')
     art(tile,map)
     el(tile,'span',by!=null?'Escolha de '+r.teams[by]:i===2?'Desempate, se necessário':'Mapa decisivo')
     el(tile,'strong',(i+1)+' · '+map)
     el(tile,'span','Ataque · '+r.teams[attack])
     el(tile,'span','Defesa · '+r.teams[1-attack])
     lines.push((i+1)+' · '+map+' · Ataque: '+r.teams[attack]+' · Defesa: '+r.teams[1-attack])
   })
   const copy=el(stage,'button','Copiar resultado','go')
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(lines.join('\n'));copy.textContent='Copiado ✓'}catch{message.textContent='Selecione o resultado para copiar.'}}
 }
 const history=el(layout,'aside','')
 el(history,'h3','Histórico da sala')
 if(!r.bans.length)el(history,'p','Nenhum mapa definido ainda.')
 r.bans.forEach((x,i)=>{
    const row=el(history,'div','','step '+(x.op||'ban'))
    art(row,x.map)
    const desc=el(row,'div','')
    el(desc,'strong',(i+1)+' · '+x.map)
    el(desc,'small',(x.op==='pick'?'Escolha':'Veto')+' · '+r.teams[x.i])
 })
 el(history,'p',fmt==='MD3'?'Cada equipe bane um mapa e escolhe um. Os vetos seguintes deixam o desempate.':'As equipes alternam vetos. O último mapa será jogado.')
 el(history,'p','A primeira equipe e os lados iniciais de cada mapa são sorteados. A sala expira às '+new Date(r.ends).toLocaleTimeString('pt-BR')+'.')
}
async function run(op,extra={}){
 if(busy)return
 clearTimeout(timer);busy=true
 const action=board.querySelector('.actions .go')
 if(action&&op!=='poll'){board.querySelectorAll('.maps button,.actions button').forEach(b=>b.disabled=true);action.disabled=true;action.textContent='Confirmando…'}
 const control=new AbortController(),timeout=setTimeout(()=>control.abort(),12000)
 let next=false
 try{
   const response=await fetch('/api/central',{method:'POST',credentials:'omit',signal:control.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code,secret,...extra})})
   const r=await response.json()
   if(!response.ok){
     if(response.status===409)next=true
     else if([403,404].includes(response.status)){form.hidden=false;$('meta').textContent='VALORANT';board.replaceChildren();last='';selected=''}
     throw Error(r.error||'Tente novamente.')
   }
   try{sessionStorage.setItem('vetoLS',JSON.stringify({code,secret}))}catch{}
   form.hidden=true;message.textContent='';$('again').hidden=true
   const key=JSON.stringify(r)
   if(key!==last){selected='';draw(r);last=key}
   next=r.maps.length>1
 }catch(e){message.textContent=e.name==='AbortError'?'Conexão lenta. Reconecte para conferir o último veto.':e.message;$('again').hidden=!form.hidden?true:next}
 finally{clearTimeout(timeout);busy=false;if(action?.isConnected&&op!=='poll'){board.querySelectorAll('.maps button,.actions button').forEach(b=>b.disabled=false);action.textContent='Tentar novamente · '+selected}
   if(next&&!document.hidden)timer=setTimeout(()=>run('poll'),3500)
   const pending=queued;queued=null
   if(pending)pending()
 }
}
form.onsubmit=e=>{
 e.preventDefault();if(busy)return
 code=$('code').value.replace(/[\s-]/g,'').toUpperCase()
 if(!/^[A-F0-9]{16}$/.test(code)){message.textContent='Digite os 16 caracteres do código.';return}
 secret=secret||crypto.randomUUID()
 run('join')
}
$('again').onclick=()=>run('poll')
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else if(form.hidden)run('poll')})
try{const old=JSON.parse(sessionStorage.getItem('vetoLS'));if(old?.code){secret=old.secret;$('code').value=old.code;form.requestSubmit()}}catch{}
})()
