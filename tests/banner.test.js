const test=require('node:test'),assert=require('node:assert/strict'),banner=require('../lib/banner')
const gif='data:image/gif;base64,R0lGODlhAgACAPAAAIAAgAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAAgACAAACAoRRACH5BAAUAAAALAAAAAACAAIAgAAA/wAAAAIChFEAOw=='
test('GIF animado, inválido, truncado ou grande',()=>{
 assert.ok(banner.validate(gif))
 for(const src of [gif+'!',gif.slice(0,-8),gif.replace('R0lG','AAAA'),gif+'a'.repeat(2400030)])assert.throws(()=>banner.validate(src))
})
test('Troca e remoção da capa preservam outros perfis',async()=>{
 const roster=[{id:'1',banner:'img'},{id:'2',banner:'other'}],db={query:async()=>{}}
 for(const src of [gif,null]){
 await banner.save(db,{perfil:'1'},{roster},src)
 assert.equal(roster[0].gifVersion,src?banner.validate(src):'')
 assert.equal(roster[1].banner,'other')
 }
})
test('Partes de GIF fora do limite e envios incompletos são recusados',async()=>{
 const m={perfil:'1'},upload='a'.repeat(36)
 await assert.rejects(banner.stage({},m,{upload,part:5,chunk:'x'}),/Parte inválida/)
 await assert.rejects(banner.stage({},m,{upload,part:1,chunk:'x'.repeat(2800001)}),/Envio inválido/)
 await assert.rejects(banner.assemble({query:async()=>({rows:[{part:1,chunk:'x'}]})},m,upload),/incompleto/)
})
test('GIF maior que o limite anterior mantém todos os bytes após remontagem',async()=>{
 const b=Buffer.from(gif.split(',')[1],'base64')
 const data=Buffer.concat([b.subarray(0,-1),Buffer.from([33,254]),...Array(12000).fill(Buffer.alloc(256,255)),Buffer.from([0,59])])
 const src='data:image/gif;base64,'+data.toString('base64')
 const rows=[{part:1,chunk:src.slice(2800000)},{part:0,chunk:src.slice(0,2800000)}]
 const rebuilt=await banner.assemble({query:async()=>({rows})},{perfil:'1'},'a'.repeat(36))
 assert.ok(rebuilt===src)
 assert.ok(banner.validate(rebuilt))
})
