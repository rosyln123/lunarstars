const test=require('node:test')
const assert=require('node:assert/strict')
const {before}=require('../lib/plus')
const base={id:'e1',time:'19:00',date:'2030-08-10',confirmedIds:['x'],deadline:'2020-01-01T17:00'}
test('Prazo fechado bloqueia novas confirmações e permite retirar presença',async()=>{
  const old={events:[base]}
  const change=confirmedIds=>before(null,old,{events:[{...base,confirmedIds}]},{admin:false},{})
  await assert.rejects(change(['x','y']),/encerrado/)
  assert.deepEqual(await change([]),[])
})
test('Prazo não pode ultrapassar o horário de início',async()=>{
  await assert.rejects(before(null,{events:[]},{events:[{...base,deadline:'2030-08-10T20:00'}]},{admin:true},{}),/inválido/)
})
test('Versões de eventos e notificações somente após escolha explícita',async()=>{
  const db={query:async()=>({rows:[]})}
  const old={events:[base]}
  const updated={events:[{...base,time:'21:00'}]}
  assert.equal((await before(db,old,updated,{admin:true},{})).length,0)
  assert.equal((await before(db,old,updated,{admin:true},{notify:'e1'})).length,1)
  assert.equal((await before(db,old,{events:[]},{admin:true},{notify:'e1'}))[0].now,undefined)
})
