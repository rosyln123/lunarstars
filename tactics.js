'use strict'
const $=id=>document.getElementById(id),board=$('board'),c=board.getContext('2d'),atlas=new Image(),mobile=matchMedia('(max-width:850px),(max-height:650px)')
const colors=['#6ce6ff','#7bb6ff','#5fe1ce','#93c9ff','#68d0ff','#ff738a','#ff967c','#ff7980','#ffac8e','#ff8aab']
const clamp=(v,min=0,max=1000)=>Math.min(max,Math.max(min,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const create=(par,tag,text)=>{let n=document.createElement(tag);if(text!=null)n.textContent=text;par.append(n);return n}
const button=(par,text,fn)=>{let el=create(par,'button',text);el.onclick=fn;return el}
const bind=(id,fn)=>$(id).onclick=fn
const fmt=t=>'0'+Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
let maps,agents,img,d,slot=2,skill=1,tool='select',selected=null,t=0,playing=false,last=0,zoom=1,rotation=1,pan={x:0,y:0},W,H,S,C,drag,frame,timer,undo=[],redo=[],meta={},dirty=false,busy=false,readBusy=false,version=0
const layers={Rotas:true,Habilidades:true,'Mostrar área':true,Textos:true,Chamadas:false,Intervalos:true},tools={}
const tell=msg=>{clearTimeout(timer);$('notice').hidden=false;$('notice').textContent=msg;timer=setTimeout(()=>$('notice').hidden=true,3800)}
const api=body=>window.frameElement?.connect?window.frameElement.connect(body):Promise.reject(Error('Entre pelo menu Comps da Lunar para salvar.'))
// Geometry in metres, duration in seconds. Keys follow the packaged catalog.
const presets={
 Gekko:'a12/5 o7/3 o6/4 a12/6',Fade:'o7/5 o27/1.5 a14/2.5 r38/8',Breach:'o4/2.25 r35/2.5 r10/3 r32/4',
 Deadlock:'r10/4 cross7/30 o8/5 a23/7',Tejo:'o5/3 o4/2.5 r32/6 o16/2',Raze:'o4/2 o5.5/3 a12/5 o6/2',
 Chamber:'o18/30 o6/20 p p','KAY/O':'o4/4 p/2.25 o15/8 o42/12',Skye:'a15/6 a16/3 o18/5 p',
 Cypher:'o4/7 f20/30 wire15/30 p/4',Sova:'o5/2 o29/3 a15/7 r66/6',Miks:'o6/5 o5/12 p r30/6',
 Killjoy:'o5/5 o6/30 f40/30 o32.5/13',Harbor:'curve60/15 o6/5 o5/19.25 r38/9',Vyse:'w9/25 p o6/8 o28/8',
 Viper:'o5/12 w55/12 o5/6.5 o16/30',Hush:'p a12/2 p o8/5',Phoenix:'w21/8 o5/4 p/1.5 p/10',
 Veto:'o6/15 o30/30 p o6/4',Astra:'o5/2.5 o5/15 o5/3 w80/21',Brimstone:'o6/12 o5/7 o5/19.25 o9/3',
 Iso:'r30/5 r36/8 p w15/5',Clove:'p o5/14 p o6/5',Neon:'a12/2 o5/2.5 pair47/5 p',
 Yoru:'a15/7 p/1.75 a20/20 p/10',Waylay:'p o6/3 a12/2 r35/6',Sage:'o5/7 p b10/30 p',
 Reyna:'p p o6/3 p',Omen:'r25/1.25 o4/15 p p',Jett:'p a12/1 o4/2.5 p'
}
// Sources identify the documented parameter only. Other values are planning estimates.
const notes={
 'Breach1':['12-00','largura 8 m'],'Breach3':['11-08','largura 18 m'],'Fade3':['11-08','largura 20 m'],
 'Fade1':['11-08','ativa 1,5 s'],'Raze1':['7-09','explosão inicial 5,5 m'],
 'Deadlock2':['7-10','raio 8 m'],'Chamber0':['9-05','raio 18 m'],'Chamber1':['11-04','restrição de distância removida'],
 'Tejo0':['10-09','lançamento 45 m'],'Tejo3':['12-00','pulso 16 m'],
 'Killjoy2':['8-0','abertura 100°'],'Killjoy0':['13-00','duração 5 s'],
 'Harbor0':['12-02','limite 60 m'],'Harbor2':['12-02','19,25 s e recarga 30 s'],
 'Cypher2':['5-10','limite 15 m'],'Cypher3':['5-10','lançamento 18 m'],
 'Sova1':['7-04','2 varreduras'],'Sova2':['4-08','duração 7 s'],
 'Vyse3':['12-00','raio 28 m'],'Iso1':['11-08','comprimento 36 m'],
 'Waylay3':['11-08','largura 13,5 m'],'Sage2':['11-04','lançamento 15 m'],'Sage3':['11-04','lançamento 12 m'],
 'Omen0':['11-08','25 m a 20 m/s'],'Omen1':['11-08','recarga 40 s'],'Jett2':['7-04','duração 2,5 s'],
 'Viper0':['8-08','máximo isolado 12 s'],'Viper1':['8-08','máximo isolado 12 s'],'Yoru3':['10-08','duração 10 s'],'Veto1':['13-00','área de uso 30 m'],'Viper2':['8-08','duração 6,5 s'],'Yoru2':['13-01','marcador 20 s'],'Clove1':['12-05','14 s em vida, 6 s após morrer']
}
const widths={Viper1:.45,Phoenix0:.65,Breach1:8,Breach2:4,Breach3:18,Fade3:20,Deadlock0:8,Tejo2:12,Harbor3:20,Miks3:16,Sova3:4,Omen0:5,Iso0:4,Iso1:8,Waylay3:13.5,Sage2:1.2,Neon2:6}
const cast={Tejo0:45,Cypher3:18,Sage2:15,Sage3:12,Sage1:30,Omen1:80,Omen2:15,Brimstone2:55,Clove1:55,Harbor2:60,Killjoy2:15,Cypher1:20,Chamber0:8,Killjoy1:15}
const reloads={Viper0:5,Viper1:5,Veto0:20,Omen1:40,Harbor2:30,Astra0:60,Astra1:35,Astra2:60,Breach1:50,Skye1:50,Fade1:50,Sova1:50,'KAY/O2':50,Deadlock2:50,Killjoy2:45,Cypher1:45,Vyse1:45,Gekko0:15,Gekko1:15,Gekko3:15,Sage1:45,Clove1:30}
const smokes=new Set(['Omen1','Brimstone2','Clove1','Harbor2','Viper0','Jett2','Astra1','Cypher0','Miks1'])
// Plant-zone anchors in unrotated minimap pixels / 1000, based on the tinted site masks.
const sites72={"Ascent":{"A":[312,160],"B":[252,764]},"Split":{"A":[281,88],"B":[320,816]},"Fracture":{"B":[106,504],"A":[879,521]},"Bind":{"A":[723,327],"B":[290,259]},"Breeze":{"B":[117,266],"A":[932,444]},"Abyss":{"A":[386,98],"B":[370,896]},"Lotus":{"A":[902,305],"B":[462,433],"C":[118,469]},"Sunset":{"B":[131,390],"A":[804,358]},"Pearl":{"A":[853,345],"B":[176,404]},"Summit":{"A":[930,419],"B":[122,300]},"Icebox":{"A":[719,807],"B":[615,216]},"Corrode":{"A":[403,190],"B":[401,769]},"Haven":{"A":[368,116],"B":[359,498],"C":[357,840]}}
const effects72={
 Gekko:'ffe668 70cbff 8ded30 f567a8',Fade:'bd6680 85536f 77648f 874960',Breach:'ffc544 ff813f ff6931 f69730',
 Deadlock:'76d5ff 63caff 9de8ff 66deff',Tejo:'ff8136 ffc042 f34e1d efa33d',Raze:'ff9c34 ff692d f6ba33 ff4e38',
 Chamber:'f5bd42 e3b15d efb143 f8d586','KAY/O':'bd68fb 65e4ff aa62ff 947aff',Skye:'9aca60 a1e258 5bed91 64deb7',
 Cypher:'8dddfa 68d8eb 5cc8ff 8ce7ff',Sova:'57caff 44bafa 77dbff 30c3ff',Miks:'ffcb4c d8a638 fbe385 ff904c',
 Killjoy:'eb4baa ffbc3d ffd752 b451ed',Harbor:'16c4bf 54dfec 21beb7 15b5b6',Vyse:'b291ed f593df 9752c8 ac79f2',
 Viper:'66d92d 74ea34 b4ee42 56c934',Hush:'bb70e5 8961c9 daacff b662e6',Phoenix:'ff721c ff8633 ffaf39 ff6931',
 Veto:'35d7cb 38bbc8 74efdf 2ec2bb',Astra:'d77dff b776ff 914af0 b077ec',Brimstone:'feb739 ff700e e29f68 ff581b',
 Iso:'ab6cff 946bff a878ff 9962f9',Clove:'cf90ff f6b1ef f67bcf a65bee',Neon:'54dbff 5796ff 47a4ff 6adaff',
 Yoru:'3474eb 438cfb 375ae7 235fd7',Waylay:'f7cc56 c68bff fde799 f2bb4b',Sage:'5bdfd6 65e0bd 40d9c5 68ffc8',
 Reyna:'ca4afa 9b41dd e746b6 c152ef',Omen:'694cdc 705ab6 535ac6 54478e',Jett:'b0edff 8adcf6 9fdfee b5f2ff'
}
for(const name in effects72)effects72[name]=effects72[name].split(' ').map(hex=>'#'+hex)
function effect72(name,index){return effects72[name]?.[index]||'#c5cdde'}
function screen72(s,l,w,col){
 const h=Math.max(3,w),toxic=s.key==='Viper1',fire=s.key==='Phoenix0'
 const shade=c.createLinearGradient(0,-h/2,0,h/2)
 shade.addColorStop(0,toxic?'#124422':fire?'#b72809':'#302150')
 shade.addColorStop(.34,col);shade.addColorStop(.52,toxic?'#caff64':fire?'#ffea80':'#f7d5ff')
 shade.addColorStop(.8,col);shade.addColorStop(1,toxic?'#16512c':fire?'#af2c10':'#42275f')
 c.save();c.fillStyle=shade;c.fillRect(0,-h/2,l,h)
 if(toxic){
  const n=Math.max(1,Math.round(l/(unit()*S*2.5)))
  for(let i=0;i<=n;i++)disc({x:l*i/n,y:0},Math.min(h*.34,2.7),'#243b25','#bcec55')
 }
 c.restore()
}
function rival72(i,doc=d){return i<10?i>=5:doc.team[i]?.enemy===true}
function route72(i){return colors[(rival72(i)?5:0)+i%5]}
function allies72(doc){return doc.team.filter((_,i)=>!rival72(i,doc))}
function fresh72(map,side,team){
 const next=fresh(map,side)
 next.team=team.map((a,i)=>({...next.team[(rival72(i,{team})?5:0)+i%5],enemy:rival72(i,{team}),name:a.name,vacant:!!a.vacant}))
 return next
}

function unit(){return maps[d.map][0]}
function preset(name,i,map=d.map){
 const [geometry,seconds]=presets[name].split(' ')[i].split('/')
 const [shape,value]=geometry.match(/[a-z]+|[\d.]+/g),key=name+i
 const metres=Number(value)||2
 return {key,shape,metres,size:metres*maps[map][0],duration:+seconds||2,width:widths[key]||1,cast:cast[key],cd:reloads[key],smoke:smokes.has(key),angle:key==='Killjoy2'?100:120}
}
const specFor=m=>preset(d.team[m.slot].name,m.skill)
const metres=n=>Number((n/unit()).toFixed(2))+' m'
const plus=(p,a,r)=>({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r})
const tipOf=m=>plus(m,m.angle,m.size)
let locked=true,clipWalls=true,mask=null,ruler=null,hover=null,eraseRadius=12,lastClock=''
const rays=new WeakMap()
function readMask(){
 const cv=document.createElement('canvas');cv.width=cv.height=512
 const ctx=cv.getContext('2d');ctx.drawImage(img,0,0,512,512)
 mask=ctx.getImageData(0,0,512,512).data
}
function floorAt(x,y){return !mask||x>=0&&y>=0&&x<1000&&y<1000&&mask[4*(Math.floor(y*.512)*512+Math.floor(x*.512))+3]>100}
function sight(m,s){
 const key=[s.key,m.x,m.y,m.size,m.angle,s.angle,clipWalls,d.map,!!mask].join('/')
 if(rays.get(m)?.key===key)return rays.get(m).path
 const path=new Path2D(),cone=s.shape==='f',span=cone?s.angle*Math.PI/180:Math.PI*2,n=cone?116:288
 if(cone)path.moveTo(0,0)
 for(let i=0;i<=n;i++){
  const a=span*(i/n-.5),x=Math.cos(m.angle+a),y=Math.sin(m.angle+a)
  let range=m.size
  if(clipWalls&&mask){
   for(let j=3;j<m.size;j+=1.6)if(!floorAt(m.x+j*x,m.y+j*y)){range=j;break}
  }
  path.lineTo(range*Math.cos(a),range*Math.sin(a))
 }
 path.closePath();rays.set(m,{key,path});return path
}
function isWire(m){return m?.type==='skill'&&specFor(m).shape==='wire'}
function setWire(m,a,b){
 m.points=[{x:a.x,y:a.y},{x:b.x,y:b.y}]
 m.x=(a.x+b.x)/2;m.y=(a.y+b.y)/2;m.angle=Math.atan2(b.y-a.y,b.x-a.x)
}
function wire(m){
 if(m.points?.length===2)return m.points
 if(!mask||!floorAt(m.x,m.y))return null
 let ends=[]
 for(const sign of [-1,1]){
  let j=0,q
  do{j+=1;q=plus(m,m.angle,sign*j)}while(j<=m.size&&floorAt(q.x,q.y))
  if(j>m.size)return null
  ends.push(q)
 }
 return dist(...ends)<=m.size?ends:null
}
function polyLength(m){
 let total=0,a=m
 for(const b of m.points){total+=dist(a,b);a=b}
 return total
}
function waterBrush(){
 return tool==='skill'&&d.team[slot].name==='Harbor'&&skill===0
}
function paintWater(e,last=false){
 const m=drag.brush
 const samples=e.getCoalescedEvents?.()||[]
 for(const event of [...samples,e]){
  const p=pos(event),a=m.points.at(-1)||m,len=dist(a,p)
  const remaining=drag.limit-drag.length
  if(remaining<.01||m.points.length>=398)break
  if(len<.01||len*S<(last ? .2 : 1.5))continue
  const ratio=Math.min(1,remaining/len)
  m.points.push({x:a.x+(p.x-a.x)*ratio,y:a.y+(p.y-a.y)*ratio})
  drag.length+=len*ratio
 }
 request()
}
function finishWater(e){
 if(e.type==='pointerup')paintWater(e,true)
 const {brush:m,length,target,limit}=drag
 drag=null
 if(e.type!=='pointerup'||length*S<3){
  request()
  if(e.type==='pointerup')$('tip').textContent='Segure e arraste para desenhar a parede.'
  return
 }
 // Round corners without moving the endpoints or extending the stroke.
 const pts=[m,...m.points]
 m.points=m.points.map((p,i)=>i===m.points.length-1?p:{
  x:(pts[i].x+6*p.x+pts[i+2].x)/8,y:(pts[i].y+6*p.y+pts[i+2].y)/8
 })
 m.angle=Math.atan2(m.points[0].y-m.y,m.points[0].x-m.x)
 m.size=clamp(polyLength(m),1,800)
 snapshot()
 if(target)Object.assign(target,m)
 else d.marks.push(m)
 selected=target||m
 mode('select');render()
 if(limit-length<.01)$('tip').textContent='Parede no limite de alcance.'
}
function segment(p,a,b){
 const x=b.x-a.x,y=b.y-a.y,u=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1)
 return Math.hypot(p.x-a.x-u*x,p.y-a.y-u*y)
}
function proximity(p,m){
 const r=dist(p,m)
 let best=r*S-(m.type==='skill'?skillRadius(m):9)
 if(small80(m))return Math.max(Math.abs(p.x-m.x),Math.abs(p.y-m.y))*S-skillRadius(m)
 if(m.type==='text'){const {w,h}=noteLayout(m);return Math.hypot(Math.max(0,Math.abs(p.x-m.x)*S-w/2),Math.max(0,Math.abs(p.y-m.y)*S-h/2))}
 const s=m.type==='skill'?specFor(m):null
 if(s?.shape==='o'||m.type==='circle')best=Math.min(best,Math.abs(r-m.size)*S)
 if(s&&['r','b','w','a','wire','pair','cross','curve','f'].includes(s.shape)){
  let a=m,points=[tipOf(m)]
  if(s.shape==='curve'&&m.points?.length)points=m.points
  if(s.shape==='wire'){const ends=wire(m);if(ends){a=ends[0];points=[ends[1]]}}
  if(s.shape==='f'){
   const h=s.angle*Math.PI/360
   return Math.min(best,...[h,-h].map(v=>segment(p,m,plus(m,m.angle+v,m.size))*S),Math.abs(Math.atan2(Math.sin(Math.atan2(p.y-m.y,p.x-m.x)-m.angle),Math.cos(Math.atan2(p.y-m.y,p.x-m.x)-m.angle)))<=h?Math.abs(r-m.size)*S:Infinity)
  }
  if(s.shape==='pair'||s.shape==='cross'){
   for(let i=0;i<(s.shape==='pair'?2:4);i++){
    const q=s.shape==='pair'?plus(m,m.angle+Math.PI/2,(i-.5)*s.width*unit()):m
    best=Math.min(best,segment(p,q,plus(q,m.angle+(s.shape==='pair'?0:i*Math.PI/2),m.size))*S)
   }
   return best
  }
  for(const b of points){best=Math.min(best,segment(p,a,b)*S);a=b}
  if(['r','b'].includes(s.shape)){
   const x=(p.x-m.x)*Math.cos(m.angle)+(p.y-m.y)*Math.sin(m.angle),y=(p.y-m.y)*Math.cos(m.angle)-(p.x-m.x)*Math.sin(m.angle)
   const h=s.width*unit()/2
   if(x>=0&&x<=m.size)best=Math.min(best,Math.abs(Math.abs(y)-h)*S)
   if(Math.abs(y)<=h)best=Math.min(best,Math.abs(x-m.size)*S)
  }
 }
 if(['pen','arrow'].includes(m.type)){
  let a=m;for(const b of (m.type==='arrow'?route59(m).slice(1):m.points)){best=Math.min(best,segment(p,a,b)*S);a=b}
 }
 return best
}
function findMark(p,tolerance){
 let best=tolerance,hit
 for(const m of d.marks)if(visible(m)){
  const delta=proximity(p,m)
  if(delta<=best){hit=m;best=delta}
 }
 return hit
}
function erase(p){
 const hit=findMark(p,eraseRadius)
 if(!hit)return
 if(!drag.erased){snapshot();drag.erased=true}
 d.marks.splice(d.marks.indexOf(hit),1)
}
function wipe(p){
 const a=drag.prev||p,n=Math.max(1,Math.ceil(dist(a,p)*S/eraseRadius))
 for(let i=1;i<=n;i++)erase({x:a.x+(p.x-a.x)*i/n,y:a.y+(p.y-a.y)*i/n})
 drag.prev=p;hover=p;request()
}
// One footprint per effect. Team colour is independent of the smoke's material.
const smoke64={
 Omen:['#ad91fc','#59469a','#261f51'],Jett:['#f4fdff','#95d3e5','#577d9c'],
 Viper:['#c6ff73','#54b945','#134733'],Harbor:['#a0fffa','#13afb1','#125070'],
 Astra:['#f2adff','#9c54cf','#382066'],Brimstone:['#ffd194','#b47b54','#5f4137'],
 Clove:['#ffc5f1','#ca7ab2','#674980'],Cypher:['#e9f7ff','#95b8c6','#4d687c'],
 Miks:['#fff59d','#d8a638','#76512d']
}
// Paint only. Keep strategy coordinates and hit geometry independent of artwork.
const sheet78=new Image(),tile78={Astra2:0,Gekko2:1,Omen1:2,Astra0:3}
sheet78.onload=()=>{cache79.clear();request()}
sheet78.src='lunar-fx.webp'
// Draw each material once at neutral scale. World geometry stays in drawSkill.
const brim79=new Image(),cache79=new Map()
brim79.onload=()=>{cache79.clear();request()}
brim79.src='brim79.webp'
function art79(s,name,i){
 const id=s.key
 if(cache79.has(id))return cache79.get(id)
 const cv=document.createElement('canvas')
 cv.width=cv.height=192
 const g=cv.getContext('2d'),pi=Math.PI,T=pi*2,col=effect72(name,i),D='#101726',W='#ffffff'
 g.translate(96,96);g.scale(.96,.96);g.lineJoin=g.lineCap='round'
 let seed=Array.from(id).reduce((a,b)=>a*31+b.charCodeAt(0)|0,13)
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function around(n,fn,angle=0){g.save();g.rotate(angle);for(let j=0;j<n;j++){fn(j);g.rotate(T/n)}g.restore()}
 function dot(x,y,r,fill){g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,T);g.fill()}
 function glow(r,...colors){
  const gr=g.createRadialGradient(0,0,0,0,0,r)
  colors.forEach((a,j)=>gr.addColorStop(j/(colors.length-1),a));dot(0,0,r,gr)
 }
 function ring(r,ink,w=3,a=0,b=T){g.beginPath();g.arc(0,0,r,a,b);g.lineWidth=w;g.strokeStyle=ink;g.stroke()}
 function path(d,ink,w=0){
  const q=new Path2D(d)
  if(w){g.strokeStyle=ink;g.lineWidth=w;g.stroke(q)}
  else{g.fillStyle=ink;g.fill(q)}
 }
 function tiny(k,fn){g.save();g.scale(k,k);fn();g.restore()}
 function shards(n,ink,size=9){
  around(n,()=>{g.save();g.translate(16+rand()*68,rand()*22-11);g.rotate(rand()*4);const a=size*(.3+rand());path('M'+a+' 0L0 '+a*.55+'L-'+a+' 0L0 -3Z',ink);g.restore()})
 }
 function pulse(a=col,b=W){glow(99,a+'22',a+'36',a+'78');ring(81,a,4);ring(54,b,2,.2,4.5);dot(0,0,9,b)}
 function core(a=col){glow(43,a,a+'55',a+'00');dot(0,0,14,D);dot(0,0,8,a);dot(-2,-3,3,W)}
 function flash(n,a=col){
  glow(99,W,a,a+'72',a+'00')
  around(n,j=>path('M-9 -8L'+(j%2?53:94)+' 0L-7 10Z',j%2?a:W))
  dot(0,0,15,W)
 }
 function eye(a,b){
  path('M-83 0Q-4 -85 83 0Q0 85 -83 0',a)
  dot(0,0,36,D);ring(26,b,9);path('M0 -23L7 0 0 23 -7 0Z',W)
 }
 function mist(a,b,d,flow){
  const gr=g.createRadialGradient(-26,-38,5,0,0,99)
  gr.addColorStop(0,a);gr.addColorStop(.52,b);gr.addColorStop(1,d);dot(0,0,99,gr)
  g.rotate(flow)
  around(3,()=>{path('M-94 -30 Q-73 -98 20 -71 Q-42 -74 -56 -26 T34 -5 Q-53 37 -94 -30',a+'82');path('M-98 -6 Q-74 53 25 31 Q-51 72 -98 -6',d+'82')})
 }
 function pool(a,b,d,n){
  glow(99,a,b,b,d)
  around(n,()=>{g.save();g.translate(22+rand()*60,0);g.rotate(rand()*T)
   path('M-18 7 Q-9 -13 18 -6 Q-4 -3 -18 7',rand()>.5?a:d);g.restore()})
 }
 function bolt(a,b,n=6){around(n,()=>{
  const q='M0 0L34 -13 42 3 69 -8 95 0'
  path(q,a,9);path(q,b,3)
 })}
 function machine(a,b,x=30){
  g.save();g.scale(x/30,x/30)
  path('M-32 -11L-19 -27 19 -27 32 -11 32 15 12 28 -12 28 -32 15Z',D)
  path('M-30 -10L-16 -25 17 -25 30 -10 20 -6 -20 -6Z',a)
  path('M-22 0H22L14 13H-14Z',b);g.restore()
 }
 function radar(a,n){
  glow(98,a+'14',a+'26',a+'40')
  around(n,()=>{ring(82,a,4,.03,T/n-.12);path('M67 0H94',W,3)})
 }
 function gate(a,b){glow(96,D,D,a,b,a+'00');around(3,()=>path('M-86 0Q-70 -85 14 -75L-28 -62 -9 -54Z',b))}
 function leaf(a,b){
  path('M0 0Q-31 -70 0 -94Q43 -59 0 0',a)
  path('M0 0L0 -86Q26 -61 0 0',b)
 }
 function wing(a,b){
  for(const k of [-1,1]){g.save();g.scale(1,k);path('M38 0L-3 -49 -72 -60 -37 -38 -71 -36 -24 -15 -36 0Z',a);path('M27 0L-5 -30 -59 -50 -12 -16Z',b);g.restore()}
  path('M68 0L-9 -15 -47 0 -9 15Z',W)
 }
 function streak(a,b){
  path('M-99 -12L74 -30 98 0 74 30 -99 12 2 0Z',a)
  path('M-90 0L66 -12 92 0 66 12Z',b)
 }
 function crack(a,b,n){
  around(n,()=>{const q='M0 0L26 8 43 -8 57 1 86 -13';path(q,D,14);path(q,a,9);path(q,b,3)})
 }
 const sprite=tile78[id]
 if(name==='Brimstone'&&brim79.naturalWidth){
  const v=[115,119,114,114][i]
  g.drawImage(brim79,128+256*(i%2)-v,128+256*Math.floor(i/2)-v,v*2,v*2,-100,-100,200,200)
 }else if(sprite!=null&&sheet78.naturalWidth){
  g.drawImage(sheet78,sprite%2*256,Math.floor(sprite/2)*256,256,256,-100,-100,200,200)
 }else switch(id){
 case 'Gekko0':path('M-63 0L-79 -61 -25 -39 Q76 -69 78 6 Q62 67 -37 40L-82 57Z','#ffda3f');machine('#8456c7','#ffe741',42);break
 case 'Gekko1':pulse('#56acff');path('M-66 -13Q0 -84 66 -10L27 21 0 67 -24 19Z','#29aaff');dot(0,-4,29,'#85efff');dot(0,-7,20,D);dot(6,-14,8,W);shards(12,'#80eeff',6);break
 case 'Gekko3':path('M-86 0L-44 -23 -50 -77 39 -23 91 0 38 25 -46 72 -38 17Z','#f45c96');path('M-38 0L39 -14 68 0 34 18Z','#834587');dot(44,-9,6,W);break
 case 'Fade0':glow(98,'#180f23','#39203e','#be486777');around(5,()=>path('M0 0Q-47 -37 19 -94Q-15 -26 36 -8','#cb597c'));core('#ec7186');break
 case 'Fade1':around(6,()=>path('M0 0Q58 -14 87 11L35 2Z','#482741'));dot(0,0,51,'#241733');around(3,()=>{dot(0,27,13,'#ff4b54');dot(0,27,6,W)});break
 case 'Fade2':path('M-73 -66L21 -37 77 -12 82 12 5 41 -71 75 -31 0Z','#301d42');tiny(.7,()=>eye('#b14e78','#ffbeb1'));break
 case 'Fade3':around(3,()=>path('M-98 -10Q-16 13 22 -82Q33 -18 91 33Q19 7 -98 -10','#9b436d'));around(3,()=>path('M-83 0Q-46 -65 11 -34L-6 -41 -24 0Z','#251c33'));break
 case 'Breach0':flash(10,'#ffb73b');ring(58,'#fff7bc',6);break
 case 'Breach1':crack('#f26018','#ffc137',5);break
 case 'Breach2':around(3,()=>{path('M0 0L-15 -61 12 -85 27 -33Z','#ff5b16');dot(0,-45,10,'#ffed84')});break
 case 'Breach3':pool('#ee6b19','#7e402b','#301e1c',13);crack('#ff9d39',W,8);shards(22,D);break
 case 'Deadlock0':around(2,()=>{ring(56,col,6,-1,1);ring(78,W,4,-.8,.8)});machine('#e8f4ff','#86beff');break
 case 'Deadlock1':around(4,()=>{path('M0 0H92',col,12);dot(80,0,12,W)},pi/4);core();break
 case 'Deadlock2':glow(99,'#b4e0ff99','#3e86bba1');around(3,()=>{for(let j=-60;j<=60;j+=30)path('M-75 '+j+'h150','#c4f5ff',3)});break
 case 'Deadlock3':around(7,()=>{g.beginPath();g.ellipse(0,0,77,34,.6,0,T);g.strokeStyle=col;g.lineWidth=5;g.stroke()});core(W);break
 case 'Tejo0':radar('#ff7d38',4);around(2,()=>{dot(27,0,22,'#fe4f0e');dot(27,0,10,W)},.56);break
 case 'Tejo1':flash(6,'#ff9d30');machine('#fdb343','#df4428');break
 case 'Tejo2':around(4,()=>{path('M0 0L-43 -68 0 -93 33 -57Z','#ff4c19');path('M0 0L-15 -56 0 -80 23 -42Z','#ffbd42')});break
 case 'Tejo3':radar(col,3);tiny(.6,()=>wing('#496651','#fd8'));machine('#69807c',col);break
 case 'Raze0':glow(98,'#ff7746','#f9a82544');path('M-50 -28H50V28H-50Z','#41634f');path('M-24 -30V30M24 -30V30','#fa9722',14);dot(0,0,11,W);break
 case 'Raze1':pool('#ffd548','#fd661f','#dd2348',12);shards(31,'#62ecd4',17);shards(14,'#ff4c99',21);tiny(.56,()=>flash(8,'#ffbe2a'));break
 case 'Raze2':around(2,()=>path('M-44 -49H47V-25H-44Z',D));machine('#ff9427','#9cff85',44);break
 case 'Raze3':flash(14,'#f84326');shards(27,'#fa1663',15);shards(19,'#61e5be',10);break
 case 'Chamber0':radar('#f3bb52',4);around(2,()=>path('M-36 0L0 -49 36 0 0 -25Z','#ffc262'));core('#e88140');break
 case 'Chamber1':radar('#e5b155',8);around(3,()=>path('M0 4L-9 -38 10 -30Z','#ffd787'));dot(0,0,12,D);dot(0,0,6,'#ff60d4');break
 case 'Chamber2':path('M-73 -26H87V3H-6L-33 55H-65L-53 4H-73Z','#ecc376');path('M-41 -12H73',D,8);break
 case 'Chamber3':path('M-93 -11H37V8H-31L-65 34 -58 8H-93Z',col);path('M-35 -27H11M31 0H95',col,10);dot(0,0,9,W);break
 case 'KAY/O0':glow(99,'#ff599c','#843bce','#291452');around(8,()=>path('M0 -80L20 -52 -17 -56Z','#f3adff'));shards(22,W);break
 case 'KAY/O1':flash(8,'#36edff');path('M-13 -52H13V52H-13Z',D);path('M0 -31V32',col,13);break
 case 'KAY/O2':pulse('#b36cff');path('M-13 -65H13V25L0 71 -13 25Z',D);path('M0 -25V41','#cc99ff',9);break
 case 'KAY/O3':radar('#9960ff',12);ring(53,'#be9bff',7);around(6,()=>path('M-14 -24H14L28 0','#5be8ff',5));break
 case 'Skye0':path('M-86 0L-54 -45 18 -23 30 -47 78 -16 82 14 27 47 22 24 -50 40Z','#57ba87');around(2,()=>path('M-64 -27L-20 -6 -35 -34 13 -14','#f2ca61',8));break
 case 'Skye1':wing('#16775b','#b9fa6e');dot(46,0,12,'#f6d653');break
 case 'Skye2':glow(98,'#70eb9455','#39b17399');around(10,()=>tiny(.83,()=>leaf('#36ba76','#bfe985')));core('#c2fe95');break
 case 'Skye3':around(3,()=>{g.translate(52,0);tiny(.42,()=>around(5,()=>leaf('#35ad98','#96fcab')));dot(0,0,12,'#ffdf8e')});break
 case 'Cypher0':glow(99,'#668eb979','#cdfbff99','#92cce5c9');around(16,()=>path('M-12 -91L10 -76 14 -85','#e5fbff',5));ring(68,W,3,1,5);break
 case 'Cypher1':machine('#d8e3e4','#293545',54);dot(19,2,25,D);dot(24,0,15,col);dot(29,-4,6,W);break
 case 'Cypher2':ring(55,'#17202a',24);ring(55,col,8);dot(0,0,39,'#294458');dot(0,0,19,W);break
 case 'Cypher3':radar(col,9);path('M-77 4L-29 -17 -21 -44H24L34 -15 81 6 0 23Z','#e3decf');path('M-32 -12H35',D,11);break
 case 'Sova0':glow(98,'#74fbff','#187fe8','#04497444');bolt('#2bc4ff',W,7);break
 case 'Sova1':radar('#73eaff',5);path('M-12 -75L0 -31 12 -75 8 26 0 80 -8 23Z','#74eaff');core('#b2fbff');break
 case 'Sova2':around(2,()=>{dot(0,48,36,D);dot(0,48,26,'#47b9e8');dot(0,48,18,'#293d5c')});machine('#759aaf','#9bfaff');break
 case 'Sova3':streak('#008ef1','#c6fdff');path('M-95 -22L-64 11 -34 -6 1 6 66 -9 93 1',W,6);break
 case 'Miks0':pulse('#f2a528');around(8,()=>path('M0 -66V-28','#fff3a6',9));break
 case 'Miks1':mist('#fff7bc','#e5a634','#813423',.9);around(5,()=>ring(67,W,3,0,.66));break
 case 'Miks2':around(2,()=>path('M-83 0Q-44 -89 0 0Q47 90 84 0',col,16),.7);core('#ffae3a');break
 case 'Miks3':for(let j=-6;j<=6;j++){const h=17+48*Math.abs(Math.cos(j*.7));path('M'+j*12+' '+(-h)+'v'+2*h,j%2?col:'#ffe469',8)}break
 case 'Killjoy0':glow(99,'#c24bf244','#9634aa99','#fb369d');shards(50,'#ff63ac',13);shards(27,'#59eaff');core('#ff7aa5');break
 case 'Killjoy1':radar('#ff9eb7',6);machine('#ebebea','#f05ea7',42);around(2,()=>dot(37,21,9,col));break
 case 'Killjoy2':around(3,()=>path('M0 0H73',D,15));machine('#ffde3d','#ff6398',50);path('M17 0H83','#e5e6e8',15);break
 case 'Killjoy3':radar('#af6aff',16);ring(67,'#f456b4',5);around(3,()=>path('M-8 -43L7 -43 13 -8 -12 -8Z','#ffba32'));core('#8df2fa');break
 case 'Harbor0':path('M-98 33Q-22 -96 98 -22Q43 -22 34 33L4 21 -54 48Z','#098e94');path('M-96 30Q-22 -77 97 -22','#94ffea',12);path('M-92 40Q8 -47 83 -21','#e8cb80',5);break
 case 'Harbor1':pool('#84ffe7','#16a2aa','#0e5a7b',16);around(3,()=>path('M-85 0Q-36 -71 38 -43Q-42 -15 -85 0','#b6fff9'));break
 case 'Harbor2':mist('#74fff5','#0aafac','#114b61',.8);around(3,()=>path('M-95 0Q-22 -56 92 -13','#ffe2a1',5));break
 case 'Harbor3':around(3,()=>{g.translate(44,0);tiny(.46,()=>{pulse('#41ded8','#fffbc0');shards(11,W)})});break
 case 'Vyse0':around(2,()=>path('M-93 0L-21 -36 -28 -8 74 -18 41 2Z','#c4b5e2'));path('M-93 0H93','#eb5bbb',8);break
 case 'Vyse1':around(6,()=>leaf('#8c679a','#ffd3fc'));tiny(.4,()=>flash(8,'#f650ed'));break
 case 'Vyse2':pool('#7b4a98','#523763','#331c42',9);around(12,()=>path('M-30 0L-8 -78 3 -28 38 -57 12 0Z','#b99bc7'));shards(21,'#ff90ef');break
 case 'Vyse3':around(10,()=>path('M0 -95L18 -22 -21 33Z','#dbd2eb'));around(6,()=>tiny(.65,()=>leaf('#976de3','#ff77cb')));break
 case 'Viper0':mist('#c4ff66','#60bb18','#153d28',-.8);shards(20,'#c0ff44',5);break
 case 'Viper1':path('M-96 30L-66 -44 -37 -11 -12 -69 13 -16 65 -60 96 30Z','#4bc722');path('M-91 30H93','#cbff4b',14);break
 case 'Viper2':pool('#ceff39','#73d80c','#237a27',24);around(14,()=>{const a=rand()*59+18;dot(a,0,6,'#4ea71a');dot(a,-2,3,'#eaff75')});break
 case 'Viper3':pool('#557728','#336522','#83ad33',12);around(9,()=>ring(87,'#adf843',8,.01,.46));shards(22,'#d3fb4f',4);break
 case 'Hush0':flash(12,'#e79aff');tiny(.68,()=>leaf('#ad73ea',W));break
 case 'Hush1':streak('#7d4baf','#e1cbff');path('M-50 -50L23 0 -50 50',col,7);break
 case 'Hush2':around(4,()=>path('M-45 0L0 -91 0 -24Z','#dfbeff'));core('#d578fd');break
 case 'Hush3':glow(99,'#37378733','#9643cba7');around(5,()=>path('M-19 -33L0 -92 12 -32 0 -12Z','#d3b3fc'));shards(17,W);break
 case 'Phoenix0':path('M-92 19L-74 -39 -47 -8 -9 -67 26 -2 68 -45 93 22Z','#ff4911');path('M-86 16L-34 -6 -23 9 19 -28 92 25Z','#ffdc52');break
 case 'Phoenix1':pool('#fff17f','#ff972c','#da3115',18);around(6,()=>path('M-69 21Q-99 -16 -20 -64Q-53 -19 -7 -34Z','#ffdb54'));shards(16,W);break
 case 'Phoenix2':path('M-84 30Q-28 -26 49 0','#fc8532',11);g.translate(36,0);tiny(.61,()=>flash(10,col));break
 case 'Phoenix3':ring(76,'#ff7228',10,.1,5.8);path('M-18 54Q-55 23 -24 -9L-17 2 3 -68Q69 12 18 52Z','#ff6230');path('M0 57L-14 18 7 -12 23 31Z','#ffe476');break
 case 'Veto0':radar('#32dac0',3);around(3,()=>path('M-17 -9L0 -64 17 -12Z','#122c30'));core('#4effc6');break
 case 'Veto1':gate('#32bfbe','#78ffcf');around(3,()=>ring(52,D,7,.1,.75));break
 case 'Veto2':around(6,()=>path('M-14 -16L-22 -65 0 -88 17 -67 8 -13Z','#164b50'));bolt('#2ac0a0','#baffeb',4);break
 case 'Veto3':pool('#253c40','#167373','#43dfb8',9);around(5,()=>path('M-76 0Q-31 18 19 -67','#131e28',10));core();break
 case 'Astra1':mist('#f2b6fd','#ad46d9','#431873',.6);shards(26,'#ffe8b0',5);ring(82,'#ffdb89',3,-1.4,.3);break
 case 'Astra3':path('M-96 -28H96V28H-96Z','#69279b');path('M-97 12Q-24 -40 93 9','#f9ca66',6);shards(25,W,4);break
 case 'Iso0':streak('#9e5dfe','#eacaff');around(2,()=>path('M-50 -40H19L54 -14','#8d37ff',8));break
 case 'Iso1':around(2,()=>path('M-62 -58H42L76 0 42 57','#b690fe',13));path('M-22 0L0 -37 22 0 0 37Z',W);break
 case 'Iso2':around(6,()=>path('M-42 -73H42L29 -49 -28 -49Z','#bd9afa'));core('#b290ff');break
 case 'Iso3':path('M-94 8L-63 -26H62L94 8 68 28H-68Z',col);path('M-89 7H88',W,6);break
 case 'Clove0':around(2,()=>{path('M0 0Q-95 -116 -73 -23Q-81 15 0 0','#ff98df');path('M0 0Q-91 73 -21 47Z','#73eafe')},.35);core('#ef89f8');break
 case 'Clove1':mist('#fff3fc','#f0aacb','#84588b',-.4);path('M-85 -43Q12 8 86 -42Q22 22 -85 -43','#bcf6ff');shards(12,W,5);break
 case 'Clove2':for(const a of [-1,1]){g.save();g.scale(a,1);path('M0 0Q77 -115 82 -31L52 4Q84 79 22 53Z','#fb90de');path('M0 0L72 -43 22 10 48 40Z','#83f6ff');g.restore()}tiny(.42,()=>flash(6,W));break
 case 'Clove3':glow(97,'#232049','#b564d6','#f6baf1aa');around(3,()=>path('M-77 5Q-46 -57 32 -62L-9 -34Z','#f997e6'));shards(20,'#95e6ff');break
 case 'Neon0':streak('#1d7bf9','#67eaff');path('M-70 -36L0 -17 -20 -2 77 0','#fff450',7);break
 case 'Neon1':glow(98,'#27dbff','#2858c1','#288bff22');bolt('#0b7af7','#f5fc67',5);break
 case 'Neon2':around(2,()=>path('M-92 -19H-18L-47 -5H90','#459bfa',17));path('M-88 0H91','#f4eb4e',6);break
 case 'Neon3':bolt('#0a75fa','#3eeaff',6);tiny(.72,()=>bolt('#55cdff','#fff579',3));core(W);break
 case 'Yoru0':around(2,()=>{path('M-72 -9Q-58 -42 -11 -22L-16 -4Z','#618aff');dot(-78,-19,8,W)},-.5);break
 case 'Yoru1':flash(10,'#4266ff');shards(19,'#091d70',18);break
 case 'Yoru2':gate('#184aec','#71dfff');around(4,()=>path('M-55 0L0 -32 -29 0Z','#2833a4'));break
 case 'Yoru3':path('M0 -45L-72 -78 -43 51 0 84 43 51 72 -78Z','#2359f8');around(2,()=>path('M0 0L-39 -21 -31 0Z','#9afaff'));path('M-29 34L0 21 29 34',D,9);break
 case 'Waylay0':around(3,()=>path('M0 0L-47 -56 7 -87 35 -19Z','#ffce65'));tiny(.6,()=>flash(6,'#ffeeb1'));break
 case 'Waylay1':glow(97,'#ffe48e','#b5aafa','#ffdd6333');shards(24,'#ffe994',18);shards(14,'#bbfbff',12);break
 case 'Waylay2':streak('#fec857',W);path('M-79 47L63 9 -38 49Z','#e7abff');path('M-93 -42L83 -7 -33 -40Z','#cfffff');break
 case 'Waylay3':around(2,()=>{path('M-92 -33L0 -8 78 -36','#f5ce60',15);path('M-58 -51L0 -19 21 -36','#cdb4ff',7)});break
 case 'Sage0':pool('#bffdf6','#38b7b6','#226581',14);around(9,()=>{path('M0 0L-28 -62 2 -88 21 -49Z',rand()>.5?'#94ece9':'#54ccca');path('M0 0L-28 -62 2 -88','#e0fff9',2)});break
 case 'Sage1':mist('#edfff8','#56e8ba','#176461',1.6);ring(61,W,4,.6,2.4);break
 case 'Sage2':path('M-99 -98H99V98H-99Z','#49c6c3');path('M-99 -98L26 21 79 -100Z','#befff4');path('M-99 19L30 21 99 94H-99Z','#1e888f');path('M-98 -96L26 21 99 2',W,3);break
 case 'Sage3':glow(96,W,'#46f1c5','#9cfbde00');around(5,()=>path('M0 0L-12 -37 0 -91 11 -37Z',W));break
 case 'Reyna0':gate('#bc42ef','#fc57ff');dot(0,0,27,'#e17cfc');dot(0,0,16,W);break
 case 'Reyna1':around(4,()=>path('M0 0Q-44 -17 -7 -87Q-7 -40 24 -13Z','#8f2bd8'));shards(11,'#fc85ff');break
 case 'Reyna2':glow(94,'#330531','#571351','#df309937');eye('#1a0938','#ff32aa');break
 case 'Reyna3':around(3,()=>path('M-23 0L-41 -82 0 -42 31 -79 16 0Z','#a92ee2'));tiny(.65,()=>eye('#390c6a','#fdaaff'));break
 case 'Omen0':path('M-90 -38Q3 -29 89 0Q6 26 -90 43L-33 0Z','#483094');around(2,()=>path('M-60 -31L61 0 -20 -23','#9b83f3',7));break
 case 'Omen2':glow(90,D,'#322271','#a67bff11');around(3,()=>path('M-79 0Q27 -80 42 12L0 -20Z','#a3a2ff'));break
 case 'Omen3':gate('#533791','#866ddb');around(4,()=>path('M-32 -6L0 -88 6 -24Z','#18142b'));tiny(.43,()=>flash(6,'#b2caff'));break
 case 'Jett0':around(3,()=>path('M-97 0Q-28 -94 48 -48Q-18 -55 -16 -8L2 14Q-45 -23 -97 0','#d3f9ff'));ring(43,W,5,0,4);break
 case 'Jett1':path('M-97 -22Q70 -57 92 0Q20 -27 -97 -22M-97 17Q53 43 92 0Q53 21 -97 17','#b8f5ff');path('M-28 0H87',W,6);break
 case 'Jett2':mist('#f7fffd','#bbebfa','#6e9ebb',-.5);shards(15,W,6);break
 case 'Jett3':around(5,()=>{path('M0 -96L14 -41 0 -12 -9 -40Z','#a9f1fb');path('M0 -96L14 -41 0 -24Z',W);dot(0,-34,6,D)});break
 default:glow(99,col,col+'33')
 }
 // Faceted highlights and falloff stay inside the painted silhouette.
 if(sprite==null&&name!=='Brimstone'){
  g.save();g.globalCompositeOperation='source-atop'
  const light=g.createLinearGradient(-30,-82,25,82)
  for(const [k,v] of [[0,'#ffffff65'],[.28,'#ffffff10'],[.49,'#ffffff00'],[.52,'#16213920'],[1,'#06081b82']])light.addColorStop(k,v)
  g.fillStyle=light;g.fillRect(-100,-100,200,200)
  if(!s.smoke&&s.shape!=='o'){
   path('M-100 27L65 -61 97 -52 -100 34Z','#ffffff38')
   path('M-92 42L100 -6 100 0 -92 55Z','#0c15383b')
  }
  g.restore()
 }
 cache79.set(id,cv)
 return cv
}
function stamp79(m,s,name,x,y,w,h,alpha=1){
 if(w<=0||h<=0)return
 c.save();c.globalAlpha*=alpha
 c.drawImage(art79(s,name,m.skill),x-w/2,y-h/2,w,h)
 c.restore()
}
const popup78=document.createElement('div')
popup78.id='stack78'
popup78.hidden=true
popup78.style.cssText='position:fixed;z-index:99999;width:min(235px,90vw);max-height:45dvh;overflow:auto;background:#161828;color:white;padding:6px;border-radius:14px;box-shadow:0 6px 22px #0005'
document.body.append(popup78)
let focus78=null
document.addEventListener('pointerdown',e=>{if(!popup78.contains(e.target))popup78.hidden=true},true)
document.addEventListener('keydown',e=>{if(e.key==='Escape')popup78.hidden=true})
window.addEventListener('resize',()=>popup78.hidden=true)
function stack78(g){
 const items=[]
 d.team.forEach((a,i)=>{
  if(!a.vacant&&studio69.allowed(i)&&dist(at(a),g.point)*S<=agentRadius()+5)items.push({i})
 })
 for(const m of d.marks){
  if(m.type!=='skill'||!visible(m))continue
  const delta=dist(m,g.point)*S
  if(delta<=skillRadius(m)+4||!small80(m)&&(specFor(m).shape==='o'?delta<=m.size*S:proximity(g.point,m)<6))items.push({m,i:m.slot})
 }
 if(items.length<2)return false
 hide61();popup78.replaceChildren()
 for(const {m,i} of items){
  const a=d.team[i],btn=document.createElement('button')
  btn.textContent=(m?agents[a.name][2][m.skill][0]:a.name)+' · '+(rival72(i)?'Inimigo':'Aliado')+(m?' · '+m.t+'s':'')
  btn.style.cssText='display:block;width:100%;min-height:42px;text-align:left;padding:7px 10px;border:0;border-radius:9px;background:#ffffff0d;color:white;font:500 13px system-ui;margin:2px 0;cursor:pointer'
  btn.onclick=()=>{
   popup78.hidden=true
   if(d.team[i]!==a||m&&(!d.marks.includes(m)||!visible(m)))return
   slot=i;selected=m||null;focus78=m||a;mode('select');inspector();request()
   if(!m)show61(i)
  }
  popup78.append(btn)
 }
 popup78.hidden=false
 popup78.style.left=clamp(g.x+24,5,innerWidth-popup78.offsetWidth-5)+'px'
 popup78.style.top=clamp(g.y-popup78.offsetHeight-22,5,innerHeight-popup78.offsetHeight-5)+'px'
 return true
}

function footprint64(m,s,name,r){
 const enemy=rival72(m.slot),edge=enemy?'#ff8394':effect72(name,m.skill)
 c.save()
 c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.clip()
 const detector=['Chamber0','Chamber1','Killjoy1','Killjoy3','Veto0','Tejo3','KAY/O2','KAY/O3'].includes(s.key)
 if(detector)c.setLineDash([4,3])
 if(detector||['Deadlock2','Gekko1','Breach0','Skye2','Cypher3','Vyse3'].includes(s.key)){
  c.fillStyle=edge+'20';c.fill()
 }
 stamp79(m,s,name,0,0,2*r,2*r,s.smoke ? .94 : detector ? .84 : .79)
 c.lineWidth=enemy?3:1.8;c.strokeStyle=edge+(enemy?'ee':'99');c.stroke()
 c.restore()
}

function compact73(m){return m?.type==='skill'&&(!layers['Mostrar área']||m.iconOnly===true)}
// A targeting radius does not make a device or a personal ability a ground effect.
const fields80=new Set(`
 Gekko2 Fade0 Fade3 Breach1 Breach2 Breach3 Deadlock1 Deadlock2
 Tejo0 Tejo1 Tejo2 Raze1 Raze3 KAY/O0 KAY/O3 Skye2 Sova0 Sova3
 Miks0 Miks3 Killjoy0 Killjoy3 Harbor0 Harbor1 Harbor3 Vyse0 Vyse2 Vyse3
 Viper1 Viper2 Viper3 Hush3 Phoenix0 Phoenix1 Veto3 Astra0 Astra2 Astra3
 Brimstone0 Brimstone1 Brimstone3 Iso0 Iso1 Iso3 Clove3 Neon1 Neon2
 Waylay1 Waylay3 Sage0 Sage2 Omen0
`.trim().split(/\s+/))
function marker80(s){return !s.smoke&&!fields80.has(s.key)&&s.shape!=='wire'}
function editing80(m){return selected===m&&!playing&&!exporting&&tool==='select'}
function small80(m){return compact73(m)||m?.type==='skill'&&marker80(specFor(m))&&!editing80(m)}
function badge80(m,p,name){
  const r=skillRadius(m),b=r*.81
  c.save();c.translate(p.x,p.y);c.beginPath();c.roundRect(-r,-r,2*r,2*r,r*.3)
  c.fillStyle='#101927';c.fill();c.strokeStyle=rival72(m.slot)?'#ff8295':effect72(name,m.skill);c.lineWidth=1.6;c.stroke()
  if(atlas.naturalWidth)c.drawImage(atlas,(m.skill+1)*96,agents[name][0]*96,96,96,-b,-b,b*2,b*2)
  c.restore()
}
function drawSkill(m,p,name){
 const s=specFor(m)
 if(compact73(m)||!layers['Mostrar área'])return badge80(m,p,name)
 if(marker80(s)){
  // Show only the technical guide while adjusting a deployed object.
  if(editing80(m)||m.type!=='skill'||drag?.fresh===m){
   c.save();c.translate(p.x,p.y);c.rotate(m.angle+rotation*Math.PI/2)
   c.strokeStyle=effect72(name,m.skill);c.fillStyle=c.strokeStyle+'22';c.lineWidth=1.4
   c.setLineDash([5,4])
   if(s.shape==='f'||s.key==='Sova1'||s.key==='Fade1'){
    const path=sight(m,s)
    c.scale(S,S);c.lineWidth=1.4/S;c.fill(path);c.stroke(path)
   }else if(s.shape==='o'){
    c.beginPath();c.arc(0,0,m.size*S,0,Math.PI*2);c.stroke()
   }else if(s.shape==='a'||s.shape==='r'){
    c.beginPath();c.moveTo(0,0);c.lineTo(m.size*S,0);c.stroke()
   }
   c.restore()
   if(s.key==='Sova1')label({x:p.x,y:p.y+22},t<(m.end+m.t)/2?'1/2':'2/2','#aaffff',11)
  }
  return badge80(m,p,name)
 }
 const l=m.size*S,w=s.width*unit()*S,col=effect72(name,m.skill),ang=m.angle+rotation*Math.PI/2
 c.save();c.translate(p.x,p.y);c.rotate(ang)
 c.strokeStyle=col;c.fillStyle=col+'44';c.lineWidth=1.8
 if(s.shape==='f'||s.key==='Sova1'||s.key==='Fade1'){
  const path=sight(m,s)
  c.save();c.scale(S,S);c.lineWidth=1.7/S;c.fill(path);c.stroke(path)
  if(s.key==='Sova1'){
   c.clip(path);const ratio=(t-m.t)/Math.max(.01,m.end-m.t)
   disc({x:0,y:0},m.size*((ratio*2)%1),'#83fff628','#d0fffc')
  }
  c.restore()
  const diameter=clamp(skillRadius(m)*2.2,18,40)
  stamp79(m,s,name,0,0,diameter,diameter)
 }else if(s.shape==='o'){
  footprint64(m,s,name,l)
 }else if(s.shape==='a'){
  line([{x:0,y:0},{x:l,y:0}],col,true,true)
  const h=clamp(skillRadius(m)*2.4,20,44)
  stamp79(m,s,name,l*.66,0,h,h)
 }
 else if(s.shape==='w'){screen72(s,l,w,col)
  const segments=Math.max(1,Math.ceil(l/52))
  for(let j=0;j<segments;j++)stamp79(m,s,name,(j+.5)*l/segments,0,l/segments,Math.max(12,w*1.65),.87)
 }
 else if(s.key==='Sage2'){
  const h=Math.max(5,w),step=l/4
  const ice=c.createLinearGradient(0,-h/2,0,h/2)
  for(const [n,color] of [[0,'#e1fffb'],[.24,'#85fff0'],[.6,'#2ed8c8'],[1,'#08757f']])ice.addColorStop(n,color)
  for(let i=0;i<4;i++){
   if(m.broken&(1<<i))continue
   const x=i*step
   c.fillStyle=ice;c.strokeStyle=rival72(m.slot)?'#f45b70':'#0f777a';c.lineWidth=1
   c.beginPath();c.roundRect(x,-h/2,step,h,Math.min(2,step/4));c.fill();c.stroke()
   stamp79(m,s,name,x+step/2,0,step-1,h,.6)
   c.fillStyle='#ffffff70';c.beginPath();c.moveTo(x,-h*.4);c.lineTo(x+step*.65,h*.3);c.lineTo(x+step*.85,-h*.4);c.fill()
  }
 }else if(['w','b','r'].includes(s.shape)){
  const h=Math.max(2,w)
  c.fillRect(0,-h/2,l,h);c.strokeRect(0,-h/2,l,h)
  if(s.shape==='b')for(let j=1;j<4;j++)line([{x:j*l/4,y:-h/2},{x:j*l/4,y:h/2}],col)
  if(s.shape==='r'){
   c.save();c.beginPath();c.rect(0,-h/2,l,h);c.clip()
   const steps=['Iso1','Omen0','Sova3','Waylay3'].includes(s.key)?1:clamp(Math.round(l/h),1,8)
   for(let j=0;j<steps;j++)stamp79(m,s,name,l*(j+.5)/steps,0,l/steps,h,.84)
   c.restore();line([{x:0,y:0},{x:l,y:0}],col,true,true)
  }
 }else if(s.shape==='pair'||s.shape==='cross'){
  for(let j=0;j<(s.shape==='pair'?2:4);j++){
   const y=s.shape==='pair'?(j-.5)*w:0
   line([{x:0,y},{x:l,y}],col)
   stamp79(m,s,name,l/2,y,l,10)
   if(s.shape==='cross')c.rotate(Math.PI/2)
  }
 }
 c.restore()
 if(s.shape==='curve') {
  c.save();c.lineWidth=clamp(unit()*S,3,15)
  const path=[p,...(m.points?.length?m.points:drag?.brush===m?[]:[tipOf(m)]).map(project)]
  c.lineJoin=c.lineCap='round'
  line(path,col)
  c.lineWidth*=.35;line(path,'#97fff4');c.restore()
  let span=0
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],len=dist(a,b)
   if(!len)continue
   for(;span<len;span+=26){
    c.save();c.translate(a.x+(b.x-a.x)*span/len,a.y+(b.y-a.y)*span/len)
    c.rotate(Math.atan2(b.y-a.y,b.x-a.x));stamp79(m,s,name,0,0,27,clamp(unit()*S*2,9,28));c.restore()
   }
   span-=len
  }
 }
 if(s.shape==='wire'){
  const ends=wire(m)
  if(ends){
   const pts=ends.map(project),len=dist(...ends),long=len>s.size+.01,ink=long?'#ffae72':col
   c.save();c.lineWidth=4;line(pts,'#161322');c.lineWidth=2;line(pts,ink,false,long)
   for(const q of pts)disc(q,selected===m&&!exporting?6:4,ink,'white')
   c.restore()
   if(selected===m&&!exporting)label({x:p.x,y:p.y-21},metres(len)+(long?' · acima de 15 m':''),ink,12)
   if(m.points?.length===2)return
  }else{
   line([p,project(tipOf(m))],'#ff788d',false,true)
   label({x:p.x,y:p.y-22},'Sem apoio · verifique o vão','#ffa8b5',11)
  }
 }

 // Keep the map free of badges. Point-only abilities still need a visible target.
 if(s.shape==='p'||s.key==='Sage2'&&m.broken===15||s.shape==='curve'&&m.points?.length&&polyLength(m)*S<3){
  const size=clamp(skillRadius(m)*2.4,21,46)
  stamp79(m,s,name,p.x,p.y,size,size)
  if(rival72(m.slot))disc({x:p.x+size*.34,y:p.y+size*.34},3,'#ff8195','#431e2b')
 }
 if(s.key==='Sova1')label({x:p.x,y:p.y+22},t<(m.end+m.t)/2?'1/2':'2/2','#aaffff',11)
}
function overlay(){
 if(ruler){
  const [a,b]=ruler.map(project)
  line([a,b],'#fff',false,true)
  for(const p of [a,b])disc(p,4,'#bb96fc','#fff')
  label({x:(a.x+b.x)/2,y:(a.y+b.y)/2-14},metres(dist(...ruler)))
 }
 if(tool==='erase'&&hover)disc(project(hover),eraseRadius,'#ff70883d','#ffa2b7')
 if(!exporting&&(drag?.brush||((waterBrush()||aim66==='brush68')&&hover&&!playing))){
  const m=drag?.brush
  const p=project(m?(m.points.at(-1)||m):hover)
  c.save();c.lineWidth=1.5;disc(p,clamp(unit()*S*.5,4,9),'#4ce8e8aa','#fff')
  if(m)label({x:p.x,y:p.y-18},metres(drag.length)+' / '+metres(drag.limit),drag.length>=drag.limit-.01?'#ffcb8a':'#fff',11)
  c.restore()
 }else if(tool==='skill'&&!drag&&hover&&!playing){
  const name=d.team[slot].name,a=preset(name,skill)
  c.save();c.globalAlpha=.65
  drawSkill({...hover,slot,skill,size:a.size,color:route72(slot),points:[],t,end:t+a.duration,angle:-rotation*Math.PI/2},project(hover),name)
  c.restore()
 }
 const m=selected?.type==='skill'?selected:null
 const s=tool==='skill'?preset(d.team[slot].name,skill):m?specFor(m):null
 if(layers['Mostrar área']&&s?.cast&&tool==='skill'&&!playing&&(hover||drag)){
  const origin=project(positionAt(d.team[m?m.slot:slot],m?m.t:t))
  const r=s.cast*unit()*S
  const q=m||hover
  if(q){
   const end=project(q),length=dist(origin,end)
   line([origin,end],length>r?'#ff748a':'#a2fcd4',false,true)
   label({x:end.x,y:end.y-27},metres(length/S)+' / '+s.cast+' m',length>r?'#ff8aa0':'#bcffdc',11)
  }
 }
 if(layers.Habilidades&&layers.Intervalos&&layers['Mostrar área']){
  const active=d.marks.filter(m=>m.type==='skill'&&visible(m)&&!compact73(m)&&specFor(m).smoke)
  for(let i=0;i<active.length;i++)for(const b of active.slice(i+1)){
   const a=active[i],r=dist(a,b),gap=r-a.size-b.size
   if(active.length>12&&a!==selected&&b!==selected)continue; if(gap>unit()*10||r<1)continue
   const angle=Math.atan2(b.y-a.y,b.x-a.x),x=project(plus(a,angle,a.size)),y=project(plus(b,angle,-b.size))
   const color=gap>0?'#ff8a87':'#8ef8c5'
   line([x,y],color)
   label({x:(x.x+y.x)/2,y:(x.y+y.y)/2-16},gap>0?'Vão '+metres(gap):'Sobreposição '+metres(Math.min(-gap,2*a.size,2*b.size)),color,11)
  }
 }
 if(placement&&hover&&!playing){c.save();c.globalAlpha=.78;portrait(project(hover),placement.name,agentRadius());c.restore()}
 const stamp=[version,slot,Math.floor(t*4),meta.rev,d.team[slot].name].join('/')
 if(lastClock!==stamp){
  lastClock=stamp
  for(const el of $('skills').querySelectorAll('[data-cd]')){
   const k=+el.dataset.cd,s=preset(d.team[slot].name,k)
   const last=d.marks.filter(m=>m.type==='skill'&&m.slot===slot&&m.skill===k&&m.t<=t).sort((a,b)=>b.t-a.t)[0]
   let txt=''
   if(last){
    const left=last.end-t
    const remaining=(s.key.startsWith('Viper')?last.end:last.t)+s.cd-t
    txt=left>0?Math.ceil(left)+'s ativo':remaining>0&&!conditional(s)?'↻ '+Math.ceil(remaining)+'s':''
   }
   if(el.textContent!==txt)el.textContent=txt
  }
 }
}
function conditional(s){return /^(Gekko|Killjoy2|Cypher1|Vyse1|Veto0)/.test(s.key)}
function describe(s){
 let parts=[]
 if(s.shape!=='p')parts.push(({o:'Raio',wire:'Vão máximo',curve:'Máximo',f:'Visão'})[s.shape]||'Extensão',s.metres+' m')
 if(widths[s.key])parts.push('· largura '+s.width+' m')
 if(s.shape==='f')parts.push('· '+s.angle+'°')
 if(s.cast)parts.push('· lançamento '+s.cast+' m')
 if(s.cd)parts.push('· ↻ '+s.cd+' s'+(conditional(s)?(/^(Gekko|Veto)/.test(s.key)?' após recolher':' após destruição'):''))
 return parts.join(' ').replace(/^· /,'')||'Marcador de posição'
}
function detailsFor(host,s){
 create(host,'small',describe(s))
 const cdPatch=s.cd===50||/^(Gekko|Veto0)/.test(s.key)?'13-00':/^(Killjoy2|Cypher1|Vyse1)/.test(s.key)?'13-10':null
 const note=notes[s.key]
 if(note){
  const a=create(host,'a','Riot '+note[0].replace('-','.')+' · '+note[1])
  a.href='https://playvalorant.com/en-us/news/game-updates/valorant-patch-notes-'+note[0]+'/'
  a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='font-size:12px;color:#cdb6ff'
 }
 if(cdPatch){const a=create(host,'a','Riot '+cdPatch.replace('-','.')+' · recarga '+s.cd+' s');a.href='https://playvalorant.com/en-us/news/game-updates/valorant-patch-notes-'+cdPatch+'/';a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='font-size:12px;color:#cdb6ff'}
 create(host,'small',note||cdPatch?'Demais medidas estimadas.':'Valores estimados para planejamento.')
}
let updateLock
function extras(){
 const style=create(document.head,'style')
 style.textContent='#skills [data-cd]{font-size:10px;color:#b0ffdc}#props small{line-height:1.35}#guide54{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}#guide54 button{font-size:12px;padding:6px}#tools{scrollbar-width:thin}#tools button{flex-shrink:0}@media(max-width:520px){#tools{gap:1px;padding:2px}#tools button,#color{min-width:24px;padding:0;flex:1}#tools svg{max-width:17px}#tip{max-height:45px;overflow:auto}}'
 const options=document.createElement('div');options.id='guide54';$('skills').before(options)
 function lock(){toggle.textContent=locked?'Realista · fixo':'Livre · ajustar';toggle.classList.toggle('on',locked)}
 const toggle=button(options,'',()=>{locked=!locked;lock();controls();mode(tool)})
 updateLock=lock;lock()
 button(options,'Régua',()=>{selected=null;mode('measure');hideDrawer()})
 const opt=create($('layers'),'label'),check=create(opt,'input');check.type='checkbox';check.checked=true
 create(opt,'span','Obstáculos 2D · visão e reconhecimento')
 check.onchange=()=>{clipWalls=check.checked;request()}
 const help=document.querySelector('aside > small')
 help.textContent='Padrões aproximados. O contorno 2D ignora alturas, caixas e portas. Recargas orientativas, sem simular cargas extras.'
 document.querySelector('.foot span').textContent='Simulação 2D · estimativas, sem altura ou ricochetes'
 const rulerBtn=button($('tools'),'↔',()=>{selected=null;mode('measure');inspector()})
 rulerBtn.title='Régua';rulerBtn.ariaLabel='Régua em metros';tools.measure=rulerBtn
 $('tools').insertBefore(rulerBtn,tools.erase)
 board.onpointerleave=()=>{hover=null;request()}
}
function initialAngle(map){
 return map==='Icebox'?3:['Ascent','Split','Abyss','Corrode','Haven'].includes(map)?1:0
}
const sideStart=(i=slot)=>rival72(i)?5:0
const locate=(predicate,i=slot)=>d.team.findIndex((a,j)=>sideStart(j)===sideStart(i)&&predicate(a))
function expandTeams(doc){
 if(doc.team.length===5)doc.team.push(...fresh(doc.map,doc.side).team.slice(5))
 return doc
}
function teamSwitch(){
 const row=create(document.querySelector('.bar'),'div');row.id='teams58';$('undo').before(row)
 for(const base of [0,5]){
  const b=button(row,'',()=>{
   pause();selected=null;slot=base
   const first=locate(a=>!a.vacant)
   if(first>=0)slot=first
   mode('select');inspector();hideDrawer();$('rail57').classList.remove('open')
  })
  b.ariaLabel=base?'Inimigos':'Aliados'
 }
}
function sideInfo(){
 const base=sideStart()
 for(const [i,b] of Array.from($('teams58').children).entries()){
  b.ariaPressed=i*5===base
  b.textContent=(i?'Inimigos':'Aliados')+' '+d.team.filter((a,j)=>!a.vacant&&sideStart(j)===i*5).length
 }
 document.querySelector('aside h3').textContent=base?'Inimigos':'Aliados'
}
const papers=['#fff0ad','#ffd5e3','#d2f6e2','#ddd5ff','#cceaff']
function noteLayout(m){
 const key=m.label+'|'+(W<520)
 if(noteLayout.cache.get(m)?.key===key)return noteLayout.cache.get(m)
 const limit=W<520?124:164,lines=[]
 c.save();c.font='600 13px system-ui'
 let line=''
 for(const ch of m.label){
  if(ch==='\n'||c.measureText(line+ch).width>limit){
   let cut=line.lastIndexOf(' ')
   if(ch==='\n'||cut<1)cut=line.length
   lines.push(line.slice(0,cut));line=line.slice(cut).trimStart()
  }
  if(ch!=='\n')line+=ch
 }
 lines.push(line)
 const result={key,lines,w:Math.max(78,...lines.map(x=>Math.ceil(c.measureText(x).width)+24)),h:lines.length*17+26}
 c.restore();noteLayout.cache.set(m,result);return result
}
noteLayout.cache=new WeakMap()
function paper(m,p){
 const {w,h,lines}=noteLayout(m)
 c.save();c.translate(p.x-w/2,p.y-h/2)
 c.shadowColor='#0005';c.shadowBlur=9;c.shadowOffsetY=4;c.fillStyle=papers[m.paper]||papers[0]
 c.beginPath();c.roundRect(0,0,w,h,7);c.fill();c.shadowColor='transparent'
 c.fillStyle='#16162d23';c.beginPath();c.moveTo(w-13,h);c.lineTo(w-13,h-13);c.lineTo(w,h-13);c.fill()
 c.fillStyle='#ffffffad';c.rotate(-.055);c.fillRect(w/2-17,-3,34,11);c.rotate(.055)
 c.font='600 13px system-ui';c.fillStyle='#292735';c.textAlign='left';c.textBaseline='middle'
 lines.forEach((line,i)=>c.fillText(line,12,22+i*17))
 if(selected===m&&!exporting){c.strokeStyle='#8264ff';c.lineWidth=2;c.beginPath();c.roundRect(-2,-2,w+4,h+4,8);c.stroke()}
 c.restore()
}
function editNote(m,isNew=false){
 const panel=dialog(isNew?'Novo post-it':'Editar post-it','Até 90 caracteres · arraste a nota para mover.')
 const input=create(panel,'textarea');input.maxLength=90;input.rows=3;input.placeholder='Ex. Esperar a smoke antes de entrar';input.value=m.label||''
 input.style.cssText='resize:none;border:0;padding:16px;border-radius:12px;font:600 16px system-ui;color:#25243a;width:100%'
 let shade=Number.isInteger(m.paper)&&papers[m.paper]?m.paper:0
 const palette=create(panel,'div');palette.className='row'
 const refresh=()=>{input.style.background=papers[shade];Array.from(palette.children).forEach((b,i)=>{b.textContent=i===shade?'✓':'';b.ariaPressed=i===shade})}
 papers.forEach((color,i)=>{
  const b=button(palette,'',()=>{shade=i;refresh()});b.style.cssText='background:'+color+';color:#282736;width:38px;height:38px;border-radius:50%'
  b.ariaLabel=['Baunilha','Rosa','Menta','Lavanda','Céu'][i]
 })
 refresh()
 button(panel,isNew?'Colar no mapa':'Salvar nota',()=>{
  const msg=input.value.trim()
  if(!msg){input.focus();return}
  if(!isNew&&!d.marks.includes(m))return $('modal').close()
  snapshot();m.label=msg;m.paper=shade;if(isNew)d.marks.push(m)
  selected=m;$('modal').close();mode('select');render();hideDrawer()
 }).className='primary'
 input.focus()
}

function fresh(map='Ascent',side='Ataque'){
 const spawn=maps[map][1].find(p=>p[1]?.includes(side==='Ataque'?'Atacante':'Defensor')||p[0].includes(side==='Ataque'?'Atacante':'Defensor'))
 const vertical=initialAngle(map)%2===0
 let x=spawn?.[2]??(vertical?500:side==='Ataque'?800:200),y=spawn?.[3]??(vertical?side==='Ataque'?850:150:500)
 return {map,side,title:'Nova estratégia',team:['Jett','Sova','Omen','Killjoy','KAY/O'].concat(['Jett','Sova','Omen','Killjoy','KAY/O']).map((name,i)=>({name,vacant:true,path:[{x:vertical?clamp(x,190,810)+(i%5-2)*86:clamp(x,60,940),y:vertical?clamp(y,60,940):clamp(y,190,810)+(i%5-2)*86,t:0}]})),marks:[]}
}
function icon(parent,name,j=0){
 const n=create(parent,'span');n.className='icon'
 n.style.backgroundImage='url("t-icons.webp")'
 n.style.backgroundPosition=j*25+'% '+agents[name][0]*100/29+'%'
 return n
}
function request(){if(!frame&&!playing)frame=requestAnimationFrame(()=>{frame=0;draw()})}
let blueprint,classic=false,light70
function tintMap(){
 const cv=blueprint=document.createElement('canvas')
 cv.width=img.naturalWidth;cv.height=img.naturalHeight
 const ctx=cv.getContext('2d')
 ctx.drawImage(img,0,0)
 const pixels=ctx.getImageData(0,0,cv.width,cv.height),v=pixels.data
 for(let k=0;k<v.length;k+=4){
  if(!v[k+3])continue
  const site=v[k]-v[k+2]>16
  const f=Math.max(0,Math.min(1,(v[k]-120)/118))
  v[k]=site?27:16+86*Math.sqrt(f);v[k+1]=site?87:50+181*Math.sqrt(f);v[k+2]=site?93:67+165*Math.sqrt(f)
 }
 ctx.putImageData(pixels,0,0)
 light70=document.createElement('canvas');light70.width=cv.width;light70.height=cv.height
 for(let k=0;k<v.length;k+=4){
  if(!v[k+3])continue
  const site=v[k]===27&&v[k+1]===87
  const base=Math.round(160-125*Math.min(1,(v[k+1]-50)/145))
  v[k]=site?96:base-18;v[k+1]=site?162:base;v[k+2]=site?166:base+17
  v[k+3]=Math.round(255*Math.pow(v[k+3]/255,.48))
 }
 light70.getContext('2d').putImageData(pixels,0,0)
}
function studio63(){
 const root=document.documentElement
 const theme=button(document.querySelector('header'),'',()=>set(!root.classList.contains('night63')))
 theme.id='theme63';$('library').before(theme)
 function set(dark){
  root.classList.toggle('night63',dark);if(d)request()
  theme.title=theme.ariaLabel=dark?'Usar tema claro':'Usar tema escuro'
  theme.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"><path d="'+(dark?'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0':'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z')+'"/></svg>'
  try{localStorage.setItem('lt.theme',dark?'dark':'light')}catch{}
 }
 let pref;try{pref=localStorage.getItem('lt.theme')}catch{}
 set(pref==='dark')
 const rail=$('rail57')
 const brief=button(rail,'Instruções',()=>{
  const list=dialog('Instruções da jogada','Confira as sugestões extraídas do PDF antes de apresentar.')
  const input=create(list,'textarea')
  input.value=typeof d.brief==='string'?d.brief:'';input.rows=12;input.maxLength=6000;input.placeholder='Objetivo, funções e execução…'
  button(list,'Aplicar',()=>{if(input.value!==d.brief){snapshot();d.brief=input.value;render()}$('modal').close()}).className='primary'
 })
 brief.id='brief63';$('pdf60').after(brief)
 const wrap=create(rail,'details');wrap.id='clean63'
 const wipe=$('wipe59'),heading=wipe.previousElementSibling
 if(heading.tagName==='H3')heading.hidden=true
 const clear=$('clear57'),all=clear.nextElementSibling
 create(wrap,'summary','Limpar prancheta')
 wipe.before(wrap);wrap.append(wipe,clear,all)
 const tools=$('tools')
 const dock=button(document.querySelector('#time .row'),'Agentes ⌄',()=>{
  const hidden=document.body.classList.toggle('fold63')
  dock.textContent=hidden?'Agentes ⌃':'Agentes ⌄';dock.ariaExpanded=String(!hidden)
 })
 dock.id='fold63';dock.ariaExpanded='true'
 create(document.head,'style').textContent=`
 html{--surface:#fff;--soft:#f4f6f9;--stroke:#e0e5eb;--fg:#172435;--sub:#54627a}
 #theme63{display:grid;place-items:center;background:transparent;padding:7px;border:none}
 header{gap:8px}
 #batch63{width:min(610px,95vw);padding:16px;overflow:auto;overscroll-behavior:contain}
 #batch63 nav,#batch63 label{display:flex;align-items:center;gap:8px}
 #batch63 h3{flex:1}
 #batch63 input{flex:none;width:17px;accent-color:#7256cf}
 #batch63>div section{padding:12px 2px;border:0;border-top:1px solid var(--stroke);border-radius:0;box-shadow:none}
 #batch63 section small{display:block;padding:4px 0}
 #batch63 p,#batch63 summary{font-size:13px;margin:8px 0;line-height:1.5}
 #batch63 summary{font-weight:600}
 #batch63>nav:last-of-type{position:sticky;bottom:0;background:var(--surface);padding:8px 0}
 #batch63 button{width:100%}
 #batch63 h3+button{width:auto}
 #batch63 textarea,#list textarea{width:100%;min-height:145px;border:1px solid var(--stroke);background:var(--soft);color:var(--fg);font:14px/1.55 system-ui;padding:10px;resize:vertical;border-radius:6px}
 #clean63{margin:14px 0;border-top:1px solid var(--stroke);padding-top:12px;font-size:12px}
 #clean63 button{width:100%;margin:3px 0}
 #brief63{border:1px solid var(--stroke);color:var(--fg);background:var(--surface)}
 #brief63[data-notes=true]:before{content:'●';color:#9776fc;margin-right:6px}
 body.fold63 #dock57{display:none}
 body #desk #tip{font-size:11px;padding:3px 8px} .night63 #who>small{background:var(--soft);color:var(--fg)}
 #rail57 #tools button{border-radius:7px;transition:background .12s}
 #rail57 #tools button[data-tool=spike] svg{fill:none;color:#058482}
 #rail57 #tools button.on svg{color:white}
 #rail57 #tools button small{font-weight:550}
 #rail57 #tools button:not(.on):hover{background:var(--soft)}
 #cards57 button+button:not([aria-pressed=true]){opacity:0}
 #cards57>div:hover button+button,#cards57 button+button:focus{opacity:1}
 #desk .bar,#timeline62,#time{font-size:13px}
 #rail57 #tools button.on{background:#3f4b64}
 #desk #title{font-weight:650}
 #rail57 #tools{border-bottom:1px solid var(--stroke);padding-bottom:8px}
 @media(min-width:851px) and (min-height:651px){
 #rail57 #tools button{min-height:42px;padding:4px 1px}
 #rail57 #tools button svg{width:18px;height:18px}
 #desk .bar{padding:6px 12px}
 #desk #title{font-size:15px}
 #fold63{font-size:12px}
 header .grow small{display:none}
 }
 @media(pointer:coarse){#cards57 button+button:not([aria-pressed=true]){opacity:1}}
 @media(max-width:850px),(max-height:650px){#fold63{display:none}body.fold63:not(.focus) #dock57{display:block}#deck60.show60>nav:last-child{gap:3px}#deck60.show60>nav:last-child select{max-width:94px}}
 @media(max-width:520px){header{gap:3px}header #theme63{padding:4px}header button{font-size:12px;padding:7px 5px}header img{display:none}}
 @media(max-width:355px){header .grow{display:none}header #theme63{margin-right:auto}header button{padding:6px 4px}}
 html.night63{color-scheme:dark;--surface:#131a24;--soft:#202b39;--stroke:#2b3747;--fg:#ecf1f8;--sub:#a9b8cd;--muted:#a9b8cd;--line:#2b3747;background:var(--surface)}
 .night63 :is(body,header,section,aside,dialog,.foot,#rail57>.row:first-child,aside>.row:first-child,#styles59,#tray59,#desk .bar,#deck60,#review62,#teams58,#tools,#sizes56,#layer59,#time,#dock57,#rail57,#desk,#filters57,#props,#who){background:var(--surface)!important;border-color:var(--stroke)!important;color:var(--fg)!important}
 .night63 :is(button,select,input:not([type=color]),textarea,summary,.clip,#stamp,#cards57 small,#skills small,#rail57 h3,#team small,.muted,#review62 p,#review62 small,.foot a){color:var(--fg)!important}
 .night63 :is(button:not(.primary,.on,.dot59,#play),select,input:not([type=color],[type=range]),textarea,#cards57 button:first-child,#timeline62 #steps57 button:not(.on),#deck60 input[type=file]){background:var(--soft)!important;border-color:var(--stroke)!important}
 .night63 :is(button.on,button.primary,#cards57 button:first-child.active,#teams58 button[aria-pressed=true]){background:#5844aa!important;color:white!important}
 .night63 #rail57 #tools button:not(.on){background:transparent!important}
 .night63 #rail57 #tools button:not(.on) svg{color:#afcce0}
 .night63 :is(button:hover,#rail57 #tools button:not(.on):hover){background:#394961!important}
 .night63 #cards57 button+button[aria-pressed=true]{color:#ffd578!important}
 .night63 #list textarea[style]{color:#25243a!important}
 .night63 .foot,.night63 small{color:var(--sub)}
 `
}

function workbench(){
 const stage=$('stage'),rail=$('rail57'),steps=$('steps57')
 const look=button(stage,'◩  Contraste',()=>{
  classic=!classic;look.textContent=classic?'◩  Original':'◩  Contraste'
  look.ariaPressed=!classic;request()
 })
 stage.querySelector('.zoom').append(look);look.id='contrast62';look.title='Alternar visual do mapa';look.ariaPressed='true'
 const time=$('time'),slot=create(time,'div')
 slot.id='timeline62';time.prepend(slot)
 const label=create(slot,'strong','Etapas')
 const back=steps.previousElementSibling
 function layout(){
  if(mobile.matches)back.after(steps)
  else slot.append(steps)
 }
 layout();mobile.addEventListener('change',layout)
 const drawer=button(document.querySelector('.bar'),'Painel ›',()=>{
  drawer.ariaExpanded=String(!document.body.classList.toggle('wide62'))
  drawer.textContent=document.body.classList.contains('wide62')?'‹ Painel':'Painel ›'
 })
 drawer.id='panel62';drawer.ariaExpanded='true'
 create(document.head,'style').textContent=`
 body{padding:0;gap:0;background:#fff;color:#192332}
 header{padding:8px 15px;border-bottom:1px solid #dce1e7}
 @media(min-width:521px){header h1{font-size:18px}}
 header img{width:34px}
 main{gap:0}
 body #desk,body aside,body #rail57,body #time,body #dock57{border:0;border-radius:0;box-shadow:none}
 body #stage{background:#081722}
 #desk .zoom #contrast62{width:auto;font-size:12px;padding:4px 7px;border-left:1px solid #39505b}
 #contrast62:hover{background:#183744}
 #desk .zoom{background:#102430;color:#edffff;border:1px solid #39505b;border-radius:6px;box-shadow:none}
 #desk .zoom button,#desk #scale{color:#e3f3f9}
 #desk .zoom button:hover{background:#224654}
 #desk #tip{background:#102430;color:#b6cdd8;padding:6px 10px}
 #desk #tip:before{content:none}
 body #time,body #dock57{border-top:1px solid #dfe4eb}
 #desk .bar{background:#f7f9fb}
 body button,body select,body input,#rail57 #tools button,#skills button,#cards57 button:first-child{border-radius:6px}
 #rail57 #tools button:not(.on),#skills button:not(.on){background:white;border-color:transparent}
 #rail57 #tools button:not(.on):hover,#skills button:not(.on):hover{background:#eef1f6}
 #rail57 #tools button:not(.on) svg{color:#405569}
 #rail57 #tools button.on{background:#142c3b}
 #rail57 #tools{gap:3px}
 #rail57 #tools button{flex-direction:column;justify-content:center;gap:3px;padding:7px 2px}
 #rail57 #tools button small{font-size:11px;font-weight:500}
 #rail57 h3:not(.grow){font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#667385}
 body #rail57 #pdf60{background:#162f40!important;color:#fff!important}
 #rail57 #pdf60:hover{opacity:.9}
 #cards57 button:first-child{background:#f0f3f6;border-color:transparent}
 #cards57 button:first-child:hover{background:#e8e2ff;transform:translateY(-2px)}
 #cards57 button:first-child.active{border-color:#694cc6}
 .foot{padding:4px 12px;background:#f7f9fb}
 #timeline62,#panel62{display:none}
 @media(min-width:851px) and (min-height:651px){
 body:not(.focus) main{grid-template-columns:194px minmax(0,1fr) clamp(225px,19vw,275px)}
 body.wide62:not(.focus) main{grid-template-columns:194px minmax(0,1fr)}
 body.wide62 aside{display:none}
 body #rail57{border-right:1px solid #dce1e7;padding:10px}
 body aside{border-left:1px solid #dce1e7}
 #rail57>small,#rail57>#brief63+h3{display:none}
 #rail57 #inks59{flex-wrap:wrap}
 #rail57 #tools{grid-template-columns:repeat(2,minmax(0,1fr))}
 #rail57 #tools button{min-height:50px}
 #desk .bar{padding:6px 10px}
 #desk .bar #panel62{display:block;font-size:12px;background:none;padding:6px}
 #time #timeline62{display:flex;align-items:center;gap:15px;margin:0 0 5px;font-size:12px}
 #timeline62 #steps57{flex:1;grid-template-columns:repeat(10,1fr);gap:2px;margin:0}
 #timeline62 #steps57 button{border:0;border-radius:2px;padding:3px;font-size:12px}
 #timeline62 #steps57 button:not(.on){background:#edf1f5;color:#49596a}
 #timeline62 #steps57 button:hover{box-shadow:inset 0 -2px #6244c1}
 #dock57{padding:4px 10px}
 }
 @media(max-width:850px),(max-height:650px){
 header{padding:5px}
 #desk .zoom #contrast62{font-size:0;width:30px;padding:1px}
 #desk .zoom #contrast62:after{content:'◩';font-size:16px}

 body #rail57,body aside{box-shadow:0 0 0 100vw #07172266}
 #rail57 #tools button{flex-direction:row;justify-content:flex-start;gap:7px;padding:8px}
 #desk .bar{padding:5px}
 }
 `
}

function load(){
 blueprint=null
 const next=img=new Image()
 mask=null;next.onload=()=>{if(img===next){readMask();tintMap();request()}};next.onerror=()=>tell('Não foi possível carregar o mapa. Reabra a prancheta.')
 next.src='/t-'+d.map+'.png'
}
function transform(){
 const narrow=W<580&&mobile.matches&&H>W*.7
 S=Math.min(W-(narrow?0:68),Math.max(60,H-(narrow?46:0)))/1000*zoom
 C={x:W/2+pan.x,y:H/2+pan.y-(narrow?21:0)}
}
function project(p){
 let x=p.x-500,y=p.y-500
 for(let i=0;i<rotation;i++)[x,y]=[-y,x]
 return {x:C.x+x*S,y:C.y+y*S}
}
function pos(e,free=false){
 const r=board.getBoundingClientRect()
 let x=(e.clientX-r.left-C.x)/S,y=(e.clientY-r.top-C.y)/S
 for(let i=0;i<rotation;i++)[x,y]=[y,-x]
 return free?{x:x+500,y:y+500}:{x:clamp(x+500),y:clamp(y+500)}
}
function at(p){return positionAt(p,t)}
function positionAt(p,t){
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
function portrait(p,name,r,j=0,i=slot){
 if(!atlas.naturalWidth)return
 c.save();c.beginPath();c.roundRect(p.x-r,p.y-r,r*2,r*2,r*.23)
 c.fillStyle=!rival72(i)?'#85dace':'#ffa2ab';c.fill()
 if(i===slot&&!exporting){c.strokeStyle='#fff';c.lineWidth=2;c.stroke()}
 c.clip()
 c.drawImage(atlas,j*96,agents[name][0]*96,96,96,p.x-r,p.y-r,2*r,2*r);c.restore()
}
function visible(m){return studio69.permits(m)&&t>=m.t&&t<=m.end&&layers[m.type==='skill'?'Habilidades':m.type==='text'?'Textos':'Rotas']}
function mark(m){
 const p=project(m),l=m.size*S,col=m.color,name=d.team[m.slot].name
 if(m.type==='skill'){
  c.save()
  if(studio69.simulation()&&specFor(m).smoke)c.globalAlpha*=clamp((m.end-t)/.8,0,1)
  drawSkill(m,p,name);c.restore()
 }else if(paintable(m))ink59(m)
 else if(m.type==='text')return paper(m,p)
 else if(['spike','enemy'].includes(m.type))marker59(p,m.type)
 else line([p,...m.points.map(project)],col,m.type==='arrow')
 if(m===selected&&!playing&&!exporting&&m.type!=='arrow'&&m.type!=='skill'){c.setLineDash([3,3]);disc(p,m.type==='skill'?skillRadius(m)+5:17,'transparent','#fff');c.setLineDash([])}
}
function draw(){
 if(!d||!W)return
 transform()
 c.clearRect(0,0,W,H);c.lineWidth=2;c.lineCap='round';c.lineJoin='round';c.textAlign='center';c.textBaseline='middle'
 if(img?.naturalWidth){
  c.save();c.translate(C.x,C.y);c.rotate(rotation*Math.PI/2);c.globalAlpha=!classic&&!document.documentElement.classList.contains('night63')?1:.87
  c.drawImage(classic||!blueprint?img:document.documentElement.classList.contains('night63')?blueprint:light70,-500*S,-500*S,1000*S,1000*S);c.restore()
 }
 for(const [n,area,x,y] of maps[d.map][1]){
  if(n==='Ponto'){
   const [sx,sy]=sites72[d.map]?.[area]||[x,y]
   label(project({x:sx,y:sy}),area,'#fff1bc',clamp(S*26,12,20))
  }
  else if(layers.Chamadas&&(zoom>=1.45||n==='Principal'||n==='Pátio'))label(project({x,y}),n,undefined,11)
 }
 if(layers.Rotas)d.team.forEach((p,i)=>{
  if(p.vacant||!studio69.allowed(i))return
  const pts=p.path.map(project);line(pts,route72(i),true,true)
  if(i===slot&&!playing&&pts.length>1)for(const q of pts)disc(q,4,route72(i),'#13111c')
 })
 const areas=[],rest=[]
 for(const m of d.marks)if(m!==drag?.target&&visible(m)){
  if(m.type==='skill'&&!compact73(m)&&!marker80(specFor(m))&&specFor(m).shape==='o')areas.push(m)
  else rest.push(m)
 }
 // Larger fields underneath. A selected field is brought forward without moving it.
 areas.sort((a,b)=>b.size-a.size)
 const active=!playing&&!exporting&&areas.includes(selected)?selected:null
 if(active)areas.push(...areas.splice(areas.indexOf(active),1))
 const timers=[]
 for(let i=0;i<areas.length;i++){
  const m=areas[i]
  c.save()
  for(let j=0;j<i;j++){
   const q=areas[j]
   if(dist(q,m)<(q.size+m.size)*.82){c.globalAlpha=m===active ? .77 : .56;break}
  }
  mark(m);c.restore()
  if(specFor(m).smoke)timers.push(m)
 }
 for(const m of rest)mark(m)
 const labels=[]
 for(const m of timers){
  const p=project(m),l=m.size*S+11
  let y=p.y+l>H-9?p.y-l:p.y+l
  const dir=y>H/2?-1:1
  while(labels.some(q=>Math.abs(q.x-p.x)<35&&Math.abs(q.y-y)<17))y+=dir*18
  labels.push({x:p.x,y})
  label({x:p.x,y},Math.max(0,Math.ceil(m.end-t))+'s','#fff',mobile.matches?12:11)
 }
 if(drag?.brush)mark(drag.brush)
 d.team.forEach((a,i)=>{
  if(a.vacant||!studio69.allowed(i))return
  const p=project(at(a)),r=agentRadius()
  portrait(p,a.name,r,0,i)
 })
 overlay();draw61();studio69.paint()
 if(workshop74&&!exporting)for(const peer of workshop74.peers){
  const p=project(peer);disc(p,5,'#b270fa','#fff');label({x:p.x,y:p.y-14},String(peer.name).slice(0,18))
 }
 if(room71?.dot){const q=project(room71.dot);disc(q,15,'#ff314444');disc(q,5,'#ff3144','white')}
 refreshStep();refresh66();$('tray59').hidden=!selected||!!drag||playing||!visible(selected);$('stamp').textContent=fmt(t)+' / 01:40';$('scrub').value=t
 if($('needle'))$('needle').style.left='calc('+t+'% + '+98*(1-t/100)+'px)'
}
let playbackFrame
function pause(){playing=false;cancelAnimationFrame(playbackFrame);$('play').classList.remove('running')}
function tick(now){
 if(!playing)return
 t=Math.min(100,t+(now-last)*((room71&&!room71.host?room71.speed:studio69.speed())||parseFloat($('speed').value))/1000);last=now;draw()
 if(t<100)playbackFrame=requestAnimationFrame(tick);else pause()
}
function seek(time){hide61();pause();t=clamp(Math.round(time*10)/10,0,100);request()}
function snapshot(){
 if(tool==='skill'&&!d.team[slot])return
 undo.push(JSON.stringify(d));if(undo.length>35)undo.shift()
 redo=[];changed()
}
function changed(){if(studio69.active())studio69.reset();dirty=true;version++;$('status').textContent='Alterações locais';request()}
function restore(from,to){
 if(!from.length)return
 pause();to.push(JSON.stringify(d));const base=sideStart();d=JSON.parse(from.pop());if(!d.team[slot])slot=base;selected=null;mode('select');changed();render()
}
function mode(key){
 popup78.hidden=true
 aim66=null
 hide61()
 hover=null;if(key!=='measure')ruler=null
 if(key!=='place')placement=null
 if(d.team[slot].vacant&&['route','skill'].includes(key))key='select'
 $('place55').hidden=!placement
 if(placement)$('place55').textContent='Posicione '+placement.name+' · Cancelar ×'
 board.style.cursor='';tool=key;sideInfo();refreshDock()
 for(const k in tools)tools[k].classList.toggle('on',k===key)
 document.querySelectorAll('#quick70 [data-key]').forEach(el=>el.classList.toggle('on',el.dataset.key===key))
 $('tip').textContent=({place:'Toque no mapa para colocar o agente.',select:d.team.every(a=>a.vacant)?'Escolha um agente abaixo e toque no mapa para posicioná-lo.': 'Arraste o ícone ou a área para mover. Use o ponto branco para ajustar a direção e o alcance.',route:'Escolha um instante e toque no destino do agente. Cada toque no mesmo instante substitui a posição.',skill:agents[d.team[slot].name][2][skill][0]+' · '+describe(preset(d.team[slot].name,skill))+' · '+({wire:'Arraste de uma ponta à outra. Depois mova os extremos ou o centro.',curve:'Desenhe a curva.',b:'Arraste para orientar. Gire pela ponta.'}[preset(d.team[slot].name,skill).shape]||(locked?'Arraste para orientar.':'Arraste para ajustar.')),measure:'Arraste entre dois pontos para medir.',pan:'Arraste o mapa. Use + e − para ajustar o zoom.',erase:'Toque ou deslize sobre os traços. Desfazer recupera o gesto inteiro.',arrow:'Escolha a seta e arraste. Para ajustar a trajetória, mova os pontos brancos.',pen:'Desenhe com o mouse ou o dedo. Q desenha e W apaga.',enemy:'Toque para sinalizar perigo.',spike:'Toque no mapa para posicionar a Spike.',text:'Toque no mapa para colar um post-it.'})[key]||'Arraste no mapa para desenhar.'
 if(waterBrush()){board.style.cursor='crosshair';$('tip').textContent='Maré Alta · Segure e desenhe a parede. Solte para finalizar.'}
 request()
}
function keyframe(p,point){
 const time=Math.round(t*10)/10
 p.path=p.path.filter(k=>k.t!==time);p.path.push({...point,t:time});p.path.sort((a,b)=>a.t-b.t)
}
const scales={agents:100,skills:100}
function agentRadius(){return (W<520?clamp(39*S,9,13):17)*scales.agents/100}
function skillRadius(m){return Math.max(5,(!marker80(specFor(m))&&specFor(m).shape==='o'?clamp(m.size*S*.56,8,14):14)*scales.skills/100)}
function sizeControls(){
 const box=create(document.querySelector('aside'),'details')
 $('team').before(box)
 box.id='sizes56';create(box,'summary','Tamanho dos ícones')
 create(document.head,'style').textContent=`
 #sizes56{border:1px solid var(--line);border-radius:12px;padding:9px 10px;margin:4px 0;font-size:13px}
 #sizes56 summary{cursor:pointer;color:var(--accent)}
 .size56{display:grid;gap:3px;margin:7px 0;font-size:12px}
 .size56 div{display:flex;gap:6px;align-items:center}
 .size56 input[type=range]{width:0;min-width:0;flex:1;padding:0;accent-color:var(--accent);height:32px}
 .size56 button{width:33px;height:33px;padding:0;font-size:18px}
 `
 for(const [key,label] of [['agents','Agentes'],['skills','Habilidades']]){
  try{const v=Number(localStorage.getItem('lt.scale.'+key));if(v>=50&&v<=250)scales[key]=v}catch{}
  const row=create(box,'div');row.className='size56'
  const title=create(row,'span'),bar=create(row,'div')
  const minus=button(bar,'−',()=>set(scales[key]-10))
  const input=create(bar,'input');Object.assign(input,{type:'range',min:50,max:250,step:10,ariaLabel:label})
  const plusBtn=button(bar,'+',()=>set(scales[key]+10))
  minus.ariaLabel='Diminuir '+label;plusBtn.ariaLabel='Aumentar '+label
  function set(v,save=true){
   const n=scales[key]=clamp(v,50,250);title.textContent=label+' · '+n+'%';input.value=n
   minus.disabled=n<=50;plusBtn.disabled=n>=250
   if(save){try{localStorage.setItem('lt.scale.'+key,n)}catch{}request()}
  }
  input.oninput=()=>set(+input.value);set(scales[key],false)
 }
}
function skillSize(host,m,s){
 const row=create(host,'div');row.className='size56'
 const curve=s.shape==='curve'&&m.points.length&&polyLength(m)>0
 const current=()=>curve?polyLength(m):m.size
 const title=create(row,'span'),bar=create(row,'div')
 const minus=button(bar,'−',()=>set(current()*.9)),input=create(bar,'input')
 const up=button(bar,'+',()=>set(current()*1.1))
 minus.ariaLabel='Diminuir alcance';up.ariaLabel='Aumentar alcance'
 let max=800
 if(curve)for(const p of m.points)for(const k of ['x','y']){
  const delta=p[k]-m[k]
  if(delta)max=Math.min(max,current()*(delta>0?1000-m[k]:-m[k])/delta)
 }
 const min=Math.min(max,unit()*.2)
 Object.assign(input,{type:'range',min,max,step:'any',ariaLabel:'Alcance em metros'})
 function refresh(){
  input.value=current()
  title.textContent=(curve?'Curva':s.shape==='o'?'Raio':s.shape==='wire'?'Vão máximo':'Extensão')+' · '+metres(current())
  input.setAttribute('aria-valuetext',metres(current()))
  minus.disabled=current()<=min+.001;up.disabled=current()>=max-.001
 }
 let editing=false
 function set(n,continuous=false){
  if(selected!==m)return
  if(!editing)snapshot()
  editing=continuous
  if(locked){locked=false;updateLock()}
  const value=clamp(n,min,max)
  if(curve){
   const ratio=value/current()
   for(const p of m.points)for(const k of ['x','y'])p[k]=clamp(m[k]+(p[k]-m[k])*ratio)
  }
  m.size=Math.max(1,value)
  const field=host.querySelector('input[data-size]')
  if(field)field.value=+(m.size/unit()).toFixed(1)
  refresh();request()
 }
 input.oninput=()=>set(+input.value,true);input.onchange=()=>{editing=false}
 refresh()
}

function controls(){
 const host=$('props');host.replaceChildren()
 const m=selected
 if(m){
  const field=(key,label,min,max,step=1)=>{
   let row=create(host,'label',label),el=create(row,'input')
   if(key==='size')el.dataset.size='true'
   el.type='number';el.min=min;el.max=max;el.step=step
   const factor=key==='size'?maps[d.map][0]:key==='angle'?Math.PI/180:1
   el.value=+(m[key]/factor).toFixed(1)
   el.onchange=()=>{snapshot();if(key==='size'&&m.type==='skill'){locked=false;updateLock()}m[key]=clamp(+el.value,min,max)*factor;if(m.end<m.t)m.end=m.t;controls();tracks()}
  }
  create(host,'strong',m.type==='skill'?agents[d.team[m.slot].name][2][m.skill][0]:'Marcação')
  if(m.type==='skill'&&specFor(m).key==='Sage2'){
   create(host,'strong','Blocos da barreira')
   const blocks=create(host,'div');blocks.className='row'
   for(let j=0;j<4;j++){
    const block=button(blocks,j+1,()=>{snapshot();m.broken=(m.broken||0)^(1<<j);controls();request()})
    block.title='Quebrar ou restaurar bloco '+(j+1);block.style.opacity=m.broken&(1<<j)?'.4':'1'
   }
  }
  if(m.type==='skill'){
   const toggle=button(host,compact73(m)?'Mostrar área':'Ocultar área',()=>{
    snapshot()
    const show=compact73(m)
    if(show&&!layers['Mostrar área'])$('areas73').click()
    m.iconOnly=!show;aim66=null;controls();request()
   })
   toggle.title='Área desta habilidade'
  }
  if(m.type==='skill')button(host,'Lineup',()=>studio69.lineup(m))
  if(m.type==='text')button(host,'Editar post-it',()=>editNote(m))
  field('t','Início (s)',0,100,.1);field('end','Fim (s)',m.t,150,.1)
  const s=m.type==='skill'?specFor(m):null
  if(s){
   if(linear61(s)||s.shape==='curve'){
    create(host,'small',s.shape==='curve'?'Puxe os pontos brancos para remodelar a parede.':'Arraste a ponta branca para girar e ajustar a extensão.')
    button(host,'Inverter direção',()=>{
     snapshot()
     if(s.shape==='curve'&&m.points.length){
      const path=[{x:m.x,y:m.y},...m.points].reverse()
      Object.assign(m,path.shift());m.points=path
     }
     m.angle=Math.atan2(-Math.sin(m.angle),-Math.cos(m.angle));controls()
    })
   }
   if(s.shape==='wire'){
    const ends=wire(m)
    create(host,'small',(ends?metres(dist(...ends))+' · ':'')+'Arraste cada ponta para ajustar. Mova o centro para deslocar o fio inteiro.')
    button(host,'Encaixar nas paredes',()=>{
     const auto=wire({...m,points:[],size:s.size})
     if(!auto)return tell('Sem dois apoios próximos. Ajuste as pontas manualmente.')
     snapshot();setWire(m,...auto);controls()
    })
   }else if(s.shape!=='p'){
    skillSize(host,m,s)
    create(host,'small','Ajustar a medida ativa o modo Livre.')
   }else create(host,'small','Ajuste este marcador em Tamanho dos ícones → Habilidades.')
   detailsFor(host,s)
   button(host,'Restaurar padrão',()=>{snapshot();m.size=s.size;m.end=Math.min(150,m.t+s.duration);m.points=[];controls();tracks()})
  }
  if(m.type==='circle'||(s&&!['p','curve','wire'].includes(s.shape)))field('size','Raio ou extensão (m)',.2,Math.floor(800/maps[d.map][0]),.1)
  if(s&&!['p','o'].includes(s.shape)&&!m.points.length)field('angle','Direção (°)',-180,180)
  const remove=button(host,m.type==='skill'?'Excluir habilidade':'Excluir marcação',()=>remove59(m))
  remove.className='remove59';host.prepend(remove)
  create(host,'hr')
 }else if(tool==='erase'){
  const row=create(host,'label','Tamanho da borracha'),el=create(row,'input')
  Object.assign(el,{type:'range',min:5,max:32,value:eraseRadius})
  el.oninput=()=>{eraseRadius=+el.value;request()}
 }else if(d.team[slot].path.length>1){
  const p=d.team[slot]
  for(const k of p.path.slice(1)){
   const row=create(host,'div');row.className='row'
   button(row,'Posição · '+fmt(k.t),()=>seek(k.t))
   button(row,'×',()=>{snapshot();p.path.splice(p.path.indexOf(k),1);render()})
  }
 }
}
// Preserve original indices 0–9. Extra players carry an explicit team flag.
let placement=null
function roster(index=locate(p=>p.vacant)){
 const extra=index<0, current=extra?{vacant:true}:d.team[index]
 const list=dialog(current.vacant?'Biblioteca de agentes':'Trocar '+current.name,current.vacant?'Escolha um agente e toque no mapa. Você pode repetir agentes.':'Escolha quem vai ocupar essa posição.')
 const panel=create(list,'div');panel.id='agents55'
 const search=create(panel,'input');search.type='search';search.placeholder='Buscar agente';search.ariaLabel='Buscar agente'
 const groups=[]
 for(const role of ['Iniciador','Duelista','Sentinela','Controlador']){
  const group=create(panel,'div');groups.push(group)
  create(group,'h3',role==='Sentinela'?'Sentinelas':role==='Duelista'?'Duelistas':role+'es')
  const grid=create(group,'div');grid.className='portraits55'
  for(const name of Object.keys(agents).filter(n=>agents[n][1]===role).sort()){
   const used=locate(a=>!a.vacant&&a.name===name,index)
   const el=button(grid,'',()=>{
    if(!extra&&d.team[index]!==current){$('modal').close();return tell('A estratégia mudou. Selecione novamente.')}
    if(used===index&&!current.vacant){$('modal').close();return}
    if(!current.vacant&&d.marks.some(m=>m.slot===index&&m.type==='skill')&&!confirm('Trocar agente e remover as habilidades anteriores? A rota será mantida.'))return
    $('modal').close();selected=null;if(!extra)slot=index
    if(current.vacant){
     placement={name,index};mode('place');hideDrawer();inspector()
    }else{assignAgent(index,name);mode('select');render();showDrawer()}
   })
   el.ariaLabel=name;el.dataset.name=name;icon(el,name);create(el,'span',name)
   if(used>=0){el.className='used';el.title='Usar outra vez'}
  }
 }
 const empty=create(panel,'small','Nenhum agente encontrado.');empty.hidden=true
 search.oninput=()=>{
  const norm=v=>v.toLowerCase().replace(/[^a-z0-9]/g,'')
  for(const group of groups){
   for(const b of group.querySelectorAll('button'))b.hidden=!norm(b.dataset.name).includes(norm(search.value))
   group.hidden=!group.querySelector('button:not([hidden])')
  }
  empty.hidden=groups.some(g=>!g.hidden)
 }
 $('modal').scrollTop=0
}
function assignAgent(i,name,point){
 snapshot()
 if(i<0){
  i=d.team.length
  d.team.push({name,enemy:rival72(slot),path:[{x:500,y:500,t:0}]})
  slot=i
 }
 const a=d.team[i]
 a.name=name;delete a.vacant
 if(point)a.path=[{...point,t:0}]
 d.marks=d.marks.filter(m=>m.slot!==i||m.type!=='skill')
}
function initRoster(){
 create(document.head,'style').textContent=`
 #agents55 input{width:100%;position:sticky;top:0;z-index:1;background:#211d30}
 #agents55 h3{margin:15px 0 7px;font-size:12px;color:#cbb2ff;letter-spacing:.06em}
 .portraits55{display:grid;grid-template-columns:repeat(auto-fit,minmax(60px,1fr));gap:5px}
 #agents55 button{position:relative;text-align:center;font-size:11px;padding:6px 0;border-radius:12px}
 #agents55 button:hover,#agents55 button:focus-visible{border-color:var(--accent);background:#392954}
 #agents55 .icon{display:block;margin:0 auto 4px;width:44px;height:44px;border-radius:10px}
 #agents55 .used:after{content:'✓';position:absolute;top:2px;right:2px;background:#9af1d4;color:#111;border-radius:50%;width:16px}
 #team .vacant{border:1px dashed #655878;border-radius:12px;min-height:52px;font-size:20px;color:#c6acf9}
 #team button{min-width:0;overflow:hidden;text-overflow:ellipsis}
 #who{flex-wrap:wrap}#who button{font-size:12px;flex:auto}
 #agentsOpen{width:100%;font-size:13px;margin-bottom:9px}
 #place55{position:absolute;left:50%;transform:translateX(-50%);bottom:49px;z-index:2;background:#241935;border:1px solid #ac89fe;border-radius:18px;padding:6px 10px;font-size:12px;white-space:nowrap}
 #skills button .icon{background-color:#33294b;border-radius:9px}
 #props small,#props a{display:block;margin:4px 0}
 `
 const open=button($('team').parentNode,'＋ Biblioteca de agentes',()=>roster());open.id='agentsOpen';$('who').before(open)
 const place=button($('stage'),'',()=>{mode('select');inspector()});place.id='place55';place.hidden=true
}

function inspector(){
 quickUpdate()
 lastClock=''
 const p=d.team[slot],a=agents[p.name],team=$('team'),who=$('who'),list=$('skills')
 team.replaceChildren();who.replaceChildren();list.replaceChildren()
 d.team.forEach((person,i)=>{
  if(sideStart(i)!==sideStart())return
  if(person.vacant){
   const add=button(team,'+',()=>roster(i));add.className='vacant';add.ariaLabel='Adicionar agente '+(i%5+1);return
  }
  let el=button(team,'',()=>{slot=i;selected=null;mode('select');inspector()})
  icon(el,person.name);create(el,'span',person.name);el.classList.toggle('on',slot===i)
 })
 const full=locate(a=>a.vacant)<0
 $('agentsOpen').textContent=full?'＋ Adicionar agente':'＋ Biblioteca de agentes'
 $('guide54').style.display=p.vacant?'none':'flex'
 $('guide54').previousElementSibling.hidden=p.vacant
 if(p.vacant){
  create(who,'small','Escolha um agente e toque no mapa para definir a posição inicial.')
  $('desc').textContent='';controls();return
 }
 icon(who,p.name)
 const col=create(who,'div');col.className='grow'
 create(col,'strong',p.name);create(col,'br');create(col,'small',a[1])
 const actions=create(who,'div');actions.className='row';actions.style.width='100%'
 button(actions,'Trocar',()=>roster(slot))
 button(actions,'Remover',()=>{
  if(!confirm('Remover '+p.name+', a rota e as habilidades desse agente?'))return
  snapshot();p.vacant=true;p.path=p.path.slice(0,1)
  d.marks=d.marks.filter(m=>m.slot!==slot||m.type!=='skill')
  selected=null;slot=Math.max(sideStart(),locate(a=>!a.vacant));mode('select');render()
 })
 a[2].forEach(([name,key,desc],i)=>{
  let el=button(list,'',()=>{skill=i;selected=null;mode('skill');inspector();hideDrawer()})
  el.dataset.key70=key;icon(el,p.name,i+1).style.boxShadow='inset 0 -4px '+effect72(p.name,i);create(el,'small').dataset.cd=i;create(el,'span',name).className='grow';create(el,'small',key)
  el.title=desc;el.classList.toggle('on',tool==='skill'&&skill===i)
 })
 $('desc').textContent=tool==='skill'?a[2][skill][2].replace(/<[^>]+>/g,''):''
 controls()
 if(tool==='skill')detailsFor($('props'),preset(p.name,skill))
}
function tracks(){
 const root=$('tracks');root.replaceChildren()
 d.team.forEach((p,i)=>{
  if(p.vacant)return
  const row=create(root,'div');row.className='track'
  const tag=create(row,'div');icon(tag,p.name);create(tag,'span',(rival72(i)?'− ':'+ ')+p.name).style.color=route72(i)
  const rail=create(row,'div');rail.className='rail'
  rail.onclick=e=>{const r=rail.getBoundingClientRect();slot=i;seek((e.clientX-r.left)/r.width*100);selected=null;mode('select');inspector()}
  function clip(start,end,key,m){
   const el=create(rail,'span',key);el.className='clip'
   el.style.cssText='left:'+start+'%;width:'+Math.min(100-start,end-start)+'%;background:'+route72(i)+(m?'88':'33')+';border:1px solid '+route72(i)
   if(m){el.title=agents[p.name][2][m.skill][0];el.onclick=e=>{e.stopPropagation();slot=i;seek(start);selected=m;mode('select');inspector();showDrawer()}}
  }
  if(p.path.length>1)clip(0,p.path.at(-1).t,'→')
  d.marks.filter(m=>m.slot===i&&m.type==='skill').forEach(m=>clip(m.t,m.end,agents[p.name][2][m.skill][1],m))
 })
 create(root,'div').id='needle';request()
}
function render(){
 if($('brief63'))$('brief63').dataset.notes=String(!!d.brief)
 $('map').value=d.map;$('side').value=d.side;$('title').value=d.title
 if(!img||!img.src.endsWith('/t-'+d.map+'.png'))load()
 inspector();tracks();mode(tool)
}
function hideDrawer(){document.querySelector('aside').classList.remove('open')}
function showDrawer(){if(mobile.matches){document.querySelector('aside').classList.add('open');$('close').hidden=false}}
// Selection includes filled areas. Erasing and right-click deletion still
// require the original outline or centre, even inside a large ultimate.
function preferSkill65(hit,p,nearest){
 if(hit?.type!=='skill')return false
 const delta=dist(hit,p)*S
 return nearest>agentRadius()&&delta<nearest
}
function grab65(p,touch){
 const extra=touch?10:5
 let body,icon,nearest=Infinity
 for(const m of d.marks){
  if(m.type!=='skill'||!visible(m))continue
  const dx=p.x-m.x,dy=p.y-m.y,r=Math.hypot(dx,dy)*S
  const s=specFor(m),radius=skillRadius(m)
  if(r<nearest&&Math.max(Math.abs(dx),Math.abs(dy))*S<=radius+extra){
   icon=m;nearest=r
  }
  if(small80(m))continue
  let inside=false
  if(['r','b','w'].includes(s.shape)){
   const along=dx*Math.cos(m.angle)+dy*Math.sin(m.angle)
   const across=Math.abs(dy*Math.cos(m.angle)-dx*Math.sin(m.angle))
   inside=along*S>=-extra&&(along-m.size)*S<=extra&&across*S<=Math.max(2,s.width*unit()*S)/2+extra
  }else if(s.shape==='o')inside=r<=m.size*S
  else if(s.shape==='f'){
   const diff=Math.atan2(dy,dx)-m.angle
   inside=r<=m.size*S&&Math.cos(diff)>=Math.cos(s.angle*Math.PI/360)
  }
  if(inside&&body!==selected)body=m
 }
 return icon||findMark(p,touch?16:12)||body
}

let aim66=null
const directional=m=>m?.type==='skill'&&(linear61(specFor(m))||['curve','wire'].includes(specFor(m).shape))
function endpoint(m){
 if(isWire(m))return wire(m)?.[1]||tipOf(m)
 if(specFor(m).shape==='curve'&&m.points.length)return m.points.at(-1)
 return tipOf(m)
}
// Keep all vertices together when a curved wall or wire hits a board edge.
function shiftSkill(m,orig,dx,dy){
 const vertices=[orig,...orig.points]
 for(const q of vertices){
  dx=clamp(dx,-q.x,1000-q.x);dy=clamp(dy,-q.y,1000-q.y)
 }
 const shift=q=>({x:clamp(q.x+dx),y:clamp(q.y+dy)})
 Object.assign(m,shift(orig),{points:orig.points.map(shift)})
}

function action66(key){
 if(!directional(selected)||!visible(selected))return
 hide61()
 aim66=aim66===key?null:key
 board.style.cursor=aim66?'crosshair':''
 request()
}
function refresh66(){
 const on=!compact73(selected)&&directional(selected)&&tool==='select'&&!playing&&visible(selected)
 if($('rotate71'))$('rotate71').hidden=!on||specFor(selected).key!=='Sage2'
 const tray=$('tray59')
 if(!on)aim66=null
 tray.classList.toggle('directional',on)
 tray.classList.toggle('water68',on&&specFor(selected).key==='Harbor0')
 $('brush68').ariaPressed=String(aim66==='brush68')
 for(const key of ['move66','end66'])$(key).ariaPressed=String(aim66===key)
 if(!on){tray.classList.remove('low66');return}
 const a=project(selected),b=project(endpoint(selected))
 tray.classList.toggle('low66',Math.min(a.y,b.y)<65&&Math.max(a.x,b.x)>W-330)
 const wireMode=isWire(selected)
 if(aim66==='brush68'){$('tip').textContent='Desenhe a nova parede. Toque em Pincel para cancelar.';return}
 $('tip').textContent=aim66?(aim66==='move66'?(wireMode?'Toque onde quer o centro do fio.':'Toque onde a habilidade deve começar.'):'Toque onde a habilidade deve terminar.')+' Repita o botão para cancelar.':wireMode?'Arraste cada ponta ou mova o fio pelo centro.':specFor(selected).shape==='curve'?'Mova a parede pelo ícone. Arraste os pontos brancos para fazer curvas.':'Arraste para mover ou use a ponta para girar e ajustar o alcance.'
}
function grabDirection(point,e){
 const m=selected
 if(compact73(m)||!directional(m)||!visible(m))return false
 const start=dist(m,point)*S,end=dist(endpoint(m),point)*S
 const action=aim66
 if(isWire(m)){
  if(!action)return false
  const ends=wire(m)
  if(!ends)return false
  aim66=null;snapshot()
  if(!m.points.length)setWire(m,...ends)
  if(action==='move66'){
   shiftSkill(m,m,point.x-m.x,point.y-m.y)
   drag.hit=m;drag.orig=structuredClone(m)
  }else{
   drag.wire=m;drag.other=ends[0];drag.first=false
   setWire(m,ends[0],{x:clamp(point.x),y:clamp(point.y)})
  }
  drag.moved=true;request();return true
 }
 const knots=handles61(m)
 if(!action&&knots.slice(0,-1).some(q=>dist(point,q)*S<Math.min(end,start,15)))return false
 const isEnd=action? action==='end66':end<start&&end<=(e.pointerType==='mouse'?16:23)
 if(!action&&!isEnd&&start>Math.min(18,m.size*S*.36))return false
 aim66=null
 if(isEnd)drag.handle={m,index:knots.length-1,knots,original:structuredClone(m.points)}
 else{drag.hit=m;drag.orig=structuredClone(m)}
 if(action){
  snapshot()
  if(isEnd)edit61(drag.handle,point)
  else{shiftSkill(m,m,point.x-m.x,point.y-m.y);drag.orig=structuredClone(m)}
  drag.moved=true
 }
 board.style.cursor=isEnd?'crosshair':'grabbing'
 request()
 return true
}

function pick(e){
 if(drag||!d||e.button!==0)return
 pause();if(e.pointerType!=='touch')board.setPointerCapture(e.pointerId)
 let point=pos(e,tool==='select'&&directional(selected)&&aim66!=='move66'),hit=tool==='select'?grab65(point,e.pointerType!=='mouse'):null
 drag={id:e.pointerId,point,x:e.clientX,y:e.clientY,pan:{...pan},kind:tool}
 if(waterBrush()||aim66==='brush68'&&selected&&specFor(selected).key==='Harbor0'){
  const target=aim66==='brush68'?selected:null
  if(!target&&d.marks.length>=250){drag=null;return tell('Limite de marcações atingido.')}
  const s=preset('Harbor',0),start=Math.round(t*10)/10
  drag.target=target;drag.length=0;drag.limit=locked?s.size:800
  drag.brush={...(target||{slot,type:'skill',skill:0,t:start,end:Math.min(150,start+s.duration),color:effect72(d.team[slot].name,skill)}),...pos(e),size:s.size,points:[],angle:0}
  hover=null;request();return
 }
 if(tool==='place'&&placement){
  assignAgent(placement.index,placement.name,point);drag=null;mode('select');render();return
 }
 if(tool==='pan')return
 if(tool==='select'){
  if(grabDirection(point,e))return
  const knots=handles61(selected)
  const index=knots.map((q,i)=>[dist(point,q)*S,i]).sort((a,b)=>a[0]-b[0])[0]
  if(index&&index[0]<(e.pointerType==='mouse'?10:15)&&index[0]<dist(point,selected)*S&&!(hit?.type==='skill'&&hit!==selected&&dist(point,hit)*S<=skillRadius(hit))){
   drag.handle={m:selected,index:index[1],knots,original:structuredClone(selected.points)}
   return
  }
 }
 if(tool==='select'&&!compact73(hit)&&directional(hit)&&!isWire(hit)&&dist(point,endpoint(hit))*S<12&&dist(point,endpoint(hit))<dist(point,hit)){
  selected=hit;slot=hit.slot;if(grabDirection(point,e))return
 }
 if(tool==='select'&&isWire(hit)&&visible(hit)){
  point={x:clamp(point.x),y:clamp(point.y)};drag.point=point
  const ends=wire(hit)||[hit,tipOf(hit)]
  const delta=ends.map(q=>dist(point,q)*S),k=delta[0]<=delta[1]?0:1
  if(delta[k]<15&&delta[k]<dist(hit,point)*S){
   selected=hit;slot=hit.slot;drag.wire=hit;drag.other=ends[1-k];drag.first=!k;inspector();request();return
  }
 }
 if(tool==='select'&&selected?.type==='arrow'&&visible(selected)){
  const node=[selected,...selected.points].find(q=>dist(q,point)*S<11)
  if(node){drag.node=node;return}
 }

 const chosen=focus78
 focus78=null
 selected=null
 if(tool==='erase'){wipe(point);return}
 if(tool==='measure'){ruler=[point,point];request();return}
 if(tool==='select'){
  const near=d.team.map((p,i)=>p.vacant?Infinity:dist(at(p),point)*S+(sideStart(i)===sideStart()?0:.01)),min=Math.min(...near),i=min<=Math.max(18,agentRadius()+3)?near.indexOf(min):-1
  const forced=chosen?.type==='skill'&&d.marks.includes(chosen)&&visible(chosen)&&
   (dist(chosen,point)*S<skillRadius(chosen)+5||!small80(chosen)&&(specFor(chosen).shape==='o'?dist(chosen,point)<=chosen.size:proximity(point,chosen)<6))
  if(forced)hit=chosen
  const ai=d.team.indexOf(chosen)
  if(ai>=0&&dist(at(chosen),point)*S<=agentRadius()+5){slot=ai;drag.person=chosen}
  else if(!forced&&i>=0&&!preferSkill65(hit,point,min)){slot=i;drag.person=d.team[i]}
  else if(hit){selected=hit;slot=hit.slot;drag.hit=hit;drag.orig=structuredClone(hit);board.style.cursor='grabbing'}
  else drag.kind='pan'
  inspector();request();return
 }
 if(tool==='route'){t=Math.round(t*10)/10;snapshot();keyframe(d.team[slot],point);drag=null;render();return}
 if(d.marks.length>=250){drag=null;return tell('Limite de marcações atingido.')}
 t=Math.round(t*10)/10;const mark={...point,slot,type:tool,t,points:[],angle:-rotation*Math.PI/2,end:100,size:32,color:$('color').value}
 if(tool==='text'){
  drag=null;editNote(mark,true);return
 }
 if(tool==='skill'){
  const spec=preset(d.team[slot].name,skill)
  Object.assign(mark,{skill,size:spec.size,end:Math.min(150,t+spec.duration),color:effect72(d.team[slot].name,skill)})
 }
 snapshot()
 if(tool==='spike')d.marks=d.marks.filter(m=>m.type!=='spike')
 if(paintable(mark))Object.assign(mark,{weight,dotted})
 if(tool==='arrow'){mark.style=arrowStyle;mark.points.push({...point})}
 d.marks.push(mark);selected=drag.fresh=mark
 if(tool==='text'){drag=null;mode('select');render()}
}
function move(e){
 if(!drag&&d&&(tool==='place'||tool==='skill'||tool==='erase'||aim66==='brush68')){hover=pos(e);request();return}
 if(!drag||drag.id!==e.pointerId)return
 if(drag.brush){paintWater(e);return}
 const p=pos(e,directional(drag.handle?.m)||directional(drag.hit)),a=drag.point,x=e.clientX-drag.x,y=e.clientY-drag.y
 if(drag.kind==='erase'){wipe(p);return}
 if(drag.kind==='measure'){ruler[1]=p;request();return}
 if(!drag.moved&&Math.hypot(x,y)<3)return
 if(drag.handle){
  if(!drag.moved)snapshot()
  edit61(drag.handle,p)
 }else if(drag.wire){
  if(!drag.moved)snapshot()
  setWire(drag.wire,...(drag.first?[p,drag.other]:[drag.other,p]))
 }else if(drag.node){
  if(!drag.moved)snapshot()
  Object.assign(drag.node,p)
 }else if(drag.kind==='pan'){
  pan={x:clamp(drag.pan.x+x,-S*500,S*500),y:clamp(drag.pan.y+y,-S*500,S*500)}
 }else if(drag.person||drag.hit){
  if(!drag.moved){t=Math.round(t*10)/10;snapshot()}
  if(drag.person)keyframe(drag.person,p)
  else if(directional(drag.hit))shiftSkill(drag.hit,drag.orig,p.x-a.x,p.y-a.y)
  else{
   const translate=q=>({x:clamp(q.x+p.x-a.x),y:clamp(q.y+p.y-a.y)})
   Object.assign(drag.hit,translate(drag.orig),{points:drag.orig.points.map(translate)})
  }
 }else if(drag.fresh){
  const m=drag.fresh
  if(m.type==='pen'&&dist(p,m.points.at(-1)||a)*S>2&&m.points.length<400)m.points.push(p)
  if(m.type==='arrow'){
   if(m.style==='straight')m.points=[p]
   else if(dist(p,m.points.at(-1))*S>3&&m.points.length<400)m.points.push(p)
   else if(m.points.length>1)m.points[m.points.length-1]=p
  }
  if(isWire(m))setWire(m,a,p)
  else if(['circle','skill'].includes(m.type)){
   if(m.type==='circle'||!locked||specFor(m).key==='Breach1')m.size=clamp(dist(p,a),1,locked&&m.type==='skill'?specFor(m).size:800)
   m.angle=Math.atan2(p.y-a.y,p.x-a.x)
  }
 }
 drag.moved=true;request()
}
function finish(e){
 if(!drag||drag.id!==e.pointerId)return
 if(drag.brush){finishWater(e);return}
 if(isWire(drag.fresh)&&!drag.moved){
  const m=drag.fresh,ends=wire(m)
  if(ends)setWire(m,...ends)
  else{
   const q=plus(m,m.angle,m.size*.4),b=plus(m,m.angle,-m.size*.4)
   setWire(m,{x:clamp(b.x),y:clamp(b.y)},{x:clamp(q.x),y:clamp(q.y)})
  }
 }
 if(drag.fresh?.type==='arrow'){
  const m=drag.fresh
  if(m.style!=='straight')bends(m)
  if(m.points.length===1&&m.style!=='straight'){
   const b=m.points[0];m.points.unshift({x:(m.x+b.x)/2,y:(m.y+b.y)/2})
  }
 }
 if(drag.hit&&!drag.moved&&!['skill','arrow','pen'].includes(drag.hit.type)){showDrawer();$('props').scrollIntoView({block:'nearest'})}
 const stacked=!drag.moved&&(drag.person||drag.hit?.type==='skill')&&e.type==='pointerup'&&stack78(drag)
 if(!stacked&&drag.person&&!drag.moved)show61(slot)
 if(drag.fresh&&tool!=='pen')mode('select')
 if(drag.hit||drag.handle)board.style.cursor=''
 drag=null;tracks();inspector();request()
}
function resetView(){pan={x:0,y:0};setZoom(1)}
function setZoom(z){hide61();zoom=clamp(z,.7,4);$('scale').textContent=Math.round(zoom*100)+'%';request()}
function replace(doc,record={}){
 disconnect74()
 stop71();$('archive71').hidden=!record.mine
 studio69.reset()
 ruler=hover=null;pause();d=expandTeams(doc);meta=record;dirty=false;version++;undo=[];redo=[];slot=Math.max(0,d.team.findIndex(a=>!a.vacant));selected=null;t=0;rotation=initialAngle(d.map);resetView();mode('select')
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
  $('archive71').hidden=!meta.mine;dirty=version!==stamp
  $('status').textContent=dirty?'Alterações locais':mode==='private'?'Privada':'Compartilhada'
  $('modal').close();tell(mode==='private'?'Estratégia salva na sua biblioteca.':'Salva na biblioteca da equipe.')
 }catch(err){$('modal').close();tell(err.message)}finally{busy=false}
}
function dialog(title,info){
 pause();$('modal').querySelector('h3').textContent=title;$('info').textContent=info
 $('list').replaceChildren();$('modal').showModal();return $('list')
}
const local63=[]
async function library(){
 const list=dialog('Biblioteca','Abra uma estratégia ou crie uma nova.')
 button(list,'＋ Nova estratégia',()=>{if(leave()){replace(fresh(d.map,d.side));$('modal').close()}})
 button(list,'Salvar cópia privada',()=>save('private',true))
 try{
  for(const entry of local63)button(list,entry.title+' · Local',()=>{if(leave()){replace(structuredClone(entry));changed();$('modal').close()}})
  if(!window.frameElement?.connect&&local63.length)return
  const rows=await api({op:'list'})
  for(const r of rows)button(list,r.title+' · '+r.map+'  /  '+(r.mine?'Minha':'Equipe')+' · '+({private:'Privada',edit:'Colaborativa',view:'Leitura'})[r.mode],async()=>{
   if(!leave())return
   try{const {doc,...record}=await api({op:'read',id:r.id});replace(doc,record);$('modal').close()}
   catch(e){$('info').textContent=e.message}
  })
 }catch(e){$('info').textContent=e.message}
}
async function sync(){
 if(workshop74)return
 if(room71||$('shelf70')||studio69.active()||!meta.id||meta.mode==='private'||busy||readBusy||dirty||drag||playing||document.hidden||document.querySelector('#deck60[open]')||$('modal').open||document.activeElement?.matches('input,select'))return
 const old=meta,stamp=version
 readBusy=true
 try{
  const {doc,...r}=await api({op:'read',id:meta.id,rev:meta.rev})
  if(doc&&!room71&&meta===old&&stamp===version&&!busy&&!dirty&&!playing&&!drag){
   meta=r;d=expandTeams(doc);selected=null;undo=[];redo=[];mode('select');render();tell('Estratégia atualizada pela equipe.')
  }
 }catch(e){if(meta===old){$('status').textContent='Sincronização pausada';if(!old.mine&&old===meta&&e.message==='Estratégia indisponível.')replace(fresh())}}
 finally{readBusy=false}
}
let refreshDock=()=>{},refreshStep=()=>{}
function workspace(){
 const main=document.querySelector('main'),bar=document.querySelector('.bar'),aside=document.querySelector('aside')
 const rail=create(main,'section');rail.id='rail57';main.prepend(rail)
 const head=create(rail,'div');head.className='row';create(head,'h3','Prancheta').className='grow'
 const close=()=>rail.classList.remove('open')
 button(head,'Fechar',close).id='hide57'
 const open=button(bar,'☷ Ferramentas',()=>{document.body.classList.remove('focus');hideDrawer();rail.classList.add('open')});open.id='open57';bar.prepend(open)
 const mapRow=create(rail,'div');mapRow.className='row';mapRow.append($('map'),$('side'))
 create(rail,'h3','Sequência')
 create(rail,'small','Cada etapa dura 10 segundos.')
 const steps=create(rail,'div');steps.id='steps57'
 const stage=()=>Math.min(9,Math.floor(t/10))
 for(let i=0;i<10;i++){
  const b=button(steps,i+1,()=>{seek(i*10);selected=null;mode('select');inspector();close()})
  b.title=fmt(i*10)+' – '+fmt(i*10+10);b.ariaLabel='Etapa '+(i+1)+' · '+b.title
 }
 let lastStep=-1
 refreshStep=()=>{
  const k=stage()
  if(k===lastStep)return
  lastStep=k
  Array.from(steps.children).forEach((b,i)=>{b.classList.toggle('on',i===k);b.ariaPressed=i===k})
  $('clear57').textContent='Limpar etapa '+(k+1)
 }
 create(rail,'h3','Ferramentas')
 const names={select:'Selecionar',pan:'Mapa',pen:'Desenhar',arrow:'Seta',circle:'Área',text:'Post-it',enemy:'Alerta',spike:'Spike',measure:'Régua',erase:'Borracha'}
 rail.append($('tools'))
 for(const [k,b] of Object.entries(tools)){
  if(!b.querySelector('svg')){const symbol=b.textContent;b.textContent='';create(b,'span',symbol)}
  create(b,'small',names[k]);b.addEventListener('click',close)
 }
 const color=create(rail,'label','Cor do desenho');color.className='row';color.append($('color'))
 create(rail,'h3','Limpeza')
 const clean=all=>{
  pause()
  const k=stage(),within=x=>all||Math.min(9,Math.floor(x/10))===k
  const count=d.marks.filter(m=>within(m.t)).length+d.team.reduce((n,a)=>n+a.path.filter(p=>p.t>0&&within(p.t)).length,0)
  if(!count)return tell('Nenhuma marcação ou rota neste trecho.')
  if(!confirm('Apagar '+count+' marcações ou pontos de rota '+(all?'de toda a estratégia':'da etapa '+(k+1))+'? Os agentes e posições iniciais ficam.'))return
  snapshot();selected=null;mode('select')
  d.marks=d.marks.filter(m=>!within(m.t))
  for(const a of d.team)a.path=a.path.filter(p=>p.t===0||!within(p.t))
  render();close();tell('Limpeza concluída. Use ↶ para desfazer.')
 }
 button(rail,'Limpar etapa',()=>clean(false)).id='clear57'
 button(rail,'Limpar todas as etapas',()=>clean(true))
 button(rail,'?  Como usar',()=>{
  const list=dialog('Guia da prancheta','As medidas são aproximações em 2D.')
  for(const [i,txt] of ['Escolha mapa e lado em Prancheta. No celular, abra Ferramentas.','Escolha Aliados ou Inimigos, selecione um retrato na faixa inferior e toque no mapa. A estrela salva favoritos neste navegador.','Toque no retrato de quem já está no mapa para abrir as habilidades. Escolha uma e arraste no mapa.','Avance uma etapa e mova o agente para criar uma rota. Use ▶ para assistir e Trilhas para ver os tempos.','Use Q para desenhar e W para apagar. Em Seta, escolha Reta, Curva ou Dobras e arraste. Delete apaga o item selecionado.','Use Salvar para guardar a estratégia. Em Compartilhar, você também pode baixar a imagem.'].entries())create(list,'p',(i+1)+'. '+txt)
 }).id='help57'
 const help=$('help57');head.insertBefore(help,$('hide57'));help.textContent='Guia';help.ariaLabel='Como usar'
 $('undo').ariaLabel='Desfazer';$('redo').ariaLabel='Refazer'
 const track=button($('time').firstElementChild,'Trilhas',()=>$('stamp').click());track.id='track57'
 $('stamp').addEventListener('click',()=>track.classList.toggle('on',$('time').classList.contains('expand')))
 const dock=create(document.body,'section');dock.id='dock57';$('time').after(dock)
 const filters=create(dock,'div');filters.id='filters57'
 const cards=create(dock,'div');cards.id='cards57'
 cards.onwheel=e=>{if(!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&cards.scrollWidth>cards.clientWidth){e.preventDefault();cards.scrollLeft+=e.deltaY}}
 let favorites=new Set(),filter='Todos',signature=''
 try{favorites=new Set(JSON.parse(localStorage.getItem('lt.favorites')||'[]'))}catch{}
 const tabs=['Todos','No mapa','★ Favoritos','Iniciador','Duelista','Sentinela','Controlador']
 for(const f of tabs)button(filters,f,()=>{filter=f;cards.scrollLeft=0;refreshDock()})
 refreshDock=()=>{
  const sig=JSON.stringify([filter,Array.from(favorites),d.team.map(a=>a.vacant?'':a.name),slot,placement?.name])
  if(sig===signature)return
  signature=sig
  Array.from(filters.children).forEach((b,i)=>{b.classList.toggle('on',tabs[i]===filter);b.ariaPressed=tabs[i]===filter})
  const scroll=cards.scrollLeft;cards.replaceChildren()
  for(const name of Object.keys(agents).sort()){
   const idx=locate(a=>!a.vacant&&a.name===name)
   if(!(filter==='Todos'||filter==='No mapa'&&idx>=0||filter==='★ Favoritos'&&favorites.has(name)||agents[name][1]===filter))continue
   const card=create(cards,'div')
   const b=button(card,'',()=>{
    pause();close();selected=null
    if(idx>=0&&filter==='No mapa'){slot=idx;mode('select');inspector();showDrawer();aside.scrollTop=0;return}
    const index=locate(a=>a.vacant)
    if(index>=0)slot=index
    placement={name,index};mode('place');inspector();hideDrawer()
   })
   b.ariaLabel='Selecionar '+name;b.title=name+' · '+agents[name][1];icon(b,name);create(b,'small',(idx>=0?'✓ ':'')+name)
   b.classList.toggle('active',idx===slot&&!placement||placement?.name===name)
   if(idx>=0)b.style.borderBottomColor=route72(idx)
   const star=button(card,favorites.has(name)?'★':'☆',()=>{
    if(favorites.has(name))favorites.delete(name);else favorites.add(name)
    try{localStorage.setItem('lt.favorites',JSON.stringify([...favorites]))}catch{}
    refreshDock()
   })
   star.ariaLabel='Favoritar '+name;star.ariaPressed=favorites.has(name)
  }
  if(!cards.children.length)create(cards,'small',filter==='No mapa'?'Escolha um agente em Todos e toque no mapa.':'Marque uma estrela em Todos para criar seus favoritos.')
  cards.scrollLeft=scroll
 }
 $('drawer').addEventListener('click',close)
 $('focus').addEventListener('click',close)
 document.addEventListener('keydown',e=>{
  if(document.querySelector('#deck60[open]'))return
  if(e.key==='Escape')close()
  if(e.ctrlKey||e.metaKey||e.altKey||$('modal').open||e.target.matches('input,select,textarea')||drag)return
  if(/^[1-4]$/.test(e.key)){const b=filters.children[2+Number(e.key)];b.click();b.scrollIntoView({block:'nearest',inline:'nearest'})}
 })
 const style=create(document.head,'style')
 style.textContent=`
body{padding:10px;gap:7px;background:#090910}
main{grid-template-columns:222px minmax(0,1fr) 266px;gap:7px}
section,aside{border-radius:14px}
#rail57{padding:12px;overflow:auto;scrollbar-width:thin}
#rail57 h3{font-size:14px;margin:14px 0 5px}
#rail57 .row h3{margin:0 0 10px}
#rail57 select{width:50%;padding:9px 4px;background:#252130;font-weight:600;font-size:13px}
#steps57{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:9px}
#steps57 button{padding:7px 0;border-radius:8px}
#rail57>#tools{display:grid;grid-template-columns:repeat(2,1fr);position:static;max-height:none;width:auto;border:0;padding:0;gap:5px}
#rail57 #tools button{display:flex;align-items:center;gap:5px;width:auto;min-height:38px;font-size:16px;border:1px solid #302c40;background:#1c1a26;padding:5px}
#rail57 #tools button svg{margin:0!important}
#rail57 #tools small{font-size:11px;color:inherit}
#rail57 button:hover,#cards57 button:hover,#filters57 button:hover{border-color:#b897ff;background:#322849;color:white}
#rail57 #tools .on,#steps57 .on,#filters57 .on,#track57.on{background:#bb9bff;color:#1c1034;font-weight:650}
#rail57 label{justify-content:space-between;margin:6px 0;font-size:12px;color:var(--muted)}
#rail57 #color{flex:none;width:56px}
#rail57>button{width:100%;margin:3px 0;font-size:12px}
#rail57 #help57{color:#c8adff;padding:4px 8px;font-size:12px;margin-bottom:8px}#rail57>.row:first-child{position:sticky;top:-12px;background:#121119;padding-top:5px;z-index:1}#rail57 #hide57{margin-bottom:8px;font-size:12px}
#hide57,#open57,#tracks,body.focus #rail57,body.focus #dock57{display:none}
#time.expand #tracks{display:block;max-height:110px;overflow:auto}
#time{padding:6px 10px}
#dock57{display:flex;align-items:center;gap:10px;padding:7px;flex:none}
#filters57{display:flex;flex-wrap:wrap;align-content:center;width:285px;gap:4px;flex:none}
#filters57 button{font-size:11px;padding:6px 7px;border-radius:8px}
#cards57{display:flex;gap:5px;overflow-x:auto;scrollbar-width:thin;scrollbar-color:#56486f transparent;align-items:center;min-height:76px;flex:1}
#cards57>div{position:relative;flex:none}
#cards57 button:first-child{padding:0;width:67px;border-bottom-width:2px;background:linear-gradient(150deg,#312946,#17151f)}
#cards57 .icon{display:block;margin:auto;border-radius:9px;width:52px;height:52px;background-color:transparent}
#cards57 small{font-size:11px;color:#efeafa}
#cards57 button.active{border-color:var(--accent);background:#483260}
#cards57 button+button{position:absolute;right:0;top:0;width:24px;height:24px;padding:0;background:#12111bd9;border:none;font-size:16px;color:#fff}
#cards57 button[aria-pressed=true]{color:#ffd580}
#tip{max-height:52px;overflow:auto}
#stage{background:radial-gradient(#ffffff13 .8px,transparent 1px) 0 0/19px 19px,radial-gradient(ellipse,#211b32,#0c0c14)}
#track57{font-size:12px}
@media(max-width:1100px){main{grid-template-columns:191px minmax(0,1fr) 243px}#rail57{padding:7px}#rail57 #tools button{gap:2px;padding:3px}#rail57 #tools small{font-size:10px}}
@media(max-width:850px),(max-height:650px){
 body{padding:4px;gap:4px;min-height:0}
 #rail57{display:none;position:absolute;inset:0 auto 0 0;width:min(266px,95%);z-index:5;padding:12px;box-shadow:10px 0 30px #0009}
 #rail57.open,#open57,#hide57{display:block}
 #rail57 #tools small{font-size:12px}
 #rail57 #tools button{padding:7px;gap:7px}
 #open57{font-size:12px}
 #dock57{display:block;padding:3px}
 #cards57,#filters57{width:100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;gap:4px}
 #filters57{padding-bottom:3px}
 #filters57 button{flex:none;padding:6px}
 #cards57{min-height:56px}
 #cards57 button:first-child{width:58px}
 #cards57 .icon{width:38px;height:38px}
 #cards57 small{font-size:10px}
 #stage{min-height:0}
 #time{padding:3px}
 #time.expand #tracks{max-height:76px}
 #tip{max-height:37px}
 .bar input{flex-basis:100%;padding:4px 7px}
 #time .row{gap:2px}
 #time button,#time select{padding:5px 3px;font-size:11px}
 #time #scrub{width:0;flex:1}
 #time #play{width:29px;height:29px}
 #time #start{display:none}
 #time.expand #start{display:block}
 body.focus #open57{display:none}
}
@media(max-height:540px) and (orientation:landscape){
 .bar input{flex-basis:12%}
 #dock57{display:flex}#filters57{width:240px;flex-wrap:wrap}#filters57 button{padding:4px}
 #cards57{min-height:53px}#cards57 .icon{height:34px;width:34px}
 #place55{bottom:4px;left:auto;right:4px;transform:none}
}
`
}

function polish(){
 create(document.head,'style').textContent=`
 html{--accent:#6747cb;--line:#dedee7;--muted:#656576;background:#eeeef3;color:#242332;color-scheme:light}
 body{background:#eeeef3;gap:10px;padding:12px;letter-spacing:-.015em}
 header{padding:2px 4px}header h1{font-size:21px}
 section,aside,dialog{background:#fff;box-shadow:0 3px 12px #35324807;border-color:#dddde7;border-radius:18px}
 button,select,input{background:#f6f6f9;color:#292837;border-color:#e4e4eb;transition:background .15s,border-color .15s}
 button:hover,select:hover{background:#eeebfe;border-color:#c6baee}
 button.primary,#rail57 #tools .on,#steps57 .on,#filters57 .on,#track57.on,#guide54 .on{background:#6446c7;color:white;border-color:#6446c7}
 #play:before{border-left-color:white}
 #rail57>.row:first-child,aside>.row:first-child{background:#fff}
 #rail57 select{background:#f3f3f7}
 #rail57 #tools{background:#fff;gap:6px}
 #rail57 #tools button{background:#f6f6f9;border-color:#ebebf1;color:#39384a;font-weight:500;gap:6px}
 #rail57 #tools button:hover,#rail57 button:hover,#filters57 button:hover{color:#5636aa;background:#f0ebff}
 #rail57 #help57{background:#f4f1ff;color:#6546c7}
 #teams58{display:flex;background:#ececf1;padding:3px;gap:3px;border-radius:13px}
 #teams58 button{background:none;border:1px solid transparent;color:#646478;font-size:12px;padding:7px 10px;font-weight:650}
 #teams58 button[aria-pressed=true]{background:white;box-shadow:0 1px 5px #27254718;color:#2057b5}
 #teams58 button:last-child[aria-pressed=true]{color:#bd2847}
 #teams58 button:before{content:'';display:inline-block;width:8px;height:8px;border-radius:50%;background:#488aff;margin-right:5px}
 #teams58 button:last-child:before{background:#ef5774}
 #stage{background:radial-gradient(#ffffff16 .85px,transparent 1px) 0 0/18px 18px,radial-gradient(ellipse,#363843,#20212b)}
 .zoom{background:#fff;border:0;box-shadow:0 3px 10px #12122133}
 #tip{background:#f6f5fc;color:#514779}
 #tip:before{content:'✦';margin-right:7px;color:#795acf}
 #cards57 button:first-child{background:linear-gradient(155deg,#eeeef5,#fafafd);border-color:#e5e4ed}
 #cards57 button.active,#cards57 button:first-child:hover{background:#ebe5ff;border-color:#8569dc}
 #cards57 small{color:#282636;font-weight:600}
 #cards57 button+button{background:#fff;color:#605580;border:1px solid #e6e2f2}
 #cards57 button[aria-pressed=true]{color:#965407;background:#fff1bf}
 #team .vacant{border-color:#c4bed9;color:#82749e;background:#faf9fd}
 #team .on{color:#5537ad}
 #skills button{padding:7px;border-radius:13px;gap:7px;background:white;font-weight:600}
 #skills button:hover,#skills button.on{background:#f1edff;color:#51389d;border-color:#a28ada}
 #skills button .icon{width:38px;height:38px;background-color:#333445;outline:3px solid #333445;border-radius:10px;margin:3px}
 #skills button.on .icon{outline-color:#6747cb;background-color:#6747cb}
 #skills button small:last-child{padding:3px 6px;background:#ecebf2;color:#464657;border-radius:6px;font-weight:700}
 #skills [data-cd]{color:#006752}#skills [data-cd]:empty{display:none}
 #agents55 input{background:#faf9fd}#agents55 h3,#props a{color:#6446c7!important}
 #agents55 button:hover,#agents55 button:focus-visible{background:#f0ecff;color:#443579}
 #place55{color:white}.rail{background:repeating-linear-gradient(to right,#39315215 0 1px,transparent 1px 10%);border-color:var(--line)}
 .foot a{color:#5d46ac}#desc{line-height:1.5}#time .clip{color:#171725}
 #title{border-color:transparent;background:none;font-weight:650}
 #title:focus{background:#f6f6f9}
 @media(max-width:1140px){.bar{gap:4px}.bar input{min-width:65px}.bar #teams58 button{padding:7px 5px;font-size:11px}}
 @media(max-width:850px),(max-height:650px){
 body{padding:4px;gap:4px}header h1{font-size:16px}
 .bar{padding:4px}.bar #teams58{order:4}.bar #teams58 button{font-size:11px;padding:6px 4px}
 .bar input{flex:1 1 70px;font-size:12px;padding:4px}#drawer{margin-left:auto}
 #place55{font-size:11px}
 }
 @media(max-width:520px){header h1{font-size:0}header{padding:0}.bar #teams58{order:5}.bar input{order:4;flex-basis:30%}}
 @media(max-width:365px){.bar #teams58 button{font-size:10px;padding:6px 3px}.bar #teams58 button:before{margin-right:3px}}
 `
}

const pictograms={
 spike:'M9 5 12 2 15 5V14L12 18 9 14Z M5 6V16L9 21H15L19 16V6 M12 7V12',
 enemy:'M10.3 4a2 2 0 0 1 3.4 0l8.1 14a2 2 0 0 1-1.7 3H3.9a2 2 0 0 1-1.7-3Z M12 9V13 M12 17h.01',
 circle:'M12 3a9 9 0 1 1-9 9M3 9l1-2M6 5l2-1M12 12l6-6M14 6h4v4',
 pen:'M3 17 16 4q2-2 4 0t0 4L7 21H3Z M14 6l4 4M3 17l4 4M12 21h9',
 arrow:'M3 19C11 19 8 6 16 6H21M16 1l5 5-5 5',
 text:'M4 3H20V15L14 21H4Z M14 21V15H20M8 8h8M8 12h4',
 measure:'M2 16L16 2 22 8 8 22Z M6 12l3 3M10 8l3 3M14 4l3 3',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7'
}
const glyph59=k=>'<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="'+pictograms[k]+'"/></svg>'
let arrowStyle='straight',weight=3,dotted=false,exporting=false,quickUpdate=()=>{}
const paintable=m=>m&&['pen','arrow','circle'].includes(m.type)
function marker59(p,k){
 const spike=k==='spike'
 c.save();c.translate(p.x,p.y);c.shadowBlur=7;c.shadowColor='#0008'
 if(spike){
  c.scale(1.32,1.32);c.translate(-12,-12)
  const path=new Path2D(pictograms.spike)
  c.lineWidth=5;c.strokeStyle='#03131c';c.stroke(path);c.shadowBlur=0
  c.lineWidth=2;c.strokeStyle='#62ffe1';c.stroke(path)
  c.fillStyle='#fff';c.fillRect(11,6,2,7);c.restore();return
 }
 c.beginPath();c.roundRect(-15,-15,30,30,15)
 c.fillStyle=spike?'#ffda86':'#ff667b';c.fill();c.shadowBlur=0
 c.strokeStyle='#211c26';c.lineWidth=2;c.stroke();c.translate(-12,-12)
 c.stroke(new Path2D(pictograms[k]));c.restore()
}
// Preserve bends while discarding redundant pointer samples.
function bends(m){
 const all=[m,...m.points],keep=new Set([0,all.length-1]),todo=[[0,all.length-1]]
 while(todo.length&&keep.size<28){
  const [i,j]=todo.pop();let best=m.style==='bend'?10:4,at=-1
  for(let n=i+1;n<j;n++){const delta=segment(all[n],all[i],all[j])*S;if(delta>best){best=delta;at=n}}
  if(at>=0){keep.add(at);todo.push([i,at],[at,j])}
 }
 m.points=m.points.filter((_,i)=>keep.has(i+1))
}
function route59(m){
 const pts=[m,...m.points]
 if(m.style!=='curve'||pts.length<3)return pts
 const path=[m]
 for(let i=1;i<pts.length-1;i++){
  const a=path.at(-1),b=pts[i],q=pts[i+1],end=i===pts.length-2?q:{x:(q.x+b.x)/2,y:(q.y+b.y)/2}
  for(let j=1;j<=10;j++){
   const v=j/10,u=1-v
   path.push({x:u*u*a.x+2*v*u*b.x+v*v*end.x,y:u*u*a.y+2*v*u*b.y+v*v*end.y})
  }
 }
 return path
}
function ink59(m){
 c.save();c.lineWidth=[2,3,5,7].includes(m.weight)?m.weight:2
 const pts=route59(m).map(project)
 if(m.type==='circle'){
  if(m.dotted)c.setLineDash([7,5])
  disc(pts[0],m.size*S,m.color+'38',m.color)
 }else{
  line(pts,m.color,false,m.dotted)
  if(m.type==='arrow'&&pts.length>1){
   const b=pts.at(-1);let i=pts.length-2
   while(i>0&&dist(pts[i],b)<6)i--
   const a=pts[i],len=9+c.lineWidth
   c.translate(b.x,b.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x))
   c.beginPath();c.moveTo(-len,-len*.58);c.lineTo(0,0);c.lineTo(-len,len*.58);c.strokeStyle=m.color;c.stroke()
  }
 }
 c.restore()
 if(m.type==='arrow'&&selected===m&&!drag&&!playing&&!exporting){
  for(const q of [m,...m.points])disc(project(q),4,'#fff',m.color)
 }
}
function remove59(m=selected){
 if(!m||drag||!d.marks.includes(m))return
 pause();snapshot();d.marks.splice(d.marks.indexOf(m),1);selected=null;mode('select');render();hideDrawer()
}
function studio59(){
 const layersBox=create(document.querySelector('aside'),'details')
 layersBox.id='layer59';const old=$('layers').previousElementSibling;old.before(layersBox);old.remove()
 create(layersBox,'summary','Camadas do mapa');layersBox.append($('layers'),document.querySelector('aside > small'))
 $('export').textContent='↓  Baixar imagem'
 const rail=$('rail57'),color=$('color'),palette=create(rail,'div');palette.id='inks59'
 color.parentElement.after(palette)
 const styleBar=create($('desk'),'div');styleBar.id='styles59';$('stage').after(styleBar)
 const choices=create(styleBar,'div'),paint=create(styleBar,'div')
 const tray=create($('stage'),'div');tray.id='tray59'
 for(const [id,title] of [['move66','Mover'],['end66','Ponta']]){
  const b=button(tray,title,()=>action66(id));b.id=id
 }
 create(document.head,'style').textContent=`
 #tray59:not(.directional) #move66,#tray59:not(.directional) #end66{display:none}
 @media(max-width:520px){body #desk #tip{height:36px;flex:none;line-height:15px}}
 #tray59.directional.low66{top:auto;bottom:54px}
 #tray59.directional button[aria-pressed=true]{background:#6745cc!important;color:white!important}
 #tray59.directional button{min-height:35px;padding:6px 10px}
 @media(max-width:520px){#tray59.directional button:last-child{font-size:0;gap:0}#tray59.directional button{padding:6px 9px}}
 `
 const brush=button(tray,'Pincel',()=>action66('brush68'));brush.id='brush68';brush.title='Redesenhar a parede'
 create(document.head,'style').textContent='#tray59:not(.water68) #brush68{display:none} @media(max-width:420px){#tray59.water68 button{padding:5px 6px}#tray59.water68{gap:2px}}'
 const edit=button(tray,'Ajustar',()=>{showDrawer();$('props').scrollIntoView({block:'nearest'})})
 const del=button(tray,'',()=>remove59())
 const colors59={'Branco':'#ffffff','Lilás':'#bc98ff','Azul':'#68bcff','Menta':'#49efbe','Amarelo':'#ffe379','Laranja':'#ff9955','Coral':'#ff627a','Rosa':'#ff92d8'}
 const setPaint=(key,v)=>{
  if(paintable(selected)&&!drag&&selected[key]!==v){snapshot();selected[key]=v}
  quickUpdate();request()
 }
 function swatches(host){
  for(const [name,v] of Object.entries(colors59)){
   const b=button(host,'',()=>{color.value=v;setPaint('color',v)})
   b.style.background=v;b.className='dot59';b.ariaLabel=name;b.title=name;b.dataset.ink=v
  }
 }
 swatches(palette);swatches(paint);color.addEventListener('change',()=>setPaint('color',color.value))
 const styles={straight:'Reta',curve:'Curva',bend:'Dobras'}
 for(const [k,name] of Object.entries(styles)){
  const b=button(choices,name,()=>{arrowStyle=k;quickUpdate()});b.dataset.kind=k
 }
 const thickness=button(paint,'',()=>{const w=selected?.weight||weight;weight=({2:3,3:5,5:7,7:2})[w]||3;setPaint('weight',weight)})
 thickness.title='Alternar espessura'
 const dash=button(paint,'Tracejado',()=>{dotted=!(paintable(selected)?selected.dotted:dotted);setPaint('dotted',dotted)})
 const more=button(styleBar,'＋ Dobra',()=>{
  const m=selected;if(m?.type!=='arrow'||!m.points.length||m.points.length>=30)return
  const pts=[m,...m.points];let index=0
  for(let i=1;i<pts.length-1;i++)if(dist(pts[i],pts[i+1])>dist(pts[index],pts[index+1]))index=i
  const a=pts[index],b=pts[index+1];snapshot()
  m.points.splice(index,0,{x:(a.x+b.x)/2,y:(a.y+b.y)/2});if(!m.style||m.style==='straight')m.style='bend'
  request();quickUpdate()
 })
 styleBar.prepend(more)
 for(const panel of [styleBar,tray,$('undo'),$('redo')]){
  let touch=null
  panel.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true})
  panel.addEventListener('touchend',e=>{
   const q=e.changedTouches[0],b=e.target.closest('button')
   if(!touch||!b||!e.cancelable||Math.hypot(q.clientX-touch.clientX,q.clientY-touch.clientY)>7)return
   touch=null;e.preventDefault();b.click()
  },{passive:false})
 }
 let last=null
 quickUpdate=()=>{
  tray.hidden=!selected||!!drag||playing||!visible(selected)
  if(last!==selected){
   last=selected
   if(selected)del.innerHTML=glyph59('trash')+(selected.type==='skill'?'Excluir habilidade':'Excluir')
  }
  styleBar.hidden=!paintable(selected)&&!['pen','arrow','circle'].includes(tool)
  choices.hidden=tool!=='arrow'
  more.hidden=selected?.type!=='arrow'||selected.points.length>=30
  for(const b of choices.children)b.ariaPressed=b.dataset.kind===arrowStyle
  for(const box of [palette,paint])for(const b of box.querySelectorAll('.dot59'))b.ariaPressed=b.dataset.ink===(paintable(selected)?selected.color:color.value)
  thickness.textContent=(paintable(selected)?selected.weight||2:weight)+' px'
  dash.ariaPressed=paintable(selected)?!!selected.dotted:dotted
 }
 for(const [k,b] of Object.entries(tools)){
  const title=b.querySelector('small')
  if(pictograms[k]){b.innerHTML=glyph59(k);b.append(title)}
  b.dataset.tool=k
 }
 tools.enemy.ariaLabel='Alerta'
 const wipe=create(rail,'div');wipe.id='wipe59';$('clear57').before(wipe)
 for(const [name,test] of [['Habilidades',m=>m.type==='skill'],['Desenhos',paintable],['Notas',m=>m.type==='text'],['Sinais',m=>['enemy','spike'].includes(m.type)]]){
  const b=button(wipe,name,()=>{
   pause()
   const count=d.marks.filter(test).length
   if(!count)return tell('Nada para apagar nesta categoria.')
   if(!confirm('Excluir '+count+' itens de “'+name+'” dos dois times em todas as etapas?'))return
   snapshot();d.marks=d.marks.filter(m=>!test(m));selected=null;mode('select');render();rail.classList.remove('open')
  })
  b.title='Excluir '+name.toLowerCase()+' de todas as etapas'
 }
 const h=wipe.previousElementSibling;h.textContent='Apagar por categoria'
 document.addEventListener('keydown',e=>{
  if(document.querySelector('#deck60[open]')||drag||e.defaultPrevented||$('modal').open||e.target.matches('input,textarea,select,[contenteditable]')||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.key==='Delete'&&selected&&visible(selected)){e.preventDefault();remove59()}
  if(e.key.toLowerCase()==='q')tools.pen.click()
  if(e.key.toLowerCase()==='w')tools.erase.click()
 })
 board.addEventListener('contextmenu',e=>{
  e.preventDefault();if(e.pointerType==='mouse'&&!drag){const m=findMark(pos(e),9);if(m?.type==='skill')remove59(m)}
 })
 const style=create(document.head,'style')
 style.textContent=`
 #layer59{border:1px solid var(--line);padding:11px;border-radius:12px;font-size:13px}
 #layer59 summary{font-weight:600;cursor:pointer}
 #layer59 #layers{padding:6px 0}
 #layer59 input{width:17px;height:17px}
 #layer59 label{margin:5px 0}
 #agentsOpen,#export{background:#f1edff;border:1px solid #ded5ff;color:#5135a9;font-weight:650}
 #who>small{padding:9px 12px;background:#f6f6fa;border-radius:10px;line-height:1.45}
 aside hr{margin:9px 0}
 aside hr:has(+h3[hidden]),aside hr:has(+#props:empty){display:none}
 #rail57 #steps57 button{background:#f2f2f7;border:none;font-weight:600}
 #rail57 #steps57 button.on{background:#6041be}
 #rail57 #steps57 button:hover{box-shadow:inset 0 0 0 2px #9981ee}
 #styles59 button,#tray59 button{touch-action:manipulation}
 #tray59:not([hidden]){display:flex;gap:4px;position:absolute;top:8px;right:9px;padding:4px;background:white;border-radius:14px;box-shadow:0 4px 20px #0003}
 #tray59 button,.remove59{display:flex;align-items:center;gap:5px;font-size:12px;padding:7px 10px}
 #tray59 button:last-child,.remove59{color:#a91939;background:#ffebef;border-color:#ffdbe2}
 #styles59:not([hidden]),#styles59>div:not([hidden]),#inks59{display:flex;gap:5px;align-items:center}
 #styles59{padding:6px 8px;overflow-x:auto;scrollbar-width:thin;border-bottom:1px solid var(--line)}
 #styles59 button,#wipe59 button{font-size:12px;padding:7px 8px}
 #styles59 button[aria-pressed=true]:not(.dot59){background:#6847c7;color:white}
 #inks59{justify-content:space-between;padding:4px 1px 0}
 #styles59 .dot59,#inks59 .dot59{border-radius:50%;padding:0;width:19px;height:19px;border:1px solid #24203422;flex:none}
 .dot59[aria-pressed=true]{outline:2px solid #342065;outline-offset:1px}
 #wipe59{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:8px 0}
 #wipe59 button{padding:7px 2px;background:#fff6f7;color:#992344;border-color:#f1d5df}
 #rail57 #tools button{border:1px solid transparent;background:#f4f5f9;border-radius:11px;min-height:40px;padding:6px}
 #rail57 #tools small{font-weight:600}
 #rail57 #tools svg{flex:none;color:#6652af}
 #rail57 #tools [data-tool=enemy] svg{color:#dc385a}
 #rail57 #tools [data-tool=spike] svg{color:#a96804;fill:#ffde9d}
 #rail57 #tools button.on{background:#6244c1;color:white}
 #rail57 #tools button.on svg{color:white;fill:none}
 #rail57 h3:not(.grow){font-size:13px;letter-spacing:.01em;margin-top:15px}
 #rail57{scrollbar-color:#c6c6d5 transparent}
 #stage{background:radial-gradient(#ffffff12 .8px,transparent 1px) 0 0/19px 19px,radial-gradient(ellipse,#353845,#20222c)}
 #tip{font-weight:500}
 #desk,aside,#rail57,#dock57{box-shadow:0 3px 12px #24214408}
 #cards57 button:first-child{border-radius:12px}
 #cards57 button+button{width:20px;height:20px;font-size:14px}
 #cards57 button:hover:first-child{transform:translateY(-1px)}
 #skills button{background:#f7f7fb;border-color:transparent}
 #skills button:hover,#skills button.on{background:#f1edff;border-color:#c3b6ff}
 @media(min-width:1150px){main{grid-template-columns:235px minmax(0,1fr) 265px}#rail57 #tools small{font-size:12px}}
 @media(max-width:1149px){#rail57 #tools button{padding:4px;gap:3px}#inks59{gap:2px}#inks59 .dot59{width:17px;height:17px}}
 @media(max-width:850px),(max-height:650px){
 #styles59{padding:4px 6px;gap:4px}
 #styles59>div:last-child{min-width:0;overflow-x:auto;scrollbar-width:none;padding:4px 3px}
 #styles59>div:first-of-type{flex:none}
 #styles59 button{flex:none}
 #styles59>div:last-child button.dot59{width:18px;height:18px}
 
 #tray59{top:3px;right:3px}
 #styles59 button{padding:5px;font-size:11px}
 #styles59 .dot59,#inks59 .dot59{width:22px;height:22px}
 #rail57 #tools small{font-size:12px}
 #rail57 #tools button{gap:8px;padding:6px}
 #tray59 button{padding:5px 8px}
 }
 `
}

let popup61,over61=-1,timeout61
function hide61(){
 clearTimeout(timeout61);over61=-1
 if(popup61)popup61.hidden=true
}
function wait61(){
 clearTimeout(timeout61)
 timeout61=setTimeout(hide61,350)
}
function show61(i){
 if(!popup78.hidden||aim66||i<0||tool!=='select'||playing||d.team[i].vacant)return
 clearTimeout(timeout61)
 if(over61===i)return
 over61=i
 const a=d.team[i],pos=project(at(a))
 popup61.replaceChildren()
 const head=create(popup61,'div')
 create(head,'strong',a.name+' · '+(!rival72(i)?'Aliado':'Inimigo'))
 button(head,'×',hide61).ariaLabel='Fechar habilidades'
 const row=create(popup61,'div')
 agents[a.name][2].forEach(([name,key],j)=>{
  const b=button(row,'',()=>{
   if(a!==d.team[i]||a.vacant)return hide61()
   slot=i;skill=j;selected=null;mode('skill');inspector();hideDrawer()
  })
  b.title=name;b.ariaLabel=name;icon(b,a.name,j+1);create(b,'small',key)
 })
 popup61.hidden=false
 const width=popup61.offsetWidth,height=popup61.offsetHeight,space=agentRadius()*1.1+5
 const beside=pos.y<=height+space+2&&pos.y+space+height>H-2
 const left=beside?(pos.x+space+width<W-3?pos.x+space:pos.x-space-width):pos.x-width/2
 popup61.style.left=clamp(left,3,W-width-3)+'px'
 popup61.style.top=clamp(beside?pos.y-height/2:pos.y>height+space+2?pos.y-height-space:pos.y+space,2,H-height-2)+'px'
}
function init61(){
 popup61=create($('stage'),'div');popup61.id='cast61';popup61.hidden=true
 let pressed=null
 popup61.onpointerdown=e=>{pressed=e.target.closest('button')}
 popup61.addEventListener('click',e=>{
  if(e.detail&&pressed!==e.target.closest('button'))e.stopPropagation()
  pressed=null
 },true)
 popup61.onpointerenter=()=>clearTimeout(timeout61)
 popup61.onpointerleave=e=>{if(e.pointerType==='mouse')wait61()}
 board.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&over61>=0)wait61()})
 board.addEventListener('pointermove',e=>{
  if(drag||playing||e.pointerType!=='mouse'||tool!=='select')return
  const r=board.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
  let index=-1,min=Infinity
  d.team.forEach((a,i)=>{
   if(a.vacant)return
   const q=project(at(a)),v=Math.max(Math.abs(x-q.x),Math.abs(y-q.y))
   if(v<=agentRadius()*1.1&&v<min){index=i;min=v}
  })
  const q=pos(e),hit=grab65(q,false)
  const handle=handles61(selected).some(h=>dist(h,q)*S<10&&dist(h,q)<dist(selected,q))
  const overIcon=index>=0&&preferSkill65(hit,q,dist(at(d.team[index]),q)*S)
  board.style.cursor=aim66||handle?'crosshair':hit||index>=0?'grab':''
  if(index>=0&&!overIcon&&!handle)show61(index)
  else if(over61>=0)wait61()
 })
 document.addEventListener('pointerdown',e=>{if(!popup61.contains(e.target))hide61()},true)
 window.addEventListener('resize',hide61)
 create(document.head,'style').textContent=`
 #cast61{position:absolute;z-index:3;padding:5px;border-radius:13px;background:#16172bf5;color:white;box-shadow:0 6px 22px #0005;border:1px solid #ffffff30}
 #cast61>div{display:flex;align-items:center;justify-content:space-between;gap:4px}
 #cast61 strong{font-size:11px;padding-left:5px}
 #cast61 button{color:white;background:#373952;border:none;padding:4px;display:grid;justify-items:center;gap:2px;min-width:42px}
 #cast61 button:hover,#cast61 button:focus-visible{background:#7055d2}
 #cast61 div:first-child button{min-width:28px;padding:0;background:transparent;font-size:18px}
 #cast61 .icon{width:31px;height:31px;background:transparent none;background-size:500% 3000%;border-radius:4px}
 #cast61 small{color:#e9e5ff;font-size:10px}
 #team .icon,#who .icon,.track .icon{border-radius:20%}
 `
}
const linear61=s=>['w','r','b','pair','a','f','cross'].includes(s.shape)
function handles61(m){
 if(compact73(m)||m?.type!=='skill'||!visible(m))return []
 const s=specFor(m)
 if(s.shape==='curve'){
  const path=[m,...(m.points.length?m.points:[tipOf(m)])],length=path.slice(1).reduce((n,b,i)=>n+dist(path[i],b),0)
  const parts=clamp(Math.floor(length*S/39),2,6)
  return Array.from({length:parts},(_,i)=>{
   let left=(i+1)*length/parts
   for(let j=1;j<path.length;j++){
    const a=path[j-1],b=path[j],l=dist(a,b)
    if(left<=l&&l)return {x:a.x+(b.x-a.x)*left/l,y:a.y+(b.y-a.y)*left/l}
    left-=l
   }
   return path.at(-1)
  })
 }
 if(linear61(s))return [tipOf(m)]
 return []
}
function edit61(h,p){
 const {m,index,knots,original}=h
 const s=specFor(m)
 if(s.shape==='curve'){
  const old=knots[index],dx=p.x-old.x,dy=p.y-old.y
  const path=original.length?original:[knots.at(-1)]
  let last=m,total=0
  const lens=path.map(q=>{total+=dist(last,q);last=q;return total})
  const target=total*(index+1)/knots.length
  const samples=lens.map((l,i)=>({l,q:path[i]}))
  if(!lens.some(v=>Math.abs(v-target)<.01)&&path.length<400)samples.push({l:target,q:old})
  samples.sort((a,b)=>a.l-b.l)
  m.points=samples.map(({l,q})=>{
   const w=Math.max(0,1-Math.abs(l-target)*knots.length/Math.max(.01,total))
   return {x:clamp(q.x+dx*w),y:clamp(q.y+dy*w)}
  })
  m.size=clamp(polyLength(m),1,800)
 }else{
  m.angle=Math.atan2(p.y-m.y,p.x-m.x)
  m.size=clamp(dist(p,m),1,800)
 }
 if(locked){locked=false;updateLock()}
}
function draw61(){
 if(drag?.brush||aim66==='brush68')return
 if(exporting||playing||tool!=='select'&&tool!=='skill')return
 const knots=handles61(selected)
 if(!knots.length)return
 c.save();c.lineWidth=2
 for(const q of knots)disc(project(q),q===knots.at(-1)?9:6,'#ffffff','#514486')
 if(directional(selected)){
  const a=project(selected),b=project(knots.at(-1))
  disc(b,3,'#514486')
  if(knots.length===1&&dist(a,b)>64){
   const x=(a.x+b.x)/2,y=(a.y+b.y)/2
   c.translate(x,y);c.strokeStyle='#fff';c.shadowColor='#08182a';c.shadowBlur=3
   c.stroke(new Path2D('M-9 0H9M0 -9V9M-6 -3L-9 0 -6 3M6 -3L9 0 6 3M-3 -6L0 -9 3 -6M-3 6L0 9 3 6'))
   c.translate(-x,-y)
  }
 }
 const s=specFor(selected),last=project(knots.at(-1))
 const n=s.shape==='curve'&&selected.points.length?polyLength(selected):selected.size
 const color=n>s.size+.1?'#ffca83':'#fff'
 label({x:clamp(last.x,46,W-46),y:clamp(last.y-17,14,H-14)},metres(n),color,12)
 c.restore()
}

// Optional analysis tools. Transient views never become part of the saved board.
// Temporary workshop, independent from saved strategies and broadcast rooms.
let workshop74=null
function disconnect74(){
 const w=workshop74
 if(!w)return
 clearTimeout(w.timer);w.badge.remove();workshop74=null;request()
}
function clean74(doc){
 const {title,map,side,team,marks}=doc
 const x=structuredClone({title,map,side,team,marks})
 const ids=new Set()
 for(const m of x.marks){
  delete m.lineup
  if(!m.key74||ids.has(m.key74))m.key74=crypto.randomUUID()
  ids.add(m.key74)
 }
 return x
}
function merge74(base,local,remote){
 const equal=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&typeof b==='object'&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k])))
 function pick(a,b,c){
  if(equal(a,b))return c
  if(equal(a,c)||equal(b,c))return b
  throw Error('Duas pessoas editaram o mesmo item. Sua versão ficou como rascunho. Salve antes de voltar à sala.')
 }
 // Two users may pick the same vacant slot. Move the local addition and its skills together.
 for(let i=0;i<remote.team.length;i++){
  if((!base.team[i]||base.team[i].vacant)&&local.team[i]&&!local.team[i].vacant&&!remote.team[i].vacant&&!equal(local.team[i],remote.team[i])){
   const extra=Math.max(remote.team.length,local.team.length)
   if(extra!==local.team.length)throw Error('Conflito de formação. Salve seu rascunho.')
   local.team.push({...local.team[i],enemy:rival72(i)})
   local.team[i]=base.team[i]
   for(const m of local.marks)if(m.slot===i&&!base.marks.some(a=>a.key74===m.key74))m.slot=extra
  }
 }
 const out={...remote}
 for(const k of ['title','side','category'])out[k]=pick(base[k],local[k],remote[k])
 out.team=Array.from({length:Math.max(local.team.length,remote.team.length)},(_,i)=>pick(base.team[i],local.team[i],remote.team[i]))
 const maps=[base,local,remote].map(x=>new Map(x.marks.map(m=>[m.key74,m])))
 out.marks=Array.from(new Set(maps.flatMap(m=>[...m.keys()])),k=>pick(...maps.map(m=>m.get(k)))).filter(Boolean)
 if(out.marks.some(m=>m.type==='skill'&&out.team[m.slot]?.vacant))throw Error('Conflito de agente. Salve seu rascunho antes de voltar.')
 return out
}
async function group74(){
 const list=dialog('Edição em grupo','Toda a equipe aprovada pode editar. A sala usa uma cópia sem fotos de lineup ou instruções privadas. Salve na biblioteca antes de sair. Expira após 2 horas sem atividade.')
 const open=async id=>{
  if(!id&&dirty&&!confirm('Abrir a cópia sem lineups, planos e instruções privadas? Para preservar dados ainda não salvos, cancele e salve primeiro.'))return
  if(id&&!leave())return
  const original=d,v=version
  const r=await api(id?{op:'lab.sync',id}:{op:'lab.syncNew',doc:clean74(d)})
  if(d!==original||v!==version)return tell('A estratégia mudou. Reabra a sala.')
  $('modal').close();replace(structuredClone(r.doc));dirty=true
  const badge=button($('stage'),'Em grupo · Sair',async()=>{
   if(!confirm('Sair e manter a prancheta como rascunho?'))return
   disconnect74()
   if(r.mine&&confirm('Encerrar a sala também para o time?'))try{await api({op:'lab.syncEnd',id:r.id})}catch(e){tell(e.message)}
  })
  badge.style.cssText='position:absolute;bottom:55px;left:8px;background:#5739ad;color:white;padding:8px;border-radius:20px;z-index:3'
  const w=workshop74={badge,peers:[],base:r.doc,rev:r.rev}
  async function tick(){
   if(workshop74!==w)return
   try{
    if(drag||document.hidden||busy||$('modal').open)return
    const stamp=version
    const sentCached=stamp===w.checked
    if(!d.title.trim()){badge.textContent='Dê um nome · Sair';return}
    const sent=sentCached?w.base:clean74(d)
    if(!sentCached)d.marks.forEach((m,i)=>m.key74=sent.marks[i].key74)
    const push=!sentCached&&JSON.stringify(sent)!==JSON.stringify(w.base)
    const res=await api({op:'lab.sync',id:r.id,rev:w.rev,doc:push?sent:null,dot:w.point&&Date.now()-w.last<4800?w.point:null})
    if(workshop74!==w)return
    w.peers=res.peers;if(res.accepted||!push)w.checked=stamp
    if(res.accepted){w.base=sent;w.rev=res.rev}
    else if(res.doc&&!drag&&!busy&&!$('modal').open&&!document.activeElement?.matches('input,textarea,select')){
     const merged=merge74(w.base,clean74(d),res.doc)
     w.base=res.doc;w.rev=res.rev;w.checked=null
     for(const m of merged.marks){const old=d.marks.find(a=>a.key74===m.key74);if(old?.lineup)m.lineup=old.lineup}
     d=merged;selected=null;undo=[];redo=[];version++;dirty=true;render()
    }
    badge.textContent='Em grupo · '+(1+w.peers.length)+' · Sair';request()
   }catch(e){disconnect74();tell(e.message);return}
   finally{if(workshop74===w)w.timer=setTimeout(tick,document.hidden?3000:950)}
  }
  tick()
 }
 const add=(title,id)=>button(list,title,async e=>{const b=e.currentTarget;b.disabled=true;try{await open(id)}catch(err){$('info').textContent=err.message}finally{b.disabled=false}})
 const entries=await api({op:'lab.syncList'})
 add('Criar sala de edição')
 for(const x of entries)add('Editar · '+x.title+' · '+x.map,x.id)
}
board.addEventListener('pointermove',e=>{if(workshop74){workshop74.point=pos(e);workshop74.last=Date.now()}})

const studio69=(()=>{
 let quiz=null
 let view='',bar,focus=-1,count=5,dot,expiry,target,attempt,comparison=false,session,rec
 const tags=['Pistol','Eco','Armado','Retake','Pós-plant','Setup']
 const skillName=m=>agents[d.team[m.slot].name][2][m.skill][0]
 const close=()=>$('modal').close()
 const action=(root,name,fn)=>button(root,name,async e=>{
  const b=e.currentTarget;b.disabled=true
  try{await fn()}catch(err){if($('modal').open)$('info').textContent=err.message;else tell(err.message)}finally{b.disabled=false}
 })
 function reset(){
  if(session){if(view==='watch'){rotation=session.rotation;pan=session.pan;setZoom(session.zoom)}session.closed=true;clearTimeout(session.timer);if(view==='host'&&!session.pending)api({op:'stop',id:session.id}).catch(()=>{});session=null}
  if(view)pause()
  clearTimeout(expiry)
  if(rec)rec.finish()
  view='';quiz=null;dot=attempt=target=null;focus=-1;count=5;comparison=false
  if(bar){bar.hidden=true;bar.replaceChildren();request()}
 }
 function start(key,title){
  reset();close();hideDrawer();$('rail57').classList.remove('open');selected=null;mode('select');inspector()
  view=key;bar.hidden=false;create(bar,'span',title);button(bar,'Sair',reset);request()
 }
 function allowed(i){
  if(view==='exam')return false
  if(rival72(i)&&count<5&&d.team.slice(0,i+1).filter((p,j)=>!p.vacant&&rival72(j)).length>count)return false
  return !(view==='single'&&focus!==i||view==='practice'&&focus===i&&!comparison)
 }
 function permits(m){return (!view||allowed(m.slot))&&!(count<5&&m.type==='enemy')}
 function paint(){
  if(!view)return
  overlay81()
  if(view==='heat')heat74()
  if(view==='exam'&&exam74?.at){disc(project(exam74.at),8,'#ff9786','#fff');disc(project(exam74.correct),6,'#6fffc4','#122')}
  if(view==='vision'&&target&&mask&&d.team[focus]&&!d.team[focus].vacant){
   const o=at(d.team[focus]),a=Math.atan2(target.y-o.y,target.x-o.x),p=project(o)
   c.save();c.beginPath();c.moveTo(p.x,p.y)
   const fog=fog74()
   for(let j=-103;j<=103;j++){
    const r=a+j*Math.PI/360,x=Math.cos(r),y=Math.sin(r)
    let k=0
    while(k<1415&&floorAt(o.x+x*k,o.y+y*k)&&!fog.some(m=>(m.x-o.x-x*k)**2+(m.y-o.y-y*k)**2<m.size*m.size))k+=1.8
    const b=project({x:o.x+x*k,y:o.y+y*k});c.lineTo(b.x,b.y)
   }
   c.closePath();c.fillStyle='#31eab644';c.fill();c.strokeStyle='#4adfba';c.stroke();c.restore()
  }
  if(attempt){
   const p=project(attempt);disc(p,8,'#ffbc46','#fff')
   if(comparison&&d.team[focus]){
    const b=quiz||at(d.team[focus]);line([p,project(b)],'#ffbc46',false,true)
    label({x:p.x,y:p.y-20},(dist(b,attempt)/unit()).toFixed(1)+' m')
   }
  }
  if(dot){const p=project(dot);disc(p,14,'#ff31523a');disc(p,5,'#ff3152','white')}
  if(view==='timer'||view==='video'||view==='sim'){
   let i=0
   label({x:W/2,y:H-18},fmt(t))
   for(const m of d.marks)if(m.type==='skill'&&visible(m)&&i<5){
    label({x:W/2,y:H-40-i++*17},d.team[m.slot].name+' · '+skillName(m)+' · '+Math.ceil(m.end-t)+'s','#afffea',11)
   }
  }
 }
 function point(e){
  if(!view)return
  e.stopImmediatePropagation()
  if(['watch','video','timer','single','fog'].includes(view))return
  if(e.type==='pointerdown')board.setPointerCapture(e.pointerId)
  else if(!board.hasPointerCapture(e.pointerId))return
  const p=pos(e)
  if(['decision81','suggest81','routes81','pressure81'].includes(view)){
   if(e.type!=='pointerdown')return
   if(view==='routes81'){paths81.list[paths81.i].push(p);paths81.refresh();return}
   if(view==='pressure81'){
    if(d.marks.length>=250)return tell('Limite de marcações atingido.')
    const brush=brush81
    snapshot();d.marks.push({...p,type:'circle',size:clamp(brush.size*unit(),1,800),color:brush.color,slot,points:[],angle:0,t,end:100})
    render();pressure81();brush81=brush;bar.querySelector('select').value=brush.size;return
   }
   return response81(p)
  }
  if(view==='exam'){if(e.type==='pointerdown')answer74(p);return}
  if(view==='comment'){
   if(d.marks.length>=250)return tell('Limite de marcações atingido.')
   if(e.type!=='pointerdown')return
   const box=dialog('Comentário no mapa','Salve a estratégia em modo colaborativo para compartilhar as notas.')
   const input=create(box,'textarea');input.maxLength=90;input.placeholder='Ajuste para o time…'
   action(box,'Adicionar',()=>{
    if(!input.value.trim())return
    snapshot();d.marks.push({...p,type:'text',label:input.value.trim(),paper:1,comment:true,t,end:100,slot,color:'#ffd975',angle:0,size:20,points:[]})
    close();reset();render()
   });input.focus();return
  }
  if(view==='vision')target=p
  if(view==='practice'){attempt=p;comparison=false}
  if(['laser','host'].includes(view)){
   dot=p;clearTimeout(expiry);expiry=setTimeout(()=>{dot=null;request()},1650)
  }
  request()
 }
 function choose(key){
  const box=dialog('Escolha um agente','Use a linha do tempo para trocar o momento da jogada.')
  d.team.forEach((a,i)=>{
   if(a.vacant)return
   action(box,(!rival72(i)?'Aliado · ':'Rival · ')+a.name,()=>{
    start(key,a.name+' · '+({vision:'Aponte a direção · visão 2D aproximada',single:'Visão individual',practice:'Marque sua posição'}[key]));focus=i
    if(key==='vision')target={x:at(a).x+1,y:at(a).y}
    if(key==='practice'){
     const questions=d.marks.filter(m=>m.slot===i&&m.type==='skill').sort((x,y)=>x.t-y.t)
     if(questions.length)button(bar,'Próxima',()=>{
      quiz=questions[questions.indexOf(quiz)+1]||null;attempt=null;comparison=false
      bar.firstChild.textContent=a.name+' · '+(quiz?skillName(quiz):'Marque sua posição')
      seek(quiz?.t||0)
     })
    }
    if(key==='practice')button(bar,'Comparar',()=>{if(!attempt)return tell('Toque na sua posição no mapa.');comparison=!comparison;request()})
   })
  })
  if(!box.childElementCount)create(box,'span','Coloque um agente primeiro.')
 }
 function reveal(){
  count=0
  const b=button(bar,'Revelar 1',()=>{count=(count+1)%6;b.textContent=count===5?'Ocultar':('Revelar '+(count+1));request()})
 }
 async function rooms(){
  const box=dialog('Apresentações ao vivo','Escolha uma sala para acompanhar a liderança.')
  action(box,'Atualizar salas',rooms)
  const rows=await api({op:'rooms'})
  if(!rows.length)create(box,'p','Nenhuma apresentação aberta. Quando a liderança iniciar, atualize a lista.')
  for(const r of rows)action(box,r.title+' · '+r.map,async()=>{
   const {doc,...record}=await api({op:'read',id:r.id})
   if(!leave())return
   replace(doc,record);live(false)
  })
 }
 async function present(){
  if(!window.frameElement?.connect)throw Error('Abra pelo menu Comps da Lunar para apresentar.')
  if(!meta.id||meta.mode==='private'||dirty){
   const box=dialog('Apresentar ao vivo','Para transmitir, a equipe precisa de acesso. A cópia ficará na biblioteca, em modo de leitura. O original será preservado.')
   action(box,'Criar cópia para a equipe e apresentar',async()=>{
    if(!d.title.trim())throw Error('Dê um nome à estratégia.')
    const record=await api({op:'shareLive',doc:d,mode:'view'})
    replace(structuredClone(d),record);live(true)
   })
   return
  }
  live(true)
 }
 async function live(host){
  if(!meta.id||meta.mode==='private'||dirty)throw Error('Abra uma estratégia compartilhada e salva em Comps.')
  start(host?'host':'watch',host?'Abrindo sala…':'Conectando…')
  if(host){button(bar,'Ocultar rivais',e=>{e.currentTarget.remove();reveal();request()})}
  const s=session={id:meta.id,rev:meta.rev,pending:false,rotation,pan:{...pan},zoom,failures:0}
  async function poll(){
   if(s.closed)return
   if(meta.id!==s.id||meta.rev!==s.rev||dirty){reset();return tell('Estratégia alterada. Reabra a apresentação.')}
   try{
    s.pending=true
    const state={t,run:playing,speed:parseFloat($('speed').value),dot,count,rotation,zoom,center:{x:Math.round(pan.x/S),y:Math.round(pan.y/S)}}
    const signature=JSON.stringify({...state,t:playing?0:t})
    if(host&&s.prev===signature&&Date.now()-s.sent<4500)return
    const r=await api({op:host?'broadcast':'watch',id:s.id,rev:s.rev,...(host?{state}:{})})
    if(s.closed){if(host)await api({op:'stop',id:s.id});return}
    s.failures=0;bar.firstChild.textContent=host?'Ao vivo · toque para apontar':'Acompanhando';if(host){s.prev=signature;s.sent=Date.now()}
    else{
     pause();dot=r.state.dot;count=r.state.count
     if(r.state.center){rotation=r.state.rotation;setZoom(r.state.zoom);transform();pan={x:r.state.center.x*S,y:r.state.center.y*S}}
     t=Math.min(100,r.state.t+(r.state.run?r.age*r.state.speed:0))
     if(r.state.run&&t<100){playing=true;$('play').classList.add('running');last=performance.now();playbackFrame=requestAnimationFrame(tick)}
     s.speed=r.state.speed;request()
    }
   }catch(e){if(!s.closed){if(++s.failures<3&&!/versão|liderança|transmissão|reservado/i.test(e.message))bar.firstChild.textContent='Reconectando…';else{reset();tell(e.message)}}}
   finally{s.pending=false;if(!s.closed)s.timer=setTimeout(poll,host?380:950)}
  }
  poll()
 }
 function schedule(){
  const box=dialog('Cronômetro','Início e duração em segundos. O round vai até 100 s.')
  const fields=[]
  for(const m of d.marks.filter(m=>m.type==='skill').sort((a,b)=>a.t-b.t)){
   const row=create(box,'div');create(row,'strong',d.team[m.slot].name+' · '+skillName(m))
   const pair=create(row,'div');pair.className='row'
   const nums=[m.t,m.end-m.t].map((v,i)=>{
    const l=create(pair,'label',i?'Duração ':'Início '),n=create(l,'input')
    n.type='number';n.step='0.1';n.min=0;n.max=i?150:100;n.value=+v.toFixed(1);n.style.width='72px';return n
   });fields.push([m,...nums])
  }
  action(box,'Aplicar e reproduzir',()=>{
   if(fields.some(([,a,b])=>!a.value||!b.value||!a.checkValidity()||!b.checkValidity()||+a.value+ +b.value>150))throw Error('Confira os tempos. O fim deve ser até 150 s.')
   if(fields.some(([m,a,b])=>m.t!==+a.value||m.end!==+a.value+ +b.value)){
    snapshot();for(const [m,a,b] of fields){m.t=+a.value;m.end=m.t+ +b.value}render()
   }
   start('timer','Cronômetro');seek(0);$('play').click()
  })
 }
 function lineup(m){
  const box=dialog(skillName(m),'Adicione imagens leves do posicionamento e da mira. Salve a estratégia depois.')
  if(m.lineup)action(box,'Excluir lineup',()=>{
   if(!confirm('Remover fotos e instruções sem apagar a habilidade?'))return
   snapshot();delete m.lineup;close();inspector();tell('Lineup removida. Salve a estratégia para confirmar.')
  })
  const notes=create(box,'textarea');notes.maxLength=800;notes.value=m.lineup?.notes||'';notes.placeholder='Instruções da lineup'
  const data={};let pending=0
  for(const key of ['Posição','Mira']){
   create(box,'strong',key)
   const pic=create(box,'img');pic.style.width='100%'
   const show=url=>{pic.hidden=!url;data[key]=url;if(url)pic.src=url}
   const old=m.lineup?.[key];show(typeof old==='string'&&old.startsWith('data:image/jpeg;base64,')?old:'')
   const file=create(box,'input');file.type='file';file.accept='image/*';file.style.width='100%'
   file.onchange=async()=>{
    const f=file.files[0];if(!f)return
    pending++
    try{
     const im=await createImageBitmap(f),cv=document.createElement('canvas')
     for(let w=640;w>=120;w-=40){
      const scale=Math.min(1,w/Math.max(im.width,im.height))
      cv.width=Math.max(1,im.width*scale);cv.height=Math.max(1,im.height*scale)
      cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height)
      const url=cv.toDataURL('image/jpeg',.7);if(url.length<26000){show(url);break}
     }
     im.close()
    }catch{$('info').textContent='Não consegui abrir essa imagem.'}finally{pending--}
   }
   button(box,'Remover imagem',()=>show(''))
  }
  action(box,'Aplicar lineup',()=>{
   if(pending||!d.marks.includes(m))throw Error('Aguarde a imagem ou selecione a habilidade novamente.')
   data.notes=notes.value
   const copy=structuredClone(d);copy.marks[d.marks.indexOf(m)].lineup=data
   if(JSON.stringify(copy).length>98000)throw Error('Sem espaço nesta estratégia. Retire uma imagem ou crie uma variação.')
   snapshot();m.lineup=data;close();inspector()
  })
 }
 function download(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 function video(film=null){
  if(!window.MediaRecorder||!board.captureStream)throw Error('Este navegador não suporta gravação da prancheta.')
  const canvas=document.createElement('canvas');canvas.width=board.width&~1;canvas.height=board.height&~1
  const ctx=canvas.getContext('2d'),stream=canvas.captureStream(25),parts=[]
  if(film?.mic)for(const track of film.mic.getAudioTracks())stream.addTrack(track)
  let cx=canvas.width/2,cy=canvas.height/2,scale=1
  let recorder
  try{recorder=new MediaRecorder(stream)}catch(e){stream.getTracks().forEach(a=>a.stop());throw e}
  const old=t,map=d.map
  recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  recorder.onstop=()=>{
   stream.getTracks().forEach(a=>a.stop())
   if(parts.length)download(new Blob(parts,{type:recorder.mimeType}),'Lunar-'+map+(recorder.mimeType.includes('mp4')?'.mp4':'.webm'))
   else tell('O navegador não gravou o vídeo.')
  }
  try{recorder.start()}catch(e){stream.getTracks().forEach(track=>track.stop());throw e};start('video','Gravando · sair para baixar');exporting=true
  let frame
  rec={finish(){film?.mic?.getTracks().forEach(track=>track.stop());cancelAnimationFrame(frame);rec=null;exporting=false;seek(old);if(recorder.state!=='inactive')recorder.stop()}}
  recorder.onerror=reset
  function capture(){
   ctx.fillStyle='#172635';ctx.fillRect(0,0,canvas.width,canvas.height);if(!film)ctx.drawImage(board,0,0,canvas.width,canvas.height)
   else{
    let active=null
    for(const m of d.marks)if(m.type==='skill'&&visible(m)&&(!active||active.t<m.t))active=m
    const p=active?project(active):{x:W/2,y:H/2}
    scale+=((active?1.38:1)-scale)*.08
    const w=canvas.width/scale,h=canvas.height/scale
    cx+=(p.x/W*canvas.width-cx)*.08;cy+=(p.y/H*canvas.height-cy)*.08
    ctx.drawImage(board,clamp(cx-w/2,0,canvas.width-w),clamp(cy-h/2,0,canvas.height-h),w,h,0,0,canvas.width,canvas.height)
    const size=Math.max(15,canvas.height*.042)
    ctx.fillStyle='#121328e0';ctx.fillRect(0,0,canvas.width,size*2)
    ctx.fillStyle='white';ctx.font='bold '+size+'px system-ui'
    ctx.fillText(fmt(t)+'  /  '+(active?(film.names[active.slot]||d.team[active.slot].name)+' · '+skillName(active):d.title),12,size*1.34,canvas.width-25)
   }
   if(!playing)return reset()
   frame=requestAnimationFrame(capture)
  }
  seek(0);$('play').click();frame=requestAnimationFrame(capture)
 }
 // Self-contained A4 document. Stream one raster page at a time into the PDF.
 async function book(docs){
  const chunks=[],offsets=[0];let size=0,n=0
  function add(data){chunks.push(data);size+=typeof data==='string'?data.length:data.size}
  function obj(id,content,blob){
   offsets[id]=size;add(id+' 0 obj\n'+content)
   if(blob){add('\nstream\n');add(blob);add('\nendstream')}
   add('\nendobj\n')
  }
  add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>')
  const cv=document.createElement('canvas');cv.width=1190;cv.height=1684
  const g=cv.getContext('2d')
  async function emit(){
   const id=3+3*n++,jpg=await new Promise(r=>cv.toBlob(r,'image/jpeg',.9))
   if(!jpg)throw Error('Não foi possível montar a página.')
   const paint=new Blob(['q 595 0 0 842 0 0 cm /Map Do Q'])
   obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Map '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>')
   obj(id+1,'<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.size+' >>',jpg)
   obj(id+2,'<< /Length '+paint.size+' >>',paint)
  }
  function title(txt,y,font=32,color='#fff'){
   g.fillStyle=color;g.font='600 '+font+'px system-ui';g.fillText(txt,80,y,1030)
  }
  function page(name){
   g.fillStyle='#142236';g.fillRect(0,0,1190,1684);title('✦   LUNAR STARS     /     TACTICS                                        '+(n+1),95,28,'#b7aaff');title(name,180,54)
  }
  page('Playbook');docs.forEach((a,i)=>title((i+1)+'    '+a.map+'   /   '+a.title,310+60*i));await emit()
  for(const a of docs){
   page(a.title);title(a.map+'   /   '+a.side+'     ·     '+allies72(a).filter(p=>!p.vacant).map(p=>p.name).join('  +  '),245,30,'#9fe6db')
   const im=new Image();im.src='/t-'+a.map+'.png';await im.decode()
   g.save();g.translate(595,780);g.rotate(initialAngle(a.map)*Math.PI/2);g.drawImage(im,-500,-500,1000,1000)
   a.team.forEach((p,i)=>{
    if(p.vacant)return
    g.beginPath();for(const q of p.path)g.lineTo(q.x-500,q.y-500)
    g.lineWidth=5;g.strokeStyle=!rival72(i,a)?'#60ead0':'#fc8299';g.stroke()
    g.save();g.translate(p.path[0].x-500,p.path[0].y-500);g.rotate(-initialAngle(a.map)*Math.PI/2);g.drawImage(atlas,0,agents[p.name][0]*96,96,96,-23,-23,46,46);g.restore()
   });g.restore()
   let y=1340
   const lines=[a.brief||'',...a.marks.filter(m=>['skill','text'].includes(m.type)).sort((x,y)=>x.t-y.t).map(m=>fmt(m.t)+'   '+a.team[m.slot].name+'   ·   '+(m.type==='text'?m.label:agents[a.team[m.slot].name][2][m.skill][0]+' '+(m.lineup?.notes||'')))]
   for(const text of lines.join('\n').split('\n'))for(const line of text.match(/.{1,66}(?:\s|$)|.{1,66}/gu)||[]){
    if(y>1600){await emit();page(a.title);y=270}
    title(line,y,28);y+=43
   }
   await emit()
  }
  obj(2,'<< /Type /Pages /Count '+n+' /Kids ['+Array.from({length:n},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>')
  const x=size;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  for(const off of offsets.slice(1))add(String(off).padStart(10,'0')+' 00000 n \n')
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF')
  download(new Blob(chunks,{type:'application/pdf'}),'Lunar-Playbook.pdf')
 }
 async function folders(pdf=false){
  const box=dialog(pdf?'Playbook em PDF':'Pastas inteligentes',pdf?'Escolha até 20 estratégias. A ordem de seleção define o índice.':'Selecione uma estratégia para abrir.')
  const rows=[{title:'Atual · '+d.title,map:d.map,side:d.side,category:d.category,doc:d},...local63.map(doc=>({...doc,doc}))]
  if(window.frameElement?.connect)rows.push(...await api({op:'list'}))
  const picks=new Set(),filters=[],entries=[]
  for(const [key,name] of [['map','Mapas'],['side','Lados'],['category','Categorias']]){
   const select=create(box,'select');select.add(new Option(name,''))
   for(const item of new Set(rows.map(r=>r[key]).filter(Boolean)))select.add(new Option(item,item))
   filters.push([select,key]);select.onchange=()=>entries.forEach(([el,r])=>el.hidden=filters.some(([s,k])=>s.value&&s.value!==r[k]))
  }
  if(pdf)action(box,'Baixar PDF',async()=>{
   if(!picks.size||picks.size>20)throw Error('Marque de 1 a 20 estratégias.')
   const docs=[];for(const r of [...picks])docs.push(r.doc|| (await api({op:'read',id:r.id})).doc)
   await book(docs)
  })
  for(const r of rows){
   const text=[r.title,r.map,r.side,r.category].filter(Boolean).join(' · ')
   const el=action(box,text,async()=>{
    if(pdf){if(picks.has(r))picks.delete(r);else picks.add(r);el.textContent=(picks.has(r)?'✓  ':'')+text;el.classList.toggle('primary',picks.has(r));return}
    if(r.doc===d)return close()
    const {doc,...record}=r.doc?r:await api({op:'read',id:r.id})
    if(leave()){replace(structuredClone(doc),r.doc?{}:record);if(r.doc)changed();close()}
   });entries.push([el,r])
  }
 }
 async function setups(){
  const box=dialog('Biblioteca de setups','Guarde as posições e habilidades aliadas do mapa. Ao aplicar, as rotas desses agentes serão substituídas.')
  action(box,'Salvar setup privado',async()=>{
   const a=fresh(d.map,d.side);a.title=d.title;a.category='Setup'
   if(allies72(d).every(p=>p.vacant))throw Error('Coloque ao menos um aliado.')
   a.team=d.team.map((p,i)=>rival72(i)?{name:'Jett',vacant:true,enemy:true,path:[{x:500,y:500,t:0}]}:structuredClone(p));a.marks=d.marks.filter(m=>!rival72(m.slot)&&m.type==='skill')
   await api({op:'save',mode:'private',doc:a});close();tell('Setup salvo em '+a.map)
  })
  for(const r of (await api({op:'list'})).filter(r=>r.category==='Setup'&&r.map===d.map)){
   action(box,'Aplicar · '+r.title,async()=>{
    const {doc}=await api({op:'read',id:r.id})
    if(d.map!==doc.map)return
    const next=structuredClone(d),used=new Set()
    for(const [i,p] of doc.team.entries()){
     if(p.vacant||rival72(i,doc))continue
     let k=next.team.findIndex((a,j)=>!rival72(j,next)&&!used.has(j)&&!a.vacant&&a.name===p.name)
     if(k<0)k=next.team.findIndex((a,j)=>!rival72(j,next)&&a.vacant)
     if(k<0)k=next.team.length
     used.add(k);next.team[k]={...p,enemy:false}
     next.marks=next.marks.filter(m=>m.slot!==k||m.type!=='skill')
     next.marks.push(...doc.marks.filter(m=>m.type==='skill'&&m.slot===i).map(m=>({...m,slot:k})))
    }
    if(next.marks.length>250||JSON.stringify(next).length>100000)throw Error('Sem espaço para este setup.')
    if(!confirm('Aplicar posições, rotas e habilidades desses agentes?'))return
    snapshot();d=next;selected=null;render();close()
   })
  }
 }
 async function history(){
  if(!meta.mine||!meta.id)throw Error('Abra uma estratégia sua que já tenha sido salva.')
  const id=meta.id,box=dialog('Versões anteriores','Até 20 versões a partir desta atualização. A recuperação abre um rascunho separado.')
  const rows=await api({op:'history',id});if(!rows.length)create(box,'span','Nenhuma versão anterior.')
  for(const r of rows)action(box,'v'+r.rev+' · arquivada em '+new Date(r.created).toLocaleString('pt-BR'),async()=>{
   const {doc}=await api({op:'recover',id,rev:r.rev})
   if(leave()){replace(doc);changed();close()}
  })
 }
 let exam74,territory74
 function fog74(){
  return d.marks.filter(m=>m.type==='skill'&&t>=m.t&&t<m.end&&specFor(m).smoke)
 }
 function clear74(a,b,fog){
  if(fog.some(m=>segment(m,a,b)<m.size))return false
  const n=Math.ceil(dist(a,b)/3)
  for(let i=1;i<n;i++)if(!floorAt(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false
  return true
 }
 function heat74(){
  if(!mask)return
  const key=[d.map,version,Math.floor(t*3)].join()
  if(territory74?.key!==key){
   const fog=fog74(),cells=[],players=d.team.flatMap((a,i)=>a.vacant?[]:[{p:at(a),side:rival72(i)?2:1}])
   for(let x=7;x<1000;x+=14)for(let y=7;y<1000;y+=14){
    if(!floorAt(x,y))continue
    let seen=0
    for(const {p,side} of players)if(!(seen&side)&&dist(p,{x,y})<32*unit()&&clear74(p,{x,y},fog))seen|=side
    cells.push({x,y,seen})
   }
   territory74={key,cells}
  }
  const r=S*7
  for(const cell of territory74.cells){
   const p=project(cell);c.fillStyle=['#65658044','#20eca77d','#ff395b88','#ffbe24aa'][cell.seen];c.fillRect(p.x-r,p.y-r,2*r,2*r)
  }
 }
 function audit74(){
  const box=dialog('Detector de falhas','Indícios em 2D. Confira cada sugestão no mapa. Considera apoio aliado num raio de 18 m e diferença de 4 s entre chegadas.')
  const issues=[]
  const add=(time,text)=>issues.push([time,text])
  const sm=d.marks.filter(m=>m.type==='skill'&&specFor(m).smoke&&!rival72(m.slot))
  for(const [i,a] of sm.entries())for(const b of sm.slice(i+1)){
   if(Math.max(a.t,b.t)>=Math.min(a.end,b.end))continue
   const gap=dist(a,b)-a.size-b.size
   if(gap<-.6*unit()||gap>0&&gap<3*unit())add(Math.max(a.t,b.t),(gap<0?'Sobreposição ':'Vão ')+metres(Math.abs(gap))+' · '+skillName(a)+' / '+skillName(b))
  }
  const allies=d.team.filter((p,i)=>!p.vacant&&!rival72(i))
  for(const a of allies)for(const p of a.path.slice(1)){
   const others=allies.filter(z=>z!==a)
   const fog=d.marks.filter(m=>m.type==='skill'&&specFor(m).smoke&&m.t<=p.t&&p.t<m.end)
   if(!others.some(z=>{const q=positionAt(z,p.t);return dist(q,p)<18*unit()&&clear74(q,p,fog)}))add(p.t,a.name+' · chegada sem apoio visível próximo')
   const late=others.find(z=>z.path.some(q=>dist(q,p)<8*unit()&&q.t-p.t>4&&q.t-p.t<13))
   if(late)add(p.t,a.name+' · '+late.name+' chega mais de 4 s depois')
  }
  if(!issues.length)create(box,'p',allies.length?'Nenhum alerta entre os eventos analisados.':'Coloque agentes e registre rotas primeiro.')
  for(const [time,text] of issues.sort((a,b)=>a[0]-b[0]).slice(0,80))action(box,fmt(time)+' · '+text,()=>{close();seek(time)})
 }
 function examMenu74(){
  const box=dialog('Prova tática','Memorize a posição no tempo atual e onde usar cada habilidade. Na prova, toque no mapa para responder. Tolerância de 3 m.')
  d.team.forEach((a,i)=>{
   if(a.vacant)return
   action(box,a.name+' · '+(rival72(i)?'Inimigo':'Aliado')+' '+(i+1),()=>{
    start('exam','Prova');focus=i
    exam74={hits:0,n:0,items:[{p:at(a),text:a.name+' · posição '+fmt(t)},...d.marks.filter(m=>m.type==='skill'&&m.slot===i).sort((a,b)=>a.t-b.t).map(m=>({p:m,text:skillName(m)+' · '+fmt(m.t)}))]}
    bar.firstChild.textContent=exam74.items[0].text
   })
  })
 }
 function answer74(p){
  const q=exam74,item=q.items[q.n]
  if(!item||q.wait)return
  q.wait=true;const error=dist(p,item.p)/unit();q.hits+=Number(error<=3)
  q.at=p;q.correct=item.p;request()
  bar.firstChild.textContent=(error<=3?'Acertou':'Revise')+' · '+error.toFixed(1)+' m · '+q.hits+'/'+(++q.n)
  if(q.n<q.items.length)button(bar,'Próxima',e=>{q.wait=false;q.at=null;e.currentTarget.remove();bar.firstChild.textContent=q.items[q.n].text;request()})
 }
 const input74=(root,title,value='',tag='input')=>{
  create(root,'small',title);const n=create(root,tag);n.value=value;n.placeholder=n.ariaLabel=title;n.maxLength=500;n.style.width='100%';return n
 }
 // Tools below only write to the draft after explicit confirmation.
 let ghost81,paths81,brush81,question81
 function overlay81(){
  if(view==='ghost81'&&ghost81){
   c.save();c.globalAlpha=.57
   for(const [i,a] of ghost81.team.entries())if(!a.vacant){
    line(a.path.map(project),'#ffc254',true,true)
    const p=project(positionAt(a,t))
    portrait(p,a.name,agentRadius(),0,i)
    ring81(p,agentRadius()+2,'#ffd173')
   }
   for(const m of ghost81.marks)if(m.type==='skill'&&m.t<=t&&m.end>=t){
    const p=project(m),s=preset(ghost81.team[m.slot].name,m.skill)
    if(s.shape==='o')ring81(p,m.size*S,'#ffe291')
    else if(s.shape==='p')disc(p,5,'#ffe291')
    else line([p,...(m.points.length?m.points:[tipOf(m)]).map(project)],'#ffe291',false,true)
   }
   c.restore()
  }
  if(view==='routes81')for(const [i,path] of paths81.list.entries()){
   const ink=i?'#ffb544':'#62e4f4'
   line(path.map(project),ink,true)
   for(const p of path)disc(project(p),4,ink,'#09212b')
  }
 }
 function ring81(p,r,color){
  c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=2;c.stroke()
 }
 function ghostReview81(){
  const box=dialog('Fantasma de execução','O plano em dourado acompanha o relógio. Use Reproduzir ou arraste a linha do tempo.')
  const open=x=>{ghost81=x;start('ghost81','Dourado · '+x.title)}
  for(const x of [...d.plans74||[],...d.rivals74||[]])action(box,x.title,()=>open(x))
  if(!d.plans74?.length&&!d.rivals74?.length)create(box,'p','Registre uma variação em Cenários condicionais ou escolha uma versão salva.')
  if(meta.mine&&meta.id&&window.frameElement?.connect)action(box,'Comparar com uma versão anterior',async()=>{
   const id=meta.id,rows=await api({op:'history',id})
   if(!rows.length)create(box,'p','Sem histórico disponível.')
   for(const row of rows)action(box,'Sobrepor versão '+row.rev,async()=>{
    const {doc}=await api({op:'recover',id,rev:row.rev})
    if(doc.map!==d.map)throw Error('Os mapas são diferentes.')
    open(doc)
   })
  })
 }
 function tree81(){
  const box=dialog('Árvore de jogadas','Escolha de qual cenário cada resposta depende. A raiz é o início do round. Salve a estratégia para manter as ligações.')
  action(box,'Criar ou editar cenários',()=>branches74())
  const plans=d.plans74||[]
  const visit=(parent,depth)=>{
   plans.forEach((x,i)=>{
    const j=plans.findIndex((p,k)=>k<i&&p.node81&&p.node81===x.parent81)
    if(j!==parent)return
    const card=create(box,'div');card.style.cssText='border-left:2px solid #9680fb;padding:8px;margin-left:'+Math.min(depth*14,65)+'px'
    create(card,'strong',(i+1)+' · '+x.title);create(card,'p',x.notes)
    const select=create(card,'select');select.add(new Option('Início do round','-1'))
    plans.slice(0,i).forEach((p,k)=>select.add(new Option('Depois de '+(k+1)+' · '+p.title,k)))
    select.value=String(j)
    select.onchange=()=>{
     snapshot()
     const prev=plans[+select.value]
     x.parent81=prev?(prev.node81||=crypto.randomUUID()):null
     tree81()
    }
    action(card,'Ver sobre a prancheta',()=>{ghost81=x;start('ghost81',x.title);seek(x.time)})
    action(card,'Aplicar resposta',()=>{
     if(!confirm('Aplicar as posições e ações deste plano ao rascunho?'))return
     snapshot();Object.assign(d,structuredClone({team:x.team,marks:x.marks,side:x.side}))
     selected=null;slot=0;mode('select');close();render();seek(x.time)
    })
    visit(i,depth+1)
   })
  }
  visit(-1,0)
 }
 function pathsMenu81(){
  const box=dialog('Comparar rotações','Marque curvas e desvios no mapa. Estimativa em linha reta entre toques, sem colisões, aceleração, cordas ou habilidades.')
  const speed=input74(box,'Velocidade estimada em m/s','6.75')
  action(box,'Traçar A e B',()=>{
   const v=Number(speed.value.replace(',','.'))
   if(!(v>=.1&&v<=30))throw Error('Confira a velocidade.')
   start('routes81','Toque no trajeto')
   const list=[[],[]],info=create(bar,'span')
   const refresh=()=>{info.textContent=list.map((p,i)=>{
    const length=p.slice(1).reduce((n,q,j)=>n+dist(q,p[j]),0)/unit()
    return 'AB'[i]+' '+length.toFixed(1)+'m · '+(length/v).toFixed(1)+'s'
   }).join(' / ');request()}
   paths81={list,i:0,refresh}
   const flip=button(bar,'Usar B',()=>{paths81.i=1-paths81.i;flip.textContent=paths81.i?'Usar A':'Usar B'})
   button(bar,'Desfazer ponto',()=>{list[paths81.i].pop();refresh()});refresh()
  })
 }
 function pressure81(){
  start('pressure81','Toque para pintar · a partir de '+fmt(t))
  brush81={color:'#4edeae',size:6}
  for(const [s,x] of [['Aliado','#4edeae'],['Rival','#fd687a'],['Disputa','#ffca53']])button(bar,s,()=>{brush81.color=x;tell(s)})
  const radius=create(bar,'select')
  for(const x of [6,3,10,15])radius.add(new Option(x+' m',x))
  radius.onchange=()=>brush81.size=+radius.value
 }
 function enemy81(){
  const box=dialog('Composição adversária','Escolha até cinco agentes para estudar riscos. Este ensaio não altera a composição da prancheta.')
  const slots=Array.from({length:5},(_,j)=>{
   const s=create(box,'select');s.add(new Option('Adversária '+(j+1),''))
   for(const n of Object.keys(agents).sort())s.add(new Option(n,n))
   const a=d.team.filter((p,i)=>!p.vacant&&rival72(i))[j]
   if(a)s.value=a.name
   return s
  })
  const result=create(box,'div')
  function run(){
   result.replaceChildren()
   const names=new Set(slots.map(s=>s.value).filter(Boolean))
   const risks=new Map()
   for(const n of names)agents[n][2].forEach(([skill],i)=>{
    const spec=preset(n,i)
    const tag=spec.smoke?'Visão bloqueada · prepare uma segunda entrada':
     ['w','b','pair','curve','wire','cross'].includes(spec.shape)?'Passagem bloqueada · confira rotas alternativas':
     spec.shape==='f'||['Fade1','Sova1','Killjoy1','Chamber1'].includes(spec.key)?'Detecção · limpe dispositivos antes de avançar':
     ['r','o'].includes(spec.shape)?'Pressão em área · evite agrupar a equipe':null
    if(tag){if(!risks.has(tag))risks.set(tag,[]);risks.get(tag).push(n+' · '+skill)}
   })
   for(const [k,v] of risks){create(result,'strong',k);create(result,'p',v.join(' / '))}
   if(names.size)create(result,'small','Leitura aproximada por tipo de habilidade. Agentes repetidos contam uma vez.')
  }
  slots.forEach(s=>s.onchange=run);run()
 }
 function pistol81(){
  const box=dialog('Pistol · 800 créditos','Use Economia para simular compras. Registre funções e variantes neste rascunho.')
  action(box,'Abrir compras do primeiro round',()=>economy74(0))
  const title=input74(box,'Nome da variação'),rows=[]
  d.team.forEach((p,i)=>{if(!p.vacant&&!rival72(i))rows.push([p.name,input74(box,p.name+' · compra e função')])})
  if(!rows.length)create(box,'p','Adicione aliadas na prancheta para distribuir as funções.')
  else action(box,'Guardar variação',()=>{
   if(!title.value.trim()||!rows.some(x=>x[1].value.trim()))throw Error('Preencha o nome e as funções.')
   const x={title:title.value.slice(0,60),notes:rows.map(([n,z])=>n+' · '+z.value).join('\n')}
   snapshot();(d.pistol81||=[]).push(x);pistol81()
  })
  for(const [i,x] of (Array.isArray(d.pistol81)?d.pistol81:[]).entries()){
   create(box,'strong',x?.title);create(box,'p',x?.notes)
   action(box,'Remover variação',()=>{snapshot();d.pistol81.splice(i,1);pistol81()})
  }
 }
 function lab81(body){
  if(!window.frameElement?.connect||!parent.teamHub?.labRequest)throw Error('Entre pelo menu Comps da Lunar.')
  return parent.teamHub.labRequest(body)
 }
 function decide81(){
  const box=dialog('Modo decisão','Pare a execução no instante desejado. Cada jogadora escolhe um ponto no mapa e explica sua decisão. Para respostas da equipe, abra o mesmo tático por Comps.')
  const q=input74(box,'Pergunta','Qual seria sua próxima ação?')
  action(box,'Congelar em '+fmt(t),()=>{question81=q.value.slice(0,180);start('decision81',question81+' · toque no mapa')})
 }
 function response81(p){
  const isDecision=view==='decision81',title=isDecision?'Decisão':'Sugerir post-it'
  reset()
  const box=dialog(title,fmt(t)+' · '+(isDecision?question81:'Sua sugestão será avaliada pela liderança.'))
  const input=input74(box,isDecision?'Justificativa':'Texto do post-it','','textarea');input.maxLength=90
  if(isDecision)action(box,'Rever minha escolha',()=>{start('review81',input.value);dot=p;request()})
  action(box,'Enviar à liderança',async()=>{
   if(!input.value.trim())throw Error('Preencha o texto.')
   const data={op:'add',kind:isDecision?'resposta':'sugestao',title:(d.title+' · '+fmt(t)).slice(0,100),strategy:meta.id,version:meta.rev,x:p.x,y:p.y,
    details:isDecision?question81+' · '+d.map+' ('+Math.round(p.x)+', '+Math.round(p.y)+') · '+input.value:input.value}
   await lab81(data);close();tell('Enviado.')
  })
 }
 async function notes81(){
  if(!meta.id||meta.mode==='private')throw Error('Abra uma estratégia compartilhada por Comps.')
  const box=dialog('Equipe · '+d.title,'Notas individuais e sugestões vinculadas à estratégia salva.')
  const {items,coach:admin,people}=await lab81({op:'list'})
  const name=id=>people.find(x=>x.id===id)?.name||'Integrante'
  if(admin){
   const who=create(box,'select')
   for(const p of people)who.add(new Option(p.name,p.id))
   const msg=input74(box,'Instrução privada em '+fmt(t),'','textarea')
   action(box,'Enviar instrução',async()=>{
    if(!msg.value.trim())throw Error('Escreva a instrução.')
    await lab81({op:'add',kind:'dica',target:who.value,title:d.title+' · '+fmt(t),strategy:meta.id,details:msg.value})
    await notes81()
   })
  }
  action(box,'Sugerir post-it no mapa',()=>{
   if(dirty)throw Error('Salve ou reabra a estratégia antes de sugerir.')
   start('suggest81','Toque onde inserir sua observação')
  })
  for(const r of items.filter(x=>String(x.body.strategy)===String(meta.id))){
   const v=r.body
   create(box,'strong',name(r.author)+(r.kind==='dica'?' → '+name(r.target):'')+' · '+v.title)
   create(box,'p',v.details+(v.state?' · '+v.state:''))
   if(r.kind!=='sugestao'||!admin||v.state)continue
   action(box,'Ver ponto',()=>{start('review81',v.details);dot={x:v.x,y:v.y};request()})
   action(box,'Aceitar no rascunho',async()=>{
    if(v.map!==d.map||d.marks.length>=250||v.version!==meta.rev)throw Error('Confira a versão e o limite da prancheta.')
    await lab81({op:'update',id:r.id,rev:r.rev,state:'Aceita'})
    snapshot();d.marks.push({x:v.x,y:v.y,type:'text',label:v.details.slice(0,90),paper:1,comment:true,t:0,end:100,slot,color:'#ffd975',angle:0,size:20,points:[]})
    close();render();tell('Post-it inserido. Salve a estratégia ou uma cópia.')
   })
   action(box,'Recusar sugestão',async()=>{await lab81({op:'update',id:r.id,rev:r.rev,state:'Recusada'});await notes81()})
  }
 }
 function branches74(anti=false){
  const prop=anti?'rivals74':'plans74'
  const box=dialog(anti?'Biblioteca de anti-strats':'Cenários condicionais','Guarde aqui a formação, rotas e ações atuais. Edite a prancheta para registrar outra opção. Salve a estratégia para manter os planos.')
  const title=input74(box,anti?'Adversário e composição':'Se acontecer…')
  const notes=input74(box,anti?'Tendências e resposta':'Então executar…','','textarea')
  const items=Array.isArray(d[prop])?d[prop]:[]
  if(anti&&window.frameElement?.connect)action(box,'Consultar outros adversários',async()=>{
   const opponents=await api({op:'lab.rivals'})
   if(!opponents.length)return create(box,'p','Salve a primeira estratégia com uma anti-strat.')
   for(const a of opponents){
    create(box,'strong',a.map+' · '+a.title);create(box,'p',a.notes)
    action(box,'Abrir estratégia · '+a.strategy,async()=>{
     if(!leave())return
     const {doc,...info}=await api({op:'read',id:a.id})
     replace(doc,info);branches74(true)
    })
   }
  })
  action(box,'Registrar plano atual',()=>{
   if(!title.value.trim()||title.value.length>70)throw Error('Use de 1 a 70 caracteres no primeiro campo.')
   const data={title:title.value,notes:notes.value,team:structuredClone(d.team),marks:clean74(d).marks,side:d.side,map:d.map,time:t}
   if(JSON.stringify(d).length+JSON.stringify(data).length>98000)throw Error('Estratégia grande. Use outra cópia.')
   snapshot();d[prop]=[...items,data];branches74(anti)
  })
  items.forEach((x,i)=>{
   create(box,'strong',x.title);create(box,'p',x.notes)
   action(box,'Aplicar e reproduzir · '+fmt(x.time),()=>{
    if(!confirm('Substituir posições e marcações atuais pelo plano? Você pode desfazer.'))return
    snapshot();Object.assign(d,structuredClone({team:x.team,marks:x.marks,side:x.side}));slot=0;selected=null;mode('select');render();close();seek(x.time);$('play').click()
   })
   action(box,'Remover plano',()=>{snapshot();d[prop]=items.filter(y=>y!==x);branches74(anti)})
  })
 }
 function economy74(round=0){
  const box=dialog('Economia','Simule compras por round. Confira os preços no jogo e ajuste os créditos e utilitários manualmente.')
  const rounds=Array.isArray(d.buys74)?d.buys74:[]
  const fields=[],total=create(box,'strong')
  const chooser=create(box,'select')
  for(let i=0;i<=rounds.length;i++)chooser.add(new Option(i===rounds.length?'Novo round':'Round '+(i+1),i))
  chooser.value=round;chooser.onchange=()=>economy74(+chooser.value)
  const calc=()=>{
   let sum=0
   for(const {money,gun,armor,skills,result} of fields){
    const cost=+gun.value + +armor.value + +skills.value
    sum+=cost;result.textContent='Compra '+cost+' · saldo '+(+money.value-cost)
   }
   total.textContent='Investimento da equipe · '+sum
  }
  const select=(choices,val)=>{const s=create(box,'select');for(const [k,v] of Object.entries(choices))s.add(new Option(k+' · '+v,v));s.value=val;return s}
  const allies=d.team.filter((a,i)=>!a.vacant&&!rival72(i))
  for(const [i,a] of (allies.length?allies:[{name:'Jogadora'}]).entries()){
   const r=rounds[round]?.[i]||{}
   create(box,'strong',a.name)
   const money=input74(box,'Créditos',r.money??800),gun=select({'Classic':0,Ghost:500,Sheriff:800,Spectre:1600,'Vandal / Phantom':2900,Operator:4700},r.gun||0)
   const armor=select({'Sem escudo':0,Leve:400,Regenerativo:650,Pesado:1000},r.armor||0),skills=input74(box,'Habilidades e extras',r.skills||0)
   for(const n of [money,skills]){n.type='number';n.min=0;n.max=9000}
   fields.push({money,gun,armor,skills,result:create(box,'p')})
  }
  for(const el of box.querySelectorAll('input,select'))el.oninput=calc
  calc()
  action(box,'Guardar round na estratégia',()=>{
   const data=fields.map(({money,gun,armor,skills})=>{
    if(!money.checkValidity()||!skills.checkValidity())throw Error('Confira os valores.')
    return {money:+money.value,skills:+skills.value,gun:+gun.value,armor:+armor.value}
   })
   snapshot();d.buys74=rounds.slice();d.buys74[round]=data;close();tell('Round registrado. Salve a estratégia.')
  })
 }
 async function compare74(){
  const box=dialog('Comparar estratégias','Escolha outra estratégia ou um plano desta prancheta. A comparação usa a mesma escala de tempo.')
  const rows=[...local63.map(doc=>({title:doc.title,doc})),...[...(d.plans74||[]),...(d.rivals74||[])].map(doc=>({title:doc.title,doc}))]
  if(window.frameElement?.connect)rows.push(...await api({op:'list'}))
  if(!rows.length)create(box,'p','Salve um cenário condicional primeiro.')
  for(const row of rows)action(box,row.title,async()=>{
   const docs=[d,row.doc||(await api({op:'read',id:row.id})).doc]
   const imgs=await Promise.all(docs.map(async a=>{const im=new Image();im.src='/t-'+a.map+'.png';await im.decode();return im}))
   box.replaceChildren()
   const group=create(box,'div');group.style.cssText='display:flex;gap:4px'
   const canvases=docs.map(a=>{
    const cell=create(group,'div');cell.style.width='49%';create(cell,'strong',a.title)
    const cv=create(cell,'canvas');cv.width=cv.height=600;cv.style.cssText='position:static;height:auto;pointer-events:none;width:100%;background:#111b2b;border-radius:12px';return cv
   })
   const time=create(box,'input');time.type='range';time.min=0;time.max=100;time.step=.05;time.value=0;time.style.width='100%'
   const stamp=create(box,'strong')
   function update(){
    const sec=+time.value;stamp.textContent=fmt(sec)
    docs.forEach((a,i)=>{
     const g=canvases[i].getContext('2d');g.clearRect(0,0,600,600);g.save();g.scale(.6,.6)
     g.translate(500,500);const angle=initialAngle(a.map)*Math.PI/2;g.rotate(angle);g.translate(-500,-500)
     g.drawImage(imgs[i],0,0,1000,1000)
     const portrait74=(p,n,j,r)=>{g.save();g.translate(p.x,p.y);g.rotate(-angle);g.fillStyle='#182039';g.fillRect(-r,-r,r*2,r*2);g.drawImage(atlas,j*96,agents[n][0]*96,96,96,-r,-r,r*2,r*2);g.restore()}
     for(const m of a.marks)if(m.t<=sec&&m.end>=sec){
      g.strokeStyle=m.color;g.lineWidth=6;g.beginPath();g.moveTo(m.x,m.y)
      for(const p of m.points)g.lineTo(p.x,p.y)
      if(m.type==='skill'){
       const n=a.team[m.slot].name,s=preset(n,m.skill,a.map);g.strokeStyle=effect72(n,m.skill)
       if(s.shape==='o'){g.beginPath();g.arc(m.x,m.y,m.size,0,Math.PI*2)}
       else if(!m.points.length){const e=tipOf(m);g.lineTo(e.x,e.y)}
       if(compact73(m)||marker80(s)){portrait74(m,n,m.skill+1,21);g.beginPath()}
       else if(s.shape==='o'){
        g.fillStyle=s.smoke?smoke64[n][1]+'ed':effect72(n,m.skill)+'85';g.fill()
        if(s.smoke){g.save();g.translate(m.x,m.y);g.rotate(-angle);g.fillStyle='white';g.font='bold 27px system-ui';g.fillText(Math.ceil(m.end-sec)+'s',0,m.size+25);g.restore()}
       }
      }else if(m.type==='circle')g.arc(m.x,m.y,m.size,0,Math.PI*2)
      else if(!m.points.length){g.fillStyle=m.color;g.fillRect(m.x-10,m.y-10,20,20)}
      g.stroke()
     }
     for(const p of a.team)if(!p.vacant)portrait74(positionAt(p,sec),p.name,0,32)
     g.restore()
    })
   }
   let run=false,last=0
   function animate(now){
    if(!run||!group.isConnected||!$('modal').open)return
    if(now-last>=50){time.value=+time.value+(now-last)/1000;last=now;update()}
    if(+time.value<100)requestAnimationFrame(animate);else run=false
   }
   time.oninput=update;update()
   let frame
   button(box,'Reproduzir / pausar',()=>{run=!run;if(run){if(+time.value>=100)time.value=0;last=performance.now();frame=requestAnimationFrame(animate)}else cancelAnimationFrame(frame)})
  })
 }
 function film74(narrate){
  const box=dialog(narrate?'Apresentação narrada':'Replay cinematográfico',narrate?'Ao iniciar, permita o microfone. A gravação fica no aparelho. Use Sair para baixar.':'A câmera acompanha a última habilidade e destaca quem executou. Sair encerra e baixa o vídeo.')
  const names=d.team.map((p,i)=>p.vacant?null:input74(box,p.name+' · '+(i+1),p.name))
  action(box,'Iniciar gravação',async()=>{
   if(!window.MediaRecorder||!board.captureStream||narrate&&!navigator.mediaDevices?.getUserMedia)throw Error('Gravação indisponível neste navegador.')
   const mic=narrate?await navigator.mediaDevices.getUserMedia({audio:true}):null
   try{
    if(!box.isConnected||!$('modal').open||!names.every(n=>!n||n.isConnected)){mic?.getTracks().forEach(tr=>tr.stop());return}
    video({mic,names:names.map(n=>n?.value.slice(0,30))})
   }catch(e){mic?.getTracks().forEach(tr=>tr.stop());throw e}
  })
 }

 function menu(){
  if(workshop74)return tell('Saia da edição em grupo para usar o Estúdio.')
  if(room71)return tell('Encerre a sala para usar as outras apresentações.')
  hideDrawer();$('rail57').classList.remove('open')
  reset()
  const box=dialog('Estúdio','As visualizações são temporárias. Salve as edições na prancheta.')
  function section(name,items){
   create(box,'strong',name).style.marginTop='10px'
   const grid=create(box,'div');grid.className='grid69'
   for(const [text,fn] of Object.entries(items))action(grid,text,fn)
  }
  section('Laboratório',{'Árvore de jogadas':tree81,'Fantasma de execução':ghostReview81,'Modo decisão':decide81,'Composição adversária':enemy81,'Planejar pistol':pistol81,'Mapa de pressão':pressure81,'Comparar rotações':pathsMenu81,'Instruções e sugestões':notes81})
  section('Preparação',{'Edição em grupo':group74,'Simular round':()=>{start('sim','Simulação');seek(0);$('play').click()},'Detector de falhas':audit74,'Visão com smokes':()=>choose('vision'),'Cenários condicionais':()=>branches74(),'Prova tática':examMenu74,'Comparar estratégias':compare74,'Replay cinematográfico':()=>film74(false),'Anti-strats':()=>branches74(true),'Economia':()=>economy74(),'Controle territorial':()=>start('heat','32 m · verde aliadas · vermelho rivais · amarelo disputa · cinza livre'),'Apresentação narrada':()=>film74(true)})
  section('Sala ao vivo',{'Criar sala':()=>rooms71(true),'Entrar na sala':()=>rooms71()})
  section('Explicar',{'Apresentar versão salva':present,'Ver apresentações':rooms,'Laser':()=>start('laser','Toque para apontar'),'Adversários':()=>{start('fog','Adversários');reveal()},'Comentar':()=>start('comment','Toque no mapa'),'Visão 2D':()=>choose('vision')})
  section('Ensaiar',{'Visão individual':()=>choose('single'),'Treinar posição':()=>choose('practice'),'Cronômetro':schedule,'Lineups':()=>{
   const list=dialog('Lineups','Escolha uma habilidade colocada no mapa.')
   for(const m of d.marks.filter(m=>m.type==='skill'))action(list,fmt(m.t)+' · '+d.team[m.slot].name+' / '+skillName(m),()=>lineup(m))
   if(!list.childElementCount)create(list,'span','Coloque uma habilidade primeiro.')
  }})
  section('Organizar',{'Pastas':()=>folders(),'Classificar':()=>{
   const l=dialog('Categoria','Mapa e lado são automáticos. Salve depois de escolher.')
   for(const tag of [...tags.slice(0,-1),'Sem categoria'])button(l,tag,()=>{snapshot();d.category=tag==='Sem categoria'?'':tag;close()})
  },'Setups':setups,'Criar variação':()=>{
   const l=dialog('Variação','Salva uma cópia privada com as alterações atuais. A original fica na biblioteca.')
   for(const letter of ['A','B','C'])action(l,'Plano '+letter,async()=>{
    const doc=structuredClone(d);doc.title=doc.title.slice(0,60)+' · Plano '+letter
    await api({op:'save',mode:'private',doc});close();tell('Cópia salva na biblioteca.')
   })
  },'Histórico':history})
  section('Exportar',{'Vídeo da execução':video,'Playbook PDF':()=>folders(true)})
 }
 function init(){
  create(document.head,'style').textContent=`
  .grid69{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .grid69 button{min-height:42px;font-size:13px;padding:8px}
  #bar69:not([hidden]){position:absolute;z-index:4;top:6px;left:50%;transform:translateX(-50%);width:max-content;max-width:96%;display:flex;gap:6px;align-items:center;padding:5px 8px;color:white;background:#152b42ed;border-radius:12px;font-size:12px}
  #bar69:not([hidden]){flex-wrap:wrap;max-height:38vh;overflow:auto} #bar69 span{overflow-wrap:anywhere} #bar69 select{background:#152b42;color:white} #bar69 button{padding:7px;flex:none;font-size:12px}
  #list:has(.grid69) :is(textarea,select){width:100%;min-width:0;padding:10px}
  #list button[hidden]{display:none!important}
  `
  document.addEventListener('keydown',e=>{if(view&&e.key==='Escape'&&!$('modal').open)reset()})
  const b=button($('rail57'),'Estúdio',menu);b.id='studio69';$('pdf60').before(b)
  bar=create($('stage'),'div');bar.id='bar69';bar.hidden=true
  for(const key of ['pointerdown','pointermove'])board.addEventListener(key,point,true)
 }
 return {simulation:()=>view==="sim",active:()=>!!view,init,reset,paint,allowed,permits,lineup,speed:()=>view==='watch'?session?.speed:null}
})()

const brand70='<svg viewBox="0 0 40 40" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M22 2A18 18 0 1 0 38 22 15 15 0 1 1 22 2"/><path d="M29 0Q29 10 19 11Q29 12 29 22Q30 12 40 11Q30 10 29 0"/></svg> Lunar Tactics'
async function gallery70(){
 if(room71)return tell('Encerre a sala antes de trocar de estratégia.')
 if($('shelf70'))return
 pause()
 const box=create(document.body,'dialog');box.id='shelf70'
 box.onclose=()=>box.remove()
 const nav=create(box,'nav'),back=button(nav,'',()=>box.close())
 back.innerHTML=brand70;back.className='brand70'
 button(nav,'Prancheta',()=>box.close());button(nav,'Biblioteca',()=>box.scrollTop=0).className='solid70'
 button(nav,'Estúdio',()=>{box.close();$('studio69').click()})
 button(nav,'Sala ao vivo',()=>{box.close();rooms71()}).id='rooms71'
 button(nav,'×',()=>box.close()).ariaLabel='Fechar biblioteca'
 const hero=create(box,'div');hero.id='hero70'
 create(hero,'small','Lunar Stars   /   Comps');create(hero,'h1','Estratégias')
 create(hero,'p','Organize as jogadas e prepare o próximo treino.')
 const scene=create(hero,'div')
 scene.setAttribute('aria-hidden','true')
 scene.innerHTML=`<div style="position:absolute;inset:18% 5% 12%;border-radius:60% 40% 50% 35% / 65% 40% 60% 35%;background:center 54%/cover url('/sunset-fundo.webp');transform:rotate(-4deg)"></div>
 <div style="position:absolute;inset:0;overflow:hidden;clip-path:ellipse(49% 48% at 50% 46%)">
 <img alt="" src="/agents/omen.webp" style="position:absolute;left:19%;top:12%;width:36%">
 <img alt="" src="/agents/jett.webp" style="position:absolute;left:43%;top:1%;width:38%">
 </div>`
 button(hero,'＋ Nova estratégia',()=>{box.close();maps71()})
 const columns=create(box,'div');columns.className='columns70'
 const filters=create(columns,'div'),content=create(columns,'div'),row=create(content,'div')
 row.className='row';const total=create(row,'strong');total.className='grow'
 const order=create(row,'select');order.add(new Option('Mais recentes','date'));order.add(new Option('Nome A–Z','title'))
 const cards=create(content,'div');cards.id='grid70'
 const state=create(content,'p','Carregando estratégias…')
 create(filters,'h3','Filtros')
 const search=create(filters,'input');search.type='search';search.placeholder='Buscar estratégia'
 const tests=[],data=[]
 function paint(){
  const result=data.filter(r=>r.title.toLowerCase().includes(search.value.trim().toLowerCase())&&tests.every(fn=>fn(r)))
  if(order.value==='title')result.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'))
  total.textContent=result.length+(result.length===1?' estratégia':' estratégias')
  cards.replaceChildren()
  for(const r of result){
   const wrap=create(cards,'div');wrap.className='saved71'
   const card=button(wrap,'',async()=>{
    if(r.doc===d){box.close();return}
    if(!leave())return
    card.disabled=true
    try{
     if(!r.doc){
      const {doc,...record}=await api({op:'read',id:r.id})
      if(!box.open)return
      replace(doc,record)
     }else if(r.doc!==d){replace(structuredClone(r.doc));changed()}
     box.close()
    }catch(e){state.textContent=e.message;card.disabled=false}
   })
   if(Object.hasOwn(maps,r.map)){
    const image=create(card,'img');image.loading='lazy';image.src='/map-'+encodeURIComponent(r.map)+'.webp';image.alt=''
   }
   create(card,'strong',r.title)
   create(card,'small',[r.map,r.side,r.category].filter(Boolean).join(' · '))
   const foot=create(card,'div');foot.className='row'
   for(const name of (r.agents||[]).slice(0,5))if(Object.hasOwn(agents,name))icon(foot,name)
   create(foot,'small',r.doc?(r.doc===d?'Atual':'Local'):r.mine?'Minha':r.mode==='edit'?'Equipe':'Leitura')
   create(foot,'b','↗')
   if(r.mine&&r.id){
    const remove=button(wrap,'Excluir',async()=>{if(await archive71(r)){box.remove();gallery70()}})
    remove.className='remove71';remove.ariaLabel='Excluir estratégia '+r.title
   }
   if(r.mine&&(r.lineups||r.doc?.marks.some(m=>m.lineup)))button(wrap,'Excluir lineup',()=>removeLine71(r)).className='line71'
  }
  if(!result.length&&data.length)create(cards,'p','Nenhuma estratégia com esses filtros.')
  if(!data.length){
   for(const el of [...filters.querySelectorAll('details')].slice(1))el.hidden=true
   mine.hidden=true;search.placeholder='Buscar mapa'
   total.textContent='Escolha um mapa';order.hidden=true
   for(const map of Object.keys(maps).sort()){
    if(!map.toLowerCase().includes(search.value.toLowerCase().trim())||!tests[0]({map}))continue
    const b=button(cards,'',()=>{if(leave()){box.close();replace(fresh(map,d.side))}})
    const pic=create(b,'img');pic.src='/map-'+map+'.webp';pic.loading='lazy'
    create(b,'strong',map);create(b,'small','＋ Nova estratégia')
   }
  }
 }
 search.oninput=order.onchange=paint
 for(const [key,name,values] of [['map','Mapa',Object.keys(maps).sort()],['side','Lado',['Ataque','Defesa']],['category','Categoria',['Pistol','Eco','Armado','Retake','Pós-plant','Setup']]]){
  const group=create(filters,'details');group.open=!mobile.matches;create(group,'summary',name)
  const selected=new Set()
  tests.push(r=>!selected.size||selected.has(r[key]))
  for(const v of values){
   const chip=button(group,v,()=>{if(selected.has(v))selected.delete(v);else selected.add(v);chip.classList.toggle('solid70',selected.has(v));paint()})
  }
 }
 const mine=create(filters,'label','Só minhas '),toggle=create(mine,'input');toggle.type='checkbox';toggle.onchange=paint;tests.push(r=>!toggle.checked||r.mine)
 button(filters,'Salvar cópia privada',()=>{box.close();save('private',true)})
 if(window.frameElement?.connect)button(filters,'Lixeira',()=>{box.close();trash71()})
 button(filters,'Lista compacta',()=>{box.close();library()})
 box.showModal();box.focus()
 for(const doc of local63)data.push({doc,title:doc.title,map:doc.map,side:doc.side,mine:true,agents:allies72(doc).filter(a=>!a.vacant).map(a=>a.name)})
 try{
  if(window.frameElement?.connect){data.push(...await api({op:'list'}));state.textContent=''}
  else state.textContent='Abra em Comps para acessar as estratégias da equipe.'
 }catch(e){state.textContent=e.message}
 if((dirty||d.marks.length||d.team.some(a=>!a.vacant))&&(!meta.id||dirty||!data.some(r=>r.id===meta.id)))data.unshift({doc:d,title:d.title,map:d.map,side:d.side,category:d.category,mine:true,agents:allies72(d).filter(a=>!a.vacant).map(a=>a.name)})
 paint()
}
function design70(){
 const head=document.querySelector('header'),bar=document.querySelector('.bar'),aside=document.querySelector('aside')
 const brand=head.querySelector('h1');brand.innerHTML=brand70;brand.className='brand70'
 const tab=button(head,'Prancheta',()=>{hideDrawer();$('rail57').classList.remove('open')})
 tab.className='solid70';tab.id='tab70';$('status').before(tab,$('library'))
 const studio=button(head,'Estúdio',()=>$('studio69').click());studio.id='hub70';$('status').before(studio)
 const team=button(head,'Equipe',()=>{document.body.classList.remove('wide62');showDrawer();aside.scrollTop=0});team.id='squad70';$('status').before(team)
 bar.prepend($('title'),$('map'),$('side'));$('open57').textContent='☰';$('open57').ariaLabel='Ferramentas'
 $('share').ariaLabel='Compartilhar'
 const smallShare=()=>{if(matchMedia('(max-width:570px)').matches)$('share').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 16V3M6 9l6-6 6 6M3 13v8h18v-8"/></svg>';else $('share').textContent='Compartilhar'}
 smallShare();matchMedia('(max-width:570px)').addEventListener('change',smallShare)
 const strip=create($('desk'),'div');strip.id='quick70';$('stage').after(strip)
 for(const k of ['select','pen','erase','arrow','text','pan']){
  const b=button(strip,'',()=>tools[k].click());b.title=tools[k].title;b.ariaLabel=tools[k].title;b.dataset.key=k
  const svg=tools[k].querySelector('svg')
  if(svg)b.append(svg.cloneNode(true));else b.textContent=tools[k].textContent.slice(0,1)
 }
 const edit=button(strip,'•••',()=>$('open57').click());edit.ariaLabel='Mais ferramentas'
 const foot=create(document.body,'div');foot.id='sheet70';$('time').after(foot)
 const lineup=create(foot,'div'),skills=create(foot,'div')
 const sync=()=>{
  if(!d)return
  lineup.replaceChildren();skills.replaceChildren()
  const base=sideStart()
  const toggle=button(lineup,base?'Inimigos ⇄':'Aliados ⇄',()=>$('teams58').children[base?0:1].click())
  toggle.className='solid70'
  const indices=d.team.map((_,i)=>i).filter(i=>sideStart(i)===base)
  const first=Math.max(0,Math.min(indices.length-5,indices.indexOf(slot)-2))
  for(const i of indices.slice(first,first+5)){
   const a=d.team[i],b=button(lineup,a.vacant?'+':'',()=>{if(a.vacant)roster(i);else $('team').children[indices.indexOf(i)].click()})
   if(!a.vacant)icon(b,a.name)
   b.ariaLabel=a.vacant?'Adicionar à equipe':a.name+' · painel';b.classList.toggle('picked70',slot===i)
  }
  if(d.team[slot].vacant){button(skills,'Escolher agente',()=>roster(slot));return}
  agents[d.team[slot].name][2].forEach(([name,key],i)=>{
   const b=button(skills,'',()=>$('skills').children[i].click());b.dataset.key70=key;b.ariaLabel=name+' · painel';icon(b,d.team[slot].name,i+1).style.boxShadow='inset 0 -3px '+effect72(d.team[slot].name,i);create(b,'small',key);b.classList.toggle('picked70',tool==='skill'&&skill===i)
  })
 }
 new MutationObserver(sync).observe($('team'),{childList:true})
 const responsive=()=>{
  if(mobile.matches){bar.append($('teams58'));sync()}
  else aside.prepend($('teams58'))
 }
 responsive();mobile.addEventListener('change',responsive)
 let y
 foot.addEventListener('touchstart',e=>y=e.touches[0].clientY,{passive:true})
 foot.addEventListener('touchend',e=>{if(y-e.changedTouches[0].clientY>30)showDrawer()},{passive:true})
 aside.querySelector('.row').addEventListener('touchstart',e=>y=e.touches[0].clientY,{passive:true})
 aside.querySelector('.row').addEventListener('touchend',e=>{if(e.changedTouches[0].clientY-y>30)hideDrawer()},{passive:true})
 // One pointer stream for taps, drawing and two-finger navigation.
 const touches75=new Map()
 let first75=null,pinch75=null
 const pair75=()=>{
  const [a,b]=touches75.values(),rect=board.getBoundingClientRect()
  return {x:(a.x+b.x)/2-rect.left,y:(a.y+b.y)/2-rect.top,span:Math.max(8,dist(a,b))}
 }
 function begin75(){
  const pair=pair75()
  if(first75){
   const prev=first75
   if(drag?.id===prev.event.pointerId||prev.started&&version===prev.version+1){
    drag=null
    if(version===prev.version+1&&undo.length){
     d=JSON.parse(undo.pop());dirty=prev.dirty;redo=prev.redo
     if(prev.old&&undo.length===34)undo.unshift(prev.old)
     $('status').textContent=prev.status;version++
    }
    slot=prev.slot;selected=d.marks[prev.index]||null;placement=prev.placement
    pan=prev.pan;ruler=prev.ruler;mode(prev.tool);render()
   }
   first75=null
  }
  hover=null;hide61();transform()
  pinch75={...pair,zoom,pan:{...pan},center:{...C}}
 }
 function gesture75(e){
  if(e.pointerType!=='touch')return
  const id=e.pointerId
  if(e.type==='pointerdown'){
   if(!d||room71&&!room71.host||studio69.active()||room71?.laser)return
   if(!touches75.size&&(e.target!==board||!e.isPrimary))return
   if(touches75.size&&!$('stage').contains(e.target))return
   touches75.set(id,{x:e.clientX,y:e.clientY})
   board.setPointerCapture(id)
   if(touches75.size===2)begin75()
   else if(!pinch75&&touches75.size===1)first75={event:e,dirty,version,redo,old:undo.length===35?undo[0]:null,status:$('status').textContent,slot,index:d.marks.indexOf(selected),placement,pan:{...pan},ruler,tool}
   e.stopImmediatePropagation();return
  }
  if(!touches75.has(id))return
  if(e.type==='pointermove'){
   touches75.set(id,{x:e.clientX,y:e.clientY})
   if(pinch75){
    e.stopImmediatePropagation()
    if(touches75.size<2)return
    const cur=pair75(),start=pinch75
    setZoom(start.zoom*cur.span/start.span)
    const ratio=zoom/start.zoom
    for(const axis of ['x','y'])pan[axis]=start.pan[axis]+cur[axis]-start[axis]+(start[axis]-start.center[axis])*(1-ratio)
    transform()
    pan.x=clamp(pan.x,-S*500,S*500);pan.y=clamp(pan.y,-S*500,S*500)
    return
   }
   if(first75&&!first75.started){
    const start=first75.event
    if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<5){e.stopImmediatePropagation();return}
    first75.started=true;pick(start)
   }
   return
  }
  touches75.delete(id)
  if(pinch75){
   e.stopImmediatePropagation()
   if(!touches75.size)pinch75=null
   else if(touches75.size>=2)begin75()
   return
  }
  const first=first75;first75=null
  if(first&&!first.started&&e.type==='pointerup')pick(first.event)
 }
 for(const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,gesture75,true)
 window.addEventListener('blur',()=>{if(touches75.size){touches75.clear();first75=pinch75=null;drag=null;request()}})
 create(document.head,'style').textContent=`
 @media(pointer:coarse){
 #desk #stage .zoom button{min-width:clamp(32px,10vw,40px);min-height:38px;touch-action:manipulation}
 #desk #stage .zoom{max-width:calc(100% - 8px);gap:1px}
 #desk #stage canvas{touch-action:none;user-select:none;-webkit-touch-callout:none}
 }
 html:not(.night63){--fg:#121213;--surface:white;--soft:#f3f2f1;--stroke:#e7e5e3;--accent:#151517;--sub:#606063;--muted:#68686a}
 html:not(.night63) body,html:not(.night63) #shelf70{background:#f1f0ef;color:#141416}
 body{font-family:Inter,"Helvetica Neue",Arial,sans-serif;gap:7px;padding:10px}
 body header,#shelf70 nav{display:flex;align-items:center;gap:8px;padding:3px 5px 8px;border:0;background:transparent}
 header img,header .grow small,header h1:after{display:none!important}
 .brand70,header h1.brand70{display:flex;align-items:center;font-size:22px;letter-spacing:-1px;gap:7px;white-space:nowrap;font-weight:700}
 header .grow{flex:initial;margin-right:18px}
 #status{margin-left:auto}
 body header button,#shelf70 :is(button,select),body #desk .bar :is(button,select),#teams58 button{border-radius:32px;padding:10px 16px;font-size:14px;font-weight:550;color:var(--fg);background:var(--surface);box-shadow:0 3px 9px #23160f08;border:0}
 body header button:hover,#shelf70 button:hover{box-shadow:0 4px 16px #17100c21}
 html body .solid70,html body #save,html body #play,html body #teams58 button[aria-pressed=true],html body #shelf70 .solid70,html body #steps57 button.on,html body #filters57 button.on{color:white!important;background:#111113!important}
 #play:not(.running):before{border-left-color:white}
 html.night63 body .solid70,html.night63 body #save,html.night63 body #teams58 button[aria-pressed=true],html.night63 body #shelf70 .solid70{color:#111!important;background:white!important}
 #shelf70{width:100vw;max-width:none;height:100dvh;max-height:none;padding:20px 3vw;border:0;border-radius:0;overflow:auto}
 #shelf70 nav{padding:0}
 #shelf70 nav button:last-child{margin-left:auto;font-size:21px}
 #shelf70 nav .brand70{background:transparent!important;border:none;box-shadow:none;font-size:23px;font-weight:bold;padding-left:0}
 #hero70{isolation:isolate;position:relative;display:flex;flex-direction:column;justify-content:center;height:clamp(190px,18vw,300px)}
 #hero70 h1{font-weight:500;font-size:clamp(44px,6.4vw,120px);letter-spacing:-.075em;margin:7px 0}
 #hero70 :is(p,small){color:var(--sub);font-size:clamp(13px,1.1vw,18px)}
 #hero70>div{position:absolute;left:37%;width:47%;height:110%;z-index:-1;filter:drop-shadow(7px 14px 8px #46332224)}
 #shelf70 #hero70 button{position:absolute;right:0;font-size:16px;padding:15px 21px}
 .columns70{display:grid;grid-template-columns:clamp(185px,18vw,300px) minmax(0,1fr);gap:18px;align-items:start}
 .columns70>div:first-child,#shelf70 #grid70 button{padding:18px;background:var(--surface);border-radius:24px}
 .columns70 details{padding-top:16px}
 .columns70 summary,.columns70 label{display:block;margin-bottom:6px;font-size:14px;font-weight:600}
 .columns70 label{margin-top:16px}
 #shelf70 .columns70>div:first-child button{background:var(--soft);box-shadow:none;padding:8px 10px;font-size:13px;margin:3px}
 #shelf70 input[type=search]{width:100%;margin-top:12px;background:var(--soft);border-radius:17px;padding:10px;color:inherit}
 #grid70{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:12px}
 #shelf70 #grid70 button{min-width:0;text-align:left;padding:9px;transition:transform .16s}
 #grid70 button:hover{transform:translateY(-3px)}
 #grid70 img{width:100%;aspect-ratio:1.54;object-fit:cover;border-radius:17px}
 #grid70 :is(strong,small){display:block;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;margin:4px;color:var(--sub)}
 #grid70 strong{font-size:clamp(16px,1.35vw,23px);letter-spacing:-.035em;color:var(--fg)}
 #grid70 .row{gap:0;margin:13px 4px 3px}
 #grid70 .icon{width:clamp(22px,2.4vw,38px);height:auto;aspect-ratio:1;margin-right:-6px;background-color:#dad7d2;box-shadow:0 0 0 2px var(--surface);border-radius:50%}
 #grid70 .row small{margin-left:12px}
 #grid70 b{margin-left:auto;padding:7px;background:#111;color:white;border-radius:100%;font-size:18px;line-height:1}
 #sheet70{display:none}
 body #desk,body #time,body aside,body #dock57,body #rail57{border-radius:20px;border:1px solid #8881;box-shadow:0 4px 16px #15120c05}
 body #desk{background:transparent;border:0;box-shadow:none}
 html:not(.night63) body #desk .bar{background:transparent;border:0}
 html:not(.night63) body #stage{background:linear-gradient(130deg,#faf9f8,#e9e7e6);border:1px solid white}
 #stage{border-radius:18px;overflow:hidden}
 html:not(.night63) #tip{background:transparent;color:#444}
 #tip{padding:5px 10px;font-size:11px}
 body .bar #title{font-size:23px;letter-spacing:-.04em;background:transparent;font-weight:bold;border:0;padding:5px}
 #rail57 .row:nth-child(2):empty{display:none}
 #desk .bar{padding:0 0 8px}
 main #rail57{display:none;position:absolute;inset:0 auto 0 0;z-index:7;width:min(280px,96%);overflow:auto;box-shadow:0 0 0 100vw #15131645}
 main #rail57.open,main #hide57,main #open57{display:block}
 #quick70{display:flex;gap:5px;align-items:center;background:var(--surface);box-shadow:0 4px 15px #16121513;padding:6px;border-radius:20px}
 #quick70 button{width:38px;height:38px;background:transparent;border:none;color:var(--fg);padding:6px;border-radius:11px}
 #quick70 button.on{background:#111!important;color:white!important}
 #quick70 button svg{width:20px;height:20px;display:block;margin:auto}
 #quick70 button:hover{outline:1px solid #8887}
 #teams58{border-radius:28px;padding:4px}
 #teams58 button{flex:1;padding:9px;background:transparent;box-shadow:none}
 body aside #team .icon,#sheet70 .icon{border-radius:10px;background-color:#dedbd9}
 body aside #team .icon{width:clamp(36px,3.5vw,63px);height:auto;aspect-ratio:1}
 #team button{overflow:hidden}
 #team button.on .icon{outline:2px solid var(--fg);outline-offset:-2px}
 body #skills{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
 body #skills button{flex-direction:column;background:transparent;padding:3px;gap:3px;text-align:center}
 body #skills button .icon{width:clamp(31px,3.1vw,58px);height:auto;aspect-ratio:1;background-color:#262628;outline:2px solid #262628}
 body #skills button.on .icon{outline:2px solid var(--fg);outline-offset:3px}
 body #skills .grow{font-size:11px;overflow-wrap:anywhere;line-height:1.1}
 body #skills small:last-child{order:-1}
 body #skills [data-cd]:empty{display:none}
 body aside #who .icon{width:68px;height:68px;border-radius:17px}
 #who strong{font-size:23px;letter-spacing:-.04em}
 body #time{padding:7px 14px}
 body #time input[type=range]{accent-color:#242324}
 @media(min-width:851px) and (min-height:651px){
 body:not(.focus) main{position:relative;grid-template-columns:minmax(0,1fr) clamp(274px,24vw,390px);gap:13px}
 body.wide62:not(.focus) main{grid-template-columns:1fr}
 body:not(.focus) #desk{padding-left:64px}
 #quick70{position:absolute;left:1px;top:54px;flex-direction:column;max-height:calc(100% - 66px);overflow:auto;scrollbar-width:none}
 body.focus #quick70{display:none}
 body aside{padding:16px}
 body:not(.night63) aside>.row:first-of-type h3{display:none}
 }
 @media(max-width:1140px){#grid70{grid-template-columns:repeat(3,minmax(0,1fr))}header #status{display:none}header #theme63{margin-left:auto}body header button{padding:9px 11px}}
 @media(max-width:990px){#grid70{grid-template-columns:repeat(2,minmax(0,1fr))}#squad70{display:none}body #desk .bar :is(button,select){padding:9px;font-size:12px}}
 @media(max-width:850px),(max-height:650px){
 body{padding:4px;gap:3px}
 body header{gap:5px;padding:2px}
 header h1.brand70{font-size:17px}
 header .grow{margin:0}
 header #tab70,header #squad70{display:none}
 body #desk .bar{padding:3px;gap:4px}
 body #desk .bar :is(button,select){padding:7px;font-size:12px;max-width:22vw}
 body .bar #title{order:-1;font-size:16px;min-width:62px}
 body #quick70{align-self:center;margin-top:4px;padding:2px 6px;border-radius:30px;gap:2px}
 body #quick70 button{width:35px;height:32px}
 body #time{padding:4px 6px}
 body #dock57{padding:3px 5px}
 body #teams58{padding:0}
 body aside.open{border-radius:22px 22px 0 0;padding:14px}
 body.focus #quick70{display:none}
 }
 @media(max-width:720px){
 #shelf70{padding:12px}
 #shelf70 nav{flex-wrap:wrap;gap:5px}
 #shelf70 nav .brand70{width:80%;justify-content:start;font-size:20px;order:-2}
 #shelf70 nav button:last-child{order:-1}
 #shelf70 nav button{padding:8px 10px;font-size:12px}
 #shelf70 #hero70{height:145px}
 #hero70>div{left:50%;width:53%;height:70%;top:1%}
 #hero70 h1{font-size:clamp(28px,8vw,52px)}
 #hero70 p{display:none}
 #shelf70 #hero70 button{position:static;align-self:start;padding:9px 12px;font-size:13px}
 .columns70{display:block}
 .columns70>div:first-child{padding:10px;margin-bottom:12px}
 .columns70 details{display:inline-block;padding:6px}
 .columns70 details[open]{display:block}
 .columns70 h3{display:none}
 .columns70 label{display:inline-block;margin-top:0}
 #shelf70 input[type=search]{margin:0}
 #shelf70 #grid70{gap:7px}
 #shelf70 #grid70 button{padding:6px;border-radius:18px}
 #grid70 img{border-radius:13px}
 #grid70 strong{font-size:15px}
 #grid70 .row small{display:none}
 #grid70 b{padding:5px}
 }
 @media(max-width:570px){
 header{flex-wrap:wrap}
 header #library,header #hub70,header #tab70,header #squad70{display:block;order:9;flex:1;padding:7px 3px;font-size:12px}
 header .grow{flex:1}
 header #share{font-size:0;padding:4px 8px}
 header #share:after{content:'↗';font-size:16px}
 header h1.brand70{font-size:16px;gap:3px}
 header h1 svg{width:23px}
 header .grow{min-width:calc(100% - 209px)}
 body #desk .bar #teams58{display:none}
 body #desk .bar #title{flex:1 1 20%}
 #desk #tip{font-size:10px;max-height:24px;padding:3px}
 body #time #fold63{display:block;font-size:11px;padding:5px}
 body.fold63:not(.focus) #dock57{display:none}
 body:not(.focus) #sheet70{display:flex;background:var(--surface);border-radius:20px 20px 0 0;gap:5px;align-items:center;justify-content:space-around;padding:11px 4px 6px;position:relative}
 #sheet70:before{content:'';position:absolute;top:4px;width:42px;height:3px;background:#9997;border-radius:4px}
 #sheet70>div{display:grid;grid-template-columns:repeat(5,1fr);align-items:center;gap:3px}
 #sheet70>div+div{grid-template-columns:repeat(4,1fr)}
 #sheet70>div button{padding:0;border:0;background:transparent}
 #sheet70>div:first-child button:first-child{grid-column:1/-1;padding:4px;font-size:11px}
 #sheet70 .icon,#sheet70>div:first-child button:not(:first-child){width:min(8.8vw,43px);height:min(8.8vw,43px);border-radius:8px}
 #sheet70>div+div .icon{background-color:#252525}
 #sheet70 small{display:block}
 #sheet70 .picked70 .icon{outline:2px solid var(--fg);outline-offset:1px}
 #sheet70>div+div button:only-child{grid-column:1/-1;font-size:12px;padding:8px 4px}
 main aside.open{width:100%;top:auto;max-height:95%;bottom:0}
 }
 @media(max-width:370px){body #desk .bar :is(button,select){font-size:11px;padding:6px 4px}body #time #fold63{font-size:10px}body .bar #title{font-size:14px}}
 @media(max-height:650px){body header button{font-size:11px;padding:6px}body #quick70 button{height:28px}body #tip{display:none}body #dock57 #cards57{min-height:44px}body #dock57 #cards57 .icon{width:29px;height:29px}}
 `
}

let room71=null
function stop71(){
 const r=room71;if(!r)return
 room71=null;clearTimeout(r.timer);r.bar.remove()
 if(r.host){api({op:'room.end',id:r.id}).catch(()=>{});return}
 pause()
 for(const el of r.locked)el.inert=false
 document.body.classList.remove('watch71')
 d=r.old.d;meta=r.old.meta;slot=r.old.slot;rotation=r.old.rotation;pan=r.old.pan;setZoom(r.old.zoom);seek(r.old.t);selected=null;mode('select');render()
}
function camera71(){
 return {t,rotation,zoom,x:Math.round(pan.x/(S||1)),y:Math.round(pan.y/(S||1)),speed:parseFloat($('speed').value),run:playing,dot:room71?.dot||null}
}
function slide71(){
 const a=structuredClone({map:d.map,title:d.title.trim()||'Treino',side:d.side,team:d.team,marks:d.marks})
 for(const m of a.marks)delete m.lineup
 return a
}
async function connect71(id){
 if(room71)return
 if(studio69.active())studio69.reset()
 const host=!id
 const old={d,meta,slot,rotation,zoom,t,pan:{...pan}}
 const first=await api(host?{op:'room.open',state:camera71(),doc:slide71()}:{op:'room.get',id})
 if(room71)return
 $('modal').close();hideDrawer();$('rail57').classList.remove('open')
 studio69.reset();hide61();selected=null;mode('select')
 const bar=create(document.body,'div');bar.id='room71'
 const label=create(bar,'span',host?'● Ao vivo':'● Assistindo')
 const r=room71={id:id||first.id,bar,host,old,locked:[],failures:0,seq:0}
 if(!host){
  document.body.classList.add('watch71')
  for(const el of document.querySelectorAll('main,#time,#sheet70,#dock57,header>*:not(#theme63)')){if(!el.inert){el.inert=true;r.locked.push(el)}}
  meta={mode:'view',mine:false}
 }else{
  const laser=button(bar,'Laser',()=>{r.laser=!r.laser;laser.ariaPressed=String(r.laser);r.dot=null;request()})
 }
 button(bar,host?'Encerrar':'Sair da sala',stop71)
 function receive(v){
  const s=v.state
  pause()
  if(v.doc){
   const mapChanged=d.map!==v.doc.map;d=expandTeams(v.doc);r.seq=v.seq
   slot=Math.max(0,d.team.findIndex(a=>!a.vacant));selected=null
   if(mapChanged)load()
   render()
  }
  rotation=s.rotation;setZoom(s.zoom);transform();pan={x:s.x*S,y:s.y*S};r.dot=s.dot
  t=Math.min(100,s.t+(s.run?v.age*s.speed:0));r.speed=s.speed
  if(s.run&&t<100){playing=true;last=performance.now();playbackFrame=requestAnimationFrame(tick)}
  request()
 }
 if(!host)receive(first)
 async function poll(){
  if(room71!==r)return
  try{
   if(host){
    const state=camera71(),signature=JSON.stringify({...state,t:playing?0:t})
    const data=slide71(),json=JSON.stringify(data)
    if(r.json===json&&signature===r.camera&&Date.now()-r.sent<4000)return
    await api({op:'room.send',id:r.id,state,...(r.json===json?{}:{doc:data})})
    r.sent=Date.now();r.json=json;r.camera=signature
   }else{
    const v=await api({op:'room.get',id:r.id,rev:r.seq})
    if(room71===r)receive(v)
   }
   r.failures=0;label.textContent=host?'● Ao vivo':'● Assistindo'
  }catch(e){
   if(room71!==r)return
   if(++r.failures>=3||/encerrada|reservado|liderança/.test(e.message)){stop71();tell(e.message);return}
   label.textContent='Reconectando…'
  }finally{if(room71===r)r.timer=setTimeout(poll,host?340:720)}
 }
 poll()
}
function rooms71(createRoom=false){
 if(workshop74)return tell('Saia da edição em grupo antes de transmitir.')
 if(room71)return tell('Encerre a sala atual antes de abrir outra.')
 if(!window.frameElement?.connect){const list=dialog('Sala da equipe','Para entrar ou criar uma sala, abra o Lunar Tactics pelo menu Comps da Lunar.');button(list,'Ir para a Lunar',()=>location.href='/');return}
 const box=dialog('Sala da equipe','O coach ou a liderança pode transmitir a prancheta. Para assistir, escolha uma sala.')
 const message=create(box,'small')
 function action71(text,fn){
  const b=button(box,text,async()=>{b.disabled=true;try{await fn()}catch(e){message.textContent=e.message}finally{b.disabled=false}})
  return b
 }
 if(createRoom){
  message.textContent='A equipe verá o mapa, os agentes, as rotas e as marcações de “'+d.title+'”. Fotos de lineup e instruções privadas ficam de fora. Salve suas edições separadamente.'
  action71('Iniciar transmissão',()=>connect71()).className='primary'
  action71('Voltar',()=>rooms71())
  return
 }
 action71('Criar sala',()=>rooms71(true)).className='primary'
 action71('Atualizar salas',()=>rooms71())
 message.textContent='Buscando salas…'
 api({op:'room.list'}).then(rows=>{
  if(!message.isConnected)return
  message.textContent=rows.length?'Ao vivo agora':'Nenhuma sala ativa.'
  for(const a of rows)action71('Entrar · '+a.title+' · '+a.map,()=>connect71(a.id))
 }).catch(e=>message.textContent=e.message)
}
async function archive71(r){
 if(!confirm('Mover “'+r.title+'” para a lixeira? A equipe perderá o acesso. Você poderá restaurar uma cópia privada.'))return false
 try{
  if(r.id)await api({op:'archive',id:r.id,rev:r.rev})
  else{const i=local63.indexOf(r.doc);if(i>=0)local63.splice(i,1)}
  if(r.id&&meta.id===r.id){
   if(dirty){meta={};changed()}else replace(fresh())
  }
  return true
 }catch(e){alert(e.message);return false}
}
async function trash71(){
 const l=dialog('Lixeira','Restaure como privada e compartilhe novamente se desejar.')
 try{
  const rows=await api({op:'trash'})
  if(!rows.length)create(l,'p','A lixeira está vazia.')
  for(const r of rows)button(l,'Restaurar · '+r.title+' · '+r.map,async()=>{
   try{await api({op:'restore',id:r.id});$('modal').close();gallery70()}catch(e){$('info').textContent=e.message}
  })
 }catch(e){$('info').textContent=e.message}
}
async function removeLine71(r){
 try{
  const entry=r.doc?{doc:r.doc}:await api({op:'read',id:r.id})
  if(!entry.mine&&!r.doc)return
  if(r.id&&r.id===meta.id&&dirty)return alert('Salve as alterações da prancheta primeiro.')
  const l=create(document.body,'dialog');l.className='pick71';l.onclose=()=>l.remove()
  button(l,'Voltar',()=>l.close());create(l,'h3','Remover lineup')
  create(l,'p','A habilidade continua no mapa. Apenas as fotos e instruções selecionadas serão removidas.')
  for(const m of entry.doc.marks.filter(m=>m.lineup&&m.type==='skill')){
   const name=entry.doc.team[m.slot].name
   const b=button(l,'Excluir · '+name+' · '+agents[name][2][m.skill][0]+' · '+fmt(m.t),async()=>{
    if(!confirm('Excluir as fotos e instruções desta lineup?'))return
    b.disabled=true
    try{
     if(entry.doc===d)snapshot()
     delete m.lineup
     if(r.id){
      const saved=await api({op:'save',doc:entry.doc,id:r.id,rev:entry.rev,mode:entry.mode})
      if(meta.id===r.id)replace(entry.doc,saved)
     }
     l.close();$('shelf70').remove();gallery70()
    }catch(e){l.close();alert(e.message)}
   })
  }
  l.showModal()
 }catch(e){alert(e.message)}
}
function maps71(){
 const l=dialog('Escolha o mapa','Toque na imagem para abrir uma nova prancheta.')
 const grid=create(l,'div');grid.className='maps71'
 for(const map of Object.keys(maps).sort()){
  const b=button(grid,'',()=>{if(!leave())return;replace(fresh(map,d.side));$('modal').close()})
  const pic=create(b,'img');pic.src='/map-'+map+'.webp';pic.loading='lazy';create(b,'strong',map)
 }
}
function init71(){
 create(document.head,'style').textContent='#team{max-height:180px;overflow-y:auto;overflow-x:hidden;grid-auto-rows:minmax(64px,auto)} #team button{min-width:0}'
 const head=document.querySelector('header')
 const room=button(head,'Sala',()=>rooms71());room.id='open71';$('status').before(room)
 $('tab70').onclick=()=>room71?tell('Você está em uma sala.'):gallery70()
 $('tab70').textContent='Início'
 const del=button($('props').parentNode,'Excluir estratégia',async()=>{if(await archive71({...meta,title:d.title}))gallery70()})
 del.id='archive71';del.hidden=true
 const turn=button($('tray59'),'90°',()=>{
  if(!selected||specFor(selected).key!=='Sage2')return
  snapshot();selected.angle=Math.atan2(Math.cos(selected.angle),-Math.sin(selected.angle));request();controls()
 })
 $('tray59').insertBefore(turn,$('tray59').children[2]);turn.id='rotate71';turn.title='Girar parede da Sage'
 for(const kind of ['pointerdown','pointermove'])board.addEventListener(kind,e=>{
  const r=room71
  if(!r?.host||!r.laser)return
  e.stopImmediatePropagation()
  if(kind==='pointerdown')board.setPointerCapture(e.pointerId)
  r.dot=pos(e);request();clearTimeout(r.erase);r.erase=setTimeout(()=>{r.dot=null;request()},1900)
 },true)
 new MutationObserver(records=>{
  for(const {target:l} of records){
   if(l.tagName!=='DIALOG'||!l.open||l.querySelector('.theme71'))continue
   const b=button(l,'',()=>$('theme63').click());b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18Z"/></svg>';b.title=b.ariaLabel='Alternar tema claro e escuro';b.className='theme71'
   const nav=l.querySelector('nav')
   if(nav)nav.insertBefore(b,nav.lastElementChild)
   else if(l.id==='modal')l.querySelector('h3').after(b)
   else l.prepend(b)
  }
 }).observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']})
 create(document.head,'style').textContent=`
 #shelf70 [hidden]{display:none!important}
 #shelf70 nav .brand70:focus{outline:none}
 #shelf70 nav .theme71{width:34px;flex:none}
 #tray59.directional button#rotate71{font-size:12px;padding:5px 7px;color:var(--fg);background:var(--soft)}
 @media(max-width:420px){#tray59.directional button{padding:4px 6px;font-size:11px}#tray59.directional button:last-child{font-size:0}}
 #room71{display:flex;align-items:center;justify-content:center;gap:8px;background:var(--surface);padding:4px;font-size:12px;color:var(--fg);border-radius:16px;order:-1}
 #room71 button{padding:5px 10px;font-size:12px}
 #room71 button[aria-pressed=true]{background:#c33;color:white}
 body.watch71 #quick70,body.watch71 aside,body.watch71 #sheet70,body.watch71 #dock57,body.watch71 #time{display:none!important}
 body.watch71 main{grid-template-columns:1fr!important}
 body.watch71 main #desk{padding:0}
 body.watch71 #desk .bar,body.watch71 #tip,body.watch71 .zoom{display:none}
 body #rotate71[hidden]{display:none!important}
 #archive71{width:100%;margin-top:10px;color:#b63845}
 .maps71{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 .maps71 button,.pick71 button{display:block;padding:6px;border-radius:12px}
 .maps71 img{width:100%;aspect-ratio:1.9;object-fit:cover;border-radius:8px;display:block;margin-bottom:5px}
 .pick71 button{margin:8px 0}
 #shelf70 .saved71{position:relative;min-width:0}
 #shelf70 #grid70 .saved71>button:first-child{width:100%}
 #shelf70 #grid70 .saved71 .remove71{position:absolute;top:14px;right:14px;padding:7px 10px;font-size:12px;border-radius:22px;box-shadow:0 2px 9px #0002}
 #shelf70 #grid70 .saved71 .line71{padding:6px 10px;font-size:12px;width:100%;text-align:center}
 #shelf70 #rooms71{background:#111;color:white}
 .theme71{font-size:17px!important;line-height:1.2;padding:6px 10px!important}
 @media(max-width:1000px){header #squad70{display:none!important}}
 @media(max-width:570px){body header #open71{grid-row:2;order:9;font-size:12px;padding:6px 0}#shelf70 nav{flex-wrap:wrap}#shelf70 nav .brand70{width:70%}}
 @media(max-width:720px){#shelf70 nav .theme71{order:-1}#shelf70 nav button:last-child{margin-left:0}}
 `
}

async function init(){
 ;[maps,agents]=await (await fetch('/t-data.json')).json()
 atlas.src='/t-icons.webp';atlas.onload=request
 for(const n of Object.keys(maps).sort())$('map').add(new Option(n,n))
 for(const [key,symbol,title] of [['select','↖','Selecionar e mover'],['pan','✥','Mover mapa'],['pen','✎','Desenho livre'],['arrow','↗','Seta'],['circle','○','Área'],['text','▧','Post-it'],['enemy','×','Adversário'],['spike','◆','Spike'],['erase','⌫','Apagar']]){
  const b=tools[key]=button($('tools'),symbol,()=>{mode(key);selected=null;inspector()})
  b.title=title;b.ariaLabel=title
  const paths={select:'M4 3L20 13L13 14L10 21Z',pan:'M12 2V22M2 12H22M8 6L12 2L16 6M8 18L12 22L16 18M6 8L2 12L6 16M18 8L22 12L18 16',arrow:'M4 20L19 5M7 5H19V17',pen:'M3 21L8 20L21 7L17 3L4 16Z M14 6L18 10',erase:'M10 20L3 13L14 2L21 9L10 20H21 M8 8L15 15',circle:'M3 12a9 9 0 1 1 18 0a9 9 0 1 1 -18 0',spike:'M12 2L21 12L12 22L3 12Z M12 8V16'}
  if(paths[key])b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" style="display:block;margin:auto"><path d="'+paths[key]+'"/></svg>'
 }
 const color=create($('tools'),'input');color.id='color';color.type='color';color.value='#bc98ff';color.title='Cor de desenho'
 for(const k in layers){
  const row=create($('layers'),'label'),el=create(row,'input');el.type='checkbox';el.checked=layers[k];create(row,'span',k)
  if(k==='Mostrar área')el.id='areas73'
  el.onchange=()=>{layers[k]=el.checked;if(k==='Mostrar área'){aim66=null;controls()}request()}
 }
 extras();initRoster();sizeControls();workspace();teamSwitch();polish();studio59();init61()
 const pdfButton=button($('rail57'),'▤  Importar PDF',async()=>{
  pause();pdfButton.disabled=true
  try{const lib=await import('./lt-slides.mjs');lib.openSlides(api,{maps,agents,map:d.map,fresh,preset,colors,connected:!!window.frameElement?.connect,local:local63,library:gallery70,apply(next){
   if(!leave())return false
   replace(next);changed();$('rail57').classList.remove('open');hideDrawer();return true
  }})}
  catch(err){tell('Não foi possível abrir o importador. Confira sua conexão.')}
  finally{pdfButton.disabled=false}
 })
 pdfButton.id='pdf60';pdfButton.style.cssText='margin:8px 0 0;background:#eee9ff;color:#5535b1;font-weight:650'
 $('rail57').children[1].after(pdfButton)
 workbench();studio63();studio69.init();design70();create(document.head,"style").textContent=`#shelf70[open]{position:fixed;inset:0;margin:0;transform:none;max-height:100dvh;max-width:100vw}
#grid70 b{font-size:0;width:30px;height:30px;display:grid;place-items:center;flex:none}
#grid70 b:before{content:'';display:block;width:14px;height:14px;background:linear-gradient(135deg,transparent 44%,white 45% 55%,transparent 56%)}
#grid70 b:after{content:'';display:block;width:10px;height:10px;border:solid white;border-width:2px 2px 0 0;position:absolute;transform:translate(2px,-2px)}
#grid70 b{position:relative}
html:not(.night63) body #desk #tip{background:transparent;color:#4c4a49}
html:not(.night63) #stage .zoom{background:#fff;box-shadow:0 5px 14px #1111;color:#222;border:0;border-radius:22px}
html:not(.night63) #stage .zoom button{background:none;color:#161616;border:0}
html:not(.night63) #stage .zoom button:hover{background:#ddd}
html:not(.night63) body #skills button.on .icon{outline:2px solid #222;background-color:#222}
html:not(.night63) body :is(#guide54,#skills,#team) button.on{color:#141414;background:#ebeae8;border-color:transparent}
html:not(.night63) body #agentsOpen{background:#f6f5f3;color:#222;border-color:transparent;border-radius:22px}
body #desk #title{font-size:24px}
body #desk #quick70 button.on{background:#141414;color:white}
@media(min-width:851px) and (min-height:651px){
body #desk .bar{padding-left:0}
aside #teams58+.row{display:none}
aside #sizes56{margin:4px 0}
body #who{margin:6px 0}
body #who .row button{padding:5px}
body #skills .grow{font-size:10px}
}
@media(max-width:850px),(max-height:650px){
body #desk #title{font-size:17px}
body header .grow{display:block;min-width:0;margin:0}
body header #theme63{margin:0 0 0 auto}
body #time .row{gap:3px}
body #time #scrub{min-width:22px}
}
@media(max-width:570px){
body header{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:34px 28px;gap:4px;position:relative;padding:0}
body header .grow{grid-row:1;grid-column:1/-1;align-self:center;padding:0 0 0 35px}
body header :is(#exit,#save,#share,#theme63){position:absolute;top:1px;z-index:1;height:32px;display:grid;place-items:center;padding:0 9px}
body header #exit{left:0}
body header #save{right:0}
body header #theme63{right:99px}
body header #share{right:64px}
body header #share:after{content:'+';font-size:19px}
body header :is(#tab70,#library,#hub70,#squad70){grid-row:2;min-width:0;padding:6px 0}
body #desk .bar{flex-wrap:nowrap;gap:3px;padding:2px}
body #desk .bar #title{min-width:30px;flex:1 1 20%;font-size:15px;padding-left:2px}
body #desk .bar :is(#side,#map){max-width:19vw;font-size:11px;padding:7px 2px}
body #desk .bar #drawer{font-size:0;width:29px;padding:4px;flex:none}
body #desk .bar #drawer:after{content:'☷';font-size:16px}
body #desk .bar :is(#undo,#redo,#open57){font-size:13px;padding:5px 6px}
body #desk #tip{height:19px;line-height:1.3;padding:2px 6px;font-size:10px}
body #time #speed{max-width:40px;padding:5px 1px;font-size:10px}
body #time .row button:not(#play){font-size:10px;padding:5px}
body #time #stamp{font-size:10px}
body #sheet70 .icon{margin:auto}
#sheet70>div+div .icon{display:block}
#sheet70>div+div small{font-size:10px;margin-top:3px}
body #shelf70 .columns70 summary{font-size:12px;display:list-item}
#shelf70 nav{gap:2px}
#shelf70 nav button{padding:8px 6px}
#shelf70 #grid70 .row .icon{width:20px}
}
@media(max-width:360px){
body header h1.brand70{font-size:14px}
body #time #track57{display:none}
body #time .row{gap:2px}
body #desk .bar #title{font-size:12px}
body #desk .bar :is(#undo,#redo,#open57){padding:5px 4px}
body #desk .bar :is(#map,#side){max-width:17vw}
#shelf70 .columns70 .row select{padding:7px}
}
html:not(.night63) body #desk #stage .zoom #scale{color:#343434!important}
html.night63 body #skills button small:last-child{background:#323b48!important;color:#fff!important}
html.night63 body #shelf70 :is(input,select){color:white}
html.night63 body #shelf70 :is(#grid70 button, .columns70>div:first-child){background:#1b2634!important}
html.night63 body #shelf70 button.solid70{background:#fff!important;color:#141414!important}
body #shelf70 .columns70 .row>strong{font-size:15px}
#sheet70 button[data-key70=C],#skills button[data-key70=C]{order:-1}
@media(max-width:570px){
body header #share:after{display:none}
body header #share{width:30px;height:30px;padding:6px}
body header #share svg{display:block;width:17px;height:17px}
body #bar69:not([hidden]){flex-wrap:wrap;justify-content:center;row-gap:2px}
body #bar69 span{max-width:125px;line-height:1.1}
}
`
 const obs=new ResizeObserver(()=>{
  W=board.clientWidth;H=board.clientHeight
  const r=Math.min(2,devicePixelRatio)
  board.width=W*r;board.height=H*r;c.setTransform(r,0,0,r,0,0);request()
 })
 obs.observe(board)
 board.onpointerdown=pick;board.onpointermove=move;board.onpointerup=board.onpointercancel=board.onlostpointercapture=finish
 board.onwheel=e=>{
  e.preventDefault();if(!d||!e.deltaY)return
  transform();const anchor=pos(e,true),old=project(anchor)
  setZoom(zoom*(e.deltaY>0?.9:1.1));transform()
  const now=project(anchor)
  pan.x=clamp(pan.x+old.x-now.x,-500*S,500*S);pan.y=clamp(pan.y+old.y-now.y,-500*S,500*S)
 }
 bind('more',()=>setZoom(zoom*1.2));bind('less',()=>setZoom(zoom/1.2));bind('fit',resetView)
 bind('rotate',()=>{rotation=(rotation+1)%4;resetView()})
 bind('focus',()=>{document.body.classList.toggle('focus');hideDrawer()})
 bind('exit',()=>{if(leave()){stop71();studio69.reset();if(window.frameElement)window.frameElement.remove();else location.href='/'}})
 bind('drawer',()=>{document.body.classList.remove('focus');showDrawer()});bind('close',hideDrawer)
 bind('undo',()=>restore(undo,redo));bind('redo',()=>restore(redo,undo))
 bind('start',()=>seek(0));bind('play',()=>{
  if(playing)return pause()
  if(t>=100)t=0
  hide61();playing=true;last=performance.now();$('play').classList.add('running');playbackFrame=requestAnimationFrame(tick)
 })
 $('scrub').oninput=e=>seek(+e.target.value)
 bind('stamp',()=>$('time').classList.toggle('expand'))
 bind('add',()=>{if(d.team[slot].vacant)return roster(slot);pause();mode('route');selected=null;inspector()})
 $('map').onchange=e=>{
  if(workshop74){tell('Saia da sala para trocar o mapa.');return e.target.value=d.map}
  if((d.marks.length||d.team.some(a=>a.path.length>1))&&!confirm('Limpar rotas e marcações para trocar de mapa?'))return e.target.value=d.map
  snapshot();const next=fresh72(e.target.value,d.side,d.team)
  d={...next,title:d.title};selected=null;rotation=initialAngle(d.map);seek(0);resetView();render()
 }
 $('side').onchange=e=>{
  snapshot()
  const clean=JSON.stringify(d.team.map(a=>a.path))===JSON.stringify(fresh72(d.map,d.side,d.team).team.map(a=>a.path))
  d.side=e.target.value
  if(clean){const next=fresh72(d.map,d.side,d.team);d.team.forEach((p,i)=>p.path=next.team[i].path)}
  render()
 }
 $('title').oninput=e=>{d.title=e.target.value;changed()}
 bind('save',()=>save());bind('library',gallery70);bind('dismiss',()=>$('modal').close())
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
  pause();exporting=true;try{draw()}finally{exporting=false;request()}
  const paper=document.createElement('canvas');paper.width=board.width;paper.height=board.height+70
  const ctx=paper.getContext('2d');ctx.fillStyle='#121019';ctx.fillRect(0,0,paper.width,paper.height);ctx.drawImage(board,0,70)
  ctx.fillStyle='white';ctx.font='bold 20px system-ui';ctx.fillText(d.title,14,27,paper.width-28)
  ctx.font='15px system-ui';ctx.fillText('Lunar Tactics   /   '+d.map+' · '+d.side+'   /   '+fmt(t),14,53,paper.width-28)
  paper.toBlob(b=>{if(!b)return tell('Não foi possível exportar.');const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='Lunar-'+d.map+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)})
 })
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open&&!document.querySelector('#deck60[open]')){hideDrawer();document.body.classList.remove('focus');mode('select')}})
 addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 init71();replace(fresh())
 const planned=window.frameElement?.plan88
 if(planned){
  try{const {doc,...record}=await api({op:'read',id:planned});if(!dirty)replace(doc,record)}
  catch{gallery70();tell('Estratégia indisponível. Confira a biblioteca.')}
 }else gallery70()
 setInterval(sync,12000)
}
init().catch(()=>tell('Falha ao abrir os mapas. Recarregue a prancheta.'))
