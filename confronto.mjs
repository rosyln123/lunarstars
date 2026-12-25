function add(p,t,text=''){const a=document.createElement(t);a.textContent=text;p.append(a);return a}
export const when=x=>x.slice(0,10).split('-').reverse().join('/')+' às '+x.slice(11)
export function room(p,r,btn,act,internal=false){
 const m=r.match,v=r.team||r
 const panel=add(p,'details')
 panel.style.cssText='overflow-wrap:anywhere;margin:10px 0;min-width:0'
 add(panel,'summary','Sala do confronto · '+m.format).style.cursor='pointer'
 panel.dataset.room=r.id
 const hero=add(panel,'div')
 hero.style.cssText='border-radius:18px;background:radial-gradient(ellipse at 90% 0%,#555,transparent 65%),#111;color:white;text-align:center;padding:24px 12px;margin:12px 0'
 const logos=add(hero,'div')
 for(const src of ['/icon-192.png',v.logo]){
  if(src){const img=add(logos,'img');img.src=src;img.style.cssText='height:54px;width:54px;border-radius:50%;margin:6px;object-fit:cover'}
 }
 add(hero,'strong','Lunar Stars × '+v.title)
 add(hero,'div',when(m.date)+' · Brasília')
 add(hero,'div',m.maps.join(' / '))
 add(panel,'p',conditions88(m))
 if(m.rules)add(panel,'p','Regras aceitas · '+m.rules).style.whiteSpace='pre-wrap'
 if(m.room){
  add(panel,'p','Lunar confirmada · '+(m.away?'Adversário confirmado':'Aguardando confirmação do representante para liberar o veto'))
  if(!internal&&!m.away&&Date.parse(m.date+'-03:00')+Number(m.format.slice(-1))*3600000>Date.now())btn(panel,'Confirmar presença',()=>act({op:'confirm',id:r.id}))
  live88(panel,r,btn,act,internal)
  if(m.code&&Date.parse(m.date+'-03:00')+7200000>Date.now()){
   add(panel,'p','Veto · '+m.poolMaps.join(' / '))
   add(panel,'small','Código do seu lado · use no mesmo navegador até o fim')
   add(panel,'div',m.code).style.cssText='font: bold 16px monospace;margin:10px 0'
   btn(panel,'Copiar código',async b=>{await navigator.clipboard.writeText(m.code);if(b)b.textContent='Copiado'})
   const link=add(panel,'a','Abrir veto ↗');link.href='/veto.html';link.target='_blank';link.rel='noopener';link.style.display='inline-block'
  }
 }
 btn(panel,'Baixar card PNG',()=>card(panel,v,m))
}
async function card(panel,v,m){
 const c=document.createElement('canvas');c.width=1200;c.height=960
 const g=c.getContext('2d')
 g.fillStyle='#111';g.fillRect(0,0,1200,960)
 g.strokeStyle='#333';for(let i=0;i<9;i++){g.beginPath();g.ellipse(600,400,660+i*18,240+i*15,-.3,0,7);g.stroke()}
 function text(s,x,y,z,col='white',w=1040){g.fillStyle=col;g.font='bold '+z+'px Arial';g.textAlign='center';g.fillText(s,x,y,w)}
 text('L U N A R    /    S C R I M S',600,90,28)
 text('VS',600,350,65,'#ccc')
 for(const [x,s,src] of [[306,'Lunar Stars','/icon-192.png'],[894,v.title,v.logo]]){
  g.save();g.beginPath();g.arc(x,330,130,0,7);g.clip();g.fillStyle='#333';g.fillRect(x-130,200,260,260)
  text(s.slice(0,2),x,360,78)
  if(src){const im=new Image();im.src=src;try{await im.decode();g.drawImage(im,x-130,200,260,260)}catch{}}
  g.restore();text(s,x,554,58,'white',480)
 }
 text(when(m.date)+' BRT   /   '+m.format,600,690,50)
 text('MAPAS SOLICITADOS',600,794,23,'#aaa')
 text(m.maps.join('   ·   '),600,861,38)
 panel.querySelector('a[download]')?.remove()
 const a=add(panel,'a','Salvar imagem');a.href=c.toDataURL();a.download='Lunar-Scrim.png';a.style.display='block';a.click()
}
export function conditions88(m){
 const allowed=m.permissions||[]
 return (m.training||'Competitivo')+' · '+({MD1:1,MD2:2,MD3:3}[m.format]||1)+' h previstas · '+(!m.permissions?'Divulgação não combinada':allowed.length?'Permitido somente com a aprovação do pedido · '+allowed.join(', '):'Confidencial · sem publicar resultados, gravar ou transmitir')
}
export function slots88(config,date,format,hint){
 function update(){
  const h=Number(format.value.slice(-1))
  hint.textContent='Reserva estimada de '+h+' h. Horário de Brasília.'
  if(!config.limited)return
  const valid=config.byFormat?.[format.value]||config.available
  const before=date.value
  date.replaceChildren(new Option(valid.length?'Selecione':'Sem vagas para este formato',''))
  for(const d of valid)date.add(new Option(when(d),d))
  if(valid.includes(before))date.value=before
 }
 format.addEventListener('change',update);update()
}
function live88(panel,r,btn,act,internal){
 const m=r.match,start=Date.parse(m.date+'-03:00'),now=Date.now()
 const end=start+Number(m.format.slice(-1))*3600000
 if(m.finalMaps)add(panel,'p','Após o veto · '+m.finalMaps.join(' / '))
 add(panel,'strong','Check-in e lobby').style.display='block'
 if(now<start-1800000){add(panel,'p','Disponíveis 30 minutos antes do início. Atualize a sala nesse horário.');return}
 if(now>=end){add(panel,'small','Check-in encerrado.');return}
 const ready=internal?m.readyHome:m.readyAway
 add(panel,'p','Lunar '+(m.readyHome?'pronta':'aguardando')+' · Adversário '+(m.readyAway?'pronto':'aguardando'))
 if(!internal&&!m.away){add(panel,'small','Confirme sua presença para acessar o lobby.');return}
 btn(panel,ready?'Desfazer check-in':'Estamos prontas',()=>act({op:internal?'scrim.ready':'ready',id:r.id,ready:!ready}))
 if(m.lobby){
  add(panel,'p','Lobby do VALORANT · '+m.lobby)
  btn(panel,'Copiar lobby',async b=>{await navigator.clipboard.writeText(m.lobby);b.textContent='Copiado'})
 }else add(panel,'p','Aguardando o código da Lunar.')
 if(internal){
  const input=add(add(panel,'label','Código da partida personalizada'),'input')
  input.maxLength=40;input.value=m.lobby||'';input.autocomplete='off'
  btn(panel,'Compartilhar lobby',()=>{
   if(!input.value.trim())throw Error('Informe o código da partida.')
   return act({op:'scrim.lobby',id:r.id,code:input.value.trim()})
  })
  if(m.lobby)btn(panel,'Retirar código',()=>act({op:'scrim.lobby',id:r.id,code:''}))
 }
 add(panel,'small','Atualize para ver mudanças do outro time.')
}
