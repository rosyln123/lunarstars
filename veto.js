(()=>{
const $=id=>document.getElementById(id),form=$('joinForm'),board=$('board'),message=$('signal')
let code='',secret='',timer,last='',busy=false,selected=''
function el(parent,tag,text,cls=''){
 const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n
}
function draw(r){
 const done=r.maps.length===1,ready=r.ready.every(Boolean),mine=ready&&!done&&r.turn===r.seat
 board.replaceChildren()
 const sides=el(board,'div','','pair')
 r.teams.forEach((team,i)=>{
   const a=el(sides,'article','',r.turn===i&&!done?'now':'')
   el(a,'small',r.seat===i?'SUA EQUIPE':'ADVERSÁRIA')
   el(a,'h2',team)
   el(a,'b',done?(r.attack===i?'Ataque':'Defesa'):r.ready[i]?'Conectada':'Aguardando entrada')
 })
 el(board,'h2',done?'Mapa escolhido · '+r.maps[0]:!ready?'Aguardando a outra representante…':mine?'Sua vez de vetar':'Vez de '+r.teams[r.turn])
 el(board,'small','Primeiro veto e lados definidos por sorteio independente. Expira às '+new Date(r.ends).toLocaleTimeString('pt-BR'))
 if(!done){
   const grid=el(board,'div','','maps')
   for(const map of r.maps){
     const b=el(grid,'button',map,selected===map?'go':'')
     b.disabled=!mine;b.onclick=()=>{selected=map;draw(r)}
   }
   if(mine){
     const send=el(board,'button',selected?'Confirmar veto de '+selected:'Selecione um mapa','go')
     send.disabled=!selected
     send.onclick=()=>{if(!busy)run('ban',{map:selected,step:r.bans.length})}
   }
 }else{
   const copy=el(board,'button','Copiar resultado','go')
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(r.maps[0]+' · Ataque: '+r.teams[r.attack]+' · Defesa: '+r.teams[1-r.attack]);copy.textContent='Copiado ✓'}catch{message.textContent='Selecione o resultado para copiar.'}}
 }
 if(r.bans.length){
   const history=el(board,'article','');el(history,'b','Vetos')
   r.bans.forEach((x,i)=>el(history,'p',(i+1)+'  /  '+r.teams[x.i]+'  ·  '+x.map))
 }
}
async function run(op,extra={}){
 if(busy)return
 clearTimeout(timer);busy=true
 const control=new AbortController(),timeout=setTimeout(()=>control.abort(),12000)
 let next=false
 try{
   const response=await fetch('/api/central',{method:'POST',credentials:'omit',signal:control.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code,secret,...extra})})
   const r=await response.json()
   if(!response.ok){
     if(response.status===409)next=true
     else if([403,404].includes(response.status)){form.hidden=false;board.replaceChildren();last='';selected=''}
     throw Error(r.error||'Tente novamente.')
   }
   try{sessionStorage.setItem('vetoLS',JSON.stringify({code,secret}))}catch{}
   form.hidden=true;message.textContent='';$('again').hidden=true
   const key=JSON.stringify(r)
   if(key!==last){selected='';draw(r);last=key}
   next=r.maps.length>1
 }catch(e){message.textContent=e.name==='AbortError'?'Conexão lenta. Reconecte para conferir o último veto.':e.message;$('again').hidden=!form.hidden?true:next}
 finally{clearTimeout(timeout);busy=false;if(next&&!document.hidden)timer=setTimeout(()=>run('poll'),3500)}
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
