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
