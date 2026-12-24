'use strict'
const $=id=>document.getElementById(id),board=$('board'),c=board.getContext('2d'),atlas=new Image(),mobile=matchMedia('(max-width:850px),(max-height:650px)')
const colors=['#bc9bff','#72e0d0','#9094ff','#f5ca70','#6abcf9']
const clamp=(v,min=0,max=1000)=>Math.min(max,Math.max(min,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const create=(par,tag,text)=>{let n=document.createElement(tag);if(text!=null)n.textContent=text;par.append(n);return n}
const button=(par,text,fn)=>{let el=create(par,'button',text);el.onclick=fn;return el}
const bind=(id,fn)=>$(id).onclick=fn
const fmt=t=>'0'+Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
let maps,agents,img,d,slot=2,skill=1,tool='select',selected=null,t=0,playing=false,last=0,zoom=1,rotation=1,pan={x:0,y:0},W,H,S,C,drag,frame,timer,undo=[],redo=[],meta={},dirty=false,busy=false,readBusy=false,version=0
const layers={Rotas:true,Habilidades:true,Textos:true,Chamadas:false},tools={}
const tell=msg=>{clearTimeout(timer);$('notice').hidden=false;$('notice').textContent=msg;timer=setTimeout(()=>$('notice').hidden=true,3800)}
const api=body=>window.frameElement?.connect?window.frameElement.connect(body):Promise.reject(Error('Entre pelo menu Comps da Lunar para salvar.'))
// Presets by agent. Radius or length in metres and visible duration in seconds.
const presets={
  "Gekko": "a12/5 o7/3 o6/4 a12/6",
  "Fade": "o7/5 o27/2 a14/5 r38/9",
  "Breach": "o4/2 r35/4 r10/3 r32/6",
  "Deadlock": "o5/4 w10/30 o7/5 a23/7",
  "Tejo": "o5/3 o4/3 r32/6 a14/6",
  "Raze": "o4/2 o6/3 a12/5 o6/2",
  "Chamber": "o13/30 o6/20 p p",
  "KAY/O": "o4/4 p o15/8 o42/12",
  "Skye": "a15/6 a16/3 o18/5 p",
  "Cypher": "o4/7 f20/30 w9/30 p",
  "Sova": "o5/2 o29/4 a15/7 r66/6",
  "Miks": "o6/5 o5/12 p r30/6",
  "Killjoy": "o5/4 o6/30 f26/30 o32/13",
  "Harbor": "w35/15 o6/5 o5/15 o21/9",
  "Vyse": "w9/25 p o6/8 o27/8",
  "Viper": "o5/15 w55/15 o5/6 o16/30",
  "Hush": "p a12/2 o5/6 o8/5",
  "Phoenix": "w21/8 o5/4 p p",
  "Veto": "o6/15 p p o6/4",
  "Astra": "o5/2 o5/15 o5/3 w80/21",
  "Brimstone": "o6/12 o5/7 o5/19 o9/3",
  "Iso": "r30/5 r32/8 p w15/5",
  "Clove": "p o5/14 p o6/5",
  "Neon": "a12/2 o5/3 w47/5 p",
  "Yoru": "a15/7 p p p",
  "Waylay": "p o6/4 a12/2 r35/8",
  "Sage": "o5/7 p b10/30 p",
  "Reyna": "p p o6/3 p",
  "Omen": "r32/3 o4/15 p p",
  "Jett": "p a12/1 o4/3 p"
}
function preset(name,i){
 const [shape,duration]=presets[name].split(' ')[i].split('/')
 return {shape:shape[0],size:(+shape.slice(1)||2)*maps[d.map][0],duration:+duration||2}
}
function initialAngle(map){
 return map==='Icebox'?3:['Ascent','Split','Abyss','Corrode','Haven'].includes(map)?1:0
}
function fresh(map='Ascent',side='Ataque'){
 const spawn=maps[map][1].find(p=>p[1]?.includes(side==='Ataque'?'Atacante':'Defensor')||p[0].includes(side==='Ataque'?'Atacante':'Defensor'))
 const vertical=initialAngle(map)%2===0
 let x=spawn?.[2]??(vertical?500:side==='Ataque'?800:200),y=spawn?.[3]??(vertical?side==='Ataque'?850:150:500)
 return {map,side,title:'Nova estratégia',team:['Jett','Sova','Omen','Killjoy','KAY/O'].map((name,i)=>({name,path:[{x:vertical?clamp(x,190,810)+(i-2)*86:clamp(x,60,940),y:vertical?clamp(y,60,940):clamp(y,190,810)+(i-2)*86,t:0}]})),marks:[]}
}
function icon(parent,name,j=0){
 const n=create(parent,'span');n.className='icon'
 n.style.backgroundImage='url("t-icons.webp")'
 n.style.backgroundPosition=j*25+'% '+agents[name][0]*100/29+'%'
 return n
}
function request(){if(!frame&&!playing)frame=requestAnimationFrame(()=>{frame=0;draw()})}
function load(){
 const next=img=new Image()
 next.onload=request;next.onerror=()=>tell('Não foi possível carregar o mapa. Reabra a prancheta.')
 next.src='/t-'+d.map+'.png'
}
function transform(){
 const narrow=W<580&&mobile.matches&&H>W*.7
 S=Math.min(W-(narrow?0:68),H-(narrow?84:0))/1000*zoom
 C={x:W/2+pan.x,y:H/2+pan.y}
}
function project(p){
 let x=p.x-500,y=p.y-500
 for(let i=0;i<rotation;i++)[x,y]=[-y,x]
 return {x:C.x+x*S,y:C.y+y*S}
}
function pos(e){
 const r=board.getBoundingClientRect()
 let x=(e.clientX-r.left-C.x)/S,y=(e.clientY-r.top-C.y)/S
 for(let i=0;i<rotation;i++)[x,y]=[y,-x]
 return {x:clamp(x+500),y:clamp(y+500)}
}
function at(p){
 const i=p.path.findIndex(k=>k.t>t)
 if(i<1)return p.path.at(-1)
 const a=p.path[i-1],b=p.path[i],r=(t-a.t)/(b.t-a.t)
 return {x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r}
}
function disc(p,r,fill,stroke){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2)
 c.fillStyle=fill;c.fill()
 if(stroke){c.strokeStyle=stroke;c.stroke()}
}
function line(points,color,arrow=false,dash=false){
 if(points.length<2)return
 c.beginPath();c.moveTo(points[0].x,points[0].y)
 for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y)
 c.strokeStyle=color;c.setLineDash(dash?[6,5]:[]);c.stroke();c.setLineDash([])
 if(arrow){
  const a=points.at(-2),b=points.at(-1)
  c.save();c.translate(b.x,b.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x))
  c.fillStyle=color;c.beginPath();c.moveTo(1,0);c.lineTo(-10,-5);c.lineTo(-10,5);c.fill();c.restore()
 }
}
function label(p,text,color='#fff',size=13){
 c.font='bold '+size+'px system-ui';c.lineWidth=3;c.strokeStyle='#100f19';c.strokeText(text,p.x,p.y);c.fillStyle=color;c.fillText(text,p.x,p.y);c.lineWidth=2
}
function portrait(p,name,r,j=0){
 if(!atlas.naturalWidth)return
 c.save();c.beginPath();c.arc(p.x,p.y,r,0,2*Math.PI);c.clip()
 c.drawImage(atlas,j*96,agents[name][0]*96,96,96,p.x-r,p.y-r,2*r,2*r);c.restore()
}
function visible(m){return t>=m.t&&t<=m.end&&layers[m.type==='skill'?'Habilidades':m.type==='text'?'Textos':'Rotas']}
function mark(m){
 const p=project(m),l=m.size*S,col=m.color,name=d.team[m.slot].name
 if(m.type==='skill'){
  const shape=preset(name,m.skill).shape
  c.save();c.translate(p.x,p.y);c.rotate(m.angle+rotation*Math.PI/2)
  c.strokeStyle=col;c.fillStyle=col+'55'
  if(shape==='o')disc({x:0,y:0},l,col+'50',col)
  if(shape==='a')line([{x:0,y:0},{x:l,y:0}],col,true,true)
  if(shape==='w'||shape==='b'||shape==='r'){
   const h=shape==='r'?Math.max(15,l*.32):shape==='b'?10:5
   c.fillRect(0,-h/2,l,h);c.strokeRect(0,-h/2,l,h)
   if(shape==='b')for(let i=1;i<4;i++)c.strokeRect(i*l/4,-5,1,10)
   if(shape==='r')line([{x:0,y:0},{x:l,y:0}],col,true,true)
  }
  if(shape==='f'){c.beginPath();c.moveTo(0,0);c.arc(0,0,l,-1.18,1.18);c.closePath();c.fill();c.stroke()}
  c.restore()
  const badge=shape==='o'?clamp(l*.55,6,11):11;disc(p,badge,'#17151f',col);portrait(p,name,badge-1,m.skill+1)
 }else if(m.type==='circle')disc(p,l,col+'40',col)
 else if(m.type==='text')label(p,m.label,col,15)
 else if(['spike','enemy'].includes(m.type)){disc(p,12,m.type==='spike'?'#ffd285':'#ff687d','#211b24');label(p,m.type==='spike'?'◆':'×')}
 else line([p,...m.points.map(project)],col,m.type==='arrow')
 if(m===selected&&!playing){c.setLineDash([3,3]);disc(p,17,'transparent','#fff');c.setLineDash([])}
}
function draw(){
 if(!d||!W)return
 transform()
 c.clearRect(0,0,W,H);c.lineWidth=2;c.lineCap='round';c.lineJoin='round';c.textAlign='center';c.textBaseline='middle'
 if(img?.naturalWidth){
  c.save();c.translate(C.x,C.y);c.rotate(rotation*Math.PI/2);c.globalAlpha=.87
  c.drawImage(img,-500*S,-500*S,1000*S,1000*S);c.restore()
 }
 for(const [n,area,x,y] of maps[d.map][1]){
  if(n==='Ponto')label(project({x,y}),area,'#fff1bc',20)
  else if(layers.Chamadas&&(zoom>=1.45||n==='Principal'||n==='Pátio'))label(project({x,y}),n,undefined,11)
 }
 if(layers.Rotas)d.team.forEach((p,i)=>{
  const pts=p.path.map(project);line(pts,colors[i],true,true)
  if(i===slot&&!playing)for(const q of pts)disc(q,4,colors[i],'#13111c')
 })
 d.marks.filter(visible).forEach(mark)
 d.team.forEach((a,i)=>{
  const p=project(at(a)),r=W<520?clamp(39*S,9,13):17
  if(i===slot)disc(p,r+4,'#ffffff35','#fff')
  disc(p,r,'#1b1529',colors[i]);portrait(p,a.name,r-1)
 })
 $('stamp').textContent=fmt(t)+' / 01:40';$('scrub').value=t
 if($('needle'))$('needle').style.left='calc('+t+'% + '+98*(1-t/100)+'px)'
}
let playbackFrame
function pause(){playing=false;cancelAnimationFrame(playbackFrame);$('play').classList.remove('running')}
function tick(now){
 if(!playing)return
 t=Math.min(100,t+(now-last)*parseFloat($('speed').value)/1000);last=now;draw()
 if(t<100)playbackFrame=requestAnimationFrame(tick);else pause()
}
function seek(time){pause();t=clamp(Math.round(time*10)/10,0,100);request()}
function snapshot(){
 if(tool==='skill'&&!d.team[slot])return
 undo.push(JSON.stringify(d));if(undo.length>35)undo.shift()
 redo=[];changed()
}
function changed(){dirty=true;version++;$('status').textContent='Alterações locais';request()}
function restore(from,to){
 if(!from.length)return
 pause();to.push(JSON.stringify(d));d=JSON.parse(from.pop());selected=null;changed();render()
}
function mode(key){
 tool=key
 for(const k in tools)tools[k].classList.toggle('on',k===key)
 $('tip').textContent=({select:'Arraste agentes e marcações. Avance o tempo e mova o agente para criar uma rota.',route:'Escolha um instante e toque no destino do agente. Cada toque no mesmo instante substitui a posição.',skill:agents[d.team[slot].name][2][skill][0]+' · Toque para posicionar ou arraste para ajustar a direção e o alcance.',pan:'Arraste o mapa. Use + e − para ajustar o zoom.',erase:'Toque no centro de uma marcação para apagar.',text:'Toque no mapa para escrever.',enemy:'Toque para marcar a posição adversária.',spike:'Toque para posicionar a Spike.'})[key]||'Arraste no mapa para desenhar.'
 request()
}
function keyframe(p,point){
 const time=Math.round(t*10)/10
 p.path=p.path.filter(k=>k.t!==time);p.path.push({...point,t:time});p.path.sort((a,b)=>a.t-b.t)
}
function controls(){
 const host=$('props');host.replaceChildren()
 const m=selected
 if(m){
  const field=(key,label,min,max,step=1)=>{
   let row=create(host,'label',label),el=create(row,'input')
   el.type='number';el.min=min;el.max=max;el.step=step
   const factor=key==='size'?maps[d.map][0]:key==='angle'?Math.PI/180:1
   el.value=+(m[key]/factor).toFixed(1)
   el.onchange=()=>{snapshot();m[key]=clamp(+el.value,min,max)*factor;if(m.end<m.t)m.end=m.t;controls();tracks()}
  }
  create(host,'strong',m.type==='skill'?agents[d.team[m.slot].name][2][m.skill][0]:'Marcação')
  field('t','Início (s)',0,100,.1);field('end','Fim (s)',m.t,150,.1)
  if(['skill','circle'].includes(m.type))field('size','Raio ou extensão (m)',.2,Math.floor(800/maps[d.map][0]),.1)
  if(m.type==='skill')field('angle','Direção (°)',-180,180)
  button(host,'Excluir marcação',()=>{snapshot();d.marks.splice(d.marks.indexOf(m),1);selected=null;render()})
  create(host,'hr')
 }else if(d.team[slot].path.length>1){
  const p=d.team[slot]
  for(const k of p.path.slice(1)){
   const row=create(host,'div');row.className='row'
   button(row,'Posição · '+fmt(k.t),()=>seek(k.t))
   button(row,'×',()=>{snapshot();p.path.splice(p.path.indexOf(k),1);render()})
  }
 }
}
function inspector(){
 const p=d.team[slot],a=agents[p.name],team=$('team'),who=$('who'),list=$('skills')
 team.replaceChildren();who.replaceChildren();list.replaceChildren()
 d.team.forEach((person,i)=>{
  let el=button(team,'',()=>{slot=i;selected=null;mode('select');inspector()})
  icon(el,person.name);create(el,'span',person.name);el.classList.toggle('on',slot===i)
 })
 icon(who,p.name)
 const col=create(who,'div');col.className='grow'
 const select=create(col,'select');select.ariaLabel='Trocar agente'
 for(const n of Object.keys(agents).sort())if(n===p.name||!d.team.some(o=>o.name===n))select.add(new Option(n,n,false,n===p.name))
 create(col,'small',a[1])
 select.onchange=()=>{
  if(d.marks.some(m=>m.slot===slot&&m.type==='skill')&&!confirm('Remover as habilidades deste agente e manter a rota?')){select.value=p.name;return}
  snapshot();p.name=select.value;d.marks=d.marks.filter(m=>m.slot!==slot||m.type!=='skill');selected=null;mode('select');render()
 }
 a[2].forEach(([name,key,desc],i)=>{
  let el=button(list,'',()=>{skill=i;selected=null;mode('skill');inspector();hideDrawer()})
  icon(el,p.name,i+1);create(el,'span',name).className='grow';create(el,'small',key)
  el.title=desc;el.classList.toggle('on',tool==='skill'&&skill===i)
 })
 $('desc').textContent=tool==='skill'?a[2][skill][2]:''
 controls()
}
function tracks(){
 const root=$('tracks');root.replaceChildren()
 d.team.forEach((p,i)=>{
  const row=create(root,'div');row.className='track'
  const tag=create(row,'div');icon(tag,p.name);create(tag,'span',p.name)
  const rail=create(row,'div');rail.className='rail'
  rail.onclick=e=>{const r=rail.getBoundingClientRect();slot=i;seek((e.clientX-r.left)/r.width*100);selected=null;mode('select');inspector()}
  function clip(start,end,key,m){
   const el=create(rail,'span',key);el.className='clip'
   el.style.cssText='left:'+start+'%;width:'+Math.min(100-start,end-start)+'%;background:'+colors[i]+(m?'88':'33')+';border:1px solid '+colors[i]
   if(m){el.title=agents[p.name][2][m.skill][0];el.onclick=e=>{e.stopPropagation();slot=i;seek(start);selected=m;mode('select');inspector();showDrawer()}}
  }
  if(p.path.length>1)clip(0,p.path.at(-1).t,'→')
  d.marks.filter(m=>m.slot===i&&m.type==='skill').forEach(m=>clip(m.t,m.end,agents[p.name][2][m.skill][1],m))
 })
 create(root,'div').id='needle';request()
}
function render(){
 $('map').value=d.map;$('side').value=d.side;$('title').value=d.title
 if(!img||!img.src.endsWith('/t-'+d.map+'.png'))load()
 inspector();tracks();mode(tool)
}
function hideDrawer(){document.querySelector('aside').classList.remove('open')}
function showDrawer(){if(mobile.matches){document.querySelector('aside').classList.add('open');$('close').hidden=false}}
function pick(e){
 if(drag||!d)return
 pause();board.setPointerCapture(e.pointerId)
 let point=pos(e),hit=[...d.marks].reverse().find(m=>visible(m)&&dist(point,m)*S<=19)
 drag={id:e.pointerId,point,x:e.clientX,y:e.clientY,pan:{...pan},kind:tool}
 if(tool==='pan')return
 selected=null
 if(tool==='erase'){
  if(hit){snapshot();d.marks.splice(d.marks.indexOf(hit),1)}
  drag=null;render();return
 }
 if(tool==='select'){
  const near=d.team.map(p=>dist(at(p),point)*S),min=Math.min(...near),i=min<=21?near.indexOf(min):-1
  if(i>=0){slot=i;drag.person=d.team[i]}
  else if(hit){selected=hit;slot=hit.slot;drag.hit=hit;drag.orig=structuredClone(hit)}
  else drag.kind='pan'
  inspector();request();return
 }
 if(tool==='route'){t=Math.round(t*10)/10;snapshot();keyframe(d.team[slot],point);drag=null;render();return}
 if(d.marks.length>=250){drag=null;return tell('Limite de marcações atingido.')}
 t=Math.round(t*10)/10;const mark={...point,slot,type:tool,t,points:[],angle:-rotation*Math.PI/2,end:100,size:32,color:$('color').value}
 if(tool==='text'){
  const text=prompt('Texto no mapa')?.trim()
  if(!text){drag=null;return}
  mark.label=text.slice(0,90)
 }
 if(tool==='skill'){
  const spec=preset(d.team[slot].name,skill)
  Object.assign(mark,{skill,size:spec.size,end:Math.min(150,t+spec.duration),color:colors[slot]})
 }
 snapshot()
 if(tool==='spike')d.marks=d.marks.filter(m=>m.type!=='spike')
 if(tool==='arrow')mark.points.push({...point})
 d.marks.push(mark);selected=drag.fresh=mark
 if(tool==='text'){drag=null;mode('select');render()}
}
function move(e){
 if(!drag||drag.id!==e.pointerId)return
 const p=pos(e),a=drag.point,x=e.clientX-drag.x,y=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(x,y)<3)return
 if(drag.kind==='pan'){
  pan={x:clamp(drag.pan.x+x,-S*500,S*500),y:clamp(drag.pan.y+y,-S*500,S*500)}
 }else if(drag.person||drag.hit){
  if(!drag.moved){t=Math.round(t*10)/10;snapshot()}
  if(drag.person)keyframe(drag.person,p)
  else{
   const translate=q=>({x:clamp(q.x+p.x-a.x),y:clamp(q.y+p.y-a.y)})
   Object.assign(drag.hit,translate(drag.orig),{points:drag.orig.points.map(translate)})
  }
 }else if(drag.fresh){
  const m=drag.fresh
  if(m.type==='pen'&&dist(p,m.points.at(-1)||a)*S>2&&m.points.length<400)m.points.push(p)
  if(m.type==='arrow')m.points=[p]
  if(['circle','skill'].includes(m.type)){
   m.size=clamp(dist(p,a),1,800);m.angle=Math.atan2(p.y-a.y,p.x-a.x)
  }
 }
 drag.moved=true;request()
}
function finish(e){
 if(!drag||drag.id!==e.pointerId)return
 if(drag.hit&&!drag.moved){showDrawer();$('props').scrollIntoView({block:'nearest'})}
 if(drag.fresh&&tool!=='pen')mode('select')
 drag=null;tracks();inspector()
}
function resetView(){pan={x:0,y:0};setZoom(1)}
function setZoom(z){zoom=clamp(z,.7,4);$('scale').textContent=Math.round(zoom*100)+'%';request()}
function replace(doc,record={}){
 pause();d=doc;meta=record;dirty=false;version++;undo=[];redo=[];slot=2;selected=null;t=0;rotation=initialAngle(d.map);resetView();mode('select')
 $('status').textContent=meta.id?(meta.mine?'Salva':'Da equipe'):'Rascunho'
 render()
}
function leave(){return !busy&&(!dirty||confirm('Descartar alterações não salvas?'))}
async function save(mode=meta.mode||'private',copy=false){
 if(busy||drag)return
 if(!copy&&!meta.mine&&meta.mode==='view'){copy=true;mode='private'}
 if(!d.title.trim())return tell('Dê um nome à estratégia.')
 busy=true
 try{
  const stamp=version
  meta=await api({op:'save',id:copy?undefined:meta.id,rev:meta.rev,doc:d,mode})
  dirty=version!==stamp
  $('status').textContent=dirty?'Alterações locais':mode==='private'?'Privada':'Compartilhada'
  $('modal').close();tell(mode==='private'?'Estratégia salva na sua biblioteca.':'Salva na biblioteca da equipe.')
 }catch(err){$('modal').close();tell(err.message)}finally{busy=false}
}
function dialog(title,info){
 pause();$('modal').querySelector('h3').textContent=title;$('info').textContent=info
 $('list').replaceChildren();$('modal').showModal();return $('list')
}
async function library(){
 const list=dialog('Biblioteca','Abra uma estratégia ou crie uma nova.')
 button(list,'＋ Nova estratégia',()=>{if(leave()){replace(fresh(d.map,d.side));$('modal').close()}})
 button(list,'Salvar cópia privada',()=>save('private',true))
 try{
  const rows=await api({op:'list'})
  for(const r of rows)button(list,r.title+' · '+r.map+'  /  '+(r.mine?'Minha':'Equipe')+' · '+({private:'Privada',edit:'Colaborativa',view:'Leitura'})[r.mode],async()=>{
   if(!leave())return
   try{const {doc,...record}=await api({op:'read',id:r.id});replace(doc,record);$('modal').close()}
   catch(e){$('info').textContent=e.message}
  })
 }catch(e){$('info').textContent=e.message}
}
async function sync(){
 if(!meta.id||meta.mode==='private'||busy||readBusy||dirty||drag||playing||document.hidden||$('modal').open||document.activeElement?.matches('input,select'))return
 const old=meta,stamp=version
 readBusy=true
 try{
  const {doc,...r}=await api({op:'read',id:meta.id,rev:meta.rev})
  if(doc&&meta===old&&stamp===version&&!busy&&!dirty&&!playing&&!drag){
   meta=r;d=doc;selected=null;undo=[];redo=[];mode('select');render();tell('Estratégia atualizada pela equipe.')
  }
 }catch(e){if(meta===old){$('status').textContent='Sincronização pausada';if(!old.mine&&old===meta&&e.message==='Estratégia indisponível.')replace(fresh())}}
 finally{readBusy=false}
}
async function init(){
 ;[maps,agents]=await (await fetch('/t-data.json')).json()
 atlas.src='/t-icons.webp';atlas.onload=request
 for(const n of Object.keys(maps).sort())$('map').add(new Option(n,n))
 for(const [key,symbol,title] of [['select','↖','Selecionar e mover'],['pan','✥','Mover mapa'],['pen','✎','Desenho livre'],['arrow','↗','Seta'],['circle','○','Área'],['text','T','Texto'],['enemy','×','Adversário'],['spike','◆','Spike'],['erase','⌫','Apagar']]){
  const b=tools[key]=button($('tools'),symbol,()=>{mode(key);selected=null;inspector()})
  b.title=title;b.ariaLabel=title
  const paths={select:'M4 3L20 13L13 14L10 21Z',pan:'M12 2V22M2 12H22M8 6L12 2L16 6M8 18L12 22L16 18M6 8L2 12L6 16M18 8L22 12L18 16',arrow:'M4 20L19 5M7 5H19V17',pen:'M3 21L8 20L21 7L17 3L4 16Z M14 6L18 10',erase:'M10 20L3 13L14 2L21 9L10 20H21 M8 8L15 15',circle:'M3 12a9 9 0 1 1 18 0a9 9 0 1 1 -18 0',spike:'M12 2L21 12L12 22L3 12Z M12 8V16'}
  if(paths[key])b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" style="display:block;margin:auto"><path d="'+paths[key]+'"/></svg>'
 }
 const color=create($('tools'),'input');color.id='color';color.type='color';color.value='#bc98ff';color.title='Cor de desenho'
 for(const k in layers){
  const row=create($('layers'),'label'),el=create(row,'input');el.type='checkbox';el.checked=layers[k];create(row,'span',k)
  el.onchange=()=>{layers[k]=el.checked;request()}
 }
 const obs=new ResizeObserver(()=>{
  W=board.clientWidth;H=board.clientHeight
  const r=Math.min(2,devicePixelRatio)
  board.width=W*r;board.height=H*r;c.setTransform(r,0,0,r,0,0);request()
 })
 obs.observe(board)
 board.onpointerdown=pick;board.onpointermove=move;board.onpointerup=board.onpointercancel=board.onlostpointercapture=finish
 board.onwheel=e=>{e.preventDefault();setZoom(zoom*(e.deltaY>0?.9:1.1))}
 bind('more',()=>setZoom(zoom*1.2));bind('less',()=>setZoom(zoom/1.2));bind('fit',resetView)
 bind('rotate',()=>{rotation=(rotation+1)%4;resetView()})
 bind('focus',()=>{document.body.classList.toggle('focus');hideDrawer()})
 bind('exit',()=>{if(leave()){if(window.frameElement)window.frameElement.remove();else location.href='/'}})
 bind('drawer',()=>{document.body.classList.remove('focus');showDrawer()});bind('close',hideDrawer)
 bind('undo',()=>restore(undo,redo));bind('redo',()=>restore(redo,undo))
 bind('start',()=>seek(0));bind('play',()=>{
  if(playing)return pause()
  if(t>=100)t=0
  playing=true;last=performance.now();$('play').classList.add('running');playbackFrame=requestAnimationFrame(tick)
 })
 $('scrub').oninput=e=>seek(+e.target.value)
 bind('stamp',()=>$('time').classList.toggle('expand'))
 bind('add',()=>{pause();mode('route');selected=null;inspector()})
 $('map').onchange=e=>{
  if((d.marks.length||d.team.some(a=>a.path.length>1))&&!confirm('Limpar rotas e marcações para trocar de mapa?'))return e.target.value=d.map
  snapshot();const next=fresh(e.target.value,d.side);next.team.forEach((a,i)=>a.name=d.team[i].name)
  d={...next,title:d.title};selected=null;rotation=initialAngle(d.map);seek(0);resetView();render()
 }
 $('side').onchange=e=>{
  snapshot()
  const clean=JSON.stringify(d.team.map(a=>a.path))===JSON.stringify(fresh(d.map,d.side).team.map(a=>a.path))
  d.side=e.target.value
  if(clean){const next=fresh(d.map,d.side);d.team.forEach((p,i)=>p.path=next.team[i].path)}
  render()
 }
 $('title').oninput=e=>{d.title=e.target.value;changed()}
 bind('save',()=>save());bind('library',library);bind('dismiss',()=>$('modal').close())
 bind('share',()=>{
  const list=dialog('Compartilhar','A equipe acessa pela Biblioteca. Salve as alterações para sincronizar. Apenas perfis aprovados, exceto Tryouts.')
  if(!meta.id||meta.mine){
   button(list,'Somente eu',()=>save('private'))
   button(list,'Equipe pode visualizar',()=>save('view'))
   button(list,'Equipe pode editar',()=>save('edit'))
  }else button(list,'Salvar uma cópia privada',()=>save('private',true))
  button(list,'Baixar PNG',()=>{$('modal').close();$('export').click()})
 })
 bind('export',()=>{
  pause();draw()
  const paper=document.createElement('canvas');paper.width=board.width;paper.height=board.height+70
  const ctx=paper.getContext('2d');ctx.fillStyle='#121019';ctx.fillRect(0,0,paper.width,paper.height);ctx.drawImage(board,0,70)
  ctx.fillStyle='white';ctx.font='bold 20px system-ui';ctx.fillText(d.title,14,27,paper.width-28)
  ctx.font='15px system-ui';ctx.fillText('Lunar Tactics   /   '+d.map+' · '+d.side+'   /   '+fmt(t),14,53,paper.width-28)
  paper.toBlob(b=>{if(!b)return tell('Não foi possível exportar.');const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='Lunar-'+d.map+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)})
 })
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open){hideDrawer();document.body.classList.remove('focus');mode('select')}})
 addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 replace(fresh());setInterval(sync,12000)
}
init().catch(()=>tell('Falha ao abrir os mapas. Recarregue a prancheta.'))
