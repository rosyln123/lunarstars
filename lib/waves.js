const training=e=>/treino|scrim/i.test(e.type||'')
function offsets(e){
  const advance=Number(e.advanceMinutes)
  const times=training(e)?[0,1,2,3,5]:[0,5,10]
  if(advance>0&&advance<=60){
    times.push(-advance)
    if(training(e)&&advance>5)times.push(-5)
  }
  return times
}
function due(events, device, now) {
  const jobs = []
  function add(wave,title,body,teste) {
    if (!device.sent?.includes(wave)) jobs.push({wave,title,body,teste})
  }
  if (device.teste && now-Date.parse(device.teste)<300000)
    add('teste:'+device.teste,'Lunar Stars','Teste recebido! Os alertas estão funcionando.',device.teste)
  for (const e of events) {
    if (!e?.id) continue
    const date = String(e.date).replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$2-$1')
    const ts = Date.parse(date+'T'+e.time+'-03:00')
    if (!Number.isFinite(ts)) continue
    const delta = (now-ts)/60000
    const key = e.id+':'+ts+':'
    const body = [e.type,e.opponent,e.time+' (Brasília)'].filter(Boolean).join(' • ').slice(0,160)
    const advance = Number(e.advanceMinutes)
    if(training(e)){
      if(device.checkedIn)continue
      const slot=offsets(e).filter(n=>delta>=n&&delta<n+1).sort((a,b)=>b-a)[0]
      if(slot!==undefined){
        const title=slot<0?'Faltam '+(-slot)+' min':({
          0:'Hora do lobby!',1:'A equipe está esperando',2:'Seu ponto ainda não foi registrado',
          3:'Entre na call e registre o ponto',5:'Último lembrete de ponto'
        })[slot]
        add(key+(slot===0?'inicio':slot),title,body)
      }else if(delta<Math.min(...offsets(e))&&now-e.createdAt>=0&&now-e.createdAt<180000)
        add(key+'novo','Novo compromisso',body+' • '+date.split('-').reverse().join('/'))
      continue
    }
    if (delta>=0 && delta<5) add(key+'inicio','Hora do lobby!',body)
    else if (delta<0 && delta>=-advance && advance<=60)
      add(key+'aviso','Faltam '+Math.ceil(-delta)+' min',body)
    else if (delta>=5 && delta<15 && !e.confirmedIds?.map?.(String).includes(device.player))
      add(key+(delta<10?'5':'10'),'O treino já começou',body)
    else if (delta < -Math.max(advance||0,0) && now-e.createdAt>=0 && now-e.createdAt<180000)
      add(key+'novo','Novo compromisso',body+' • '+date.split('-').reverse().join('/'))
  }
  return jobs
}
module.exports = {due,training,offsets}
