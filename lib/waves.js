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
module.exports = {due}
