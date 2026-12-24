async function pixels(src,w,h){
 const im=await createImageBitmap(await (await fetch(src)).blob())
 const cv=new OffscreenCanvas(1,1)
 cv.width=w||im.width;cv.height=h||Math.round(cv.width*im.height/im.width)
 const c=cv.getContext('2d',{willReadFrequently:true})
 c.imageSmoothingQuality='high';c.drawImage(im,0,0,cv.width,cv.height)
 im.close();return c.getImageData(0,0,cv.width,cv.height)
}
// Register the floor contour independently of the annotations.
async function frames(src,map,flip){
 const {data,width:w,height:h}=await pixels(src,380)
 const floor=(await pixels('/t-'+map+'.png',160)).data
 
 const a=(x,y)=>floor[4*(flip?25599-160*y-x:160*y+x)+3]>145
 let edges=[]
 for(let y=3;y<157;y++)for(let x=3;x<157;x++)if(a(x,y))
 for(const [i,j] of [[1,0],[0,1],[-1,0],[0,-1]])
 if(!a(x+i,y+j)&&!a(x+3*i,y+3*j)&&a(x-2*i,y-2*j))edges.push([(x+1+i*.5)/160,(y+1+j*.5)/160,i,j])
 if(h>1000||!edges.length)return []
 const sample=Array.from({length:120},(_,i)=>edges[Math.floor(i*edges.length/120)])
 const mono=new Uint8Array(w*h)
 for(let i=0;i<mono.length;i++)mono[i]=data[i*4+1]
 function search(out,x0,x1,y0,y1,s0,s1,step){
 for(let s=s0;s<=s1;s+=step*2){
 const pairs=sample.map(([x,y,i,j])=>{
 const p=Math.round(x*s)+w*Math.round(y*s),r=(i+w*j)*Math.max(2,Math.round(s*.014))
 return [p-r,p+r]})
 for(let y=y0;y<=y1;y+=step)for(let x=x0;x<=x1;x+=step){
 let score=0
 const start=y*w+x
 for(let k=0;k<pairs.length;k++){
 const pair=pairs[k],v=mono[start+pair[0]],u=mono[start+pair[1]]
 if(v>55&&v<190&&Math.abs(v-u)>58)score++
 if(k===49&&score<10)break
 }
 if(score>32&&x>=-s*.12&&y>=-s*.15&&x+s*.88<w&&y+s*.85<h)out.push({x,y,s,score})
 }}
 return out.sort((a,b)=>b.score-a.score)
 }
 const hits=search([],-42,w-70,-50,h-70,90,Math.min(w,h)*1.2,2),result=[]
 for(const {x,y,s} of hits){
 if(result.some(p=>Math.hypot(p.x+p.s/2-x-s/2,p.y+p.s/2-y-s/2)<.62*Math.max(s,p.s)))continue
 const best=search([],x-4,x+4,y-4,y+4,s-6,s+6,1)[0]
 if(best?.score>=47)result.push(best)
 if(result.length===4)break
 }
 return result.sort((a,b)=>Math.abs(a.y-b.y)<.4*a.s?a.x-b.x:a.y-b.y)
}
async function portraits(src,agents,boxes){
 const {data,width:w,height:h}=await pixels(src)
 const atlas=await pixels('/t-icons.webp',60,360)
 const pts=[],ring=[]
 for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++)if(i*i+j*j<=22)pts.push([i,j])
 for(let k=0;k<20;k++)ring.push([Math.cos(k*Math.PI/10),Math.sin(k*Math.PI/10)])
 const templates=Object.entries(agents).map(([name,[n]])=>[name,pts.flatMap(([x,y])=>{
 const k=4*((12*n+y+6)*60+x+6)
 return [...atlas.data.slice(k,k+3)]
 })])
 for(const box of boxes){
 const z=w/380,s=box.s*z,left=box.x*z,top=box.y*z,hits=[]
 for(const ratio of [.033,.037,.041,.045,.05]){
 const r=s*ratio/2,offset=([x,y])=>4*(Math.round(x*r)+w*Math.round(y*r))
 const rim=ring.map(offset),inside=pts.map(([x,y])=>offset([x/6,y/6]))
 for(let y=Math.ceil(Math.max(r+1,top));y<Math.min(h-r-1,top+s);y++)
 for(let x=Math.ceil(Math.max(r+1,left));x<Math.min(w-r-1,left+s);x++){
 const p=4*(y*w+x)
 if(data[p+1]>155||data[p]===data[p+2]&&data[p]>110)continue
 let light=0,dark=0,chroma=0
 for(const off of rim)if(data[p+off+1]>195)light++
 if(light<11)continue
 for(const off of inside){const a=p+off;if(data[a+1]<96)dark++;if(Math.max(data[a],data[a+1],data[a+2])-Math.min(data[a],data[a+1],data[a+2])>19)chroma++}
 if(dark<12||chroma<13)continue
 let best=4100*inside.length*3,name
 for(const [key,t] of templates){
 let err=0,k=0
 for(const off of inside){
 const q=p+off
 err+=(data[q]-t[k++])**2+(data[q+1]-t[k++])**2+(data[q+2]-t[k++])**2
 if(err>=best)break
 }
 if(err<best){best=err;name=key}
 }
 if(name)hits.push({name,x:Math.round((x-left)*1000/s),y:Math.round((y-top)*1000/s),err:Math.round(best/inside.length/3),r,xp:x,yp:y})
 }}
 box.zones=zones(data,w,h,left,top,s,box.flip)
 box.people=[]
 for(const b of hits.sort((a,b)=>a.err-b.err)){
 if(box.people.some(a=>a.name===b.name||Math.hypot(a.x-b.x,a.y-b.y)<23))continue
 box.people.push(b)
 if(box.people.length===5)break
 }
 badges(data,w,h,left,top,s,box,atlas,agents)
 }
}
export async function detect(src,map,agents){
 let boxes=await frames(src,map,false)
 if(!boxes.length){boxes=await frames(src,map,true);boxes.forEach(b=>b.flip=true)}
 if(boxes.length)await portraits(src,agents,boxes)
 for(const b of boxes)if(b.flip)for(const p of [...b.people,...b.skills]){p.x=1000-p.x;p.y=1000-p.y}
 return boxes
}
// Only trace long continuous strokes and saturated area symbols.
// A coloured region is a drawing, never a guessed ability.
function zones(data,w,h,left,top,s,flip){
 const n=400,mask=new Uint8Array(n*n),out=[]
 const norm=x=>Math.round((flip?n-x:x)*1000/n)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const i=Math.floor(left+x*s/n),j=Math.floor(top+y*s/n)
 if(i<0||i>=w||j<0||j>=h)continue
 const k=(j*w+i)*4,r=data[k],g=data[k+1],b=data[k+2]
 mask[y*n+x]=g-r>28&&Math.abs(b-g)<19&&g>110?1:b-r>90&&b>195&&g>95?2:r-g>115&&r>190&&b<110?3:0
 }
 for(let i=0;i<mask.length&&out.length<20;i++){
 const v=mask[i];if(!v)continue
 const q=[i];mask[i]=0
 let a=n,b=0,c=n,d=0,first=i,last=i
 for(let t=0;t<q.length;t++){
 const j=q[t],x=j%n,y=Math.floor(j/n)
 a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)
 if(y===c)first=j
 if(y===d)last=j
 for(const k of [j-1,j+1,j-n,j+n,j-n-1,j+n+1,j-n+1,j+n-1])if(mask[k]===v){mask[k]=0;q.push(k)}
 }
 const l=b-a,m=d-c
 if(v===1&&Math.max(l,m)>68&&q.length>110){
 if(l>m){first=q.find(j=>j%n===a);last=q.find(j=>j%n===b)}
 const pt=j=>({x:norm(j%n),y:norm(Math.floor(j/n))})
 out.push({...pt(first),points:[pt(last)],type:'pen',color:'#36daca',weight:3})
 }else if(v>1&&l>6&&m>6&&l<36&&m<36&&q.length>30&&Math.min(l,m)>.6*Math.max(l,m)){
 out.push({x:norm((a+b)/2),y:norm((c+d)/2),size:Math.round(Math.max(l,m)*1.25),color:v===2?'#4f9aff':'#ff5147',type:'circle'})
 }
 }
 return out
}
if(typeof document==='undefined')self.onmessage=async({data:{src,map,agents}})=>{
 try{postMessage(await detect(src,map,agents))}catch{postMessage(null)}
}

// Match the light glyph inside a round ability badge to the team's atlas.
function badges(data,w,h,left,top,s,box,atlas,agents){
 const masks=[]
 for(const {name} of box.people)for(let skill=0;skill<4;skill++){
  const alpha=[]
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)alpha.push(atlas.data[4*((agents[name][0]*12+y)*60+12*(skill+1)+x)+3]/255)
  masks.push({name,skill,alpha})
 }
 const hits=[]
 for(const ratio of [.011,.013,.015]){
  const r=ratio*s
  const offsets=Array.from({length:16},(_,k)=>4*(Math.round(r*Math.cos(k*Math.PI/8))+w*Math.round(r*Math.sin(k*Math.PI/8))))
  const inner=Array.from({length:144},(_,k)=>4*(Math.round((k%12-5.5)*r/7.6)+w*Math.round((Math.floor(k/12)-5.5)*r/7.6)))
  for(let y=Math.ceil(Math.max(r+2,top));y<Math.min(h-r-2,top+s);y++)
  for(let x=Math.ceil(Math.max(r+2,left));x<Math.min(w-r-2,left+s);x++){
   const p=(y*w+x)*4
   if(data[p+1]===255&&data[p]===255&&data[p+2]===255||data[p+1]<20||data[p+1]===data[p]&&data[p]===data[p+2]&&data[p]>100&&data[p]<180)continue
   let rim=0
   for(const k of offsets)if(data[p+k+1]>196)rim++
   if(rim<12)continue
   const a=inner.map(k=>Math.min(data[p+k],data[p+k+1],data[p+k+2]))
   const lo=Math.min(...a),hi=Math.max(...a)
   if(hi-lo<82||hi<180)continue
   let best=.15,match
   for(const m of masks){
    let err=0
    for(let i=0;i<a.length;i++)err+=((a[i]-lo)/(hi-lo)-m.alpha[i])**2
    if(err/144<best){best=err/144;match=m}
   }
   if(match)hits.push({x:Math.round((x-left)*1000/s),y:Math.round((y-top)*1000/s),name:match.name,skill:match.skill,error:best})
  }
 }
 box.skills=[]
 for(const hit of hits.sort((a,b)=>a.error-b.error)){
  if([...box.people,...box.skills].some(a=>Math.hypot(hit.x-a.x,hit.y-a.y)<24))continue
  box.skills.push(hit)
  if(box.skills.length>=12)break
 }
}
